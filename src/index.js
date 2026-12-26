/**
 * Cloudflare Workers + D1 Music Portal API (Zero-dependency)
 * - Gnuboard 5 DB skeleton (members, sessions, boards, posts, comments, point_logs)
 * - PBKDF2-SHA256 password hashing with random salt (Web Crypto API)
 * - HttpOnly, Secure, SameSite=Lax session cookies
 * - Prepared statements for ALL D1 SQLite queries
 * - Strict 11-char YouTube ID extraction/validation
 */

const SESSION_COOKIE = 'mp_session';
const SESSION_DAYS = 7;
const PBKDF2_ITERATIONS = 100000;
const POINT_REGISTER = 100;
const POINT_POST_WRITE = 20;
const POINT_COMMENT_WRITE = 5;

const ALLOWED_CATEGORIES = [
  '가요·K-POP',
  '팝',
  '트로트',
  '댄스스포츠',
  '왈츠',
  '룸바',
  '지터벅',
  '클래식·재즈',
  'OST·뉴에이지',
  '악보·가사',
];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();

    if (!pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    try {
      // --- Auth Routes ---
      if (pathname === '/api/auth/register' && method === 'POST') {
        return handleRegister(request, env);
      }
      if (pathname === '/api/auth/login' && method === 'POST') {
        return handleLogin(request, env);
      }
      if (pathname === '/api/auth/logout' && method === 'POST') {
        return handleLogout(request, env);
      }
      if (pathname === '/api/auth/me' && method === 'GET') {
        return handleMe(request, env);
      }

      // --- Board Routes ---
      if (pathname === '/api/boards' && method === 'GET') {
        const { results } = await env.DB
          .prepare('SELECT bo_table, bo_subject, bo_categories, bo_read_level, bo_write_level FROM boards ORDER BY bo_table ASC')
          .all();
        const boards = (results || []).map((b) => ({
          ...b,
          categories: b.bo_categories ? b.bo_categories.split('|').filter(Boolean) : [],
        }));
        return json({ boards });
      }

      // --- Posts Routes ---
      if (pathname === '/api/posts' && method === 'GET') {
        return handleListPosts(url, env);
      }
      if (pathname === '/api/posts' && method === 'POST') {
        return handleCreatePost(request, env);
      }

      const postCommentMatch = pathname.match(/^\/api\/posts\/(\d+)\/comments$/);
      if (postCommentMatch && method === 'POST') {
        return handleCreateComment(request, env, Number(postCommentMatch[1]));
      }

      const postIdMatch = pathname.match(/^\/api\/posts\/(\d+)$/);
      if (postIdMatch) {
        const wrId = Number(postIdMatch[1]);
        if (method === 'GET') return handleGetPost(env, wrId);
        if (method === 'PUT') return handleUpdatePost(request, env, wrId);
        if (method === 'DELETE') return handleDeletePost(request, env, wrId);
      }

      // --- Comment Delete Route ---
      const commentIdMatch = pathname.match(/^\/api\/comments\/(\d+)$/);
      if (commentIdMatch && method === 'DELETE') {
        return handleDeleteComment(request, env, Number(commentIdMatch[1]));
      }

      // --- Admin Routes (level >= 10) ---
      if (pathname === '/api/admin/members' && method === 'GET') {
        return handleAdminListMembers(request, env, url);
      }
      const adminMemberMatch = pathname.match(/^\/api\/admin\/members\/([a-zA-Z0-9_-]{3,20})$/);
      if (adminMemberMatch && method === 'PATCH') {
        return handleAdminUpdateMember(request, env, adminMemberMatch[1]);
      }

      return json({ error: '요청한 API 경로를 찾을 수 없습니다.' }, 404);
    } catch (err) {
      console.error('Worker API error:', err);
      return json({ error: '서버 내부 오류가 발생했습니다.' }, 500);
    }
  },
};

// =====================================================================
// Helpers: Response, Cookies, Crypto (PBKDF2), YouTube Regex
// =====================================================================

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    cookies[key] = decodeURIComponent(val);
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
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return `${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(derived))}`;
}

async function verifyPassword(password, stored) {
  if (!stored || stored.startsWith('locked$')) return false;
  const parts = stored.split('$');
  if (parts.length !== 3) return false;
  const iterations = Number(parts[0]);
  const saltHex = parts[1];
  const hashHex = parts[2];
  if (!Number.isInteger(iterations) || iterations < 10000) return false;

  const salt = hexToBytes(saltHex);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  const computedHex = bytesToHex(new Uint8Array(derived));
  return timingSafeEqual(computedHex, hashHex);
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function generateSessionToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return bytesToHex(bytes);
}

/**
 * Strict 11-character YouTube Video ID extractor & validator
 * Supports: watch?v=, youtu.be/, embed/, shorts/, or raw 11-char ID
 */
function extractYouTubeId(rawInput) {
  const input = String(rawInput || '').trim();
  if (!input) return { id: null, url: null, valid: true };

  // Raw 11-char YouTube ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) {
    return {
      id: input,
      url: `https://www.youtube.com/watch?v=${input}`,
      valid: true,
    };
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
    const match = parsed.pathname.match(/^\/([a-zA-Z0-9_-]{11})(?:\/|$)/);
    candidate = match ? match[1] : null;
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (parsed.pathname === '/watch') {
      const v = parsed.searchParams.get('v');
      candidate = v && /^[a-zA-Z0-9_-]{11}$/.test(v) ? v : null;
    } else {
      const match = parsed.pathname.match(/^\/(?:embed|shorts)\/([a-zA-Z0-9_-]{11})(?:\/|$)/);
      candidate = match ? match[1] : null;
    }
  }

  if (!candidate || !/^[a-zA-Z0-9_-]{11}$/.test(candidate)) {
    return { id: null, url: null, valid: false };
  }

  return {
    id: candidate,
    url: `https://www.youtube.com/watch?v=${candidate}`,
    valid: true,
  };
}

async function getCurrentUser(request, env) {
  const cookies = parseCookies(request.headers.get('Cookie'));
  const token = cookies[SESSION_COOKIE];
  if (!token || token.length < 32) return null;

  const row = await env.DB
    .prepare(
      `SELECT m.mb_id, m.mb_name, m.mb_nick, m.mb_email, m.mb_level, m.mb_point, m.mb_status, m.created_at, s.expires_at
       FROM sessions s
       JOIN members m ON s.mb_id = m.mb_id
       WHERE s.token = ?`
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
  try {
    return await request.json();
  } catch {
    return null;
  }
}

async function addPoints(env, mbId, point, content) {
  await env.DB.batch([
    env.DB.prepare('UPDATE members SET mb_point = mb_point + ? WHERE mb_id = ?').bind(point, mbId),
    env.DB.prepare('INSERT INTO point_logs (mb_id, po_point, po_content) VALUES (?, ?, ?)').bind(mbId, point, content),
  ]);
}

// =====================================================================
// Auth Handlers
// =====================================================================

async function handleRegister(request, env) {
  const body = await readJsonBody(request);
  if (!body) return json({ error: '잘못된 요청 형식입니다.' }, 400);

  const mb_id = String(body.mb_id || '').trim();
  const mb_password = String(body.mb_password || '');
  const mb_name = String(body.mb_name || '').trim();
  const mb_nick = String(body.mb_nick || '').trim();
  const mb_email = String(body.mb_email || '').trim().toLowerCase();

  if (!/^[a-zA-Z0-9_-]{3,20}$/.test(mb_id)) {
    return json({ error: '아이디는 영문, 숫자, _, - 만 사용하여 3~20자로 입력하세요.' }, 400);
  }
  if (mb_password.length < 8) {
    return json({ error: '비밀번호는 8자 이상으로 입력하세요.' }, 400);
  }
  if (mb_name.length < 2 || mb_name.length > 30) {
    return json({ error: '이름은 2~30자로 입력하세요.' }, 400);
  }
  if (mb_nick.length < 2 || mb_nick.length > 30) {
    return json({ error: '닉네임은 2~30자로 입력하세요.' }, 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mb_email)) {
    return json({ error: '올바른 이메일 주소를 입력하세요.' }, 400);
  }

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
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  const expiresAt = new Date(Date.now() + maxAge * 1000).toISOString();

  await env.DB.batch([
    env.DB
      .prepare(
        `INSERT INTO members (mb_id, mb_password, mb_name, mb_nick, mb_email, mb_level, mb_point, mb_status)
         VALUES (?, ?, ?, ?, ?, 1, ?, 'active')`
      )
      .bind(mb_id, pwHash, mb_name, mb_nick, mb_email, POINT_REGISTER),
    env.DB
      .prepare('INSERT INTO point_logs (mb_id, po_point, po_content) VALUES (?, ?, ?)')
      .bind(mb_id, POINT_REGISTER, '회원가입 축하 포인트'),
    env.DB
      .prepare('INSERT INTO sessions (token, mb_id, expires_at) VALUES (?, ?, ?)')
      .bind(token, mb_id, expiresAt),
  ]);

  return json(
    {
      user: {
        mb_id,
        mb_name,
        mb_nick,
        mb_email,
        mb_level: 1,
        mb_point: POINT_REGISTER,
        mb_status: 'active',
      },
    },
    201,
    { 'Set-Cookie': buildSessionCookie(token, maxAge) }
  );
}

async function handleLogin(request, env) {
  const body = await readJsonBody(request);
  if (!body) return json({ error: '잘못된 요청 형식입니다.' }, 400);

  const mb_id = String(body.mb_id || '').trim();
  const mb_password = String(body.mb_password || '');
  if (!mb_id || !mb_password) {
    return json({ error: '아이디와 비밀번호를 입력하세요.' }, 400);
  }

  const member = await env.DB
    .prepare('SELECT mb_id, mb_password, mb_name, mb_nick, mb_email, mb_level, mb_point, mb_status FROM members WHERE mb_id = ?')
    .bind(mb_id)
    .first();

  if (!member || !(await verifyPassword(mb_password, member.mb_password))) {
    return json({ error: '아이디 또는 비밀번호가 일치하지 않습니다.' }, 401);
  }
  if (member.mb_status !== 'active') {
    return json({ error: '이용이 정지되었거나 탈퇴한 계정입니다.' }, 403);
  }

  const token = generateSessionToken();
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  const expiresAt = new Date(Date.now() + maxAge * 1000).toISOString();

  await env.DB
    .prepare('INSERT INTO sessions (token, mb_id, expires_at) VALUES (?, ?, ?)')
    .bind(token, member.mb_id, expiresAt)
    .run();

  const { mb_password: _, ...safeUser } = member;
  return json({ user: safeUser }, 200, { 'Set-Cookie': buildSessionCookie(token, maxAge) });
}

async function handleLogout(request, env) {
  const cookies = parseCookies(request.headers.get('Cookie'));
  const token = cookies[SESSION_COOKIE];
  if (token) {
    await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
  }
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

// =====================================================================
// Posts & Comments Handlers
// =====================================================================

async function handleListPosts(url, env) {
  const boTable = url.searchParams.get('bo_table') || 'music';
  const category = (url.searchParams.get('ca_name') || '').trim();
  const query = (url.searchParams.get('q') || '').trim();
  const page = Math.max(1, Number(url.searchParams.get('page') || 1));
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') || 20)));
  const offset = (page - 1) * limit;

  const conditions = ['p.bo_table = ?'];
  const params = [boTable];

  if (category && category !== '전체') {
    conditions.push('p.ca_name = ?');
    params.push(category);
  }
  if (query) {
    conditions.push('(p.wr_subject LIKE ? OR p.wr_artist LIKE ? OR p.wr_content LIKE ?)');
    const like = `%${query}%`;
    params.push(like, like, like);
  }

  const whereSql = conditions.join(' AND ');

  const countRow = await env.DB
    .prepare(`SELECT COUNT(*) AS total FROM posts p WHERE ${whereSql}`)
    .bind(...params)
    .first();

  const { results: posts } = await env.DB
    .prepare(
      `SELECT p.wr_id, p.bo_table, p.ca_name, p.wr_subject, p.wr_artist, p.wr_youtube_id,
              p.wr_youtube_url, p.mb_id, m.mb_nick, p.wr_hit, p.created_at,
              (SELECT COUNT(*) FROM comments c WHERE c.wr_id = p.wr_id) AS comment_count
       FROM posts p
       LEFT JOIN members m ON p.mb_id = m.mb_id
       WHERE ${whereSql}
       ORDER BY p.wr_id DESC
       LIMIT ? OFFSET ?`
    )
    .bind(...params, limit, offset)
    .all();

  const { results: catCounts } = await env.DB
    .prepare('SELECT ca_name, COUNT(*) AS cnt FROM posts WHERE bo_table = ? GROUP BY ca_name')
    .bind(boTable)
    .all();

  return json({
    posts: posts || [],
    total: Number(countRow?.total || 0),
    page,
    limit,
    categories: catCounts || [],
  });
}

async function handleGetPost(env, wrId) {
  const existing = await env.DB
    .prepare('SELECT wr_id FROM posts WHERE wr_id = ?')
    .bind(wrId)
    .first();
  if (!existing) return json({ error: '게시글을 찾을 수 없습니다.' }, 404);

  await env.DB.prepare('UPDATE posts SET wr_hit = wr_hit + 1 WHERE wr_id = ?').bind(wrId).run();

  const post = await env.DB
    .prepare(
      `SELECT p.wr_id, p.bo_table, p.ca_name, p.wr_subject, p.wr_artist, p.wr_youtube_id,
              p.wr_youtube_url, p.wr_content, p.mb_id, m.mb_nick, p.wr_hit, p.created_at
       FROM posts p
       LEFT JOIN members m ON p.mb_id = m.mb_id
       WHERE p.wr_id = ?`
    )
    .bind(wrId)
    .first();

  const { results: comments } = await env.DB
    .prepare(
      `SELECT c.co_id, c.wr_id, c.mb_id, m.mb_nick, c.co_content, c.created_at
       FROM comments c
       LEFT JOIN members m ON c.mb_id = m.mb_id
       WHERE c.wr_id = ?
       ORDER BY c.co_id ASC`
    )
    .bind(wrId)
    .all();

  return json({ post, comments: comments || [] });
}

async function handleCreatePost(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);

  const body = await readJsonBody(request);
  if (!body) return json({ error: '잘못된 요청 형식입니다.' }, 400);

  const bo_table = 'music';
  const ca_name = String(body.ca_name || '').trim();
  const wr_subject = String(body.wr_subject || '').trim();
  const wr_artist = String(body.wr_artist || '').trim();
  const wr_content = String(body.wr_content || '').trim();
  const yt = extractYouTubeId(body.wr_youtube_url || body.wr_youtube_id || '');

  if (!ALLOWED_CATEGORIES.includes(ca_name)) {
    return json({ error: '올바른 카테고리를 선택하세요.' }, 400);
  }
  if (!wr_subject || wr_subject.length > 150) {
    return json({ error: '곡 제목은 1~150자로 입력하세요.' }, 400);
  }
  if (!yt.valid) {
    return json({ error: '올바른 YouTube URL 또는 11자리 영상 ID를 입력하세요.' }, 400);
  }

  const res = await env.DB
    .prepare(
      `INSERT INTO posts (bo_table, ca_name, wr_subject, wr_artist, wr_youtube_id, wr_youtube_url, wr_content, mb_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(bo_table, ca_name, wr_subject, wr_artist, yt.id, yt.url, wr_content, auth.user.mb_id)
    .run();

  await addPoints(env, auth.user.mb_id, POINT_POST_WRITE, `곡 등록: ${wr_subject.slice(0, 40)}`);

  return json({ wr_id: res.meta.last_row_id, ok: true }, 201);
}

async function handleUpdatePost(request, env, wrId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);

  const existing = await env.DB.prepare('SELECT wr_id, mb_id FROM posts WHERE wr_id = ?').bind(wrId).first();
  if (!existing) return json({ error: '게시글을 찾을 수 없습니다.' }, 404);
  if (existing.mb_id !== auth.user.mb_id && auth.user.mb_level < 10) {
    return json({ error: '수정 권한이 없습니다.' }, 403);
  }

  const body = await readJsonBody(request);
  if (!body) return json({ error: '잘못된 요청 형식입니다.' }, 400);

  const ca_name = String(body.ca_name || '').trim();
  const wr_subject = String(body.wr_subject || '').trim();
  const wr_artist = String(body.wr_artist || '').trim();
  const wr_content = String(body.wr_content || '').trim();
  const yt = extractYouTubeId(body.wr_youtube_url || body.wr_youtube_id || '');

  if (!ALLOWED_CATEGORIES.includes(ca_name)) {
    return json({ error: '올바른 카테고리를 선택하세요.' }, 400);
  }
  if (!wr_subject || wr_subject.length > 150) {
    return json({ error: '곡 제목은 1~150자로 입력하세요.' }, 400);
  }
  if (!yt.valid) {
    return json({ error: '올바른 YouTube URL 또는 11자리 영상 ID를 입력하세요.' }, 400);
  }

  await env.DB
    .prepare(
      `UPDATE posts
       SET ca_name = ?, wr_subject = ?, wr_artist = ?, wr_youtube_id = ?, wr_youtube_url = ?, wr_content = ?
       WHERE wr_id = ?`
    )
    .bind(ca_name, wr_subject, wr_artist, yt.id, yt.url, wr_content, wrId)
    .run();

  return json({ ok: true, wr_id: wrId });
}

async function handleDeletePost(request, env, wrId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);

  const existing = await env.DB.prepare('SELECT wr_id, mb_id FROM posts WHERE wr_id = ?').bind(wrId).first();
  if (!existing) return json({ error: '게시글을 찾을 수 없습니다.' }, 404);
  if (existing.mb_id !== auth.user.mb_id && auth.user.mb_level < 10) {
    return json({ error: '삭제 권한이 없습니다.' }, 403);
  }

  await env.DB.prepare('DELETE FROM posts WHERE wr_id = ?').bind(wrId).run();
  return json({ ok: true });
}

async function handleCreateComment(request, env, wrId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);

  const existing = await env.DB.prepare('SELECT wr_id FROM posts WHERE wr_id = ?').bind(wrId).first();
  if (!existing) return json({ error: '게시글을 찾을 수 없습니다.' }, 404);

  const body = await readJsonBody(request);
  const co_content = String(body?.co_content || '').trim();
  if (!co_content || co_content.length > 1000) {
    return json({ error: '댓글은 1~1000자로 입력하세요.' }, 400);
  }

  const res = await env.DB
    .prepare('INSERT INTO comments (wr_id, mb_id, co_content) VALUES (?, ?, ?)')
    .bind(wrId, auth.user.mb_id, co_content)
    .run();

  await addPoints(env, auth.user.mb_id, POINT_COMMENT_WRITE, `댓글 작성 (#${wrId})`);

  return json({ co_id: res.meta.last_row_id, ok: true }, 201);
}

async function handleDeleteComment(request, env, coId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);

  const existing = await env.DB.prepare('SELECT co_id, mb_id FROM comments WHERE co_id = ?').bind(coId).first();
  if (!existing) return json({ error: '댓글을 찾을 수 없습니다.' }, 404);
  if (existing.mb_id !== auth.user.mb_id && auth.user.mb_level < 10) {
    return json({ error: '삭제 권한이 없습니다.' }, 403);
  }

  await env.DB.prepare('DELETE FROM comments WHERE co_id = ?').bind(coId).run();
  return json({ ok: true });
}

// =====================================================================
// Admin Handlers (level >= 10)
// =====================================================================

async function handleAdminListMembers(request, env, url) {
  const auth = await getCurrentUser(request, env);
  if (!auth || auth.user.mb_level < 10) {
    return json({ error: '관리자 권한(레벨 10)이 필요합니다.' }, 403);
  }

  const q = (url.searchParams.get('q') || '').trim();
  let stmt;
  if (q) {
    const like = `%${q}%`;
    stmt = env.DB
      .prepare(
        `SELECT mb_id, mb_name, mb_nick, mb_email, mb_level, mb_point, mb_status, created_at
         FROM members
         WHERE mb_id LIKE ? OR mb_nick LIKE ? OR mb_email LIKE ?
         ORDER BY created_at DESC LIMIT 100`
      )
      .bind(like, like, like);
  } else {
    stmt = env.DB.prepare(
      `SELECT mb_id, mb_name, mb_nick, mb_email, mb_level, mb_point, mb_status, created_at
       FROM members ORDER BY created_at DESC LIMIT 100`
    );
  }

  const { results } = await stmt.all();
  return json({ members: results || [] });
}

async function handleAdminUpdateMember(request, env, targetId) {
  const auth = await getCurrentUser(request, env);
  if (!auth || auth.user.mb_level < 10) {
    return json({ error: '관리자 권한(레벨 10)이 필요합니다.' }, 403);
  }

  const target = await env.DB
    .prepare('SELECT mb_id, mb_level, mb_point, mb_status FROM members WHERE mb_id = ?')
    .bind(targetId)
    .first();
  if (!target) return json({ error: '회원을 찾을 수 없습니다.' }, 404);

  const body = await readJsonBody(request);
  if (!body) return json({ error: '잘못된 요청 형식입니다.' }, 400);

  const nextLevel = body.mb_level !== undefined ? Number(body.mb_level) : target.mb_level;
  const nextPoint = body.mb_point !== undefined ? Number(body.mb_point) : target.mb_point;
  const nextStatus = body.mb_status !== undefined ? String(body.mb_status) : target.mb_status;

  if (!Number.isInteger(nextLevel) || nextLevel < 1 || nextLevel > 10) {
    return json({ error: '레벨은 1~10 사이 정수여야 합니다.' }, 400);
  }
  if (!Number.isInteger(nextPoint)) {
    return json({ error: '포인트는 정수여야 합니다.' }, 400);
  }
  if (!['active', 'suspended', 'withdrawn'].includes(nextStatus)) {
    return json({ error: '올바른 회원 상태가 아닙니다.' }, 400);
  }

  const delta = nextPoint - target.mb_point;
  const stmts = [
    env.DB
      .prepare('UPDATE members SET mb_level = ?, mb_point = ?, mb_status = ? WHERE mb_id = ?')
      .bind(nextLevel, nextPoint, nextStatus, targetId),
  ];

  if (delta !== 0) {
    stmts.push(
      env.DB
        .prepare('INSERT INTO point_logs (mb_id, po_point, po_content) VALUES (?, ?, ?)')
        .bind(targetId, delta, `관리자 포인트 조정 (${auth.user.mb_id})`)
    );
  }

  await env.DB.batch(stmts);
  return json({ ok: true, mb_id: targetId, mb_level: nextLevel, mb_point: nextPoint, mb_status: nextStatus });
}
