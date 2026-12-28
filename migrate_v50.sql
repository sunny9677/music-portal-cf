-- music-portal-cf v4.9 -> v5.0 무손실 마이그레이션 (소셜 로그인 · 회원가입 봇 방지)
-- 기존 테이블·데이터는 삭제/변경하지 않고 새 테이블/인덱스만 추가합니다.
-- 참고: 이 Worker(v5.0+)는 첫 API 요청 시 ensureSchema() 로 아래 내용을 자동·멱등 적용합니다.
--       이 파일은 D1 콘솔/wrangler 로 직접 적용하거나 신규 설치를 문서화하기 위한 것입니다.

-- 1) 소셜 로그인(OAuth) 계정 연결 — 카카오 · 네이버 · 구글 · 페이스북
CREATE TABLE IF NOT EXISTS member_oauth (
  mo_id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL,                 -- kakao | naver | google | facebook
  provider_uid TEXT NOT NULL,             -- 각 플랫폼의 회원 고유 ID
  mb_id TEXT NOT NULL,                    -- members.mb_id (자동 회원가입 시 생성)
  email TEXT NOT NULL DEFAULT '',
  nick TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT,
  UNIQUE(provider, provider_uid)
);
CREATE INDEX IF NOT EXISTS idx_member_oauth_mb ON member_oauth(mb_id);

-- 2) 회원가입 봇 방지 기록 (허니팟 · 속도 제한 · IP 시간당 제한 · Turnstile)
CREATE TABLE IF NOT EXISTS signup_attempts (
  sa_id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL DEFAULT '',
  mb_id TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL DEFAULT '',       -- ok | blocked | fail
  detail TEXT NOT NULL DEFAULT '',        -- honeybot | too_fast | stale_form | ip_limit | turnstile | ...
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_signup_attempts_ip ON signup_attempts(ip, created_at);
