-- =====================================================================
-- 뮤직 포털 v2 (Cloudflare Workers + D1 SQLite)
-- 그누보드 5 스켈레톤 호환 + 다중 교차 필터 + 아티스트관 + 매거진 + 연도별 스토리
-- 신규 DB 설치용 스키마 (기존 v1 DB 업그레이드는 migrate.sql 사용)
-- =====================================================================

PRAGMA foreign_keys = ON;

-- 1. 회원 테이블 (Gnuboard 5 g5_member 대응)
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

-- 2. 세션 테이블 (HttpOnly; Secure; SameSite=Lax)
CREATE TABLE IF NOT EXISTS sessions (
  token       TEXT PRIMARY KEY,
  mb_id       TEXT NOT NULL,
  expires_at  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sessions_mb_id ON sessions(mb_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

-- 3. 로그인 시도 제한 (브루트포스 방어)
CREATE TABLE IF NOT EXISTS login_attempts (
  attempt_key   TEXT PRIMARY KEY,            -- ip:<ip> 또는 id:<mb_id>
  fail_count    INTEGER NOT NULL DEFAULT 0,
  locked_until  TEXT,
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 4. 게시판 설정 테이블 (음악 + 매거진/게시판 5종)
CREATE TABLE IF NOT EXISTS boards (
  bo_table       TEXT PRIMARY KEY,
  bo_subject     TEXT NOT NULL,
  bo_categories  TEXT NOT NULL,
  bo_read_level  INTEGER NOT NULL DEFAULT 1,
  bo_write_level INTEGER NOT NULL DEFAULT 1, -- 10=관리자 전용 매거진, 1=회원 작성 가능
  bo_desc        TEXT NOT NULL DEFAULT ''
);

-- 5. 아티스트 전용 테이블 (글로벌 3중 표기 + 초성/알파벳 색인)
CREATE TABLE IF NOT EXISTS artists (
  artist_slug  TEXT PRIMARY KEY,
  name_ko      TEXT NOT NULL,
  name_en      TEXT NOT NULL,
  name_local   TEXT NOT NULL DEFAULT '',
  country      TEXT NOT NULL DEFAULT 'KR',   -- KR, US, GB, JP, IT, AT, SE, DE, FR 등
  continent    TEXT NOT NULL DEFAULT 'Asia', -- Asia, North America, Europe, Latin America
  artist_type  TEXT NOT NULL DEFAULT 'solo', -- solo, group, band, orchestra
  initial_ko   TEXT NOT NULL DEFAULT '',     -- ㄱ~ㅎ
  initial_en   TEXT NOT NULL DEFAULT '',     -- A~Z
  image_url    TEXT NOT NULL DEFAULT '',
  bio          TEXT NOT NULL DEFAULT '',
  popularity   INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_artists_init_ko ON artists(initial_ko);
CREATE INDEX IF NOT EXISTS idx_artists_init_en ON artists(initial_en);
CREATE INDEX IF NOT EXISTS idx_artists_pop ON artists(popularity DESC);

-- 6. 곡 & 게시글 통합 테이블 (악보·가사 제거 → 곡 이야기·감상 포인트)
CREATE TABLE IF NOT EXISTS posts (
  wr_id            INTEGER PRIMARY KEY AUTOINCREMENT,
  bo_table         TEXT NOT NULL DEFAULT 'music',
  ca_name          TEXT NOT NULL,
  wr_subject       TEXT NOT NULL,
  wr_artist        TEXT NOT NULL DEFAULT '',
  artist_slug      TEXT,
  country          TEXT NOT NULL DEFAULT 'KR',
  continent        TEXT NOT NULL DEFAULT 'Asia',
  sub_genre        TEXT NOT NULL DEFAULT '',
  release_year     INTEGER,
  era_decade       TEXT NOT NULL DEFAULT '', -- 1960s ~ 2020s
  tags             TEXT NOT NULL DEFAULT '', -- 쉼표 구분 (# 없이 저장)
  wr_youtube_id    TEXT,
  wr_youtube_url   TEXT,
  wr_content       TEXT NOT NULL DEFAULT '',
  story_text       TEXT NOT NULL DEFAULT '', -- 곡 배경 스토리 (애드센스 오리지널 해설)
  listening_points TEXT NOT NULL DEFAULT '', -- 감상 포인트 · 추천 이유
  mb_id            TEXT NOT NULL,
  wr_hit           INTEGER NOT NULL DEFAULT 0,
  like_count       INTEGER NOT NULL DEFAULT 0,
  play_count       INTEGER NOT NULL DEFAULT 0,
  is_mv            INTEGER NOT NULL DEFAULT 1,
  status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'broken', 'hidden')),
  last_checked_at  TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (bo_table) REFERENCES boards(bo_table) ON DELETE CASCADE,
  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_posts_board_ca ON posts(bo_table, ca_name, wr_id DESC);
CREATE INDEX IF NOT EXISTS idx_posts_era ON posts(era_decade, wr_hit DESC);
CREATE INDEX IF NOT EXISTS idx_posts_country ON posts(country, wr_hit DESC);
CREATE INDEX IF NOT EXISTS idx_posts_artist ON posts(artist_slug);
CREATE INDEX IF NOT EXISTS idx_posts_hit ON posts(wr_hit DESC);

-- 7. 댓글 테이블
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

-- 8. 포인트 로그 테이블
CREATE TABLE IF NOT EXISTS point_logs (
  po_id       INTEGER PRIMARY KEY AUTOINCREMENT,
  mb_id       TEXT NOT NULL,
  po_point    INTEGER NOT NULL,
  po_content  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE
);

-- 9. 좋아요 / 즐겨찾기 (내 음악 - 좋아한 음악)
CREATE TABLE IF NOT EXISTS favorites (
  mb_id       TEXT NOT NULL,
  wr_id       INTEGER NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (mb_id, wr_id),
  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE,
  FOREIGN KEY (wr_id) REFERENCES posts(wr_id) ON DELETE CASCADE
);

-- 10. 재생 히스토리 (내 음악 - 최근/가장 많이 들은 곡)
CREATE TABLE IF NOT EXISTS play_history (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  mb_id       TEXT NOT NULL,
  wr_id       INTEGER NOT NULL,
  played_at   TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE,
  FOREIGN KEY (wr_id) REFERENCES posts(wr_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_play_mb ON play_history(mb_id, played_at DESC);

-- 11. 내 앨범 (플레이리스트)
CREATE TABLE IF NOT EXISTS playlists (
  pl_id       INTEGER PRIMARY KEY AUTOINCREMENT,
  mb_id       TEXT NOT NULL,
  pl_title    TEXT NOT NULL,
  pl_desc     TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS playlist_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  pl_id       INTEGER NOT NULL,
  wr_id       INTEGER NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  added_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (pl_id, wr_id),
  FOREIGN KEY (pl_id) REFERENCES playlists(pl_id) ON DELETE CASCADE,
  FOREIGN KEY (wr_id) REFERENCES posts(wr_id) ON DELETE CASCADE
);

-- 12. 연도별 스토리 아카이브 (벅스 연도별 스타일)
CREATE TABLE IF NOT EXISTS era_stories (
  era_id          INTEGER PRIMARY KEY AUTOINCREMENT,
  year            INTEGER NOT NULL UNIQUE,
  era_decade      TEXT NOT NULL,
  keyword_title   TEXT NOT NULL,
  category_label  TEXT NOT NULL DEFAULT '베스트 명곡',
  story_text      TEXT NOT NULL,
  featured_wr_id  INTEGER,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 13. 향후 영카트5 스타일 쇼핑몰 확장 테이블 (비활성 대기)
CREATE TABLE IF NOT EXISTS shop_products (
  it_id       TEXT PRIMARY KEY,
  ca_id       TEXT NOT NULL DEFAULT '10',
  it_name     TEXT NOT NULL,
  it_price    INTEGER NOT NULL DEFAULT 0,
  it_stock    INTEGER NOT NULL DEFAULT 0,
  it_img_url  TEXT DEFAULT '',
  it_desc     TEXT DEFAULT '',
  it_use      INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS shop_cart (
  ct_id       INTEGER PRIMARY KEY AUTOINCREMENT,
  mb_id       TEXT NOT NULL,
  it_id       TEXT NOT NULL,
  ct_qty      INTEGER NOT NULL DEFAULT 1,
  ct_price    INTEGER NOT NULL DEFAULT 0,
  ct_status   TEXT NOT NULL DEFAULT 'cart',
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE,
  FOREIGN KEY (it_id) REFERENCES shop_products(it_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS shop_orders (
  od_id          TEXT PRIMARY KEY,
  mb_id          TEXT NOT NULL,
  od_total_price INTEGER NOT NULL DEFAULT 0,
  od_status      TEXT NOT NULL DEFAULT 'pending',
  od_memo        TEXT DEFAULT '',
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE
);

-- =====================================================================
-- 초기 시드 데이터
-- =====================================================================

-- 게시판 6종 (음악 메인 + 매거진·게시판 5종)
INSERT OR IGNORE INTO boards (bo_table, bo_subject, bo_categories, bo_read_level, bo_write_level, bo_desc) VALUES
  ('music', '뮤직 디렉토리', '가요·K-POP|팝|록|R&B·힙합|일렉트로닉·디스코|댄스스포츠|왈츠|룸바|지터벅|트로트|재즈·클래식|OST·뉴에이지|곡 이야기·감상 포인트', 1, 1, '전 세계 명곡과 감상 포인트를 탐색하는 메인 디렉토리'),
  ('news', '음악 뉴스', '공연·투어|차트 이슈|업계 소식', 1, 10, '최신 음악계 소식, 페스티벌, 공연 이슈'),
  ('new-releases', '신곡·새 앨범', 'K-POP|팝|재즈·클래식', 1, 10, '주목할 만한 신곡과 앨범 리뷰'),
  ('history', '음악의 역사', '시대별 흐름|명반 이야기|아티스트 연대기', 1, 10, '1960년대부터 현재까지 음악사의 결정적 순간들'),
  ('guide', '장르·용어 백과', '장르 계보|리듬·악기|댄스스포츠', 1, 10, '장르 특징, 템포(BPM), 리듬 구조와 감상 백과'),
  ('community', '자유·추천', '곡 추천|감상 수다|질문·정보', 1, 1, '회원들이 자유롭게 곡을 추천하고 감상을 나누는 공간');

-- 잠금 상태 기본 시드 작성자 (실서비스에서는 회원가입 후 mb_level=10 승격)
INSERT OR IGNORE INTO members (mb_id, mb_password, mb_name, mb_nick, mb_email, mb_level, mb_point, mb_status) VALUES
  ('admin', 'locked$0000000000000000$0000000000000000000000000000000000000000000000000000000000000000', '에디터', '뮤직에디터', 'editor@musicportal.local', 10, 10000, 'active');

-- 글로벌 인기 아티스트 18명 (초성 ㄱ~ㅎ / 알파벳 A~Z 색인 완비)
INSERT OR IGNORE INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity) VALUES
  ('bibi', '비비', 'BIBI', '비비', 'KR', 'Asia', 'solo', 'ㅂ', 'B', 'https://i.ytimg.com/vi/smdmEhkIRVc/hqdefault.jpg', '독보적인 음색과 스토리텔링으로 R&B와 왈츠풍 팝을 넘나드는 싱어송라이터.', 92),
  ('bts', '방탄소년단', 'BTS', '방탄소년단', 'KR', 'Asia', 'group', 'ㅂ', 'B', 'https://i.ytimg.com/vi/xEeFrLSkMm8/hqdefault.jpg', '서정적 가사와 완성도 높은 퍼포먼스로 글로벌 K-POP을 이끈 7인조 그룹.', 99),
  ('iu', '아이유', 'IU', '아이유', 'KR', 'Asia', 'solo', 'ㅇ', 'I', 'https://i.ytimg.com/vi/JleoAppaxi0/hqdefault.jpg', '폭넓은 음역대와 섬세한 감성으로 세대를 아우르는 대한민국 대표 싱어송라이터.', 98),
  ('newjeans', '뉴진스', 'NewJeans', '뉴진스', 'KR', 'Asia', 'group', 'ㄴ', 'N', 'https://i.ytimg.com/vi/js1CtxSY38I/hqdefault.jpg', 'Y2K 감성과 미니멀한 이지리스닝 사운드로 세계적인 신드롬을 일으킨 걸그룹.', 96),
  ('kim-yeonja', '김연자', 'Kim Yeon-ja', '김연자', 'KR', 'Asia', 'solo', 'ㄱ', 'K', 'https://i.ytimg.com/vi/v1k6A4lP2sU/hqdefault.jpg', '압도적인 성량과 EDM 트로트로 전 세대의 사랑을 받는 국민 가수.', 86),
  ('lim-youngwoong', '임영웅', 'Lim Young-woong', '임영웅', 'KR', 'Asia', 'solo', 'ㅇ', 'L', 'https://i.ytimg.com/vi/sR8vL8mQ9lY/hqdefault.jpg', '감미로운 발라드와 정통 트로트를 완벽히 소화하는 보컬리스트.', 97),
  ('yiruma', '이루마', 'Yiruma', '이루마', 'KR', 'Asia', 'solo', 'ㅇ', 'Y', 'https://i.ytimg.com/vi/7maJOI3QMu0/hqdefault.jpg', '서정적인 피아노 선율로 전 세계 리스너에게 위로를 전하는 뉴에이지 작곡가.', 90),
  ('the-beatles', '비틀즈', 'The Beatles', 'The Beatles', 'GB', 'Europe', 'band', 'ㅂ', 'T', 'https://i.ytimg.com/vi/NrgmdOz227I/hqdefault.jpg', '대중음악사의 문법을 완전히 바꾼 영국 리버풀 출신 전설적 4인조 록 밴드.', 99),
  ('queen', '퀸', 'Queen', 'Queen', 'GB', 'Europe', 'band', 'ㅋ', 'Q', 'https://i.ytimg.com/vi/fJ9rUzIMcZQ/hqdefault.jpg', '오페라적 구성과 압도적인 라이브 에너지로 시대를 초월한 록 밴드.', 98),
  ('michael-jackson', '마이클 잭슨', 'Michael Jackson', 'Michael Jackson', 'US', 'North America', 'solo', 'ㅁ', 'M', 'https://i.ytimg.com/vi/Zi_XLOBDo_Y/hqdefault.jpg', '팝·R&B·댄스·뮤직비디오의 기준을 세운 팝의 황제.', 99),
  ('michael-buble', '마이클 부블레', 'Michael Bublé', 'Michael Bublé', 'CA', 'North America', 'solo', 'ㅁ', 'M', 'https://i.ytimg.com/vi/a90tZJHBklk/hqdefault.jpg', '클래식 스윙과 빅밴드 보컬을 현대적으로 부활시킨 크루너.', 88),
  ('frank-sinatra', '프랭크 시나트라', 'Frank Sinatra', 'Frank Sinatra', 'US', 'North America', 'solo', 'ㅍ', 'F', 'https://i.ytimg.com/vi/ZEcqHA7dbwM/hqdefault.jpg', '20세기 스탠다드 재즈와 팝 보컬의 정점을 찍은 전설적 아티스트.', 93),
  ('abba', '아바', 'ABBA', 'ABBA', 'SE', 'Europe', 'group', 'ㅇ', 'A', 'https://i.ytimg.com/vi/xFrGuyw1V8s/hqdefault.jpg', '화려한 하모니와 디스코 팝 명곡으로 전 세계를 사로잡은 스웨덴 4인조 그룹.', 94),
  ('earth-wind-fire', '어스 윈드 앤 파이어', 'Earth, Wind & Fire', 'Earth, Wind & Fire', 'US', 'North America', 'band', 'ㅇ', 'E', 'https://i.ytimg.com/vi/Gs069dndIYk/hqdefault.jpg', '브라스 섹션과 펑크·디스코 그루브의 교과서로 불리는 전설적 밴드.', 91),
  ('shostakovich', '쇼스타코비치 / 앙드레 류', 'André Rieu', 'André Rieu', 'NL', 'Europe', 'orchestra', 'ㅅ', 'A', 'https://i.ytimg.com/vi/vauo4o-ExoY/hqdefault.jpg', '우아한 오케스트라 편곡으로 왈츠와 클래식의 대중화를 이끈 거장.', 87),
  ('andrea-bocelli', '안드레아 보첼리', 'Andrea Bocelli', 'Andrea Bocelli', 'IT', 'Europe', 'solo', 'ㅇ', 'A', 'https://i.ytimg.com/vi/k_C4Q0S2e8Y/hqdefault.jpg', '클래식 크로스오버와 라틴 감성으로 사랑받는 세계적 테너.', 89),
  ('glenn-miller', '글렌 밀러 오케스트라', 'Glenn Miller Orchestra', 'Glenn Miller Orchestra', 'US', 'North America', 'orchestra', 'ㄱ', 'G', 'https://i.ytimg.com/vi/6vOUYry_5Nw/hqdefault.jpg', '빅밴드 스윙 시대를 상징하며 지터벅·스윙댄스의 정석을 남긴 악단.', 85),
  ('joe-hisaishi', '히사이시 조', 'Joe Hisaishi', '久石譲', 'JP', 'Asia', 'solo', 'ㅎ', 'J', 'https://i.ytimg.com/vi/TK1Ij_-mank/hqdefault.jpg', '아름다운 영화음악과 서정적인 오케스트라 선율로 사랑받는 일본의 거장.', 92);

-- 검증된 시드 곡 38곡 (고해상도 YouTube 썸네일: https://i.ytimg.com/vi/{id}/hqdefault.jpg)
INSERT OR IGNORE INTO posts (
  wr_id, bo_table, ca_name, wr_subject, wr_artist, artist_slug, country, continent, sub_genre, release_year, era_decade, tags,
  wr_youtube_id, wr_content, story_text, listening_points, mb_id, wr_hit, like_count, play_count, is_mv
) VALUES
  (1, 'music', '가요·K-POP', '밤양갱 (Bam Yang Gang)', '비비 (BIBI)', 'bibi', 'KR', 'Asia', '인디 팝', 2024, '2020s', '발라드,왈츠풍,인기곡,드라이브', 'smdmEhkIRVc', '3/4박자 리듬과 담백한 보컬이 돋보이는 2024년 대표 히트곡.', '장기하가 작사·작곡한 곡으로, 소박한 디저트 밤양갱을 통해 관계의 아쉬움과 소중함을 담담하게 풀어냈습니다.', '후렴의 리듬감 있는 반복과 미니멀한 현악 반주의 조화를 들어보세요.', 'admin', 980, 145, 420, 1),
  (2, 'music', '가요·K-POP', '봄날 (Spring Day)', '방탄소년단 (BTS)', 'bts', 'KR', 'Asia', '얼터너티브 K-POP', 2017, '2010s', '감성,그리움,명곡,비오는날', 'xEeFrLSkMm8', '오랜 시간 차트에 머문 K-POP 대표 서정곡.', '멀어진 친구를 향한 기다림을 계절의 변화에 빗대어 표현하며 깊은 공감을 얻은 대표작입니다.', '도입부 피아노와 브리지 이후 폭발하는 코러스 사운드가 인상적입니다.', 'admin', 1240, 230, 610, 1),
  (3, 'music', '가요·K-POP', 'Love wins all', '아이유 (IU)', 'iu', 'KR', 'Asia', '팝 발라드', 2024, '2020s', '발라드,감성,보컬,추천', 'JleoAppaxi0', '미니멀한 피아노로 시작해 웅장하게 치솟는 아이유의 보컬 발라드.', '서로를 의지하는 두 존재의 이야기를 영화 같은 서사와 함께 담아낸 곡입니다.', '후반부 스트링 편곡과 섬세한 다이내믹 변화를 집중해서 감상하세요.', 'admin', 1120, 198, 530, 1),
  (4, 'music', '가요·K-POP', 'Attention', 'NewJeans', 'newjeans', 'KR', 'Asia', '이지리스닝 R&B', 2022, '2020s', '레트로,드라이브,트렌드,댄스', 'js1CtxSY38I', '그루비한 베이스와 맑은 보컬로 데뷔와 동시에 화제를 모은 곡.', '복잡한 사운드를 덜어내고 2000년대 초반 팝 알앤비의 세련된 여백미를 되살렸습니다.', '깔끔하게 떨어지는 드럼 포켓과 부드러운 코러스 화음을 즐겨보세요.', 'admin', 890, 162, 390, 1),
  (5, 'music', '가요·K-POP', 'Dynamite', '방탄소년단 (BTS)', 'bts', 'KR', 'Asia', '디스코 팝', 2020, '2020s', '디스코,신나는곡,드라이브,글로벌', 'gdZLi9oWNZg', '경쾌한 디스코 리듬으로 전 세계를 들썩이게 한 대표 히트곡.', '어려운 시기에 긍정적인 에너지를 전하고자 제작된 밝은 톤의 디스코 팝입니다.', '브라스 섹션과 후반부 전조(키업)가 만들어내는 쾌감을 느껴보세요.', 'admin', 1520, 284, 780, 1),
  (6, 'music', '가요·K-POP', '밤편지', '아이유 (IU)', 'iu', 'KR', 'Asia', '어쿠스틱 발라드', 2017, '2010s', '감성,밤산책,비오는날,명곡', 'BzYnNdJhZQw', '고요한 밤 속삭이는 듯한 통기타 발라드.', '잠들기 전 사랑하는 이의 평안을 바라는 마음을 한 편의 편지처럼 적었습니다.', '기타 핑거피킹의 섬세한 잔향과 절제된 호흡 표현이 백미입니다.', 'admin', 1050, 192, 480, 1),
  (7, 'music', '가요·K-POP', 'Hype Boy', 'NewJeans', 'newjeans', 'KR', 'Asia', '뭄바톤·팝', 2022, '2020s', '드라이브,트렌드,댄스,인기곡', '11cta61wi0g', '중독성 있는 후렴구로 사랑받는 K-POP 대표 댄스 트랙.', '다채로운 스토리텔링과 뭄바톤 리듬의 경쾌한 조화가 특징입니다.', '첫 소절부터 이어지는 리듬 바운스와 멤버별 음색 대비에 주목하세요.', 'admin', 940, 175, 440, 1),
  (8, 'music', '가요·K-POP', '좋은 날', '아이유 (IU)', 'iu', 'KR', 'Asia', '댄스 팝', 2010, '2010s', '보컬,명곡,레트로,신나는곡', 'jeqdYqsrsA0', '전설의 3단 고음으로 대중음악사에 각인된 곡.', '풋풋한 짝사랑의 감정을 화려한 오케스트레이션 팝 위에 풀어냈습니다.', '후반부 브라스와 어우러지는 3단 고음 전개의 에너지를 들어보세요.', 'admin', 870, 148, 350, 1),
  (9, 'music', '가요·K-POP', 'Gangnam Style', 'PSY', 'bts', 'KR', 'Asia', '일렉트로닉 댄스', 2012, '2010s', '글로벌,파티,신나는곡,원히트원더', '9bZkp7q19f0', '전 세계 유튜브 신드롬을 연 상징적인 K-POP 곡.', '유머러스한 메시지와 직관적인 신스 훅으로 언어의 장벽을 넘어섰습니다.', '강렬한 EDM 비트와 풍자적 연출의 조화를 감상할 수 있습니다.', 'admin', 1650, 260, 810, 1),
  (10, 'music', '가요·K-POP', 'Gee', '소녀시대', 'bts', 'KR', 'Asia', '버블검 팝', 2009, '2000s', '레트로,아이돌,신나는곡,명곡', 'U7mPqycQ0tQ', '2000년대 후반 K-POP 대중화의 문을 연 대표곡.', '반복되는 훅과 밝은 컬러감으로 아시아 전역에서 큰 사랑을 받았습니다.', '경쾌한 신스 리프와 중독성 강한 후렴 구조를 살펴보세요.', 'admin', 820, 134, 340, 1),
  (11, 'music', '트로트', '아모르 파티 (Amor Fati)', '김연자', 'kim-yeonja', 'KR', 'Asia', 'EDM 트로트', 2013, '2010s', '신나는곡,파티,응원,명곡', 'v1k6A4lP2sU', '전 세대를 하나로 묶은 국민 애창 EDM 트로트.', '운명을 사랑하라는 메시지와 폭발적인 가창력이 어우러져 뒤늦은 역주행 신화를 썼습니다.', '일렉트로닉 비트 위로 시원하게 뻗는 김연자의 성량을 감상하세요.', 'admin', 780, 129, 310, 1),
  (12, 'music', '트로트', '사랑은 늘 도망가', '임영웅', 'lim-youngwoong', 'KR', 'Asia', '발라드 트로트', 2021, '2020s', '감성,OST,발라드,추천', 'sR8vL8mQ9lY', '깊은 호소력으로 많은 사랑을 받은 감성 발라드 트랙.', '이문세의 명곡을 임영웅만의 따뜻하고 담백한 호흡으로 재해석했습니다.', '섬세한 바이브레이션과 후반부 감정선의 절제미가 돋보입니다.', 'admin', 930, 188, 460, 1),
  (13, 'music', '트로트', '막걸리 한잔', '강진', 'kim-yeonja', 'KR', 'Asia', '정통 트로트', 2019, '2010s', '인생,위로,애창곡,추천', 'w2J_s6T0r8A', '구수한 가사와 흥겨운 리듬으로 애창되는 트로트 명곡.', '아버지와의 추억과 삶의 고단함을 막걸리 한 잔에 담아낸 정겨운 노래입니다.', '리듬감 있는 꺾기와 경쾌한 후렴 박자를 즐겨보세요.', 'admin', 540, 88, 210, 1),
  (14, 'music', '팝', 'Yesterday (Remastered)', 'The Beatles', 'the-beatles', 'GB', 'Europe', '클래식 팝', 1965, '1960s', '명곡,레트로,비오는날,기타', 'NrgmdOz227I', '시대를 초월하는 대중음악사 최고의 어쿠스틱 발라드.', '폴 매카트니가 꿈속에서 떠올린 멜로디에 현악 4중주 편곡을 더해 완성했습니다.', '담백한 어쿠스틱 기타와 절제된 스트링의 따뜻한 울림을 느껴보세요.', 'admin', 1180, 215, 520, 1),
  (15, 'music', '팝', 'Hey Jude', 'The Beatles', 'the-beatles', 'GB', 'Europe', '팝 록', 1968, '1960s', '응원,명곡,떼창,레트로', 'A_MjCqQoLLA', '전 세계가 함께 따라 부르는 위로와 연대의 송가.', '힘든 시간을 겪는 이에게 건네는 따뜻한 위로가 4분간의 코다로 확장됩니다.', '후반부 ‘Na-na-na’ 합창의 폭발적인 에너지를 감상하세요.', 'admin', 960, 174, 410, 1),
  (16, 'music', '팝', 'Billie Jean', 'Michael Jackson', 'michael-jackson', 'US', 'North America', '팝·펑크', 1982, '1980s', '디스코,레트로,드라이브,댄스', 'Zi_XLOBDo_Y', '전설적인 베이스라인 하나로 시작하는 팝의 교본.', '치밀한 리듬 프로그래밍과 문워크 퍼포먼스로 대중음악의 시각적 혁명을 이끌었습니다.', '첫 4마디 드럼과 신스 베이스의 완벽한 그루브에 귀 기울이세요.', 'admin', 1410, 251, 690, 1),
  (17, 'music', '팝', 'Thriller', 'Michael Jackson', 'michael-jackson', 'US', 'North America', '팝·댄스', 1982, '1980s', '레트로,파티,글로벌,명곡', 'sOnqjkJTMaA', '뮤직비디오의 개념을 바꾼 1980년대 아이콘.', '영화적 스토리텔링과 펑키한 리듬 편곡이 결합된 불멸의 히트작입니다.', '신스 베이스와 코러스, 내레이션 구성을 함께 즐겨보세요.', 'admin', 1120, 196, 480, 1),
  (18, 'music', '팝', 'Blinding Lights', 'The Weeknd', 'michael-jackson', 'CA', 'North America', '신스웨이브 팝', 2019, '2010s', '드라이브,레트로,신나는곡,글로벌', '4NRXx6U8ABQ', '1980년대 신스웨이브를 현대적으로 부활시킨 메가 히트.', '네온사인 아래 밤을 질주하는 듯한 속도감과 강렬한 신스 리프가 특징입니다.', '질주하는 아르페지오 신스와 드럼 머신 사운드의 밸런스가 뛰어납니다.', 'admin', 1290, 224, 620, 1),
  (19, 'music', '팝', 'Shape of You', 'Ed Sheeran', 'the-beatles', 'GB', 'Europe', '어쿠스틱 팝', 2017, '2010s', '신나는곡,드라이브,글로벌,댄스', 'JGwWNGJdvx8', '미니멀한 루프 사운드로 세계를 휩쓴 글로벌 히트곡.', '마림바 스타일의 신스 리프가 곡 전체를 경쾌하게 견인합니다.', '보컬의 리드미컬한 랩·싱잉과 깔끔한 퍼커션 패턴에 주목하세요.', 'admin', 1350, 210, 640, 1),
  (20, 'music', '록', 'Bohemian Rhapsody', 'Queen', 'queen', 'GB', 'Europe', '프로그레시브 록', 1975, '1970s', '명곡,오페라,보컬,레트로', 'fJ9rUzIMcZQ', '록과 오페라를 결합한 6분간의 음악적 서사시.', '발라드, 오페라, 하드 록이 쉴 틈 없이 교차하는 전무후무한 구성의 걸작입니다.', '수십 트랙을 겹쳐 쌓은 보컬 하모니와 기타 솔로의 드라마를 감상하세요.', 'admin', 1580, 290, 790, 1),
  (21, 'music', '록', 'Don’t Stop Me Now', 'Queen', 'queen', 'GB', 'Europe', '클래식 록', 1978, '1970s', '신나는곡,드라이브,파티,응원', 'HgzGwKwLmgM', '들을수록 아드레날린이 솟아오르는 록 앤섬.', '피아노와 프레디 머큐리의 보컬이 폭발적인 질주감을 만들어냅니다.', '드럼이 들어오며 템포감이 치솟는 도입부를 놓치지 마세요.', 'admin', 1020, 185, 490, 1),
  (22, 'music', '록', 'Hotel California', 'Eagles', 'queen', 'US', 'North America', '소프트 록', 1976, '1970s', '기타,명곡,레트로,드라이브', '09839DpTctU', '전설적인 트윈 기타 솔로로 기억되는 록 명곡.', '은유적인 가사와 몽환적인 코드 진행이 깊은 여운을 남깁니다.', '후반부 두 대의 기타가 주고받는 화음 솔로가 압권입니다.', 'admin', 1150, 204, 540, 1),
  (23, 'music', '록', 'Smells Like Teen Spirit', 'Nirvana', 'queen', 'US', 'North America', '그런지 록', 1991, '1990s', '레트로,에너지,명곡,밴드', 'hTWKbfoikeg', '1990년대 얼터너티브 록 혁명을 선언한 곡.', '고요한 벌스와 폭발적인 코러스의 대비가 강렬한 카타르시스를 줍니다.', '거친 기타 리프와 스트레이트한 드럼 어택을 느껴보세요.', 'admin', 880, 152, 370, 1),
  (24, 'music', '일렉트로닉·디스코', 'Dancing Queen', 'ABBA', 'abba', 'SE', 'Europe', '디스코 팝', 1976, '1970s', '디스코,레트로,파티,신나는곡', 'xFrGuyw1V8s', '반세기가 지나도 빛바래지 않는 디스코의 정수.', '화려한 피아노 글리산도와 완벽한 보컬 하모니가 행복감을 선사합니다.', '곡 전체에 흐르는 포온더플로어 리듬과 코러스 편곡을 감상하세요.', 'admin', 1110, 194, 510, 1),
  (25, 'music', '일렉트로닉·디스코', 'September', 'Earth, Wind & Fire', 'earth-wind-fire', 'US', 'North America', '펑크·디스코', 1978, '1970s', '디스코,파티,신나는곡,드라이브', 'Gs069dndIYk', '첫 음부터 미소 짓게 만드는 영원한 디스코 클래식.', '브라스 섹션과 경쾌한 팔세토 코러스가 어우러진 완벽한 댄스 트랙입니다.', '기타 커팅과 베이스라인이 맞물리는 펑키한 리듬감을 즐겨보세요.', 'admin', 1200, 218, 560, 1),
  (26, 'music', '일렉트로닉·디스코', 'Take On Me', 'a-ha', 'abba', 'NO', 'Europe', '신스팝', 1984, '1980s', '레트로,원히트원더,드라이브,신나는곡', 'djV11Xbc914', '스케치 애니메이션 뮤직비디오와 신스 리프의 전설.', '상쾌한 신디사이저 멜로디와 폭발적인 가성 보컬이 1980년대를 상징합니다.', '후렴의 극적인 음역 도약을 감상 포인트로 추천합니다.', 'admin', 1070, 189, 495, 1),
  (27, 'music', 'R&B·힙합', 'I Will Always Love You', 'Whitney Houston', 'michael-jackson', 'US', 'North America', '소울 발라드', 1992, '1990s', '발라드,보컬,OST,명곡', '3JWTaaS7LdU', '영화 보디가드와 함께 세계적 신드롬을 일으킨 명곡.', '아카펠라 도입부에서 웅장한 클라이맥스로 이어지는 보컬의 교과서입니다.', '드럼이 터지는 순간의 폭발적인 다이내믹을 느껴보세요.', 'admin', 1190, 212, 530, 1),
  (28, 'music', 'R&B·힙합', 'Uptown Funk', 'Mark Ronson ft. Bruno Mars', 'earth-wind-fire', 'US', 'North America', '펑크·팝', 2014, '2010s', '파티,신나는곡,드라이브,댄스', 'OPf0YbXqDm0', '올드스쿨 펑크와 브라스 사운드를 부활시킨 히트곡.', '에너지 넘치는 브레이크다운과 훅으로 파티의 필수 트랙이 되었습니다.', '타이트한 브라스 히트와 베이스 슬랩의 호흡이 일품입니다.', 'admin', 1320, 236, 650, 1),
  (29, 'music', '댄스스포츠', 'Sway (Quien Sera)', 'Michael Bublé', 'michael-buble', 'CA', 'North America', '차차차·라틴', 2003, '2000s', '댄스스포츠,차차차,라틴,연습곡', 'a90tZJHBklk', '차차차 및 라틴 댄스스포츠 연습곡의 스탠다드.', '멕시코 라틴 클래식을 세련된 빅밴드 스윙 사운드로 재탄생시켰습니다.', '또렷한 4/4박자 강세 덕분에 댄스스포츠 스텝 카운트에 최적입니다.', 'admin', 760, 132, 390, 1),
  (30, 'music', '왈츠', 'The Second Waltz (Op. 99a)', 'Shostakovich / André Rieu', 'shostakovich', 'NL', 'Europe', '비엔나 왈츠', 1994, '1990s', '왈츠,댄스스포츠,클래식,연습곡', 'vauo4o-ExoY', '우아한 3/4박자 리듬의 대표 왈츠 명곡.', '우아하면서도 서정적인 선율로 비엔나 왈츠와 슬로우 왈츠 무대에 자주 쓰입니다.', '1박을 묵직하게 짚고 2·3박을 가볍게 넘기는 왈츠 리듬을 느껴보세요.', 'admin', 840, 151, 415, 1),
  (31, 'music', '룸바', 'Besame Mucho', 'Andrea Bocelli', 'andrea-bocelli', 'IT', 'Europe', '룸바·라틴', 2006, '2000s', '룸바,댄스스포츠,라틴,감성', 'k_C4Q0S2e8Y', '부드럽고 로맨틱한 인터내셔널 룸바 연습곡.', '깊은 감성의 테너 보컬과 라틴 기타 편곡이 절묘하게 어우러집니다.', '느린 4/4박자의 서정적인 흐름을 따라 부드럽게 감상하세요.', 'admin', 690, 118, 325, 1),
  (32, 'music', '지터벅', 'In the Mood', 'Glenn Miller Orchestra', 'glenn-miller', 'US', 'North America', '스윙·지터벅', 1939, '1960s', '지터벅,스윙,댄스스포츠,연습곡', '6vOUYry_5Nw', '경쾌한 빅밴드 스윙으로 지터벅·자이브의 정석.', '브라스 섹션의 흥겨운 콜 앤드 리스폰스가 몸을 절로 움직이게 합니다.', '바운스감 있는 스윙 리듬을 따라 경쾌한 템포를 즐겨보세요.', 'admin', 720, 126, 360, 1),
  (33, 'music', '댄스스포츠', 'Feeling Good', 'Michael Bublé', 'michael-buble', 'CA', 'North America', '폭스트롯·탱고', 2005, '2000s', '댄스스포츠,재즈,보컬,드라이브', 'Edwsf-8F3sI', '드라마틱한 빅밴드 편곡의 모던 재즈 보컬 트랙.', '아카펠라 도입부 뒤 웅장한 브라스가 폭발하는 극적인 전개가 매력적입니다.', '풍성한 혼 섹션과 자신감 넘치는 보컬 프레이징에 집중해 보세요.', 'admin', 640, 108, 290, 1),
  (34, 'music', '재즈·클래식', 'Fly Me to the Moon', 'Frank Sinatra', 'frank-sinatra', 'US', 'North America', '스탠다드 재즈', 1964, '1960s', '재즈,명곡,라운지,레트로', 'ZEcqHA7dbwM', '재즈 스탠다드의 정점으로 불리는 불멸의 명곡.', '카운트 베이시 오케스트라의 스윙 편곡과 시나트라의 여유로운 보컬이 완벽합니다.', '워킹 베이스라인과 라이드 심벌의 클래식 스윙감을 감상하세요.', 'admin', 910, 165, 430, 1),
  (35, 'music', '재즈·클래식', 'What a Wonderful World', 'Louis Armstrong', 'frank-sinatra', 'US', 'North America', '보컬 재즈', 1967, '1960s', '위로,명곡,재즈,비오는날', 'rBrd_3VMC3c', '세상을 향한 따뜻한 시선이 담긴 영원한 명곡.', '허스키하면서도 포근한 목소리가 일상의 작은 아름다움을 일깨워 줍니다.', '담백한 스트링 반주와 진심 어린 호흡 표현에 귀를 기울여 보세요.', 'admin', 870, 159, 410, 1),
  (36, 'music', 'OST·뉴에이지', 'River Flows in You', '이루마 (Yiruma)', 'yiruma', 'KR', 'Asia', '피아노 뉴에이지', 2001, '2000s', '피아노,휴식,감성,비오는날', '7maJOI3QMu0', '전 세계에서 연주되는 대표 피아노 뉴에이지 곡.', '맑고 서정적인 아르페지오가 강물처럼 잔잔히 흘러가는 느낌을 줍니다.', '반복되는 주제 선율 속 미묘한 강약 조절이 깊은 위로를 전합니다.', 'admin', 1140, 206, 540, 1),
  (37, 'music', 'OST·뉴에이지', 'Summer', 'Joe Hisaishi', 'joe-hisaishi', 'JP', 'Asia', '영화 OST', 1999, '1990s', 'OST,드라이브,휴식,명곡', 'l0JbaZ7Vq2Y', '여름날의 청량함과 아련함을 동시에 담은 피아노 명곡.', '영화 기쿠지로의 여름 메인 테마로, 단순하지만 잊히지 않는 선율이 특징입니다.', '스타카토 피아노의 경쾌함과 중반부 현악 전개의 여운을 느껴보세요.', 'admin', 980, 179, 470, 1),
  (38, 'music', '곡 이야기·감상 포인트', 'One Summer’s Day', 'Joe Hisaishi', 'joe-hisaishi', 'JP', 'Asia', '스토리 OST', 2001, '2000s', 'OST,감성,곡이야기,명곡', 'TK1Ij_-mank', '센과 치히로의 행방불명을 여는 서정적 오프닝 테마.', '낯선 세계로 발을 들이는 설렘과 그리움을 맑은 피아노 터치와 관현악으로 그렸습니다.', '곡 초반의 고요한 여백과 후반부 오케스트라의 웅장한 확장을 비교하며 들어보세요.', 'admin', 920, 168, 435, 1);

-- 매거진 · 게시판 5종 샘플 글 (SEO Article JSON-LD 대상)
INSERT OR IGNORE INTO posts (wr_id, bo_table, ca_name, wr_subject, wr_artist, wr_content, story_text, mb_id, wr_hit, is_mv) VALUES
  (101, 'news', '업계 소식', '2026년 글로벌 댄스스포츠·레트로 디스코 리바이벌 트렌드', '뮤직에디터', '전 세계 플레이리스트에서 1970~1980년대 디스코와 댄스스포츠 스탠다드 트랙의 재발견이 이어지고 있습니다.', '숏폼 챌린지와 아날로그 감성 회복으로 ABBA, Earth Wind & Fire, Michael Bublé의 스윙·디스코 곡들이 젊은 세대에게도 새롭게 소비되고 있습니다.', 'admin', 312, 0),
  (102, 'new-releases', 'K-POP', '감성 발라드와 미니멀 R&B가 주목받는 이번 시즌 추천 신곡 흐름', '뮤직에디터', '과한 사운드 대신 보컬과 피아노, 어쿠스틱 기타에 집중한 이지리스닝 트랙들이 강세를 보이고 있습니다.', '출퇴근길과 밤 시간대에 편안하게 듣기 좋은 템포의 곡들이 차트 상위권을 지키며 긴 생명력을 보여줍니다.', 'admin', 248, 0),
  (103, 'history', '시대별 흐름', '1960s 비틀즈에서 2020s K-POP까지: 팝 사운드의 진화사', '뮤직에디터', '기타 밴드 사운드에서 신디사이저, 디지털 프로덕션으로 이어진 60년 대중음악의 흐름을 짚어봅니다.', '기술의 발전은 언제나 새로운 장르를 낳았지만, 마음을 울리는 멜로디의 힘은 변하지 않았습니다.', 'admin', 425, 0),
  (104, 'guide', '댄스스포츠', '초보자를 위한 왈츠·룸바·차차차·지터벅 박자와 BPM 가이드', '뮤직에디터', '댄스스포츠 종목별 기본 박자와 추천 연습곡을 한눈에 정리했습니다.', '왈츠는 3/4박자(약 84~90 BPM), 룸바는 느린 4/4박자(약 100~104 BPM), 차차차는 경쾌한 4/4박자(약 120~128 BPM), 지터벅은 스윙감 있는 빠른 템포가 기본입니다.', 'admin', 530, 0),
  (105, 'community', '곡 추천', '비 오는 날 밤에 듣기 좋은 인생 피아노·발라드 곡 추천해요!', '뮤직에디터', '이루마의 River Flows in You와 아이유의 밤편지를 연달아 들으면 마음이 정말 편안해집니다. 여러분의 비 오는 날 추천곡도 댓글로 남겨주세요!', '개인적인 감상과 사연을 함께 나누는 자유 게시판 샘플 글입니다.', 'admin', 190, 0);

-- 연도별 스토리 아카이브 6종 (벅스 연도별 스타일)
INSERT OR IGNORE INTO era_stories (year, era_decade, keyword_title, category_label, story_text, featured_wr_id) VALUES
  (2024, '2020s', '담백한 서사와 감성 보컬의 해', '2024년 베스트 가요', '화려한 퍼포먼스 경쟁 속에서도 비비의 밤양갱과 아이유의 Love wins all처럼 서정적인 멜로디와 진정성 있는 보컬이 대중의 마음을 사로잡은 한 해였습니다. 듣기 편한 이지리스닝과 왈츠풍 리듬이 재조명받았습니다.', 1),
  (2022, '2020s', 'Y2K 이지리스닝 신드롬의 시작', '2022년 베스트 K-POP', 'NewJeans의 등장과 함께 2000년대 초반 팝 알앤비의 미니멀한 감성이 전 세계 차트를 휩쓸었습니다. 강렬한 비트보다 자연스러운 리듬과 맑은 음색이 새로운 트렌드로 자리 잡았습니다.', 4),
  (2017, '2010s', '위로와 공감의 서정 명곡들', '2017년 베스트 명곡', '방탄소년단의 봄날, 아이유의 밤편지처럼 일상의 지친 마음을 어루만지는 따뜻한 노래들이 유독 큰 사랑을 받았습니다. 이 시기의 곡들은 지금도 계절이 바뀔 때마다 꾸준히 역주행하며 회자됩니다.', 2),
  (1994, '1990s', '클래식·OST와 장르 크로스오버', '1990년대 베스트 클래식', '앙드레 류의 오케스트라와 영화 음악 거장들이 대중의 일상 속으로 들어온 시기입니다. 우아한 왈츠와 서정적인 피아노 선율이 전 세계 무대와 방송을 통해 친숙한 명곡으로 자리 잡았습니다.', 30),
  (1982, '1980s', 'MTV와 팝의 황금기 폭발', '1982년 베스트 팝', '마이클 잭슨의 Billie Jean과 Thriller가 수록된 앨범이 발매되며 대중음악은 듣는 예술에서 보고 즐기는 종합 예술로 진화했습니다. 신디사이저와 펑크 베이스가 1980년대 사운드의 상징이 되었습니다.', 16),
  (1975, '1970s', '록 오페라와 디스코의 황금시대', '1970년대 베스트 록', 'Queen의 Bohemian Rhapsody가 록 음악의 예술적 한계를 깨뜨렸고, ABBA와 Earth, Wind & Fire의 디스코 사운드가 전 세계 댄스 플로어를 뜨겁게 달군 전설적인 시대였습니다.', 20);

-- 샘플 댓글
INSERT OR IGNORE INTO comments (co_id, wr_id, mb_id, co_content) VALUES
  (1, 30, 'admin', '3/4박자 카운트가 또렷해서 왈츠 기본 스텝 연습용으로 아주 좋습니다.'),
  (2, 32, 'admin', '지터벅 입문자도 박자 맞추기 쉬운 대표 스윙 곡입니다.'),
  (3, 1, 'admin', '담백한 왈츠 리듬 덕분에 질리지 않고 계속 듣게 됩니다.');

-- 향후 쇼핑몰 확장용 비활성 샘플 상품
INSERT OR IGNORE INTO shop_products (it_id, ca_id, it_name, it_price, it_stock, it_desc, it_use) VALUES
  ('ITEM-001', '10', '댄스스포츠 리듬 가이드북 (추후 오픈)', 15000, 999, '쇼핑몰 모듈 활성화 시 판매 예정인 샘플 상품입니다.', 0);
