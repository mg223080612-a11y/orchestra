// 오케스트라 활동 확인 폼 API (Cloudflare Worker + D1)
//   POST /api/submit       학생 제출. 같은 학번이면 덮어씁니다.
//   GET  /api/submissions  관리자 목록. Authorization: Bearer <ADMIN_KEY>
//   DELETE /api/submissions/<학번>  관리자 삭제. 같은 인증 필요

const SID_RE = /^22[3-6]\d{6}$/;
const PARTS = ['Vn1', 'Vn2', 'Va', 'Vc', 'Ob', 'Fl', 'Cl', 'Tr', 'Per'];
const TYPES = ['봉사활동', '자율활동'];
const HOURS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6];

export default {
  async fetch(req, env) {
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const { pathname } = new URL(req.url);
    try {
      if (pathname === '/api/submit' && req.method === 'POST') {
        const body = await req.json().catch(() => { throw new BadInput('json'); });
        const p = validate(body);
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
  const sid = String(b.sid ?? '');
  if (!SID_RE.test(sid)) fail('sid');
  const grade = Number(b.grade), cls = Number(b.cls);
  if (!Number.isInteger(grade) || grade < 7 || grade > 12) fail('grade');
  if (!Number.isInteger(cls) || cls < 1 || cls > 3) fail('cls');
  const name = String(b.name ?? '').trim();
  if (name.length < 2 || name.length > 20) fail('name');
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
