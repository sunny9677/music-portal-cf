-- =====================================================================
-- OMP v5.7 「전체 가수 artists 자동 생성·연결」 — posts 곡의 wr_artist 를 artists 로 일괄 등록 (무손실 · 멱등)
--   · 기존 artists 30명 · posts 428건 · artist_encyclopedia · artist_upcoming_tracks(630곡) · 회원/마켓/결제는 그대로 보존
--   · 곡(bo_table=music, content_type=song)의 wr_artist 265종 → 기존 30명 매칭 유지 + 신규 N명 생성
--   · 신규 아티스트 215명: bio="등록된 곡 N곡 · 상세 음악사전 정보 준비 중" (가짜 경력 없음)
--   · 대표 이미지 = 최다 조회 곡의 YouTube 썸네일 · 국가/대륙 = 곡의 country/continent 최빈값 · popularity = 등록 곡 수(최대 74)
--   · artist_slug 가 이미 채워진 곡(40건)은 절대 덮어쓰지 않는다 (UPDATE ... WHERE artist_slug IS NULL)
--   · 논스톱 모음(content_type=mix 34건)·매거진 25건·제작사 Media Right Productions 1곡은 제외
--   · slug 는 artist_upcoming_tracks(630곡)의 artist_id 와 같은 슬러그 규칙 사용 → 135명 자동 매칭(대표 앨범 · 수록곡 탭)
--   · shostakovich(실제 앙드레 류) 레코드는 그대로 유지
--   · Worker ensureSchema() 가 schema_version 57 로 기록. 이 파일은 수동 적용/기록용.
-- =====================================================================

-- 1) 신규 아티스트 (INSERT OR IGNORE — 이미 있으면 건드리지 않음)
INSERT OR IGNORE INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity) VALUES
  ('2pac', '2Pac', '2Pac', '2Pac', 'US', 'North America', 'solo', '', 'P', 'https://i.ytimg.com/vi/Mb1ZvUDvLDY/hqdefault.jpg', '등록된 곡 3곡 · 상세 음악사전 정보 준비 중', 3),
  ('50-cent', '50 Cent', '50 Cent', '50 Cent', 'US', 'North America', 'solo', '', 'C', 'https://i.ytimg.com/vi/SRcnnId15BA/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('a-ha', 'a-ha', 'a-ha', 'a-ha', 'NO', 'Europe', 'solo', '', 'A', 'https://i.ytimg.com/vi/djV11Xbc914/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('acdc', 'AC/DC', 'AC/DC', 'AC/DC', 'AU', 'Oceania', 'solo', '', 'A', 'https://i.ytimg.com/vi/v2AC41dglnM/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('aerosmith', 'Aerosmith', 'Aerosmith', 'Aerosmith', 'US', 'North America', 'solo', '', 'A', 'https://i.ytimg.com/vi/zSmOvYzSeaQ/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('aespa', 'aespa', 'aespa', 'aespa', 'KR', 'Asia', 'solo', '', 'A', 'https://i.ytimg.com/vi/D8VEhcPeSlc/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('al-green', 'Al Green', 'Al Green', 'Al Green', 'US', 'North America', 'solo', '', 'A', 'https://i.ytimg.com/vi/q8AMZmWqgRM/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('alan-jackson', 'Alan Jackson', 'Alan Jackson', 'Alan Jackson', 'US', 'North America', 'solo', '', 'A', 'https://i.ytimg.com/vi/JW5UEW2kYvc/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('alan-walker', 'Alan Walker', 'Alan Walker', 'Alan Walker', 'NO', 'Europe', 'solo', '', 'A', 'https://i.ytimg.com/vi/1-xGerv5FOk/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('alicia-keys', 'Alicia Keys', 'Alicia Keys', 'Alicia Keys', 'US', 'North America', 'solo', '', 'A', 'https://i.ytimg.com/vi/Urdlvw0SSEc/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('amy-winehouse', 'Amy Winehouse', 'Amy Winehouse', 'Amy Winehouse', 'GB', 'Europe', 'solo', '', 'A', 'https://i.ytimg.com/vi/KUmZp8pR1uc/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('anri', 'Anri', 'Anri', 'Anri', 'JP', 'Asia', 'solo', '', 'A', 'https://i.ytimg.com/vi/hrwx7h4_7oE/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('antonio-vivaldi', 'Antonio Vivaldi', 'Antonio Vivaldi', 'Antonio Vivaldi', 'IT', 'Europe', 'solo', '', 'A', 'https://i.ytimg.com/vi/3LiztfE1X7E/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('aretha-franklin', 'Aretha Franklin', 'Aretha Franklin', 'Aretha Franklin', 'US', 'North America', 'solo', '', 'A', 'https://i.ytimg.com/vi/JzqGZjFnYnA/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('avicii', 'Avicii', 'Avicii', 'Avicii', 'SE', 'Europe', 'solo', '', 'A', 'https://i.ytimg.com/vi/_ovdm2yX4MA/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('ayra-starr', 'Ayra Starr', 'Ayra Starr', 'Ayra Starr', 'NG', 'Africa', 'solo', '', 'A', 'https://i.ytimg.com/vi/crtQSTYWtqE/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('backstreet-boys', 'Backstreet Boys', 'Backstreet Boys', 'Backstreet Boys', 'US', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/6M6samPEMpM/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('becky-g', 'Becky G', 'Becky G', 'Becky G', 'US', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/GMFewiplIbw/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('beyonce', 'Beyoncé', 'Beyoncé', 'Beyoncé', 'US', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/bnVUHWCynig/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('bill-evans', 'Bill Evans', 'Bill Evans', 'Bill Evans', 'US', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/y85jJZ2emk4/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1);

INSERT OR IGNORE INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity) VALUES
  ('bill-withers', 'Bill Withers', 'Bill Withers', 'Bill Withers', 'US', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/bEeaS6fuUoA/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('billie-holiday', 'Billie Holiday', 'Billie Holiday', 'Billie Holiday', 'US', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/XQ2AuLaClmk/hqdefault.jpg', '등록된 곡 3곡 · 상세 음악사전 정보 준비 중', 3),
  ('blackpink', 'BLACKPINK', 'BLACKPINK', 'BLACKPINK', 'KR', 'Asia', 'solo', '', 'B', 'https://i.ytimg.com/vi/ioNng23DkIM/hqdefault.jpg', '등록된 곡 3곡 · 상세 음악사전 정보 준비 중', 3),
  ('boards-of-canada', 'Boards of Canada', 'Boards of Canada', 'Boards of Canada', 'GB', 'Europe', 'solo', '', 'B', 'https://i.ytimg.com/vi/A2zKARkpDW4/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('bob-dylan', 'Bob Dylan', 'Bob Dylan', 'Bob Dylan', 'US', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/MMFj8uDubsE/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('bob-james-quartet', 'Bob James Quartet', 'Bob James Quartet', 'Bob James Quartet', 'US', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/gFwhlGTYYQ4/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('bob-marley', 'Bob Marley', 'Bob Marley', 'Bob Marley', 'JM', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/69RdQFDuYPI/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('bobby-caldwell', 'Bobby Caldwell', 'Bobby Caldwell', 'Bobby Caldwell', 'US', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/n9DmdAwUbxc/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('bomfunk-mcs', 'Bomfunk MC''s', 'Bomfunk MC''s', 'Bomfunk MC''s', 'FI', 'Europe', 'solo', '', 'B', 'https://i.ytimg.com/vi/ymNFyxvIdaM/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('bon-jovi', 'Bon Jovi', 'Bon Jovi', 'Bon Jovi', 'US', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/vx2u5uUu3DE/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('brad-paisley', 'Brad Paisley', 'Brad Paisley', 'Brad Paisley', 'US', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/IZbN_nmxAGk/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('brantley-gilbert', 'Brantley Gilbert', 'Brantley Gilbert', 'Brantley Gilbert', 'US', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/ukick72Qafc/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('brett-young', 'Brett Young', 'Brett Young', 'Brett Young', 'US', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/7qaHdHpSjX8/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('britney-spears', 'Britney Spears', 'Britney Spears', 'Britney Spears', 'US', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/LOZuxwVk7TU/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('bruno-mars', 'Bruno Mars', 'Bruno Mars', 'Bruno Mars', 'US', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/adLGHcj_fmA/hqdefault.jpg', '등록된 곡 3곡 · 상세 음악사전 정보 준비 중', 3),
  ('buena-vista-social-club', 'Buena Vista Social Club', 'Buena Vista Social Club', 'Buena Vista Social Club', 'CU', 'North America', 'solo', '', 'B', 'https://i.ytimg.com/vi/tGbRZ73NvlY/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('bullet-for-my-valentine', 'Bullet For My Valentine', 'Bullet For My Valentine', 'Bullet For My Valentine', 'GB', 'Europe', 'solo', '', 'B', 'https://i.ytimg.com/vi/9sTQ0QdkN3Q/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('burna-boy', 'Burna Boy', 'Burna Boy', 'Burna Boy', 'NG', 'Africa', 'solo', '', 'B', 'https://i.ytimg.com/vi/Ecl8Aod0Tl0/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('calvin-harris', 'Calvin Harris', 'Calvin Harris', 'Calvin Harris', 'GB', 'Europe', 'solo', '', 'C', 'https://i.ytimg.com/vi/DkeiKbqa02g/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('camille-saint-saens', 'Camille Saint-Saëns', 'Camille Saint-Saëns', 'Camille Saint-Saëns', 'FR', 'Europe', 'solo', '', 'C', 'https://i.ytimg.com/vi/0Ywgcu_rcp8/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1);

INSERT OR IGNORE INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity) VALUES
  ('carlos-vives', 'Carlos Vives', 'Carlos Vives', 'Carlos Vives', 'CO', 'South America', 'solo', '', 'C', 'https://i.ytimg.com/vi/-UV0QGLmYys/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('celia-cruz', 'Celia Cruz', 'Celia Cruz', 'Celia Cruz', 'CU', 'North America', 'solo', '', 'C', 'https://i.ytimg.com/vi/7Ho86ggAVrY/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('charles-gounod', 'Charles Gounod', 'Charles Gounod', 'Charles Gounod', 'FR', 'Europe', 'solo', '', 'C', 'https://i.ytimg.com/vi/hyUhEjtlDLA/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('chris-brown', 'Chris Brown', 'Chris Brown', 'Chris Brown', 'US', 'North America', 'solo', '', 'C', 'https://i.ytimg.com/vi/pfxyk1glEq4/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('chris-stapleton', 'Chris Stapleton', 'Chris Stapleton', 'Chris Stapleton', 'US', 'North America', 'solo', '', 'C', 'https://i.ytimg.com/vi/4zAThXFOy2c/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('claude-debussy', 'Claude Debussy', 'Claude Debussy', 'Claude Debussy', 'FR', 'Europe', 'solo', '', 'C', 'https://i.ytimg.com/vi/AhsLh1iQ_qo/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('coldplay', 'Coldplay', 'Coldplay', 'Coldplay', 'GB', 'Europe', 'solo', '', 'C', 'https://i.ytimg.com/vi/dvgZkm1xWPE/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('coolio', 'Coolio', 'Coolio', 'Coolio', 'US', 'North America', 'solo', '', 'C', 'https://i.ytimg.com/vi/SQCSxqScSVQ/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('creedence-clearwater-revival', 'Creedence Clearwater Revival', 'Creedence Clearwater Revival', 'Creedence Clearwater Revival', 'US', 'North America', 'solo', '', 'C', 'https://i.ytimg.com/vi/ZWijx_AgPiA/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('cymande', 'Cymande', 'Cymande', 'Cymande', 'GB', 'Europe', 'solo', '', 'C', 'https://i.ytimg.com/vi/7ECxwPW7N5E/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('cyndi-lauper', 'Cyndi Lauper', 'Cyndi Lauper', 'Cyndi Lauper', 'US', 'North America', 'solo', '', 'C', 'https://i.ytimg.com/vi/VdQY7BusJNU/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('daft-punk', 'Daft Punk', 'Daft Punk', 'Daft Punk', 'FR', 'Europe', 'solo', '', 'D', 'https://i.ytimg.com/vi/FGBhQbmPwH8/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('damian-marley', 'Damian Marley', 'Damian Marley', 'Damian Marley', 'JM', 'North America', 'solo', '', 'D', 'https://i.ytimg.com/vi/_GZlJGERbvE/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('darius-rucker', 'Darius Rucker', 'Darius Rucker', 'Darius Rucker', 'US', 'North America', 'solo', '', 'D', 'https://i.ytimg.com/vi/hvKyBcCDOB4/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('dave-brubeck', 'Dave Brubeck Quartet', 'Dave Brubeck Quartet', 'Dave Brubeck Quartet', 'US', 'North America', 'solo', '', 'D', 'https://i.ytimg.com/vi/ryA6eHZNnXY/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('david-guetta', 'David Guetta', 'David Guetta', 'David Guetta', 'FR', 'Europe', 'solo', '', 'D', 'https://i.ytimg.com/vi/jUe8uoKdHao/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('davido', 'Davido', 'Davido', 'Davido', 'NG', 'Africa', 'solo', '', 'D', 'https://i.ytimg.com/vi/helEv0kGHd4/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('deana-carter', 'Deana Carter', 'Deana Carter', 'Deana Carter', 'US', 'North America', 'solo', '', 'D', 'https://i.ytimg.com/vi/Up06CryWQpE/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('digable-planets', 'Digable Planets', 'Digable Planets', 'Digable Planets', 'US', 'North America', 'solo', '', 'D', 'https://i.ytimg.com/vi/cM4kqL13jGM/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('dirty-vegas', 'Dirty Vegas', 'Dirty Vegas', 'Dirty Vegas', 'GB', 'Europe', 'solo', '', 'D', 'https://i.ytimg.com/vi/gLCduDJVksc/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1);

INSERT OR IGNORE INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity) VALUES
  ('dj-khaled', 'DJ Khaled', 'DJ Khaled', 'DJ Khaled', 'US', 'North America', 'solo', '', 'D', 'https://i.ytimg.com/vi/fyaI4-5849w/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('dolly-parton', 'Dolly Parton', 'Dolly Parton', 'Dolly Parton', 'US', 'North America', 'solo', '', 'D', 'https://i.ytimg.com/vi/Ixrje2rXLMA/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('dr-dre', 'Dr. Dre', 'Dr. Dre', 'Dr. Dre', 'US', 'North America', 'solo', '', 'D', 'https://i.ytimg.com/vi/QZXc39hT8t4/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('dua-lipa', 'Dua Lipa', 'Dua Lipa', 'Dua Lipa', 'GB', 'Europe', 'solo', '', 'D', 'https://i.ytimg.com/vi/k2qgadSvNyU/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('eagles', 'Eagles', 'Eagles', 'Eagles', 'US', 'North America', 'solo', '', 'E', 'https://i.ytimg.com/vi/dLl4PZtxia8/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('ed-sheeran', 'Ed Sheeran', 'Ed Sheeran', 'Ed Sheeran', 'GB', 'Europe', 'solo', '', 'E', 'https://i.ytimg.com/vi/JGwWNGJdvx8/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('edith-piaf', 'Edith Piaf', 'Edith Piaf', 'Edith Piaf', 'FR', 'Europe', 'solo', '', 'E', 'https://i.ytimg.com/vi/-0KvBnIvTFs/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('edvard-grieg', 'Edvard Grieg', 'Edvard Grieg', 'Edvard Grieg', 'NO', 'Europe', 'solo', '', 'E', 'https://i.ytimg.com/vi/bubZTfCkCL0/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('ella-fitzgerald', 'Ella Fitzgerald', 'Ella Fitzgerald', 'Ella Fitzgerald', 'US', 'North America', 'solo', '', 'E', 'https://i.ytimg.com/vi/Sr_EX9Ppfjw/hqdefault.jpg', '등록된 곡 4곡 · 상세 음악사전 정보 준비 중', 4),
  ('ella-mai', 'Ella Mai', 'Ella Mai', 'Ella Mai', 'GB', 'Europe', 'solo', '', 'E', 'https://i.ytimg.com/vi/6YNZlXfW6Ho/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('eminem', 'Eminem', 'Eminem', 'Eminem', 'US', 'North America', 'solo', '', 'E', 'https://i.ytimg.com/vi/xFYQQPAOz7Y/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('empire-of-the-sun', 'Empire of the Sun', 'Empire of the Sun', 'Empire of the Sun', 'AU', 'Oceania', 'solo', '', 'E', 'https://i.ytimg.com/vi/eimgRedLkkU/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('ennio-morricone', 'Ennio Morricone', 'Ennio Morricone', 'Ennio Morricone', 'IT', 'Europe', 'solo', '', 'E', 'https://i.ytimg.com/vi/XOl73VQOS9M/hqdefault.jpg', '등록된 곡 3곡 · 상세 음악사전 정보 준비 중', 3),
  ('enrique-iglesias', 'Enrique Iglesias', 'Enrique Iglesias', 'Enrique Iglesias', 'ES', 'Europe', 'solo', '', 'E', 'https://i.ytimg.com/vi/5sye_VxmNZA/hqdefault.jpg', '등록된 곡 3곡 · 상세 음악사전 정보 준비 중', 3),
  ('etta-james', 'Etta James', 'Etta James', 'Etta James', 'US', 'North America', 'solo', '', 'E', 'https://i.ytimg.com/vi/9jDpI5-NzXI/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('europe', 'Europe', 'Europe', 'Europe', 'SE', 'Europe', 'solo', '', 'E', 'https://i.ytimg.com/vi/9jK-NcRmVcw/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('exo', 'EXO', 'EXO', 'EXO', 'KR', 'Asia', 'solo', '', 'E', 'https://i.ytimg.com/vi/yWfsla_Uh80/hqdefault.jpg', '등록된 곡 3곡 · 상세 음악사전 정보 준비 중', 3),
  ('fantasia', 'Fantasia', 'Fantasia', 'Fantasia', 'US', 'North America', 'solo', '', 'F', 'https://i.ytimg.com/vi/R8iqEfje7Aw/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('fatboy-slim', 'Fatboy Slim', 'Fatboy Slim', 'Fatboy Slim', 'GB', 'Europe', 'solo', '', 'F', 'https://i.ytimg.com/vi/ub747pprmJ8/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('fireboy-dml', 'Fireboy DML', 'Fireboy DML', 'Fireboy DML', 'NG', 'Africa', 'solo', '', 'F', 'https://i.ytimg.com/vi/pekzpzNCNDQ/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1);

INSERT OR IGNORE INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity) VALUES
  ('fleetwood-mac', 'Fleetwood Mac', 'Fleetwood Mac', 'Fleetwood Mac', 'GB', 'Europe', 'solo', '', 'F', 'https://i.ytimg.com/vi/kBYHwH1Vb-c/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('frederic-chopin', 'Frédéric Chopin', 'Frédéric Chopin', 'Frédéric Chopin', 'PL', 'Europe', 'solo', '', 'F', 'https://i.ytimg.com/vi/WRMI5VsbI64/hqdefault.jpg', '등록된 곡 4곡 · 상세 음악사전 정보 준비 중', 4),
  ('fugees', 'Fugees', 'Fugees', 'Fugees', 'US', 'North America', 'solo', '', 'F', 'https://i.ytimg.com/vi/oKOtzIo-uYw/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('future', 'Future', 'Future', 'Future', 'US', 'North America', 'solo', '', 'F', 'https://i.ytimg.com/vi/l0U7SxXHkPY/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('gente-de-zona', 'Gente de Zona', 'Gente de Zona', 'Gente de Zona', 'CU', 'North America', 'solo', '', 'G', 'https://i.ytimg.com/vi/VMp55KH_3wo/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('george-benson', 'George Benson', 'George Benson', 'George Benson', 'US', 'North America', 'solo', '', 'G', 'https://i.ytimg.com/vi/FIF7wKJb2iU/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('gidle', '(G)I-DLE', '(G)I-DLE', '(G)I-DLE', 'KR', 'Asia', 'solo', '', 'G', 'https://i.ytimg.com/vi/Jh4QFaPmdss/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('gipsy-kings', 'Gipsy Kings', 'Gipsy Kings', 'Gipsy Kings', 'FR', 'Europe', 'solo', '', 'G', 'https://i.ytimg.com/vi/w-isTDv6hq0/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('girls-generation', 'Girls'' Generation', 'Girls'' Generation', 'Girls'' Generation', 'KR', 'Asia', 'solo', '', 'G', 'https://i.ytimg.com/vi/wq7ftOZBy0E/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('green-day', 'Green Day', 'Green Day', 'Green Day', 'US', 'North America', 'solo', '', 'G', 'https://i.ytimg.com/vi/NUTGr5t3MoY/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('guns-n-roses', 'Guns N'' Roses', 'Guns N'' Roses', 'Guns N'' Roses', 'US', 'North America', 'solo', '', 'G', 'https://i.ytimg.com/vi/zRIbf6JqkNc/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('h-e-r', 'H.E.R.', 'H.E.R.', 'H.E.R.', 'US', 'North America', 'solo', '', 'H', 'https://i.ytimg.com/vi/PAFAfhod9TU/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('hans-zimmer', 'Hans Zimmer', 'Hans Zimmer', 'Hans Zimmer', 'DE', 'Europe', 'solo', '', 'H', 'https://i.ytimg.com/vi/YXw_GjEWFi8/hqdefault.jpg', '등록된 곡 6곡 · 상세 음악사전 정보 준비 중', 6),
  ('harry-styles', 'Harry Styles', 'Harry Styles', 'Harry Styles', 'GB', 'Europe', 'solo', '', 'H', 'https://i.ytimg.com/vi/H5v3kku4y6Q/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('herbie-hancock', 'Herbie Hancock', 'Herbie Hancock', 'Herbie Hancock', 'US', 'North America', 'solo', '', 'H', 'https://i.ytimg.com/vi/oweK8H40kZk/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('herman-beeftink', 'Herman Beeftink', 'Herman Beeftink', 'Herman Beeftink', 'NL', 'Europe', 'solo', '', 'H', 'https://i.ytimg.com/vi/dE93r9S9o38/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('icona-pop', 'Icona Pop', 'Icona Pop', 'Icona Pop', 'SE', 'Europe', 'solo', '', 'I', 'https://i.ytimg.com/vi/0FWRT9C9XMQ/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('itzy', 'ITZY', 'ITZY', 'ITZY', 'KR', 'Asia', 'solo', '', 'I', 'https://i.ytimg.com/vi/fE2h3lGlOsk/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('iu', 'IU', 'IU', 'IU', 'KR', 'Asia', 'solo', '', 'I', 'https://i.ytimg.com/vi/BzYnNdJhZQw/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('j-balvin', 'J Balvin', 'J Balvin', 'J Balvin', 'CO', 'South America', 'solo', '', 'J', 'https://i.ytimg.com/vi/LxOTsiV4tkQ/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1);

INSERT OR IGNORE INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity) VALUES
  ('jamiroquai', 'Jamiroquai', 'Jamiroquai', 'Jamiroquai', 'GB', 'Europe', 'solo', '', 'J', 'https://i.ytimg.com/vi/4JkIs37a2JE/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('jatin-lalit', 'Jatin-Lalit', 'Jatin-Lalit', 'Jatin-Lalit', 'IN', 'Asia', 'solo', '', 'J', 'https://i.ytimg.com/vi/45uEy0i8RS4/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('jay-z', 'JAY-Z', 'JAY-Z', 'JAY-Z', 'US', 'North America', 'solo', '', 'J', 'https://i.ytimg.com/vi/BoEKWtgJQAU/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('joe-hisaishi', 'Joe Hisaishi', 'Joe Hisaishi', 'Joe Hisaishi', 'JP', 'Asia', 'solo', '', 'J', 'https://i.ytimg.com/vi/f7SS57LFPco/hqdefault.jpg', '등록된 곡 3곡 · 상세 음악사전 정보 준비 중', 3),
  ('johann-sebastian-bach', 'Johann Sebastian Bach', 'Johann Sebastian Bach', 'Johann Sebastian Bach', 'DE', 'Europe', 'solo', '', 'J', 'https://i.ytimg.com/vi/CvglW3KNSsQ/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('johannes-brahms', 'Johannes Brahms', 'Johannes Brahms', 'Johannes Brahms', 'DE', 'Europe', 'solo', '', 'J', 'https://i.ytimg.com/vi/-HNmVe0Mmek/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('john-coltrane', 'John Coltrane', 'John Coltrane', 'John Coltrane', 'US', 'North America', 'solo', '', 'J', 'https://i.ytimg.com/vi/fue4mYwJjeU/hqdefault.jpg', '등록된 곡 3곡 · 상세 음악사전 정보 준비 중', 3),
  ('john-denver', 'John Denver', 'John Denver', 'John Denver', 'US', 'North America', 'solo', '', 'J', 'https://i.ytimg.com/vi/1vrEljMfXYo/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('john-williams', 'John Williams', 'John Williams', 'John Williams', 'US', 'North America', 'solo', '', 'J', 'https://i.ytimg.com/vi/XmsEJY08jEg/hqdefault.jpg', '등록된 곡 5곡 · 상세 음악사전 정보 준비 중', 5),
  ('johnny-cash', 'Johnny Cash', 'Johnny Cash', 'Johnny Cash', 'US', 'North America', 'solo', '', 'J', 'https://i.ytimg.com/vi/AeZRYhLDLeU/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('jon-batiste', 'Jon Batiste', 'Jon Batiste', 'Jon Batiste', 'US', 'North America', 'solo', '', 'J', 'https://i.ytimg.com/vi/-5YRhvH6Uys/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('josh-turner', 'Josh Turner', 'Josh Turner', 'Josh Turner', 'US', 'North America', 'solo', '', 'J', 'https://i.ytimg.com/vi/nADTbWQof7Y/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('journey', 'Journey', 'Journey', 'Journey', 'US', 'North America', 'solo', '', 'J', 'https://i.ytimg.com/vi/OMD8hBsA-RI/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('juanes', 'Juanes', 'Juanes', 'Juanes', 'CO', 'South America', 'solo', '', 'J', 'https://i.ytimg.com/vi/kRt2sRyup6A/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('jung-kook', 'Jung Kook', 'Jung Kook', 'Jung Kook', 'KR', 'Asia', 'solo', '', 'J', 'https://i.ytimg.com/vi/QU9c0053UAU/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('kane-brown', 'Kane Brown', 'Kane Brown', 'Kane Brown', 'US', 'North America', 'solo', '', 'K', 'https://i.ytimg.com/vi/dRX0wDNK6S4/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('kanye-west', 'Kanye West', 'Kanye West', 'Kanye West', 'US', 'North America', 'solo', '', 'K', 'https://i.ytimg.com/vi/Bm5iA4Zupek/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('katseye', 'KATSEYE', 'KATSEYE', 'KATSEYE', 'US', 'North America', 'solo', '', 'K', 'https://i.ytimg.com/vi/l9CZykYZkOQ/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('keith-urban', 'Keith Urban', 'Keith Urban', 'Keith Urban', 'AU', 'Oceania', 'solo', '', 'K', 'https://i.ytimg.com/vi/SoIKv3xxuMA/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('kendrick-lamar', 'Kendrick Lamar', 'Kendrick Lamar', 'Kendrick Lamar', 'US', 'North America', 'solo', '', 'K', 'https://i.ytimg.com/vi/JQbjS0_ZfJ0/hqdefault.jpg', '등록된 곡 3곡 · 상세 음악사전 정보 준비 중', 3);

INSERT OR IGNORE INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity) VALUES
  ('keri-hilson', 'Keri Hilson', 'Keri Hilson', 'Keri Hilson', 'US', 'North America', 'solo', '', 'K', 'https://i.ytimg.com/vi/p_RqWocthcc/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('keyshia-cole', 'Keyshia Cole', 'Keyshia Cole', 'Keyshia Cole', 'US', 'North America', 'solo', '', 'K', 'https://i.ytimg.com/vi/9PBZy9j3H3I/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('kid-rock', 'Kid Rock', 'Kid Rock', 'Kid Rock', 'US', 'North America', 'solo', '', 'K', 'https://i.ytimg.com/vi/0DQup4hd1_o/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('kiesza', 'Kiesza', 'Kiesza', 'Kiesza', 'CA', 'North America', 'solo', '', 'K', 'https://i.ytimg.com/vi/ESXgJ9-H-2U/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('kizz-daniel', 'Kizz Daniel', 'Kizz Daniel', 'Kizz Daniel', 'NG', 'Africa', 'solo', '', 'K', 'https://i.ytimg.com/vi/bLF90M96m2Q/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('kygo', 'Kygo', 'Kygo', 'Kygo', 'NO', 'Europe', 'solo', '', 'K', 'https://i.ytimg.com/vi/BgfcToAjfdc/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('lady-gaga', 'Lady Gaga', 'Lady Gaga', 'Lady Gaga', 'US', 'North America', 'solo', '', 'L', 'https://i.ytimg.com/vi/kPa7bsKwL-c/hqdefault.jpg', '등록된 곡 3곡 · 상세 음악사전 정보 준비 중', 3),
  ('le-sserafim', 'LE SSERAFIM', 'LE SSERAFIM', 'LE SSERAFIM', 'KR', 'Asia', 'solo', '', 'L', 'https://i.ytimg.com/vi/n6B5gQXlB-0/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('lee-ann-womack', 'Lee Ann Womack', 'Lee Ann Womack', 'Lee Ann Womack', 'US', 'North America', 'solo', '', 'L', 'https://i.ytimg.com/vi/RV-Z1YwaOiw/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('libianca', 'Libianca', 'Libianca', 'Libianca', 'CM', 'Africa', 'solo', '', 'L', 'https://i.ytimg.com/vi/rJWdfDPZ9Ck/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('linkin-park', 'Linkin Park', 'Linkin Park', 'Linkin Park', 'US', 'North America', 'solo', '', 'L', 'https://i.ytimg.com/vi/kXYiU_JCYtU/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('ludovico-einaudi', 'Ludovico Einaudi', 'Ludovico Einaudi', 'Ludovico Einaudi', 'IT', 'Europe', 'solo', '', 'L', 'https://i.ytimg.com/vi/sR2W2scFS4Y/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('ludwig-van-beethoven', 'Ludwig van Beethoven', 'Ludwig van Beethoven', 'Ludwig van Beethoven', 'DE', 'Europe', 'solo', '', 'L', 'https://i.ytimg.com/vi/fh0_sBycNqs/hqdefault.jpg', '등록된 곡 5곡 · 상세 음악사전 정보 준비 중', 5),
  ('luis-miguel', 'Luis Miguel', 'Luis Miguel', 'Luis Miguel', 'MX', 'North America', 'solo', '', 'L', 'https://i.ytimg.com/vi/wOjzo02Tmck/hqdefault.jpg', '등록된 곡 3곡 · 상세 음악사전 정보 준비 중', 3),
  ('luke-bryan', 'Luke Bryan', 'Luke Bryan', 'Luke Bryan', 'US', 'North America', 'solo', '', 'L', 'https://i.ytimg.com/vi/ALV-QtDFpSw/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('luke-combs', 'Luke Combs', 'Luke Combs', 'Luke Combs', 'US', 'North America', 'solo', '', 'L', 'https://i.ytimg.com/vi/uXyxFMbqKYA/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('luther-vandross', 'Luther Vandross', 'Luther Vandross', 'Luther Vandross', 'US', 'North America', 'solo', '', 'L', 'https://i.ytimg.com/vi/pNj9bXKGOiI/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('madonna', 'Madonna', 'Madonna', 'Madonna', 'US', 'North America', 'solo', '', 'M', 'https://i.ytimg.com/vi/zpzdgmqIHOQ/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('marc-anthony', 'Marc Anthony', 'Marc Anthony', 'Marc Anthony', 'US', 'North America', 'solo', '', 'M', 'https://i.ytimg.com/vi/toLrTToaN0M/hqdefault.jpg', '등록된 곡 3곡 · 상세 음악사전 정보 준비 중', 3),
  ('mariah-carey', 'Mariah Carey', 'Mariah Carey', 'Mariah Carey', 'US', 'North America', 'solo', '', 'M', 'https://i.ytimg.com/vi/jZVdDl_asYY/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1);

INSERT OR IGNORE INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity) VALUES
  ('mario', 'Mario', 'Mario', 'Mario', 'US', 'North America', 'solo', '', 'M', 'https://i.ytimg.com/vi/H64QG4UsrGI/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('mariya-takeuchi', 'Mariya Takeuchi', 'Mariya Takeuchi', 'Mariya Takeuchi', 'JP', 'Asia', 'solo', '', 'M', 'https://i.ytimg.com/vi/T_lC2O1oIew/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('martin-garrix', 'Martin Garrix', 'Martin Garrix', 'Martin Garrix', 'NL', 'Europe', 'solo', '', 'M', 'https://i.ytimg.com/vi/o7iL2KzDh38/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('marvin-gaye', 'Marvin Gaye', 'Marvin Gaye', 'Marvin Gaye', 'US', 'North America', 'solo', '', 'M', 'https://i.ytimg.com/vi/ABfQuZqq8wg/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('master-kg', 'Master KG', 'Master KG', 'Master KG', 'ZA', 'Africa', 'solo', '', 'M', 'https://i.ytimg.com/vi/fCZVL_8D048/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('metallica', 'Metallica', 'Metallica', 'Metallica', 'US', 'North America', 'solo', '', 'M', 'https://i.ytimg.com/vi/tAGnKpE4NCI/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('miki-matsubara', 'Miki Matsubara', 'Miki Matsubara', 'Miki Matsubara', 'JP', 'Asia', 'solo', '', 'M', 'https://i.ytimg.com/vi/nRmlLrI0OVk/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('miles-davis', 'Miles Davis', 'Miles Davis', 'Miles Davis', 'US', 'North America', 'solo', '', 'M', 'https://i.ytimg.com/vi/k94zDsJ-JMU/hqdefault.jpg', '등록된 곡 4곡 · 상세 음악사전 정보 준비 중', 4),
  ('miriam-makeba', 'Miriam Makeba', 'Miriam Makeba', 'Miriam Makeba', 'ZA', 'Africa', 'solo', '', 'M', 'https://i.ytimg.com/vi/kaMK3tHy_Ok/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('nat-king-cole', 'Nat King Cole Trio', 'Nat King Cole Trio', 'Nat King Cole Trio', 'US', 'North America', 'solo', '', 'N', 'https://i.ytimg.com/vi/hph8xZTq2ZY/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('natalia-lafourcade', 'Natalia Lafourcade', 'Natalia Lafourcade', 'Natalia Lafourcade', 'MX', 'North America', 'solo', '', 'N', 'https://i.ytimg.com/vi/IKmPci5VXz0/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('nct-u', 'NCT U', 'NCT U', 'NCT U', 'KR', 'Asia', 'solo', '', 'N', 'https://i.ytimg.com/vi/tyrVtwE8Gv0/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('nelly', 'Nelly', 'Nelly', 'Nelly', 'US', 'North America', 'solo', '', 'N', 'https://i.ytimg.com/vi/8WYHDfJDPDc/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('newjeans', 'NewJeans', 'NewJeans', 'NewJeans', 'KR', 'Asia', 'solo', '', 'N', 'https://i.ytimg.com/vi/ArmDp-zijuc/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('nick-drake', 'Nick Drake', 'Nick Drake', 'Nick Drake', 'GB', 'Europe', 'solo', '', 'N', 'https://i.ytimg.com/vi/idcaRTg4-fM/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('nicki-minaj', 'Nicki Minaj', 'Nicki Minaj', 'Nicki Minaj', 'US', 'North America', 'solo', '', 'N', 'https://i.ytimg.com/vi/he3DJLXbebI/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('nina-simone', 'Nina Simone', 'Nina Simone', 'Nina Simone', 'US', 'North America', 'solo', '', 'N', 'https://i.ytimg.com/vi/JS8LWRCS6do/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('notorious-big', 'The Notorious B.I.G.', 'The Notorious B.I.G.', 'The Notorious B.I.G.', 'US', 'North America', 'solo', '', 'T', 'https://i.ytimg.com/vi/gUhRKVIjJtw/hqdefault.jpg', '등록된 곡 4곡 · 상세 음악사전 정보 준비 중', 4),
  ('omah-lay', 'Omah Lay', 'Omah Lay', 'Omah Lay', 'NG', 'Africa', 'solo', '', 'O', 'https://i.ytimg.com/vi/k6eE3c70hgg/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('os-mutantes', 'Os Mutantes', 'Os Mutantes', 'Os Mutantes', 'BR', 'South America', 'solo', '', 'O', 'https://i.ytimg.com/vi/TlYxS9kQljs/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1);

INSERT OR IGNORE INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity) VALUES
  ('paul-de-senneville', 'Paul de Senneville', 'Paul de Senneville', 'Paul de Senneville', 'FR', 'Europe', 'solo', '', 'P', 'https://i.ytimg.com/vi/EFJ7kDva7JE/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('pentagon', 'PENTAGON', 'PENTAGON', 'PENTAGON', 'KR', 'Asia', 'solo', '', 'P', 'https://i.ytimg.com/vi/Nu2yQ1zYDYU/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('pink-floyd', 'Pink Floyd', 'Pink Floyd', 'Pink Floyd', 'GB', 'Europe', 'solo', '', 'P', 'https://i.ytimg.com/vi/7jMlFXouPk8/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('pitbull', 'Pitbull', 'Pitbull', 'Pitbull', 'US', 'North America', 'solo', '', 'P', 'https://i.ytimg.com/vi/hHUbLv4ThOo/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('protoje', 'Protoje', 'Protoje', 'Protoje', 'JM', 'North America', 'solo', '', 'P', 'https://i.ytimg.com/vi/hzqFmXZ8tOE/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('pyotr-ilyich-tchaikovsky', 'Pyotr Ilyich Tchaikovsky', 'Pyotr Ilyich Tchaikovsky', 'Pyotr Ilyich Tchaikovsky', 'RU', 'Europe', 'solo', '', 'P', 'https://i.ytimg.com/vi/7L8Cpl6U9-A/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('red-hot-chili-peppers', 'Red Hot Chili Peppers', 'Red Hot Chili Peppers', 'Red Hot Chili Peppers', 'US', 'North America', 'solo', '', 'R', 'https://i.ytimg.com/vi/GLvohMXgcBo/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('rema', 'Rema', 'Rema', 'Rema', 'NG', 'Africa', 'solo', '', 'R', 'https://i.ytimg.com/vi/CQLsdm1ZYAw/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('rich-gang', 'Rich Gang', 'Rich Gang', 'Rich Gang', 'US', 'North America', 'solo', '', 'R', 'https://i.ytimg.com/vi/nGt_JGHYEO4/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('ricky-martin', 'Ricky Martin', 'Ricky Martin', 'Ricky Martin', 'PR', 'North America', 'solo', '', 'R', 'https://i.ytimg.com/vi/iOe6dI2JhgU/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('rihanna', 'Rihanna', 'Rihanna', 'Rihanna', 'BB', 'North America', 'solo', '', 'R', 'https://i.ytimg.com/vi/rp4UwPZfRis/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('ritchie-valens', 'Ritchie Valens', 'Ritchie Valens', 'Ritchie Valens', 'US', 'North America', 'solo', '', 'R', 'https://i.ytimg.com/vi/BycLmWI97Nc/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('romeo-santos', 'Romeo Santos', 'Romeo Santos', 'Romeo Santos', 'US', 'North America', 'solo', '', 'R', 'https://i.ytimg.com/vi/QFs3PIZb3js/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('rudeboy', 'Rudeboy', 'Rudeboy', 'Rudeboy', 'NG', 'Africa', 'solo', '', 'R', 'https://i.ytimg.com/vi/KQ7FpYDQLOI/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('ryo-fukui', 'Ryo Fukui', 'Ryo Fukui', 'Ryo Fukui', 'JP', 'Asia', 'solo', '', 'R', 'https://i.ytimg.com/vi/F5EFsUU7RRA/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('sade', 'Sade', 'Sade', 'Sade', 'GB', 'Europe', 'solo', '', 'S', 'https://i.ytimg.com/vi/4TYv2PhG89A/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('santana', 'Santana', 'Santana', 'Santana', 'US', 'North America', 'solo', '', 'S', 'https://i.ytimg.com/vi/U3XPzwjhSZw/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('seventeen', 'SEVENTEEN', 'SEVENTEEN', 'SEVENTEEN', 'KR', 'Asia', 'solo', '', 'S', 'https://i.ytimg.com/vi/-GQg25oP0S4/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('shakira', 'Shakira', 'Shakira', 'Shakira', 'CO', 'South America', 'solo', '', 'S', 'https://i.ytimg.com/vi/weRHyjj34ZE/hqdefault.jpg', '등록된 곡 5곡 · 상세 음악사전 정보 준비 중', 5),
  ('shania-twain', 'Shania Twain', 'Shania Twain', 'Shania Twain', 'CA', 'North America', 'solo', '', 'S', 'https://i.ytimg.com/vi/8N2k-gv6xNE/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1);

INSERT OR IGNORE INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity) VALUES
  ('shinee', 'SHINee', 'SHINee', 'SHINee', 'KR', 'Asia', 'solo', '', 'S', 'https://i.ytimg.com/vi/VTASffPQGhY/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('silica-gel', 'Silica Gel', 'Silica Gel', 'Silica Gel', 'KR', 'Asia', 'solo', '', 'S', 'https://i.ytimg.com/vi/JaIMSzE5yLA/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('simon-and-garfunkel', 'Simon & Garfunkel', 'Simon & Garfunkel', 'Simon & Garfunkel', 'US', 'North America', 'solo', '', 'S', 'https://i.ytimg.com/vi/4fWyzwo1xg0/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('soul-asylum', 'Soul Asylum', 'Soul Asylum', 'Soul Asylum', 'US', 'North America', 'solo', '', 'S', 'https://i.ytimg.com/vi/NRtvqT_wMeY/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('spice-girls', 'Spice Girls', 'Spice Girls', 'Spice Girls', 'GB', 'Europe', 'solo', '', 'S', 'https://i.ytimg.com/vi/gJLIiF15wjQ/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('stan-getz', 'Stan Getz', 'Stan Getz', 'Stan Getz', 'US', 'North America', 'solo', '', 'S', 'https://i.ytimg.com/vi/N-TKOh0zsvU/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('stevie-wonder', 'Stevie Wonder', 'Stevie Wonder', 'Stevie Wonder', 'US', 'North America', 'solo', '', 'S', 'https://i.ytimg.com/vi/ftdZ363R9kQ/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('stray-kids', 'Stray Kids', 'Stray Kids', 'Stray Kids', 'KR', 'Asia', 'solo', '', 'S', 'https://i.ytimg.com/vi/JsOOis4bBFg/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('swedish-house-mafia', 'Swedish House Mafia', 'Swedish House Mafia', 'Swedish House Mafia', 'SE', 'Europe', 'solo', '', 'S', 'https://i.ytimg.com/vi/1y6smkh6c-0/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('taylor-swift', 'Taylor Swift', 'Taylor Swift', 'Taylor Swift', 'US', 'North America', 'solo', '', 'T', 'https://i.ytimg.com/vi/b1kbLwvqugk/hqdefault.jpg', '등록된 곡 3곡 · 상세 음악사전 정보 준비 중', 3),
  ('tears-for-fears', 'Tears for Fears', 'Tears for Fears', 'Tears for Fears', 'GB', 'Europe', 'solo', '', 'T', 'https://i.ytimg.com/vi/aGCdLKXNF3w/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('the-carters', 'THE CARTERS', 'THE CARTERS', 'THE CARTERS', 'US', 'North America', 'solo', '', 'T', 'https://i.ytimg.com/vi/kbMqWXnpXcA/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('the-chemical-brothers', 'The Chemical Brothers', 'The Chemical Brothers', 'The Chemical Brothers', 'GB', 'Europe', 'solo', '', 'T', 'https://i.ytimg.com/vi/Xu3FTEmN-eg/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('the-chicks', 'The Chicks', 'The Chicks', 'The Chicks', 'US', 'North America', 'solo', '', 'T', 'https://i.ytimg.com/vi/AbfgxznPmZM/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('the-highwaymen', 'The Highwaymen', 'The Highwaymen', 'The Highwaymen', 'US', 'North America', 'solo', '', 'T', 'https://i.ytimg.com/vi/aFkcAH-m9W0/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('the-killers', 'The Killers', 'The Killers', 'The Killers', 'US', 'North America', 'solo', '', 'T', 'https://i.ytimg.com/vi/gGdGFtwCNBE/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('the-prodigy', 'The Prodigy', 'The Prodigy', 'The Prodigy', 'GB', 'Europe', 'solo', '', 'T', 'https://i.ytimg.com/vi/6_PAHbqq-o4/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('the-sugarhill-gang', 'The Sugarhill Gang', 'The Sugarhill Gang', 'The Sugarhill Gang', 'US', 'North America', 'solo', '', 'T', 'https://i.ytimg.com/vi/MyMta4RIrlg/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('the-weeknd', 'The Weeknd', 'The Weeknd', 'The Weeknd', 'CA', 'North America', 'solo', '', 'T', 'https://i.ytimg.com/vi/4NRXx6U8ABQ/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('the-white-stripes', 'The White Stripes', 'The White Stripes', 'The White Stripes', 'US', 'North America', 'solo', '', 'T', 'https://i.ytimg.com/vi/0J2QdDbelmY/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1);

INSERT OR IGNORE INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity) VALUES
  ('tim-mcgraw', 'Tim McGraw', 'Tim McGraw', 'Tim McGraw', 'US', 'North America', 'solo', '', 'T', 'https://i.ytimg.com/vi/KmxaY_OVvWA/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('tlc', 'TLC', 'TLC', 'TLC', 'US', 'North America', 'solo', '', 'T', 'https://i.ytimg.com/vi/FrLequ6dUdM/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('tracy-chapman', 'Tracy Chapman', 'Tracy Chapman', 'Tracy Chapman', 'US', 'North America', 'solo', '', 'T', 'https://i.ytimg.com/vi/AIOAlaACuv4/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('trisha-yearwood', 'Trisha Yearwood', 'Trisha Yearwood', 'Trisha Yearwood', 'US', 'North America', 'solo', '', 'T', 'https://i.ytimg.com/vi/mUFObCZtGWQ/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('twice', 'TWICE', 'TWICE', 'TWICE', 'KR', 'Asia', 'solo', '', 'T', 'https://i.ytimg.com/vi/Sz_wWzgh-vQ/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('tyla', 'Tyla', 'Tyla', 'Tyla', 'ZA', 'Africa', 'solo', '', 'T', 'https://i.ytimg.com/vi/XoiOOiuH8iI/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('u2', 'U2', 'U2', 'U2', 'IE', 'Europe', 'solo', '', 'U', 'https://i.ytimg.com/vi/ftjEcrrf7r0/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('usher', 'Usher', 'Usher', 'Usher', 'US', 'North America', 'solo', '', 'U', 'https://i.ytimg.com/vi/pD8mxge6kek/hqdefault.jpg', '등록된 곡 2곡 · 상세 음악사전 정보 준비 중', 2),
  ('vangelis', 'Vangelis', 'Vangelis', 'Vangelis', 'GR', 'Europe', 'solo', '', 'V', 'https://i.ytimg.com/vi/8a-HfNE3EIo/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('willie-nelson', 'Willie Nelson', 'Willie Nelson', 'Willie Nelson', 'US', 'North America', 'solo', '', 'W', 'https://i.ytimg.com/vi/R7f189Z0v0Y/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('wizkid', 'Wizkid', 'Wizkid', 'Wizkid', 'NG', 'Africa', 'solo', '', 'W', 'https://i.ytimg.com/vi/jipQpjUA_o8/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('wolfgang-amadeus-mozart', 'Wolfgang Amadeus Mozart', 'Wolfgang Amadeus Mozart', 'Wolfgang Amadeus Mozart', 'AT', 'Europe', 'solo', '', 'W', 'https://i.ytimg.com/vi/k1-TrAvp_xs/hqdefault.jpg', '등록된 곡 3곡 · 상세 음악사전 정보 준비 중', 3),
  ('yoo-jaeha', '유재하', 'Yoo Jae-ha', '유재하', 'KR', 'Asia', 'solo', 'ㅇ', 'Y', 'https://i.ytimg.com/vi/Rl4yznk7nII/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('zack-hemsey', 'Zack Hemsey', 'Zack Hemsey', 'Zack Hemsey', 'US', 'North America', 'solo', '', 'Z', 'https://i.ytimg.com/vi/oN2Xs-MvxLw/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1),
  ('zedd', 'Zedd', 'Zedd', 'Zedd', 'DE', 'Europe', 'solo', '', 'Z', 'https://i.ytimg.com/vi/IxxstCcJlsc/hqdefault.jpg', '등록된 곡 1곡 · 상세 음악사전 정보 준비 중', 1);

-- 2) posts.artist_slug 백필 (비어 있는 곡만)
UPDATE posts SET artist_slug = 'jay-z' WHERE artist_slug IS NULL AND wr_id IN (694, 495);
UPDATE posts SET artist_slug = 'kendrick-lamar' WHERE artist_slug IS NULL AND wr_id IN (693, 692, 691);
UPDATE posts SET artist_slug = 'notorious-big' WHERE artist_slug IS NULL AND wr_id IN (690, 689, 688, 318);
UPDATE posts SET artist_slug = '2pac' WHERE artist_slug IS NULL AND wr_id IN (687, 686, 685);
UPDATE posts SET artist_slug = 'ludwig-van-beethoven' WHERE artist_slug IS NULL AND wr_id IN (684, 404, 399, 397, 328);
UPDATE posts SET artist_slug = 'frederic-chopin' WHERE artist_slug IS NULL AND wr_id IN (683, 678, 677, 402);
UPDATE posts SET artist_slug = 'camille-saint-saens' WHERE artist_slug IS NULL AND wr_id IN (682);
UPDATE posts SET artist_slug = 'edvard-grieg' WHERE artist_slug IS NULL AND wr_id IN (681);
UPDATE posts SET artist_slug = 'wolfgang-amadeus-mozart' WHERE artist_slug IS NULL AND wr_id IN (680, 674, 673);
UPDATE posts SET artist_slug = 'pyotr-ilyich-tchaikovsky' WHERE artist_slug IS NULL AND wr_id IN (679, 676);
UPDATE posts SET artist_slug = 'johannes-brahms' WHERE artist_slug IS NULL AND wr_id IN (675);
UPDATE posts SET artist_slug = 'charles-gounod' WHERE artist_slug IS NULL AND wr_id IN (672);
UPDATE posts SET artist_slug = 'johann-sebastian-bach' WHERE artist_slug IS NULL AND wr_id IN (671, 670);
UPDATE posts SET artist_slug = 'bill-evans' WHERE artist_slug IS NULL AND wr_id IN (669);
UPDATE posts SET artist_slug = 'billie-holiday' WHERE artist_slug IS NULL AND wr_id IN (668, 667, 666);
UPDATE posts SET artist_slug = 'etta-james' WHERE artist_slug IS NULL AND wr_id IN (665);
UPDATE posts SET artist_slug = 'ella-fitzgerald' WHERE artist_slug IS NULL AND wr_id IN (664, 663, 662, 661);
UPDATE posts SET artist_slug = 'john-coltrane' WHERE artist_slug IS NULL AND wr_id IN (660, 659, 658);
UPDATE posts SET artist_slug = 'miles-davis' WHERE artist_slug IS NULL AND wr_id IN (657, 656, 655, 391);
UPDATE posts SET artist_slug = 'nina-simone' WHERE artist_slug IS NULL AND wr_id IN (654, 653);
UPDATE posts SET artist_slug = 'aerosmith' WHERE artist_slug IS NULL AND wr_id IN (652);
UPDATE posts SET artist_slug = 'journey' WHERE artist_slug IS NULL AND wr_id IN (651);
UPDATE posts SET artist_slug = 'pink-floyd' WHERE artist_slug IS NULL AND wr_id IN (650, 649);
UPDATE posts SET artist_slug = 'u2' WHERE artist_slug IS NULL AND wr_id IN (648, 647);
UPDATE posts SET artist_slug = 'green-day' WHERE artist_slug IS NULL AND wr_id IN (646, 645);
UPDATE posts SET artist_slug = 'red-hot-chili-peppers' WHERE artist_slug IS NULL AND wr_id IN (644, 643);
UPDATE posts SET artist_slug = 'bon-jovi' WHERE artist_slug IS NULL AND wr_id IN (642, 641);
UPDATE posts SET artist_slug = 'metallica' WHERE artist_slug IS NULL AND wr_id IN (640, 639);
UPDATE posts SET artist_slug = 'acdc' WHERE artist_slug IS NULL AND wr_id IN (638, 637);
UPDATE posts SET artist_slug = 'guns-n-roses' WHERE artist_slug IS NULL AND wr_id IN (636, 635);
UPDATE posts SET artist_slug = 'katseye' WHERE artist_slug IS NULL AND wr_id IN (634);
UPDATE posts SET artist_slug = 'gidle' WHERE artist_slug IS NULL AND wr_id IN (633);
UPDATE posts SET artist_slug = 'itzy' WHERE artist_slug IS NULL AND wr_id IN (632);
UPDATE posts SET artist_slug = 'twice' WHERE artist_slug IS NULL AND wr_id IN (631, 370);
UPDATE posts SET artist_slug = 'seventeen' WHERE artist_slug IS NULL AND wr_id IN (630);
UPDATE posts SET artist_slug = 'stray-kids' WHERE artist_slug IS NULL AND wr_id IN (629);
UPDATE posts SET artist_slug = 'le-sserafim' WHERE artist_slug IS NULL AND wr_id IN (628);
UPDATE posts SET artist_slug = 'newjeans' WHERE artist_slug IS NULL AND wr_id IN (627);
UPDATE posts SET artist_slug = 'aespa' WHERE artist_slug IS NULL AND wr_id IN (626, 625);
UPDATE posts SET artist_slug = 'shinee' WHERE artist_slug IS NULL AND wr_id IN (624, 623);
UPDATE posts SET artist_slug = 'exo' WHERE artist_slug IS NULL AND wr_id IN (622, 621, 375);
UPDATE posts SET artist_slug = 'girls-generation' WHERE artist_slug IS NULL AND wr_id IN (620, 619);
UPDATE posts SET artist_slug = 'jung-kook' WHERE artist_slug IS NULL AND wr_id IN (618);
UPDATE posts SET artist_slug = 'blackpink' WHERE artist_slug IS NULL AND wr_id IN (617, 374, 371);
UPDATE posts SET artist_slug = 'bts' WHERE artist_slug IS NULL AND wr_id IN (616, 615, 377, 373, 372, 2);
UPDATE posts SET artist_slug = 'taylor-swift' WHERE artist_slug IS NULL AND wr_id IN (614, 606, 605);
UPDATE posts SET artist_slug = 'lady-gaga' WHERE artist_slug IS NULL AND wr_id IN (613, 610, 609);
UPDATE posts SET artist_slug = 'coldplay' WHERE artist_slug IS NULL AND wr_id IN (612, 611);
UPDATE posts SET artist_slug = 'michael-jackson' WHERE artist_slug IS NULL AND wr_id IN (608, 607, 506, 20);
UPDATE posts SET artist_slug = 'spice-girls' WHERE artist_slug IS NULL AND wr_id IN (604);
UPDATE posts SET artist_slug = 'backstreet-boys' WHERE artist_slug IS NULL AND wr_id IN (603, 602);
UPDATE posts SET artist_slug = 'britney-spears' WHERE artist_slug IS NULL AND wr_id IN (601, 600);
UPDATE posts SET artist_slug = 'madonna' WHERE artist_slug IS NULL AND wr_id IN (599, 598);
UPDATE posts SET artist_slug = 'cyndi-lauper' WHERE artist_slug IS NULL AND wr_id IN (597, 596);
UPDATE posts SET artist_slug = 'a-ha' WHERE artist_slug IS NULL AND wr_id IN (595);
UPDATE posts SET artist_slug = 'miki-matsubara' WHERE artist_slug IS NULL AND wr_id IN (594);
UPDATE posts SET artist_slug = 'mariya-takeuchi' WHERE artist_slug IS NULL AND wr_id IN (593);
UPDATE posts SET artist_slug = 'edith-piaf' WHERE artist_slug IS NULL AND wr_id IN (592, 591);
UPDATE posts SET artist_slug = 'protoje' WHERE artist_slug IS NULL AND wr_id IN (590);
UPDATE posts SET artist_slug = 'damian-marley' WHERE artist_slug IS NULL AND wr_id IN (589);
UPDATE posts SET artist_slug = 'bob-marley' WHERE artist_slug IS NULL AND wr_id IN (588, 587);
UPDATE posts SET artist_slug = 'libianca' WHERE artist_slug IS NULL AND wr_id IN (586);
UPDATE posts SET artist_slug = 'davido' WHERE artist_slug IS NULL AND wr_id IN (585, 458);
UPDATE posts SET artist_slug = 'burna-boy' WHERE artist_slug IS NULL AND wr_id IN (584, 457);
UPDATE posts SET artist_slug = 'omah-lay' WHERE artist_slug IS NULL AND wr_id IN (583);
UPDATE posts SET artist_slug = 'fireboy-dml' WHERE artist_slug IS NULL AND wr_id IN (582);
UPDATE posts SET artist_slug = 'wizkid' WHERE artist_slug IS NULL AND wr_id IN (581);
UPDATE posts SET artist_slug = 'rema' WHERE artist_slug IS NULL AND wr_id IN (580);
UPDATE posts SET artist_slug = 'joe-hisaishi' WHERE artist_slug IS NULL AND wr_id IN (579, 578, 577);
UPDATE posts SET artist_slug = 'ludovico-einaudi' WHERE artist_slug IS NULL AND wr_id IN (576, 575);
UPDATE posts SET artist_slug = 'ennio-morricone' WHERE artist_slug IS NULL AND wr_id IN (574, 573, 572);
UPDATE posts SET artist_slug = 'john-williams' WHERE artist_slug IS NULL AND wr_id IN (571, 570, 569, 568, 567);
UPDATE posts SET artist_slug = 'fleetwood-mac' WHERE artist_slug IS NULL AND wr_id IN (566, 565);
UPDATE posts SET artist_slug = 'the-chicks' WHERE artist_slug IS NULL AND wr_id IN (564);
UPDATE posts SET artist_slug = 'tim-mcgraw' WHERE artist_slug IS NULL AND wr_id IN (563);
UPDATE posts SET artist_slug = 'trisha-yearwood' WHERE artist_slug IS NULL AND wr_id IN (562);
UPDATE posts SET artist_slug = 'deana-carter' WHERE artist_slug IS NULL AND wr_id IN (561);
UPDATE posts SET artist_slug = 'lee-ann-womack' WHERE artist_slug IS NULL AND wr_id IN (560);
UPDATE posts SET artist_slug = 'bob-dylan' WHERE artist_slug IS NULL AND wr_id IN (559);
UPDATE posts SET artist_slug = 'the-highwaymen' WHERE artist_slug IS NULL AND wr_id IN (558);
UPDATE posts SET artist_slug = 'willie-nelson' WHERE artist_slug IS NULL AND wr_id IN (557);
UPDATE posts SET artist_slug = 'shania-twain' WHERE artist_slug IS NULL AND wr_id IN (556);
UPDATE posts SET artist_slug = 'alan-jackson' WHERE artist_slug IS NULL AND wr_id IN (555);
UPDATE posts SET artist_slug = 'johnny-cash' WHERE artist_slug IS NULL AND wr_id IN (554, 553);
UPDATE posts SET artist_slug = 'keith-urban' WHERE artist_slug IS NULL AND wr_id IN (552);
UPDATE posts SET artist_slug = 'chris-stapleton' WHERE artist_slug IS NULL AND wr_id IN (551);
UPDATE posts SET artist_slug = 'juanes' WHERE artist_slug IS NULL AND wr_id IN (550);
UPDATE posts SET artist_slug = 'carlos-vives' WHERE artist_slug IS NULL AND wr_id IN (549, 432);
UPDATE posts SET artist_slug = 'celia-cruz' WHERE artist_slug IS NULL AND wr_id IN (548, 547);
UPDATE posts SET artist_slug = 'luis-miguel' WHERE artist_slug IS NULL AND wr_id IN (546, 545, 544);
UPDATE posts SET artist_slug = 'enrique-iglesias' WHERE artist_slug IS NULL AND wr_id IN (543, 542, 541);
UPDATE posts SET artist_slug = 'shakira' WHERE artist_slug IS NULL AND wr_id IN (540, 539, 538, 453, 429);
UPDATE posts SET artist_slug = 'marc-anthony' WHERE artist_slug IS NULL AND wr_id IN (537, 436, 434);
UPDATE posts SET artist_slug = 'ricky-martin' WHERE artist_slug IS NULL AND wr_id IN (536, 535);
UPDATE posts SET artist_slug = 'dirty-vegas' WHERE artist_slug IS NULL AND wr_id IN (534);
UPDATE posts SET artist_slug = 'kygo' WHERE artist_slug IS NULL AND wr_id IN (533);
UPDATE posts SET artist_slug = 'bomfunk-mcs' WHERE artist_slug IS NULL AND wr_id IN (532);
UPDATE posts SET artist_slug = 'jamiroquai' WHERE artist_slug IS NULL AND wr_id IN (531);
UPDATE posts SET artist_slug = 'the-chemical-brothers' WHERE artist_slug IS NULL AND wr_id IN (530, 529);
UPDATE posts SET artist_slug = 'fatboy-slim' WHERE artist_slug IS NULL AND wr_id IN (528, 527);
UPDATE posts SET artist_slug = 'the-prodigy' WHERE artist_slug IS NULL AND wr_id IN (526, 525);
UPDATE posts SET artist_slug = 'martin-garrix' WHERE artist_slug IS NULL AND wr_id IN (524, 523);
UPDATE posts SET artist_slug = 'alan-walker' WHERE artist_slug IS NULL AND wr_id IN (522, 521);
UPDATE posts SET artist_slug = 'avicii' WHERE artist_slug IS NULL AND wr_id IN (520, 519);
UPDATE posts SET artist_slug = 'al-green' WHERE artist_slug IS NULL AND wr_id IN (518);
UPDATE posts SET artist_slug = 'george-benson' WHERE artist_slug IS NULL AND wr_id IN (517, 390);
UPDATE posts SET artist_slug = 'mariah-carey' WHERE artist_slug IS NULL AND wr_id IN (516);
UPDATE posts SET artist_slug = 'bill-withers' WHERE artist_slug IS NULL AND wr_id IN (515);
UPDATE posts SET artist_slug = 'stevie-wonder' WHERE artist_slug IS NULL AND wr_id IN (514, 486);
UPDATE posts SET artist_slug = 'luther-vandross' WHERE artist_slug IS NULL AND wr_id IN (513);
UPDATE posts SET artist_slug = 'bobby-caldwell' WHERE artist_slug IS NULL AND wr_id IN (512);
UPDATE posts SET artist_slug = 'keyshia-cole' WHERE artist_slug IS NULL AND wr_id IN (511);
UPDATE posts SET artist_slug = 'h-e-r' WHERE artist_slug IS NULL AND wr_id IN (510);
UPDATE posts SET artist_slug = 'usher' WHERE artist_slug IS NULL AND wr_id IN (509, 409);
UPDATE posts SET artist_slug = 'amy-winehouse' WHERE artist_slug IS NULL AND wr_id IN (508);
UPDATE posts SET artist_slug = 'rihanna' WHERE artist_slug IS NULL AND wr_id IN (507, 367);
UPDATE posts SET artist_slug = 'whitney-houston' WHERE artist_slug IS NULL AND wr_id IN (505, 21);
UPDATE posts SET artist_slug = 'beyonce' WHERE artist_slug IS NULL AND wr_id IN (504);
UPDATE posts SET artist_slug = 'alicia-keys' WHERE artist_slug IS NULL AND wr_id IN (503, 502);
UPDATE posts SET artist_slug = 'the-carters' WHERE artist_slug IS NULL AND wr_id IN (501);
UPDATE posts SET artist_slug = 'keri-hilson' WHERE artist_slug IS NULL AND wr_id IN (500);
UPDATE posts SET artist_slug = 'future' WHERE artist_slug IS NULL AND wr_id IN (499, 411);
UPDATE posts SET artist_slug = 'dr-dre' WHERE artist_slug IS NULL AND wr_id IN (498, 408);
UPDATE posts SET artist_slug = 'kanye-west' WHERE artist_slug IS NULL AND wr_id IN (497, 496);
UPDATE posts SET artist_slug = 'harry-styles' WHERE artist_slug IS NULL AND wr_id IN (494);
UPDATE posts SET artist_slug = 'iu' WHERE artist_slug IS NULL AND wr_id IN (493);
UPDATE posts SET artist_slug = 'daft-punk' WHERE artist_slug IS NULL AND wr_id IN (492);
UPDATE posts SET artist_slug = 'fugees' WHERE artist_slug IS NULL AND wr_id IN (491);
UPDATE posts SET artist_slug = 'tears-for-fears' WHERE artist_slug IS NULL AND wr_id IN (490);
UPDATE posts SET artist_slug = 'sade' WHERE artist_slug IS NULL AND wr_id IN (489, 327);
UPDATE posts SET artist_slug = 'vangelis' WHERE artist_slug IS NULL AND wr_id IN (488);
UPDATE posts SET artist_slug = 'eagles' WHERE artist_slug IS NULL AND wr_id IN (487);
UPDATE posts SET artist_slug = 'stan-getz' WHERE artist_slug IS NULL AND wr_id IN (485);
UPDATE posts SET artist_slug = 'kizz-daniel' WHERE artist_slug IS NULL AND wr_id IN (460);
UPDATE posts SET artist_slug = 'rudeboy' WHERE artist_slug IS NULL AND wr_id IN (459);
UPDATE posts SET artist_slug = 'tyla' WHERE artist_slug IS NULL AND wr_id IN (456);
UPDATE posts SET artist_slug = 'ayra-starr' WHERE artist_slug IS NULL AND wr_id IN (455);
UPDATE posts SET artist_slug = 'master-kg' WHERE artist_slug IS NULL AND wr_id IN (454);
UPDATE posts SET artist_slug = 'hans-zimmer' WHERE artist_slug IS NULL AND wr_id IN (452, 451, 449, 448, 447, 446);
UPDATE posts SET artist_slug = 'jatin-lalit' WHERE artist_slug IS NULL AND wr_id IN (450);
UPDATE posts SET artist_slug = 'zack-hemsey' WHERE artist_slug IS NULL AND wr_id IN (445);
UPDATE posts SET artist_slug = 'josh-turner' WHERE artist_slug IS NULL AND wr_id IN (444);
UPDATE posts SET artist_slug = 'luke-bryan' WHERE artist_slug IS NULL AND wr_id IN (443);
UPDATE posts SET artist_slug = 'brad-paisley' WHERE artist_slug IS NULL AND wr_id IN (442);
UPDATE posts SET artist_slug = 'brantley-gilbert' WHERE artist_slug IS NULL AND wr_id IN (441);
UPDATE posts SET artist_slug = 'darius-rucker' WHERE artist_slug IS NULL AND wr_id IN (440);
UPDATE posts SET artist_slug = 'luke-combs' WHERE artist_slug IS NULL AND wr_id IN (439);
UPDATE posts SET artist_slug = 'kane-brown' WHERE artist_slug IS NULL AND wr_id IN (438);
UPDATE posts SET artist_slug = 'brett-young' WHERE artist_slug IS NULL AND wr_id IN (437);
UPDATE posts SET artist_slug = 'j-balvin' WHERE artist_slug IS NULL AND wr_id IN (435);
UPDATE posts SET artist_slug = 'gente-de-zona' WHERE artist_slug IS NULL AND wr_id IN (433);
UPDATE posts SET artist_slug = 'romeo-santos' WHERE artist_slug IS NULL AND wr_id IN (431);
UPDATE posts SET artist_slug = 'becky-g' WHERE artist_slug IS NULL AND wr_id IN (430);
UPDATE posts SET artist_slug = 'icona-pop' WHERE artist_slug IS NULL AND wr_id IN (428);
UPDATE posts SET artist_slug = 'empire-of-the-sun' WHERE artist_slug IS NULL AND wr_id IN (427);
UPDATE posts SET artist_slug = 'zedd' WHERE artist_slug IS NULL AND wr_id IN (426);
UPDATE posts SET artist_slug = 'david-guetta' WHERE artist_slug IS NULL AND wr_id IN (425, 421);
UPDATE posts SET artist_slug = 'kiesza' WHERE artist_slug IS NULL AND wr_id IN (424);
UPDATE posts SET artist_slug = 'calvin-harris' WHERE artist_slug IS NULL AND wr_id IN (423);
UPDATE posts SET artist_slug = 'swedish-house-mafia' WHERE artist_slug IS NULL AND wr_id IN (422);
UPDATE posts SET artist_slug = 'tlc' WHERE artist_slug IS NULL AND wr_id IN (420);
UPDATE posts SET artist_slug = 'fantasia' WHERE artist_slug IS NULL AND wr_id IN (419);
UPDATE posts SET artist_slug = 'chris-brown' WHERE artist_slug IS NULL AND wr_id IN (418, 414);
UPDATE posts SET artist_slug = 'nicki-minaj' WHERE artist_slug IS NULL AND wr_id IN (417);
UPDATE posts SET artist_slug = 'ella-mai' WHERE artist_slug IS NULL AND wr_id IN (416);
UPDATE posts SET artist_slug = 'mario' WHERE artist_slug IS NULL AND wr_id IN (415);
UPDATE posts SET artist_slug = 'bruno-mars' WHERE artist_slug IS NULL AND wr_id IN (413, 366, 363);
UPDATE posts SET artist_slug = 'rich-gang' WHERE artist_slug IS NULL AND wr_id IN (412);
UPDATE posts SET artist_slug = '50-cent' WHERE artist_slug IS NULL AND wr_id IN (410, 405);
UPDATE posts SET artist_slug = 'nelly' WHERE artist_slug IS NULL AND wr_id IN (407);
UPDATE posts SET artist_slug = 'eminem' WHERE artist_slug IS NULL AND wr_id IN (406, 317);
UPDATE posts SET artist_slug = 'paul-de-senneville' WHERE artist_slug IS NULL AND wr_id IN (403);
UPDATE posts SET artist_slug = 'herman-beeftink' WHERE artist_slug IS NULL AND wr_id IN (401);
UPDATE posts SET artist_slug = 'jon-batiste' WHERE artist_slug IS NULL AND wr_id IN (400);
UPDATE posts SET artist_slug = 'bob-james-quartet' WHERE artist_slug IS NULL AND wr_id IN (396);
UPDATE posts SET artist_slug = 'nat-king-cole' WHERE artist_slug IS NULL AND wr_id IN (395, 388);
UPDATE posts SET artist_slug = 'herbie-hancock' WHERE artist_slug IS NULL AND wr_id IN (394);
UPDATE posts SET artist_slug = 'michael-buble' WHERE artist_slug IS NULL AND wr_id IN (392, 5);
UPDATE posts SET artist_slug = 'dave-brubeck' WHERE artist_slug IS NULL AND wr_id IN (389);
UPDATE posts SET artist_slug = 'soul-asylum' WHERE artist_slug IS NULL AND wr_id IN (387);
UPDATE posts SET artist_slug = 'creedence-clearwater-revival' WHERE artist_slug IS NULL AND wr_id IN (386);
UPDATE posts SET artist_slug = 'bullet-for-my-valentine' WHERE artist_slug IS NULL AND wr_id IN (385);
UPDATE posts SET artist_slug = 'kid-rock' WHERE artist_slug IS NULL AND wr_id IN (384, 383);
UPDATE posts SET artist_slug = 'the-killers' WHERE artist_slug IS NULL AND wr_id IN (382);
UPDATE posts SET artist_slug = 'the-white-stripes' WHERE artist_slug IS NULL AND wr_id IN (381);
UPDATE posts SET artist_slug = 'europe' WHERE artist_slug IS NULL AND wr_id IN (380);
UPDATE posts SET artist_slug = 'linkin-park' WHERE artist_slug IS NULL AND wr_id IN (379);
UPDATE posts SET artist_slug = 'pentagon' WHERE artist_slug IS NULL AND wr_id IN (378);
UPDATE posts SET artist_slug = 'nct-u' WHERE artist_slug IS NULL AND wr_id IN (376);
UPDATE posts SET artist_slug = 'pitbull' WHERE artist_slug IS NULL AND wr_id IN (369, 364);
UPDATE posts SET artist_slug = 'the-weeknd' WHERE artist_slug IS NULL AND wr_id IN (368);
UPDATE posts SET artist_slug = 'dj-khaled' WHERE artist_slug IS NULL AND wr_id IN (365);
UPDATE posts SET artist_slug = 'dua-lipa' WHERE artist_slug IS NULL AND wr_id IN (362);
UPDATE posts SET artist_slug = 'ed-sheeran' WHERE artist_slug IS NULL AND wr_id IN (361);
UPDATE posts SET artist_slug = 'silica-gel' WHERE artist_slug IS NULL AND wr_id IN (350);
UPDATE posts SET artist_slug = 'natalia-lafourcade' WHERE artist_slug IS NULL AND wr_id IN (349);
UPDATE posts SET artist_slug = 'boards-of-canada' WHERE artist_slug IS NULL AND wr_id IN (348);
UPDATE posts SET artist_slug = 'digable-planets' WHERE artist_slug IS NULL AND wr_id IN (347);
UPDATE posts SET artist_slug = 'yoo-jaeha' WHERE artist_slug IS NULL AND wr_id IN (346);
UPDATE posts SET artist_slug = 'anri' WHERE artist_slug IS NULL AND wr_id IN (345);
UPDATE posts SET artist_slug = 'ryo-fukui' WHERE artist_slug IS NULL AND wr_id IN (344);
UPDATE posts SET artist_slug = 'cymande' WHERE artist_slug IS NULL AND wr_id IN (343);
UPDATE posts SET artist_slug = 'nick-drake' WHERE artist_slug IS NULL AND wr_id IN (342);
UPDATE posts SET artist_slug = 'os-mutantes' WHERE artist_slug IS NULL AND wr_id IN (341);
UPDATE posts SET artist_slug = 'buena-vista-social-club' WHERE artist_slug IS NULL AND wr_id IN (335);
UPDATE posts SET artist_slug = 'miriam-makeba' WHERE artist_slug IS NULL AND wr_id IN (334);
UPDATE posts SET artist_slug = 'gipsy-kings' WHERE artist_slug IS NULL AND wr_id IN (333);
UPDATE posts SET artist_slug = 'santana' WHERE artist_slug IS NULL AND wr_id IN (332);
UPDATE posts SET artist_slug = 'ritchie-valens' WHERE artist_slug IS NULL AND wr_id IN (331);
UPDATE posts SET artist_slug = 'claude-debussy' WHERE artist_slug IS NULL AND wr_id IN (330);
UPDATE posts SET artist_slug = 'antonio-vivaldi' WHERE artist_slug IS NULL AND wr_id IN (329);
UPDATE posts SET artist_slug = 'marvin-gaye' WHERE artist_slug IS NULL AND wr_id IN (326, 324);
UPDATE posts SET artist_slug = 'aretha-franklin' WHERE artist_slug IS NULL AND wr_id IN (325);
UPDATE posts SET artist_slug = 'tracy-chapman' WHERE artist_slug IS NULL AND wr_id IN (323);
UPDATE posts SET artist_slug = 'simon-and-garfunkel' WHERE artist_slug IS NULL AND wr_id IN (322);
UPDATE posts SET artist_slug = 'dolly-parton' WHERE artist_slug IS NULL AND wr_id IN (321);
UPDATE posts SET artist_slug = 'john-denver' WHERE artist_slug IS NULL AND wr_id IN (320);
UPDATE posts SET artist_slug = 'coolio' WHERE artist_slug IS NULL AND wr_id IN (319);
UPDATE posts SET artist_slug = 'the-sugarhill-gang' WHERE artist_slug IS NULL AND wr_id IN (316);
UPDATE posts SET artist_slug = 'zard' WHERE artist_slug IS NULL AND wr_id IN (30);
UPDATE posts SET artist_slug = 'spitz' WHERE artist_slug IS NULL AND wr_id IN (29);
UPDATE posts SET artist_slug = 'utada-hikaru' WHERE artist_slug IS NULL AND wr_id IN (28);
UPDATE posts SET artist_slug = 'mrchildren' WHERE artist_slug IS NULL AND wr_id IN (27);
UPDATE posts SET artist_slug = 'x-japan' WHERE artist_slug IS NULL AND wr_id IN (26);
UPDATE posts SET artist_slug = 'matsuda-seiko' WHERE artist_slug IS NULL AND wr_id IN (25);
UPDATE posts SET artist_slug = 'adele' WHERE artist_slug IS NULL AND wr_id IN (24);
UPDATE posts SET artist_slug = 'oasis' WHERE artist_slug IS NULL AND wr_id IN (23);
UPDATE posts SET artist_slug = 'nirvana' WHERE artist_slug IS NULL AND wr_id IN (22);
UPDATE posts SET artist_slug = 'abba' WHERE artist_slug IS NULL AND wr_id IN (19);
UPDATE posts SET artist_slug = 'queen' WHERE artist_slug IS NULL AND wr_id IN (18);
UPDATE posts SET artist_slug = 'yoon-dohyun' WHERE artist_slug IS NULL AND wr_id IN (17);
UPDATE posts SET artist_slug = 'wonder-girls' WHERE artist_slug IS NULL AND wr_id IN (16);
UPDATE posts SET artist_slug = 'bigbang' WHERE artist_slug IS NULL AND wr_id IN (15);
UPDATE posts SET artist_slug = 'ses' WHERE artist_slug IS NULL AND wr_id IN (14);
UPDATE posts SET artist_slug = 'hot' WHERE artist_slug IS NULL AND wr_id IN (13);
UPDATE posts SET artist_slug = 'kim-geonmo' WHERE artist_slug IS NULL AND wr_id IN (12);
UPDATE posts SET artist_slug = 'seotaiji' WHERE artist_slug IS NULL AND wr_id IN (11);
UPDATE posts SET artist_slug = 'yiruma' WHERE artist_slug IS NULL AND wr_id IN (10);
UPDATE posts SET artist_slug = 'frank-sinatra' WHERE artist_slug IS NULL AND wr_id IN (9);
UPDATE posts SET artist_slug = 'glenn-miller' WHERE artist_slug IS NULL AND wr_id IN (8);
UPDATE posts SET artist_slug = 'andrea-bocelli' WHERE artist_slug IS NULL AND wr_id IN (7);
UPDATE posts SET artist_slug = 'shostakovich' WHERE artist_slug IS NULL AND wr_id IN (6);
UPDATE posts SET artist_slug = 'kim-yeonja' WHERE artist_slug IS NULL AND wr_id IN (4);
UPDATE posts SET artist_slug = 'the-beatles' WHERE artist_slug IS NULL AND wr_id IN (3);
UPDATE posts SET artist_slug = 'bibi' WHERE artist_slug IS NULL AND wr_id IN (1);

INSERT OR REPLACE INTO site_settings (setting_key, setting_value, updated_at) VALUES ('schema_version', '57', datetime('now'));
INSERT OR REPLACE INTO site_settings (setting_key, setting_value, updated_at) VALUES ('v57_artist_backfill', '1', datetime('now'));
