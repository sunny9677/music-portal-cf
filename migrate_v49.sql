-- music-portal-cf v4.8 -> v4.9 (회원관리 풀세트) 무손실 마이그레이션
-- 기존 테이블·데이터는 삭제/변경하지 않고 새 테이블과 누락 컬럼만 추가합니다.
-- 참고: 이 Worker(v4.9+)는 첫 API 요청 시 ensureSchema() 로 아래 내용을 자동·멱등 적용합니다.
--       이 파일은 D1 콘솔/wrangler 로 직접 적용하거나 신규 설치를 문서화하기 위한 것입니다.
--       (ALTER TABLE ADD COLUMN 은 SQLite에서 IF NOT EXISTS 를 지원하지 않으므로 새 DB/미적용 DB에만 실행하세요)

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  prt_id INTEGER PRIMARY KEY AUTOINCREMENT,
  mb_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_prt_mb ON password_reset_tokens(mb_id, used_at);

CREATE TABLE IF NOT EXISTS direct_chats (
  chat_id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_a TEXT NOT NULL,
  user_b TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_message_at TEXT,
  UNIQUE(user_a, user_b)
);
CREATE INDEX IF NOT EXISTS idx_direct_chats_a ON direct_chats(user_a);
CREATE INDEX IF NOT EXISTS idx_direct_chats_b ON direct_chats(user_b);

CREATE TABLE IF NOT EXISTS chat_messages (
  cm_id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id INTEGER NOT NULL,
  sender_id TEXT NOT NULL,
  content TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_chat ON chat_messages(chat_id, cm_id DESC);

CREATE TABLE IF NOT EXISTS member_reports (
  mr_id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_id TEXT NOT NULL,
  reporter_id TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  handler_id TEXT,
  handled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_member_reports_target ON member_reports(target_id, status);

CREATE TABLE IF NOT EXISTS member_blocks (
  blocker_id TEXT NOT NULL,
  blocked_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (blocker_id, blocked_id)
);

-- point_logs 는 v2 스키마에 이미 존재(po_id, mb_id, po_point, po_content, created_at).
-- v4.9: 멱등 포인트 지급을 위한 참조 컬럼 추가
ALTER TABLE members ADD COLUMN mb_icon TEXT NOT NULL DEFAULT '';
ALTER TABLE members ADD COLUMN mb_last_login TEXT NOT NULL DEFAULT '';
ALTER TABLE point_logs ADD COLUMN ref_type TEXT NOT NULL DEFAULT '';
ALTER TABLE point_logs ADD COLUMN ref_id TEXT NOT NULL DEFAULT '';

-- 같은 이유의 포인트 중복 지급 방지 (ref_type 이 있는 로그만)
CREATE UNIQUE INDEX IF NOT EXISTS idx_point_logs_dedup ON point_logs(mb_id, ref_type, ref_id) WHERE ref_type <> '';
