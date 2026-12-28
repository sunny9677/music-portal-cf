/**
 * 뮤직 포털 v4.0 (리자 최종 완성판) — Cloudflare Workers + D1 SQLite (Zero-dependency)
 * - v4.0: 쪽지(내부 메시지) · 스크랩 · 신고 · 문의 · 검색 로그/인기 검색어 · 장르/컬렉션 허브
 *   · 금칙어 · 감사 로그 · 관리자 8탭(신고·문의·보안) · 회원 관리자 메모
 * 뮤직 포털 v2 — Cloudflare Workers + D1 SQLite (Zero-dependency)
 * - 그누보드 5 호환 스켈레톤 + 글로벌 다중 교차 필터 + 아티스트관 + 매거진 + 연도별 스토리
 * - PBKDF2-SHA256 (random salt + timingSafeEqual) + HttpOnly; Secure; SameSite=Lax
 * - 로그인 시도 제한 (login_attempts) + 비밀번호 변경 API
 * - 보안 응답 헤더 5종 (CSP, X-Content-Type-Options, Referrer-Policy, X-Frame-Options, Permissions-Policy)
 * - 동적 robots.txt / sitemap.xml / 경로별 OG·Twitter·JSON-LD 주입
 * - CSV(따옴표·쉼표 안전 파서) / JSON 일괄 등록 + YouTube oEmbed 깨진 영상 점검 API
 *
 * v4.9 회원관리 풀세트 — 아이디·비밀번호 찾기(1회용 토큰) · 회원 팝업 메뉴(게시글·1:1채팅·쪽지·신고·차단)
 *   · 포인트/레벨 시스템 · 회원 아이콘 16종 · 관리자 회원 잠금 해제/재설정 링크/신고 관리
 *   · D1 스키마는 ensureSchema() 가 요청 시 1회 멱등(idempotent) 적용 — 기존 데이터 무손실
 */

const APP_VERSION = '5.1';
const SESSION_COOKIE = 'mp_session';
const SESSION_DAYS = 7;
const PBKDF2_ITERATIONS = 100000;
const POINT_REGISTER = 100;
const POINT_POST_WRITE = 20;
const POINT_COMMENT_WRITE = 5;
const POINT_LOGIN_DAILY = 10;
const POINT_LIKE_RECEIVED = 2;
const LOGIN_MAX_FAILS = 5;
const LOGIN_LOCK_MINUTES = 15;
const RESET_TOKEN_MINUTES = 30;

// v5.1: 장비샵 · 방문 통계 · 배너 · 보안 상수
const VISITOR_COOKIE = 'mp_vid';
const SHOP_DISCLOSURE = '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';
const SHOP_PRICE_NOTICE = '가격·재고는 확인 시점 기준이며 변동될 수 있습니다.';
const SHOP_CATEGORY_LABELS = {
  headphones: '🎧 헤드폰/이어폰',
  speakers: '🔊 블루투스 스피커',
  player: '💿 턴테이블/CD',
  microphones: '🎙️ USB 마이크',
};
// v5.1: /shop 음악 장비 제휴샵 8종 시드 (쿠팡 파트너스 AF5728702 · 302+lptag 검증 완료 2026-12-29)
const SHOP_SEED = [
  { slug: 'qcy-h3s', category: 'headphones', name: 'QCY H3S 무선 블루투스 헤드폰 + 이어폰 파우치*1, 스카이 그레이', price: 50900, price_note: '정가 56,560원 · 쿠폰 할인 있음 (3개월 최저 38,290원)', rating: 4.7, review_count: 805, delivery: '로켓배송', affiliate_url: 'https://link.coupang.com/a/jQ6WiLjZDM', image_url: '/shop/01_qcy_h3s.jpg', tagline: '3만원대 ANC 헤드폰 — 최대 102시간 배터리로 출퇴근·작업용 음악 감상에 가성비 끝판', order: 1 },
  { slug: 'sky-fit-h2', category: 'headphones', name: 'SKY 스카이 핏 H2 C타입 블루투스 5.4 무선 헤드셋, 블랙 | IM-H2', price: 24990, price_note: '정가 83,990원 · 카드사 할인 표기 (3개월 최저 19,990원)', rating: 4.7, review_count: 5498, delivery: '로켓배송', affiliate_url: 'https://link.coupang.com/a/jQ7lfD4U0a', image_url: '/shop/02_sky_h2.jpg', tagline: '2만원대에 리뷰 5,498개 — 출퇴근·운동용으로 가장 많이 팔린 가성비 무선 헤드셋', order: 2 },
  { slug: 'jbl-flip7', category: 'speakers', name: '제이비엘 휴대용 캠핑 무선 블루투스 스피커, 퍼플, FLIP7', price: 139900, price_note: '관측 평균 137,553원 · 역대 최저 127,600원', rating: 4.8, review_count: 821, delivery: '쿠팡 배송', affiliate_url: 'https://link.coupang.com/a/jQ60q5tcHc', image_url: '/shop/03_jbl_flip7.png', tagline: 'IP68 방수·35W 사운드(최대 16시간) — 카페·캠핑 어디서나 들고 다니는 JBL 베스트셀러', order: 3 },
  { slug: 'jbl-charge6', category: 'speakers', name: '제이비엘 휴대용 캠핑용 블루투스 스피커, JBLCHARGE6 | 블랙', price: 189100, price_note: '정가 199,000원 · 쿠폰 할인 (3개월 최저 189,000원)', rating: 4.8, review_count: 3228, delivery: '판매자배송', affiliate_url: 'https://link.coupang.com/a/jQ7fkq0kXA', image_url: '/shop/04_jbl_charge6.png', tagline: '40W·최대 28시간 재생(보조배터리 겸용) — 거실·사무실에 두기 좋은 JBL 대형 포터블', order: 4 },
  { slug: 'at-lp60x', category: 'player', name: '오디오테크니카 자동 벨트 드라이브 턴테이블, AT-LP60X(건메탈), 건메탈', price: 182590, price_note: '건메탈 옵션·로켓배송 (같은 상품 단일 색상 옵션은 189,780원 판매자배송)', rating: 4.8, review_count: 548, delivery: '로켓배송', affiliate_url: 'https://link.coupang.com/a/jQ6zTH0J7A', image_url: '/shop/05_at_lp60x.png', tagline: 'LP 입문의 표준 — 버튼 한 번으로 자동 재생되는 감성 인테리어 턴테이블', order: 5 },
  { slug: 'britz-bz-ym10', category: 'player', name: '브리츠 CD플레이어 휴대용 라디오 블루투스 스피커, BZ-YM10, 아이보리', price: 68310, price_note: '정가 99,000원 (30% 할인) · 3개월 최저 57,340원', rating: 4.7, review_count: 647, delivery: '로켓배송', affiliate_url: 'https://link.coupang.com/a/jQ7bEEzuJE', image_url: '/shop/06_britz_ym10.jpg', tagline: '톤암 디자인으로 LP 감성을 살린 CD 플레이어 — 라디오·블루투스 스피커까지 올인원', order: 6 },
  { slug: 'maono-dgm20', category: 'microphones', name: '마오노 원터치 노이즈캔슬링 USB 콘덴서 방송용 녹음용 게이밍 마이크, 화이트 | DGM20', price: 36800, price_note: '정가 54,900원 · 쿠폰 할인가 (3개월 최저 31,520원)', rating: 4.7, review_count: 1981, delivery: '로켓배송', affiliate_url: 'https://link.coupang.com/a/jQ7hzzzE0i', image_url: '/shop/07_maono_dgm20_white.jpg', tagline: '원터치 노이즈캔슬링·USB 플러그앤플레이 — 홈레코딩·유튜브 입문용 가성비 마이크', order: 7 },
  { slug: 'fifine-k688ct', category: 'microphones', name: '피파인 USB XLR 다이나믹 마이크 세트 K688CT, 검정 (마이크암 포함)', price: 88880, price_note: '정가 119,000원 · 쿠폰 할인 (3개월 최저 88,880원)', rating: 4.7, review_count: 191, delivery: '로켓배송', affiliate_url: 'https://link.coupang.com/a/jQ67rzcLMy', image_url: '/shop/08_fifine_k688.jpg', tagline: 'USB·XLR 겸용 다이내믹 마이크+암 세트 — 방 소음에 강해 보컬·유튜브 녹음에 안성맞춤', order: 8 },
];
// v5.1: 상단 내비게이션 메뉴 기본값 (site_settings.nav_menu JSON · 관리자 게시판·메뉴 탭에서 편집)
const DEFAULT_NAV_MENU = [
  { id: 'artists', label: '아티스트', href: '/artists', visible: true, order: 1 },
  { id: 'genres', label: '장르관', href: '/genres', visible: true, order: 2 },
  { id: 'eras', label: '시대관', href: '/eras', visible: true, order: 3 },
  { id: 'collections', label: '컬렉션', href: '/collections', visible: true, order: 4 },
  { id: 'charts', label: '차트관', href: '/charts', visible: true, order: 5 },
  { id: 'magazine', label: '매거진', href: '/board/news', visible: true, order: 6 },
  { id: 'discover', label: '발견', href: '/discover', visible: true, order: 7 },
  { id: 'shop', label: '장비샵', href: '/shop', visible: false, order: 8 },
];

// v4.9: 회원 아이콘 16종 (외부 이미지 의존 0 — 이모지 기반 크리스프 아이콘)
const MEMBER_ICONS = ['music', 'headphones', 'vinyl', 'mic', 'guitar', 'piano', 'melody', 'star', 'cat', 'dog', 'coffee', 'moon', 'drum', 'saxophone', 'cassette', 'fire'];
const POINTS_GUIDE = [
  { action: '회원가입 축하', point: POINT_REGISTER, note: '가입 시 1회' },
  { action: '하루 첫 로그인 (출석)', point: POINT_LOGIN_DAILY, note: '매일 1회 (KST)' },
  { action: '새 곡·글 등록', point: POINT_POST_WRITE, note: '글 1건마다' },
  { action: '댓글 작성', point: POINT_COMMENT_WRITE, note: '댓글 1건마다' },
  { action: '좋아요 받기', point: POINT_LIKE_RECEIVED, note: '내 글·노래가 좋아요를 받을 때 (1회)' },
];

const MUSIC_CATEGORIES = [
  'Pop',
  'K-Pop',
  'Rock',
  'R&B / Soul',
  'Jazz',
  'Classical',
  'Latin',
  'Electronic / Dance',
  'Soundtrack / Instrumental',
  'World',
  'Hip-Hop',
  'Folk / Country',
];

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  // v5.0: Cloudflare Turnstile(무료 봇 방지) + 카카오 JS SDK(설정 시) 허용
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://t1.kakaocdn.net; style-src 'self' 'unsafe-inline'; img-src 'self' https://i.ytimg.com https://img.youtube.com https://t1.kakaocdn.net data:; frame-src https://www.youtube.com https://www.youtube-nocookie.com https://challenges.cloudflare.com https://*.kakao.com; connect-src 'self' https://challenges.cloudflare.com https://*.kakao.com; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
};

// v5.1: 익명 GET 공개 API 만 에지 캐시 (로그인/회원별·관리자·인증 응답은 절대 캐시 금지)
const CACHEABLE_API = new Set(['/api/home', '/api/genres', '/api/eras', '/api/collections', '/api/artists', '/api/shop', '/api/boards']);
const EDGE_CACHE_CONTROL = 'public, s-maxage=30, stale-while-revalidate=120';

function isAnonymousApiRequest(request) {
  const c = request.headers.get('Cookie') || '';
  return !/(?:^|;\s*)mp_session=/.test(c);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();

    // www.omp.kr → https://omp.kr (301, 캐노니컬 통일)
    if (url.hostname === 'www.omp.kr') {
      url.hostname = 'omp.kr';
      return Response.redirect(url.toString(), 301);
    }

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
        // v4.9: D1 스키마 멱등 마이그레이션 — v5.1: schema_version 경량 체크 1회로 단축
        try { await ensureSchema(env); } catch (e) { console.error('ensureSchema failed:', e); }

        // v5.1: 익명 GET 공개 API 에지 캐시 (Cache API + Cache-Control: public, s-maxage=30, stale-while-revalidate=120)
        if (method === 'GET' && CACHEABLE_API.has(pathname) && isAnonymousApiRequest(request)) {
          try {
            if (typeof caches !== 'undefined' && caches.default) {
              const cacheKey = new Request(url.toString(), { method: 'GET' });
              const hit = await caches.default.match(cacheKey);
              if (hit) {
                const hitRes = new Response(hit.body, hit);
                hitRes.headers.set('X-OMP-Cache', 'HIT');
                return hitRes;
              }
              const res = await handleApi(request, env, url, pathname, method, ctx);
              if (res.status === 200) {
                const out = new Response(res.body, res);
                out.headers.set('Cache-Control', EDGE_CACHE_CONTROL);
                out.headers.set('X-OMP-Cache', 'MISS');
                if (ctx && typeof ctx.waitUntil === 'function') {
                  ctx.waitUntil(caches.default.put(cacheKey, out.clone()).catch(() => {}));
                }
                return out;
              }
              return res;
            }
          } catch (e) { console.error('edge cache:', e); }
          const res = await handleApi(request, env, url, pathname, method, ctx);
          if (res.status === 200) {
            const out = new Response(res.body, res);
            out.headers.set('Cache-Control', EDGE_CACHE_CONTROL);
            return out;
          }
          return res;
        }
        return handleApi(request, env, url, pathname, method, ctx);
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

// v4.9: D1 스키마 멱등 마이그레이션 — 기존 테이블·데이터는 절대 삭제/변경하지 않고
//   새 테이블(CREATE TABLE IF NOT EXISTS)과 누락된 컬럼(ALTER TABLE ADD COLUMN)만 추가한다.
const schemaPromises = new WeakMap();
function ensureSchema(env) {
  const db = env.DB;
  let p = schemaPromises.get(db);
  if (!p) {
    p = (async () => {
      // v5.1 성능: 스키마 버전이 최신이면 경량 SELECT 1회로 즉시 종료
      //   → 콜드 스타트(isolate 재시작)마다 DDL·ALTER 수십 개를 직렬 실행하던 병목 제거
      try {
        const ver = await db.prepare("SELECT setting_value FROM site_settings WHERE setting_key = 'schema_version'").first();
        if (ver && Number(ver.setting_value) >= 51) return;
      } catch (e) { /* site_settings 미존재(신규 DB) → 아래 전체 적용 */ }

      const ddl = [
        `CREATE TABLE IF NOT EXISTS password_reset_tokens (
          prt_id INTEGER PRIMARY KEY AUTOINCREMENT,
          mb_id TEXT NOT NULL,
          token_hash TEXT NOT NULL UNIQUE,
          expires_at TEXT NOT NULL,
          used_at TEXT,
          created_by TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE INDEX IF NOT EXISTS idx_prt_mb ON password_reset_tokens(mb_id, used_at)`,
        `CREATE TABLE IF NOT EXISTS direct_chats (
          chat_id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_a TEXT NOT NULL,
          user_b TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          last_message_at TEXT,
          UNIQUE(user_a, user_b)
        )`,
        `CREATE INDEX IF NOT EXISTS idx_direct_chats_a ON direct_chats(user_a)`,
        `CREATE INDEX IF NOT EXISTS idx_direct_chats_b ON direct_chats(user_b)`,
        `CREATE TABLE IF NOT EXISTS chat_messages (
          cm_id INTEGER PRIMARY KEY AUTOINCREMENT,
          chat_id INTEGER NOT NULL,
          sender_id TEXT NOT NULL,
          content TEXT NOT NULL,
          is_read INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE INDEX IF NOT EXISTS idx_chat_messages_chat ON chat_messages(chat_id, cm_id DESC)`,
        `CREATE TABLE IF NOT EXISTS member_reports (
          mr_id INTEGER PRIMARY KEY AUTOINCREMENT,
          target_id TEXT NOT NULL,
          reporter_id TEXT NOT NULL,
          reason TEXT NOT NULL DEFAULT '',
          detail TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'pending',
          handler_id TEXT,
          handled_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE INDEX IF NOT EXISTS idx_member_reports_target ON member_reports(target_id, status)`,
        `CREATE TABLE IF NOT EXISTS member_blocks (
          blocker_id TEXT NOT NULL,
          blocked_id TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY (blocker_id, blocked_id)
        )`,
        `CREATE TABLE IF NOT EXISTS point_logs (
          po_id INTEGER PRIMARY KEY AUTOINCREMENT,
          mb_id TEXT NOT NULL,
          po_point INTEGER NOT NULL,
          po_content TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        // v5.0: 소셜 로그인(OAuth) 계정 연결 · 회원가입 봇 방지 기록
        `CREATE TABLE IF NOT EXISTS member_oauth (
          mo_id INTEGER PRIMARY KEY AUTOINCREMENT,
          provider TEXT NOT NULL,
          provider_uid TEXT NOT NULL,
          mb_id TEXT NOT NULL,
          email TEXT NOT NULL DEFAULT '',
          nick TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          last_login_at TEXT,
          UNIQUE(provider, provider_uid)
        )`,
        `CREATE INDEX IF NOT EXISTS idx_member_oauth_mb ON member_oauth(mb_id)`,
        `CREATE TABLE IF NOT EXISTS signup_attempts (
          sa_id INTEGER PRIMARY KEY AUTOINCREMENT,
          ip TEXT NOT NULL DEFAULT '',
          mb_id TEXT NOT NULL DEFAULT '',
          outcome TEXT NOT NULL DEFAULT '',
          detail TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE INDEX IF NOT EXISTS idx_signup_attempts_ip ON signup_attempts(ip, created_at)`,
        // v5.1: 장비샵 · 방문 통계 · 배너/팝업 · IP 차단 (무손실 신규 테이블)
        `CREATE TABLE IF NOT EXISTS site_settings (
          setting_key TEXT PRIMARY KEY,
          setting_value TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE TABLE IF NOT EXISTS shop_items (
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
        )`,
        `CREATE INDEX IF NOT EXISTS idx_shop_items_order ON shop_items(sort_order, si_id)`,
        `CREATE TABLE IF NOT EXISTS page_views (
          pv_date TEXT PRIMARY KEY,
          pv_views INTEGER NOT NULL DEFAULT 0,
          pv_visitors INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE TABLE IF NOT EXISTS visitor_days (
          vd_date TEXT NOT NULL,
          vd_vid TEXT NOT NULL,
          PRIMARY KEY (vd_date, vd_vid)
        )`,
        `CREATE TABLE IF NOT EXISTS banners (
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
        )`,
        `CREATE TABLE IF NOT EXISTS blocked_ips (
          bi_id INTEGER PRIMARY KEY AUTOINCREMENT,
          bi_ip TEXT NOT NULL UNIQUE,
          bi_reason TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE TABLE IF NOT EXISTS banned_words (
          bw_id INTEGER PRIMARY KEY AUTOINCREMENT,
          word TEXT NOT NULL UNIQUE,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE TABLE IF NOT EXISTS search_logs (
          sl_id INTEGER PRIMARY KEY AUTOINCREMENT,
          keyword TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE INDEX IF NOT EXISTS idx_search_logs_kw ON search_logs(keyword, created_at)`,
      ];
      // D1 batch 로 한 번에 적용 (실패 시 개별 실행 폴백)
      try {
        await db.batch(ddl.map((sql) => db.prepare(sql)));
      } catch (e) {
        for (const sql of ddl) {
          try { await db.prepare(sql).run(); } catch (err) { console.error('ddl:', sql.slice(0, 60), err); }
        }
      }
      // 누락 컬럼만 추가 — PRAGMA table_info 는 병렬 조회, ALTER 는 batch 로 한 번에
      const columnSpecs = [
        ['members', 'mb_icon', "ALTER TABLE members ADD COLUMN mb_icon TEXT NOT NULL DEFAULT ''"],
        ['members', 'mb_last_login', "ALTER TABLE members ADD COLUMN mb_last_login TEXT NOT NULL DEFAULT ''"],
        ['members', 'admin_memo', "ALTER TABLE members ADD COLUMN admin_memo TEXT NOT NULL DEFAULT ''"],
        ['point_logs', 'ref_type', "ALTER TABLE point_logs ADD COLUMN ref_type TEXT NOT NULL DEFAULT ''"],
        ['point_logs', 'ref_id', "ALTER TABLE point_logs ADD COLUMN ref_id TEXT NOT NULL DEFAULT ''"],
        ['boards', 'bo_order', 'ALTER TABLE boards ADD COLUMN bo_order INTEGER NOT NULL DEFAULT 0'],
        ['boards', 'bo_hidden', 'ALTER TABLE boards ADD COLUMN bo_hidden INTEGER NOT NULL DEFAULT 0'],
      ];
      const tables = [...new Set(columnSpecs.map((c) => c[0]))];
      const info = await Promise.all(tables.map((t) => db.prepare(`PRAGMA table_info(${t})`).all().catch(() => ({ results: [] }))));
      const have = {};
      tables.forEach((t, i) => { have[t] = new Set((info[i]?.results || []).map((c) => c.name)); });
      const alters = [];
      let boOrderAdded = false;
      for (const [table, column, sql] of columnSpecs) {
        if (have[table] && !have[table].has(column)) {
          alters.push(db.prepare(sql));
          if (table === 'boards' && column === 'bo_order') boOrderAdded = true;
        }
      }
      if (alters.length) {
        try { await db.batch(alters); } catch (e) { for (const st of alters) { try { await st.run(); } catch (err) { console.error('alter:', err); } } }
      }
      if (boOrderAdded) { try { await db.prepare('UPDATE boards SET bo_order = rowid WHERE bo_order = 0').run(); } catch (e) { console.error('bo_order init', e); } }
      // 포인트 중복 지급 방지용 유니크 인덱스 (ref_type 이 있는 로그만 — 기존 로그는 '' 로 제외)
      try {
        await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_point_logs_dedup ON point_logs(mb_id, ref_type, ref_id) WHERE ref_type <> ''").run();
      } catch (e) { console.error('idx_point_logs_dedup', e); }
      // v5.1: 장비샵 8종 1회성 시드 + 기존 shop_enabled(예약=0) → 공식 오픈(1) 1회 전환
      try {
        const seeded = await db.prepare("SELECT setting_value FROM site_settings WHERE setting_key = 'v51_shop_seed'").first();
        if (!seeded) {
          const seedStmts = SHOP_SEED.map((it) => db.prepare('INSERT OR IGNORE INTO shop_items (si_slug, category, category_label, name, price, price_note, rating, review_count, delivery, affiliate_url, image_url, tagline, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)')
            .bind(it.slug, it.category, SHOP_CATEGORY_LABELS[it.category] || it.category, it.name, it.price, it.price_note, it.rating, it.review_count, it.delivery, it.affiliate_url, it.image_url, it.tagline, it.order));
          seedStmts.push(db.prepare("INSERT OR REPLACE INTO site_settings (setting_key, setting_value, updated_at) VALUES ('v51_shop_seed', '1', datetime('now'))"));
          await db.batch(seedStmts);
        }
        const opened = await db.prepare("SELECT setting_value FROM site_settings WHERE setting_key = 'v51_shop_open'").first();
        if (!opened) {
          await db.batch([
            db.prepare("INSERT OR IGNORE INTO site_settings (setting_key, setting_value, updated_at) VALUES ('shop_enabled', '1', datetime('now'))"),
            db.prepare("UPDATE site_settings SET setting_value = '1', updated_at = datetime('now') WHERE setting_key = 'shop_enabled'"),
            db.prepare("INSERT OR REPLACE INTO site_settings (setting_key, setting_value, updated_at) VALUES ('v51_shop_open', '1', datetime('now'))"),
          ]);
        }
      } catch (e) { console.error('v51 seed:', e); }
      try {
        await db.prepare("INSERT OR REPLACE INTO site_settings (setting_key, setting_value, updated_at) VALUES ('schema_version', '51', datetime('now'))").run();
      } catch (e) { console.error('schema_version:', e); }
    })().catch((e) => { schemaPromises.delete(db); throw e; });
    schemaPromises.set(db, p);
  }
  return p;
}

async function handleApi(request, env, url, pathname, method, ctx) {
  // --- Auth ---
  if (pathname === '/api/auth/register' && method === 'POST') return handleRegister(request, env);
  if (pathname === '/api/auth/login' && method === 'POST') return handleLogin(request, env);
  if (pathname === '/api/auth/logout' && method === 'POST') return handleLogout(request, env);
  if (pathname === '/api/auth/me' && method === 'GET') return handleMe(request, env);
  if (pathname === '/api/auth/password' && method === 'POST') return handleChangePassword(request, env);
  // v4.9: 아이디 찾기 / 비밀번호 재설정
  if (pathname === '/api/auth/find-id' && method === 'POST') return handleFindId(request, env);
  if (pathname === '/api/auth/request-reset' && method === 'POST') return handleRequestReset(request, env, url);
  if (pathname === '/api/auth/reset-password' && method === 'POST') return handleResetPassword(request, env);
  // v5.0: 소셜 로그인(OAuth) — 카카오 · 네이버 · 구글 · 페이스북
  const oauthMatch = pathname.match(/^\/api\/auth\/oauth\/(kakao|naver|google|facebook)\/(start|callback)$/);
  if (oauthMatch && method === 'GET') {
    if (oauthMatch[2] === 'start') return handleOAuthStart(request, env, url, oauthMatch[1]);
    return handleOAuthCallback(request, env, url, oauthMatch[1]);
  }

  // --- Home & Public Hubs ---
  if (pathname === '/api/home' && method === 'GET') return handleHome(env);
  if (pathname === '/api/settings' && method === 'GET') return handlePublicSettings(env);
  if (pathname === '/api/radio/queue' && method === 'GET') return handleRadioQueue(request, env, url);
  if (pathname === '/api/agent/ingest' && method === 'POST') return handleAgentIngest(request, env);
  if (pathname === '/api/boards' && method === 'GET') return handleBoards(env);
  if (pathname === '/api/charts' && method === 'GET') return handleCharts(url, env);
  if (pathname === '/api/discovery' && method === 'GET') return handleDiscovery(url, env);
  if (pathname === '/api/eras' && method === 'GET') return handleEras(env);
  if (pathname === '/api/search/suggest' && method === 'GET') return handleSearchSuggest(url, env);
  // v5.1: 장비샵 · 공지 배너 · 방문 통계
  if (pathname === '/api/shop' && method === 'GET') return handleShop(env);
  if (pathname === '/api/banners' && method === 'GET') return handlePublicBanners(env);
  if (pathname === '/api/pageview' && method === 'POST') return handlePageView(request, env, ctx);

  // --- v4.0: 쪽지 · 스크랩 · 신고 · 문의 · 검색로그 · 장르/컬렉션 허브 ---
  if (pathname === '/api/messages/unread' && method === 'GET') return handleMessagesUnread(request, env);
  if (pathname === '/api/messages' && method === 'GET') return handleListMessages(request, env, url);
  if (pathname === '/api/messages' && method === 'POST') return handleSendMessage(request, env);
  const msgMatch = pathname.match(/^\/api\/messages\/(\d+)$/);
  if (msgMatch) {
    if (method === 'GET') return handleGetMessage(request, env, Number(msgMatch[1]));
    if (method === 'DELETE') return handleDeleteMessage(request, env, Number(msgMatch[1]));
  }
  if (pathname === '/api/members/search' && method === 'GET') return handleSearchMembers(request, env, url);
  // v4.9: 회원 팝업 메뉴 — 프로필 게시글·신고·차단·아이콘·1:1 채팅
  const memberPostsMatch = pathname.match(/^\/api\/members\/([a-zA-Z0-9_-]{3,20})\/posts$/);
  if (memberPostsMatch && method === 'GET') return handleMemberPosts(request, env, memberPostsMatch[1], url);
  const memberReportMatch = pathname.match(/^\/api\/members\/([a-zA-Z0-9_-]{3,20})\/report$/);
  if (memberReportMatch && method === 'POST') return handleReportMember(request, env, memberReportMatch[1]);
  const memberBlockMatch = pathname.match(/^\/api\/members\/([a-zA-Z0-9_-]{3,20})\/block$/);
  if (memberBlockMatch && method === 'POST') return handleToggleBlock(request, env, memberBlockMatch[1]);
  if (pathname === '/api/me/icon' && method === 'POST') return handleSetIcon(request, env);
  if (pathname === '/api/me/blocks' && method === 'GET') return handleMyBlocks(request, env);
  if (pathname === '/api/chats' && method === 'GET') return handleListChats(request, env);
  const chatMsgMatch = pathname.match(/^\/api\/chats\/([a-zA-Z0-9_-]{3,20})\/messages$/);
  if (chatMsgMatch) {
    if (method === 'GET') return handleGetChatMessages(request, env, chatMsgMatch[1], url);
    if (method === 'POST') return handleSendChatMessage(request, env, chatMsgMatch[1]);
  }
  if (pathname === '/api/my/points' && method === 'GET') return handleMyPoints(request, env);
  const scrapMatch = pathname.match(/^\/api\/scraps\/(\d+)$/);
  if (scrapMatch && method === 'POST') return handleToggleScrap(request, env, Number(scrapMatch[1]));
  if (pathname === '/api/reports' && method === 'POST') return handleCreateReport(request, env);
  if (pathname === '/api/contact' && method === 'POST') return handleCreateInquiry(request, env);
  if (pathname === '/api/search/log' && method === 'POST') return handleSearchLog(request, env);
  if (pathname === '/api/search/popular' && method === 'GET') return handlePopularKeywords(env);
  if (pathname === '/api/genres' && method === 'GET') return handleGenres(env);
  if (pathname === '/api/collections' && method === 'GET') return handleCollections(url, env);
  if (pathname === '/api/admin/reports' && method === 'GET') return handleAdminListReports(request, env, url);
  const adminReportMatch = pathname.match(/^\/api\/admin\/reports\/(\d+)$/);
  if (adminReportMatch && method === 'PATCH') return handleAdminUpdateReport(request, env, Number(adminReportMatch[1]));
  if (pathname === '/api/admin/inquiries' && method === 'GET') return handleAdminListInquiries(request, env);
  const adminInqMatch = pathname.match(/^\/api\/admin\/inquiries\/(\d+)$/);
  if (adminInqMatch && method === 'PATCH') return handleAdminAnswerInquiry(request, env, Number(adminInqMatch[1]));
  if (pathname === '/api/admin/logs' && method === 'GET') return handleAdminLogs(request, env);
  if (pathname === '/api/admin/banned-words' && method === 'GET') return handleAdminListBannedWords(request, env);
  if (pathname === '/api/admin/banned-words' && method === 'POST') return handleAdminAddBannedWord(request, env);
  const adminBwMatch = pathname.match(/^\/api\/admin\/banned-words\/(\d+)$/);
  if (adminBwMatch && method === 'DELETE') return handleAdminDeleteBannedWord(request, env, Number(adminBwMatch[1]));

  // --- Artists ---
  if (pathname === '/api/artists' && method === 'GET') return handleListArtists(url, env);
  const artistMatch = pathname.match(/^\/api\/artists\/([a-zA-Z0-9_-]{1,80})$/);
  if (artistMatch && method === 'GET') return handleGetArtist(env, artistMatch[1]);

  // --- Posts / Songs ---
  if (pathname === '/api/posts' && method === 'GET') return handleListPosts(request, env, url);
  if (pathname === '/api/posts' && method === 'POST') return handleCreatePost(request, env);

  const postPlayMatch = pathname.match(/^\/api\/posts\/(\d+)\/play$/);
  if (postPlayMatch && method === 'POST') return handleRecordPlay(request, env, Number(postPlayMatch[1]));

  const postCommentMatch = pathname.match(/^\/api\/posts\/(\d+)\/comments$/);
  if (postCommentMatch && method === 'POST') return handleCreateComment(request, env, Number(postCommentMatch[1]));

  const postStatusMatch = pathname.match(/^\/api\/posts\/(\d+)\/status$/);
  if (postStatusMatch && method === 'PATCH') return handleAdminUpdatePostStatus(request, env, Number(postStatusMatch[1]));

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
  if (pathname === '/api/admin/dashboard' && method === 'GET') return handleAdminDashboard(request, env);
  if (pathname === '/api/admin/settings' && method === 'GET') return handleAdminGetSettings(request, env);
  if (pathname === '/api/admin/settings' && method === 'PUT') return handleAdminUpdateSettings(request, env);
  if (pathname === '/api/admin/boards' && method === 'POST') return handleAdminCreateBoard(request, env);
  const adminBoardMatch = pathname.match(/^\/api\/admin\/boards\/([a-z0-9-]{2,40})$/);
  if (adminBoardMatch) {
    if (method === 'PATCH') return handleAdminUpdateBoard(request, env, adminBoardMatch[1]);
    if (method === 'DELETE') return handleAdminDeleteBoard(request, env, adminBoardMatch[1]);
  }
  if (pathname === '/api/admin/posts' && method === 'GET') return handleAdminListPosts(request, env, url);
  if (pathname === '/api/admin/eras' && method === 'POST') return handleAdminCreateEra(request, env);
  const adminEraMatch = pathname.match(/^\/api\/admin\/eras\/(\d+)$/);
  if (adminEraMatch) {
    if (method === 'PUT') return handleAdminUpdateEra(request, env, Number(adminEraMatch[1]));
    if (method === 'DELETE') return handleAdminDeleteEra(request, env, Number(adminEraMatch[1]));
  }
  const adminArtistDelMatch = pathname.match(/^\/api\/admin\/artists\/([a-z0-9-]{2,60})$/);
  if (adminArtistDelMatch && method === 'DELETE') return handleAdminDeleteArtist(request, env, adminArtistDelMatch[1]);
  if (pathname === '/api/admin/members' && method === 'GET') return handleAdminListMembers(request, env, url);
  const adminMemberMatch = pathname.match(/^\/api\/admin\/members\/([a-zA-Z0-9_-]{3,20})$/);
  if (adminMemberMatch && method === 'PATCH') return handleAdminUpdateMember(request, env, adminMemberMatch[1]);
  // v4.9: 관리자 회원 잠금 해제 · 1회용 재설정 링크 · 회원 신고 관리 · 마이그레이션 확인
  const adminMemberUnlockMatch = pathname.match(/^\/api\/admin\/members\/([a-zA-Z0-9_-]{3,20})\/unlock$/);
  if (adminMemberUnlockMatch && method === 'POST') return handleAdminUnlockMember(request, env, adminMemberUnlockMatch[1]);
  const adminMemberResetMatch = pathname.match(/^\/api\/admin\/members\/([a-zA-Z0-9_-]{3,20})\/reset-link$/);
  if (adminMemberResetMatch && method === 'POST') return handleAdminIssueResetLink(request, env, adminMemberResetMatch[1], url);
  if (pathname === '/api/admin/member-reports' && method === 'GET') return handleAdminListMemberReports(request, env, url);
  const adminMrMatch = pathname.match(/^\/api\/admin\/member-reports\/(\d+)$/);
  if (adminMrMatch && method === 'PATCH') return handleAdminUpdateMemberReport(request, env, Number(adminMrMatch[1]));
  if (pathname === '/api/admin/migrate' && method === 'POST') return handleAdminMigrate(request, env);
  // v5.1: 관리자 5종 업그레이드 — 게시판·메뉴 / 외부 키·광고 / 통계 / 배너·팝업 / 보안·백업 / 장비샵
  if (pathname === '/api/admin/boards' && method === 'GET') return handleAdminListBoards(request, env);
  if (pathname === '/api/admin/integrations' && method === 'GET') return handleAdminIntegrations(request, env, url);
  if (pathname === '/api/admin/analytics' && method === 'GET') return handleAdminAnalytics(request, env);
  if (pathname === '/api/admin/banners' && method === 'GET') return handleAdminListBanners(request, env);
  if (pathname === '/api/admin/banners' && method === 'POST') return handleAdminCreateBanner(request, env);
  const adminBannerMatch = pathname.match(/^\/api\/admin\/banners\/(\d+)$/);
  if (adminBannerMatch) {
    if (method === 'PATCH') return handleAdminUpdateBanner(request, env, Number(adminBannerMatch[1]));
    if (method === 'DELETE') return handleAdminDeleteBanner(request, env, Number(adminBannerMatch[1]));
  }
  if (pathname === '/api/admin/blocked-ips' && method === 'GET') return handleAdminListBlockedIps(request, env);
  if (pathname === '/api/admin/blocked-ips' && method === 'POST') return handleAdminAddBlockedIp(request, env);
  const adminBlockedIpMatch = pathname.match(/^\/api\/admin\/blocked-ips\/(\d+)$/);
  if (adminBlockedIpMatch && method === 'DELETE') return handleAdminDeleteBlockedIp(request, env, Number(adminBlockedIpMatch[1]));
  if (pathname === '/api/admin/shop' && method === 'GET') return handleAdminListShop(request, env);
  if (pathname === '/api/admin/shop' && method === 'POST') return handleAdminCreateShopItem(request, env);
  const adminShopMatch = pathname.match(/^\/api\/admin\/shop\/(\d+)$/);
  if (adminShopMatch) {
    if (method === 'PATCH') return handleAdminUpdateShopItem(request, env, Number(adminShopMatch[1]));
    if (method === 'DELETE') return handleAdminDeleteShopItem(request, env, Number(adminShopMatch[1]));
  }
  if (pathname === '/api/admin/backup' && method === 'GET') return handleAdminBackup(request, env);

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
    'Disallow: /messages',
    'Disallow: /reset-password',
    'Disallow: /member/',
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
  const staticPaths = ['/', '/charts', '/artists', '/genres', '/eras', '/collections', '/discover', '/search', '/shop', '/sitemap', '/board/news', '/board/new-releases', '/board/history', '/board/guide', '/board/community', '/about', '/privacy', '/terms', '/contact'];

  const [{ results: posts }, { results: artists }] = await Promise.all([
    env.DB.prepare("SELECT wr_id, bo_table, created_at FROM posts WHERE status = 'active' AND wr_status = 'published' ORDER BY wr_id DESC LIMIT 500").all(),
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
  let title = 'OMP - Open Music Platform — 글로벌 음악 디렉토리 · 차트 · 매거진';
  let desc = '전 세계 명곡과 아티스트를 장르·시대·국가·테마로 탐색하고 YouTube 임베드와 오리지널 곡 이야기로 즐기는 음악 포털입니다.';
  let ogType = 'website';
  let ogImage = 'https://i.ytimg.com/vi/xEeFrLSkMm8/hqdefault.jpg';
  const canonical = origin + pathname;

  let jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'OMP - Open Music Platform',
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
      title = `${post.wr_subject} — ${post.wr_artist || 'OMP'} | 곡 이야기 · 감상 포인트`;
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
      title = `${artist.name_ko} (${artist.name_en}) — 아티스트관 | OMP`;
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
    title = '차트관 (TOP 200 · 장르별 · 시대별 · 뮤직비디오) | OMP';
  } else if (pathname === '/genres') {
    title = '장르관 — 장르별 음악 탐색 | OMP';
    desc = 'Pop, K-Pop, Rock, R&B / Soul, Jazz, Classical, Latin, Electronic / Dance, Soundtrack / Instrumental, World 등 글로벌 표준 장르별 명곡을 한눈에 탐색합니다.';
  } else if (pathname === '/collections') {
    title = '컬렉션 — 분위기·상황·목적별 추천 선곡 | OMP';
    desc = '드라이브, 감성 발라드, 집중·휴식, 신나는 댄스, 레트로 감성, 댄스스포츠 연습곡, 카페·재즈, 시대를 넘는 입문 명곡을 분위기와 상황에 맞게 골라 듣습니다.';
  } else if (pathname === '/search') {
    const q = (url.searchParams.get('q') || '').trim();
    title = q ? `"${q.slice(0, 40)}" 검색 결과 | OMP` : '통합 검색 | OMP';
  } else if (pathname === '/artists') {
    title = '아티스트관 — 글로벌 아티스트 디렉토리 | OMP';
    desc = 'ㄱ~ㅎ · A~Z 색인과 검색으로 전 세계 아티스트를 찾고 대표곡과 소개를 한눈에 봅니다.';
  } else if (pathname === '/discover') {
    title = '발견 — 추천 · 인기 · 태그 · 논스톱 모음 | OMP';
    desc = '에디터 추천, 인기 급상승, 태그, 1시간 논스톱 모음, 최근 들은 곡까지 새로운 음악을 만나는 곳입니다.';
  } else if (pathname === '/messages') {
    title = '쪽지함 · 1:1 채팅 | OMP';
  } else if (pathname === '/login') {
    title = '로그인 · 회원가입 | OMP';
  } else if (pathname === '/register') {
    title = '회원가입 | OMP';
  } else if (pathname === '/reset-password') {
    title = '비밀번호 재설정 | OMP';
  } else if (pathname.startsWith('/member/')) {
    title = '회원 프로필 · 게시글 | OMP';
  } else if (pathname === '/write') {
    title = '곡 · 글 등록 | OMP';
  } else if (pathname === '/my-music') {
    title = '내 음악 — 맞춤 추천 · 최근 들은 곡 · 좋아한 음악 | OMP';
  } else if (pathname === '/admin') {
    title = '관리자 센터 | OMP';
  } else if (pathname === '/shop') {
    title = '음악 장비 추천샵 — 헤드폰·스피커·턴테이블·마이크 | OMP';
    desc = 'OMP가 고른 음악 장비 8종 — 무선 헤드폰, 블루투스 스피커, LP 턴테이블·CD 플레이어, USB 마이크를 쿠팡 링크로 만나보세요. (쿠팡 파트너스 활동의 일환으로 수수료를 제공받습니다)';
  } else if (pathname === '/account') {
    title = '내 계정 | OMP';
  } else if (pathname === '/eras') {
    title = '시대관 & 연도별 스토리 아카이브 | OMP';
  } else if (pathname === '/sitemap') {
    title = '사이트맵 | OMP';
    desc = 'OMP(Open Music Platform)의 주요 메뉴와 게시판을 한눈에 정리한 사이트맵입니다.';
  } else if (pathname === '/about' || pathname === '/privacy' || pathname === '/terms' || pathname === '/contact') {
    const infoTitles = { '/about': '사이트 소개', '/privacy': '개인정보처리방침', '/terms': '이용약관', '/contact': '문의하기' };
    title = `${infoTitles[pathname]} | OMP`;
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
    `<meta property="og:site_name" content="OMP - Open Music Platform" />`,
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
      `SELECT m.mb_id, m.mb_name, m.mb_nick, m.mb_email, m.mb_level, m.mb_point, m.mb_status, m.mb_icon, m.mb_last_login, m.created_at, s.expires_at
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

// v4.9: 멱등 포인트 지급 — (mb_id, ref_type, ref_id) 유니크 인덱스로 같은 이유의 중복 지급을 막는다
async function addPointsOnce(env, mbId, point, content, refType, refId) {
  try {
    const res = await env.DB.prepare(
      'INSERT OR IGNORE INTO point_logs (mb_id, po_point, po_content, ref_type, ref_id) VALUES (?, ?, ?, ?, ?)'
    ).bind(String(mbId), point, content, String(refType || ''), String(refId || '')).run();
    if (res?.meta?.changes > 0) {
      await env.DB.prepare('UPDATE members SET mb_point = mb_point + ? WHERE mb_id = ?').bind(point, mbId).run();
      return true;
    }
  } catch (e) { console.error('addPointsOnce:', e); }
  return false;
}

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(str)));
  return bytesToHex(new Uint8Array(buf));
}

function maskUsername(id) {
  const s = String(id || '');
  if (s.length <= 1) return '***';
  if (s.length <= 2) return s.slice(0, 1) + '***';
  const keep = s.length <= 4 ? 2 : Math.min(3, Math.max(2, Math.floor(s.length / 2)));
  return s.slice(0, keep) + '***';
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

// =====================================================================
// v5.0: 회원가입 봇 방지 — 허니팟 · 제출 속도 제한 · IP 시간당 제한 · Turnstile(선택)
// =====================================================================
function clientIp(request) {
  const h = request.headers;
  const ip = (h.get('CF-Connecting-IP') || h.get('X-Forwarded-For') || h.get('X-Real-IP') || '').split(',')[0].trim();
  return ip || 'unknown';
}

async function recordSignupAttempt(env, ip, mbId, outcome, detail) {
  try {
    await env.DB.prepare('INSERT INTO signup_attempts (ip, mb_id, outcome, detail) VALUES (?, ?, ?, ?)')
      .bind(String(ip || 'unknown'), String(mbId || '').slice(0, 40), String(outcome || '').slice(0, 20), String(detail || '').slice(0, 120))
      .run();
  } catch (e) { console.error('recordSignupAttempt:', e); }
}

async function verifyTurnstile(env, token, ip) {
  const secret = String(env.TURNSTILE_SECRET_KEY || '').trim();
  if (!secret) return { ok: true, skipped: true }; // 미설정 시 허니팟+속도제한으로 기본 방어
  if (!token) return { ok: false, skipped: false, reason: 'missing_token' };
  try {
    const form = new URLSearchParams({ secret, response: String(token) });
    if (ip && ip !== 'unknown') form.set('remoteip', ip);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const data = await res.json().catch(() => ({}));
    return { ok: Boolean(data && data.success), skipped: false, reason: data?.success ? '' : (data?.['error-codes'] || []).join(',') };
  } catch (e) {
    console.error('turnstile verify error:', e);
    return { ok: false, skipped: false, reason: 'verify_error' };
  }
}

// 허니팟 필드 이름 — 화면에는 보이지 않지만 봇이 자동으로 채우는 입력칸
const SIGNUP_HONEYPOT_FIELD = 'hp_field';
const SIGNUP_MIN_ELAPSED_MS = 2000; // 폼이 표시된 뒤 최소 2초
const SIGNUP_MAX_ELAPSED_MS = 2 * 60 * 60 * 1000; // 2시간이 지난 양식은 만료
const SIGNUP_IP_MAX_PER_HOUR = 3; // IP당 시간당 가입 성공 상한
const SIGNUP_IP_MAX_ATTEMPTS = 15; // IP당 시간당 전체 시도 상한

async function handleRegister(request, env) {
  const body = await readJsonBody(request);
  if (!body) return json({ error: '잘못된 요청 형식입니다.' }, 400);
  const ip = clientIp(request);
  const blkIp = await blockIfBlockedIp(request, env, 'register');
  if (blkIp) return blkIp;
  const mb_id = String(body.mb_id || '').trim();
  const mb_password = String(body.mb_password || '');
  const mb_name = String(body.mb_name || '').trim();
  const mb_nick = String(body.mb_nick || '').trim();
  const mb_email = String(body.mb_email || '').trim().toLowerCase();

  // ① 허니팟 숨김 필드 — 봇이 채웠다면 즉시 거절
  const honeypot = String(body[SIGNUP_HONEYPOT_FIELD] ?? '').trim();
  if (honeypot) {
    await recordSignupAttempt(env, ip, mb_id, 'blocked', 'honeypot');
    await logAudit(env, mb_id.slice(0, 20), 'signup_blocked', `honeypot ip=${ip}`);
    return json({ error: '가입 요청이 자동 방지 필터에 의해 차단되었습니다. 사람이 직접 가입 양식을 다시 작성해 주세요.' }, 400);
  }

  // ② 제출 속도 제한 — 폼 렌더 후 2초 미만 초고속 제출 거절(너무 오래된 양식도 거절)
  const elapsed = Number(body.form_elapsed_ms);
  if (!Number.isFinite(elapsed) || elapsed < SIGNUP_MIN_ELAPSED_MS) {
    await recordSignupAttempt(env, ip, mb_id, 'blocked', 'too_fast');
    await logAudit(env, mb_id.slice(0, 20), 'signup_blocked', `too_fast(${Number.isFinite(elapsed) ? Math.round(elapsed) : 'na'}ms) ip=${ip}`);
    return json({ error: '제출이 너무 빨라 차단되었습니다. 잠시 후 다시 시도해 주세요.' }, 400);
  }
  if (elapsed > SIGNUP_MAX_ELAPSED_MS) {
    await recordSignupAttempt(env, ip, mb_id, 'blocked', 'stale_form');
    return json({ error: '가입 양식이 오래되었습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요.' }, 400);
  }

  // ②-b IP당 시간당 가입 제한
  let rate = null;
  try {
    rate = await env.DB.prepare(
      "SELECT SUM(CASE WHEN outcome = 'ok' THEN 1 ELSE 0 END) AS ok_cnt, COUNT(*) AS total FROM signup_attempts WHERE ip = ? AND created_at >= datetime('now', '-1 hour')"
    ).bind(ip).first();
  } catch (e) { console.error('signup rate:', e); }
  if ((Number(rate?.ok_cnt) || 0) >= SIGNUP_IP_MAX_PER_HOUR || (Number(rate?.total) || 0) >= SIGNUP_IP_MAX_ATTEMPTS) {
    await recordSignupAttempt(env, ip, mb_id, 'blocked', 'ip_limit');
    await logAudit(env, mb_id.slice(0, 20), 'signup_blocked', `ip_limit ip=${ip}`);
    return json({ error: '같은 네트워크에서 짧은 시간에 가입 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' }, 429);
  }

  // ③ Cloudflare Turnstile — 키가 설정된 경우에만 자동 검증(미설정 시 통과)
  const turnstile = await verifyTurnstile(env, String(body.turnstile_token || ''), ip);
  if (!turnstile.ok) {
    await recordSignupAttempt(env, ip, mb_id, 'blocked', 'turnstile');
    await logAudit(env, mb_id.slice(0, 20), 'signup_blocked', `turnstile(${turnstile.reason || ''}) ip=${ip}`);
    return json({ error: '자동 가입 방지 인증(Turnstile)을 통과하지 못했습니다. 인증을 다시 완료해 주세요.' }, 400);
  }

  if (!/^[a-zA-Z0-9_-]{3,20}$/.test(mb_id)) {
    await recordSignupAttempt(env, ip, mb_id, 'fail', 'bad_id');
    return json({ error: '아이디는 영문, 숫자, _, - 만 사용하여 3~20자로 입력하세요.' }, 400);
  }
  if (mb_password.length < 8) {
    await recordSignupAttempt(env, ip, mb_id, 'fail', 'bad_pw');
    return json({ error: '비밀번호는 8자 이상으로 입력하세요.' }, 400);
  }
  if (mb_name.length < 2 || mb_nick.length < 2) {
    await recordSignupAttempt(env, ip, mb_id, 'fail', 'bad_name');
    return json({ error: '이름과 닉네임을 2자 이상 입력하세요.' }, 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mb_email)) {
    await recordSignupAttempt(env, ip, mb_id, 'fail', 'bad_email');
    return json({ error: '올바른 이메일 주소를 입력하세요.' }, 400);
  }

  const dup = await env.DB
    .prepare('SELECT mb_id, mb_nick, mb_email FROM members WHERE mb_id = ? OR mb_nick = ? OR mb_email = ?')
    .bind(mb_id, mb_nick, mb_email)
    .first();
  if (dup) {
    await recordSignupAttempt(env, ip, mb_id, 'fail', 'duplicate');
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
  await recordSignupAttempt(env, ip, mb_id, 'ok', 'password');
  await logAudit(env, mb_id, 'signup_ok', `password ip=${ip}`);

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
    return json({ error: `로그인 실패가 누적되어 ${LOGIN_LOCK_MINUTES}분간 잠겼습니다. 비밀번호를 잊었다면 ‘비밀번호 찾기’ 또는 관리자 잠금 해제를 이용하세요.` }, 429);
  }

  const member = await env.DB
    .prepare('SELECT mb_id, mb_password, mb_name, mb_nick, mb_email, mb_level, mb_point, mb_status, mb_icon FROM members WHERE mb_id = ?')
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
  try { await env.DB.prepare("UPDATE members SET mb_last_login = datetime('now') WHERE mb_id = ?").bind(member.mb_id).run(); } catch (e) {}
  // v4.9: 하루 1회(KST) 출석 포인트 +10P (멱등)
  const attended = await addPointsOnce(env, member.mb_id, POINT_LOGIN_DAILY, '출석 체크 (하루 첫 로그인)', 'attendance', kstDateKey());

  const { mb_password: _, ...safeUser } = member;
  safeUser.mb_point = Number(member.mb_point || 0) + (attended ? POINT_LOGIN_DAILY : 0);
  safeUser.mb_last_login = new Date().toISOString();
  return json({ user: safeUser, daily_attendance: attended ? POINT_LOGIN_DAILY : 0 }, 200, { 'Set-Cookie': buildSessionCookie(token, maxAge) });
}

// =====================================================================
// v5.0: 소셜 로그인 / 자동 회원가입 (OAuth 2.0 — 카카오 · 네이버 · 구글 · 페이스북)
//   · 환경변수(Client ID/Secret)가 설정된 provider 만 실제 OAuth 동작
//   · 미설정 provider 는 /login?oauth_error=not_configured 로 안내(에러/500 금지)
//   · Redirect URI: https://<도메인>/api/auth/oauth/<provider>/callback
// =====================================================================
const OAUTH_PROVIDERS = ['kakao', 'naver', 'google', 'facebook'];
const OAUTH_LABELS = { kakao: '카카오', naver: '네이버', google: '구글', facebook: '페이스북' };
const OAUTH_STATE_COOKIE = 'mp_oauth_state';
const OAUTH_NEXT_COOKIE = 'mp_oauth_next';
const OAUTH_ENV_KEYS = {
  kakao: ['KAKAO_CLIENT_ID', 'KAKAO_CLIENT_SECRET'],
  naver: ['NAVER_CLIENT_ID', 'NAVER_CLIENT_SECRET'],
  google: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
  facebook: ['FACEBOOK_CLIENT_ID', 'FACEBOOK_CLIENT_SECRET'],
};
const OAUTH_NOT_CONFIGURED_MSG = '관리자 소셜 로그인 키 연동 전 — 곧 열려요';

function oauthCreds(env, provider) {
  const [idKey, secretKey] = OAUTH_ENV_KEYS[provider] || ['', ''];
  return {
    clientId: idKey ? String(env[idKey] || '').trim() : '',
    clientSecret: secretKey ? String(env[secretKey] || '').trim() : '',
  };
}
function isOAuthConfigured(env, provider) {
  if (!OAUTH_PROVIDERS.includes(provider)) return false;
  const { clientId, clientSecret } = oauthCreds(env, provider);
  if (!clientId) return false;
  if (provider === 'kakao') return true; // 카카오 REST API 키는 Client Secret 없이도 동작(설정 시 함께 전송)
  return Boolean(clientSecret);
}
function oauthRedirectUri(url, provider) {
  return `${url.origin}/api/auth/oauth/${provider}/callback`;
}
function oauthCookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/api/auth/oauth; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
function oauthFailUrl(url, provider, code) {
  return `${url.origin}/login?oauth_error=${encodeURIComponent(code)}&provider=${encodeURIComponent(provider)}`;
}

async function handleOAuthStart(request, env, url, provider) {
  try {
    if (!isOAuthConfigured(env, provider)) {
      return Response.redirect(oauthFailUrl(url, provider, 'not_configured'), 302);
    }
    const { clientId } = oauthCreds(env, provider);
    const redirectUri = oauthRedirectUri(url, provider);
    const state = generateSessionToken().slice(0, 32);
    const nextRaw = String(url.searchParams.get('next') || '/').trim();
    const next = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw.slice(0, 200) : '/';
    let authorizeUrl = '';
    if (provider === 'kakao') {
      authorizeUrl = `https://kauth.kakao.com/oauth/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}`;
    } else if (provider === 'naver') {
      authorizeUrl = `https://nid.naver.com/oauth2.0/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}`;
    } else if (provider === 'google') {
      authorizeUrl = `https://accounts.google.com/o/oauth2/v2/auth?response_type=code&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent('openid email profile')}&state=${state}&prompt=select_account`;
    } else if (provider === 'facebook') {
      authorizeUrl = `https://www.facebook.com/v19.0/dialog/oauth?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}&response_type=code&scope=${encodeURIComponent('email,public_profile')}`;
    }
    const headers = new Headers({ Location: authorizeUrl, 'Cache-Control': 'no-store' });
    headers.append('Set-Cookie', oauthCookie(OAUTH_STATE_COOKIE, state, 600));
    headers.append('Set-Cookie', oauthCookie(OAUTH_NEXT_COOKIE, next, 600));
    return new Response(null, { status: 302, headers });
  } catch (e) {
    console.error('oauth start error:', e);
    return Response.redirect(oauthFailUrl(url, provider, 'error'), 302);
  }
}

async function oauthFetchJson(target, options) {
  const res = await fetch(target, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`oauth http ${res.status}: ${JSON.stringify(data).slice(0, 200)}`);
  return data;
}

async function handleOAuthCallback(request, env, url, provider) {
  try {
    if (!isOAuthConfigured(env, provider)) return Response.redirect(oauthFailUrl(url, provider, 'not_configured'), 302);
    const q = url.searchParams;
    if (q.get('error')) return Response.redirect(oauthFailUrl(url, provider, 'denied'), 302);
    const code = String(q.get('code') || '').trim();
    const state = String(q.get('state') || '').trim();
    const cookies = parseCookies(request.headers.get('Cookie'));
    if (!code || !state || !cookies[OAUTH_STATE_COOKIE] || cookies[OAUTH_STATE_COOKIE] !== state) {
      return Response.redirect(oauthFailUrl(url, provider, 'state'), 302);
    }
    const nextRaw = String(cookies[OAUTH_NEXT_COOKIE] || '/');
    const next = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw.slice(0, 200) : '/';

    const { clientId, clientSecret } = oauthCreds(env, provider);
    const redirectUri = oauthRedirectUri(url, provider);
    let profile = null;

    if (provider === 'kakao') {
      const form = new URLSearchParams({ grant_type: 'authorization_code', client_id: clientId, redirect_uri: redirectUri, code });
      if (clientSecret) form.set('client_secret', clientSecret);
      const tokenData = await oauthFetchJson('https://kauth.kakao.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' }, body: form.toString() });
      const me = await oauthFetchJson('https://kapi.kakao.com/v2/user/me', { headers: { Authorization: `Bearer ${tokenData.access_token}` } });
      const acc = me.kakao_account || {};
      const kNick = String(acc.profile?.nickname || me.properties?.nickname || '').trim();
      profile = { uid: String(me.id || ''), email: String(acc.email || '').trim().toLowerCase(), nick: kNick, name: String(acc.name || kNick).trim() };
    } else if (provider === 'naver') {
      const form = new URLSearchParams({ grant_type: 'authorization_code', client_id: clientId, client_secret: clientSecret, code, state });
      const tokenData = await oauthFetchJson('https://nid.naver.com/oauth2.0/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form.toString() });
      if (!tokenData.access_token) throw new Error('naver token missing');
      const me = await oauthFetchJson('https://openapi.naver.com/v1/nid/me', { headers: { Authorization: `Bearer ${tokenData.access_token}` } });
      const p = me.response || {};
      profile = { uid: String(p.id || ''), email: String(p.email || '').trim().toLowerCase(), nick: String(p.nickname || p.name || '').trim(), name: String(p.name || p.nickname || '').trim() };
    } else if (provider === 'google') {
      const form = new URLSearchParams({ grant_type: 'authorization_code', client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, code });
      const tokenData = await oauthFetchJson('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form.toString() });
      const me = await oauthFetchJson('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${tokenData.access_token}` } });
      profile = { uid: String(me.sub || ''), email: String(me.email || '').trim().toLowerCase(), nick: String(me.nickname || me.name || '').trim(), name: String(me.name || me.nickname || '').trim() };
    } else if (provider === 'facebook') {
      const tq = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, client_secret: clientSecret, code });
      const tokenData = await oauthFetchJson(`https://graph.facebook.com/v19.0/oauth/access_token?${tq.toString()}`);
      const me = await oauthFetchJson(`https://graph.facebook.com/v19.0/me?fields=${encodeURIComponent('id,name,email')}&access_token=${encodeURIComponent(tokenData.access_token || '')}`);
      profile = { uid: String(me.id || ''), email: String(me.email || '').trim().toLowerCase(), nick: String(me.name || '').trim(), name: String(me.name || '').trim() };
    }

    if (!profile || !profile.uid) return Response.redirect(oauthFailUrl(url, provider, 'profile'), 302);

    const member = await findOrCreateOAuthMember(env, provider, profile);

    const token = generateSessionToken();
    const maxAge = SESSION_DAYS * 86400;
    const expiresAt = new Date(Date.now() + maxAge * 1000).toISOString();
    await env.DB.prepare('INSERT INTO sessions (token, mb_id, expires_at) VALUES (?, ?, ?)').bind(token, member.mb_id, expiresAt).run();
    try { await env.DB.prepare("UPDATE members SET mb_last_login = datetime('now') WHERE mb_id = ?").bind(member.mb_id).run(); } catch (e) {}
    await addPointsOnce(env, member.mb_id, POINT_LOGIN_DAILY, '출석 체크 (하루 첫 로그인)', 'attendance', kstDateKey());
    await logAudit(env, member.mb_id, 'oauth_login', `${provider} 소셜 로그인`);

    const headers = new Headers({ Location: `${url.origin}${next}`, 'Cache-Control': 'no-store' });
    headers.append('Set-Cookie', buildSessionCookie(token, maxAge));
    headers.append('Set-Cookie', oauthCookie(OAUTH_STATE_COOKIE, '', 0));
    headers.append('Set-Cookie', oauthCookie(OAUTH_NEXT_COOKIE, '', 0));
    return new Response(null, { status: 302, headers });
  } catch (e) {
    console.error('oauth callback error:', provider, e);
    const msg = String((e && e.message) || '');
    const code = msg === 'inactive' ? 'inactive' : 'exchange';
    return Response.redirect(oauthFailUrl(url, provider, code), 302);
  }
}

async function findOrCreateOAuthMember(env, provider, profile) {
  const link = await env.DB.prepare('SELECT mb_id FROM member_oauth WHERE provider = ? AND provider_uid = ?').bind(provider, String(profile.uid)).first();
  let mbId = link?.mb_id || '';
  if (!mbId) {
    let existing = null;
    if (profile.email) existing = await env.DB.prepare('SELECT mb_id FROM members WHERE lower(mb_email) = ?').bind(profile.email).first();
    if (existing) {
      mbId = existing.mb_id; // 같은 이메일 계정이 있으면 자동 연결
    } else {
      // 자동 회원가입 — 소셜 프로필에서 아이디·닉네임·이메일을 만든다
      const uidKey = String(profile.uid).replace(/[^a-zA-Z0-9]/g, '') || 'user';
      const tail = uidKey.slice(-10) || 'user';
      let baseId = `${provider}_${tail}`.slice(0, 20);
      if (baseId.length < 3) baseId = `${provider}_${tail}`.padEnd(6, '0');
      mbId = baseId;
      for (let i = 0; i < 20; i++) {
        const hit = await env.DB.prepare('SELECT mb_id FROM members WHERE mb_id = ?').bind(mbId).first();
        if (!hit) break;
        const suffix = String(i + 2);
        mbId = `${baseId.slice(0, 20 - suffix.length)}${suffix}`;
      }
      const cleanNick = String(profile.nick || '').replace(/[\u0000-\u001f<>]/g, '').trim();
      const nickBase = cleanNick.length >= 2 ? cleanNick.slice(0, 16) : `${OAUTH_LABELS[provider] || provider}회원`;
      let nick = nickBase;
      for (let i = 0; i < 20; i++) {
        const hit = await env.DB.prepare('SELECT mb_id FROM members WHERE mb_nick = ?').bind(nick).first();
        if (!hit) break;
        const suffix = String(Math.floor(100 + Math.random() * 900));
        nick = `${nickBase.slice(0, 16 - suffix.length)}${suffix}`;
      }
      let email = profile.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email) ? profile.email : `${provider}_${tail}@social.omp.kr`;
      const emailHit = await env.DB.prepare('SELECT mb_id FROM members WHERE lower(mb_email) = ?').bind(email.toLowerCase()).first();
      if (emailHit && emailHit.mb_id !== mbId) {
        mbId = emailHit.mb_id; // 이메일이 이미 다른 계정에 있으면 그 계정에 연결
      } else {
        const cleanName = String(profile.name || cleanNick || nick).replace(/[\u0000-\u001f<>]/g, '').trim();
        const name = cleanName.length >= 2 ? cleanName.slice(0, 30) : nick.slice(0, 30);
        const pwHash = await hashPassword(generateSessionToken()); // 소셜 전용: 아무도 모르는 임의 비밀번호 해시
        await env.DB.batch([
          env.DB.prepare("INSERT INTO members (mb_id, mb_password, mb_name, mb_nick, mb_email, mb_level, mb_point, mb_status) VALUES (?, ?, ?, ?, ?, 1, ?, 'active')").bind(mbId, pwHash, name, nick, email.toLowerCase(), POINT_REGISTER),
          env.DB.prepare('INSERT INTO point_logs (mb_id, po_point, po_content) VALUES (?, ?, ?)').bind(mbId, POINT_REGISTER, `회원가입 축하 포인트 (${OAUTH_LABELS[provider] || provider} 소셜 로그인)`),
        ]);
        await logAudit(env, mbId, 'oauth_register', `${provider} 소셜 자동 회원가입`);
      }
    }
    await env.DB.prepare('INSERT OR IGNORE INTO member_oauth (provider, provider_uid, mb_id, email, nick) VALUES (?, ?, ?, ?, ?)')
      .bind(provider, String(profile.uid), mbId, String(profile.email || ''), String(profile.nick || '')).run();
  }
  const member = await env.DB.prepare('SELECT mb_id, mb_name, mb_nick, mb_email, mb_level, mb_point, mb_status, mb_icon FROM members WHERE mb_id = ?').bind(mbId).first();
  if (!member) throw new Error('member_missing');
  if (member.mb_status !== 'active') throw new Error('inactive');
  try {
    await env.DB.prepare("UPDATE member_oauth SET last_login_at = datetime('now'), email = ?, nick = ? WHERE provider = ? AND provider_uid = ?")
      .bind(String(profile.email || ''), String(profile.nick || ''), provider, String(profile.uid)).run();
  } catch (e) {}
  return member;
}

async function handleLogout(request, env) {
  const token = parseCookies(request.headers.get('Cookie'))[SESSION_COOKIE];
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
  return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie() });
}

async function handleMe(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ user: null, point_logs: [], points_guide: POINTS_GUIDE, icons: MEMBER_ICONS });
  const { results: point_logs } = await env.DB
    .prepare('SELECT po_id, po_point, po_content, ref_type, ref_id, created_at FROM point_logs WHERE mb_id = ? ORDER BY po_id DESC LIMIT 50')
    .bind(auth.user.mb_id)
    .all();
  return json({ user: auth.user, point_logs: point_logs || [], points_guide: POINTS_GUIDE, icons: MEMBER_ICONS, version: APP_VERSION });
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
// v4.9: 아이디 찾기 · 비밀번호 재설정 (1회용 30분 토큰)
// =====================================================================

async function handleFindId(request, env) {
  const body = await readJsonBody(request);
  const email = String(body?.email || '').trim().toLowerCase();
  const nick = String(body?.mb_nick || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: '올바른 이메일 주소를 입력하세요.' }, 400);
  let row;
  if (nick) {
    row = await env.DB.prepare("SELECT mb_id, mb_nick FROM members WHERE lower(mb_email) = ? AND mb_nick = ? AND mb_status != 'withdrawn' LIMIT 1").bind(email, nick).first();
  } else {
    row = await env.DB.prepare("SELECT mb_id, mb_nick FROM members WHERE lower(mb_email) = ? AND mb_status != 'withdrawn' LIMIT 1").bind(email).first();
  }
  if (!row) {
    return json({ ok: true, found: false, message: '입력한 정보와 일치하는 계정을 찾을 수 없습니다.' });
  }
  return json({ ok: true, found: true, mb_id_masked: maskUsername(row.mb_id), message: `가입된 아이디는 ${maskUsername(row.mb_id)} 입니다.` });
}

async function handleRequestReset(request, env, url) {
  const body = await readJsonBody(request);
  const email = String(body?.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: '올바른 이메일 주소를 입력하세요.' }, 400);
  const emailConfigured = Boolean(env.RESEND_API_KEY);
  const notConnectedMsg = '자동 이메일 발송(Resend)이 아직 연결되지 않아 재설정 링크를 메일로 보낼 수 없습니다. 관리자에게 문의하시면 1회용 재설정 링크를 발급받을 수 있습니다.';

  const row = await env.DB.prepare("SELECT mb_id, mb_email, mb_nick FROM members WHERE lower(mb_email) = ? AND mb_status = 'active' LIMIT 1").bind(email).first();
  if (!row) {
    // 계정 존재 여부를 밖으로 드러내지 않기 위해 같은 문구로 안내한다
    return json({ ok: true, email_configured: emailConfigured, delivered: false, message: emailConfigured ? '입력하신 이메일로 가입된 계정이 있다면 재설정 링크를 보내드립니다.' : notConnectedMsg });
  }

  const raw = generateSessionToken();
  const tokenHash = await sha256Hex(raw);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_MINUTES * 60000).toISOString();
  await env.DB.batch([
    env.DB.prepare("UPDATE password_reset_tokens SET used_at = datetime('now') WHERE mb_id = ? AND used_at IS NULL").bind(row.mb_id),
    env.DB.prepare("INSERT INTO password_reset_tokens (mb_id, token_hash, expires_at, created_by) VALUES (?, ?, ?, 'self')").bind(row.mb_id, tokenHash, expiresAt),
  ]);

  if (!emailConfigured) {
    // 중요: RESEND_API_KEY 미설정 시 원문 토큰을 절대 응답으로 돌려주지 않는다 (관리자만 발급 가능)
    return json({ ok: true, email_configured: false, delivered: false, message: notConnectedMsg });
  }

  const resetUrl = `${url.origin}/reset-password?token=${raw}`;
  let delivered = false;
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.RESEND_FROM || 'OMP <noreply@omp.kr>',
        to: [row.mb_email],
        subject: '[OMP] 비밀번호 재설정 링크 안내 (30분 유효)',
        html: `<p>${escapeHtml(row.mb_nick || row.mb_id)}님, 안녕하세요. OMP(Open Music Platform)입니다.</p><p>아래 링크에서 새 비밀번호를 설정할 수 있습니다. 이 링크는 <strong>30분 동안 1회만</strong> 사용할 수 있습니다.</p><p><a href="${resetUrl}">비밀번호 재설정하기</a></p><p>본인이 요청하지 않았다면 이 메일을 무시하시면 됩니다.</p>`,
      }),
    });
    delivered = resp.ok;
  } catch (e) { console.error('resend error:', e); }
  return json({ ok: true, email_configured: true, delivered, message: delivered ? '가입하신 이메일로 비밀번호 재설정 링크를 보냈습니다. 링크는 30분 동안 한 번만 사용할 수 있습니다.' : '이메일 발송에 실패했습니다. 잠시 후 다시 시도하거나 관리자에게 문의해 주세요.' });
}

async function handleResetPassword(request, env) {
  const body = await readJsonBody(request);
  const token = String(body?.token || '').trim();
  const newPw = String(body?.new_password || '');
  if (!token || token.length < 20) return json({ error: '유효하지 않은 재설정 링크입니다.' }, 400);
  if (newPw.length < 8) return json({ error: '새 비밀번호는 8자 이상으로 입력하세요.' }, 400);
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare('SELECT prt_id, mb_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?').bind(tokenHash).first();
  if (!row || row.used_at || new Date(row.expires_at).getTime() <= Date.now()) {
    return json({ error: '만료되었거나 이미 사용한 재설정 링크입니다. 다시 요청해 주세요.' }, 400);
  }
  const member = await env.DB.prepare('SELECT mb_id, mb_status FROM members WHERE mb_id = ?').bind(row.mb_id).first();
  if (!member || member.mb_status === 'withdrawn') return json({ error: '재설정할 수 없는 계정입니다.' }, 400);
  const pwHash = await hashPassword(newPw);
  await env.DB.batch([
    env.DB.prepare('UPDATE members SET mb_password = ? WHERE mb_id = ?').bind(pwHash, row.mb_id),
    env.DB.prepare("UPDATE password_reset_tokens SET used_at = datetime('now') WHERE prt_id = ?").bind(row.prt_id),
    env.DB.prepare('DELETE FROM sessions WHERE mb_id = ?').bind(row.mb_id),
    env.DB.prepare('DELETE FROM login_attempts WHERE attempt_key = ?').bind(`id:${row.mb_id.toLowerCase()}`),
  ]);
  await logAudit(env, row.mb_id, 'password_reset', '비밀번호 재설정 (1회용 토큰)');
  return json({ ok: true, mb_id: row.mb_id, message: '비밀번호가 재설정되었습니다. 새 비밀번호로 로그인해 주세요.' });
}

// =====================================================================
// Home Aggregate, Boards, Charts, Discovery, Eras, Autocomplete
// =====================================================================

// 논스톱 모음(1h+) 판별식 — content_type='mix' 이거나 제목/태그에 논스톱·모음·1시간 포함, 또는 길이 30분(1800초) 이상
const MIX_SQL = `(COALESCE(p.content_type, 'song') = 'mix' OR p.wr_subject LIKE '%논스톱%' OR p.wr_subject LIKE '%모음%' OR p.wr_subject LIKE '%1시간%' OR p.tags LIKE '%모음%' OR p.tags LIKE '%논스톱%' OR p.tags LIKE '%1시간%' OR COALESCE(p.duration_min, 0) >= 30)`;
// 차트관(단곡 전용)에서는 이 판별식에 걸리는 모음을 제외한다
const SINGLE_SQL = `NOT ${MIX_SQL}`;

// v4.8: 뮤직비디오(MV) 탭 판별식 — 제목에 공식 뮤직비디오 표기(Official Video · Official Music Video · Official MV · M/V · [MV] · Video Oficial 등)가 있는 곡만
//   · 공식 오디오(Official Audio) · 가사 영상(Lyric) · Visualizer 는 제외
const MV_TITLE_SQL = `(p.wr_subject LIKE '%official video%' OR p.wr_subject LIKE '%official music video%' OR p.wr_subject LIKE '%official mv%' OR p.wr_subject LIKE '%official hd video%' OR p.wr_subject LIKE '%official 4k video%' OR p.wr_subject LIKE '%m/v%' OR p.wr_subject LIKE '%[mv]%' OR p.wr_subject LIKE '% mv %' OR p.wr_subject LIKE '% mv' OR p.wr_subject LIKE '%video oficial%' OR p.wr_subject LIKE '%뮤직비디오%') AND p.wr_subject NOT LIKE '%audio%' AND p.wr_subject NOT LIKE '%lyric%' AND p.wr_subject NOT LIKE '%visualizer%'`;

// v4.8: 시대별 단곡 집계 — /api/eras(시대관 칩)와 /api/charts?tab=era(시대별 차트 칩)가 같은 규칙(SINGLE_SQL + 같은 WHERE/GROUP BY)을 쓰도록 공유
const SINGLE_DECADE_COUNT_SQL = `SELECT p.era_decade, COUNT(*) AS cnt FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' AND ${SINGLE_SQL} AND p.era_decade != '' GROUP BY p.era_decade ORDER BY p.era_decade DESC`;
// v4.8: 장르별 단곡 집계 — /genres(장르관 카드)와 /api/charts?tab=genre(장르별 차트 칩)가 같은 규칙을 쓰도록 공유
const SINGLE_GENRE_COUNT_SQL = `SELECT p.ca_name, COUNT(*) AS cnt FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' AND ${SINGLE_SQL} GROUP BY p.ca_name ORDER BY cnt DESC, p.ca_name ASC`;

const SONG_COLS = `p.wr_id, p.bo_table, p.ca_name, p.wr_subject, p.wr_artist, p.artist_slug,
  p.country, p.continent, p.sub_genre, p.release_year, p.era_decade, p.tags,
  p.content_type, p.duration_min, p.wr_status, p.wr_lang, p.title_en, p.title_ko, p.artist_en, p.wr_youtube_id, p.wr_content, p.story_text, p.wr_hit, p.like_count, p.play_count, p.is_mv, p.status, p.created_at,
  (SELECT COUNT(*) FROM comments c WHERE c.wr_id = p.wr_id) AS comment_count`;
// v5.1 성능: 목록·카드 응답용 경량 컬럼 — 긴 wr_content 본문 제외, story_text 는 카드 발췌(400자)까지만
const SONG_COLS_LITE = `p.wr_id, p.bo_table, p.ca_name, p.wr_subject, p.wr_artist, p.artist_slug,
  p.country, p.continent, p.sub_genre, p.release_year, p.era_decade, p.tags,
  p.content_type, p.duration_min, p.wr_status, p.wr_lang, p.title_en, p.title_ko, p.artist_en, p.wr_youtube_id,
  substr(COALESCE(NULLIF(p.story_text, ''), p.wr_content, ''), 1, 400) AS story_text,
  p.wr_hit, p.like_count, p.play_count, p.is_mv, p.status, p.created_at,
  (SELECT COUNT(*) FROM comments c WHERE c.wr_id = p.wr_id) AS comment_count`;

// =====================================================================
// v4.7: 오늘의 추천 명곡 — KST 날짜 시드 일일 회전 5곡 (장르 다양성 우선)
//   · D1 스키마 변경 0 · 읽기 전용 · 같은 날짜에는 항상 같은 5곡(순서 포함)
// =====================================================================
const HERO_COUNT = 5;
const HERO_YT_RE = /^[a-zA-Z0-9_-]{11}$/;

// KST(Asia/Seoul, UTC+9) 기준 YYYY-MM-DD 날짜 키
function kstDateKey(nowMs = Date.now()) {
  return new Date(nowMs + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// 날짜 문자열 → 32bit 시드 (FNV-1a)
function heroHashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// mulberry32 결정적 PRNG — 같은 시드면 항상 같은 수열
function heroMulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 일일 시드로 후보를 결정적으로 섞고 → 장르 5종 우선 5곡 → 장르가 모자라면 남은 곡으로 중복 없이 채움
function pickDailyHeroes(candidates, dateKey, count = HERO_COUNT) {
  const pool = (candidates || []).filter((t) => t && HERO_YT_RE.test(String(t.wr_youtube_id || '')));
  if (!pool.length) return [];
  const rnd = heroMulberry32(heroHashSeed(`omp-hero-v1:${dateKey}`));
  const shuffled = pool.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = shuffled[i]; shuffled[i] = shuffled[j]; shuffled[j] = tmp;
  }
  const picked = [];
  const usedIds = new Set();
  const usedGenres = new Set();
  const genreOf = (t) => String(t.ca_name || '').trim() || '__none__';
  // 1차: 서로 다른 장르에서 1곡씩
  for (const t of shuffled) {
    if (picked.length >= count) break;
    const g = genreOf(t);
    if (usedGenres.has(g) || usedIds.has(t.wr_id)) continue;
    usedGenres.add(g);
    usedIds.add(t.wr_id);
    picked.push(t);
  }
  // 2차: 장르 종류가 count보다 적으면 남은 곡으로 채움 (wr_id 중복 금지)
  if (picked.length < count) {
    for (const t of shuffled) {
      if (picked.length >= count) break;
      if (usedIds.has(t.wr_id)) continue;
      usedIds.add(t.wr_id);
      picked.push(t);
    }
  }
  return picked;
}

async function handleHome(env) {
  // v5.0(지시): 홈 "댄스스포츠 연습곡" 섹션 → "🎬 영화음악 · 명작 OST" 섹션으로 교체(댄스 곡 데이터는 그대로 유지)
  const [heroPoolRes, artistsRes, popularRes, retroRes, movieOstRes, globalRes, top10Res, latestRes, recentCommentsRes] = await Promise.all([
    // 오늘의 추천 명곡 후보: 활성·발행된 단곡(content_type='song' 또는 NULL) + 유효한 YouTube ID + 1h+ 논스톱 모음 제외
    env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' AND (p.content_type='song' OR p.content_type IS NULL) AND ${SINGLE_SQL} AND p.wr_youtube_id IS NOT NULL AND TRIM(p.wr_youtube_id) != '' ORDER BY p.wr_id ASC`).all(),
    env.DB.prepare('SELECT * FROM artists ORDER BY popularity DESC LIMIT 12').all(),
    env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' ORDER BY p.wr_hit DESC LIMIT 10`).all(),
    env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' AND p.era_decade IN ('1970s','1980s','1990s') ORDER BY p.wr_hit DESC LIMIT 10`).all(),
    // 영화음악 · 명작 OST: Soundtrack / Instrumental 장르 단곡 + 영화 OST 관련 단곡(태그 「영화음악·사운드트랙」·태그 토큰 OST·제목 OST/Soundtrack) — 논스톱 모음 제외
    //   · 「nostalgic」의 ‘ost’ 같은 부분 문자열 오매칭을 막기 위해 태그는 쉼표 토큰(%,OST,%)·대문자 GLOB 으로만 검사
    env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' AND ${SINGLE_SQL} AND (p.ca_name = 'Soundtrack / Instrumental' OR p.ca_name LIKE 'Soundtrack%' OR p.ca_name GLOB '*OST*' OR p.ca_name LIKE '%사운드트랙%' OR p.ca_name LIKE '%영화음악%' OR (',' || REPLACE(p.tags, ' ', '') || ',') LIKE '%,OST,%' OR p.tags GLOB '*OST*' OR p.tags LIKE '%사운드트랙%' OR p.tags LIKE '%영화음악%' OR p.wr_subject GLOB '*OST*' OR p.wr_subject LIKE '%사운드트랙%' OR p.wr_subject LIKE '%Soundtrack%') ORDER BY CASE WHEN p.ca_name = 'Soundtrack / Instrumental' OR p.ca_name LIKE 'Soundtrack%' THEN 0 ELSE 1 END, p.wr_hit DESC LIMIT 12`).all(),
    env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' AND p.country != 'KR' ORDER BY p.wr_hit DESC LIMIT 10`).all(),
    env.DB.prepare(`SELECT wr_id, wr_subject, wr_artist, wr_hit, wr_youtube_id FROM posts WHERE bo_table='music' AND status='active' AND wr_status='published' ORDER BY wr_hit DESC LIMIT 10`).all(),
    env.DB.prepare(`SELECT wr_id, wr_subject, wr_artist, ca_name, created_at FROM posts WHERE bo_table='music' AND status='active' AND wr_status='published' ORDER BY wr_id DESC LIMIT 8`).all(),
    env.DB.prepare(`SELECT c.co_id, c.wr_id, c.mb_id, c.co_content, c.created_at, m.mb_nick, m.mb_icon, m.mb_level, p.wr_subject FROM comments c LEFT JOIN members m ON c.mb_id=m.mb_id JOIN posts p ON c.wr_id=p.wr_id ORDER BY c.co_id DESC LIMIT 8`).all(),
  ]);

  const [magRes, kwRes] = await Promise.all([
    env.DB.prepare("SELECT wr_id, bo_table, wr_subject, wr_artist, ca_name, created_at FROM posts WHERE bo_table != 'music' AND status='active' AND wr_status='published' ORDER BY wr_id DESC LIMIT 5").all(),
    env.DB.prepare("SELECT keyword, COUNT(*) AS cnt FROM search_logs WHERE created_at >= datetime('now','-7 days') GROUP BY keyword ORDER BY cnt DESC, MAX(sl_id) DESC LIMIT 8").all(),
  ]);
  const heroDate = kstDateKey();
  // v5.1: 관리자 고정 곡(hero_fixed_wr_id)이 있으면 그 곡을 히어로로 고정, 없으면 KST 날짜 시드 5곡 자동 롤링
  const fixedHeroRow = await env.DB.prepare("SELECT setting_value FROM site_settings WHERE setting_key = 'hero_fixed_wr_id'").first();
  const fixedHeroId = Number(fixedHeroRow?.setting_value || 0);
  const fixedHero = fixedHeroId > 0 ? (heroPoolRes.results || []).find((t) => Number(t.wr_id) === fixedHeroId) || null : null;
  const heroes = fixedHero ? [fixedHero] : pickDailyHeroes(heroPoolRes.results || [], heroDate, HERO_COUNT);
  return json({
    hero: heroes[0] || null,
    heroes,
    hero_fixed_wr_id: fixedHero ? fixedHero.wr_id : null,
    hero_date: heroDate,
    artists: artistsRes.results || [],
    shelves: {
      popular: popularRes.results || [],
      retro: retroRes.results || [],
      movie_ost: movieOstRes.results || [],
      // 하위 호환: 기존 클라이언트가 참조해도 깨지지 않도록 같은 목록을 dance 키에도 담아 둔다(화면에는 movie_ost 사용)
      dance: movieOstRes.results || [],
      global: globalRes.results || [],
    },
    mixes: (await env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' AND p.content_type='mix' ORDER BY p.wr_hit DESC LIMIT 5`).all()).results || [],
    ranking: {
      top10: top10Res.results || [],
      latest: latestRes.results || [],
      comments: recentCommentsRes.results || [],
    },
    magazine_latest: magRes.results || [],
    popular_keywords: kwRes.results || [],
  });
}

async function handleBoards(env) {
  const { results } = await env.DB.prepare('SELECT bo_table, bo_subject, bo_categories, bo_read_level, bo_write_level, bo_skin, bo_use_approval, bo_desc, bo_order, bo_hidden FROM boards WHERE COALESCE(bo_hidden, 0) = 0 ORDER BY bo_order ASC, rowid ASC').all();
  return json({
    boards: (results || []).map((b) => ({ ...b, categories: b.bo_categories ? b.bo_categories.split('|').filter(Boolean) : [] })),
  });
}

async function handleCharts(url, env) {
  const tab = url.searchParams.get('tab') || 'top200';
  let filter = (url.searchParams.get('filter') || '').trim();
  // 차트관 4개 탭(TOP 200 · 장르별 · 시대별 · 뮤직비디오)은 단곡만 노출 — 논스톱 모음(1h+)은 /discover?tab=mixes 에서만
  const [{ results: genres }, { results: eras }] = await Promise.all([
    env.DB.prepare(SINGLE_GENRE_COUNT_SQL).all(),
    env.DB.prepare(SINGLE_DECADE_COUNT_SQL).all(),
  ]);
  // v4.8: 필터 없이 /charts?tab=genre · ?tab=era 로 들어오면 첫 번째 칩을 기본 선택 (전체 160곡 그대로 노출 · 0곡 칩 방지)
  if (!filter && tab === 'genre') filter = genres?.[0]?.ca_name || '';
  if (!filter && tab === 'era') filter = eras?.[0]?.era_decade || '';

  let rows;
  if (tab === 'genre') {
    rows = filter
      ? await env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' AND ${SINGLE_SQL} AND p.ca_name=? ORDER BY p.wr_hit DESC LIMIT 200`).bind(filter).all()
      : { results: [] };
  } else if (tab === 'era') {
    rows = filter
      ? await env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' AND ${SINGLE_SQL} AND p.era_decade=? ORDER BY p.wr_hit DESC LIMIT 200`).bind(filter).all()
      : { results: [] };
  } else if (tab === 'mv') {
    // v4.8: 뮤직비디오 탭 — TOP 200 과 같은 정렬이 아니라 '공식 MV 제목 + 좋아요·조회·재생 가중 점수'로 따로 뽑는다
    rows = await env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' AND ${SINGLE_SQL} AND p.is_mv=1 AND p.wr_youtube_id IS NOT NULL AND TRIM(p.wr_youtube_id) != '' AND ${MV_TITLE_SQL} ORDER BY (p.like_count * 5 + p.wr_hit * 2 + p.play_count) DESC, p.wr_id DESC LIMIT 200`).all();
  } else {
    rows = await env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' AND ${SINGLE_SQL} ORDER BY (p.wr_hit + p.like_count * 2 + p.play_count) DESC LIMIT 200`).all();
  }
  return json({ tab, filter, items: rows.results || [], genres: genres || [], eras: eras || [] });
}

async function handleDiscovery(url, env) {
  const tab = url.searchParams.get('tab') || 'recommended';
  const tag = (url.searchParams.get('tag') || '').trim();
  let items = [];
  if (tab === 'trending') {
    const r = await env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' ORDER BY (p.like_count * 5 + p.wr_hit) DESC LIMIT 24`).all();
    items = r.results || [];
  } else if (tab === 'tags' && tag) {
    const r = await env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' AND p.tags LIKE ? ORDER BY p.wr_hit DESC LIMIT 24`).bind(`%${tag}%`).all();
    items = r.results || [];
  } else {
    const r = await env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' ORDER BY p.like_count DESC, p.wr_id DESC LIMIT 24`).all();
    items = r.results || [];
  }

  const { results: tagRows } = await env.DB.prepare("SELECT tags FROM posts WHERE bo_table='music' AND status='active' AND wr_status='published' AND tags != ''").all();
  const tagMap = new Map();
  for (const r of tagRows || []) {
    for (const t of String(r.tags).split(',').map((x) => x.trim()).filter(Boolean)) {
      tagMap.set(t, (tagMap.get(t) || 0) + 1);
    }
  }
  const tags = Array.from(tagMap.entries()).map(([name, cnt]) => ({ name, cnt })).sort((a, b) => b.cnt - a.cnt).slice(0, 24);
  const { results: mixes } = await env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' AND p.content_type='mix' ORDER BY p.wr_hit DESC LIMIT 12`).all();
  return json({ tab, tag, items, tags, mixes: mixes || [] });
}

async function handleEras(env) {
  const [{ results: stories }, { results: decades }] = await Promise.all([
    env.DB.prepare(
      `SELECT e.*, p.wr_subject, p.wr_artist, p.wr_youtube_id
       FROM era_stories e LEFT JOIN posts p ON e.featured_wr_id = p.wr_id
       ORDER BY e.year DESC`
    ).all(),
    // v4.8: /charts?tab=era 와 같은 단곡 기준(SINGLE_SQL)으로 집계 — 논스톱 모음 제외, 곡 수 100% 일치, 0곡 칩 없음
    env.DB.prepare(SINGLE_DECADE_COUNT_SQL).all(),
  ]);
  return json({ stories: stories || [], decades: decades || [] });
}

async function handleSearchSuggest(url, env) {
  const q = (url.searchParams.get('q') || '').trim();
  if (!q) return json({ artists: [], songs: [] });
  const like = `%${q}%`;
  const [{ results: artists }, { results: songs }] = await Promise.all([
    env.DB.prepare('SELECT artist_slug, name_ko, name_en, image_url FROM artists WHERE name_ko LIKE ? OR name_en LIKE ? OR name_local LIKE ? ORDER BY popularity DESC LIMIT 5').bind(like, like, like).all(),
    env.DB.prepare("SELECT wr_id, wr_subject, wr_artist, wr_youtube_id FROM posts WHERE bo_table='music' AND status='active' AND wr_status='published' AND (wr_subject LIKE ? OR wr_artist LIKE ? OR tags LIKE ?) ORDER BY wr_hit DESC LIMIT 6").bind(like, like, like).all(),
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
    .prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.artist_slug = ? AND p.status='active' AND p.wr_status='published' ORDER BY p.release_year DESC, p.wr_hit DESC`)
    .bind(slug)
    .all();
  return json({ artist, songs: songs || [] });
}

// =====================================================================
// Posts / Songs CRUD & Comments
// =====================================================================

async function handleListPosts(request, env, url) {
  const boTable = url.searchParams.get('bo_table') || 'music';
  // v5.1: 숨김 게시판은 목록을 비워 반환
  if (boTable !== 'all') {
    try {
      const bRow = await env.DB.prepare('SELECT bo_hidden FROM boards WHERE bo_table = ?').bind(boTable).first();
      if (!bRow || Number(bRow.bo_hidden) === 1) return json({ posts: [], total: 0, page: 1, limit: 20, hidden_board: true });
    } catch (e) {}
  }
  const category = (url.searchParams.get('ca_name') || '').trim();
  const country = (url.searchParams.get('country') || '').trim();
  const era = (url.searchParams.get('era_decade') || '').trim();
  const tag = (url.searchParams.get('tag') || '').trim();
  const q = (url.searchParams.get('q') || '').trim();
  const page = Math.max(1, Number(url.searchParams.get('page') || 1));
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') || 20)));
  const offset = (page - 1) * limit;

  const conds = ["p.status != 'hidden'", "p.wr_status = 'published'"];
  const params = [];
  if (boTable !== 'all') { conds.push('p.bo_table = ?'); params.push(boTable); }
  if (category && category !== '전체') { conds.push('p.ca_name = ?'); params.push(category); }
  if (country && country !== '전체') { conds.push('p.country = ?'); params.push(country); }
  if (era && era !== '전체') { conds.push('p.era_decade = ?'); params.push(era); }
  if (tag) { conds.push('p.tags LIKE ?'); params.push(`%${tag}%`); }
  if (q) { const l = `%${q}%`; conds.push('(p.wr_subject LIKE ? OR p.wr_artist LIKE ? OR p.wr_content LIKE ? OR p.tags LIKE ?)'); params.push(l, l, l, l); }
  // v4.9: 로그인 회원이 차단한 회원의 글은 목록에서 제외
  const auth = await getCurrentUser(request, env);
  if (auth) { conds.push('p.mb_id NOT IN (SELECT blocked_id FROM member_blocks WHERE blocker_id = ?)'); params.push(auth.user.mb_id); }
  const where = conds.join(' AND ');

  const countRow = await env.DB.prepare(`SELECT COUNT(*) AS total FROM posts p WHERE ${where}`).bind(...params).first();
  const { results: posts } = await env.DB
    .prepare(`SELECT ${SONG_COLS_LITE}, p.mb_id, m.mb_nick, m.mb_icon, m.mb_level FROM posts p LEFT JOIN members m ON p.mb_id=m.mb_id WHERE ${where} ORDER BY p.wr_id DESC LIMIT ? OFFSET ?`)
    .bind(...params, limit, offset)
    .all();

  return json({ posts: posts || [], total: Number(countRow?.total || 0), page, limit });
}

async function handleGetPost(request, env, wrId) {
  const existing = await env.DB.prepare('SELECT wr_id, bo_table, ca_name, artist_slug FROM posts WHERE wr_id = ?').bind(wrId).first();
  if (!existing) return json({ error: '게시글을 찾을 수 없습니다.' }, 404);
  await env.DB.prepare('UPDATE posts SET wr_hit = wr_hit + 1 WHERE wr_id = ?').bind(wrId).run();

  const [post, commentsRes, relatedRes, auth] = await Promise.all([
    env.DB.prepare('SELECT p.*, m.mb_nick, m.mb_icon, m.mb_level FROM posts p LEFT JOIN members m ON p.mb_id = m.mb_id WHERE p.wr_id = ?').bind(wrId).first(),
    env.DB.prepare('SELECT c.co_id, c.wr_id, c.mb_id, m.mb_nick, m.mb_icon, m.mb_level, c.co_content, c.created_at FROM comments c LEFT JOIN members m ON c.mb_id=m.mb_id WHERE c.wr_id=? ORDER BY c.co_id ASC').bind(wrId).all(),
    env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table = ? AND p.wr_id != ? AND p.status='active' AND (p.ca_name = ? OR p.artist_slug = ?) ORDER BY p.wr_hit DESC LIMIT 6`).bind(existing.bo_table, wrId, existing.ca_name, existing.artist_slug || '').all(),
    getCurrentUser(request, env),
  ]);

  let isFavorited = false;
  let isScrapped = false;
  let blockedByMe = false;
  let comments = commentsRes.results || [];
  if (auth) {
    const f = await env.DB.prepare('SELECT 1 FROM favorites WHERE mb_id = ? AND wr_id = ?').bind(auth.user.mb_id, wrId).first();
    isFavorited = Boolean(f);
    const sc = await env.DB.prepare('SELECT 1 FROM scraps WHERE mb_id = ? AND wr_id = ?').bind(auth.user.mb_id, wrId).first();
    isScrapped = Boolean(sc);
    // v4.9: 차단한 회원의 댓글은 숨기고, 차단한 회원의 글이면 표시
    try {
      const { results: bl } = await env.DB.prepare('SELECT blocked_id FROM member_blocks WHERE blocker_id = ?').bind(auth.user.mb_id).all();
      const blockedSet = new Set((bl || []).map((r) => r.blocked_id));
      if (blockedSet.size) {
        blockedByMe = blockedSet.has(post?.mb_id);
        comments = comments.filter((c) => !blockedSet.has(c.mb_id));
      }
    } catch (e) {}
  }
  return json({ post, comments, related: relatedRes.results || [], is_favorited: isFavorited, is_scrapped: isScrapped, blocked_by_me: blockedByMe });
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
  const blkIp = await blockIfBlockedIp(request, env, 'post_create');
  if (blkIp) return blkIp;
  const body = await readJsonBody(request);
  if (!body) return json({ error: '잘못된 요청 형식입니다.' }, 400);

  const bo_table = String(body.bo_table || 'music').trim();
  const board = await env.DB.prepare('SELECT bo_write_level, bo_use_approval FROM boards WHERE bo_table = ?').bind(bo_table).first();
  if (!board) return json({ error: '존재하지 않는 게시판입니다.' }, 400);
  if (auth.user.mb_level < board.bo_write_level) return json({ error: '이 게시판에 글을 작성할 권한이 없습니다.' }, 403);
  const wr_status = (auth.user.mb_level >= 10 || Number(board.bo_use_approval) === 0) ? 'published' : 'pending';
  const content_type = body.content_type === 'mix' ? 'mix' : 'song';
  const duration_min = body.duration_min ? Number(body.duration_min) : null;
  const wr_lang = String(body.wr_lang || 'ko').slice(0, 5);
  const title_en = body.title_en ? String(body.title_en).trim() : null;
  const title_ko = body.title_ko ? String(body.title_ko).trim() : null;
  const artist_en = body.artist_en ? String(body.artist_en).trim() : null;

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
  const bannedWord = await findBannedWord(env, `${wr_subject} ${wr_content} ${story_text} ${listening_points}`);
  if (bannedWord) {
    await logAudit(env, auth.user.mb_id, 'banned_word_blocked', `글 작성 차단: "${bannedWord}"`);
    return json({ error: `금칙어가 포함되어 있습니다: ${bannedWord}` }, 400);
  }

  const res = await env.DB
    .prepare(
      `INSERT INTO posts (bo_table, ca_name, content_type, duration_min, wr_status, wr_lang, title_en, title_ko, artist_en, wr_subject, wr_artist, country, release_year, era_decade, tags, wr_youtube_id, wr_youtube_url, wr_content, story_text, listening_points, mb_id, is_mv)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(bo_table, ca_name || (bo_table === 'music' ? MUSIC_CATEGORIES[0] : '일반'), content_type, duration_min, wr_status, wr_lang, title_en, title_ko, artist_en, wr_subject, wr_artist, country, release_year, era_decade, tags, yt.id, yt.url, wr_content, story_text, listening_points, auth.user.mb_id, yt.id ? 1 : 0)
    .run();

  await addPointsOnce(env, auth.user.mb_id, POINT_POST_WRITE, `콘텐츠 등록: ${wr_subject.slice(0, 40)}`, 'post', String(res.meta.last_row_id));
  return json({ wr_id: res.meta.last_row_id, wr_status, ok: true }, 201);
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
  const bannedWord = await findBannedWord(env, `${wr_subject} ${body?.wr_content || ''} ${body?.story_text || ''} ${body?.listening_points || ''}`);
  if (bannedWord) return json({ error: `금칙어가 포함되어 있습니다: ${bannedWord}` }, 400);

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
  const blkIp = await blockIfBlockedIp(request, env, 'comment_create');
  if (blkIp) return blkIp;
  const body = await readJsonBody(request);
  const co_content = String(body?.co_content || '').trim();
  if (!co_content || co_content.length > 1000) return json({ error: '댓글은 1~1000자로 입력하세요.' }, 400);
  const bannedWord = await findBannedWord(env, co_content);
  if (bannedWord) {
    await logAudit(env, auth.user.mb_id, 'banned_word_blocked', `댓글 작성 차단: "${bannedWord}" (#${wrId})`);
    return json({ error: `금칙어가 포함되어 있습니다: ${bannedWord}` }, 400);
  }
  const res = await env.DB.prepare('INSERT INTO comments (wr_id, mb_id, co_content) VALUES (?, ?, ?)').bind(wrId, auth.user.mb_id, co_content).run();
  await addPointsOnce(env, auth.user.mb_id, POINT_COMMENT_WRITE, `댓글 작성 (#${wrId})`, 'comment', String(res.meta.last_row_id));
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

  const [favRes, recentRes, mostRes, playlistsRes, scrapRes] = await Promise.all([
    env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM favorites f JOIN posts p ON f.wr_id=p.wr_id WHERE f.mb_id=? ORDER BY f.created_at DESC LIMIT 50`).bind(mbId).all(),
    env.DB.prepare(`SELECT ${SONG_COLS_LITE}, MAX(h.played_at) AS last_played FROM play_history h JOIN posts p ON h.wr_id=p.wr_id WHERE h.mb_id=? GROUP BY p.wr_id ORDER BY last_played DESC LIMIT 30`).bind(mbId).all(),
    env.DB.prepare(`SELECT ${SONG_COLS_LITE}, COUNT(*) AS user_plays FROM play_history h JOIN posts p ON h.wr_id=p.wr_id WHERE h.mb_id=? GROUP BY p.wr_id ORDER BY user_plays DESC LIMIT 30`).bind(mbId).all(),
    env.DB.prepare('SELECT pl_id, pl_title, pl_desc, created_at, (SELECT COUNT(*) FROM playlist_items pi WHERE pi.pl_id=playlists.pl_id) AS item_count FROM playlists WHERE mb_id=? ORDER BY pl_id DESC').bind(mbId).all(),
    env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM scraps s JOIN posts p ON s.wr_id=p.wr_id WHERE s.mb_id=? ORDER BY s.created_at DESC LIMIT 50`).bind(mbId).all(),
  ]);

  // 맞춤 추천: 좋아한 곡의 장르 기반 추천
  const favGenres = [...new Set((favRes.results || []).map((x) => x.ca_name))];
  let recItems = [];
  if (favGenres.length) {
    const ph = favGenres.map(() => '?').join(',');
    const r = await env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' AND p.ca_name IN (${ph}) ORDER BY p.wr_hit DESC LIMIT 12`).bind(...favGenres).all();
    recItems = r.results || [];
  } else {
    const r = await env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.bo_table='music' AND p.status='active' AND p.wr_status='published' ORDER BY p.like_count DESC LIMIT 12`).all();
    recItems = r.results || [];
  }

  return json({
    recommended: recItems,
    recent: recentRes.results || [],
    most_played: mostRes.results || [],
    favorites: favRes.results || [],
    playlists: playlistsRes.results || [],
    scraps: scrapRes.results || [],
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
  const post = await env.DB.prepare('SELECT wr_id, mb_id, wr_subject FROM posts WHERE wr_id=?').bind(wrId).first();
  if (!post) return json({ error: '곡을 찾을 수 없습니다.' }, 404);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO favorites (mb_id, wr_id) VALUES (?, ?)').bind(auth.user.mb_id, wrId),
    env.DB.prepare('UPDATE posts SET like_count = like_count + 1 WHERE wr_id=?').bind(wrId),
  ]);
  // v4.9: 좋아요를 받은 글쓴이에게 +2P (자기 글 제외, 글당 1회 멱등)
  if (post.mb_id && post.mb_id !== auth.user.mb_id) {
    await addPointsOnce(env, post.mb_id, POINT_LIKE_RECEIVED, `좋아요 받음: ${String(post.wr_subject || '').slice(0, 40)} (#${wrId})`, 'like', String(wrId));
  }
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

async function handleAdminListMembers(request, env, url) {
  const auth = await getCurrentUser(request, env);
  if (!auth || auth.user.mb_level < 10) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const q = (url?.searchParams?.get('q') || '').trim();
  let where = '';
  const params = [];
  if (q) {
    where = 'WHERE (m.mb_id LIKE ? OR m.mb_nick LIKE ? OR m.mb_name LIKE ? OR m.mb_email LIKE ?)';
    const l = `%${q}%`;
    params.push(l, l, l, l);
  }
  const { results } = await env.DB.prepare(
    `SELECT m.mb_id, m.mb_name, m.mb_nick, m.mb_email, m.mb_level, m.mb_point, m.mb_status, m.admin_memo, m.mb_icon, m.mb_last_login, m.created_at,
       (SELECT COUNT(*) FROM posts p WHERE p.mb_id = m.mb_id) AS post_count,
       (SELECT COUNT(*) FROM comments c WHERE c.mb_id = m.mb_id) AS comment_count,
       COALESCE(la.fail_count, 0) AS fail_count, la.locked_until AS locked_until
     FROM members m LEFT JOIN login_attempts la ON la.attempt_key = 'id:' || lower(m.mb_id) ${where}
     ORDER BY m.created_at DESC LIMIT 200`
  ).bind(...params).all();
  const now = Date.now();
  const members = (results || []).map((m) => ({
    ...m,
    mb_icon: m.mb_icon || '',
    is_locked: Boolean(m.locked_until && new Date(m.locked_until).getTime() > now),
  }));
  return json({ members });
}

async function handleAdminUpdateMember(request, env, targetId) {
  const auth = await getCurrentUser(request, env);
  if (!auth || auth.user.mb_level < 10) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const target = await env.DB.prepare('SELECT mb_id, mb_point, mb_level, mb_status, admin_memo FROM members WHERE mb_id = ?').bind(targetId).first();
  if (!target) return json({ error: '회원을 찾을 수 없습니다.' }, 404);
  const body = await readJsonBody(request) || {};

  let nextLevel = target.mb_level;
  if (body.mb_level !== undefined && body.mb_level !== null && body.mb_level !== '') {
    nextLevel = Number(body.mb_level);
    if (!Number.isInteger(nextLevel) || nextLevel < 1 || nextLevel > 10) return json({ error: '레벨은 1~10 정수입니다.' }, 400);
  }
  let nextStatus = target.mb_status;
  if (body.mb_status !== undefined && body.mb_status !== null && body.mb_status !== '') {
    nextStatus = String(body.mb_status);
    if (!['active', 'suspended', 'withdrawn'].includes(nextStatus)) return json({ error: '잘못된 상태값입니다.' }, 400);
  }
  const nextMemo = body.admin_memo !== undefined ? String(body.admin_memo).slice(0, 300) : (target.admin_memo || '');

  // 포인트 조정: point_delta(+/-) + point_reason 우선, 없으면 mb_point 절대값(기존 호환)
  let delta = 0;
  let reason = String(body.point_reason || '').trim().slice(0, 120);
  if (body.point_delta !== undefined && body.point_delta !== null && body.point_delta !== '') {
    const d = Number(body.point_delta);
    if (!Number.isInteger(d) || d === 0 || Math.abs(d) > 1000000) return json({ error: '포인트 증감은 0이 아닌 정수여야 합니다.' }, 400);
    delta = d;
  } else if (body.mb_point !== undefined && body.mb_point !== null && body.mb_point !== '') {
    const p = Number(body.mb_point);
    if (!Number.isInteger(p)) return json({ error: '포인트는 정수입니다.' }, 400);
    delta = p - target.mb_point;
  }
  let nextPoint = Math.max(0, Number(target.mb_point || 0) + delta);
  delta = nextPoint - Number(target.mb_point || 0);

  const stmts = [env.DB.prepare('UPDATE members SET mb_level=?, mb_point=?, mb_status=?, admin_memo=? WHERE mb_id=?').bind(nextLevel, nextPoint, nextStatus, nextMemo, targetId)];
  if (delta !== 0) {
    stmts.push(env.DB.prepare("INSERT INTO point_logs (mb_id, po_point, po_content, ref_type, ref_id) VALUES (?, ?, ?, 'admin', ?)").bind(targetId, delta, `관리자 조정 (${auth.user.mb_id})${reason ? ' — ' + reason : ''}`, `adm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`));
  }
  await env.DB.batch(stmts);
  await logAudit(env, auth.user.mb_id, 'member', `${targetId}: Lv.${nextLevel} / ${nextStatus} / ${nextPoint}P (${delta >= 0 ? '+' : ''}${delta}${reason ? ', ' + reason : ''})`);
  return json({ ok: true, mb_point: nextPoint, delta });
}

async function handleAdminUnlockMember(request, env, targetId) {
  const auth = await requireAdmin(request, env);
  if (!auth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const target = await env.DB.prepare('SELECT mb_id FROM members WHERE mb_id = ?').bind(targetId).first();
  if (!target) return json({ error: '회원을 찾을 수 없습니다.' }, 404);
  await env.DB.prepare('DELETE FROM login_attempts WHERE attempt_key = ?').bind(`id:${targetId.toLowerCase()}`).run();
  await logAudit(env, auth.user.mb_id, 'member_unlock', `로그인 잠금 해제: ${targetId}`);
  return json({ ok: true, unlocked: true, mb_id: targetId });
}

async function handleAdminIssueResetLink(request, env, targetId, url) {
  const auth = await requireAdmin(request, env);
  if (!auth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const target = await env.DB.prepare('SELECT mb_id, mb_nick, mb_status FROM members WHERE mb_id = ?').bind(targetId).first();
  if (!target) return json({ error: '회원을 찾을 수 없습니다.' }, 404);
  if (target.mb_status === 'withdrawn') return json({ error: '탈퇴한 회원에게는 발급할 수 없습니다.' }, 400);
  const raw = generateSessionToken();
  const tokenHash = await sha256Hex(raw);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_MINUTES * 60000).toISOString();
  await env.DB.batch([
    env.DB.prepare("UPDATE password_reset_tokens SET used_at = datetime('now') WHERE mb_id = ? AND used_at IS NULL").bind(targetId),
    env.DB.prepare("INSERT INTO password_reset_tokens (mb_id, token_hash, expires_at, created_by) VALUES (?, ?, ?, ?)").bind(targetId, tokenHash, expiresAt, auth.user.mb_id),
  ]);
  await logAudit(env, auth.user.mb_id, 'member_reset_link', `1회용 재설정 링크 발급: ${targetId}`);
  return json({ ok: true, mb_id: targetId, mb_nick: target.mb_nick, reset_path: `/reset-password?token=${raw}`, reset_url: `${url.origin}/reset-password?token=${raw}`, expires_at: expiresAt, expires_in_min: RESET_TOKEN_MINUTES });
}

async function handleAdminListMemberReports(request, env, url) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const status = (url?.searchParams?.get('status') || '').trim();
  let where = '';
  const params = [];
  if (status) { where = 'WHERE mr.status = ?'; params.push(status); }
  const { results } = await env.DB.prepare(
    `SELECT mr.mr_id, mr.target_id, mr.reporter_id, mr.reason, mr.detail, mr.status, mr.handler_id, mr.handled_at, mr.created_at,
       t.mb_nick AS target_nick, r.mb_nick AS reporter_nick, t.mb_status AS target_status
     FROM member_reports mr LEFT JOIN members t ON t.mb_id = mr.target_id LEFT JOIN members r ON r.mb_id = mr.reporter_id
     ${where} ORDER BY mr.mr_id DESC LIMIT 200`
  ).bind(...params).all();
  return json({ reports: results || [] });
}

async function handleAdminUpdateMemberReport(request, env, mrId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const b = await readJsonBody(request);
  const status = ['pending', 'resolved', 'rejected'].includes(b?.status) ? b.status : null;
  if (!status) return json({ error: '유효하지 않은 처리 상태입니다.' }, 400);
  await env.DB.prepare("UPDATE member_reports SET status = ?, handler_id = ?, handled_at = datetime('now') WHERE mr_id = ?").bind(status, adminAuth.user.mb_id, mrId).run();
  await logAudit(env, adminAuth.user.mb_id, 'member_report', `회원 신고 #${mrId} → ${status}`);
  return json({ ok: true, status });
}

async function handleAdminMigrate(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  await ensureSchema(env);
  const tables = [];
  for (const t of ['members', 'point_logs', 'password_reset_tokens', 'direct_chats', 'chat_messages', 'member_reports', 'member_blocks']) {
    try {
      const r = await env.DB.prepare(`SELECT COUNT(*) AS c FROM ${t}`).first();
      tables.push({ table: t, count: Number(r?.c || 0) });
    } catch (e) { tables.push({ table: t, error: true }); }
  }
  const { results: mcols } = await env.DB.prepare('PRAGMA table_info(members)').all();
  const { results: pcols } = await env.DB.prepare('PRAGMA table_info(point_logs)').all();
  return json({ ok: true, version: APP_VERSION, tables, member_columns: (mcols || []).map((c) => c.name), point_log_columns: (pcols || []).map((c) => c.name), icons: MEMBER_ICONS });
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
  await logAudit(env, auth.user.mb_id, 'artist', `아티스트 저장: ${slug}`);
  return json({ ok: true, artist_slug: slug });
}

async function handleAdminImport(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth || auth.user.mb_level < 10) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const body = await readJsonBody(request);
  const format = body?.format || 'json';
  const rows = format === 'csv' ? parseCsvSafe(body?.data) : (Array.isArray(body?.items) ? body.items : []);
  if (!rows.length) return json({ error: '가져올 데이터가 없습니다.' }, 400);

  const boTable = String(body?.bo_table || 'music').trim();
  let inserted = 0;
  let skipped = 0;
  for (const r of rows.slice(0, 100)) {
    const subject = String(r.wr_subject || r.title || '').trim();
    if (!subject) { skipped++; continue; }
    const yt = extractYouTubeId(r.wr_youtube_id || r.wr_youtube_url || r.youtube || '');
    if (!yt.valid) { skipped++; continue; }
    const year = r.release_year ? Number(r.release_year) : null;
    await env.DB
      .prepare(
        `INSERT INTO posts (bo_table, ca_name, wr_subject, wr_artist, country, release_year, era_decade, tags, wr_youtube_id, wr_youtube_url, wr_content, story_text, listening_points, mb_id, is_mv)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        boTable,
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
  return json({ ok: true, inserted, skipped });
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
  const existing = await env.DB.prepare('SELECT status, wr_status FROM posts WHERE wr_id=?').bind(wrId).first();
  if (!existing) return json({ error: '게시글을 찾을 수 없습니다.' }, 404);
  const nextStatus = body?.status !== undefined ? String(body.status) : existing.status;
  const nextWrStatus = body?.wr_status !== undefined ? String(body.wr_status) : existing.wr_status;
  if (!['active', 'broken', 'hidden'].includes(nextStatus)) return json({ error: '유효하지 않은 영상 상태입니다.' }, 400);
  if (!['published', 'pending', 'rejected', 'hidden'].includes(nextWrStatus)) return json({ error: '유효하지 않은 승인 상태입니다.' }, 400);
  await env.DB.prepare("UPDATE posts SET status=?, wr_status=?, last_checked_at=datetime('now') WHERE wr_id=?").bind(nextStatus, nextWrStatus, wrId).run();
  await logAudit(env, auth.user.mb_id, 'post_status', `#${wrId}: status=${nextStatus}, wr_status=${nextWrStatus}`);
  return json({ ok: true, wr_id: wrId, status: nextStatus, wr_status: nextWrStatus });
}


// =====================================================================
// v3 Handlers: Settings, Radio Queue, Admin Dashboard, Boards/Skins, Eras
// =====================================================================

const VALID_SKINS = ['list', 'webzine', 'gallery', 'video', 'timeline'];

async function loadSettingsMap(env) {
  const { results } = await env.DB.prepare('SELECT setting_key, setting_value FROM site_settings').all();
  const map = {
    site_name: 'OMP',
    site_operator: 'OMP 운영팀',
    seo_title: 'OMP - Open Music Platform — 글로벌 음악 디렉토리 · 차트 · 매거진',
    seo_description: '전 세계 명곡과 아티스트를 장르·시대·국가·테마로 탐색하고 YouTube 임베드와 오리지널 곡 이야기로 즐기는 음악 포털입니다.',
    adsense_enabled: '0',
    adsense_client: '',
    adsense_slot_top: '',
    adsense_slot_bottom: '',
    coupang_enabled: '1',
    coupang_partner_id: 'AF5728702',
    coupang_banner_id: '',
    ga4_enabled: '0',
    ga4_id: '',
    hero_fixed_wr_id: '',
    nav_menu: JSON.stringify(DEFAULT_NAV_MENU),
    shop_enabled: '1',
    radio_autoplay: '1',
  };
  for (const r of results || []) map[r.setting_key] = r.setting_value;
  return map;
}

async function handlePublicSettings(env) {
  const s = await loadSettingsMap(env);
  // v5.0: 소셜 로그인 사용 가능 여부 · Turnstile 사이트 키 · 카카오 공유 JS 키(공개 키만)
  const oauth = {};
  for (const p of OAUTH_PROVIDERS) oauth[p] = isOAuthConfigured(env, p);
  const turnstileSiteKey = String(env.TURNSTILE_SITE_KEY || '').trim() && String(env.TURNSTILE_SECRET_KEY || '').trim() ? String(env.TURNSTILE_SITE_KEY).trim() : '';
  const kakaoRaw = String(env.KAKAO_JS_KEY || '').trim();
  const kakaoJsKey = /^[0-9a-f]{32}$/i.test(kakaoRaw) ? kakaoRaw : '';
  return json({
    settings: s,
    auth: {
      oauth,
      turnstile_site_key: turnstileSiteKey,
      kakao_js_key: kakaoJsKey,
      oauth_not_configured_message: OAUTH_NOT_CONFIGURED_MSG,
    },
  });
}

async function handleRadioQueue(request, env, url) {
  const era = (url?.searchParams?.get('era') || '').trim();
  const genre = (url?.searchParams?.get('genre') || '').trim();
  const filterConds = ["bo_table='music'", "status='active'", "wr_status='published'", "wr_youtube_id IS NOT NULL"];
  const params = [];
  if (era && era !== '전체') { filterConds.push('era_decade = ?'); params.push(era); }
  if (genre && genre !== '전체') { filterConds.push('ca_name = ?'); params.push(genre); }
  const where = filterConds.join(' AND ');

  const [chartRes, latestRes, mixRes, genresRes, erasRes] = await Promise.all([
    env.DB.prepare(`SELECT wr_id, wr_subject, wr_artist, ca_name, era_decade, content_type, duration_min, wr_youtube_id, wr_hit FROM posts WHERE ${where} AND content_type='song' ORDER BY (wr_hit + like_count * 2) DESC LIMIT 30`).bind(...params).all(),
    env.DB.prepare(`SELECT wr_id, wr_subject, wr_artist, ca_name, era_decade, content_type, duration_min, wr_youtube_id, wr_hit FROM posts WHERE ${where} AND content_type='song' ORDER BY wr_id DESC LIMIT 30`).bind(...params).all(),
    env.DB.prepare("SELECT wr_id, wr_subject, wr_artist, ca_name, era_decade, content_type, duration_min, wr_youtube_id, wr_hit FROM posts WHERE bo_table='music' AND status='active' AND wr_status='published' AND content_type='mix' AND wr_youtube_id IS NOT NULL ORDER BY wr_hit DESC LIMIT 20").all(),
    env.DB.prepare("SELECT DISTINCT ca_name FROM posts WHERE bo_table='music' AND status='active' AND wr_status='published' ORDER BY ca_name ASC").all(),
    env.DB.prepare("SELECT DISTINCT era_decade FROM posts WHERE bo_table='music' AND status='active' AND wr_status='published' AND era_decade != '' ORDER BY era_decade DESC").all(),
  ]);

  let favorites = [];
  const auth = await getCurrentUser(request, env);
  if (auth) {
    const favRes = await env.DB
      .prepare("SELECT p.wr_id, p.wr_subject, p.wr_artist, p.ca_name, p.era_decade, p.content_type, p.duration_min, p.wr_youtube_id, p.wr_hit FROM favorites f JOIN posts p ON f.wr_id=p.wr_id WHERE f.mb_id=? AND p.wr_status='published' AND p.wr_youtube_id IS NOT NULL ORDER BY f.created_at DESC LIMIT 30")
      .bind(auth.user.mb_id)
      .all();
    favorites = favRes.results || [];
  }
  return json({
    chart_top: chartRes.results || [],
    latest: latestRes.results || [],
    mixes: mixRes.results || [],
    favorites,
    genres: (genresRes.results || []).map((g) => g.ca_name),
    eras: (erasRes.results || []).map((e) => e.era_decade),
  });
}

async function requireAdmin(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth || auth.user.mb_level < 10) return null;
  return auth;
}

async function handleAdminDashboard(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const [songs, magPosts, artists, members, eras, views, broken, comments, pendingPosts, pendingReports, pendingInquiries, newMembers7, messages] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS c FROM posts WHERE bo_table='music'").first(),
    env.DB.prepare("SELECT COUNT(*) AS c FROM posts WHERE bo_table!='music'").first(),
    env.DB.prepare('SELECT COUNT(*) AS c FROM artists').first(),
    env.DB.prepare('SELECT COUNT(*) AS c FROM members').first(),
    env.DB.prepare('SELECT COUNT(*) AS c FROM era_stories').first(),
    env.DB.prepare('SELECT COALESCE(SUM(wr_hit), 0) AS s FROM posts').first(),
    env.DB.prepare("SELECT COUNT(*) AS c FROM posts WHERE status='broken'").first(),
    env.DB.prepare('SELECT COUNT(*) AS c FROM comments').first(),
    env.DB.prepare("SELECT COUNT(*) AS c FROM posts WHERE wr_status='pending'").first(),
    env.DB.prepare("SELECT COUNT(*) AS c FROM reports WHERE status='pending'").first(),
    env.DB.prepare("SELECT COUNT(*) AS c FROM inquiries WHERE status='pending'").first(),
    env.DB.prepare("SELECT COUNT(*) AS c FROM members WHERE created_at >= datetime('now','-7 days')").first(),
    env.DB.prepare('SELECT COUNT(*) AS c FROM messages').first(),
  ]);
  return json({
    counts: {
      songs: Number(songs?.c || 0),
      magazine_posts: Number(magPosts?.c || 0),
      artists: Number(artists?.c || 0),
      members: Number(members?.c || 0),
      eras: Number(eras?.c || 0),
      total_views: Number(views?.s || 0),
      broken_videos: Number(broken?.c || 0),
      comments: Number(comments?.c || 0),
      pending_posts: Number(pendingPosts?.c || 0),
      pending_reports: Number(pendingReports?.c || 0),
      pending_inquiries: Number(pendingInquiries?.c || 0),
      new_members_7d: Number(newMembers7?.c || 0),
      messages: Number(messages?.c || 0),
    },
  });
}

async function handleAdminGetSettings(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  return json({ settings: await loadSettingsMap(env) });
}

async function handleAdminUpdateSettings(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const body = await readJsonBody(request);
  if (!body) return json({ error: '잘못된 요청입니다.' }, 400);
  const allowedKeys = ['site_name', 'site_operator', 'seo_title', 'seo_description', 'adsense_enabled', 'adsense_client', 'adsense_slot_top', 'adsense_slot_bottom', 'coupang_enabled', 'coupang_partner_id', 'coupang_banner_id', 'ga4_enabled', 'ga4_id', 'hero_fixed_wr_id', 'nav_menu', 'shop_enabled', 'radio_autoplay'];
  const stmts = [];
  for (const key of allowedKeys) {
    if (body[key] === undefined) continue;
    let val = String(body[key]).trim().slice(0, 500);
    if (key === 'nav_menu') {
      const raw = typeof body[key] === 'string' ? body[key] : JSON.stringify(body[key]);
      val = String(raw).slice(0, 6000);
    } else if (key === 'hero_fixed_wr_id') {
      const n = Number(body[key]);
      val = Number.isInteger(n) && n > 0 ? String(n) : '';
    }
    stmts.push(
      env.DB.prepare(
        `INSERT INTO site_settings (setting_key, setting_value, updated_at) VALUES (?, ?, datetime('now'))
         ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value, updated_at=excluded.updated_at`
      ).bind(key, val)
    );
  }
  if (stmts.length) await env.DB.batch(stmts);
  await logAudit(env, adminAuth.user.mb_id, 'settings', `환경설정 수정: ${Object.keys(body).join(', ')}`);
  return json({ ok: true, settings: await loadSettingsMap(env) });
}

async function handleAdminCreateBoard(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const b = await readJsonBody(request);
  const bo_table = String(b?.bo_table || '').trim().toLowerCase();
  const bo_subject = String(b?.bo_subject || '').trim();
  const bo_skin = String(b?.bo_skin || 'list').trim();
  if (!/^[a-z0-9-]{2,40}$/.test(bo_table)) return json({ error: '게시판 ID는 영문 소문자/숫자/하이픈 2~40자입니다.' }, 400);
  if (!bo_subject) return json({ error: '게시판 제목을 입력하세요.' }, 400);
  if (!VALID_SKINS.includes(bo_skin)) return json({ error: '유효하지 않은 스킨입니다.' }, 400);
  const dupe = await env.DB.prepare('SELECT bo_table FROM boards WHERE bo_table = ?').bind(bo_table).first();
  if (dupe) return json({ error: '이미 같은 ID의 게시판이 있습니다.' }, 409);
  const maxRow = await env.DB.prepare('SELECT COALESCE(MAX(bo_order), 0) AS m FROM boards').first();
  const bo_order = (b.bo_order !== undefined && b.bo_order !== '') ? (Number(b.bo_order) || 0) : Number(maxRow?.m || 0) + 1;
  await env.DB
    .prepare('INSERT INTO boards (bo_table, bo_subject, bo_categories, bo_read_level, bo_write_level, bo_skin, bo_use_approval, bo_desc, bo_order, bo_hidden) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(bo_table, bo_subject, String(b.bo_categories || '일반'), Number(b.bo_read_level || 1), Number(b.bo_write_level || 10), bo_skin, b.bo_use_approval ? 1 : 0, String(b.bo_desc || ''), bo_order, b.bo_hidden ? 1 : 0)
    .run();
  await logAudit(env, adminAuth.user.mb_id, 'board', `게시판 생성: ${bo_table}`);
  return json({ ok: true, bo_table }, 201);
}

async function handleAdminUpdateBoard(request, env, boTable) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const existing = await env.DB.prepare('SELECT * FROM boards WHERE bo_table=?').bind(boTable).first();
  if (!existing) return json({ error: '게시판을 찾을 수 없습니다.' }, 404);
  const b = await readJsonBody(request);
  const nextSkin = b?.bo_skin !== undefined ? String(b.bo_skin) : existing.bo_skin;
  if (!VALID_SKINS.includes(nextSkin)) return json({ error: '유효하지 않은 스킨입니다.' }, 400);
  await env.DB
    .prepare('UPDATE boards SET bo_subject=?, bo_categories=?, bo_read_level=?, bo_write_level=?, bo_skin=?, bo_use_approval=?, bo_desc=?, bo_order=?, bo_hidden=? WHERE bo_table=?')
    .bind(
      b?.bo_subject !== undefined ? String(b.bo_subject).trim() : existing.bo_subject,
      b?.bo_categories !== undefined ? String(b.bo_categories).trim() : existing.bo_categories,
      b?.bo_read_level !== undefined ? Number(b.bo_read_level) : existing.bo_read_level,
      b?.bo_write_level !== undefined ? Number(b.bo_write_level) : existing.bo_write_level,
      nextSkin,
      b?.bo_use_approval !== undefined ? (Number(b.bo_use_approval) ? 1 : 0) : existing.bo_use_approval,
      b?.bo_desc !== undefined ? String(b.bo_desc).trim() : existing.bo_desc,
      b?.bo_order !== undefined ? (Number(b.bo_order) || 0) : Number(existing.bo_order ?? 0),
      b?.bo_hidden !== undefined ? (Number(b.bo_hidden) ? 1 : 0) : Number(existing.bo_hidden ?? 0),
      boTable
    )
    .run();
  await logAudit(env, adminAuth.user.mb_id, 'board', `게시판 수정: ${boTable} (skin=${nextSkin})`);
  return json({ ok: true, bo_table: boTable, bo_skin: nextSkin });
}

async function handleAdminDeleteBoard(request, env, boTable) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  if (boTable === 'music') return json({ error: '기본 music 게시판은 삭제할 수 없습니다.' }, 400);
  await env.DB.prepare('DELETE FROM boards WHERE bo_table=?').bind(boTable).run();
  await logAudit(env, adminAuth.user.mb_id, 'board', `게시판 삭제: ${boTable}`);
  return json({ ok: true });
}

async function handleAdminListPosts(request, env, url) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const boTable = (url.searchParams.get('bo_table') || '').trim();
  const wrStatus = (url.searchParams.get('wr_status') || '').trim();
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 60)));
  const conds = [];
  const params = [];
  if (boTable) { conds.push('bo_table=?'); params.push(boTable); }
  if (wrStatus) { conds.push('wr_status=?'); params.push(wrStatus); }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const { results } = await env.DB
    .prepare(`SELECT wr_id, bo_table, ca_name, content_type, wr_subject, wr_artist, wr_youtube_id, wr_hit, status, wr_status, created_at FROM posts ${where} ORDER BY wr_id DESC LIMIT ?`)
    .bind(...params, limit)
    .all();
  return json({ posts: results || [] });
}

async function handleAdminCreateEra(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const b = await readJsonBody(request);
  const year = Number(b?.year);
  if (!Number.isInteger(year) || year < 1900 || year > 2100) return json({ error: '올바른 연도(1900~2100)를 입력하세요.' }, 400);
  const decade = String(b.era_decade || decadeFromYear(year));
  const title = String(b.keyword_title || '').trim();
  if (!title) return json({ error: '키워드 제목을 입력하세요.' }, 400);
  const res = await env.DB
    .prepare('INSERT INTO era_stories (year, era_decade, keyword_title, category_label, story_text, featured_wr_id) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(year, decade, title, String(b.category_label || '베스트 명곡'), String(b.story_text || ''), b.featured_wr_id ? Number(b.featured_wr_id) : null)
    .run();
  await logAudit(env, adminAuth.user.mb_id, 'era', `연도 스토리 추가: ${year}`);
  return json({ ok: true, era_id: res.meta.last_row_id }, 201);
}

async function handleAdminUpdateEra(request, env, eraId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const b = await readJsonBody(request);
  const year = Number(b?.year);
  if (!Number.isInteger(year)) return json({ error: '연도를 입력하세요.' }, 400);
  await env.DB
    .prepare('UPDATE era_stories SET year=?, era_decade=?, keyword_title=?, category_label=?, story_text=?, featured_wr_id=? WHERE era_id=?')
    .bind(year, String(b.era_decade || decadeFromYear(year)), String(b.keyword_title || '').trim(), String(b.category_label || '베스트 명곡'), String(b.story_text || ''), b.featured_wr_id ? Number(b.featured_wr_id) : null, eraId)
    .run();
  await logAudit(env, adminAuth.user.mb_id, 'era', `연도 스토리 수정: #${eraId} (${year})`);
  return json({ ok: true, era_id: eraId });
}

async function handleAdminDeleteEra(request, env, eraId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  await env.DB.prepare('DELETE FROM era_stories WHERE era_id=?').bind(eraId).run();
  await logAudit(env, adminAuth.user.mb_id, 'era', `연도 스토리 삭제: #${eraId}`);
  return json({ ok: true });
}

async function handleAdminDeleteArtist(request, env, slug) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  await env.DB.prepare('DELETE FROM artists WHERE artist_slug=?').bind(slug).run();
  await logAudit(env, adminAuth.user.mb_id, 'artist', `아티스트 삭제: ${slug}`);
  return json({ ok: true });
}


// =====================================================================
// v3.1 Agent-Only Ingest API (POST /api/agent/ingest)
// Auth: X-Agent-Key header matched against Worker secret AGENT_API_KEYS
// Supports JSON {"agent":"key"} OR comma-separated "agent:key,agent2:key2"
// =====================================================================

function parseAgentKeys(raw) {
  const map = {};
  if (!raw) return map;
  const trimmed = String(raw).trim();
  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed);
      for (const [k, v] of Object.entries(obj)) if (k && v) map[k] = String(v);
      return map;
    } catch {}
  }
  for (const pair of trimmed.split(',')) {
    const idx = pair.indexOf(':');
    if (idx === -1) continue;
    const name = pair.slice(0, idx).trim();
    const key = pair.slice(idx + 1).trim();
    if (name && key) map[name] = key;
  }
  return map;
}

function resolveAgentName(headerKey, env) {
  if (!headerKey) return null;
  const keys = parseAgentKeys(env.AGENT_API_KEYS);
  for (const [agentName, expectedKey] of Object.entries(keys)) {
    if (timingSafeEqual(String(headerKey), expectedKey)) return agentName;
  }
  return null;
}

async function handleAgentIngest(request, env) {
  const headerKey = request.headers.get('X-Agent-Key') || '';
  const agentName = resolveAgentName(headerKey, env);
  if (!agentName) {
    return json({ error: '유효하지 않은 X-Agent-Key 입니다. (Worker Secret AGENT_API_KEYS 확인)' }, 401);
  }
  const body = await readJsonBody(request);
  const items = Array.isArray(body) ? body : (Array.isArray(body?.items) ? body.items : null);
  if (!items || !items.length) return json({ error: 'JSON 배열 형식의 항목이 필요합니다.' }, 400);
  if (items.length > 50) return json({ error: '한 번에 최대 50건까지만 등록할 수 있습니다.' }, 400);

  const report = { agent: agentName, inserted: 0, skipped_duplicates: 0, warnings: [], results: [] };

  for (const item of items) {
    const subject = String(item.wr_subject || item.title || '').trim();
    if (!subject) {
      report.warnings.push({ item, warning: '제목 누락으로 건너뜀' });
      continue;
    }
    const yt = extractYouTubeId(item.wr_youtube_id || item.wr_youtube_url || '');
    if (!yt.valid) {
      report.warnings.push({ subject, warning: '유효하지 않은 YouTube ID/URL' });
      continue;
    }
    if (yt.id) {
      const dup = await env.DB.prepare('SELECT wr_id FROM posts WHERE wr_youtube_id = ?').bind(yt.id).first();
      if (dup) {
        report.skipped_duplicates++;
        report.results.push({ subject, wr_youtube_id: yt.id, status: 'skipped_duplicate', existing_wr_id: dup.wr_id });
        continue;
      }
    }

    const story = String(item.story_text || item.wr_content || '').trim();
    const listening = String(item.listening_points || '').trim();
    const combinedLen = (story + ' ' + listening).trim().length;
    const itemWarnings = [];
    if (combinedLen < 200) itemWarnings.push('해설 분량이 200자 미만입니다 (애드센스 권장 기준 미달)');

    let ytStatus = 'active';
    if (yt.id) {
      try {
        const res = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${yt.id}&format=json`);
        if (!res.ok) { ytStatus = 'broken'; itemWarnings.push('YouTube oEmbed 응답 실패'); }
      } catch {
        itemWarnings.push('YouTube oEmbed 네트워크 확인 생략');
      }
    }

    const year = item.release_year ? Number(item.release_year) : null;
    const contentType = item.content_type === 'mix' ? 'mix' : 'song';
    const ins = await env.DB
      .prepare(
        `INSERT INTO posts (bo_table, ca_name, content_type, duration_min, wr_status, wr_lang, title_en, title_ko, artist_en, wr_subject, wr_artist, country, release_year, era_decade, tags, wr_youtube_id, wr_youtube_url, wr_content, story_text, listening_points, mb_id, status, last_checked_at, is_mv)
         VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'admin', ?, datetime('now'), ?)`
      )
      .bind(
        String(item.bo_table || 'music'),
        String(item.ca_name || '곡 이야기·감상 포인트'),
        contentType,
        item.duration_min ? Number(item.duration_min) : null,
        String(item.wr_lang || 'ko').slice(0, 5),
        item.title_en ? String(item.title_en).trim() : null,
        item.title_ko ? String(item.title_ko).trim() : null,
        item.artist_en ? String(item.artist_en).trim() : null,
        subject,
        String(item.wr_artist || item.artist || '').trim(),
        String(item.country || 'KR').trim().toUpperCase().slice(0, 4),
        year,
        String(item.era_decade || decadeFromYear(year)),
        String(item.tags || '').replace(/#/g, '').trim(),
        yt.id,
        yt.url,
        String(item.wr_content || story).trim(),
        story,
        listening,
        ytStatus,
        yt.id ? 1 : 0
      )
      .run();

    report.inserted++;
    report.results.push({ wr_id: ins.meta.last_row_id, subject, wr_status: 'pending', yt_status: ytStatus, warnings: itemWarnings });
    if (itemWarnings.length) report.warnings.push({ subject, warnings: itemWarnings });
  }

  return json({ ok: true, ...report }, 201);
}

// =====================================================================
// v4.0 리자 최종 완성판 — 쪽지(내부 메시지) · 스크랩 · 신고 · 문의 · 검색 로그
//   · 장르/컬렉션 허브 · 금칙어 · 감사 로그 · 관리자 8탭(신고·문의·보안)
// =====================================================================

async function logAudit(env, mbId, action, detail) {
  try {
    await env.DB.prepare('INSERT INTO audit_logs (mb_id, action, detail) VALUES (?, ?, ?)')
      .bind(String(mbId || ''), String(action || '').slice(0, 80), String(detail || '').slice(0, 500))
      .run();
  } catch (e) {}
}

async function findBannedWord(env, text) {
  const t = String(text || '');
  if (!t) return null;
  try {
    const { results } = await env.DB.prepare('SELECT word FROM banned_words').all();
    const lower = t.toLowerCase();
    for (const r of results || []) {
      const w = String(r.word || '').trim();
      if (w && lower.includes(w.toLowerCase())) return w;
    }
  } catch (e) {}
  return null;
}

// --- 쪽지 (messages) ---------------------------------------------------

async function handleMessagesUnread(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ count: 0, chat_count: 0 });
  const row = await env.DB.prepare('SELECT COUNT(*) AS c FROM messages WHERE receiver_id = ? AND is_read = 0 AND receiver_deleted = 0').bind(auth.user.mb_id).first();
  let chatCount = 0;
  try {
    const cr = await env.DB.prepare(
      'SELECT COUNT(*) AS c FROM chat_messages cm JOIN direct_chats dc ON dc.chat_id = cm.chat_id WHERE (dc.user_a = ? OR dc.user_b = ?) AND cm.sender_id != ? AND cm.is_read = 0'
    ).bind(auth.user.mb_id, auth.user.mb_id, auth.user.mb_id).first();
    chatCount = Number(cr?.c || 0);
  } catch (e) {}
  return json({ count: Number(row?.c || 0), chat_count: chatCount });
}

async function handleListMessages(request, env, url) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const box = url.searchParams.get('box') === 'sent' ? 'sent' : 'inbox';
  const page = Math.max(1, Number(url.searchParams.get('page') || 1));
  const limit = 20;
  const offset = (page - 1) * limit;
  const where = box === 'sent' ? 'm.sender_id = ? AND m.sender_deleted = 0' : 'm.receiver_id = ? AND m.receiver_deleted = 0';
  const countRow = await env.DB.prepare(`SELECT COUNT(*) AS total FROM messages m WHERE ${where}`).bind(auth.user.mb_id).first();
  const unreadRow = await env.DB.prepare('SELECT COUNT(*) AS c FROM messages WHERE receiver_id = ? AND is_read = 0 AND receiver_deleted = 0').bind(auth.user.mb_id).first();
  const { results } = await env.DB.prepare(
    `SELECT m.msg_id, m.sender_id, m.receiver_id, m.msg_subject, substr(m.msg_content, 1, 70) AS preview, m.is_read, m.created_at,
            s.mb_nick AS sender_nick, r.mb_nick AS receiver_nick
     FROM messages m LEFT JOIN members s ON m.sender_id = s.mb_id LEFT JOIN members r ON m.receiver_id = r.mb_id
     WHERE ${where} ORDER BY m.msg_id DESC LIMIT ? OFFSET ?`
  ).bind(auth.user.mb_id, limit, offset).all();
  return json({ box, items: results || [], total: Number(countRow?.total || 0), unread: Number(unreadRow?.c || 0), page, limit });
}

async function handleGetMessage(request, env, msgId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const msg = await env.DB.prepare(
    `SELECT m.*, s.mb_nick AS sender_nick, r.mb_nick AS receiver_nick
     FROM messages m LEFT JOIN members s ON m.sender_id = s.mb_id LEFT JOIN members r ON m.receiver_id = r.mb_id WHERE m.msg_id = ?`
  ).bind(msgId).first();
  if (!msg) return json({ error: '쪽지를 찾을 수 없습니다.' }, 404);
  const role = msg.receiver_id === auth.user.mb_id ? 'receiver' : (msg.sender_id === auth.user.mb_id ? 'sender' : null);
  if (!role) return json({ error: '쪽지를 볼 권한이 없습니다.' }, 403);
  if (role === 'receiver' && msg.receiver_deleted) return json({ error: '삭제된 쪽지입니다.' }, 404);
  if (role === 'sender' && msg.sender_deleted) return json({ error: '삭제된 쪽지입니다.' }, 404);
  if (role === 'receiver' && !msg.is_read) {
    await env.DB.prepare("UPDATE messages SET is_read = 1, read_at = datetime('now') WHERE msg_id = ?").bind(msgId).run();
    msg.is_read = 1;
  }
  return json({ message: msg, role });
}

async function handleSendMessage(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const blkIp = await blockIfBlockedIp(request, env, 'message_send');
  if (blkIp) return blkIp;
  const b = await readJsonBody(request);
  const to = String(b?.to || '').trim();
  const subject = String(b?.msg_subject || '').trim().slice(0, 100) || '(제목 없음)';
  const content = String(b?.msg_content || '').trim();
  if (!to) return json({ error: '받는 회원의 아이디 또는 닉네임을 입력하세요.' }, 400);
  if (!content || content.length > 2000) return json({ error: '쪽지 내용은 1~2000자로 입력하세요.' }, 400);
  const rcpt = await env.DB.prepare("SELECT mb_id, mb_nick FROM members WHERE mb_status = 'active' AND (mb_id = ? OR mb_nick = ?) LIMIT 1").bind(to, to).first();
  if (!rcpt) return json({ error: '받는 회원을 찾을 수 없습니다.' }, 404);
  if (rcpt.mb_id === auth.user.mb_id) return json({ error: '자기 자신에게는 쪽지를 보낼 수 없습니다.' }, 400);
  const banned = await findBannedWord(env, `${subject} ${content}`);
  if (banned) {
    await logAudit(env, auth.user.mb_id, 'banned_word_blocked', `쪽지 작성 차단: "${banned}"`);
    return json({ error: `금칙어가 포함되어 있습니다: ${banned}` }, 400);
  }
  const res = await env.DB.prepare('INSERT INTO messages (sender_id, receiver_id, msg_subject, msg_content) VALUES (?, ?, ?, ?)')
    .bind(auth.user.mb_id, rcpt.mb_id, subject, content)
    .run();
  return json({ ok: true, msg_id: res.meta.last_row_id, receiver: rcpt.mb_nick }, 201);
}

async function handleDeleteMessage(request, env, msgId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const msg = await env.DB.prepare('SELECT msg_id, sender_id, receiver_id FROM messages WHERE msg_id = ?').bind(msgId).first();
  if (!msg) return json({ error: '쪽지를 찾을 수 없습니다.' }, 404);
  if (msg.receiver_id === auth.user.mb_id) await env.DB.prepare('UPDATE messages SET receiver_deleted = 1 WHERE msg_id = ?').bind(msgId).run();
  else if (msg.sender_id === auth.user.mb_id) await env.DB.prepare('UPDATE messages SET sender_deleted = 1 WHERE msg_id = ?').bind(msgId).run();
  else return json({ error: '권한이 없습니다.' }, 403);
  return json({ ok: true });
}

async function handleSearchMembers(request, env, url) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const q = (url.searchParams.get('q') || '').trim();
  if (!q) return json({ members: [] });
  const like = `%${q}%`;
  const { results } = await env.DB.prepare("SELECT mb_id, mb_nick, mb_icon, mb_level FROM members WHERE mb_status = 'active' AND (mb_id LIKE ? OR mb_nick LIKE ?) ORDER BY mb_id ASC LIMIT 8").bind(like, like).all();
  return json({ members: results || [] });
}

// =====================================================================
// v4.9: 회원 팝업 메뉴 — 프로필 게시글 · 신고 · 차단 · 아이콘 · 1:1 채팅
// =====================================================================

async function handleMemberPosts(request, env, mbId, url) {
  const member = await env.DB.prepare('SELECT mb_id, mb_nick, mb_icon, mb_level, mb_status, created_at FROM members WHERE mb_id = ?').bind(mbId).first();
  if (!member) return json({ error: '회원을 찾을 수 없습니다.' }, 404);
  const auth = await getCurrentUser(request, env);
  const isSelf = Boolean(auth && auth.user.mb_id === member.mb_id);
  const isAdmin = Boolean(auth && auth.user.mb_level >= 10);
  let isBlocked = false;
  let blockedMe = false;
  if (auth) {
    try {
      const b1 = await env.DB.prepare('SELECT 1 FROM member_blocks WHERE blocker_id = ? AND blocked_id = ?').bind(auth.user.mb_id, mbId).first();
      isBlocked = Boolean(b1);
      const b2 = await env.DB.prepare('SELECT 1 FROM member_blocks WHERE blocker_id = ? AND blocked_id = ?').bind(mbId, auth.user.mb_id).first();
      blockedMe = Boolean(b2);
    } catch (e) {}
  }
  const safeMember = { mb_id: member.mb_id, mb_nick: member.mb_nick, mb_icon: member.mb_icon || '', mb_level: member.mb_level, created_at: member.created_at };
  if (member.mb_status !== 'active' && !isSelf && !isAdmin) {
    return json({ member: safeMember, posts: [], comments: [], post_count: 0, comment_count: 0, is_blocked: isBlocked, blocked_me: blockedMe, is_self: false, inactive: true });
  }
  const [{ results: posts }, { results: comments }, pc, cc] = await Promise.all([
    env.DB.prepare(
      `SELECT p.wr_id, p.bo_table, p.ca_name, p.wr_subject, p.wr_artist, p.wr_youtube_id, p.wr_hit, p.like_count, p.created_at
       FROM posts p WHERE p.mb_id = ? AND p.status != 'hidden' AND p.wr_status = 'published' ORDER BY p.wr_id DESC LIMIT 50`
    ).bind(mbId).all(),
    env.DB.prepare(
      `SELECT c.co_id, c.wr_id, c.co_content, c.created_at, p.wr_subject FROM comments c JOIN posts p ON p.wr_id = c.wr_id
       WHERE c.mb_id = ? AND p.status != 'hidden' AND p.wr_status = 'published' ORDER BY c.co_id DESC LIMIT 50`
    ).bind(mbId).all(),
    env.DB.prepare("SELECT COUNT(*) AS c FROM posts WHERE mb_id = ? AND status != 'hidden' AND wr_status = 'published'").bind(mbId).first(),
    env.DB.prepare("SELECT COUNT(*) AS c FROM comments c JOIN posts p ON p.wr_id = c.wr_id WHERE c.mb_id = ? AND p.status != 'hidden' AND p.wr_status = 'published'").bind(mbId).first(),
  ]);
  return json({
    member: safeMember,
    posts: posts || [],
    comments: comments || [],
    post_count: Number(pc?.c || 0),
    comment_count: Number(cc?.c || 0),
    is_blocked: isBlocked,
    blocked_me: blockedMe,
    is_self: isSelf,
  });
}

async function handleReportMember(request, env, targetId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  if (targetId === auth.user.mb_id) return json({ error: '자기 자신은 신고할 수 없습니다.' }, 400);
  const target = await env.DB.prepare('SELECT mb_id FROM members WHERE mb_id = ?').bind(targetId).first();
  if (!target) return json({ error: '신고할 회원을 찾을 수 없습니다.' }, 404);
  const b = await readJsonBody(request);
  const reason = String(b?.reason || '기타').trim().slice(0, 60) || '기타';
  const detail = String(b?.detail || '').trim().slice(0, 500);
  const dup = await env.DB.prepare("SELECT mr_id FROM member_reports WHERE reporter_id = ? AND target_id = ? AND status = 'pending'").bind(auth.user.mb_id, targetId).first();
  if (dup) return json({ ok: true, duplicated: true, mr_id: dup.mr_id });
  const res = await env.DB.prepare('INSERT INTO member_reports (target_id, reporter_id, reason, detail) VALUES (?, ?, ?, ?)').bind(targetId, auth.user.mb_id, reason, detail).run();
  return json({ ok: true, mr_id: res.meta.last_row_id }, 201);
}

async function handleToggleBlock(request, env, targetId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  if (targetId === auth.user.mb_id) return json({ error: '자기 자신은 차단할 수 없습니다.' }, 400);
  const target = await env.DB.prepare('SELECT mb_id FROM members WHERE mb_id = ?').bind(targetId).first();
  if (!target) return json({ error: '차단할 회원을 찾을 수 없습니다.' }, 404);
  const b = await readJsonBody(request);
  const existing = await env.DB.prepare('SELECT 1 FROM member_blocks WHERE blocker_id = ? AND blocked_id = ?').bind(auth.user.mb_id, targetId).first();
  const blocked = typeof b?.blocked === 'boolean' ? b.blocked : !existing;
  if (blocked) {
    await env.DB.prepare('INSERT OR IGNORE INTO member_blocks (blocker_id, blocked_id) VALUES (?, ?)').bind(auth.user.mb_id, targetId).run();
  } else {
    await env.DB.prepare('DELETE FROM member_blocks WHERE blocker_id = ? AND blocked_id = ?').bind(auth.user.mb_id, targetId).run();
  }
  return json({ ok: true, blocked, target_id: targetId });
}

async function handleMyBlocks(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const { results } = await env.DB.prepare(
    `SELECT m.mb_id, m.mb_nick, m.mb_icon, m.mb_level, b.created_at
     FROM member_blocks b JOIN members m ON m.mb_id = b.blocked_id WHERE b.blocker_id = ? ORDER BY b.created_at DESC`
  ).bind(auth.user.mb_id).all();
  return json({ blocks: results || [] });
}

async function handleSetIcon(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const b = await readJsonBody(request);
  const icon = String(b?.icon || '').trim();
  if (!MEMBER_ICONS.includes(icon)) return json({ error: '선택할 수 없는 아이콘입니다.' }, 400);
  await env.DB.prepare('UPDATE members SET mb_icon = ? WHERE mb_id = ?').bind(icon, auth.user.mb_id).run();
  return json({ ok: true, icon });
}

function chatPair(a, b) {
  return a < b ? [a, b] : [b, a];
}

async function ensureChatRoom(env, a, b) {
  const [ua, ub] = chatPair(a, b);
  await env.DB.prepare('INSERT OR IGNORE INTO direct_chats (user_a, user_b) VALUES (?, ?)').bind(ua, ub).run();
  const row = await env.DB.prepare('SELECT chat_id FROM direct_chats WHERE user_a = ? AND user_b = ?').bind(ua, ub).first();
  return row?.chat_id;
}

async function handleListChats(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const me = auth.user.mb_id;
  const { results } = await env.DB.prepare(
    `SELECT dc.chat_id, dc.last_message_at,
        CASE WHEN dc.user_a = ? THEN dc.user_b ELSE dc.user_a END AS peer_id,
        m.mb_nick AS peer_nick, m.mb_icon AS peer_icon, m.mb_level AS peer_level,
        (SELECT content FROM chat_messages cm WHERE cm.chat_id = dc.chat_id ORDER BY cm.cm_id DESC LIMIT 1) AS last_message,
        (SELECT COUNT(*) FROM chat_messages cm WHERE cm.chat_id = dc.chat_id AND cm.sender_id != ? AND cm.is_read = 0) AS unread
     FROM direct_chats dc LEFT JOIN members m ON m.mb_id = (CASE WHEN dc.user_a = ? THEN dc.user_b ELSE dc.user_a END)
     WHERE dc.user_a = ? OR dc.user_b = ?
     ORDER BY COALESCE(dc.last_message_at, dc.created_at) DESC LIMIT 50`
  ).bind(me, me, me, me, me).all();
  return json({ chats: results || [] });
}

async function handleGetChatMessages(request, env, peerId, url) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const me = auth.user.mb_id;
  if (peerId === me) return json({ error: '자기 자신과는 채팅할 수 없습니다.' }, 400);
  const peer = await env.DB.prepare('SELECT mb_id, mb_nick, mb_icon, mb_level, mb_status FROM members WHERE mb_id = ?').bind(peerId).first();
  if (!peer) return json({ error: '회원을 찾을 수 없습니다.' }, 404);
  const chatId = await ensureChatRoom(env, me, peerId);
  const after = Math.max(0, Number(url.searchParams.get('after') || 0));
  let rows = [];
  if (after > 0) {
    const r = await env.DB.prepare('SELECT cm_id, sender_id, content, is_read, created_at FROM chat_messages WHERE chat_id = ? AND cm_id > ? ORDER BY cm_id ASC LIMIT 200').bind(chatId, after).all();
    rows = r.results || [];
  } else {
    const r = await env.DB.prepare('SELECT * FROM (SELECT cm_id, sender_id, content, is_read, created_at FROM chat_messages WHERE chat_id = ? ORDER BY cm_id DESC LIMIT 100) ORDER BY cm_id ASC').bind(chatId).all();
    rows = r.results || [];
  }
  let blockedByMe = false;
  let blockedMe = false;
  try {
    const b1 = await env.DB.prepare('SELECT 1 FROM member_blocks WHERE blocker_id = ? AND blocked_id = ?').bind(me, peerId).first();
    blockedByMe = Boolean(b1);
    const b2 = await env.DB.prepare('SELECT 1 FROM member_blocks WHERE blocker_id = ? AND blocked_id = ?').bind(peerId, me).first();
    blockedMe = Boolean(b2);
  } catch (e) {}
  if (after === 0) {
    await env.DB.prepare('UPDATE chat_messages SET is_read = 1 WHERE chat_id = ? AND sender_id = ? AND is_read = 0').bind(chatId, peerId).run();
  }
  const messages = rows.map((m) => ({ cm_id: m.cm_id, sender_id: m.sender_id, content: m.content, is_read: m.is_read, created_at: m.created_at, mine: m.sender_id === me }));
  if (after === 0) for (const m of messages) { if (!m.mine) { m.is_read = 1; } }
  return json({
    chat_id: chatId,
    peer: { mb_id: peer.mb_id, mb_nick: peer.mb_nick, mb_icon: peer.mb_icon || '', mb_level: peer.mb_level },
    messages,
    blocked_by_me: blockedByMe,
    blocked_me: blockedMe,
  });
}

async function handleSendChatMessage(request, env, peerId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const blkIp = await blockIfBlockedIp(request, env, 'chat_send');
  if (blkIp) return blkIp;
  const me = auth.user.mb_id;
  if (peerId === me) return json({ error: '자기 자신과는 채팅할 수 없습니다.' }, 400);
  const peer = await env.DB.prepare("SELECT mb_id, mb_nick FROM members WHERE mb_id = ? AND mb_status = 'active'").bind(peerId).first();
  if (!peer) return json({ error: '회원을 찾을 수 없습니다.' }, 404);
  const b = await readJsonBody(request);
  const content = String(b?.content || '').trim();
  if (!content || content.length > 1000) return json({ error: '메시지는 1~1000자로 입력하세요.' }, 400);
  const banned = await findBannedWord(env, content);
  if (banned) {
    await logAudit(env, auth.user.mb_id, 'banned_word_blocked', `1:1 채팅 차단: "${banned}"`);
    return json({ error: `금칙어가 포함되어 있습니다: ${banned}` }, 400);
  }
  const b1 = await env.DB.prepare('SELECT 1 FROM member_blocks WHERE blocker_id = ? AND blocked_id = ?').bind(me, peerId).first();
  if (b1) return json({ error: '차단한 회원에게는 메시지를 보낼 수 없습니다.' }, 403);
  const b2 = await env.DB.prepare('SELECT 1 FROM member_blocks WHERE blocker_id = ? AND blocked_id = ?').bind(peerId, me).first();
  if (b2) return json({ error: '메시지를 보낼 수 없는 회원입니다.' }, 403);
  const chatId = await ensureChatRoom(env, me, peerId);
  const res = await env.DB.prepare('INSERT INTO chat_messages (chat_id, sender_id, content) VALUES (?, ?, ?)').bind(chatId, me, content).run();
  await env.DB.prepare("UPDATE direct_chats SET last_message_at = datetime('now') WHERE chat_id = ?").bind(chatId).run();
  const row = await env.DB.prepare('SELECT cm_id, created_at FROM chat_messages WHERE cm_id = ?').bind(res.meta.last_row_id).first();
  return json({ ok: true, cm_id: res.meta.last_row_id, chat_id: chatId, created_at: row?.created_at || '' }, 201);
}

// --- 포인트 내역 · 스크랩 ------------------------------------------------

async function handleMyPoints(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const { results } = await env.DB.prepare('SELECT po_id, po_point, po_content, ref_type, ref_id, created_at FROM point_logs WHERE mb_id = ? ORDER BY po_id DESC LIMIT 50').bind(auth.user.mb_id).all();
  return json({ points: results || [], total: auth.user.mb_point, guide: POINTS_GUIDE });
}

async function handleToggleScrap(request, env, wrId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const exists = await env.DB.prepare('SELECT 1 FROM scraps WHERE mb_id = ? AND wr_id = ?').bind(auth.user.mb_id, wrId).first();
  if (exists) {
    await env.DB.prepare('DELETE FROM scraps WHERE mb_id = ? AND wr_id = ?').bind(auth.user.mb_id, wrId).run();
    return json({ scrapped: false });
  }
  await env.DB.prepare('INSERT OR IGNORE INTO scraps (mb_id, wr_id) VALUES (?, ?)').bind(auth.user.mb_id, wrId).run();
  return json({ scrapped: true });
}

// --- 신고 · 문의 ---------------------------------------------------------

async function handleCreateReport(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const b = await readJsonBody(request);
  const target_type = b?.target_type === 'comment' ? 'comment' : 'post';
  const target_id = Number(b?.target_id);
  const reason = String(b?.reason || '기타').trim().slice(0, 60) || '기타';
  const detail = String(b?.detail || '').trim().slice(0, 500);
  if (!Number.isInteger(target_id) || target_id <= 0) return json({ error: '신고 대상을 찾을 수 없습니다.' }, 400);
  if (target_type === 'post') {
    const p = await env.DB.prepare('SELECT 1 FROM posts WHERE wr_id = ?').bind(target_id).first();
    if (!p) return json({ error: '신고할 게시글을 찾을 수 없습니다.' }, 404);
  } else {
    const c = await env.DB.prepare('SELECT 1 FROM comments WHERE co_id = ?').bind(target_id).first();
    if (!c) return json({ error: '신고할 댓글을 찾을 수 없습니다.' }, 404);
  }
  const dup = await env.DB.prepare("SELECT rp_id FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'pending'").bind(auth.user.mb_id, target_type, target_id).first();
  if (dup) return json({ ok: true, duplicated: true, rp_id: dup.rp_id });
  const res = await env.DB.prepare('INSERT INTO reports (target_type, target_id, reporter_id, reason, detail) VALUES (?, ?, ?, ?, ?)').bind(target_type, target_id, auth.user.mb_id, reason, detail).run();
  return json({ ok: true, rp_id: res.meta.last_row_id }, 201);
}

async function handleCreateInquiry(request, env) {
  const auth = await getCurrentUser(request, env);
  const b = await readJsonBody(request);
  if (!b) return json({ error: '잘못된 요청 형식입니다.' }, 400);
  const subject = String(b.iq_subject || '').trim();
  const content = String(b.iq_content || '').trim();
  if (!subject || subject.length > 120) return json({ error: '문의 제목은 1~120자로 입력하세요.' }, 400);
  if (!content || content.length > 3000) return json({ error: '문의 내용은 1~3000자로 입력하세요.' }, 400);
  const name = String(b.iq_name || auth?.user.mb_nick || '').trim().slice(0, 40);
  const email = String(b.iq_email || auth?.user.mb_email || '').trim().slice(0, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: '이메일 형식을 확인하세요.' }, 400);
  const res = await env.DB.prepare('INSERT INTO inquiries (mb_id, iq_name, iq_email, iq_subject, iq_content) VALUES (?, ?, ?, ?, ?)')
    .bind(auth?.user.mb_id || null, name, email, subject, content)
    .run();
  return json({ ok: true, iq_id: res.meta.last_row_id }, 201);
}

// --- 인기 검색어 ---------------------------------------------------------

async function handleSearchLog(request, env) {
  const b = await readJsonBody(request);
  const q = String(b?.q || '').trim().slice(0, 60);
  if (q.length < 2) return json({ ok: true });
  await env.DB.prepare('INSERT INTO search_logs (keyword) VALUES (?)').bind(q).run();
  return json({ ok: true });
}

async function handlePopularKeywords(env) {
  const { results } = await env.DB.prepare("SELECT keyword, COUNT(*) AS cnt FROM search_logs WHERE created_at >= datetime('now','-7 days') GROUP BY keyword ORDER BY cnt DESC, MAX(sl_id) DESC LIMIT 10").all();
  return json({ keywords: results || [] });
}

// --- 장르관 · 컬렉션관 ---------------------------------------------------

async function handleGenres(env) {
  // v4.8: 장르관 카드도 차트관(장르별)과 같은 단곡 기준(SINGLE_SQL) — 논스톱 모음 제외, 곡 수 일치
  const { results: genres } = await env.DB.prepare(SINGLE_GENRE_COUNT_SQL).all();
  const out = [];
  for (const g of genres || []) {
    const top = await env.DB.prepare(`SELECT p.wr_id, p.wr_subject, p.wr_artist, p.wr_youtube_id, p.wr_hit FROM posts p WHERE p.bo_table = 'music' AND p.status = 'active' AND p.wr_status = 'published' AND ${SINGLE_SQL} AND p.ca_name = ? ORDER BY p.wr_hit DESC, p.wr_id DESC LIMIT 4`).bind(g.ca_name).all();
    out.push({ ca_name: g.ca_name, cnt: g.cnt, top: top.results || [] });
  }
  return json({ genres: out });
}

// 분위기 · 상황 · 목적 전용 컬렉션 8종 (장르관 · 시대관과 겹치지 않게)
// - tags: 쉼표로 구분된 태그와 '정확히 일치'할 때만 매칭 (',' || tags || ',' LIKE '%,태그,%')
//   → 부분 문자열 매칭으로 '댄스'가 '댄스스포츠'에 걸리는 오매칭 방지
// - ca_names: 장르(ca_name) 일치 (연주곡 · 재즈 등)
// - min_hits: 조회수 기준 (시대를 넘는 입문 명곡)
const COLLECTION_DEFS = [
  { slug: 'drive', title: '드라이브', desc: '창을 열고 달리며 듣기 좋은 신나는 템포 · 디스코 · 팝 · 록', tags: ['드라이브', '디스코', '신나는곡', '댄스팝', '올드팝', '브릿팝', 'Thriller'] },
  { slug: 'ballad', title: '감성 발라드', desc: '밤에 조용히 듣기 좋은 잔잔한 감성 곡', tags: ['발라드', '록발라드', '영화음악'] },
  { slug: 'focus', title: '집중 · 휴식', desc: '공부 · 작업 · 휴식에 어울리는 피아노 · 연주곡 · 로파이 · 카페 음악', tags: ['피아노', '휴식', '집중', '로파이', '카페', '작업'], ca_names: ['Soundtrack / Instrumental', 'Classical'] },
  { slug: 'dance', title: '신나는 댄스', desc: '에너지 넘치는 파티 · 리듬 곡', tags: ['댄스', '디스코', '댄스팝', '신나는곡', '1세대 아이돌', '아이돌', '힙합', '뉴잭스윙', '걸그룹', 'K-pop'] },
  { slug: 'retro', title: '레트로 감성', desc: '추억의 올드팝과 레트로 무드', tags: ['레트로', '7080', '추억', '올드팝', '1970년대', '1980년대'] },
  { slug: 'dance-sport', title: '댄스스포츠 연습곡', desc: '왈츠 · 룸바 · 지터벅 · 차차차 — 연습용 리듬', tags: ['댄스스포츠', '왈츠', '룸바', '지터벅', '차차차', '연습곡', '볼룸'] },
  { slug: 'cafe-jazz', title: '카페 · 재즈', desc: '재즈 · 스윙 · 라틴 무드로 채우는 카페 음악', tags: ['재즈', '스윙', '라틴', '볼레로', '로파이', '카페', '소울'], ca_names: ['Jazz'] },
  { slug: 'classics', title: '시대를 넘는 입문 명곡', desc: '조회수와 인지도가 높은 대표 명곡 모음', tags: ['명곡', '일본명곡', '록명곡', '클래식록'], min_hits: 100 },
];

function collectionWhere(def) {
  const clauses = [];
  const params = [];
  for (const t of def.tags || []) { clauses.push("(',' || p.tags || ',') LIKE ?"); params.push(`%,${t},%`); }
  for (const c of def.ca_names || []) { clauses.push('p.ca_name = ?'); params.push(c); }
  if (def.min_hits) { clauses.push('p.wr_hit >= ?'); params.push(def.min_hits); }
  return { sql: clauses.length ? `(${clauses.join(' OR ')})` : '1=0', params };
}

async function handleCollections(url, env) {
  const slug = (url.searchParams.get('slug') || '').trim();
  const base = "p.bo_table = 'music' AND p.status = 'active' AND p.wr_status = 'published'";
  // 상세: /api/collections?slug=drive → 해당 컬렉션 전체 목록 (클릭 시 필터된 목록)
  if (slug) {
    const def = COLLECTION_DEFS.find((d) => d.slug === slug);
    if (!def) return json({ error: '컬렉션을 찾을 수 없습니다.' }, 404);
    const where = collectionWhere(def);
    const [cntRow, itemsRes] = await Promise.all([
      env.DB.prepare(`SELECT COUNT(*) AS cnt FROM posts p WHERE ${base} AND ${where.sql}`).bind(...where.params).first(),
      env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE ${base} AND ${where.sql} ORDER BY p.wr_hit DESC, p.wr_id DESC LIMIT 100`).bind(...where.params).all(),
    ]);
    return json({ collection: { slug: def.slug, title: def.title, desc: def.desc, tags: def.tags, cnt: Number(cntRow?.cnt || 0), items: itemsRes.results || [] } });
  }
  const collections = [];
  for (const def of COLLECTION_DEFS) {
    const where = collectionWhere(def);
    const cntRow = await env.DB.prepare(`SELECT COUNT(*) AS cnt FROM posts p WHERE ${base} AND ${where.sql}`).bind(...where.params).first();
    const top = await env.DB.prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE ${base} AND ${where.sql} ORDER BY p.wr_hit DESC, p.wr_id DESC LIMIT 4`).bind(...where.params).all();
    collections.push({ slug: def.slug, title: def.title, desc: def.desc, tags: def.tags, cnt: Number(cntRow?.cnt || 0), top: top.results || [] });
  }
  const { results: tagRows } = await env.DB.prepare("SELECT tags FROM posts WHERE bo_table='music' AND status='active' AND wr_status='published' AND tags != ''").all();
  const tagMap = new Map();
  for (const r of tagRows || []) {
    for (const t of String(r.tags).split(',').map((x) => x.trim()).filter(Boolean)) tagMap.set(t, (tagMap.get(t) || 0) + 1);
  }
  const tags = Array.from(tagMap.entries()).map(([name, cnt]) => ({ name, cnt })).sort((a, b) => b.cnt - a.cnt).slice(0, 30);
  return json({ collections: collections.filter((c) => c.cnt > 0), tags });
}

// --- 관리자 8번째 탭: 신고 · 문의 · 보안 ---------------------------------

async function handleAdminListReports(request, env, url) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const status = (url.searchParams.get('status') || '').trim();
  const conds = [];
  const params = [];
  if (status) { conds.push('r.status = ?'); params.push(status); }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const { results } = await env.DB.prepare(
    `SELECT r.rp_id, r.target_type, r.target_id, r.reporter_id, r.reason, r.detail, r.status, r.handler_id, r.handled_at, r.created_at,
            m.mb_nick AS reporter_nick,
            CASE WHEN r.target_type = 'post' THEN (SELECT wr_subject FROM posts p WHERE p.wr_id = r.target_id)
                 ELSE (SELECT substr(co_content, 1, 60) FROM comments c WHERE c.co_id = r.target_id) END AS target_label
     FROM reports r LEFT JOIN members m ON r.reporter_id = m.mb_id ${where} ORDER BY r.rp_id DESC LIMIT 100`
  ).bind(...params).all();
  return json({ reports: results || [] });
}

async function handleAdminUpdateReport(request, env, rpId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const b = await readJsonBody(request);
  const status = ['pending', 'resolved', 'dismissed'].includes(b?.status) ? b.status : null;
  if (!status) return json({ error: '유효하지 않은 처리 상태입니다.' }, 400);
  await env.DB.prepare("UPDATE reports SET status = ?, handler_id = ?, handled_at = datetime('now') WHERE rp_id = ?").bind(status, adminAuth.user.mb_id, rpId).run();
  await logAudit(env, adminAuth.user.mb_id, 'report', `신고 #${rpId} → ${status}`);
  return json({ ok: true });
}

async function handleAdminListInquiries(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const { results } = await env.DB.prepare('SELECT iq_id, mb_id, iq_name, iq_email, iq_subject, iq_content, status, answer, answered_at, created_at FROM inquiries ORDER BY iq_id DESC LIMIT 100').all();
  return json({ inquiries: results || [] });
}

async function handleAdminAnswerInquiry(request, env, iqId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const b = await readJsonBody(request);
  const answer = String(b?.answer || '').trim().slice(0, 2000);
  const status = answer ? 'answered' : 'pending';
  await env.DB.prepare("UPDATE inquiries SET answer = ?, status = ?, answered_at = CASE WHEN ? = 'answered' THEN datetime('now') ELSE NULL END WHERE iq_id = ?").bind(answer, status, status, iqId).run();
  await logAudit(env, adminAuth.user.mb_id, 'inquiry', `문의 #${iqId} 답변 ${status}`);
  return json({ ok: true, status });
}

async function handleAdminLogs(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const [la, al] = await Promise.all([
    env.DB.prepare('SELECT attempt_key, fail_count, locked_until, updated_at FROM login_attempts ORDER BY updated_at DESC LIMIT 20').all(),
    env.DB.prepare('SELECT audit_id, mb_id, action, detail, created_at FROM audit_logs ORDER BY audit_id DESC LIMIT 50').all(),
  ]);
  return json({ login_attempts: la.results || [], audit_logs: al.results || [] });
}

async function handleAdminListBannedWords(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const { results } = await env.DB.prepare('SELECT bw_id, word, created_at FROM banned_words ORDER BY bw_id DESC LIMIT 200').all();
  return json({ words: results || [] });
}

async function handleAdminAddBannedWord(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const b = await readJsonBody(request);
  const word = String(b?.word || '').trim().slice(0, 40);
  if (!word) return json({ error: '금칙어를 입력하세요.' }, 400);
  await env.DB.prepare('INSERT OR IGNORE INTO banned_words (word) VALUES (?)').bind(word).run();
  await logAudit(env, adminAuth.user.mb_id, 'banned_word', `추가: ${word}`);
  return json({ ok: true }, 201);
}

async function handleAdminDeleteBannedWord(request, env, bwId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  await env.DB.prepare('DELETE FROM banned_words WHERE bw_id = ?').bind(bwId).run();
  await logAudit(env, adminAuth.user.mb_id, 'banned_word', `삭제: #${bwId}`);
  return json({ ok: true });
}

// =====================================================================
// v5.1: /shop 음악 장비 제휴샵 · 방문 통계 · 배너/팝업 · 보안(IP 차단·금칙어·백업)
//   · 신규 테이블: shop_items · page_views · visitor_days · banners · blocked_ips
//   · 관리자 5종 업그레이드: boards(게시판·메뉴) / integrations(외부 키·광고)
//     / analytics(방문자·인기곡) / banners(히어로 고정·팝업·띠배너) / security(IP·금칙어·백업)
// =====================================================================

// --- /shop (공개) --------------------------------------------------------

async function handleShop(env) {
  const { results } = await env.DB.prepare(
    'SELECT si_id, si_slug, category, category_label, name, price, price_note, rating, review_count, delivery, affiliate_url, image_url, tagline, sort_order FROM shop_items WHERE is_visible = 1 ORDER BY sort_order ASC, si_id ASC'
  ).all();
  const items = (results || []).map((it) => ({
    ...it,
    category_label: SHOP_CATEGORY_LABELS[it.category] || it.category_label || it.category,
  }));
  const counts = {};
  for (const it of items) counts[it.category] = (counts[it.category] || 0) + 1;
  const categories = [];
  for (const key of Object.keys(SHOP_CATEGORY_LABELS)) {
    if (counts[key]) categories.push({ key, label: SHOP_CATEGORY_LABELS[key], count: counts[key] });
  }
  for (const key of Object.keys(counts)) {
    if (!SHOP_CATEGORY_LABELS[key]) {
      const first = items.find((x) => x.category === key);
      categories.push({ key, label: first?.category_label || key, count: counts[key] });
    }
  }
  return json({
    items,
    categories,
    total: items.length,
    disclosure: SHOP_DISCLOSURE,
    price_notice: SHOP_PRICE_NOTICE,
  });
}

// --- 방문 통계 (경량 일별 카운터) ------------------------------------------

async function handlePageView(request, env, ctx) {
  try {
    const body = await readJsonBody(request);
    const p = String(body?.path || '/').slice(0, 120);
    if (!p.startsWith('/') || p.startsWith('/api/')) return json({ ok: true });
    const today = kstDateKey();
    const cookies = parseCookies(request.headers.get('Cookie'));
    let vid = String(cookies[VISITOR_COOKIE] || '');
    let extra = {};
    if (!/^[a-zA-Z0-9-]{8,40}$/.test(vid)) {
      vid = crypto.randomUUID();
      extra = { 'Set-Cookie': `${VISITOR_COOKIE}=${encodeURIComponent(vid)}; Path=/; SameSite=Lax; Max-Age=${365 * 86400}` };
    }
    // 요청 응답을 블로킹하지 않도록 D1 기록은 ctx.waitUntil 로 비동기 실행 (로컬 하네스처럼 ctx 가 없으면 동기 대기)
    const record = (async () => {
      await env.DB.prepare(
        "INSERT INTO page_views (pv_date, pv_views, pv_visitors, updated_at) VALUES (?, 1, 0, datetime('now')) ON CONFLICT(pv_date) DO UPDATE SET pv_views = pv_views + 1, updated_at = datetime('now')"
      ).bind(today).run();
      const ins = await env.DB.prepare('INSERT OR IGNORE INTO visitor_days (vd_date, vd_vid) VALUES (?, ?)').bind(today, vid).run();
      if (Number(ins?.meta?.changes || 0) > 0) {
        await env.DB.prepare('UPDATE page_views SET pv_visitors = pv_visitors + 1 WHERE pv_date = ?').bind(today).run();
      }
    })();
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(record.catch((e) => console.error('pageview record:', e)));
      return json({ ok: true }, 200, extra);
    }
    await record;
    return json({ ok: true }, 200, extra);
  } catch (e) {
    console.error('pageview:', e);
    return json({ ok: false }, 200);
  }
}

// --- 배너 · 팝업 · 공지 ---------------------------------------------------

function bannerInDateRange(b, today) {
  if (!b) return false;
  if (b.bn_start_at && String(b.bn_start_at) > today) return false;
  if (b.bn_end_at && String(b.bn_end_at) < today) return false;
  return true;
}

async function handlePublicBanners(env) {
  const today = kstDateKey();
  const { results } = await env.DB.prepare(
    'SELECT bn_id, bn_type, bn_title, bn_content, bn_link, bn_link_label, bn_start_at, bn_end_at, bn_sort FROM banners WHERE bn_active = 1 ORDER BY bn_sort ASC, bn_id DESC'
  ).all();
  const rows = (results || []).filter((b) => bannerInDateRange(b, today));
  return json({
    popups: rows.filter((b) => b.bn_type === 'popup'),
    strip: rows.find((b) => b.bn_type === 'strip') || null,
    today,
  });
}

function normBannerBody(b, existing) {
  const pick = (k, max) => (b && b[k] !== undefined ? String(b[k] ?? '').trim().slice(0, max) : String(existing?.[k] ?? ''));
  const dateOk = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '');
  const typeRaw = b && b.bn_type !== undefined ? String(b.bn_type) : String(existing?.bn_type || 'popup');
  return {
    bn_type: typeRaw === 'strip' ? 'strip' : 'popup',
    bn_title: pick('bn_title', 120),
    bn_content: pick('bn_content', 2000),
    bn_link: pick('bn_link', 300),
    bn_link_label: pick('bn_link_label', 40),
    bn_start_at: dateOk(pick('bn_start_at', 10)),
    bn_end_at: dateOk(pick('bn_end_at', 10)),
    bn_active: b && b.bn_active !== undefined ? (Number(b.bn_active) ? 1 : 0) : Number(existing?.bn_active ?? 1),
    bn_sort: b && b.bn_sort !== undefined ? Number(b.bn_sort) || 0 : Number(existing?.bn_sort || 0),
  };
}

async function handleAdminListBanners(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const { results } = await env.DB.prepare('SELECT * FROM banners ORDER BY bn_type ASC, bn_sort ASC, bn_id DESC').all();
  const s = await loadSettingsMap(env);
  const fid = Number(s.hero_fixed_wr_id || 0);
  let hero_fixed = null;
  if (fid > 0) {
    hero_fixed = await env.DB.prepare('SELECT wr_id, wr_subject, wr_artist, ca_name, wr_youtube_id FROM posts WHERE wr_id = ?').bind(fid).first();
  }
  return json({ banners: results || [], hero_fixed: hero_fixed || null, hero_fixed_wr_id: fid || '' });
}

async function handleAdminCreateBanner(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const b = await readJsonBody(request);
  if (!b) return json({ error: '잘못된 요청입니다.' }, 400);
  const v = normBannerBody(b, null);
  if (!v.bn_title && !v.bn_content) return json({ error: '제목 또는 내용을 입력하세요.' }, 400);
  if (v.bn_link && !/^(https?:\/\/|\/)/.test(v.bn_link)) return json({ error: '링크는 https:// 또는 / 로 시작해야 합니다.' }, 400);
  if (v.bn_start_at && v.bn_end_at && v.bn_start_at > v.bn_end_at) return json({ error: '노출 시작일이 종료일보다 늦습니다.' }, 400);
  const res = await env.DB.prepare(
    'INSERT INTO banners (bn_type, bn_title, bn_content, bn_link, bn_link_label, bn_start_at, bn_end_at, bn_active, bn_sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(v.bn_type, v.bn_title, v.bn_content, v.bn_link, v.bn_link_label, v.bn_start_at, v.bn_end_at, v.bn_active, v.bn_sort).run();
  const newId = res.meta.last_row_id;
  if (v.bn_type === 'strip' && v.bn_active) {
    await env.DB.prepare("UPDATE banners SET bn_active = 0 WHERE bn_type = 'strip' AND bn_id != ?").bind(newId).run();
  }
  await logAudit(env, adminAuth.user.mb_id, 'banner', `배너 추가: #${newId} ${v.bn_type} ${v.bn_title}`.slice(0, 200));
  return json({ ok: true, bn_id: newId }, 201);
}

async function handleAdminUpdateBanner(request, env, bnId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const existing = await env.DB.prepare('SELECT * FROM banners WHERE bn_id = ?').bind(bnId).first();
  if (!existing) return json({ error: '배너를 찾을 수 없습니다.' }, 404);
  const b = await readJsonBody(request);
  const v = normBannerBody(b, existing);
  if (!v.bn_title && !v.bn_content) return json({ error: '제목 또는 내용을 입력하세요.' }, 400);
  if (v.bn_link && !/^(https?:\/\/|\/)/.test(v.bn_link)) return json({ error: '링크는 https:// 또는 / 로 시작해야 합니다.' }, 400);
  if (v.bn_start_at && v.bn_end_at && v.bn_start_at > v.bn_end_at) return json({ error: '노출 시작일이 종료일보다 늦습니다.' }, 400);
  await env.DB.prepare(
    "UPDATE banners SET bn_type=?, bn_title=?, bn_content=?, bn_link=?, bn_link_label=?, bn_start_at=?, bn_end_at=?, bn_active=?, bn_sort=?, updated_at=datetime('now') WHERE bn_id=?"
  ).bind(v.bn_type, v.bn_title, v.bn_content, v.bn_link, v.bn_link_label, v.bn_start_at, v.bn_end_at, v.bn_active, v.bn_sort, bnId).run();
  if (v.bn_type === 'strip' && v.bn_active) {
    await env.DB.prepare("UPDATE banners SET bn_active = 0 WHERE bn_type = 'strip' AND bn_id != ?").bind(bnId).run();
  }
  await logAudit(env, adminAuth.user.mb_id, 'banner', `배너 수정: #${bnId} ${v.bn_type} active=${v.bn_active}`.slice(0, 200));
  return json({ ok: true, bn_id: bnId });
}

async function handleAdminDeleteBanner(request, env, bnId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  await env.DB.prepare('DELETE FROM banners WHERE bn_id = ?').bind(bnId).run();
  await logAudit(env, adminAuth.user.mb_id, 'banner', `배너 삭제: #${bnId}`);
  return json({ ok: true });
}

// --- 관리자: 게시판 전체 목록 (숨김 포함) ---------------------------------

async function handleAdminListBoards(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const { results } = await env.DB.prepare(
    'SELECT b.*, (SELECT COUNT(*) FROM posts p WHERE p.bo_table = b.bo_table) AS post_count FROM boards b ORDER BY b.bo_order ASC, b.rowid ASC'
  ).all();
  return json({ boards: results || [] });
}

// --- 관리자: 외부 키 · 광고 연동 상태 (시크릿 평문은 절대 반환하지 않음) ----

async function handleAdminIntegrations(request, env, url) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const oauth = {};
  for (const p of OAUTH_PROVIDERS) {
    const c = oauthCreds(env, p);
    oauth[p] = {
      key: p,
      label: OAUTH_LABELS[p],
      configured: isOAuthConfigured(env, p),
      client_id_set: Boolean(c.clientId),
      client_secret_set: Boolean(c.clientSecret),
      redirect_uri: oauthRedirectUri(url, p),
      env_keys: OAUTH_ENV_KEYS[p],
    };
  }
  const s = await loadSettingsMap(env);
  const has = (k) => Boolean(String(env[k] || '').trim());
  return json({
    origin: url.origin,
    oauth,
    turnstile: {
      configured: has('TURNSTILE_SITE_KEY') && has('TURNSTILE_SECRET_KEY'),
      site_key_set: has('TURNSTILE_SITE_KEY'),
      secret_key_set: has('TURNSTILE_SECRET_KEY'),
      env_keys: ['TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY'],
    },
    kakao_js: { configured: has('KAKAO_JS_KEY'), env_keys: ['KAKAO_JS_KEY'] },
    resend: { configured: has('RESEND_API_KEY'), from_set: has('RESEND_FROM'), env_keys: ['RESEND_API_KEY', 'RESEND_FROM'] },
    youtube_api: { configured: has('YOUTUBE_API_KEY'), env_keys: ['YOUTUBE_API_KEY'] },
    agent_api: { configured: has('AGENT_API_KEYS'), env_keys: ['AGENT_API_KEYS'] },
    ads: {
      adsense_enabled: s.adsense_enabled || '0',
      adsense_client: s.adsense_client || '',
      adsense_slot_top: s.adsense_slot_top || '',
      adsense_slot_bottom: s.adsense_slot_bottom || '',
      coupang_enabled: s.coupang_enabled || '0',
      coupang_partner_id: s.coupang_partner_id || '',
      coupang_banner_id: s.coupang_banner_id || '',
      ga4_enabled: s.ga4_enabled || '0',
      ga4_id: s.ga4_id || '',
    },
  });
}

// --- 관리자: 방문자 · 인기곡 통계 대시보드 ---------------------------------

async function handleAdminAnalytics(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const days = [];
  for (let i = 13; i >= 0; i--) {
    days.push(new Date(Date.now() - i * 86400000 + 9 * 3600000).toISOString().slice(0, 10));
  }
  const from = days[0];
  const today = days[days.length - 1];
  const [pvRes, songsRes, kwRes, summaryRes, genreRes, boardRes] = await Promise.all([
    env.DB.prepare('SELECT pv_date, pv_views, pv_visitors FROM page_views WHERE pv_date >= ? ORDER BY pv_date ASC').bind(from).all(),
    env.DB.prepare(
      "SELECT wr_id, wr_subject, wr_artist, ca_name, wr_hit, COALESCE(play_count, 0) AS play_count, COALESCE(like_count, 0) AS like_count FROM posts WHERE bo_table = 'music' AND status = 'active' AND wr_status = 'published' ORDER BY (wr_hit + COALESCE(play_count, 0) * 2) DESC, wr_hit DESC LIMIT 10"
    ).all(),
    env.DB.prepare("SELECT keyword, COUNT(*) AS cnt FROM search_logs WHERE created_at >= datetime('now', '-30 days') GROUP BY keyword ORDER BY cnt DESC, MAX(sl_id) DESC LIMIT 10").all(),
    env.DB.prepare(
      `SELECT
        (SELECT COUNT(*) FROM members) AS total_members,
        (SELECT COUNT(*) FROM members WHERE created_at >= datetime('now', '-7 days')) AS new_members_7d,
        (SELECT COUNT(*) FROM members WHERE created_at >= datetime('now', '-30 days')) AS new_members_30d,
        (SELECT COUNT(*) FROM posts) AS total_posts,
        (SELECT COUNT(*) FROM posts WHERE created_at >= datetime('now', '-7 days')) AS posts_7d,
        (SELECT COUNT(*) FROM comments) AS total_comments,
        (SELECT COUNT(*) FROM comments WHERE created_at >= datetime('now', '-7 days')) AS comments_7d,
        (SELECT COALESCE(SUM(wr_hit), 0) FROM posts) AS total_views,
        (SELECT COUNT(*) FROM shop_items WHERE is_visible = 1) AS shop_items`
    ).first(),
    env.DB.prepare("SELECT COALESCE(NULLIF(ca_name, ''), '미분류') AS name, COUNT(*) AS cnt FROM posts WHERE bo_table = 'music' AND status = 'active' AND wr_status = 'published' GROUP BY name ORDER BY cnt DESC").all(),
    env.DB.prepare('SELECT bo_table AS name, COUNT(*) AS cnt FROM posts GROUP BY bo_table ORDER BY cnt DESC').all(),
  ]);
  const byDate = {};
  for (const r of pvRes.results || []) byDate[r.pv_date] = r;
  const daily = days.map((d) => ({ date: d, views: Number(byDate[d]?.pv_views || 0), visitors: Number(byDate[d]?.pv_visitors || 0) }));
  const totals14 = daily.reduce((a, d) => ({ views: a.views + d.views, visitors: a.visitors + d.visitors }), { views: 0, visitors: 0 });
  const todayRow = daily[daily.length - 1] || { views: 0, visitors: 0 };
  const s = summaryRes || {};
  return json({
    today,
    range: { from, to: today },
    daily,
    totals_14d: totals14,
    today_stats: todayRow,
    top_songs: songsRes.results || [],
    top_keywords: kwRes.results || [],
    summary: {
      total_members: Number(s.total_members || 0),
      new_members_7d: Number(s.new_members_7d || 0),
      new_members_30d: Number(s.new_members_30d || 0),
      total_posts: Number(s.total_posts || 0),
      posts_7d: Number(s.posts_7d || 0),
      total_comments: Number(s.total_comments || 0),
      comments_7d: Number(s.comments_7d || 0),
      total_views: Number(s.total_views || 0),
      shop_items: Number(s.shop_items || 0),
    },
    genres: genreRes.results || [],
    boards: boardRes.results || [],
  });
}

// --- 보안: IP 차단 --------------------------------------------------------

async function blockIfBlockedIp(request, env, where) {
  try {
    const ip = clientIp(request);
    if (!ip || ip === 'unknown') return null;
    const row = await env.DB.prepare('SELECT bi_id FROM blocked_ips WHERE bi_ip = ?').bind(ip).first();
    if (!row) return null;
    let mbId = 'guest';
    try { const auth = await getCurrentUser(request, env); if (auth) mbId = auth.user.mb_id; } catch (e) {}
    await logAudit(env, mbId, 'ip_blocked', `${where} ip=${ip}`.slice(0, 200));
    return json({ error: '접근이 차단된 IP입니다.' }, 403);
  } catch (e) {
    return null;
  }
}

async function handleAdminListBlockedIps(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const { results } = await env.DB.prepare('SELECT bi_id, bi_ip, bi_reason, created_at FROM blocked_ips ORDER BY bi_id DESC LIMIT 300').all();
  return json({ blocked_ips: results || [] });
}

async function handleAdminAddBlockedIp(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const b = await readJsonBody(request);
  const ip = String(b?.ip || '').trim().slice(0, 45);
  const reason = String(b?.reason || '').trim().slice(0, 200);
  if (!/^[0-9a-fA-F:.]{3,45}$/.test(ip)) return json({ error: '올바른 IP 주소(IPv4/IPv6)를 입력하세요.' }, 400);
  const res = await env.DB.prepare('INSERT OR IGNORE INTO blocked_ips (bi_ip, bi_reason) VALUES (?, ?)').bind(ip, reason).run();
  if (Number(res?.meta?.changes || 0) === 0) return json({ error: '이미 차단 목록에 있는 IP입니다.' }, 409);
  await logAudit(env, adminAuth.user.mb_id, 'blocked_ip', `IP 차단 추가: ${ip} ${reason}`.slice(0, 200));
  return json({ ok: true }, 201);
}

async function handleAdminDeleteBlockedIp(request, env, biId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  await env.DB.prepare('DELETE FROM blocked_ips WHERE bi_id = ?').bind(biId).run();
  await logAudit(env, adminAuth.user.mb_id, 'blocked_ip', `IP 차단 해제: #${biId}`);
  return json({ ok: true });
}

// --- 관리자: 장비샵 상품 CRUD ----------------------------------------------

async function handleAdminListShop(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const { results } = await env.DB.prepare('SELECT * FROM shop_items ORDER BY sort_order ASC, si_id ASC').all();
  const s = await loadSettingsMap(env);
  return json({ items: results || [], disclosure: SHOP_DISCLOSURE, price_notice: SHOP_PRICE_NOTICE, coupang_partner_id: s.coupang_partner_id || '' });
}

function normShopBody(b, existing) {
  const pick = (k, max) => (b && b[k] !== undefined ? String(b[k] ?? '').trim().slice(0, max) : String(existing?.[k] ?? ''));
  const cat = pick('category', 30) || 'headphones';
  return {
    category: cat,
    category_label: SHOP_CATEGORY_LABELS[cat] || pick('category_label', 60) || cat,
    name: pick('name', 200),
    price: Math.max(0, Math.round(Number(b?.price !== undefined ? b.price : existing?.price || 0) || 0)),
    price_note: pick('price_note', 300),
    rating: Math.max(0, Math.min(5, Number(b?.rating !== undefined ? b.rating : existing?.rating || 0) || 0)),
    review_count: Math.max(0, Math.round(Number(b?.review_count !== undefined ? b.review_count : existing?.review_count || 0) || 0)),
    delivery: pick('delivery', 60),
    affiliate_url: pick('affiliate_url', 500),
    image_url: pick('image_url', 500),
    tagline: pick('tagline', 300),
    sort_order: b && b.sort_order !== undefined ? Number(b.sort_order) || 0 : Number(existing?.sort_order || 0),
    is_visible: b && b.is_visible !== undefined ? (Number(b.is_visible) ? 1 : 0) : Number(existing?.is_visible ?? 1),
  };
}

async function handleAdminCreateShopItem(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const b = await readJsonBody(request);
  if (!b) return json({ error: '잘못된 요청입니다.' }, 400);
  const v = normShopBody(b, null);
  if (!v.name) return json({ error: '상품명을 입력하세요.' }, 400);
  if (!/^(https?:\/\/|\/)/.test(v.affiliate_url)) return json({ error: '제휴 링크(affiliate_url)는 https:// 로 시작해야 합니다.' }, 400);
  let slug = String(b.si_slug || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 60);
  if (!slug) slug = `item-${Date.now().toString(36)}`;
  const exist = await env.DB.prepare('SELECT si_id FROM shop_items WHERE si_slug = ?').bind(slug).first();
  if (exist) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
  if (!b.sort_order && b.sort_order !== 0) {
    const mx = await env.DB.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM shop_items').first();
    v.sort_order = Number(mx?.m || 0) + 1;
  }
  const res = await env.DB.prepare(
    'INSERT INTO shop_items (si_slug, category, category_label, name, price, price_note, rating, review_count, delivery, affiliate_url, image_url, tagline, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(slug, v.category, v.category_label, v.name, v.price, v.price_note, v.rating, v.review_count, v.delivery, v.affiliate_url, v.image_url, v.tagline, v.sort_order, v.is_visible).run();
  await logAudit(env, adminAuth.user.mb_id, 'shop', `상품 추가: ${v.name}`.slice(0, 200));
  return json({ ok: true, si_id: res.meta.last_row_id, si_slug: slug }, 201);
}

async function handleAdminUpdateShopItem(request, env, siId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const existing = await env.DB.prepare('SELECT * FROM shop_items WHERE si_id = ?').bind(siId).first();
  if (!existing) return json({ error: '상품을 찾을 수 없습니다.' }, 404);
  const b = await readJsonBody(request);
  const v = normShopBody(b, existing);
  if (!v.name) return json({ error: '상품명을 입력하세요.' }, 400);
  if (!/^(https?:\/\/|\/)/.test(v.affiliate_url)) return json({ error: '제휴 링크(affiliate_url)는 https:// 로 시작해야 합니다.' }, 400);
  await env.DB.prepare(
    "UPDATE shop_items SET category=?, category_label=?, name=?, price=?, price_note=?, rating=?, review_count=?, delivery=?, affiliate_url=?, image_url=?, tagline=?, sort_order=?, is_visible=?, updated_at=datetime('now') WHERE si_id=?"
  ).bind(v.category, v.category_label, v.name, v.price, v.price_note, v.rating, v.review_count, v.delivery, v.affiliate_url, v.image_url, v.tagline, v.sort_order, v.is_visible, siId).run();
  await logAudit(env, adminAuth.user.mb_id, 'shop', `상품 수정: #${siId} ${v.name}`.slice(0, 200));
  return json({ ok: true, si_id: siId });
}

async function handleAdminDeleteShopItem(request, env, siId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const existing = await env.DB.prepare('SELECT si_id, name FROM shop_items WHERE si_id = ?').bind(siId).first();
  if (!existing) return json({ error: '상품을 찾을 수 없습니다.' }, 404);
  await env.DB.prepare('DELETE FROM shop_items WHERE si_id = ?').bind(siId).run();
  await logAudit(env, adminAuth.user.mb_id, 'shop', `상품 삭제: #${siId} ${existing.name}`.slice(0, 200));
  return json({ ok: true });
}

// --- 관리자: 원클릭 백업 (JSON 다운로드 · 민감 정보 절대 제외) ---------------

async function handleAdminBackup(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const tables = ['boards', 'posts', 'artists', 'site_settings', 'shop_items', 'banners', 'blocked_ips', 'banned_words'];
  const data = {};
  for (const t of tables) {
    try {
      const { results } = await env.DB.prepare(`SELECT * FROM ${t}`).all();
      data[t] = results || [];
    } catch (e) {
      data[t] = [];
    }
  }
  // 시크릿성 설정 키는 절대 내보내지 않는다 (비밀번호 해시·세션 토큰·OAuth 시크릿이 든 테이블도 제외)
  data.site_settings = (data.site_settings || []).filter((r) => !/secret|token|password|api_key/i.test(String(r.setting_key || '')));
  const stamp = new Date(Date.now() + 9 * 3600000).toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const payload = {
    meta: {
      exported_at: new Date().toISOString(),
      app_version: APP_VERSION,
      tables: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])),
      note: 'OMP 원클릭 백업 — 비밀번호 해시·세션 토큰·OAuth 시크릿·member_oauth·sessions·members 는 포함하지 않았습니다.',
    },
    data,
  };
  await logAudit(env, adminAuth.user.mb_id, 'backup', `백업 다운로드 (${Object.keys(data).join(', ')})`.slice(0, 300));
  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="omp-backup-${stamp}.json"`,
      'Cache-Control': 'no-store',
      ...SECURITY_HEADERS,
    },
  });
}
