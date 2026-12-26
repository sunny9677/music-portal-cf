-- =====================================================================
-- music-portal-cf v1 → v2 안전한 무손실 마이그레이션 스크립트
-- 기존 회원(members), 세션(sessions), 곡/글(posts), 댓글(comments),
-- 포인트(point_logs), 쇼핑몰(shop_*) 데이터를 유지하면서 v2 스키마로 확장합니다.
-- =====================================================================

PRAGMA foreign_keys = ON;

-- 1. posts 테이블 확장 컬럼 추가 (SQLite D1용)
-- 이미 컬럼이 존재하는 경우 개별 실행 시 해당 줄만 건너뛰세요.
ALTER TABLE posts ADD COLUMN artist_slug TEXT;
ALTER TABLE posts ADD COLUMN country TEXT NOT NULL DEFAULT 'KR';
ALTER TABLE posts ADD COLUMN continent TEXT NOT NULL DEFAULT 'Asia';
ALTER TABLE posts ADD COLUMN sub_genre TEXT NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN release_year INTEGER;
ALTER TABLE posts ADD COLUMN era_decade TEXT NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN tags TEXT NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN story_text TEXT NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN listening_points TEXT NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN like_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE posts ADD COLUMN play_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE posts ADD COLUMN is_mv INTEGER NOT NULL DEFAULT 1;
ALTER TABLE posts ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE posts ADD COLUMN last_checked_at TEXT;

-- 2. boards 테이블 설명 컬럼 추가
ALTER TABLE boards ADD COLUMN bo_desc TEXT NOT NULL DEFAULT '';

-- 3. 필수 버그 수정: '악보·가사' 카테고리 제거 → '곡 이야기·감상 포인트'로 안전 이관
UPDATE posts SET ca_name = '곡 이야기·감상 포인트' WHERE ca_name = '악보·가사';
UPDATE boards
SET bo_categories = '가요·K-POP|팝|록|R&B·힙합|일렉트로닉·디스코|댄스스포츠|왈츠|룸바|지터벅|트로트|재즈·클래식|OST·뉴에이지|곡 이야기·감상 포인트',
    bo_desc = '전 세계 명곡과 감상 포인트를 탐색하는 메인 디렉토리'
WHERE bo_table = 'music';

-- 4. v2 신규 테이블 생성 (기존 데이터 영향 없음)
CREATE TABLE IF NOT EXISTS login_attempts (
  attempt_key   TEXT PRIMARY KEY,
  fail_count    INTEGER NOT NULL DEFAULT 0,
  locked_until  TEXT,
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS artists (
  artist_slug  TEXT PRIMARY KEY,
  name_ko      TEXT NOT NULL,
  name_en      TEXT NOT NULL,
  name_local   TEXT NOT NULL DEFAULT '',
  country      TEXT NOT NULL DEFAULT 'KR',
  continent    TEXT NOT NULL DEFAULT 'Asia',
  artist_type  TEXT NOT NULL DEFAULT 'solo',
  initial_ko   TEXT NOT NULL DEFAULT '',
  initial_en   TEXT NOT NULL DEFAULT '',
  image_url    TEXT NOT NULL DEFAULT '',
  bio          TEXT NOT NULL DEFAULT '',
  popularity   INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS favorites (
  mb_id       TEXT NOT NULL,
  wr_id       INTEGER NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (mb_id, wr_id),
  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE,
  FOREIGN KEY (wr_id) REFERENCES posts(wr_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS play_history (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  mb_id       TEXT NOT NULL,
  wr_id       INTEGER NOT NULL,
  played_at   TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE,
  FOREIGN KEY (wr_id) REFERENCES posts(wr_id) ON DELETE CASCADE
);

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

-- 5. 인덱스 추가
CREATE INDEX IF NOT EXISTS idx_artists_init_ko ON artists(initial_ko);
CREATE INDEX IF NOT EXISTS idx_artists_init_en ON artists(initial_en);
CREATE INDEX IF NOT EXISTS idx_artists_pop ON artists(popularity DESC);
CREATE INDEX IF NOT EXISTS idx_posts_era ON posts(era_decade, wr_hit DESC);
CREATE INDEX IF NOT EXISTS idx_posts_country ON posts(country, wr_hit DESC);
CREATE INDEX IF NOT EXISTS idx_posts_artist ON posts(artist_slug);
CREATE INDEX IF NOT EXISTS idx_posts_hit ON posts(wr_hit DESC);
CREATE INDEX IF NOT EXISTS idx_play_mb ON play_history(mb_id, played_at DESC);

-- 6. 매거진 · 게시판 5종 추가 등록
INSERT OR IGNORE INTO boards (bo_table, bo_subject, bo_categories, bo_read_level, bo_write_level, bo_desc) VALUES
  ('news', '음악 뉴스', '공연·투어|차트 이슈|업계 소식', 1, 10, '최신 음악계 소식, 페스티벌, 공연 이슈'),
  ('new-releases', '신곡·새 앨범', 'K-POP|팝|재즈·클래식', 1, 10, '주목할 만한 신곡과 앨범 리뷰'),
  ('history', '음악의 역사', '시대별 흐름|명반 이야기|아티스트 연대기', 1, 10, '1960년대부터 현재까지 음악사의 결정적 순간들'),
  ('guide', '장르·용어 백과', '장르 계보|리듬·악기|댄스스포츠', 1, 10, '장르 특징, 템포(BPM), 리듬 구조와 감상 백과'),
  ('community', '자유·추천', '곡 추천|감상 수다|질문·정보', 1, 1, '회원들이 자유롭게 곡을 추천하고 감상을 나누는 공간');

-- 7. 기존 v1 시드 곡들에 대한 안전한 기본 메타데이터 보강
UPDATE posts SET era_decade = '2020s', artist_slug = 'bibi', country = 'KR', continent = 'Asia' WHERE wr_youtube_id = 'smdmEhkIRVc' AND era_decade = '';
UPDATE posts SET era_decade = '2010s', artist_slug = 'bts', country = 'KR', continent = 'Asia' WHERE wr_youtube_id = 'xEeFrLSkMm8' AND era_decade = '';
UPDATE posts SET era_decade = '1960s', artist_slug = 'the-beatles', country = 'GB', continent = 'Europe' WHERE wr_youtube_id = 'NrgmdOz227I' AND era_decade = '';
UPDATE posts SET era_decade = '2010s', artist_slug = 'kim-yeonja', country = 'KR', continent = 'Asia' WHERE wr_youtube_id = 'v1k6A4lP2sU' AND era_decade = '';
UPDATE posts SET era_decade = '2000s', artist_slug = 'michael-buble', country = 'CA', continent = 'North America' WHERE wr_youtube_id = 'a90tZJHBklk' AND era_decade = '';
UPDATE posts SET era_decade = '1990s', artist_slug = 'shostakovich', country = 'NL', continent = 'Europe' WHERE wr_youtube_id = 'vauo4o-ExoY' AND era_decade = '';
UPDATE posts SET era_decade = '2000s', artist_slug = 'andrea-bocelli', country = 'IT', continent = 'Europe' WHERE wr_youtube_id = 'k_C4Q0S2e8Y' AND era_decade = '';
UPDATE posts SET era_decade = '1960s', artist_slug = 'glenn-miller', country = 'US', continent = 'North America' WHERE wr_youtube_id = '6vOUYry_5Nw' AND era_decade = '';
UPDATE posts SET era_decade = '1960s', artist_slug = 'frank-sinatra', country = 'US', continent = 'North America' WHERE wr_youtube_id = 'ZEcqHA7dbwM' AND era_decade = '';
UPDATE posts SET era_decade = '2000s', artist_slug = 'yiruma', country = 'KR', continent = 'Asia' WHERE wr_youtube_id = '7maJOI3QMu0' AND era_decade = '';

-- 8. 기본 아티스트 및 연도별 스토리 시드 보충 (중복 무시)
INSERT OR IGNORE INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity) VALUES
  ('bibi', '비비', 'BIBI', '비비', 'KR', 'Asia', 'solo', 'ㅂ', 'B', 'https://i.ytimg.com/vi/smdmEhkIRVc/hqdefault.jpg', '독보적인 음색과 스토리텔링으로 R&B와 왈츠풍 팝을 넘나드는 싱어송라이터.', 92),
  ('bts', '방탄소년단', 'BTS', '방탄소년단', 'KR', 'Asia', 'group', 'ㅂ', 'B', 'https://i.ytimg.com/vi/xEeFrLSkMm8/hqdefault.jpg', '서정적 가사와 완성도 높은 퍼포먼스로 글로벌 K-POP을 이끈 7인조 그룹.', 99),
  ('the-beatles', '비틀즈', 'The Beatles', 'The Beatles', 'GB', 'Europe', 'band', 'ㅂ', 'T', 'https://i.ytimg.com/vi/NrgmdOz227I/hqdefault.jpg', '대중음악사의 문법을 바꾼 전설적 4인조 록 밴드.', 99),
  ('kim-yeonja', '김연자', 'Kim Yeon-ja', '김연자', 'KR', 'Asia', 'solo', 'ㄱ', 'K', 'https://i.ytimg.com/vi/v1k6A4lP2sU/hqdefault.jpg', '압도적인 성량과 EDM 트로트로 사랑받는 국민 가수.', 86),
  ('michael-buble', '마이클 부블레', 'Michael Bublé', 'Michael Bublé', 'CA', 'North America', 'solo', 'ㅁ', 'M', 'https://i.ytimg.com/vi/a90tZJHBklk/hqdefault.jpg', '클래식 스윙과 빅밴드 보컬을 현대적으로 부활시킨 크루너.', 88),
  ('shostakovich', '쇼스타코비치 / 앙드레 류', 'André Rieu', 'André Rieu', 'NL', 'Europe', 'orchestra', 'ㅅ', 'A', 'https://i.ytimg.com/vi/vauo4o-ExoY/hqdefault.jpg', '우아한 오케스트라 편곡으로 왈츠의 대중화를 이끈 거장.', 87),
  ('andrea-bocelli', '안드레아 보첼리', 'Andrea Bocelli', 'Andrea Bocelli', 'IT', 'Europe', 'solo', 'ㅇ', 'A', 'https://i.ytimg.com/vi/k_C4Q0S2e8Y/hqdefault.jpg', '클래식 크로스오버와 라틴 감성으로 사랑받는 세계적 테너.', 89),
  ('glenn-miller', '글렌 밀러 오케스트라', 'Glenn Miller Orchestra', 'Glenn Miller Orchestra', 'US', 'North America', 'orchestra', 'ㄱ', 'G', 'https://i.ytimg.com/vi/6vOUYry_5Nw/hqdefault.jpg', '빅밴드 스윙 시대를 상징하는 악단.', 85),
  ('frank-sinatra', '프랭크 시나트라', 'Frank Sinatra', 'Frank Sinatra', 'US', 'North America', 'solo', 'ㅍ', 'F', 'https://i.ytimg.com/vi/ZEcqHA7dbwM/hqdefault.jpg', '20세기 스탠다드 재즈와 팝 보컬의 정점을 찍은 전설.', 93),
  ('yiruma', '이루마', 'Yiruma', '이루마', 'KR', 'Asia', 'solo', 'ㅇ', 'Y', 'https://i.ytimg.com/vi/7maJOI3QMu0/hqdefault.jpg', '서정적인 피아노 선율로 사랑받는 뉴에이지 작곡가.', 90);

INSERT OR IGNORE INTO era_stories (year, era_decade, keyword_title, category_label, story_text) VALUES
  (2024, '2020s', '담백한 서사와 감성 보컬의 해', '2024년 베스트 가요', '서정적인 멜로디와 진정성 있는 보컬, 왈츠풍 리듬이 대중의 큰 사랑을 받은 한 해였습니다.'),
  (2017, '2010s', '위로와 공감의 서정 명곡들', '2017년 베스트 명곡', '지친 일상을 어루만지는 따뜻한 노래들이 긴 생명력을 보이며 사랑받은 시기입니다.'),
  (1994, '1990s', '클래식·OST와 장르 크로스오버', '1990년대 베스트 클래식', '오케스트라와 영화 음악이 대중의 일상 속으로 들어온 시기입니다.'),
  (1982, '1980s', 'MTV와 팝의 황금기 폭발', '1982년 베스트 팝', '대중음악이 듣는 예술에서 보고 즐기는 종합 예술로 진화한 전환점입니다.');
