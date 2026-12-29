-- =====================================================================
-- OMP v5.4 유입 경로(referrer) · 봇 구분 · 랜딩 페이지 통계 (무손실 · 멱등 마이그레이션)
--   · page_views: pv_referrer_host · pv_referrer_type · pv_is_bot 컬럼 추가
--     (기존 일별 집계 행은 빈 호스트 / direct / 0(봇 아님) 기본값으로 그대로 보존)
--   · page_view_events: 페이지뷰 개별 기록(호스트·유형·봇·랜딩) 신규 테이블
--     → page_views 의 일별 합계는 유지하면서 유입 경로·봇 제외 토글·TOP 10 을 계산
-- 기존 테이블·데이터는 삭제/변경하지 않고 누락 컬럼만 추가합니다.
-- (Worker 의 ensureSchema() 가 PRAGMA table_info 로 누락 컬럼을 확인해 1회 멱등 적용하며,
--  이 파일은 수동 적용/기록용입니다. 이미 컬럼이 있는 DB에서 수동 실행 시
--  "duplicate column name" 오류는 이미 적용된 것이므로 무시하세요.)
-- =====================================================================

ALTER TABLE page_views ADD COLUMN pv_referrer_host TEXT NOT NULL DEFAULT '';
ALTER TABLE page_views ADD COLUMN pv_referrer_type TEXT NOT NULL DEFAULT 'direct';
ALTER TABLE page_views ADD COLUMN pv_is_bot INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS page_view_events (
  pve_id INTEGER PRIMARY KEY AUTOINCREMENT,
  pve_date TEXT NOT NULL,
  pve_path TEXT NOT NULL DEFAULT '/',
  pve_visitor TEXT NOT NULL DEFAULT '',
  pv_referrer_host TEXT NOT NULL DEFAULT '',
  pv_referrer_type TEXT NOT NULL DEFAULT 'direct',
  pv_is_bot INTEGER NOT NULL DEFAULT 0,
  pve_is_landing INTEGER NOT NULL DEFAULT 0,
  pve_user_agent TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_pve_date_bot ON page_view_events(pve_date, pv_is_bot);
CREATE INDEX IF NOT EXISTS idx_pve_type ON page_view_events(pve_date, pv_is_bot, pv_referrer_type);
CREATE INDEX IF NOT EXISTS idx_pve_host ON page_view_events(pve_date, pv_is_bot, pv_referrer_host);
CREATE INDEX IF NOT EXISTS idx_pve_landing ON page_view_events(pve_date, pv_is_bot, pve_is_landing);

INSERT OR REPLACE INTO site_settings (setting_key, setting_value, updated_at)
VALUES ('schema_version', '54', datetime('now'));
