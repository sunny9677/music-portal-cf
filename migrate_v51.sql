-- music-portal-cf v5.0 -> v5.1 무손실 마이그레이션
--  ① /shop 음악 장비 제휴샵 8종 공식 오픈 (shop_items)
--  ② 관리자 5종 풀업그레이드: 게시판·메뉴 / 외부 키·광고 / 방문자 통계 / 배너·팝업 / 보안·백업
-- 기존 테이블·데이터는 삭제/변경하지 않고 새 테이블·컬럼만 추가합니다.
-- 참고: 이 Worker(v5.1+)는 첫 API 요청 시 ensureSchema() 로 아래 내용을 자동·멱등 적용합니다.
--       이 파일은 D1 콘솔/wrangler 로 직접 적용하거나 신규 설치를 문서화하기 위한 것입니다.
--       (ALTER TABLE 은 SQLite 특성상 두 번 실행하면 이미 존재하는 컬럼 오류가 나므로 1회만 실행)

-- 1) 장비샵 상품 (쿠팡 파트너스 단축 링크 · 로컬 이미지 · 노출/숨김 · 순서)
CREATE TABLE IF NOT EXISTS shop_items (
  si_id INTEGER PRIMARY KEY AUTOINCREMENT,
  si_slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'headphones',
  category_label TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  price INTEGER NOT NULL DEFAULT 0,
  price_note TEXT NOT NULL DEFAULT '',
  rating REAL NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  delivery TEXT NOT NULL DEFAULT '',
  affiliate_url TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  tagline TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_visible INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_shop_items_order ON shop_items(sort_order, si_id);

-- 2) 경량 일별 방문 통계 (KST YYYY-MM-DD 기준)
CREATE TABLE IF NOT EXISTS page_views (
  pv_date TEXT PRIMARY KEY,
  pv_views INTEGER NOT NULL DEFAULT 0,
  pv_visitors INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS visitor_days (
  vd_date TEXT NOT NULL,
  vd_vid TEXT NOT NULL,
  PRIMARY KEY (vd_date, vd_vid)
);

-- 3) 배너 · 팝업 · 공지 (popup = 긴급/이벤트 공지 팝업, strip = 상단 공지 띠 배너)
CREATE TABLE IF NOT EXISTS banners (
  bn_id INTEGER PRIMARY KEY AUTOINCREMENT,
  bn_type TEXT NOT NULL DEFAULT 'popup',
  bn_title TEXT NOT NULL DEFAULT '',
  bn_content TEXT NOT NULL DEFAULT '',
  bn_link TEXT NOT NULL DEFAULT '',
  bn_link_label TEXT NOT NULL DEFAULT '',
  bn_start_at TEXT NOT NULL DEFAULT '',
  bn_end_at TEXT NOT NULL DEFAULT '',
  bn_active INTEGER NOT NULL DEFAULT 1,
  bn_sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 4) IP 차단 목록 (글쓰기/댓글/회원가입/쪽지 403)
CREATE TABLE IF NOT EXISTS blocked_ips (
  bi_id INTEGER PRIMARY KEY AUTOINCREMENT,
  bi_ip TEXT NOT NULL UNIQUE,
  bi_reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 5) 게시판 정렬 순서 · 숨김/노출
ALTER TABLE boards ADD COLUMN bo_order INTEGER NOT NULL DEFAULT 0;
ALTER TABLE boards ADD COLUMN bo_hidden INTEGER NOT NULL DEFAULT 0;
UPDATE boards SET bo_order = rowid WHERE bo_order = 0;

-- 6) 장비샵 8종 시드 (쿠팡 파트너스 AF5728702 · 링크 302 검증 완료 2026-12-29)
INSERT OR IGNORE INTO shop_items (si_slug, category, category_label, name, price, price_note, rating, review_count, delivery, affiliate_url, image_url, tagline, sort_order, is_visible) VALUES
('qcy-h3s', 'headphones', '🎧 헤드폰/이어폰', 'QCY H3S 무선 블루투스 헤드폰 + 이어폰 파우치*1, 스카이 그레이', 50900, '정가 56,560원 · 쿠폰 할인 있음 (3개월 최저 38,290원)', 4.7, 805, '로켓배송', 'https://link.coupang.com/a/jQ6WiLjZDM', '/shop/01_qcy_h3s.jpg', '3만원대 ANC 헤드폰 — 최대 102시간 배터리로 출퇴근·작업용 음악 감상에 가성비 끝판', 1, 1),
('sky-fit-h2', 'headphones', '🎧 헤드폰/이어폰', 'SKY 스카이 핏 H2 C타입 블루투스 5.4 무선 헤드셋, 블랙 | IM-H2', 24990, '정가 83,990원 · 카드사 할인 표기 (3개월 최저 19,990원)', 4.7, 5498, '로켓배송', 'https://link.coupang.com/a/jQ7lfD4U0a', '/shop/02_sky_h2.jpg', '2만원대에 리뷰 5,498개 — 출퇴근·운동용으로 가장 많이 팔린 가성비 무선 헤드셋', 2, 1),
('jbl-flip7', 'speakers', '🔊 블루투스 스피커', '제이비엘 휴대용 캠핑 무선 블루투스 스피커, 퍼플, FLIP7', 139900, '관측 평균 137,553원 · 역대 최저 127,600원', 4.8, 821, '쿠팡 배송', 'https://link.coupang.com/a/jQ60q5tcHc', '/shop/03_jbl_flip7.png', 'IP68 방수·35W 사운드(최대 16시간) — 카페·캠핑 어디서나 들고 다니는 JBL 베스트셀러', 3, 1),
('jbl-charge6', 'speakers', '🔊 블루투스 스피커', '제이비엘 휴대용 캠핑용 블루투스 스피커, JBLCHARGE6 | 블랙', 189100, '정가 199,000원 · 쿠폰 할인 (3개월 최저 189,000원)', 4.8, 3228, '판매자배송', 'https://link.coupang.com/a/jQ7fkq0kXA', '/shop/04_jbl_charge6.png', '40W·최대 28시간 재생(보조배터리 겸용) — 거실·사무실에 두기 좋은 JBL 대형 포터블', 4, 1),
('at-lp60x', 'player', '💿 턴테이블/CD', '오디오테크니카 자동 벨트 드라이브 턴테이블, AT-LP60X(건메탈), 건메탈', 182590, '건메탈 옵션·로켓배송 (같은 상품 단일 색상 옵션은 189,780원 판매자배송)', 4.8, 548, '로켓배송', 'https://link.coupang.com/a/jQ6zTH0J7A', '/shop/05_at_lp60x.png', 'LP 입문의 표준 — 버튼 한 번으로 자동 재생되는 감성 인테리어 턴테이블', 5, 1),
('britz-bz-ym10', 'player', '💿 턴테이블/CD', '브리츠 CD플레이어 휴대용 라디오 블루투스 스피커, BZ-YM10, 아이보리', 68310, '정가 99,000원 (30% 할인) · 3개월 최저 57,340원', 4.7, 647, '로켓배송', 'https://link.coupang.com/a/jQ7bEEzuJE', '/shop/06_britz_ym10.jpg', '톤암 디자인으로 LP 감성을 살린 CD 플레이어 — 라디오·블루투스 스피커까지 올인원', 6, 1),
('maono-dgm20', 'microphones', '🎙️ USB 마이크', '마오노 원터치 노이즈캔슬링 USB 콘덴서 방송용 녹음용 게이밍 마이크, 화이트 | DGM20', 36800, '정가 54,900원 · 쿠폰 할인가 (3개월 최저 31,520원)', 4.7, 1981, '로켓배송', 'https://link.coupang.com/a/jQ7hzzzE0i', '/shop/07_maono_dgm20_white.jpg', '원터치 노이즈캔슬링·USB 플러그앤플레이 — 홈레코딩·유튜브 입문용 가성비 마이크', 7, 1),
('fifine-k688ct', 'microphones', '🎙️ USB 마이크', '피파인 USB XLR 다이나믹 마이크 세트 K688CT, 검정 (마이크암 포함)', 88880, '정가 119,000원 · 쿠폰 할인 (3개월 최저 88,880원)', 4.7, 191, '로켓배송', 'https://link.coupang.com/a/jQ67rzcLMy', '/shop/08_fifine_k688.jpg', 'USB·XLR 겸용 다이내믹 마이크+암 세트 — 방 소음에 강해 보컬·유튜브 녹음에 안성맞춤', 8, 1);

-- 7) v5.1 환경설정 기본값 (이미 값이 있으면 유지)
INSERT OR IGNORE INTO site_settings (setting_key, setting_value) VALUES
  ('adsense_slot_top', ''),
  ('adsense_slot_bottom', ''),
  ('coupang_enabled', '1'),
  ('coupang_partner_id', 'AF5728702'),
  ('coupang_banner_id', ''),
  ('ga4_enabled', '0'),
  ('ga4_id', ''),
  ('hero_fixed_wr_id', ''),
  ('shop_enabled', '1');

-- 8) 1회성 플래그 (ensureSchema 가 자동으로도 설정)
INSERT OR IGNORE INTO site_settings (setting_key, setting_value) VALUES ('v51_shop_seed', '1'), ('v51_shop_open', '1');
UPDATE site_settings SET setting_value = '1' WHERE setting_key = 'shop_enabled';

-- 9) 스키마 버전 (v5.1+ ensureSchema 빠른 경로)
INSERT OR REPLACE INTO site_settings (setting_key, setting_value, updated_at) VALUES ('schema_version', '51', datetime('now'));
