-- 학생 명단. 개인정보라 GitHub에 올리지 않고 scripts/roster-sql.mjs로 D1에만 넣습니다.
CREATE TABLE IF NOT EXISTS roster (
  email TEXT PRIMARY KEY,   -- 소문자 mg학번@gvcs-mg.org
  sid   TEXT NOT NULL,
  grade INTEGER NOT NULL,
  cls   INTEGER NOT NULL,
  name  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS submissions (
  sid          TEXT PRIMARY KEY,
  grade        INTEGER NOT NULL,
  cls          INTEGER NOT NULL,
  name         TEXT    NOT NULL,
  part         TEXT    NOT NULL,
  type         TEXT    NOT NULL,
  memo         TEXT    NOT NULL,
  weeks        TEXT    NOT NULL,  -- JSON: [{"week":1,"hours":1.5}, ...]
  total_hours  REAL    NOT NULL,
  submitted_at TEXT    NOT NULL
);
