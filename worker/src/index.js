// 오케스트라 활동 확인 폼 API (Cloudflare Worker + D1)
//   GET  /api/me           로그인한 학생의 명단 정보. Authorization: Bearer <Firebase ID 토큰>
//   POST /api/submit       학생 제출. 같은 Firebase 인증 필요.
//                          학년·반·이름·학번은 명단(roster)에서 가져오고, 같은 학번이면 덮어씁니다.
//   GET  /api/submissions  관리자 목록. Authorization: Bearer <ADMIN_KEY>
//   DELETE /api/submissions/<학번>  관리자 삭제. 같은 인증 필요

const PARTS = ['Vn1', 'Vn2', 'Va', 'Vc', 'Ob', 'Fl', 'Cl', 'Tr', 'Per', 'Pf'];
const TYPES = ['봉사활동', '자율활동'];
const HOURS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6];

export default {
  async fetch(req, env) {
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const { pathname } = new URL(req.url);
    try {
      if ((pathname === '/api/me' && req.method === 'GET') || (pathname === '/api/submit' && req.method === 'POST')) {
        const email = await firebaseEmail(req, env);
        if (!email) return json({ ok: false, error: 'login required' }, cors, 401);
        const student = await env.DB.prepare('SELECT sid, grade, cls, name FROM roster WHERE email = ?1')
          .bind(email).first();
        if (!student) return json({ ok: false, error: 'not on roster', email }, cors, 403);

        if (pathname === '/api/me') {
          const prev = await env.DB.prepare('SELECT submitted_at FROM submissions WHERE sid = ?1')
            .bind(student.sid).first();
          return json({ ok: true, student: { ...student, email }, submittedAt: prev?.submitted_at || null }, cors);
        }

        const body = await req.json().catch(() => { throw new BadInput('json'); });
        // 학년·반·이름·학번은 화면에서 보낸 값이 아니라 명단 값만 씁니다.
        const p = validate({ ...body, sid: student.sid, grade: student.grade, cls: student.cls, name: student.name });
        await env.DB.prepare(
          `INSERT INTO submissions (sid, grade, cls, name, part, type, memo, weeks, total_hours, submitted_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
           ON CONFLICT(sid) DO UPDATE SET grade=?2, cls=?3, name=?4, part=?5, type=?6, memo=?7,
             weeks=?8, total_hours=?9, submitted_at=?10`
        ).bind(p.sid, p.grade, p.cls, p.name, p.part, p.type, p.memo,
          JSON.stringify(p.weeks), p.totalHours, new Date().toISOString()).run();
        return json({ ok: true }, cors);
      }

      if (pathname === '/api/submissions' && req.method === 'GET') {
        if (!(await authorized(req, env))) return json({ ok: false, error: 'unauthorized' }, cors, 401);
        const { results } = await env.DB.prepare(
          'SELECT * FROM submissions ORDER BY grade, cls, name'
        ).all();
        const rows = results.map(r => ({
          sid: r.sid, grade: r.grade, cls: r.cls, name: r.name, part: r.part, type: r.type,
          memo: r.memo, weeks: JSON.parse(r.weeks), totalHours: r.total_hours, submittedAt: r.submitted_at,
        }));
        return json({ ok: true, rows }, cors);
      }

      const del = pathname.match(/^\/api\/submissions\/(\d+)$/);
      if (del && req.method === 'DELETE') {
        if (!(await authorized(req, env))) return json({ ok: false, error: 'unauthorized' }, cors, 401);
        const { meta } = await env.DB.prepare('DELETE FROM submissions WHERE sid = ?1').bind(del[1]).run();
        if (!meta.changes) return json({ ok: false, error: 'not found' }, cors, 404);
        return json({ ok: true }, cors);
      }
    } catch (e) {
      if (e instanceof BadInput) return json({ ok: false, error: e.message }, cors, 400);
      console.error(e);
      return json({ ok: false, error: 'server error' }, cors, 500);
    }
    return json({ ok: false, error: 'not found' }, cors, 404);
  },
};

class BadInput extends Error {}

function validate(b) {
  const fail = m => { throw new BadInput(m); };
  if (!b || typeof b !== 'object') fail('body');
  const { sid, grade, cls, name } = b; // 명단에서 온 값
  if (!PARTS.includes(b.part)) fail('part');
  if (!TYPES.includes(b.type)) fail('type');
  const memo = String(b.memo ?? '').trim();
  if (!memo || memo.length > 300) fail('memo');
  if (!Array.isArray(b.weeks) || !b.weeks.length || b.weeks.length > 12) fail('weeks');
  const seen = new Set();
  const weeks = b.weeks.map(w => {
    const week = Number(w?.week), hours = Number(w?.hours);
    if (!Number.isInteger(week) || week < 1 || week > 12 || seen.has(week)) fail('weeks');
    if (!HOURS.includes(hours)) fail('hours');
    seen.add(week);
    return { week, hours };
  }).sort((a, b) => a.week - b.week);
  // 합계는 클라이언트 값을 믿지 않고 다시 계산합니다.
  const totalHours = weeks.reduce((a, w) => a + w.hours, 0);
  return { sid, grade, cls, name, part: b.part, type: b.type, memo, weeks, totalHours };
}

async function authorized(req, env) {
  const got = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!env.ADMIN_KEY || !got) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([got, env.ADMIN_KEY].map(s => crypto.subtle.digest('SHA-256', enc.encode(s))));
  return crypto.subtle.timingSafeEqual(a, b);
}

// ---- Firebase ID 토큰 확인 ----
// https://firebase.google.com/docs/auth/admin/verify-id-tokens#verify_id_tokens_using_a_third-party_jwt_library
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const EMAIL_RE = /^mg\d{9}@gvcs-mg\.org$/i;
let jwksCache = { keys: null, until: 0 };

async function signingKey(kid) {
  if (!jwksCache.keys || Date.now() > jwksCache.until || !jwksCache.keys[kid]) {
    const r = await fetch(JWKS_URL);
    if (!r.ok) throw new Error('jwks fetch failed');
    const maxAge = Number((r.headers.get('Cache-Control') || '').match(/max-age=(\d+)/)?.[1] || 3600);
    const keys = {};
    for (const k of (await r.json()).keys) keys[k.kid] = k;
    jwksCache = { keys, until: Date.now() + maxAge * 1000 };
  }
  const jwk = jwksCache.keys[kid];
  if (!jwk) return null;
  return crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
}

const b64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const b64json = s => JSON.parse(new TextDecoder().decode(b64url(s)));

// 올바른 학생 학교 계정 토큰이면 소문자 메일 주소, 아니면 null
export async function firebaseEmail(req, env) {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  let header, claims;
  try { header = b64json(parts[0]); claims = b64json(parts[1]); } catch { return null; }
  if (header.alg !== 'RS256' || !header.kid) return null;

  const pid = env.FIREBASE_PROJECT_ID, now = Math.floor(Date.now() / 1000), skew = 60;
  if (claims.aud !== pid || claims.iss !== 'https://securetoken.google.com/' + pid) return null;
  if (!(claims.exp > now - skew) || !(claims.iat <= now + skew) || !(claims.auth_time <= now + skew)) return null;
  if (!claims.sub || claims.email_verified !== true) return null;
  if (!EMAIL_RE.test(claims.email || '')) return null;

  const key = await signingKey(header.kid);
  if (!key) return null;
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(parts[2]),
    new TextEncoder().encode(parts[0] + '.' + parts[1]));
  return ok ? claims.email.toLowerCase() : null;
}

function corsHeaders(req, env) {
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const origin = req.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0] || '',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(obj, headers, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
  });
}
