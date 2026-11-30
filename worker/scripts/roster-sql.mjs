// 명단(TSV: 학년 반 성별 성명 확인 메일)을 D1에 넣을 SQL로 바꿉니다. 명단 전체를 교체합니다.
//   node scripts/roster-sql.mjs <명단.tsv> <출력.sql>
//   npx wrangler d1 execute orchestra --remote --file=<출력.sql>
// 명단과 출력 SQL에는 개인정보가 있으니 저장소 안에 두지 마세요.
import { readFileSync, writeFileSync } from 'node:fs';

const [, , src, out] = process.argv;
if (!src || !out) {
  console.error('usage: node scripts/roster-sql.mjs <roster.tsv> <out.sql>');
  process.exit(1);
}

const q = s => "'" + String(s).replace(/'/g, "''") + "'";
const EMAIL_RE = /^mg(\d{9})@gvcs-mg\.org$/;
const rows = [], seen = new Set(), problems = [];

readFileSync(src, 'utf8').split(/\r?\n/).forEach((line, i) => {
  const c = line.split('\t').map(s => s.trim());
  if (c.length < 6 || !/^\d+$/.test(c[0])) return; // 머리글·빈 줄
  const [grade, cls, , name, , rawEmail] = c;
  const email = rawEmail.toLowerCase().replace(/[^a-z0-9@.\-]+$/, ''); // 끝에 붙은 / 등 제거
  const m = EMAIL_RE.exec(email);
  if (!m) return problems.push(`${i + 1}행: 메일 형식 오류 (${rawEmail})`);
  if (seen.has(email)) return problems.push(`${i + 1}행: 중복 메일 (${email})`);
  seen.add(email);
  rows.push(`(${q(email)},${q(m[1])},${Number(grade)},${Number(cls)},${q(name)})`);
});

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
writeFileSync(out,
  'DELETE FROM roster;\n' +
  rows.map(r => `INSERT INTO roster (email, sid, grade, cls, name) VALUES ${r};`).join('\n') + '\n');
console.log(`${rows.length}명 → ${out}`);
