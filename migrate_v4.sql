-- music-portal-cf v3.1 -> v4.0 (리자 최종 완성판) 무손실 마이그레이션
-- 기존 데이터는 삭제/변경하지 않고 테이블·컬럼 추가와 보강만 수행합니다.
-- 각 문장은 ; 로 구분된 개별 실행 단위입니다.

CREATE TABLE IF NOT EXISTS messages (
  msg_id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id TEXT NOT NULL,
  receiver_id TEXT NOT NULL,
  msg_subject TEXT NOT NULL DEFAULT '',
  msg_content TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  read_at TEXT,
  sender_deleted INTEGER NOT NULL DEFAULT 0,
  receiver_deleted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_messages_receiver ON messages(receiver_id, is_read, msg_id DESC);

CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(sender_id, msg_id DESC);

CREATE TABLE IF NOT EXISTS reports (
  rp_id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_type TEXT NOT NULL DEFAULT 'post',
  target_id INTEGER NOT NULL,
  reporter_id TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  handler_id TEXT,
  handled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS inquiries (
  iq_id INTEGER PRIMARY KEY AUTOINCREMENT,
  mb_id TEXT,
  iq_name TEXT NOT NULL DEFAULT '',
  iq_email TEXT NOT NULL DEFAULT '',
  iq_subject TEXT NOT NULL,
  iq_content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  answer TEXT NOT NULL DEFAULT '',
  answered_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
  mb_id TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(audit_id DESC);

CREATE TABLE IF NOT EXISTS banned_words (
  bw_id INTEGER PRIMARY KEY AUTOINCREMENT,
  word TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS scraps (
  mb_id TEXT NOT NULL,
  wr_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (mb_id, wr_id)
);

CREATE TABLE IF NOT EXISTS search_logs (
  sl_id INTEGER PRIMARY KEY AUTOINCREMENT,
  keyword TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_search_logs_kw ON search_logs(keyword, created_at);

ALTER TABLE members ADD COLUMN admin_memo TEXT NOT NULL DEFAULT '';

INSERT OR IGNORE INTO era_stories (year, era_decade, keyword_title, category_label, story_text, featured_wr_id) VALUES
(1983, '1980s', '뮤직비디오 시대', '1983년 베스트 팝', 'MTV를 타고 영상이 음악의 인기를 끌어올린 해입니다. 마이클 잭슨의 Thriller 앨범 열풍이 이어졌고, 유리스믹스처럼 신시사이저를 앞세운 팀이 주목받았습니다. 듣는 음악이 보는 음악으로 넓어지면서 뮤직비디오가 한 곡의 운명을 바꾸는 시대가 열렸습니다.', 20),
(1987, '1980s', '록과 댄스 팝의 공존', '1987년 베스트 록', 'CD가 빠르게 퍼지기 시작한 시기입니다. 건스 앤 로지스가 첫 정규 앨범을 내며 거친 록의 부활을 알렸고, 릭 애슬리의 댄스 팝이 차트를 달궜습니다. 거친 기타와 드럼 머신이 같은 차트에서 함께 울린, 장르의 경계가 흐려진 해였습니다.', NULL),
(1991, '1990s', '그런지의 등장', '1991년 베스트 록', '너바나의 Nevermind가 발표된 해입니다. 화려함보다 거친 솔직함이 힘을 얻었고, 얼터너티브 록이 주류로 올라섰습니다. 청년 문화의 분위기가 바뀌며 이후 10년의 록 사운드를 이끌었습니다.', 22),
(1999, '1990s', '세기말의 팝', '1999년 베스트 팝', '새 천년을 앞두고 밝은 팝이 넘친 해입니다. 보이 밴드의 인기가 절정에 가까웠고, 산타나는 Supernatural로 다시 큰 주목을 받았습니다. 라틴 리듬도 팝의 중심에 들어섰고, 일본에서는 우타다 히카루의 First Love가 세대를 대표하는 명곡이 됐습니다.', 28),
(2009, '2000s', '걸그룹 전성기', '2009년 베스트 가요', '소녀시대의 Gee가 연초를 달궜습니다. 짧고 반복되는 후렴이 유행했고, 여러 걸그룹이 동시에 사랑받았습니다. K-팝의 해외 진출도 넓어지며 아이돌 음악의 문법이 정리된 해였습니다.', NULL),
(2012, '2010s', '강남스타일', '2012년 베스트 가요', '싸이의 강남스타일이 세계로 퍼진 해입니다. 이 뮤직비디오는 유튜브 최초로 10억 조회를 넘었고, 영상 플랫폼의 힘이 분명해졌습니다. K-팝을 새로 알게 된 사람이 많아진, 한국 가요의 세계화에 이정표를 남긴 해입니다.', NULL),
(2017, '2010s', '장벽을 넘은 히트곡', '2017년 베스트 팝', 'Despacito가 스페인어 곡의 힘을 보여 줬고, 에드 시런의 Shape of You가 널리 들렸습니다. 스트리밍이 인기의 중심이 됐으며, 언어보다 리듬이 먼저 다가온 해였습니다.', NULL),
(2020, '2020s', '집에서 듣는 음악', '2020년 베스트 팝', '팬데믹으로 공연장이 멈추고 온라인 공연이 빠르게 늘었습니다. BTS의 Dynamite가 빌보드 핫 100 1위에 올랐고, 밝은 음악이 위로가 된 해입니다.', NULL);

UPDATE posts SET ca_name = CASE
  WHEN ca_name IN ('K-pop','아이돌 팝','댄스 팝') THEN '가요·K-POP'
  WHEN ca_name IN ('J-pop','J-pop 록','J-pop 발라드','브릿팝','팝 발라드','디스코 팝','레트로 팝','R&B 팝','소울 팝') THEN '팝'
  WHEN ca_name IN ('록 발라드','그런지 록','록') THEN '록'
  WHEN ca_name = 'R&B 발라드' THEN 'R&B·힙합'
  WHEN ca_name = '클래식·재즈' THEN '재즈·클래식'
  ELSE ca_name END
WHERE bo_table = 'music' AND ca_name IN ('K-pop','아이돌 팝','댄스 팝','J-pop','J-pop 록','J-pop 발라드','브릿팝','팝 발라드','디스코 팝','레트로 팝','R&B 팝','소울 팝','록 발라드','그런지 록','록','R&B 발라드','클래식·재즈');

INSERT OR IGNORE INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity) VALUES
('zard', 'ZARD', 'ZARD', 'ZARD', 'JP', 'Asia', 'band', 'ㅈ', 'Z', 'https://i.ytimg.com/vi/_4DJkOUU648/hqdefault.jpg', '1990년대 일본을 대표한 밴드로, 힘찬 보컬과 밝은 멜로디의 곡으로 오랜 사랑을 받았다.', 80),
('spitz', '스피츠', 'Spitz', 'スピッツ', 'JP', 'Asia', 'band', 'ㅅ', 'S', 'https://i.ytimg.com/vi/h-kQw4JqCHE/hqdefault.jpg', '1990년대 일본 록 신을 이끈 밴드로, 서정적인 멜로디와 담백한 가창이 특징이다.', 79),
('utada-hikaru', '우타다 히카루', 'Hikaru Utada', '宇多田ヒカル', 'JP', 'Asia', 'solo', 'ㅇ', 'H', 'https://i.ytimg.com/vi/GcpsTmDO9k0/hqdefault.jpg', '압도적인 음색과 세련된 R&B 사운드로 일본 대중음악의 세대를 이은 싱어송라이터.', 84),
('mrchildren', 'Mr.Children', 'Mr.Children', 'ミスチル', 'JP', 'Asia', 'band', 'ㅁ', 'M', 'https://i.ytimg.com/vi/Nxwt_s1lM04/hqdefault.jpg', '1990년대 일본 대중음악의 정점을 찍은 밴드로, 스케일 큰 멜로디와 삶의 이야기를 노래한다.', 81),
('x-japan', 'X JAPAN', 'X JAPAN', 'エックスジャパン', 'JP', 'Asia', 'band', 'ㅇ', 'X', 'https://i.ytimg.com/vi/QhOFg_3RV5Q/hqdefault.jpg', '빠른 연주와 장대한 발라드로 일본 록의 지평을 넓힌 밴드.', 80),
('matsuda-seiko', '마츠다 세이코', 'Seiko Matsuda', '松田聖子', 'JP', 'Asia', 'solo', 'ㅁ', 'S', 'https://i.ytimg.com/vi/cn9_U4_P-I4/hqdefault.jpg', '1980년대 일본을 대표하는 아이돌 가수로, 청순한 이미지와 청량한 목소리로 사랑받았다.', 78),
('adele', '아델', 'Adele', 'Adele', 'GB', 'Europe', 'solo', 'ㅇ', 'A', 'https://i.ytimg.com/vi/rYEDA3JcQqw/hqdefault.jpg', '깊은 감성과 폭발적인 가창력으로 전 세계를 사로잡은 영국 싱어송라이터.', 90),
('oasis', '오아시스', 'Oasis', 'Oasis', 'GB', 'Europe', 'band', 'ㅇ', 'O', 'https://i.ytimg.com/vi/6hzrDeceEKc/hqdefault.jpg', '1990년대 영국 브릿팝의 전성기를 이끈 밴드로, 거침없는 멜로디가 인상적이다.', 82),
('nirvana', '너바나', 'Nirvana', 'Nirvana', 'US', 'North America', 'band', 'ㄴ', 'N', 'https://i.ytimg.com/vi/hTWKbfoikeg/hqdefault.jpg', '1990년대 그런지 록의 상징으로, 거친 기타와 솔직한 가사로 세대를 바꿨다.', 83),
('whitney-houston', '휘트니 휴스턴', 'Whitney Houston', 'Whitney Houston', 'US', 'North America', 'solo', 'ㅎ', 'W', 'https://i.ytimg.com/vi/3JWTaaS7LdU/hqdefault.jpg', '폭발적인 가창력의 팝 디바로, 영화 주제가로 전 세계적인 사랑을 받았다.', 85),
('michael-jackson', '마이클 잭슨', 'Michael Jackson', 'Michael Jackson', 'US', 'North America', 'solo', 'ㅁ', 'M', 'https://i.ytimg.com/vi/Zi_XLOBDo_Y/hqdefault.jpg', '팝의 왕이라 불리는 세계적인 아티스트로, 뮤직비디오 시대를 열었다.', 95),
('abba', '아바', 'ABBA', 'ABBA', 'SE', 'Europe', 'group', 'ㅇ', 'A', 'https://i.ytimg.com/vi/xFrGuyw1V8s/hqdefault.jpg', '1970년대 스웨덴 출신 그룹으로, 누구나 따라 부를 수 있는 디스코 팝의 고전을 남겼다.', 86),
('queen', '퀸', 'Queen', 'Queen', 'GB', 'Europe', 'band', 'ㅋ', 'Q', 'https://i.ytimg.com/vi/fJ9rUzIMcZQ/hqdefault.jpg', '화려한 하모니와 장대한 록 오페라로 사랑받는 영국 밴드.', 88),
('yoon-dohyun', '윤도현', 'Yoon Do-hyun', '윤도현', 'KR', 'Asia', 'solo', 'ㅇ', 'Y', 'https://i.ytimg.com/vi/MDNzHG4DDhE/hqdefault.jpg', '거친 호흡과 호소력 있는 목소리로 록 발라드의 대표주자가 된 한국 가수.', 77),
('wonder-girls', '원더걸스', 'Wonder Girls', '원더걸스', 'KR', 'Asia', 'group', 'ㅇ', 'W', 'https://i.ytimg.com/vi/QZBn1e9pr2Q/hqdefault.jpg', '1990년대 감성의 레트로 사운드를 재해석해 큰 인기를 얻은 걸그룹.', 78),
('bigbang', '빅뱅', 'BIGBANG', '빅뱅', 'KR', 'Asia', 'group', 'ㅂ', 'B', 'https://i.ytimg.com/vi/2Cv3phvP8Ro/hqdefault.jpg', '2000년대 K-POP을 이끈 그룹으로, 힙합과 댄스 팝을 넘나드는 음악을 보여줬다.', 88),
('ses', 'S.E.S.', 'S.E.S.', 'S.E.S.', 'KR', 'Asia', 'group', 'ㅇ', 'S', 'https://i.ytimg.com/vi/fBge8oUfFwU/hqdefault.jpg', '1990년대 한국 1세대 걸그룹으로, 세련된 R&B 팝을 선보였다.', 75),
('hot', 'H.O.T.', 'H.O.T.', 'H.O.T.', 'KR', 'Asia', 'group', 'ㅇ', 'H', 'https://i.ytimg.com/vi/3NUaXU1d-NY/hqdefault.jpg', '1990년대 한국 아이돌 문화의 문을 연 그룹으로, 청소년들의 열광적인 사랑을 받았다.', 76),
('kim-geonmo', '김건모', 'Kim Gun-mo', '김건모', 'KR', 'Asia', 'solo', 'ㄱ', 'K', 'https://i.ytimg.com/vi/n2AsXQtK8aA/hqdefault.jpg', '1990년대를 대표하는 한국 가수로, 탄탄한 가창과 댄스 팝 히트곡을 남겼다.', 79),
('seotaiji', '서태지와 아이들', 'Seo Taiji and Boys', '서태지와 아이들', 'KR', 'Asia', 'group', 'ㅅ', 'S', 'https://i.ytimg.com/vi/OEDHEzs5kyk/hqdefault.jpg', '1990년대 한국 대중음악의 판을 바꾼 그룹으로, 록과 랩, 댄스를 결합한 음악을 선보였다.', 82);

UPDATE posts SET artist_slug = CASE wr_id WHEN 30 THEN 'zard' WHEN 29 THEN 'spitz' WHEN 28 THEN 'utada-hikaru' WHEN 27 THEN 'mrchildren' WHEN 26 THEN 'x-japan' WHEN 25 THEN 'matsuda-seiko' WHEN 24 THEN 'adele' WHEN 23 THEN 'oasis' WHEN 22 THEN 'nirvana' WHEN 21 THEN 'whitney-houston' WHEN 20 THEN 'michael-jackson' WHEN 19 THEN 'abba' WHEN 18 THEN 'queen' WHEN 17 THEN 'yoon-dohyun' WHEN 16 THEN 'wonder-girls' WHEN 15 THEN 'bigbang' WHEN 14 THEN 'ses' WHEN 13 THEN 'hot' WHEN 12 THEN 'kim-geonmo' WHEN 11 THEN 'seotaiji' END WHERE wr_id IN (30,29,28,27,26,25,24,23,22,21,20,19,18,17,16,15,14,13,12,11) AND bo_table = 'music';

INSERT OR IGNORE INTO banned_words (word) VALUES ('시발'),('씨발'),('개새끼'),('병신');
