-- 계정: 서버는 비밀번호를 알 수 없고, 기기에서 만든 검증값과 암호화된 마스터 키만 보관한다.
CREATE TABLE IF NOT EXISTS accounts (
  user_id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  salt TEXT NOT NULL,
  iterations INTEGER NOT NULL,
  verifier TEXT NOT NULL,
  wrapped_key TEXT NOT NULL,
  rev INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

-- 기록: sid는 (사용자, 종류, 항목 ID)의 해시, data는 기기에서 암호화한 JSON
CREATE TABLE IF NOT EXISTS records (
  user_id TEXT NOT NULL,
  sid TEXT NOT NULL,
  kind TEXT NOT NULL,
  rev INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  data TEXT,
  PRIMARY KEY (user_id, sid)
);

CREATE INDEX IF NOT EXISTS records_rev ON records (user_id, rev);
