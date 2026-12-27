-- =====================================================================
-- music-portal-cf v3 → v3.1 안전한 무손실 마이그레이션 스크립트
-- 기존 회원, 곡, 댓글, 아티스트, 연도 스토리, 환경설정 데이터를 절대 삭제하지 않습니다.
-- =====================================================================

PRAGMA foreign_keys = ON;

-- 1. boards: 게시판별 승인제 토글 컬럼 추가 (0=즉시게시, 1=승인대기)
ALTER TABLE boards ADD COLUMN bo_use_approval INTEGER NOT NULL DEFAULT 0;

-- 기본 정책: community만 즉시 게시(0), 나머지 5개 게시판 + music은 승인제(1)
UPDATE boards SET bo_use_approval = 0 WHERE bo_table = 'community';
UPDATE boards SET bo_use_approval = 1 WHERE bo_table IN ('music', 'news', 'new-releases', 'history', 'guide');

-- 2. posts: 논스톱 모음(1h+) + 승인 워크플로(wr_status) + i18n 확장 슬롯 컬럼 추가
ALTER TABLE posts ADD COLUMN content_type TEXT NOT NULL DEFAULT 'song'; -- 'song' | 'mix'
ALTER TABLE posts ADD COLUMN duration_min INTEGER;
ALTER TABLE posts ADD COLUMN wr_status TEXT NOT NULL DEFAULT 'published'; -- 'published' | 'pending' | 'rejected' | 'hidden'
ALTER TABLE posts ADD COLUMN wr_lang TEXT NOT NULL DEFAULT 'ko';
ALTER TABLE posts ADD COLUMN title_en TEXT;
ALTER TABLE posts ADD COLUMN title_ko TEXT;
ALTER TABLE posts ADD COLUMN artist_en TEXT;

-- 기존 게시글은 모두 공개(published) 상태 유지
UPDATE posts SET wr_status = 'published' WHERE wr_status IS NULL OR wr_status = '';
UPDATE posts SET content_type = 'song' WHERE content_type IS NULL OR content_type = '';

-- 3. 조회 성능 인덱스
CREATE INDEX IF NOT EXISTS idx_posts_wr_status ON posts(wr_status, bo_table, wr_hit DESC);
CREATE INDEX IF NOT EXISTS idx_posts_content_type ON posts(content_type, wr_status);

-- 4. 논스톱 모음 (1h+) 샘플 믹스 3건 추가 (기존 곡 ID 충돌 방지)
INSERT OR IGNORE INTO posts (
  wr_id, bo_table, ca_name, content_type, duration_min, wr_status, wr_lang,
  wr_subject, wr_artist, title_en, artist_en, country, continent, sub_genre, release_year, era_decade, tags,
  wr_youtube_id, wr_content, story_text, listening_points, mb_id, wr_hit, like_count, play_count, is_mv
) VALUES
  (201, 'music', 'OST·뉴에이지', 'mix', 65, 'published', 'ko',
   '[논스톱 1시간+] 지브리·피아노 감성 모음집', 'Various Artists', 'Studio Ghibli Piano Collection (1h+)', 'Various Artists',
   'JP', 'Asia', '피아노 믹스', 2024, '2020s', '모음,피아노,휴식,집중,1시간',
   '7maJOI3QMu0', '공부·휴식·독서할 때 틀어두기 좋은 서정적 피아노 논스톱 모음입니다.',
   '잔잔한 뉴에이지와 영화 음악 피아노 테마를 한 시간 이상 끊김 없이 감상할 수 있도록 구성했습니다.',
   '도입부의 잔잔한 템포에서 중반부 오케스트레이션으로 자연스럽게 이어집니다.',
   'admin', 610, 94, 280, 0),
  (202, 'music', '댄스스포츠', 'mix', 72, 'published', 'ko',
   '[논스톱 1시간+] 왈츠·룸바·차차차 댄스스포츠 연습 모음', 'Ballroom Mix', 'Ballroom Dance Practice Mix (1h+)', 'Ballroom Mix',
   'CA', 'North America', '댄스스포츠 믹스', 2023, '2020s', '모음,댄스스포츠,왈츠,룸바,연습곡',
   'a90tZJHBklk', '댄스스포츠 동호회·수업 연습용 1시간 논스톱 스탠다드/라틴 모음입니다.',
   '또렷한 박자 카운트와 안정적인 템포(BPM)의 대표 스탠다드 트랙들을 연속으로 담았습니다.',
   '3/4박자 왈츠와 4/4박자 라틴 리듬 전환 구간을 집중 연습해 보세요.',
   'admin', 540, 82, 230, 0),
  (203, 'music', '일렉트로닉·디스코', 'mix', 68, 'published', 'ko',
   '[논스톱 1시간+] 1980s 레트로 디스코·드라이브 모음', 'Retro Classics', '1980s Retro Disco Drive Mix (1h+)', 'Retro Classics',
   'US', 'North America', '디스코 믹스', 1985, '1980s', '모음,레트로,디스코,드라이브,신나는곡',
   'Gs069dndIYk', '야간 드라이브와 홈파티 분위기를 살려주는 1980년대 디스코 논스톱 모음.',
   '펑키한 베이스라인과 브라스 섹션이 돋보이는 글로벌 명곡들을 엮었습니다.',
   '신스 리프와 포온더플로어 비트의 신나는 그루브를 즐겨보세요.',
   'admin', 720, 118, 340, 0);
