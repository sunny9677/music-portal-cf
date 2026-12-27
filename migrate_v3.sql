-- =====================================================================
-- music-portal-cf v2 → v3 안전한 무손실 마이그레이션 스크립트
-- 기존 회원, 곡, 댓글, 아티스트, 연도 스토리, 포인트 데이터를 절대 삭제하지 않습니다.
-- =====================================================================

PRAGMA foreign_keys = ON;

-- 1. boards 테이블에 커스텀 스킨 컬럼(bo_skin) 추가
-- (list | webzine | gallery | video | timeline)
ALTER TABLE boards ADD COLUMN bo_skin TEXT NOT NULL DEFAULT 'list';

-- 2. 기본 매거진/게시판 추천 스킨 설정 (기존 레코드 보존)
UPDATE boards SET bo_skin = 'gallery'  WHERE bo_table = 'music';
UPDATE boards SET bo_skin = 'webzine'  WHERE bo_table = 'news';
UPDATE boards SET bo_skin = 'gallery'  WHERE bo_table = 'new-releases';
UPDATE boards SET bo_skin = 'timeline' WHERE bo_table = 'history';
UPDATE boards SET bo_skin = 'webzine'  WHERE bo_table = 'guide';
UPDATE boards SET bo_skin = 'list'     WHERE bo_table = 'community';

-- 3. 환경설정 테이블 (site_settings) 신규 생성
CREATE TABLE IF NOT EXISTS site_settings (
  setting_key   TEXT PRIMARY KEY,
  setting_value TEXT NOT NULL DEFAULT '',
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 4. 기본 환경설정 시드 (쇼핑몰 확장 플래그 shop_enabled 기본 0 = 사용자 UI 비노출)
INSERT OR IGNORE INTO site_settings (setting_key, setting_value) VALUES
  ('site_name', '뮤직포털'),
  ('site_operator', '뮤직포털 운영팀'),
  ('seo_title', '뮤직포털 — 글로벌 음악 디렉토리 · 차트 · 매거진'),
  ('seo_description', '전 세계 명곡과 아티스트를 장르·시대·국가·테마로 탐색하고 YouTube 임베드와 오리지널 곡 이야기로 즐기는 음악 포털입니다.'),
  ('adsense_enabled', '0'),
  ('adsense_client', ''),
  ('shop_enabled', '0'),
  ('radio_autoplay', '1');
