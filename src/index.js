/**
 * 뮤직 포털 v2 — Cloudflare Workers + D1 SQLite (Zero-dependency)
 * - 그누보드 5 호환 스켈레톤 + 글로벌 다중 교차 필터 + 아티스트관 + 매거진 + 연도별 스토리
 * - PBKDF2-SHA256 (random salt + timingSafeEqual) + HttpOnly; Secure; SameSite=Lax
 * - 로그인 시도 제한 (login_attempts) + 비밀번호 변경 API
 * - 보안 응답 헤더 5종 (CSP, X-Content-Type-Options, Referrer-Policy, X-Frame-Options, Permissions-Policy)
 * - 동적 robots.txt / sitemap.xml / 경로별 OG·Twitter·JSON-LD 주입
 * - CSV(따옴표·쉼표 안전 파서) / JSON 일괄 등록 + YouTube oEmbed 깨진 영상 점검 API
 */

const SESSION_COOKIE = 'mp_session';
const SESSION_DAYS = 7;
const PBKDF2_ITERATIONS = 100000;
const POINT_REGISTER = 100;
const POINT_POST_WRITE = 20;
const POINT_COMMENT_WRITE = 5;
const LOGIN_MAX_FAILS = 5;
const LOGIN_LOCK_MINUTES = 15;

const MUSIC_CATEGORIES = [
  '가요·K-POP',
  '팝',
  '록',
  'R&B·힙합',
  '일렉트로닉·디스코',
  '댄스스포츠',
  '왈츠',
  '룸바',
  '지터벅',
  '트로트',
  '재즈·클래식',
  'OST·뉴에이지',
  '곡 이야기·감상 포인트',
];

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https://i.ytimg.com https://img.youtube.com data:; frame-src https://www.youtube.com https://www.youtube-nocookie.com; connect-src 'self'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
};


let __migrated=false;
const __MIGRATE=["PRAGMA foreign_keys = ON", "ALTER TABLE posts ADD COLUMN artist_slug TEXT", "ALTER TABLE posts ADD COLUMN country TEXT NOT NULL DEFAULT 'KR'", "ALTER TABLE posts ADD COLUMN continent TEXT NOT NULL DEFAULT 'Asia'", "ALTER TABLE posts ADD COLUMN sub_genre TEXT NOT NULL DEFAULT ''", "ALTER TABLE posts ADD COLUMN release_year INTEGER", "ALTER TABLE posts ADD COLUMN era_decade TEXT NOT NULL DEFAULT ''", "ALTER TABLE posts ADD COLUMN tags TEXT NOT NULL DEFAULT ''", "ALTER TABLE posts ADD COLUMN story_text TEXT NOT NULL DEFAULT ''", "ALTER TABLE posts ADD COLUMN listening_points TEXT NOT NULL DEFAULT ''", "ALTER TABLE posts ADD COLUMN like_count INTEGER NOT NULL DEFAULT 0", "ALTER TABLE posts ADD COLUMN play_count INTEGER NOT NULL DEFAULT 0", "ALTER TABLE posts ADD COLUMN is_mv INTEGER NOT NULL DEFAULT 1", "ALTER TABLE posts ADD COLUMN status TEXT NOT NULL DEFAULT 'active'", "ALTER TABLE posts ADD COLUMN last_checked_at TEXT", "ALTER TABLE boards ADD COLUMN bo_desc TEXT NOT NULL DEFAULT ''", "UPDATE posts SET ca_name = '\uace1 \uc774\uc57c\uae30\u00b7\uac10\uc0c1 \ud3ec\uc778\ud2b8' WHERE ca_name = '\uc545\ubcf4\u00b7\uac00\uc0ac'", "UPDATE boards\nSET bo_categories = '\uac00\uc694\u00b7K-POP|\ud31d|\ub85d|R&B\u00b7\ud799\ud569|\uc77c\ub809\ud2b8\ub85c\ub2c9\u00b7\ub514\uc2a4\ucf54|\ub304\uc2a4\uc2a4\ud3ec\uce20|\uc648\uce20|\ub8f8\ubc14|\uc9c0\ud130\ubc85|\ud2b8\ub85c\ud2b8|\uc7ac\uc988\u00b7\ud074\ub798\uc2dd|OST\u00b7\ub274\uc5d0\uc774\uc9c0|\uace1 \uc774\uc57c\uae30\u00b7\uac10\uc0c1 \ud3ec\uc778\ud2b8',\n    bo_desc = '\uc804 \uc138\uacc4 \uba85\uace1\uacfc \uac10\uc0c1 \ud3ec\uc778\ud2b8\ub97c \ud0d0\uc0c9\ud558\ub294 \uba54\uc778 \ub514\ub809\ud1a0\ub9ac'\nWHERE bo_table = 'music'", "CREATE TABLE IF NOT EXISTS login_attempts (\n  attempt_key   TEXT PRIMARY KEY,\n  fail_count    INTEGER NOT NULL DEFAULT 0,\n  locked_until  TEXT,\n  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))\n)", "CREATE TABLE IF NOT EXISTS artists (\n  artist_slug  TEXT PRIMARY KEY,\n  name_ko      TEXT NOT NULL,\n  name_en      TEXT NOT NULL,\n  name_local   TEXT NOT NULL DEFAULT '',\n  country      TEXT NOT NULL DEFAULT 'KR',\n  continent    TEXT NOT NULL DEFAULT 'Asia',\n  artist_type  TEXT NOT NULL DEFAULT 'solo',\n  initial_ko   TEXT NOT NULL DEFAULT '',\n  initial_en   TEXT NOT NULL DEFAULT '',\n  image_url    TEXT NOT NULL DEFAULT '',\n  bio          TEXT NOT NULL DEFAULT '',\n  popularity   INTEGER NOT NULL DEFAULT 0,\n  created_at   TEXT NOT NULL DEFAULT (datetime('now'))\n)", "CREATE TABLE IF NOT EXISTS favorites (\n  mb_id       TEXT NOT NULL,\n  wr_id       INTEGER NOT NULL,\n  created_at  TEXT NOT NULL DEFAULT (datetime('now')),\n  PRIMARY KEY (mb_id, wr_id),\n  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE,\n  FOREIGN KEY (wr_id) REFERENCES posts(wr_id) ON DELETE CASCADE\n)", "CREATE TABLE IF NOT EXISTS play_history (\n  id          INTEGER PRIMARY KEY AUTOINCREMENT,\n  mb_id       TEXT NOT NULL,\n  wr_id       INTEGER NOT NULL,\n  played_at   TEXT NOT NULL DEFAULT (datetime('now')),\n  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE,\n  FOREIGN KEY (wr_id) REFERENCES posts(wr_id) ON DELETE CASCADE\n)", "CREATE TABLE IF NOT EXISTS playlists (\n  pl_id       INTEGER PRIMARY KEY AUTOINCREMENT,\n  mb_id       TEXT NOT NULL,\n  pl_title    TEXT NOT NULL,\n  pl_desc     TEXT NOT NULL DEFAULT '',\n  created_at  TEXT NOT NULL DEFAULT (datetime('now')),\n  FOREIGN KEY (mb_id) REFERENCES members(mb_id) ON DELETE CASCADE\n)", "CREATE TABLE IF NOT EXISTS playlist_items (\n  id          INTEGER PRIMARY KEY AUTOINCREMENT,\n  pl_id       INTEGER NOT NULL,\n  wr_id       INTEGER NOT NULL,\n  sort_order  INTEGER NOT NULL DEFAULT 0,\n  added_at    TEXT NOT NULL DEFAULT (datetime('now')),\n  UNIQUE (pl_id, wr_id),\n  FOREIGN KEY (pl_id) REFERENCES playlists(pl_id) ON DELETE CASCADE,\n  FOREIGN KEY (wr_id) REFERENCES posts(wr_id) ON DELETE CASCADE\n)", "CREATE TABLE IF NOT EXISTS era_stories (\n  era_id          INTEGER PRIMARY KEY AUTOINCREMENT,\n  year            INTEGER NOT NULL UNIQUE,\n  era_decade      TEXT NOT NULL,\n  keyword_title   TEXT NOT NULL,\n  category_label  TEXT NOT NULL DEFAULT '\ubca0\uc2a4\ud2b8 \uba85\uace1',\n  story_text      TEXT NOT NULL,\n  featured_wr_id  INTEGER,\n  created_at      TEXT NOT NULL DEFAULT (datetime('now'))\n)", "CREATE INDEX IF NOT EXISTS idx_artists_init_ko ON artists(initial_ko)", "CREATE INDEX IF NOT EXISTS idx_artists_init_en ON artists(initial_en)", "CREATE INDEX IF NOT EXISTS idx_artists_pop ON artists(popularity DESC)", "CREATE INDEX IF NOT EXISTS idx_posts_era ON posts(era_decade, wr_hit DESC)", "CREATE INDEX IF NOT EXISTS idx_posts_country ON posts(country, wr_hit DESC)", "CREATE INDEX IF NOT EXISTS idx_posts_artist ON posts(artist_slug)", "CREATE INDEX IF NOT EXISTS idx_posts_hit ON posts(wr_hit DESC)", "CREATE INDEX IF NOT EXISTS idx_play_mb ON play_history(mb_id, played_at DESC)", "INSERT OR IGNORE INTO boards (bo_table, bo_subject, bo_categories, bo_read_level, bo_write_level, bo_desc) VALUES\n  ('news', '\uc74c\uc545 \ub274\uc2a4', '\uacf5\uc5f0\u00b7\ud22c\uc5b4|\ucc28\ud2b8 \uc774\uc288|\uc5c5\uacc4 \uc18c\uc2dd', 1, 10, '\ucd5c\uc2e0 \uc74c\uc545\uacc4 \uc18c\uc2dd, \ud398\uc2a4\ud2f0\ubc8c, \uacf5\uc5f0 \uc774\uc288'),\n  ('new-releases', '\uc2e0\uace1\u00b7\uc0c8 \uc568\ubc94', 'K-POP|\ud31d|\uc7ac\uc988\u00b7\ud074\ub798\uc2dd', 1, 10, '\uc8fc\ubaa9\ud560 \ub9cc\ud55c \uc2e0\uace1\uacfc \uc568\ubc94 \ub9ac\ubdf0'),\n  ('history', '\uc74c\uc545\uc758 \uc5ed\uc0ac', '\uc2dc\ub300\ubcc4 \ud750\ub984|\uba85\ubc18 \uc774\uc57c\uae30|\uc544\ud2f0\uc2a4\ud2b8 \uc5f0\ub300\uae30', 1, 10, '1960\ub144\ub300\ubd80\ud130 \ud604\uc7ac\uae4c\uc9c0 \uc74c\uc545\uc0ac\uc758 \uacb0\uc815\uc801 \uc21c\uac04\ub4e4'),\n  ('guide', '\uc7a5\ub974\u00b7\uc6a9\uc5b4 \ubc31\uacfc', '\uc7a5\ub974 \uacc4\ubcf4|\ub9ac\ub4ec\u00b7\uc545\uae30|\ub304\uc2a4\uc2a4\ud3ec\uce20', 1, 10, '\uc7a5\ub974 \ud2b9\uc9d5, \ud15c\ud3ec(BPM), \ub9ac\ub4ec \uad6c\uc870\uc640 \uac10\uc0c1 \ubc31\uacfc'),\n  ('community', '\uc790\uc720\u00b7\ucd94\ucc9c', '\uace1 \ucd94\ucc9c|\uac10\uc0c1 \uc218\ub2e4|\uc9c8\ubb38\u00b7\uc815\ubcf4', 1, 1, '\ud68c\uc6d0\ub4e4\uc774 \uc790\uc720\ub86d\uac8c \uace1\uc744 \ucd94\ucc9c\ud558\uace0 \uac10\uc0c1\uc744 \ub098\ub204\ub294 \uacf5\uac04')", "UPDATE posts SET era_decade = '2020s', artist_slug = 'bibi', country = 'KR', continent = 'Asia' WHERE wr_youtube_id = 'smdmEhkIRVc' AND era_decade = ''", "UPDATE posts SET era_decade = '2010s', artist_slug = 'bts', country = 'KR', continent = 'Asia' WHERE wr_youtube_id = 'xEeFrLSkMm8' AND era_decade = ''", "UPDATE posts SET era_decade = '1960s', artist_slug = 'the-beatles', country = 'GB', continent = 'Europe' WHERE wr_youtube_id = 'NrgmdOz227I' AND era_decade = ''", "UPDATE posts SET era_decade = '2010s', artist_slug = 'kim-yeonja', country = 'KR', continent = 'Asia' WHERE wr_youtube_id = 'v1k6A4lP2sU' AND era_decade = ''", "UPDATE posts SET era_decade = '2000s', artist_slug = 'michael-buble', country = 'CA', continent = 'North America' WHERE wr_youtube_id = 'a90tZJHBklk' AND era_decade = ''", "UPDATE posts SET era_decade = '1990s', artist_slug = 'shostakovich', country = 'NL', continent = 'Europe' WHERE wr_youtube_id = 'vauo4o-ExoY' AND era_decade = ''", "UPDATE posts SET era_decade = '2000s', artist_slug = 'andrea-bocelli', country = 'IT', continent = 'Europe' WHERE wr_youtube_id = 'k_C4Q0S2e8Y' AND era_decade = ''", "UPDATE posts SET era_decade = '1960s', artist_slug = 'glenn-miller', country = 'US', continent = 'North America' WHERE wr_youtube_id = '6vOUYry_5Nw' AND era_decade = ''", "UPDATE posts SET era_decade = '1960s', artist_slug = 'frank-sinatra', country = 'US', continent = 'North America' WHERE wr_youtube_id = 'ZEcqHA7dbwM' AND era_decade = ''", "UPDATE posts SET era_decade = '2000s', artist_slug = 'yiruma', country = 'KR', continent = 'Asia' WHERE wr_youtube_id = '7maJOI3QMu0' AND era_decade = ''", "INSERT OR IGNORE INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity) VALUES\n  ('bibi', '\ube44\ube44', 'BIBI', '\ube44\ube44', 'KR', 'Asia', 'solo', '\u3142', 'B', 'https://i.ytimg.com/vi/smdmEhkIRVc/hqdefault.jpg', '\ub3c5\ubcf4\uc801\uc778 \uc74c\uc0c9\uacfc \uc2a4\ud1a0\ub9ac\ud154\ub9c1\uc73c\ub85c R&B\uc640 \uc648\uce20\ud48d \ud31d\uc744 \ub118\ub098\ub4dc\ub294 \uc2f1\uc5b4\uc1a1\ub77c\uc774\ud130.', 92),\n  ('bts', '\ubc29\ud0c4\uc18c\ub144\ub2e8', 'BTS', '\ubc29\ud0c4\uc18c\ub144\ub2e8', 'KR', 'Asia', 'group', '\u3142', 'B', 'https://i.ytimg.com/vi/xEeFrLSkMm8/hqdefault.jpg', '\uc11c\uc815\uc801 \uac00\uc0ac\uc640 \uc644\uc131\ub3c4 \ub192\uc740 \ud37c\ud3ec\uba3c\uc2a4\ub85c \uae00\ub85c\ubc8c K-POP\uc744 \uc774\ub048 7\uc778\uc870 \uadf8\ub8f9.', 99),\n  ('the-beatles', '\ube44\ud2c0\uc988', 'The Beatles', 'The Beatles', 'GB', 'Europe', 'band', '\u3142', 'T', 'https://i.ytimg.com/vi/NrgmdOz227I/hqdefault.jpg', '\ub300\uc911\uc74c\uc545\uc0ac\uc758 \ubb38\ubc95\uc744 \ubc14\uafbc \uc804\uc124\uc801 4\uc778\uc870 \ub85d \ubc34\ub4dc.', 99),\n  ('kim-yeonja', '\uae40\uc5f0\uc790', 'Kim Yeon-ja', '\uae40\uc5f0\uc790', 'KR', 'Asia', 'solo', '\u3131', 'K', 'https://i.ytimg.com/vi/v1k6A4lP2sU/hqdefault.jpg', '\uc555\ub3c4\uc801\uc778 \uc131\ub7c9\uacfc EDM \ud2b8\ub85c\ud2b8\ub85c \uc0ac\ub791\ubc1b\ub294 \uad6d\ubbfc \uac00\uc218.', 86),\n  ('michael-buble', '\ub9c8\uc774\ud074 \ubd80\ube14\ub808', 'Michael Bubl\u00e9', 'Michael Bubl\u00e9', 'CA', 'North America', 'solo', '\u3141', 'M', 'https://i.ytimg.com/vi/a90tZJHBklk/hqdefault.jpg', '\ud074\ub798\uc2dd \uc2a4\uc719\uacfc \ube45\ubc34\ub4dc \ubcf4\uceec\uc744 \ud604\ub300\uc801\uc73c\ub85c \ubd80\ud65c\uc2dc\ud0a8 \ud06c\ub8e8\ub108.', 88),\n  ('shostakovich', '\uc1fc\uc2a4\ud0c0\ucf54\ube44\uce58 / \uc559\ub4dc\ub808 \ub958', 'Andr\u00e9 Rieu', 'Andr\u00e9 Rieu', 'NL', 'Europe', 'orchestra', '\u3145', 'A', 'https://i.ytimg.com/vi/vauo4o-ExoY/hqdefault.jpg', '\uc6b0\uc544\ud55c \uc624\ucf00\uc2a4\ud2b8\ub77c \ud3b8\uace1\uc73c\ub85c \uc648\uce20\uc758 \ub300\uc911\ud654\ub97c \uc774\ub048 \uac70\uc7a5.', 87),\n  ('andrea-bocelli', '\uc548\ub4dc\ub808\uc544 \ubcf4\uccbc\ub9ac', 'Andrea Bocelli', 'Andrea Bocelli', 'IT', 'Europe', 'solo', '\u3147', 'A', 'https://i.ytimg.com/vi/k_C4Q0S2e8Y/hqdefault.jpg', '\ud074\ub798\uc2dd \ud06c\ub85c\uc2a4\uc624\ubc84\uc640 \ub77c\ud2f4 \uac10\uc131\uc73c\ub85c \uc0ac\ub791\ubc1b\ub294 \uc138\uacc4\uc801 \ud14c\ub108.', 89),\n  ('glenn-miller', '\uae00\ub80c \ubc00\ub7ec \uc624\ucf00\uc2a4\ud2b8\ub77c', 'Glenn Miller Orchestra', 'Glenn Miller Orchestra', 'US', 'North America', 'orchestra', '\u3131', 'G', 'https://i.ytimg.com/vi/6vOUYry_5Nw/hqdefault.jpg', '\ube45\ubc34\ub4dc \uc2a4\uc719 \uc2dc\ub300\ub97c \uc0c1\uc9d5\ud558\ub294 \uc545\ub2e8.', 85),\n  ('frank-sinatra', '\ud504\ub7ad\ud06c \uc2dc\ub098\ud2b8\ub77c', 'Frank Sinatra', 'Frank Sinatra', 'US', 'North America', 'solo', '\u314d', 'F', 'https://i.ytimg.com/vi/ZEcqHA7dbwM/hqdefault.jpg', '20\uc138\uae30 \uc2a4\ud0e0\ub2e4\ub4dc \uc7ac\uc988\uc640 \ud31d \ubcf4\uceec\uc758 \uc815\uc810\uc744 \ucc0d\uc740 \uc804\uc124.', 93),\n  ('yiruma', '\uc774\ub8e8\ub9c8', 'Yiruma', '\uc774\ub8e8\ub9c8', 'KR', 'Asia', 'solo', '\u3147', 'Y', 'https://i.ytimg.com/vi/7maJOI3QMu0/hqdefault.jpg', '\uc11c\uc815\uc801\uc778 \ud53c\uc544\ub178 \uc120\uc728\ub85c \uc0ac\ub791\ubc1b\ub294 \ub274\uc5d0\uc774\uc9c0 \uc791\uace1\uac00.', 90)", "INSERT OR IGNORE INTO era_stories (year, era_decade, keyword_title, category_label, story_text) VALUES\n  (2024, '2020s', '\ub2f4\ubc31\ud55c \uc11c\uc0ac\uc640 \uac10\uc131 \ubcf4\uceec\uc758 \ud574', '2024\ub144 \ubca0\uc2a4\ud2b8 \uac00\uc694', '\uc11c\uc815\uc801\uc778 \uba5c\ub85c\ub514\uc640 \uc9c4\uc815\uc131 \uc788\ub294 \ubcf4\uceec, \uc648\uce20\ud48d \ub9ac\ub4ec\uc774 \ub300\uc911\uc758 \ud070 \uc0ac\ub791\uc744 \ubc1b\uc740 \ud55c \ud574\uc600\uc2b5\ub2c8\ub2e4.'),\n  (2017, '2010s', '\uc704\ub85c\uc640 \uacf5\uac10\uc758 \uc11c\uc815 \uba85\uace1\ub4e4', '2017\ub144 \ubca0\uc2a4\ud2b8 \uba85\uace1', '\uc9c0\uce5c \uc77c\uc0c1\uc744 \uc5b4\ub8e8\ub9cc\uc9c0\ub294 \ub530\ub73b\ud55c \ub178\ub798\ub4e4\uc774 \uae34 \uc0dd\uba85\ub825\uc744 \ubcf4\uc774\uba70 \uc0ac\ub791\ubc1b\uc740 \uc2dc\uae30\uc785\ub2c8\ub2e4.'),\n  (1994, '1990s', '\ud074\ub798\uc2dd\u00b7OST\uc640 \uc7a5\ub974 \ud06c\ub85c\uc2a4\uc624\ubc84', '1990\ub144\ub300 \ubca0\uc2a4\ud2b8 \ud074\ub798\uc2dd', '\uc624\ucf00\uc2a4\ud2b8\ub77c\uc640 \uc601\ud654 \uc74c\uc545\uc774 \ub300\uc911\uc758 \uc77c\uc0c1 \uc18d\uc73c\ub85c \ub4e4\uc5b4\uc628 \uc2dc\uae30\uc785\ub2c8\ub2e4.'),\n  (1982, '1980s', 'MTV\uc640 \ud31d\uc758 \ud669\uae08\uae30 \ud3ed\ubc1c', '1982\ub144 \ubca0\uc2a4\ud2b8 \ud31d', '\ub300\uc911\uc74c\uc545\uc774 \ub4e3\ub294 \uc608\uc220\uc5d0\uc11c \ubcf4\uace0 \uc990\uae30\ub294 \uc885\ud569 \uc608\uc220\ub85c \uc9c4\ud654\ud55c \uc804\ud658\uc810\uc785\ub2c8\ub2e4.')"];
async function __ensureMigrate(env){
  if(__migrated||!env.DB) return; __migrated=true;
  try{ const r=await env.DB.prepare("SELECT era_decade FROM posts LIMIT 1").first(); if(r!==undefined){ const a=await env.DB.prepare("SELECT artist_slug FROM artists LIMIT 1").first(); if(a) return; } }catch(e){}
  for(const s of __MIGRATE){ try{ await env.DB.prepare(s).run(); }catch(e){} }
}

export default {
  async fetch(request, env) {
    await __ensureMigrate(env);
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();

    try {
      // SEO static/dynamic endpoints
      if (pathname === '/robots.txt' && method === 'GET') {
        return handleRobotsTxt(url);
      }
      if (pathname === '/sitemap.xml' && method === 'GET') {
        return handleSitemapXml(url, env);
      }

      // API routes
      if (pathname.startsWith('/api/')) {
        return handleApi(request, env, url, pathname, method);
      }

      // SPA HTML routes with dynamic OG / Twitter / JSON-LD injection
      const isAssetFile = /\.[a-zA-Z0-9]{2,6}$/.test(pathname);
      if (!isAssetFile && method === 'GET') {
        return handleHtmlWithSeo(request, env, url, pathname);
      }

      const assetRes = await env.ASSETS.fetch(request);
      return withSecurityHeaders(assetRes);
    } catch (err) {
      console.error('Worker error:', err);
      return json({ error: '서버 내부 오류가 발생했습니다.' }, 500);
    }
  },
};

// =====================================================================
// API Router
// =====================================================================

async function handleApi(request, env, url, pathname, method) {
  // --- Auth ---
  if (pathname === '/api/auth/register' && method === 'POST') return handleRegister(request, env);
  if (pathname === '/api/auth/login' && method === 'POST') return handleLogin(request, env);
  if (pathname === '/api/auth/logout' && method === 'POST') return handleLogout(request, env);
  if (pathname === '/api/auth/me' && method === 'GET') return handleMe(request, env);
  if (pathname === '/api/auth/password' && method === 'POST') return handleChangePassword(request, env);

  // --- Home & Public Hubs ---
  if (pathname === '/api/home' && method === 'GET') return handleHome(env);
  if (pathname === '/api/boards' && method === 'GET') return handleBoards(env);
  if (pathname === '/api/charts' && method === 'GET') return handleCharts(url, env);
  if (pathname === '/api/discovery' && method === 'GET') return handleDiscovery(url, env);
  if (pathname === '/api/eras' && method === 'GET') return handleEras(env);
  if (pathname === '/api/search/suggest' && method === 'GET') return handleSearchSuggest(url, env);

  // --- Artists ---
  if (pathname === '/api/artists' && method === 'GET') return handleListArtists(url, env);
  const artistMatch = pathname.match(/^\/api\/artists\/([a-zA-Z0-9_-]{1,80})$/);
  if (artistMatch && method === 'GET') return handleGetArtist(env, artistMatch[1]);

  // --- Posts / Songs ---
  if (pathname === '/api/posts' && method === 'GET') return handleListPosts(url, env);
  if (pathname === '/api/posts' && method === 'POST') return handleCreatePost(request, env);

  const postPlayMatch = pathname.match(/^\/api\/posts\/(\d+)\/play$/);
  if (postPlayMatch && method === 'POST') return handleRecordPlay(request, env, Number(postPlayMatch[1]));

  const postCommentMatch = pathname.match(/^\/api\/posts\/(\d+)\/comments$/);
  if (postCommentMatch && method === 'POST') return handleCreateComment(request, env, Number(postCommentMatch[1]));

  const postIdMatch = pathname.match(/^\/api\/posts\/(\d+)$/);
  if (postIdMatch) {
    const wrId = Number(postIdMatch[1]);
    if (method === 'GET') return handleGetPost(request, env, wrId);
    if (method === 'PUT') return handleUpdatePost(request, env, wrId);
    if (method === 'DELETE') return handleDeletePost(request, env, wrId);
  }

  // --- Comments ---
  const commentIdMatch = pathname.match(/^\/api\/comments\/(\d+)$/);
  if (commentIdMatch && method === 'DELETE') return handleDeleteComment(request, env, Number(commentIdMatch[1]));

  // --- My Music (logged-in 5 views, excluding purchase) ---
  if (pathname === '/api/my/music' && method === 'GET') return handleMyMusic(request, env);

  const favMatch = pathname.match(/^\/api\/favorites\/(\d+)$/);
  if (favMatch && method === 'POST') return handleToggleFavorite(request, env, Number(favMatch[1]));

  if (pathname === '/api/playlists' && method === 'GET') return handleListPlaylists(request, env);
  if (pathname === '/api/playlists' && method === 'POST') return handleCreatePlaylist(request, env);

  const plItemMatch = pathname.match(/^\/api\/playlists\/(\d+)\/items$/);
  if (plItemMatch && method === 'POST') return handleAddPlaylistItem(request, env, Number(plItemMatch[1]));

  const plItemDelMatch = pathname.match(/^\/api\/playlists\/(\d+)\/items\/(\d+)$/);
  if (plItemDelMatch && method === 'DELETE') {
    return handleRemovePlaylistItem(request, env, Number(plItemDelMatch[1]), Number(plItemDelMatch[2]));
  }

  // --- Admin (level >= 10) ---
  if (pathname === '/api/admin/members' && method === 'GET') return handleAdminListMembers(request, env, url);
  const adminMemberMatch = pathname.match(/^\/api\/admin\/members\/([a-zA-Z0-9_-]{3,20})$/);
  if (adminMemberMatch && method === 'PATCH') return handleAdminUpdateMember(request, env, adminMemberMatch[1]);

  if (pathname === '/api/admin/artists' && method === 'POST') return handleAdminUpsertArtist(request, env);
  if (pathname === '/api/admin/import' && method === 'POST') return handleAdminImport(request, env);
  if (pathname === '/api/admin/check-youtube' && method === 'POST') return handleAdminCheckYouTube(request, env);

  const adminPostStatusMatch = pathname.match(/^\/api\/admin\/posts\/(\d+)\/status$/);
  if (adminPostStatusMatch && method === 'PATCH') {
    return handleAdminUpdatePostStatus(request, env, Number(adminPostStatusMatch[1]));
  }

  return json({ error: '요청한 API 경로를 찾을 수 없습니다.' }, 404);
}

// =====================================================================
// Security, SEO (robots.txt, sitemap.xml, OG / Twitter / JSON-LD)
// =====================================================================

function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(k)) headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

function handleRobotsTxt(url) {
  const origin = url.origin;
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /login',
    'Disallow: /account',
    'Disallow: /admin',
    'Disallow: /write',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
  return new Response(body, {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS },
  });
}

async function handleSitemapXml(url, env) {
  const origin = url.origin;
  const staticPaths = ['/', '/charts', '/artists', '/eras', '/discover', '/board/news', '/board/new-releases', '/board/history', '/board/guide', '/board/community', '/about', '/privacy', '/terms', '/contact'];

  const [{ results: posts }, { results: artists }] = await Promise.all([
    env.DB.prepare("SELECT wr_id, bo_table, created_at FROM posts WHERE status = 'active' ORDER BY wr_id DESC LIMIT 500").all(),
    env.DB.prepare('SELECT artist_slug FROM artists ORDER BY popularity DESC LIMIT 200').all(),
  ]);

  const urls = staticPaths.map((p) => `<url><loc>${escapeXml(origin + p)}</loc></url>`);
  for (const p of posts || []) {
    const loc = p.bo_table === 'music' ? `${origin}/song/${p.wr_id}` : `${origin}/board/${p.bo_table}?id=${p.wr_id}`;
    urls.push(`<url><loc>${escapeXml(loc)}</loc><lastmod>${escapeXml(String(p.created_at).slice(0, 10))}</lastmod></url>`);
  }
  for (const a of artists || []) {
    urls.push(`<url><loc>${escapeXml(`${origin}/artist/${a.artist_slug}`)}</loc></url>`);
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`;
  return new Response(xml, {
    status: 200,
    headers: { 'Content-Type': 'application/xml; charset=utf-8', ...SECURITY_HEADERS },
  });
}

async function handleHtmlWithSeo(request, env, url, pathname) {
  const indexUrl = new URL('/index.html', url.origin);
  const res = await env.ASSETS.fetch(new Request(indexUrl.toString(), { method: 'GET' }));
  if (!res.ok) return withSecurityHeaders(res);

  let html = await res.text();
  const origin = url.origin;
  let title = '뮤직포털 — 글로벌 음악 디렉토리 · 차트 · 매거진';
  let desc = '전 세계 명곡과 아티스트를 장르·시대·국가·테마로 탐색하고 YouTube 임베드와 오리지널 곡 이야기로 즐기는 음악 포털입니다.';
  let ogType = 'website';
  let ogImage = 'https://i.ytimg.com/vi/xEeFrLSkMm8/hqdefault.jpg';
  const canonical = origin + pathname;

  let jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: '뮤직포털',
    url: origin,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${origin}/discover?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };

  // Song detail dynamic SEO + MusicRecording & VideoObject JSON-LD
  const songMatch = pathname.match(/^\/song\/(\d+)$/);
  if (songMatch) {
    const post = await env.DB
      .prepare('SELECT wr_id, bo_table, wr_subject, wr_artist, ca_name, release_year, wr_youtube_id, wr_content, story_text, created_at FROM posts WHERE wr_id = ?')
      .bind(Number(songMatch[1]))
      .first();
    if (post) {
      title = `${post.wr_subject} — ${post.wr_artist || '뮤직포털'} | 곡 이야기 · 감상 포인트`;
      desc = (post.story_text || post.wr_content || desc).slice(0, 155);
      ogType = post.bo_table === 'music' ? 'music.song' : 'article';
      if (post.wr_youtube_id) ogImage = `https://i.ytimg.com/vi/${post.wr_youtube_id}/hqdefault.jpg`;

      const graph = [
        {
          '@type': post.bo_table === 'music' ? 'MusicRecording' : 'Article',
          name: post.wr_subject,
          headline: post.wr_subject,
          description: desc,
          genre: post.ca_name,
          datePublished: String(post.created_at).slice(0, 10),
          byArtist: post.wr_artist ? { '@type': 'MusicGroup', name: post.wr_artist } : undefined,
          url: canonical,
        },
      ];
      if (post.wr_youtube_id) {
        graph.push({
          '@type': 'VideoObject',
          name: `${post.wr_subject} - ${post.wr_artist}`,
          description: desc,
          thumbnailUrl: `https://i.ytimg.com/vi/${post.wr_youtube_id}/hqdefault.jpg`,
          uploadDate: String(post.created_at).slice(0, 10),
          embedUrl: `https://www.youtube.com/embed/${post.wr_youtube_id}`,
        });
      }
      jsonLd = { '@context': 'https://schema.org', '@graph': graph };
    }
  } else if (pathname.startsWith('/artist/')) {
    const slug = pathname.replace('/artist/', '').split('/')[0];
    const artist = await env.DB
      .prepare('SELECT name_ko, name_en, bio, image_url FROM artists WHERE artist_slug = ?')
      .bind(slug)
      .first();
    if (artist) {
      title = `${artist.name_ko} (${artist.name_en}) — 아티스트관 | 뮤직포털`;
      desc = (artist.bio || desc).slice(0, 155);
      if (artist.image_url) ogImage = artist.image_url;
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'MusicGroup',
        name: artist.name_ko,
        alternateName: artist.name_en,
        description: desc,
        image: ogImage,
        url: canonical,
      };
    }
  } else if (pathname === '/charts') {
    title = '차트관 (TOP 200 · 장르별 · 시대별 · 뮤직비디오) | 뮤직포털';
  } else if (pathname === '/eras') {
    title = '시대관 & 연도별 스토리 아카이브 | 뮤직포털';
  } else if (pathname.startsWith('/board/')) {
    const bo = pathname.replace('/board/', '').split('/')[0];
    const board = await env.DB.prepare('SELECT bo_subject, bo_desc FROM boards WHERE bo_table = ?').bind(bo).first();
    if (board) {
      title = `${board.bo_subject} | 뮤직포털 매거진`;
      desc = board.bo_desc || desc;
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: board.bo_subject,
        description: desc,
        url: canonical,
      };
    }
  }

  const metaTags = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(desc)}" />`,
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    `<meta property="og:type" content="${escapeHtml(ogType)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(desc)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(desc)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
    `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`,
  ].join('\n  ');

  html = html.replace('<!-- SEO_META_PLACEHOLDER -->', metaTags);
  return new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...SECURITY_HEADERS },
  });
}

function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function escapeXml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

// =====================================================================
// Helpers: Cookies, PBKDF2-SHA256, YouTube Regex, CSV Parser
// =====================================================================

function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    cookies[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return cookies;
}

function buildSessionCookie(token, maxAgeSeconds) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' }, key, 256);
  return `${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyPassword(password, stored) {
  if (!stored || stored.startsWith('locked$')) return false;
  const parts = stored.split('$');
  if (parts.length !== 3) return false;
  const iterations = Number(parts[0]);
  if (!Number.isInteger(iterations) || iterations < 10000) return false;
  const salt = hexToBytes(parts[1]);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, 256);
  return timingSafeEqual(bytesToHex(new Uint8Array(bits)), parts[2]);
}

function generateSessionToken() {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
}

function extractYouTubeId(rawInput) {
  const input = String(rawInput || '').trim();
  if (!input) return { id: null, url: null, valid: true };
  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) {
    return { id: input, url: `https://www.youtube.com/watch?v=${input}`, valid: true };
  }
  let parsed;
  try {
    parsed = new URL(input);
  } catch {
    return { id: null, url: null, valid: false };
  }
  const host = parsed.hostname.replace(/^www\./, '').replace(/^m\./, '').toLowerCase();
  let candidate = null;
  if (host === 'youtu.be') {
    const m = parsed.pathname.match(/^\/([a-zA-Z0-9_-]{11})(?:\/|$)/);
    candidate = m ? m[1] : null;
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (parsed.pathname === '/watch') {
      const v = parsed.searchParams.get('v');
      candidate = v && /^[a-zA-Z0-9_-]{11}$/.test(v) ? v : null;
    } else {
      const m = parsed.pathname.match(/^\/(?:embed|shorts)\/([a-zA-Z0-9_-]{11})(?:\/|$)/);
      candidate = m ? m[1] : null;
    }
  }
  if (!candidate) return { id: null, url: null, valid: false };
  return { id: candidate, url: `https://www.youtube.com/watch?v=${candidate}`, valid: true };
}

function decadeFromYear(year) {
  const y = Number(year);
  if (!Number.isInteger(y) || y < 1900 || y > 2100) return '';
  if (y < 1970) return '1960s';
  return `${Math.floor(y / 10) * 10}s`;
}

function parseCsvSafe(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const s = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') { row.push(field.trim()); field = ''; }
      else if (ch === '\n') {
        row.push(field.trim());
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  row.push(field.trim());
  if (row.some((c) => c !== '')) rows.push(row);

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = cols[idx] ?? ''; });
    return obj;
  });
}

async function getCurrentUser(request, env) {
  const token = parseCookies(request.headers.get('Cookie'))[SESSION_COOKIE];
  if (!token || token.length < 32) return null;
  const row = await env.DB
    .prepare(
      `SELECT m.mb_id, m.mb_name, m.mb_nick, m.mb_email, m.mb_level, m.mb_point, m.mb_status, m.created_at, s.expires_at
       FROM sessions s JOIN members m ON s.mb_id = m.mb_id WHERE s.token = ?`
    )
    .bind(token)
    .first();
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
    return null;
  }
  if (row.mb_status !== 'active') return null;
  const { expires_at, ...user } = row;
  return { user, token };
}

async function readJsonBody(request) {
  try { return await request.json(); } catch { return null; }
}

async function addPoints(env, mbId, point, content) {
  await env.DB.batch([
    env.DB.prepare('UPDATE members SET mb_point = mb_point + ? WHERE mb_id = ?').bind(point, mbId),
    env.DB.prepare('INSERT INTO point_logs (mb_id, po_point, po_content) VALUES (?, ?, ?)').bind(mbId, point, content),
  ]);
}

// =====================================================================
// Auth Handlers (with login rate limiting & password change)
// =====================================================================

async function checkLoginLock(env, key) {
  const row = await env.DB.prepare('SELECT fail_count, locked_until FROM login_attempts WHERE attempt_key = ?').bind(key).first();
  if (row?.locked_until && new Date(row.locked_until).getTime() > Date.now()) {
    return true;
  }
  return false;
}

async function recordLoginFail(env, key) {
  const row = await env.DB.prepare('SELECT fail_count FROM login_attempts WHERE attempt_key = ?').bind(key).first();
  const next = (row?.fail_count || 0) + 1;
  const lockedUntil = next >= LOGIN_MAX_FAILS ? new Date(Date.now() + LOGIN_LOCK_MINUTES * 60000).toISOString() : null;
  await env.DB
    .prepare(
      `INSERT INTO login_attempts (attempt_key, fail_count, locked_until, updated_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(attempt_key) DO UPDATE SET fail_count = excluded.fail_count, locked_until = excluded.locked_until, updated_at = excluded.updated_at`
    )
    .bind(key, next, lockedUntil)
    .run();
}

async function clearLoginFail(env, key) {
  await env.DB.prepare('DELETE FROM login_attempts WHERE attempt_key = ?').bind(key).run();
}

async function handleRegister(request, env) {
  const body = await readJsonBody(request);
  if (!body) return json({ error: '잘못된 요청 형식입니다.' }, 400);
  const mb_id = String(body.mb_id || '').trim();
  const mb_password = String(body.mb_password || '');
  const mb_name = String(body.mb_name || '').trim();
  const mb_nick = String(body.mb_nick || '').trim();
  const mb_email = String(body.mb_email || '').trim().toLowerCase();

  if (!/^[a-zA-Z0-9_-]{3,20}$/.test(mb_id)) return json({ error: '아이디는 영문, 숫자, _, - 만 사용하여 3~20자로 입력하세요.' }, 400);
  if (mb_password.length < 8) return json({ error: '비밀번호는 8자 이상으로 입력하세요.' }, 400);
  if (mb_name.length < 2 || mb_nick.length < 2) return json({ error: '이름과 닉네임을 2자 이상 입력하세요.' }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mb_email)) return json({ error: '올바른 이메일 주소를 입력하세요.' }, 400);

  const dup = await env.DB
    .prepare('SELECT mb_id, mb_nick, mb_email FROM members WHERE mb_id = ? OR mb_nick = ? OR mb_email = ?')
    .bind(mb_id, mb_nick, mb_email)
    .first();
  if (dup) {
    if (dup.mb_id === mb_id) return json({ error: '이미 사용 중인 아이디입니다.' }, 409);
    if (dup.mb_nick === mb_nick) return json({ error: '이미 사용 중인 닉네임입니다.' }, 409);
    return json({ error: '이미 등록된 이메일입니다.' }, 409);
  }

  const pwHash = await hashPassword(mb_password);
  const token = generateSessionToken();
  const maxAge = SESSION_DAYS * 86400;
  const expiresAt = new Date(Date.now() + maxAge * 1000).toISOString();

  await env.DB.batch([
    env.DB.prepare("INSERT INTO members (mb_id, mb_password, mb_name, mb_nick, mb_email, mb_level, mb_point, mb_status) VALUES (?, ?, ?, ?, ?, 1, ?, 'active')").bind(mb_id, pwHash, mb_name, mb_nick, mb_email, POINT_REGISTER),
    env.DB.prepare('INSERT INTO point_logs (mb_id, po_point, po_content) VALUES (?, ?, ?)').bind(mb_id, POINT_REGISTER, '회원가입 축하 포인트'),
    env.DB.prepare('INSERT INTO sessions (token, mb_id, expires_at) VALUES (?, ?, ?)').bind(token, mb_id, expiresAt),
  ]);

  return json({ user: { mb_id, mb_name, mb_nick, mb_email, mb_level: 1, mb_point: POINT_REGISTER, mb_status: 'active' } }, 201, {
    'Set-Cookie': buildSessionCookie(token, maxAge),
  });
}

async function handleLogin(request, env) {
  const body = await readJsonBody(request);
  const mb_id = String(body?.mb_id || '').trim();
  const mb_password = String(body?.mb_password || '');
  if (!mb_id || !mb_password) return json({ error: '아이디와 비밀번호를 입력하세요.' }, 400);

  const attemptKey = `id:${mb_id.toLowerCase()}`;
  if (await checkLoginLock(env, attemptKey)) {
    return json({ error: `로그인 실패가 누적되어 ${LOGIN_LOCK_MINUTES}분간 잠겼습니다.` }, 429);
  }

  const member = await env.DB
    .prepare('SELECT mb_id, mb_password, mb_name, mb_nick, mb_email, mb_level, mb_point, mb_status FROM members WHERE mb_id = ?')
    .bind(mb_id)
    .first();

  if (!member || !(await verifyPassword(mb_password, member.mb_password))) {
    await recordLoginFail(env, attemptKey);
    return json({ error: '아이디 또는 비밀번호가 일치하지 않습니다.' }, 401);
  }
  if (member.mb_status !== 'active') return json({ error: '이용이 정지되었거나 탈퇴한 계정입니다.' }, 403);

  await clearLoginFail(env, attemptKey);
  const token = generateSessionToken();
  const maxAge = SESSION_DAYS * 86400;
  const expiresAt = new Date(Date.now() + maxAge * 1000).toISOString();
  await env.DB.prepare('INSERT INTO sessions (token, mb_id, expires_at) VALUES (?, ?, ?)').bind(token, member.mb_id, expiresAt).run();

  const { mb_password: _, ...safeUser } = member;
  return json({ user: safeUser }, 200, { 'Set-Cookie': buildSessionCookie(token, maxAge) });
}

async function handleLogout(request, env) {
  const token = parseCookies(request.headers.get('Cookie'))[SESSION_COOKIE];
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
  return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie() });
}

async function handleMe(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ user: null, point_logs: [] });
  const { results: point_logs } = await env.DB
    .prepare('SELECT po_id, po_point, po_content, created_at FROM point_logs WHERE mb_id = ? ORDER BY po_id DESC LIMIT 20')
    .bind(auth.user.mb_id)
    .all();
  return json({ user: auth.user, point_logs: point_logs || [] });
}

async function handleChangePassword(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const body = await readJsonBody(request);
  const currentPw = String(body?.current_password || '');
  const newPw = String(body?.new_password || '');
  if (newPw.length < 8) return json({ error: '새 비밀번호는 8자 이상으로 입력하세요.' }, 400);

  const row = await env.DB.prepare('SELECT mb_password FROM members WHERE mb_id = ?').bind(auth.user.mb_id).first();
  if (!row || !(await verifyPassword(currentPw, row.mb_password))) {
    return json({ error: '현재 비밀번호가 일치하지 않습니다.' }, 401);
  }
  const nextHash = await hashPassword(newPw);
  await env.DB.prepare('UPDATE members SET mb_password = ? WHERE mb_id = ?').bind(nextHash, auth.user.mb_id).run();
  return json({ ok: true });
}

// =====================================================================
// Home Aggregate, Boards, Charts, Discovery, Eras, Autocomplete
// =====================================================================

const SONG_COLS = `p.wr_id, p.bo_table, p.ca_name, p.wr_subject, p.wr_artist, p.artist_slug,
  p.country, p.continent, p.sub_genre, p.release_year, p.era_decade, p.tags,
  p.wr_youtube_id, p.wr_hit, p.like_count, p.play_count, p.is_mv, p.status, p.created_at,
  (SELECT COUNT(*) FROM comments c WHERE c.wr_id = p.wr_id) AS comment_count`;

async function handleHome(env) {
  const [heroRes, artistsRes, popularRes, retroRes, danceRes, globalRes, top10Res, latestRes, recentCommentsRes] = await Promise.all([
    env.DB.prepare(`SELECT ${SONG_COLS}, p.story_text FROM posts p WHERE p.bo_table='music' AND p.status='active' ORDER BY p.wr_hit DESC LIMIT 1`).first(),
    env.DB.prepare('SELECT * FROM artists ORDER BY popularity DESC LIMIT 12').all(),
    env.DB.prepare(`SELECT ${SONG_COLS} FROM posts p WHERE p.bo_table='music' AND p.status='active' ORDER BY p.wr_hit DESC LIMIT 10`).all(),
    env.DB.prepare(`SELECT ${SONG_COLS} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.era_decade IN ('1970s','1980s','1990s') ORDER BY p.wr_hit DESC LIMIT 10`).all(),
    env.DB.prepare(`SELECT ${SONG_COLS} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.ca_name IN ('댄스스포츠','왈츠','룸바','지터벅') ORDER BY p.wr_hit DESC LIMIT 10`).all(),
    env.DB.prepare(`SELECT ${SONG_COLS} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.country != 'KR' ORDER BY p.wr_hit DESC LIMIT 10`).all(),
    env.DB.prepare(`SELECT wr_id, wr_subject, wr_artist, wr_hit, wr_youtube_id FROM posts WHERE bo_table='music' AND status='active' ORDER BY wr_hit DESC LIMIT 10`).all(),
    env.DB.prepare(`SELECT wr_id, wr_subject, wr_artist, ca_name, created_at FROM posts WHERE bo_table='music' AND status='active' ORDER BY wr_id DESC LIMIT 8`).all(),
    env.DB.prepare(`SELECT c.co_id, c.wr_id, c.co_content, c.created_at, m.mb_nick, p.wr_subject FROM comments c LEFT JOIN members m ON c.mb_id=m.mb_id JOIN posts p ON c.wr_id=p.wr_id ORDER BY c.co_id DESC LIMIT 8`).all(),
  ]);

  return json({
    hero: heroRes || null,
    artists: artistsRes.results || [],
    shelves: {
      popular: popularRes.results || [],
      retro: retroRes.results || [],
      dance: danceRes.results || [],
      global: globalRes.results || [],
    },
    ranking: {
      top10: top10Res.results || [],
      latest: latestRes.results || [],
      comments: recentCommentsRes.results || [],
    },
  });
}

async function handleBoards(env) {
  const { results } = await env.DB.prepare('SELECT bo_table, bo_subject, bo_categories, bo_read_level, bo_write_level, bo_desc FROM boards').all();
  return json({
    boards: (results || []).map((b) => ({ ...b, categories: b.bo_categories ? b.bo_categories.split('|').filter(Boolean) : [] })),
  });
}

async function handleCharts(url, env) {
  const tab = url.searchParams.get('tab') || 'top200';
  const filter = (url.searchParams.get('filter') || '').trim();
  let rows;
  if (tab === 'genre' && filter) {
    rows = await env.DB.prepare(`SELECT ${SONG_COLS} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.ca_name=? ORDER BY p.wr_hit DESC LIMIT 200`).bind(filter).all();
  } else if (tab === 'era' && filter) {
    rows = await env.DB.prepare(`SELECT ${SONG_COLS} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.era_decade=? ORDER BY p.wr_hit DESC LIMIT 200`).bind(filter).all();
  } else if (tab === 'mv') {
    rows = await env.DB.prepare(`SELECT ${SONG_COLS} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.is_mv=1 AND p.wr_youtube_id IS NOT NULL ORDER BY (p.wr_hit + p.like_count * 3) DESC LIMIT 200`).all();
  } else {
    rows = await env.DB.prepare(`SELECT ${SONG_COLS} FROM posts p WHERE p.bo_table='music' AND p.status='active' ORDER BY (p.wr_hit + p.like_count * 2 + p.play_count) DESC LIMIT 200`).all();
  }
  const [{ results: genres }, { results: eras }] = await Promise.all([
    env.DB.prepare("SELECT ca_name, COUNT(*) AS cnt FROM posts WHERE bo_table='music' AND status='active' GROUP BY ca_name ORDER BY cnt DESC").all(),
    env.DB.prepare("SELECT era_decade, COUNT(*) AS cnt FROM posts WHERE bo_table='music' AND status='active' AND era_decade != '' GROUP BY era_decade ORDER BY era_decade DESC").all(),
  ]);
  return json({ tab, filter, items: rows.results || [], genres: genres || [], eras: eras || [] });
}

async function handleDiscovery(url, env) {
  const tab = url.searchParams.get('tab') || 'recommended';
  const tag = (url.searchParams.get('tag') || '').trim();
  let items = [];
  if (tab === 'trending') {
    const r = await env.DB.prepare(`SELECT ${SONG_COLS} FROM posts p WHERE p.bo_table='music' AND p.status='active' ORDER BY (p.like_count * 5 + p.wr_hit) DESC LIMIT 24`).all();
    items = r.results || [];
  } else if (tab === 'tags' && tag) {
    const r = await env.DB.prepare(`SELECT ${SONG_COLS} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.tags LIKE ? ORDER BY p.wr_hit DESC LIMIT 24`).bind(`%${tag}%`).all();
    items = r.results || [];
  } else {
    const r = await env.DB.prepare(`SELECT ${SONG_COLS} FROM posts p WHERE p.bo_table='music' AND p.status='active' ORDER BY p.like_count DESC, p.wr_id DESC LIMIT 24`).all();
    items = r.results || [];
  }

  const { results: tagRows } = await env.DB.prepare("SELECT tags FROM posts WHERE bo_table='music' AND status='active' AND tags != ''").all();
  const tagMap = new Map();
  for (const r of tagRows || []) {
    for (const t of String(r.tags).split(',').map((x) => x.trim()).filter(Boolean)) {
      tagMap.set(t, (tagMap.get(t) || 0) + 1);
    }
  }
  const tags = Array.from(tagMap.entries()).map(([name, cnt]) => ({ name, cnt })).sort((a, b) => b.cnt - a.cnt).slice(0, 24);
  return json({ tab, tag, items, tags });
}

async function handleEras(env) {
  const [{ results: stories }, { results: decades }] = await Promise.all([
    env.DB.prepare(
      `SELECT e.*, p.wr_subject, p.wr_artist, p.wr_youtube_id
       FROM era_stories e LEFT JOIN posts p ON e.featured_wr_id = p.wr_id
       ORDER BY e.year DESC`
    ).all(),
    env.DB.prepare("SELECT era_decade, COUNT(*) AS cnt FROM posts WHERE bo_table='music' AND status='active' AND era_decade != '' GROUP BY era_decade ORDER BY era_decade DESC").all(),
  ]);
  return json({ stories: stories || [], decades: decades || [] });
}

async function handleSearchSuggest(url, env) {
  const q = (url.searchParams.get('q') || '').trim();
  if (!q) return json({ artists: [], songs: [] });
  const like = `%${q}%`;
  const [{ results: artists }, { results: songs }] = await Promise.all([
    env.DB.prepare('SELECT artist_slug, name_ko, name_en, image_url FROM artists WHERE name_ko LIKE ? OR name_en LIKE ? OR name_local LIKE ? ORDER BY popularity DESC LIMIT 5').bind(like, like, like).all(),
    env.DB.prepare("SELECT wr_id, wr_subject, wr_artist, wr_youtube_id FROM posts WHERE bo_table='music' AND status='active' AND (wr_subject LIKE ? OR wr_artist LIKE ? OR tags LIKE ?) ORDER BY wr_hit DESC LIMIT 6").bind(like, like, like).all(),
  ]);
  return json({ artists: artists || [], songs: songs || [] });
}

async function handleListArtists(url, env) {
  const initKo = (url.searchParams.get('initial_ko') || '').trim();
  const initEn = (url.searchParams.get('initial_en') || '').trim().toUpperCase();
  const q = (url.searchParams.get('q') || '').trim();
  const conds = [];
  const params = [];
  if (initKo) { conds.push('initial_ko = ?'); params.push(initKo); }
  if (initEn) { conds.push('initial_en = ?'); params.push(initEn); }
  if (q) { conds.push('(name_ko LIKE ? OR name_en LIKE ? OR name_local LIKE ?)'); const l = `%${q}%`; params.push(l, l, l); }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const { results } = await env.DB.prepare(`SELECT * FROM artists ${where} ORDER BY popularity DESC`).bind(...params).all();
  return json({ artists: results || [] });
}

async function handleGetArtist(env, slug) {
  const artist = await env.DB.prepare('SELECT * FROM artists WHERE artist_slug = ?').bind(slug).first();
  if (!artist) return json({ error: '아티스트를 찾을 수 없습니다.' }, 404);
  const { results: songs } = await env.DB
    .prepare(`SELECT ${SONG_COLS} FROM posts p WHERE p.artist_slug = ? AND p.status='active' ORDER BY p.release_year DESC, p.wr_hit DESC`)
    .bind(slug)
    .all();
  return json({ artist, songs: songs || [] });
}

// =====================================================================
// Posts / Songs CRUD & Comments
// =====================================================================

async function handleListPosts(url, env) {
  const boTable = url.searchParams.get('bo_table') || 'music';
  const category = (url.searchParams.get('ca_name') || '').trim();
  const country = (url.searchParams.get('country') || '').trim();
  const era = (url.searchParams.get('era_decade') || '').trim();
  const tag = (url.searchParams.get('tag') || '').trim();
  const q = (url.searchParams.get('q') || '').trim();
  const page = Math.max(1, Number(url.searchParams.get('page') || 1));
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') || 20)));
  const offset = (page - 1) * limit;

  const conds = ['p.bo_table = ?', "p.status != 'hidden'"];
  const params = [boTable];
  if (category && category !== '전체') { conds.push('p.ca_name = ?'); params.push(category); }
  if (country && country !== '전체') { conds.push('p.country = ?'); params.push(country); }
  if (era && era !== '전체') { conds.push('p.era_decade = ?'); params.push(era); }
  if (tag) { conds.push('p.tags LIKE ?'); params.push(`%${tag}%`); }
  if (q) { const l = `%${q}%`; conds.push('(p.wr_subject LIKE ? OR p.wr_artist LIKE ? OR p.wr_content LIKE ? OR p.tags LIKE ?)'); params.push(l, l, l, l); }
  const where = conds.join(' AND ');

  const countRow = await env.DB.prepare(`SELECT COUNT(*) AS total FROM posts p WHERE ${where}`).bind(...params).first();
  const { results: posts } = await env.DB
    .prepare(`SELECT ${SONG_COLS}, m.mb_nick FROM posts p LEFT JOIN members m ON p.mb_id=m.mb_id WHERE ${where} ORDER BY p.wr_id DESC LIMIT ? OFFSET ?`)
    .bind(...params, limit, offset)
    .all();

  return json({ posts: posts || [], total: Number(countRow?.total || 0), page, limit });
}

async function handleGetPost(request, env, wrId) {
  const existing = await env.DB.prepare('SELECT wr_id, bo_table, ca_name, artist_slug FROM posts WHERE wr_id = ?').bind(wrId).first();
  if (!existing) return json({ error: '게시글을 찾을 수 없습니다.' }, 404);
  await env.DB.prepare('UPDATE posts SET wr_hit = wr_hit + 1 WHERE wr_id = ?').bind(wrId).run();

  const [post, commentsRes, relatedRes, auth] = await Promise.all([
    env.DB.prepare('SELECT p.*, m.mb_nick FROM posts p LEFT JOIN members m ON p.mb_id = m.mb_id WHERE p.wr_id = ?').bind(wrId).first(),
    env.DB.prepare('SELECT c.co_id, c.wr_id, c.mb_id, m.mb_nick, c.co_content, c.created_at FROM comments c LEFT JOIN members m ON c.mb_id=m.mb_id WHERE c.wr_id=? ORDER BY c.co_id ASC').bind(wrId).all(),
    env.DB.prepare(`SELECT ${SONG_COLS} FROM posts p WHERE p.bo_table = ? AND p.wr_id != ? AND p.status='active' AND (p.ca_name = ? OR p.artist_slug = ?) ORDER BY p.wr_hit DESC LIMIT 6`).bind(existing.bo_table, wrId, existing.ca_name, existing.artist_slug || '').all(),
    getCurrentUser(request, env),
  ]);

  let isFavorited = false;
  if (auth) {
    const f = await env.DB.prepare('SELECT 1 FROM favorites WHERE mb_id = ? AND wr_id = ?').bind(auth.user.mb_id, wrId).first();
    isFavorited = Boolean(f);
  }
  return json({ post, comments: commentsRes.results || [], related: relatedRes.results || [], is_favorited: isFavorited });
}

async function handleRecordPlay(request, env, wrId) {
  await env.DB.prepare('UPDATE posts SET play_count = play_count + 1 WHERE wr_id = ?').bind(wrId).run();
  const auth = await getCurrentUser(request, env);
  if (auth) {
    await env.DB.prepare('INSERT INTO play_history (mb_id, wr_id) VALUES (?, ?)').bind(auth.user.mb_id, wrId).run();
  }
  return json({ ok: true });
}

async function handleCreatePost(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const body = await readJsonBody(request);
  if (!body) return json({ error: '잘못된 요청 형식입니다.' }, 400);

  const bo_table = String(body.bo_table || 'music').trim();
  const board = await env.DB.prepare('SELECT bo_write_level FROM boards WHERE bo_table = ?').bind(bo_table).first();
  if (!board) return json({ error: '존재하지 않는 게시판입니다.' }, 400);
  if (auth.user.mb_level < board.bo_write_level) return json({ error: '이 게시판에 글을 작성할 권한이 없습니다.' }, 403);

  const ca_name = String(body.ca_name || '').trim();
  const wr_subject = String(body.wr_subject || '').trim();
  const wr_artist = String(body.wr_artist || '').trim();
  const wr_content = String(body.wr_content || '').trim();
  const story_text = String(body.story_text || '').trim();
  const listening_points = String(body.listening_points || '').trim();
  const country = String(body.country || 'KR').trim().toUpperCase().slice(0, 4);
  const release_year = body.release_year ? Number(body.release_year) : null;
  const era_decade = String(body.era_decade || decadeFromYear(release_year)).trim();
  const tags = String(body.tags || '').replace(/#/g, '').trim();
  const yt = extractYouTubeId(body.wr_youtube_url || body.wr_youtube_id || '');

  if (bo_table === 'music' && ca_name === '악보·가사') {
    return json({ error: '악보·가사 카테고리는 폐지되었습니다. 곡 이야기·감상 포인트를 선택하세요.' }, 400);
  }
  if (!wr_subject || wr_subject.length > 150) return json({ error: '제목은 1~150자로 입력하세요.' }, 400);
  if (!yt.valid) return json({ error: '올바른 YouTube URL 또는 11자리 영상 ID를 입력하세요.' }, 400);

  const res = await env.DB
    .prepare(
      `INSERT INTO posts (bo_table, ca_name, wr_subject, wr_artist, country, release_year, era_decade, tags, wr_youtube_id, wr_youtube_url, wr_content, story_text, listening_points, mb_id, is_mv)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(bo_table, ca_name || (bo_table === 'music' ? MUSIC_CATEGORIES[0] : '일반'), wr_subject, wr_artist, country, release_year, era_decade, tags, yt.id, yt.url, wr_content, story_text, listening_points, auth.user.mb_id, yt.id ? 1 : 0)
    .run();

  await addPoints(env, auth.user.mb_id, POINT_POST_WRITE, `콘텐츠 등록: ${wr_subject.slice(0, 40)}`);
  return json({ wr_id: res.meta.last_row_id, ok: true }, 201);
}

async function handleUpdatePost(request, env, wrId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const existing = await env.DB.prepare('SELECT wr_id, mb_id FROM posts WHERE wr_id = ?').bind(wrId).first();
  if (!existing) return json({ error: '게시글을 찾을 수 없습니다.' }, 404);
  if (existing.mb_id !== auth.user.mb_id && auth.user.mb_level < 10) return json({ error: '수정 권한이 없습니다.' }, 403);

  const body = await readJsonBody(request);
  const ca_name = String(body?.ca_name || '').trim();
  const wr_subject = String(body?.wr_subject || '').trim();
  const yt = extractYouTubeId(body?.wr_youtube_url || body?.wr_youtube_id || '');
  if (!wr_subject) return json({ error: '제목을 입력하세요.' }, 400);
  if (!yt.valid) return json({ error: '올바른 YouTube URL 또는 11자리 영상 ID를 입력하세요.' }, 400);

  const release_year = body?.release_year ? Number(body.release_year) : null;
  const era_decade = String(body?.era_decade || decadeFromYear(release_year)).trim();

  await env.DB
    .prepare(
      `UPDATE posts SET ca_name=?, wr_subject=?, wr_artist=?, country=?, release_year=?, era_decade=?, tags=?, wr_youtube_id=?, wr_youtube_url=?, wr_content=?, story_text=?, listening_points=?
       WHERE wr_id=?`
    )
    .bind(
      ca_name || '곡 이야기·감상 포인트',
      wr_subject,
      String(body?.wr_artist || '').trim(),
      String(body?.country || 'KR').trim().toUpperCase().slice(0, 4),
      release_year,
      era_decade,
      String(body?.tags || '').replace(/#/g, '').trim(),
      yt.id,
      yt.url,
      String(body?.wr_content || '').trim(),
      String(body?.story_text || '').trim(),
      String(body?.listening_points || '').trim(),
      wrId
    )
    .run();
  return json({ ok: true, wr_id: wrId });
}

async function handleDeletePost(request, env, wrId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const existing = await env.DB.prepare('SELECT wr_id, mb_id FROM posts WHERE wr_id = ?').bind(wrId).first();
  if (!existing) return json({ error: '게시글을 찾을 수 없습니다.' }, 404);
  if (existing.mb_id !== auth.user.mb_id && auth.user.mb_level < 10) return json({ error: '삭제 권한이 없습니다.' }, 403);
  await env.DB.prepare('DELETE FROM posts WHERE wr_id = ?').bind(wrId).run();
  return json({ ok: true });
}

async function handleCreateComment(request, env, wrId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const body = await readJsonBody(request);
  const co_content = String(body?.co_content || '').trim();
  if (!co_content || co_content.length > 1000) return json({ error: '댓글은 1~1000자로 입력하세요.' }, 400);
  const res = await env.DB.prepare('INSERT INTO comments (wr_id, mb_id, co_content) VALUES (?, ?, ?)').bind(wrId, auth.user.mb_id, co_content).run();
  await addPoints(env, auth.user.mb_id, POINT_COMMENT_WRITE, `댓글 작성 (#${wrId})`);
  return json({ co_id: res.meta.last_row_id, ok: true }, 201);
}

async function handleDeleteComment(request, env, coId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const existing = await env.DB.prepare('SELECT co_id, mb_id FROM comments WHERE co_id = ?').bind(coId).first();
  if (!existing) return json({ error: '댓글을 찾을 수 없습니다.' }, 404);
  if (existing.mb_id !== auth.user.mb_id && auth.user.mb_level < 10) return json({ error: '삭제 권한이 없습니다.' }, 403);
  await env.DB.prepare('DELETE FROM comments WHERE co_id = ?').bind(coId).run();
  return json({ ok: true });
}

// =====================================================================
// My Music (5 Views: 맞춤 추천, 최근 들은 곡, 가장 많이 들은 곡, 좋아한 음악, 내 앨범)
// =====================================================================

async function handleMyMusic(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const mbId = auth.user.mb_id;

  const [favRes, recentRes, mostRes, playlistsRes] = await Promise.all([
    env.DB.prepare(`SELECT ${SONG_COLS} FROM favorites f JOIN posts p ON f.wr_id=p.wr_id WHERE f.mb_id=? ORDER BY f.created_at DESC LIMIT 50`).bind(mbId).all(),
    env.DB.prepare(`SELECT ${SONG_COLS}, MAX(h.played_at) AS last_played FROM play_history h JOIN posts p ON h.wr_id=p.wr_id WHERE h.mb_id=? GROUP BY p.wr_id ORDER BY last_played DESC LIMIT 30`).bind(mbId).all(),
    env.DB.prepare(`SELECT ${SONG_COLS}, COUNT(*) AS user_plays FROM play_history h JOIN posts p ON h.wr_id=p.wr_id WHERE h.mb_id=? GROUP BY p.wr_id ORDER BY user_plays DESC LIMIT 30`).bind(mbId).all(),
    env.DB.prepare('SELECT pl_id, pl_title, pl_desc, created_at, (SELECT COUNT(*) FROM playlist_items pi WHERE pi.pl_id=playlists.pl_id) AS item_count FROM playlists WHERE mb_id=? ORDER BY pl_id DESC').bind(mbId).all(),
  ]);

  // 맞춤 추천: 좋아한 곡의 장르 기반 추천
  const favGenres = [...new Set((favRes.results || []).map((x) => x.ca_name))];
  let recItems = [];
  if (favGenres.length) {
    const ph = favGenres.map(() => '?').join(',');
    const r = await env.DB.prepare(`SELECT ${SONG_COLS} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.ca_name IN (${ph}) ORDER BY p.wr_hit DESC LIMIT 12`).bind(...favGenres).all();
    recItems = r.results || [];
  } else {
    const r = await env.DB.prepare(`SELECT ${SONG_COLS} FROM posts p WHERE p.bo_table='music' AND p.status='active' ORDER BY p.like_count DESC LIMIT 12`).all();
    recItems = r.results || [];
  }

  return json({
    recommended: recItems,
    recent: recentRes.results || [],
    most_played: mostRes.results || [],
    favorites: favRes.results || [],
    playlists: playlistsRes.results || [],
  });
}

async function handleToggleFavorite(request, env, wrId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const exists = await env.DB.prepare('SELECT 1 FROM favorites WHERE mb_id=? AND wr_id=?').bind(auth.user.mb_id, wrId).first();
  if (exists) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM favorites WHERE mb_id=? AND wr_id=?').bind(auth.user.mb_id, wrId),
      env.DB.prepare('UPDATE posts SET like_count = MAX(0, like_count - 1) WHERE wr_id=?').bind(wrId),
    ]);
    return json({ favorited: false });
  }
  await env.DB.batch([
    env.DB.prepare('INSERT INTO favorites (mb_id, wr_id) VALUES (?, ?)').bind(auth.user.mb_id, wrId),
    env.DB.prepare('UPDATE posts SET like_count = like_count + 1 WHERE wr_id=?').bind(wrId),
  ]);
  return json({ favorited: true });
}

async function handleListPlaylists(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const { results } = await env.DB.prepare('SELECT pl_id, pl_title, pl_desc, created_at FROM playlists WHERE mb_id=? ORDER BY pl_id DESC').bind(auth.user.mb_id).all();
  return json({ playlists: results || [] });
}

async function handleCreatePlaylist(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const body = await readJsonBody(request);
  const title = String(body?.pl_title || '').trim();
  if (!title) return json({ error: '앨범 이름을 입력하세요.' }, 400);
  const res = await env.DB.prepare('INSERT INTO playlists (mb_id, pl_title, pl_desc) VALUES (?, ?, ?)').bind(auth.user.mb_id, title, String(body?.pl_desc || '').trim()).run();
  return json({ pl_id: res.meta.last_row_id, ok: true }, 201);
}

async function handleAddPlaylistItem(request, env, plId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const pl = await env.DB.prepare('SELECT pl_id FROM playlists WHERE pl_id=? AND mb_id=?').bind(plId, auth.user.mb_id).first();
  if (!pl) return json({ error: '앨범을 찾을 수 없습니다.' }, 404);
  const body = await readJsonBody(request);
  const wrId = Number(body?.wr_id);
  if (!wrId) return json({ error: '곡 ID가 필요합니다.' }, 400);
  await env.DB.prepare('INSERT OR IGNORE INTO playlist_items (pl_id, wr_id) VALUES (?, ?)').bind(plId, wrId).run();
  return json({ ok: true });
}

async function handleRemovePlaylistItem(request, env, plId, wrId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const pl = await env.DB.prepare('SELECT pl_id FROM playlists WHERE pl_id=? AND mb_id=?').bind(plId, auth.user.mb_id).first();
  if (!pl) return json({ error: '권한이 없습니다.' }, 403);
  await env.DB.prepare('DELETE FROM playlist_items WHERE pl_id=? AND wr_id=?').bind(plId, wrId).run();
  return json({ ok: true });
}

// =====================================================================
// Admin Handlers (level >= 10)
// =====================================================================

async function handleAdminListMembers(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth || auth.user.mb_level < 10) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const { results } = await env.DB.prepare('SELECT mb_id, mb_name, mb_nick, mb_email, mb_level, mb_point, mb_status, created_at FROM members ORDER BY created_at DESC LIMIT 100').all();
  return json({ members: results || [] });
}

async function handleAdminUpdateMember(request, env, targetId) {
  const auth = await getCurrentUser(request, env);
  if (!auth || auth.user.mb_level < 10) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const target = await env.DB.prepare('SELECT mb_point FROM members WHERE mb_id = ?').bind(targetId).first();
  if (!target) return json({ error: '회원을 찾을 수 없습니다.' }, 404);
  const body = await readJsonBody(request);
  const nextLevel = Number(body?.mb_level);
  const nextPoint = Number(body?.mb_point);
  const nextStatus = String(body?.mb_status || 'active');
  if (!Number.isInteger(nextLevel) || nextLevel < 1 || nextLevel > 10) return json({ error: '레벨은 1~10 정수입니다.' }, 400);
  if (!['active', 'suspended', 'withdrawn'].includes(nextStatus)) return json({ error: '잘못된 상태값입니다.' }, 400);
  const delta = nextPoint - target.mb_point;
  const stmts = [env.DB.prepare('UPDATE members SET mb_level=?, mb_point=?, mb_status=? WHERE mb_id=?').bind(nextLevel, nextPoint, nextStatus, targetId)];
  if (delta !== 0) stmts.push(env.DB.prepare('INSERT INTO point_logs (mb_id, po_point, po_content) VALUES (?, ?, ?)').bind(targetId, delta, `관리자 조정 (${auth.user.mb_id})`));
  await env.DB.batch(stmts);
  return json({ ok: true });
}

async function handleAdminUpsertArtist(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth || auth.user.mb_level < 10) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const b = await readJsonBody(request);
  const slug = String(b?.artist_slug || '').trim().toLowerCase();
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return json({ error: '슬러그는 영문 소문자/숫자/하이픈만 가능합니다.' }, 400);
  await env.DB
    .prepare(
      `INSERT INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(artist_slug) DO UPDATE SET name_ko=excluded.name_ko, name_en=excluded.name_en, country=excluded.country, bio=excluded.bio, image_url=excluded.image_url`
    )
    .bind(slug, String(b.name_ko || slug), String(b.name_en || slug), String(b.name_local || ''), String(b.country || 'KR'), String(b.continent || 'Asia'), String(b.artist_type || 'solo'), String(b.initial_ko || ''), String(b.initial_en || '').toUpperCase(), String(b.image_url || ''), String(b.bio || ''), Number(b.popularity || 50))
    .run();
  return json({ ok: true, artist_slug: slug });
}

async function handleAdminImport(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth || auth.user.mb_level < 10) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const body = await readJsonBody(request);
  const format = body?.format || 'json';
  const rows = format === 'csv' ? parseCsvSafe(body?.data) : (Array.isArray(body?.items) ? body.items : []);
  if (!rows.length) return json({ error: '가져올 데이터가 없습니다.' }, 400);

  let inserted = 0;
  for (const r of rows.slice(0, 100)) {
    const subject = String(r.wr_subject || r.title || '').trim();
    if (!subject) continue;
    const yt = extractYouTubeId(r.wr_youtube_id || r.wr_youtube_url || r.youtube || '');
    if (!yt.valid) continue;
    const year = r.release_year ? Number(r.release_year) : null;
    await env.DB
      .prepare(
        `INSERT INTO posts (bo_table, ca_name, wr_subject, wr_artist, country, release_year, era_decade, tags, wr_youtube_id, wr_youtube_url, wr_content, story_text, listening_points, mb_id, is_mv)
         VALUES ('music', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        String(r.ca_name || '곡 이야기·감상 포인트'),
        subject,
        String(r.wr_artist || r.artist || ''),
        String(r.country || 'KR'),
        year,
        String(r.era_decade || decadeFromYear(year)),
        String(r.tags || '').replace(/#/g, ''),
        yt.id,
        yt.url,
        String(r.wr_content || ''),
        String(r.story_text || ''),
        String(r.listening_points || ''),
        auth.user.mb_id,
        yt.id ? 1 : 0
      )
      .run();
    inserted++;
  }
  return json({ ok: true, inserted });
}

async function handleAdminCheckYouTube(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth || auth.user.mb_level < 10) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const { results } = await env.DB.prepare("SELECT wr_id, wr_youtube_id FROM posts WHERE bo_table='music' AND wr_youtube_id IS NOT NULL ORDER BY last_checked_at ASC LIMIT 20").all();
  const checked = [];
  for (const row of results || []) {
    let status = 'active';
    try {
      const oembed = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${row.wr_youtube_id}&format=json`);
      if (!oembed.ok) status = 'broken';
    } catch {
      status = 'broken';
    }
    await env.DB.prepare("UPDATE posts SET status=?, last_checked_at=datetime('now') WHERE wr_id=?").bind(status, row.wr_id).run();
    checked.push({ wr_id: row.wr_id, wr_youtube_id: row.wr_youtube_id, status });
  }
  return json({ ok: true, checked });
}

async function handleAdminUpdatePostStatus(request, env, wrId) {
  const auth = await getCurrentUser(request, env);
  if (!auth || auth.user.mb_level < 10) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const body = await readJsonBody(request);
  const status = String(body?.status || 'active');
  if (!['active', 'broken', 'hidden'].includes(status)) return json({ error: '유효하지 않은 상태입니다.' }, 400);
  await env.DB.prepare("UPDATE posts SET status=?, last_checked_at=datetime('now') WHERE wr_id=?").bind(status, wrId).run();
  return json({ ok: true, wr_id: wrId, status });
}
