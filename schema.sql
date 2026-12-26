-- =====================================================================
-- 그누보드 5 (Gnuboard 5) + 영카트 5 (YoungCart 5) 스타일
-- Cloudflare D1 (SQLite) 뮤직 포털 데이터베이스 스키마
-- =====================================================================

PRAGMA foreign_keys = ON;

-- 1. 회원 테이블 (g5_member 대응)
CREATE TABLE IF NOT EXISTS members (
  mb_id       TEXT PRIMARY KEY,
  mb_password TEXT NOT NULL,                 -- PBKDF2-SHA256: iterations$salt$hash
  mb_name     TEXT NOT NULL,
  mb_nick     TEXT NOT NULL UNIQUE,
  mb_email    TEXT NOT NULL UNIQUE,
  mb_level    INTEGER NOT NULL DEFAULT 1,    -- 1=일반회원, 10=최고관리자
  mb_point    INTEGER NOT NULL DEFAULT 100,
  mb_status   TEXT NOT NULL DEFAULT 'active' CHECK (mb_status IN ('active', 'suspended', 'withdrawn')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. 세션 테이블 (HttpOnly 쿠키 인증)
CREATE TABLE IF NOT EXISTS sessions (
  token       TEXT PRIMARY KEY,
  mb_id       TEXT NOT NULL,
  expires_at  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sessions_mb_id ON sessions(mb_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

-- 3. 게시판 설정 테이블 (g5_board 대응)
CREATE TABLE IF NOT EXISTS boards (
  bo_table       TEXT PRIMARY KEY,
  bo_subject     TEXT NOT NULL,
  bo_categories  TEXT NOT NULL,              -- '|' 구분자 (그누보드5 관례)
  bo_read_level  INTEGER NOT NULL DEFAULT 1, -- 1=누구나(비회원 열람 포함)
  bo_write_level INTEGER NOT NULL DEFAULT 1  -- 1=로그인 일반회원 이상
);

-- 4. 게시글 테이블 (g5_write_music 대응, YouTube 메타 포함)
CREATE TABLE IF NOT EXISTS posts (
  wr_id          INTEGER PRIMARY KEY AUTOINCREMENT,
  bo_table       TEXT NOT NULL DEFAULT 'music',
  ca_name        TEXT NOT NULL,
  wr_subject     TEXT NOT NULL,
  wr_artist      TEXT NOT NULL DEFAULT '',
  wr_youtube_id  TEXT,
  wr_youtube_url TEXT,
  wr_content     TEXT NOT NULL DEFAULT '',
  mb_id          TEXT NOT NULL,
  wr_hit         INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (bo_table) REFERENCES boards(bo_table) ON DELETE CASCADE,
  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_posts_board_ca ON posts(bo_table, ca_name, wr_id DESC);
CREATE INDEX IF NOT EXISTS idx_posts_mb_id ON posts(mb_id);
CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at DESC);

-- 5. 댓글 테이블 (g5_write_* is_comment 대응)
CREATE TABLE IF NOT EXISTS comments (
  co_id       INTEGER PRIMARY KEY AUTOINCREMENT,
  wr_id       INTEGER NOT NULL,
  mb_id       TEXT NOT NULL,
  co_content  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (wr_id) REFERENCES posts(wr_id) ON DELETE CASCADE,
  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_comments_wr_id ON comments(wr_id, co_id ASC);

-- 6. 포인트 로그 테이블 (g5_point 대응)
CREATE TABLE IF NOT EXISTS point_logs (
  po_id       INTEGER PRIMARY KEY AUTOINCREMENT,
  mb_id       TEXT NOT NULL,
  po_point    INTEGER NOT NULL,
  po_content  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_point_logs_mb_id ON point_logs(mb_id, po_id DESC);

-- =====================================================================
-- 향후 영카트 5 (YoungCart 5) 스타일 쇼핑몰 확장 테이블 (활성화 대기)
-- =====================================================================

-- 7. 상품 테이블 (g5_shop_item 대응)
CREATE TABLE IF NOT EXISTS shop_products (
  it_id       TEXT PRIMARY KEY,
  ca_id       TEXT NOT NULL DEFAULT '10',
  it_name     TEXT NOT NULL,
  it_price    INTEGER NOT NULL DEFAULT 0,
  it_stock    INTEGER NOT NULL DEFAULT 0,
  it_img_url  TEXT DEFAULT '',
  it_desc     TEXT DEFAULT '',
  it_use      INTEGER NOT NULL DEFAULT 1,    -- 1=판매중, 0=품절/숨김
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 8. 장바구니 테이블 (g5_shop_cart 대응)
CREATE TABLE IF NOT EXISTS shop_cart (
  ct_id       INTEGER PRIMARY KEY AUTOINCREMENT,
  mb_id       TEXT NOT NULL,
  it_id       TEXT NOT NULL,
  ct_qty      INTEGER NOT NULL DEFAULT 1,
  ct_price    INTEGER NOT NULL DEFAULT 0,
  ct_status   TEXT NOT NULL DEFAULT 'cart',  -- cart | ordered
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE,
  FOREIGN KEY (it_id) REFERENCES shop_products(it_id) ON DELETE CASCADE
);

-- 9. 주문 테이블 (g5_shop_order 대응)
CREATE TABLE IF NOT EXISTS shop_orders (
  od_id          TEXT PRIMARY KEY,
  mb_id          TEXT NOT NULL,
  od_total_price INTEGER NOT NULL DEFAULT 0,
  od_status      TEXT NOT NULL DEFAULT 'pending' CHECK (od_status IN ('pending', 'paid', 'shipping', 'completed', 'cancelled')),
  od_memo        TEXT DEFAULT '',
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE
);

-- =====================================================================
-- 초기 시드 데이터 (Seed Data)
-- =====================================================================

-- 기본 music 게시판 및 10개 카테고리
INSERT OR IGNORE INTO boards (bo_table, bo_subject, bo_categories, bo_read_level, bo_write_level)
VALUES (
  'music',
  '뮤직 디렉토리',
  '가요·K-POP|팝|트로트|댄스스포츠|왈츠|룸바|지터벅|클래식·재즈|OST·뉴에이지|악보·가사',
  1,
  1
);

-- 시스템 기본 시드 작성자 (로그인 불가 잠금 해시: 배포 후 회원가입한 계정을 level 10 관리자로 승격 권장)
INSERT OR IGNORE INTO members (mb_id, mb_password, mb_name, mb_nick, mb_email, mb_level, mb_point, mb_status)
VALUES (
  'admin',
  'locked$0000000000000000$0000000000000000000000000000000000000000000000000000000000000000',
  '운영자',
  '뮤직지기',
  'admin@example.com',
  10,
  10000,
  'active'
);

-- 샘플 곡 데이터 (앱이 wr_youtube_id로 임베드 URL을 자동 생성하므로 wr_youtube_url은 NULL로 유지)
INSERT OR IGNORE INTO posts (wr_id, bo_table, ca_name, wr_subject, wr_artist, wr_youtube_id, wr_youtube_url, wr_content, mb_id, wr_hit)
VALUES
  (1, 'music', '가요·K-POP', '밤양갱 (Bam Yang Gang)', '비비 (BIBI)', 'smdmEhkIRVc', NULL, '달디달고 달디달고 달디단 밤양갱 — 왈츠풍 리듬이 돋보이는 인기 가요입니다.', 'admin', 128),
  (2, 'music', '가요·K-POP', '봄날 (Spring Day)', '방탄소년단 (BTS)', 'xEeFrLSkMm8', NULL, '따뜻한 감성과 서정적인 멜로디로 오래도록 사랑받는 K-POP 명곡.', 'admin', 245),
  (3, 'music', '팝', 'Yesterday (Remastered)', 'The Beatles', 'NrgmdOz227I', NULL, '시대를 초월하는 클래식 팝 발라드. 어쿠스틱 기타와 현악 사운드가 인상적입니다.', 'admin', 184),
  (4, 'music', '트로트', '아모르 파티 (Amor Fati)', '김연자', 'v1k6A4lP2sU', NULL, '흥겨운 EDM 리듬과 시원한 가창력이 어우러진 국민 애창 트로트.', 'admin', 96),
  (5, 'music', '댄스스포츠', 'Sway (Quien Sera)', 'Michael Bublé', 'a90tZJHBklk', NULL, '차차차 및 라틴 댄스스포츠 연습곡으로 가장 사랑받는 스탠다드 템포 트랙.', 'admin', 112),
  (6, 'music', '왈츠', 'The Second Waltz (Op. 99a)', 'Dmitri Shostakovich / André Rieu', 'vauo4o-ExoY', NULL, '우아한 3/4박자 리듬으로 비엔나 왈츠와 슬로우 왈츠 무대에 잘 어울리는 명곡.', 'admin', 153),
  (7, 'music', '룸바', 'Besame Mucho', 'Andrea Bocelli', 'k_C4Q0S2e8Y', NULL, '부드럽고 로맨틱한 라틴 감성으로 인터내셔널 룸바 연습에 추천하는 곡입니다.', 'admin', 89),
  (8, 'music', '지터벅', 'In the Mood', 'Glenn Miller Orchestra', '6vOUYry_5Nw', NULL, '경쾌한 빅밴드 스윙 리듬! 지터벅과 자이브 스텝 연습에 최적화된 템포입니다.', 'admin', 104),
  (9, 'music', '클래식·재즈', 'Fly Me to the Moon', 'Frank Sinatra', 'ZEcqHA7dbwM', NULL, '재즈 스탠다드의 정수. 포크스트롯 및 라운지 감상용으로도 훌륭합니다.', 'admin', 142),
  (10, 'music', 'OST·뉴에이지', 'River Flows in You', '이루마 (Yiruma)', '7maJOI3QMu0', NULL, '잔잔한 피아노 선율로 휴식과 감상에 잘 어울리는 대표 뉴에이지 곡입니다.', 'admin', 210);

-- 샘플 댓글
INSERT OR IGNORE INTO comments (co_id, wr_id, mb_id, co_content)
VALUES
  (1, 6, 'admin', '3/4박자 카운트가 또렷해서 왈츠 기본 스텝 연습용으로 아주 좋습니다.'),
  (2, 8, 'admin', '지터벅 입문자도 박자 맞추기 쉬운 대표 스윙 곡입니다.');

-- 향후 쇼핑몰 확장용 샘플 상품 2건
INSERT OR IGNORE INTO shop_products (it_id, ca_id, it_name, it_price, it_stock, it_desc, it_use)
VALUES
  ('ITEM-001', '10', '댄스스포츠 왈츠·룸바 베스트 악보집 (PDF)', 15000, 999, '추후 영카트5 모듈 활성화 시 바로 판매 가능한 디지털 악보 샘플입니다.', 0),
  ('ITEM-002', '20', '레트로 뮤직 포털 스페셜 에디션 굿즈', 29000, 50, '추후 오픈 예정인 공식 굿즈 샘플 상품입니다.', 0);
