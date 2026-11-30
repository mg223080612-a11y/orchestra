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
