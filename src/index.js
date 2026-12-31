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

const APP_VERSION = '5.9';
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
// v5.2: 중고 장터 예시 매물 6종 ([예시] 표시 · is_example=1 · 관리자에서 원클릭 일괄 삭제 가능)
const MARKET_SEED = [
  { category: 'guitar', title: '[예시] 야마하 FG830 어쿠스틱 기타', price: 220000, region: '부산 해운대', status: 'selling', desc: '2023년 구입 후 실내 보관했습니다. 케이스와 스트랩을 함께 드립니다. 직거래 환영 — 소리를 직접 들어보고 가세요. (예시 매물입니다)' },
  { category: 'keys', title: '[예시] Roland FP-30X 디지털 피아노', price: 620000, region: '서울 강남', status: 'selling', desc: '88건반 해머 액션 디지털 피아노입니다. 악보대·페달 포함, 박스 없음. 이사 가기 전에 정리합니다. (예시 매물입니다)' },
  { category: 'mic', title: '[예시] 슈어 SM58 유선 마이크', price: 95000, region: '대구 수성', status: 'reserved', desc: '무대용으로 유명한 SM58입니다. 케이블 3m 포함, 거의 새것처럼 사용했습니다. (예시 매물입니다)' },
  { category: 'speaker', title: '[예시] JBL EON615 파워드 스피커', price: 480000, region: '경기 수원', status: 'selling', desc: '15인치 파워드 스피커 1통입니다. 소규모 공연·연습실용으로 좋습니다. 상태 상급. (예시 매물입니다)' },
  { category: 'drums', title: '[예시] 펄 익스포트 드럼셋', price: 550000, region: '부산 북구', status: 'sold', desc: '5기통 셸 세트입니다. 심벌·스탠드는 별도이며 거래 완료된 예시 매물입니다. (예시 매물입니다)' },
  { category: 'speaker', title: '[예시] 오디오테크니카 ATH-M50x 헤드폰', price: 120000, region: '온라인(전국)', status: 'selling', desc: '모니터링 헤드폰으로 유명한 모델입니다. 이어패드 교체 후 사용감이 적습니다. 택배 거래 가능. (예시 매물입니다)' },
];
// v5.2: 자작곡/BGM 마켓 예시 상품 3종 ([예시] 표시 · 예시 다운로드 파일은 /omp-example-sample.wav)
const AUDIO_SEED = [
  { title: '[예시] 새벽 카페 BGM — 루프 가능한 재즈 피아노', genre: '재즈', bpm: 82, use: '카페 · 브이로그 배경음악', price: 9900, license: 'commercial', preview: 'https://www.youtube.com/watch?v=xEeFrLSkMm8', file: '/omp-example-sample.wav', desc: '예시 상품입니다. 직접 녹음한 재즈 피아노 루프(1분/3분/5분)와 WAV 원본을 포함하는 가상의 예시 음원 팩입니다.' },
  { title: '[예시] 드라이브 신스웨이브 BGM 팩', genre: '일렉트로닉', bpm: 110, use: '드라이브 · 숏폼 영상', price: 14900, license: 'commercial', preview: 'https://www.youtube.com/watch?v=9bZkp7q19f0', file: '/omp-example-sample.wav', desc: '예시 상품입니다. 신스웨이브 트랙 2종과 스템 파일을 포함하는 가상의 예시 음원 팩입니다.' },
  { title: '[예시] 잔잔한 어쿠스틱 감성곡 (개인용)', genre: '발라드', bpm: 76, use: '개인 청음 · 감성 영상', price: 4900, license: 'personal', preview: 'https://www.youtube.com/watch?v=JleoAppaxi0', file: '/omp-example-sample.wav', desc: '예시 상품입니다. 어쿠스틱 기타와 보컬로 구성된 가상의 개인용 예시 음원입니다.' },
];
// v5.1: 상단 내비게이션 메뉴 기본값 (site_settings.nav_menu JSON · 관리자 게시판·메뉴 탭에서 편집)
const DEFAULT_NAV_MENU = [
  { id: 'artists', label: '아티스트', href: '/artists', visible: true, order: 1 },
  { id: 'genres', label: '장르관', href: '/genres', visible: true, order: 2 },
  { id: 'eras', label: '시대관', href: '/eras', visible: true, order: 3 },
  { id: 'collections', label: '컬렉션', href: '/collections', visible: true, order: 4 },
  { id: 'charts', label: '차트관', href: '/charts', visible: true, order: 5 },
  // v5.8: 한국관(/korea) — 아티스트·장르·연대와 나란히 두는 한국 음악 전용 관
  { id: 'korea', label: '한국관', href: '/korea', visible: true, order: 6 },
  { id: 'magazine', label: '매거진', href: '/board/news', visible: true, order: 7 },
  { id: 'discover', label: '발견', href: '/discover', visible: true, order: 8 },
  { id: 'shop', label: '장비샵', href: '/shop', visible: false, order: 9 },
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
    "default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://t1.kakaocdn.net; style-src 'self' 'unsafe-inline'; img-src 'self' https://i.ytimg.com https://img.youtube.com https://t1.kakaocdn.net data:; media-src 'self' https: data:; frame-src https://www.youtube.com https://www.youtube-nocookie.com https://challenges.cloudflare.com https://*.kakao.com; connect-src 'self' https://challenges.cloudflare.com https://*.kakao.com; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
};

// v5.9: 비로그인 GET 공개 페이지·API 에지 캐시 (caches.default)
//   - 홈·목록 페이지/API 5분(300초), 곡 상세·아티스트(음악사전)·상세 API 10분(600초)
//   - /admin, /login, /register, /reset-password, /messages, /member/*, /write, /account, /my-music, /cart, /my-purchases
//     와 /api/auth/* /api/admin/* /api/me* /api/my* /api/cart* /api/orders* /api/messages* /api/chats* /api/playlists*,
//     POST 등 비GET 요청, 로그인 세션 쿠키(mp_session) 보유 요청, 그리고 200 이 아닌 응답(404·500·503)은 절대 캐시하지 않는다.
const EDGE_TTL_LIST = 300;
const EDGE_TTL_DETAIL = 600;
const EDGE_HTML_PRIVATE = [/^\/admin(\/|$)/, /^\/login$/, /^\/register$/, /^\/reset-password$/, /^\/messages$/, /^\/member(\/|$)/, /^\/write$/, /^\/account$/, /^\/my-music$/, /^\/cart$/, /^\/my-purchases$/];
const EDGE_PUBLIC_API_LIST = new Set([
  '/api/home', '/api/genres', '/api/eras', '/api/collections', '/api/artists', '/api/korea', '/api/shop', '/api/boards',
  '/api/charts', '/api/discovery', '/api/settings', '/api/search/suggest', '/api/search/popular', '/api/posts',
  '/api/banners', '/api/radio/queue', '/api/market/items', '/api/audio/items', '/api/promote/slots',
]);
const EDGE_PUBLIC_API_DETAIL = [
  /^\/api\/posts\/\d+$/,
  /^\/api\/artists\/[a-zA-Z0-9_-]{1,80}$/,
  /^\/api\/market\/items\/\d+$/,
  /^\/api\/audio\/items\/\d+$/,
];
const EDGE_PUBLIC_API_LIST_PATTERNS = [/^\/api\/members\/[a-zA-Z0-9_-]{3,20}\/posts$/];

function isAnonymousApiRequest(request) {
  const c = request.headers.get('Cookie') || '';
  return !/(?:^|;\s*)mp_session=/.test(c);
}

// 경로별 에지 캐시 TTL(초). 0 이면 캐시하지 않는다.
function edgeCacheTtl(pathname) {
  if (pathname === '/robots.txt') return 0; // 정적 텍스트, D1 미사용
  if (pathname === '/sitemap.xml') return EDGE_TTL_DETAIL;
  if (pathname.startsWith('/api/')) {
    if (EDGE_PUBLIC_API_LIST.has(pathname)) return EDGE_TTL_LIST;
    if (EDGE_PUBLIC_API_DETAIL.some((re) => re.test(pathname))) return EDGE_TTL_DETAIL;
    if (EDGE_PUBLIC_API_LIST_PATTERNS.some((re) => re.test(pathname))) return EDGE_TTL_LIST;
    return 0;
  }
  if (/\.[a-zA-Z0-9]{2,6}$/.test(pathname)) return 0; // 정적 자산(확장자 있음)은 ASSETS가 직접 서빙
  if (EDGE_HTML_PRIVATE.some((re) => re.test(pathname))) return 0;
  if (/^\/song\/\d+$/.test(pathname)) return EDGE_TTL_DETAIL; // 곡 상세(SEO 메타 + JSON-LD)
  if (/^\/artist\/[^/]+$/.test(pathname)) return EDGE_TTL_DETAIL; // 아티스트·음악사전
  return EDGE_TTL_LIST; // 홈·차트·장르·시대·컬렉션·발견·검색·매거진·마켓 등 공개 목록
}

// D1 무료 일일 읽기/쓰기 한도 초과 에러 판별 (D1_ERROR: ... free tier daily row read limit ... / code 7500)
function isD1LimitError(err) {
  const msg = [err && err.message, err && err.cause && err.cause.message].filter(Boolean).join(' ');
  return /free tier daily row|daily row (?:read|write) limit|exceeded D1'?s/i.test(msg)
    || (/D1_ERROR/i.test(msg) && /(?:exceeded|daily|limit|rows_read|rows_written|7500)/i.test(msg));
}

// v5.9: D1 한도 초과로 데이터를 못 읽을 때 — 500 대신 안내 응답(503, 절대 캐시되지 않음)
function d1LimitResponse(pathname) {
  const message = '지금 일시적으로 정보를 불러올 수 없습니다. 데이터베이스 일일 한도에 도달했으며 매일 오전 9시(한국 시간)에 자동으로 초기화됩니다.';
  const headers = { 'Cache-Control': 'no-store', 'Retry-After': '3600' };
  if (pathname.startsWith('/api/')) {
    return json({ error: message, code: 'D1_DAILY_LIMIT' }, 503, headers);
  }
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>잠시 이용할 수 없습니다 | OMP</title></head><body style="font-family:system-ui,sans-serif;background:#23154E;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px"><div style="max-width:480px;text-align:center"><h1 style="color:#F5C518">잠시 이용할 수 없습니다</h1><p>${message}</p><p><a href="/" style="color:#F5C518">홈으로</a></p></div></body></html>`;
  return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', ...headers, ...SECURITY_HEADERS } });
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

    // v5.9: 비로그인 GET 공개 페이지·API 에지 캐시 조회 (캐시 HIT 이면 D1 을 전혀 읽지 않는다)
    const cacheTtl = method === 'GET' && isAnonymousApiRequest(request) ? edgeCacheTtl(pathname) : 0;
    const edgeCache = cacheTtl > 0 && typeof caches !== 'undefined' && caches.default ? caches.default : null;
    let cacheKey = null;
    if (edgeCache) {
      cacheKey = new Request(url.toString(), { method: 'GET' });
      try {
        const hit = await edgeCache.match(cacheKey);
        if (hit) {
          const hitRes = new Response(hit.body, hit);
          hitRes.headers.set('X-OMP-Cache', 'HIT');
          return hitRes;
        }
      } catch (e) { console.error('edge cache match:', e); }
    }

    let res;
    try {
      res = await routeRequest(request, env, url, pathname, method, ctx);
    } catch (err) {
      console.error('Worker error:', err);
      if (isD1LimitError(err)) return d1LimitResponse(pathname);
      return json({ error: '서버 내부 오류가 발생했습니다.' }, 500);
    }

    // v5.9: 200 응답만 캐시에 저장 (404·500·503 등 오류 응답은 절대 캐시 금지)
    if (edgeCache && res.status === 200) {
      try {
        const out = new Response(res.body, res);
        out.headers.set(
          'Cache-Control',
          pathname.startsWith('/api/')
            ? `public, s-maxage=${cacheTtl}, stale-while-revalidate=60`
            : `public, s-maxage=${cacheTtl}, max-age=60`
        );
        out.headers.set('X-OMP-Cache', 'MISS');
        const putPromise = edgeCache.put(cacheKey, out.clone()).catch(() => {});
        if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(putPromise);
        else await putPromise;
        return out;
      } catch (e) { console.error('edge cache put:', e); }
    }
    return res;
  },
};

async function routeRequest(request, env, url, pathname, method, ctx) {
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
    return handleApi(request, env, url, pathname, method, ctx);
  }

  // SPA HTML routes with dynamic OG / Twitter / JSON-LD injection
  const isAssetFile = /\.[a-zA-Z0-9]{2,6}$/.test(pathname);
  if (!isAssetFile && method === 'GET') {
    return handleHtmlWithSeo(request, env, url, pathname);
  }

  const assetRes = await env.ASSETS.fetch(request);
  return withSecurityHeaders(assetRes);
}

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
        if (ver && Number(ver.setting_value) >= 57) return;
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
        // v5.4: 페이지뷰 개별 기록 — 유입 경로(리퍼러)·봇·랜딩 페이지 분석용(기존 일별 집계 page_views 는 그대로 유지)
        `CREATE TABLE IF NOT EXISTS page_view_events (
          pve_id INTEGER PRIMARY KEY AUTOINCREMENT,
          pve_date TEXT NOT NULL,
          pve_path TEXT NOT NULL DEFAULT '/',
          pve_visitor TEXT NOT NULL DEFAULT '',
          pv_referrer_host TEXT NOT NULL DEFAULT '',
          pv_referrer_type TEXT NOT NULL DEFAULT 'direct',
          pv_is_bot INTEGER NOT NULL DEFAULT 0,
          pve_is_landing INTEGER NOT NULL DEFAULT 0,
          pve_user_agent TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE INDEX IF NOT EXISTS idx_pve_date_bot ON page_view_events(pve_date, pv_is_bot)`,
        `CREATE INDEX IF NOT EXISTS idx_pve_type ON page_view_events(pve_date, pv_is_bot, pv_referrer_type)`,
        `CREATE INDEX IF NOT EXISTS idx_pve_host ON page_view_events(pve_date, pv_is_bot, pv_referrer_host)`,
        `CREATE INDEX IF NOT EXISTS idx_pve_landing ON page_view_events(pve_date, pv_is_bot, pve_is_landing)`,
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
        // v5.2: 마켓플레이스 (중고 직거래 · 자작곡/BGM 마켓 · 장바구니/주문 · 홍보 슬롯)
        `CREATE TABLE IF NOT EXISTS market_items (
          mi_id INTEGER PRIMARY KEY AUTOINCREMENT,
          mb_id TEXT NOT NULL,
          mi_title TEXT NOT NULL,
          mi_category TEXT NOT NULL DEFAULT 'other',
          mi_price INTEGER NOT NULL DEFAULT 0,
          mi_region TEXT NOT NULL DEFAULT '',
          mi_status TEXT NOT NULL DEFAULT 'selling',
          mi_desc TEXT NOT NULL DEFAULT '',
          mi_image TEXT NOT NULL DEFAULT '',
          is_example INTEGER NOT NULL DEFAULT 0,
          is_hidden INTEGER NOT NULL DEFAULT 0,
          view_count INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE INDEX IF NOT EXISTS idx_market_items_list ON market_items(is_hidden, mi_status, mi_category, mi_id DESC)`,
        `CREATE INDEX IF NOT EXISTS idx_market_items_mb ON market_items(mb_id, mi_id DESC)`,
        `CREATE TABLE IF NOT EXISTS audio_products (
          ap_id INTEGER PRIMARY KEY AUTOINCREMENT,
          mb_id TEXT NOT NULL,
          ap_title TEXT NOT NULL,
          ap_genre TEXT NOT NULL DEFAULT '',
          ap_bpm INTEGER,
          ap_use TEXT NOT NULL DEFAULT '',
          ap_price INTEGER NOT NULL DEFAULT 0,
          ap_license TEXT NOT NULL DEFAULT 'personal',
          ap_desc TEXT NOT NULL DEFAULT '',
          ap_cover TEXT NOT NULL DEFAULT '',
          ap_preview_type TEXT NOT NULL DEFAULT 'youtube',
          ap_preview_url TEXT NOT NULL DEFAULT '',
          ap_file_url TEXT NOT NULL DEFAULT '',
          copyright_confirmed INTEGER NOT NULL DEFAULT 0,
          is_example INTEGER NOT NULL DEFAULT 0,
          is_hidden INTEGER NOT NULL DEFAULT 0,
          view_count INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE INDEX IF NOT EXISTS idx_audio_products_list ON audio_products(is_hidden, ap_id DESC)`,
        `CREATE INDEX IF NOT EXISTS idx_audio_products_mb ON audio_products(mb_id, ap_id DESC)`,
        `CREATE TABLE IF NOT EXISTS cart_items (
          ci_id INTEGER PRIMARY KEY AUTOINCREMENT,
          mb_id TEXT NOT NULL,
          ap_id INTEGER NOT NULL,
          quantity INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(mb_id, ap_id)
        )`,
        `CREATE INDEX IF NOT EXISTS idx_cart_items_mb ON cart_items(mb_id, ci_id DESC)`,
        `CREATE TABLE IF NOT EXISTS market_orders (
          mo_id INTEGER PRIMARY KEY AUTOINCREMENT,
          order_no TEXT NOT NULL UNIQUE,
          mb_id TEXT NOT NULL,
          mo_name TEXT NOT NULL DEFAULT '',
          mo_contact TEXT NOT NULL DEFAULT '',
          mo_memo TEXT NOT NULL DEFAULT '',
          mo_total INTEGER NOT NULL DEFAULT 0,
          mo_status TEXT NOT NULL DEFAULT 'pending',
          mo_bank_info TEXT NOT NULL DEFAULT '',
          paid_at TEXT,
          paid_by TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          payment_method TEXT NOT NULL DEFAULT 'bank',
          mo_points INTEGER NOT NULL DEFAULT 0,
          mo_pay_amount INTEGER NOT NULL DEFAULT 0,
          cash_receipt_type TEXT NOT NULL DEFAULT '',
          cash_receipt_no TEXT NOT NULL DEFAULT ''
        )`,
        `CREATE INDEX IF NOT EXISTS idx_market_orders_mb ON market_orders(mb_id, mo_id DESC)`,
        `CREATE INDEX IF NOT EXISTS idx_market_orders_status ON market_orders(mo_status, mo_id DESC)`,
        `CREATE TABLE IF NOT EXISTS market_order_items (
          moi_id INTEGER PRIMARY KEY AUTOINCREMENT,
          mo_id INTEGER NOT NULL,
          ap_id INTEGER NOT NULL,
          ap_title TEXT NOT NULL DEFAULT '',
          ap_price INTEGER NOT NULL DEFAULT 0,
          quantity INTEGER NOT NULL DEFAULT 1,
          ap_file_url TEXT NOT NULL DEFAULT ''
        )`,
        `CREATE INDEX IF NOT EXISTS idx_market_order_items_mo ON market_order_items(mo_id)`,
        `CREATE TABLE IF NOT EXISTS promote_requests (
          pr_id INTEGER PRIMARY KEY AUTOINCREMENT,
          mb_id TEXT NOT NULL DEFAULT '',
          pr_slot TEXT NOT NULL,
          pr_title TEXT NOT NULL DEFAULT '',
          pr_url TEXT NOT NULL DEFAULT '',
          pr_copy TEXT NOT NULL DEFAULT '',
          pr_contact TEXT NOT NULL DEFAULT '',
          pr_start_date TEXT NOT NULL DEFAULT '',
          pr_price INTEGER NOT NULL DEFAULT 0,
          pr_status TEXT NOT NULL DEFAULT 'pending',
          admin_memo TEXT NOT NULL DEFAULT '',
          pr_linked_type TEXT NOT NULL DEFAULT '',
          pr_linked_id INTEGER,
          handled_by TEXT,
          handled_at TEXT,
          pr_payment_method TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE INDEX IF NOT EXISTS idx_promote_requests_status ON promote_requests(pr_status, pr_id DESC)`,
        `CREATE INDEX IF NOT EXISTS idx_promote_requests_mb ON promote_requests(mb_id, pr_id DESC)`,
        // v5.5: 아티스트 페이지 '수집 예정 (앨범별)' — 곡 제목만 보관, 빈 /song/* 페이지는 만들지 않는다
        `CREATE TABLE IF NOT EXISTS artist_upcoming_tracks (
          aut_id INTEGER PRIMARY KEY AUTOINCREMENT,
          aut_no INTEGER NOT NULL UNIQUE,
          artist_id TEXT NOT NULL,
          artist_name TEXT NOT NULL DEFAULT '',
          genre TEXT NOT NULL DEFAULT '',
          country TEXT NOT NULL DEFAULT '',
          artist_origin TEXT NOT NULL DEFAULT '',
          album TEXT NOT NULL DEFAULT '',
          album_seq TEXT NOT NULL DEFAULT '',
          album_type TEXT NOT NULL DEFAULT '',
          album_year INTEGER,
          sort_order INTEGER NOT NULL DEFAULT 0,
          title TEXT NOT NULL,
          track_genre TEXT NOT NULL DEFAULT '',
          release_year INTEGER,
          era_decade TEXT NOT NULL DEFAULT '',
          verified INTEGER NOT NULL DEFAULT 0,
          batch INTEGER,
          confidence TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE INDEX IF NOT EXISTS idx_aut_artist ON artist_upcoming_tracks(artist_id, sort_order, aut_id)`,
        // v5.6: 음악사전(나무위키형 프로필·섹션·디스코그래피) — 아티스트당 1행, 기존 artists 행은 그대로 보존
        `CREATE TABLE IF NOT EXISTS artist_encyclopedia (
          ae_id INTEGER PRIMARY KEY AUTOINCREMENT,
          artist_slug TEXT NOT NULL UNIQUE,
          profile_table TEXT NOT NULL DEFAULT '[]',
          bio_sections TEXT NOT NULL DEFAULT '[]',
          discography_json TEXT NOT NULL DEFAULT '[]',
          source_note TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        // v5.7: 곡 → 아티스트 조회(posts.artist_slug) 인덱스 보강 (이미 있으면 no-op)
        `CREATE INDEX IF NOT EXISTS idx_posts_artist ON posts(artist_slug)`,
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
        // v5.4: 유입 경로·봇 구분 컬럼(기존 일별 행은 빈 호스트/direct/봇 아님으로 보존)
        ['page_views', 'pv_referrer_host', "ALTER TABLE page_views ADD COLUMN pv_referrer_host TEXT NOT NULL DEFAULT ''"],
        ['page_views', 'pv_referrer_type', "ALTER TABLE page_views ADD COLUMN pv_referrer_type TEXT NOT NULL DEFAULT 'direct'"],
        ['page_views', 'pv_is_bot', 'ALTER TABLE page_views ADD COLUMN pv_is_bot INTEGER NOT NULL DEFAULT 0'],
        // v5.3: 결제수단 7종 · 포인트 결제 · 현금영수증 (기존 주문은 무통장 입금으로 보존)
        ['market_orders', 'payment_method', "ALTER TABLE market_orders ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'bank'"],
        ['market_orders', 'mo_points', 'ALTER TABLE market_orders ADD COLUMN mo_points INTEGER NOT NULL DEFAULT 0'],
        ['market_orders', 'mo_pay_amount', 'ALTER TABLE market_orders ADD COLUMN mo_pay_amount INTEGER NOT NULL DEFAULT 0'],
        ['market_orders', 'cash_receipt_type', "ALTER TABLE market_orders ADD COLUMN cash_receipt_type TEXT NOT NULL DEFAULT ''"],
        ['market_orders', 'cash_receipt_no', "ALTER TABLE market_orders ADD COLUMN cash_receipt_no TEXT NOT NULL DEFAULT ''"],
        ['promote_requests', 'pr_payment_method', "ALTER TABLE promote_requests ADD COLUMN pr_payment_method TEXT NOT NULL DEFAULT ''"],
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
      // v5.2: 중고 장터 · 자작곡 마켓 예시 시드 1회성 ([예시] 표시 · 관리자에서 일괄 삭제 가능)
      try {
        const seeded52 = await db.prepare("SELECT setting_value FROM site_settings WHERE setting_key = 'v52_market_seed'").first();
        if (!seeded52) {
          const stmts = [];
          for (const it of MARKET_SEED) {
            stmts.push(db.prepare('INSERT INTO market_items (mb_id, mi_title, mi_category, mi_price, mi_region, mi_status, mi_desc, is_example, is_hidden) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)')
              .bind('admin', it.title, it.category, it.price, it.region, it.status, it.desc));
          }
          for (const it of AUDIO_SEED) {
            const yt = extractYouTubeId(it.preview || '');
            stmts.push(db.prepare("INSERT INTO audio_products (mb_id, ap_title, ap_genre, ap_bpm, ap_use, ap_price, ap_license, ap_desc, ap_preview_type, ap_preview_url, ap_file_url, copyright_confirmed, is_example, is_hidden) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'youtube', ?, ?, 1, 1, 0)")
              .bind('admin', it.title, it.genre, it.bpm, it.use, it.price, it.license, it.desc, yt.valid ? yt.url : it.preview, it.file));
          }
          stmts.push(db.prepare("INSERT OR REPLACE INTO site_settings (setting_key, setting_value, updated_at) VALUES ('v52_market_seed', '1', datetime('now'))"));
          await db.batch(stmts);
        }
      } catch (e) { console.error('v52 seed:', e); }
      // v5.3: 결제수단 7종 · 포인트 결제 기본 설정 (이미 값이 있으면 보존)
      try {
        await db.batch([
          db.prepare("INSERT OR IGNORE INTO site_settings (setting_key, setting_value, updated_at) VALUES ('payment_methods', ?, datetime('now'))").bind(JSON.stringify(DEFAULT_PAYMENT_METHODS)),
          db.prepare("INSERT OR IGNORE INTO site_settings (setting_key, setting_value, updated_at) VALUES ('point_min', '100', datetime('now'))"),
          db.prepare("INSERT OR IGNORE INTO site_settings (setting_key, setting_value, updated_at) VALUES ('point_max_ratio', '100', datetime('now'))"),
        ]);
      } catch (e) { console.error('v53 payment settings seed:', e); }
      try {
        await db.prepare("INSERT OR REPLACE INTO site_settings (setting_key, setting_value, updated_at) VALUES ('schema_version', '57', datetime('now'))").run();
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

  // v5.2: 마켓플레이스 — 중고 직거래(/market) · 자작곡/BGM 마켓(/audio-market) · 장바구니/주문 · 홍보 슬롯(/promote)
  if (pathname === '/api/market/items' && method === 'GET') return handleMarketList(request, env, url);
  if (pathname === '/api/market/items' && method === 'POST') return handleMarketCreate(request, env);
  const marketItemMatch = pathname.match(/^\/api\/market\/items\/(\d+)$/);
  if (marketItemMatch) {
    const miId = Number(marketItemMatch[1]);
    if (method === 'GET') return handleMarketGet(request, env, miId);
    if (method === 'PUT') return handleMarketUpdate(request, env, miId);
    if (method === 'DELETE') return handleMarketDelete(request, env, miId);
  }
  const marketImgMatch = pathname.match(/^\/api\/market\/items\/(\d+)\/image$/);
  if (marketImgMatch && method === 'GET') {
    const row = await env.DB.prepare('SELECT mi_image, is_hidden FROM market_items WHERE mi_id = ?').bind(Number(marketImgMatch[1])).first();
    if (!row || Number(row.is_hidden) || !row.mi_image) return json({ error: '이미지가 없습니다.' }, 404);
    return imageResponseFromDataUrl(row.mi_image);
  }
  if (pathname === '/api/audio/items' && method === 'GET') return handleAudioList(request, env, url);
  if (pathname === '/api/audio/items' && method === 'POST') return handleAudioCreate(request, env);
  const audioItemMatch = pathname.match(/^\/api\/audio\/items\/(\d+)$/);
  if (audioItemMatch) {
    const apId = Number(audioItemMatch[1]);
    if (method === 'GET') return handleAudioGet(request, env, apId);
    if (method === 'PUT') return handleAudioUpdate(request, env, apId);
    if (method === 'DELETE') return handleAudioDelete(request, env, apId);
  }
  const audioImgMatch = pathname.match(/^\/api\/audio\/items\/(\d+)\/image$/);
  if (audioImgMatch && method === 'GET') {
    const row = await env.DB.prepare('SELECT ap_cover, is_hidden FROM audio_products WHERE ap_id = ?').bind(Number(audioImgMatch[1])).first();
    if (!row || Number(row.is_hidden) || !row.ap_cover) return json({ error: '이미지가 없습니다.' }, 404);
    return imageResponseFromDataUrl(row.ap_cover);
  }
  if (pathname === '/api/cart' && method === 'GET') return handleCartList(request, env);
  if (pathname === '/api/cart' && method === 'POST') return handleCartAdd(request, env);
  const cartItemMatch = pathname.match(/^\/api\/cart\/(\d+)$/);
  if (cartItemMatch) {
    const ciId = Number(cartItemMatch[1]);
    if (method === 'PATCH') return handleCartUpdate(request, env, ciId);
    if (method === 'DELETE') return handleCartRemove(request, env, ciId);
  }
  if (pathname === '/api/orders' && method === 'POST') return handleOrderCreate(request, env);
  if (pathname === '/api/orders/mine' && method === 'GET') return handleMyPurchases(request, env);
  if (pathname === '/api/my-purchases' && method === 'GET') return handleMyPurchases(request, env);
  if (pathname === '/api/promote/slots' && method === 'GET') return handlePromoteSlots(env);
  if (pathname === '/api/promote/requests' && method === 'POST') return handlePromoteCreate(request, env);
  if (pathname === '/api/promote/mine' && method === 'GET') return handlePromoteMine(request, env);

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
  // v5.8: 한국관 — 한국 곡·아티스트 자동 큐레이션 (읽기 전용 쿼리, D1 쓰기 0행)
  if (pathname === '/api/korea' && method === 'GET') return handleKorea(url, env);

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
  // v5.2: 관리자 마켓 3탭 — 중고 매물/자작곡 관리 · 주문/입금 확인 · 홍보 신청 관리
  if (pathname === '/api/admin/market' && method === 'GET') return handleAdminMarketList(request, env);
  if (pathname === '/api/admin/market/purge-examples' && method === 'POST') return handleAdminPurgeExamples(request, env);
  const adminMarketMatch = pathname.match(/^\/api\/admin\/market\/(\d+)$/);
  if (adminMarketMatch) {
    const miId = Number(adminMarketMatch[1]);
    if (method === 'PATCH') return handleAdminMarketUpdate(request, env, miId);
    if (method === 'DELETE') return handleAdminMarketDelete(request, env, miId);
  }
  const adminAudioMatch = pathname.match(/^\/api\/admin\/audio\/(\d+)$/);
  if (adminAudioMatch) {
    const apId = Number(adminAudioMatch[1]);
    if (method === 'PATCH') return handleAdminAudioUpdate(request, env, apId);
    if (method === 'DELETE') return handleAdminAudioDelete(request, env, apId);
  }
  if (pathname === '/api/admin/orders' && method === 'GET') return handleAdminListOrders(request, env, url);
  const adminOrderMatch = pathname.match(/^\/api\/admin\/orders\/(\d+)$/);
  if (adminOrderMatch && method === 'PATCH') return handleAdminUpdateOrder(request, env, Number(adminOrderMatch[1]));
  if (pathname === '/api/admin/promote' && method === 'GET') return handleAdminListPromote(request, env);
  const adminPromoteMatch = pathname.match(/^\/api\/admin\/promote\/(\d+)$/);
  if (adminPromoteMatch && method === 'PATCH') return handleAdminUpdatePromote(request, env, Number(adminPromoteMatch[1]));

  if (pathname === '/api/admin/artists' && method === 'POST') return handleAdminUpsertArtist(request, env);
  // v5.6: 음악사전 일괄 반영 API (관리자 · 살랑이/제미나이 제출 JSON 검수 등록)
  if (pathname === '/api/admin/artist-encyclopedia' && method === 'GET') return handleAdminListArtistEncyclopedia(request, env);
  if (pathname === '/api/admin/artist-encyclopedia' && method === 'POST') return handleAdminUpsertArtistEncyclopedia(request, env);
  const adminEncMatch = pathname.match(/^\/api\/admin\/artist-encyclopedia\/([a-z0-9-]{2,60})$/);
  if (adminEncMatch && method === 'DELETE') return handleAdminDeleteArtistEncyclopedia(request, env, adminEncMatch[1]);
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
    'Disallow: /cart',
    'Disallow: /my-purchases',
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
  const staticPaths = ['/', '/charts', '/artists', '/korea', '/genres', '/eras', '/collections', '/discover', '/search', '/shop', '/market', '/audio-market', '/promote', '/sitemap', '/board/news', '/board/new-releases', '/board/history', '/board/guide', '/board/community', '/about', '/privacy', '/terms', '/contact'];

  const [{ results: posts }, { results: artists }] = await Promise.all([
    env.DB.prepare("SELECT wr_id, bo_table, created_at FROM posts WHERE status = 'active' AND wr_status = 'published' ORDER BY wr_id DESC LIMIT 500").all(),
    env.DB.prepare('SELECT artist_slug FROM artists ORDER BY popularity DESC LIMIT 1000').all(),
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

// v5.4.1: JSON-LD 날짜는 시간대가 있는 ISO-8601 이어야 한다(서치콘솔 VideoObject.uploadDate 오류 수정).
// D1 posts.created_at 은 datetime('now') 로 저장된 UTC 문자열("YYYY-MM-DD HH:MM:SS")이므로
// 시간대가 없는 값은 UTC(Z)로 해석하고, YYYY-MM-DD 만 있으면 T00:00:00Z 로 채운다.
// 파싱 불가/빈 값/미래 값(현재+1일 초과)은 release_year → 해당 연도 1월 1일 00:00 UTC, 그것도 없으면 사이트 개장일(2026-12-26)로 안전 대체.
const ISO_DATE_FALLBACK = '2026-12-26T00:00:00.000Z';
function toIsoDateTime(value, fallbackYear) {
  const raw = String(value ?? '').trim();
  let iso = '';
  if (raw) {
    const m = raw.replace(/\//g, '-').match(
      /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i
    );
    let candidate = raw;
    if (m) {
      const pad = (n) => String(n).padStart(2, '0');
      const [, y, mo, d, h = '0', mi = '0', s = '0', frac, tz] = m;
      const zone = tz ? (tz.toUpperCase() === 'Z' ? 'Z' : (tz.includes(':') ? tz : `${tz.slice(0, 3)}:${tz.slice(3)}`)) : 'Z';
      const fracPart = frac ? `.${frac.slice(0, 3).padEnd(3, '0')}` : '';
      candidate = `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}:${pad(s)}${fracPart}${zone}`;
      if (Number(mo) < 1 || Number(mo) > 12 || Number(d) < 1 || Number(d) > 31 || Number(h) > 23 || Number(mi) > 59 || Number(s) > 59) candidate = '';
    }
    const ms = candidate ? Date.parse(candidate) : NaN;
    if (Number.isFinite(ms) && ms <= Date.now() + 24 * 60 * 60 * 1000) iso = new Date(ms).toISOString();
  }
  if (iso) return iso;
  const yr = Number(fallbackYear);
  if (Number.isInteger(yr) && yr >= 1000 && yr <= 2999) return `${String(yr).padStart(4, '0')}-01-01T00:00:00.000Z`;
  return ISO_DATE_FALLBACK;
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
      const dateIso = toIsoDateTime(post.created_at, post.release_year);

      const graph = [
        {
          '@type': post.bo_table === 'music' ? 'MusicRecording' : 'Article',
          name: post.wr_subject,
          headline: post.wr_subject,
          description: desc,
          genre: post.ca_name,
          datePublished: dateIso,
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
          uploadDate: dateIso,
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
      // v5.6: 음악사전(프로필·섹션·디스코그래피)이 있으면 설명·구조화 데이터를 풍부하게
      let enc = null;
      try {
        enc = await env.DB.prepare('SELECT bio_sections, discography_json FROM artist_encyclopedia WHERE artist_slug = ?').bind(slug).first();
      } catch (e) { enc = null; }
      let encDesc = '';
      let albumNames = [];
      if (enc) {
        try {
          const secs = JSON.parse(enc.bio_sections || '[]');
          const first = Array.isArray(secs) && secs[0];
          if (first) {
            const body = Array.isArray(first.body) ? first.body.join(' ') : String(first.body || '');
            encDesc = body.trim();
          }
          const albums = JSON.parse(enc.discography_json || '[]');
          if (Array.isArray(albums)) albumNames = albums.map((a) => a && a.album).filter(Boolean).slice(0, 30);
        } catch (e) {}
      }
      title = `${artist.name_ko} (${artist.name_en}) — 음악사전 · 프로필·앨범 | OMP`;
      desc = String(encDesc || artist.bio || desc || '').replace(/\s+/g, ' ').slice(0, 155);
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
      if (albumNames.length) jsonLd.album = albumNames.map((n) => ({ '@type': 'MusicAlbum', name: n }));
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
    desc = '한국(KR)·해외 필터와 ㄱ~ㅎ · A~Z 초성, 실시간 이름 검색, 곡수순·이름순 정렬로 전 세계 아티스트 417명을 찾고 대표곡과 음악사전을 한눈에 봅니다.';
  } else if (pathname === '/korea') {
    // v5.8: 한국관 — D1 기존 데이터만 읽어 SEO 메타 · 한국 곡 ItemList JSON-LD 생성
    title = '한국관 — K-Pop · 가요 · 발라드 · 트로트 · 인디 · OST | OMP';
    desc = 'K-Pop부터 1970-80년대 가요, 90년대 발라드, 트로트, 인디·록, OST·연주까지 — OMP가 한국 곡과 한국 아티스트를 연대별·장르별로 자동 큐레이션합니다.';
    try {
      const [cntRow, topRes] = await Promise.all([
        env.DB.prepare("SELECT COUNT(*) AS cnt FROM posts WHERE bo_table='music' AND status='active' AND wr_status='published' AND (content_type='song' OR content_type IS NULL) AND country='KR'").first(),
        env.DB.prepare("SELECT wr_id, wr_subject, wr_artist, ca_name, release_year FROM posts WHERE bo_table='music' AND status='active' AND wr_status='published' AND (content_type='song' OR content_type IS NULL) AND country='KR' ORDER BY (wr_hit + like_count * 2 + play_count) DESC, wr_id DESC LIMIT 10").all(),
      ]);
      const topItems = topRes.results || [];
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: title,
        description: desc,
        url: canonical,
        inLanguage: 'ko-KR',
        isPartOf: { '@type': 'WebSite', name: 'OMP - Open Music Platform', url: origin },
        about: { '@type': 'Country', name: '대한민국', alternateName: 'South Korea' },
        breadcrumb: {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: '홈', item: origin },
            { '@type': 'ListItem', position: 2, name: '한국관', item: canonical },
          ],
        },
        mainEntity: {
          '@type': 'ItemList',
          name: '한국 대표곡',
          numberOfItems: Number(cntRow?.cnt || 0),
          itemListElement: topItems.map((r, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: `${origin}/song/${r.wr_id}`,
            item: {
              '@type': 'MusicRecording',
              name: r.wr_subject,
              byArtist: r.wr_artist ? { '@type': 'MusicGroup', name: r.wr_artist } : undefined,
              genre: r.ca_name,
              ...(r.release_year ? { datePublished: String(r.release_year) } : {}),
            },
          })),
        },
      };
    } catch (e) {}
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
  } else if (pathname === '/market') {
    title = '중고 악기·장비 직거래 장터 | OMP';
    desc = '기타·건반·드럼·마이크·스피커 중고 악기와 음향 장비를 카테고리·지역·상태별로 찾고 판매자와 1:1 채팅으로 직거래하는 OMP 중고 장터입니다.';
  } else if (pathname === '/market/new') {
    title = '중고 매물 등록 | OMP 중고 장터';
  } else if (/^\/market\/\d+$/.test(pathname)) {
    title = '중고 악기·장비 매물 상세 | OMP 중고 장터';
  } else if (pathname === '/audio-market') {
    title = '자작곡 · BGM 팩 디지털 마켓 | OMP';
    desc = '아티스트가 직접 제작하고 100% 저작권을 보유한 자작곡·BGM 팩을 미리듣고 구매하는 OMP 디지털 음원 마켓입니다.';
  } else if (pathname === '/audio-market/new') {
    title = '자작곡 · BGM 등록 | OMP 자작곡 마켓';
  } else if (/^\/audio-market\/\d+$/.test(pathname)) {
    title = '자작곡 · BGM 상품 상세 | OMP 자작곡 마켓';
  } else if (pathname === '/cart') {
    title = '장바구니 · 주문서 | OMP 자작곡 마켓';
  } else if (pathname === '/my-purchases') {
    title = '내 다운로드함 — 구매한 음원 | OMP';
  } else if (pathname === '/promote') {
    title = '인디 아티스트 · 신곡 홍보 슬롯 예약 | OMP';
    desc = '메인 롤링 배너, 매거진 추천 소개 글, 상단 공지 띠 배너로 신곡과 채널을 홍보하는 OMP 유료 홍보 슬롯 예약 페이지입니다.';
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
  if (initKo) { conds.push('a.initial_ko = ?'); params.push(initKo); }
  if (initEn) { conds.push('a.initial_en = ?'); params.push(initEn); }
  if (q) { conds.push('(a.name_ko LIKE ? OR a.name_en LIKE ? OR a.name_local LIKE ?)'); const l = `%${q}%`; params.push(l, l, l); }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  // v5.8: /artists 개편 — 곡수 정렬(song_count) · 음악사전 배지(has_encyclopedia) 를 함께 내려준다 (읽기 전용)
  const { results } = await env.DB.prepare(
    `SELECT a.*, COALESCE(sc.cnt, 0) AS song_count,
            CASE WHEN e.artist_slug IS NOT NULL THEN 1 ELSE 0 END AS has_encyclopedia
     FROM artists a
     LEFT JOIN (SELECT artist_slug, COUNT(*) AS cnt FROM posts
                WHERE bo_table='music' AND status='active' AND wr_status='published'
                  AND (content_type='song' OR content_type IS NULL)
                  AND artist_slug IS NOT NULL AND artist_slug != ''
                GROUP BY artist_slug) sc ON sc.artist_slug = a.artist_slug
     LEFT JOIN artist_encyclopedia e ON e.artist_slug = a.artist_slug
     ${where} ORDER BY a.popularity DESC, a.name_ko ASC`
  ).bind(...params).all();
  return json({
    artists: (results || []).map((r) => ({ ...r, song_count: Number(r.song_count || 0), has_encyclopedia: Number(r.has_encyclopedia) ? 1 : 0 })),
  });
}

// =====================================================================
// v5.8: 한국관(/korea) — D1 기존 데이터만 읽어 자동 큐레이션 (D1 쓰기 0행)
//   · 한국 곡 = posts.country='KR' 단곡 / 한국 아티스트 = artists.country='KR'
//   · 연대 버킷: 전체 / 1970-80s / 1990s / 2000s / 2010s+ (era_decade 기준 · 미표기는 전체에만)
//   · 장르 탭: ca_name · tags 규칙으로 자동 분류(겹침 허용) — K-Pop / 가요(70~90년대) / 발라드 / 트로트 / 인디·록 / OST·연주 / 힙합
// =====================================================================
const KOREA_ERAS = [
  { key: 'all', label: '전체' },
  { key: '1970-80s', label: '1970-80s', decades: ['1970s', '1980s'] },
  { key: '1990s', label: '1990s', decades: ['1990s'] },
  { key: '2000s', label: '2000s', decades: ['2000s'] },
  { key: '2010s+', label: '2010s+', decades: ['2010s', '2020s'] },
];
const KOREA_GENRES = [
  { key: 'all', label: '전체' },
  { key: 'kpop', label: 'K-Pop' },
  { key: 'gayo', label: '가요' },
  { key: 'ballad', label: '발라드' },
  { key: 'trot', label: '트로트' },
  { key: 'indie', label: '인디·록' },
  { key: 'ost', label: 'OST·연주' },
  { key: 'hiphop', label: '힙합' },
];
const KOREA_TROT_ARTISTS = new Set(['kim-yeonja', 'na-hoon-a', 'lim-youngwoong']);
function koreaTags(row) {
  return String(row?.tags || '').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
}
function koreaEraKey(row) {
  const d = String(row?.era_decade || '').trim();
  if (!d) return '';
  const hit = KOREA_ERAS.find((e) => e.decades && e.decades.includes(d));
  return hit ? hit.key : '';
}
function koreaGenreKeys(row) {
  const ca = String(row?.ca_name || '').trim();
  const tags = koreaTags(row);
  const has = (...names) => names.some((n) => tags.includes(n.toLowerCase()));
  const era = koreaEraKey(row);
  const isTrot = has('트로트', '성인가요') || KOREA_TROT_ARTISTS.has(String(row?.artist_slug || ''));
  const isOst = ca === 'Soundtrack / Instrumental' || ca.startsWith('Soundtrack') || has('ost', '영화음악', '사운드트랙');
  const isRock = ca === 'Rock' || has('k-indie', '인디', '록', '록발라드', 'k-rock', 'korean rock');
  const keys = [];
  if (ca === 'K-Pop') keys.push('kpop');
  if ((era === '1970-80s' || era === '1990s') && (ca === 'K-Pop' || ca === 'Pop' || ca === 'World') && !isTrot && !isRock && !isOst) keys.push('gayo');
  if (has('발라드', 'korean ballad', 'ballad')) keys.push('ballad');
  if (isTrot) keys.push('trot');
  if (isRock) keys.push('indie');
  if (isOst) keys.push('ost');
  if (ca === 'Hip-Hop' || has('힙합', 'hip-hop', 'hiphop')) keys.push('hiphop');
  // 어느 장르 규칙에도 걸리지 않는 한국 곡은 기본 '가요' 로 분류 (모든 곡이 최소 1개 장르 탭에 속함)
  if (!keys.length) keys.push('gayo');
  return keys;
}
const KOREA_SONG_COLS = `p.wr_id, p.bo_table, p.ca_name, p.wr_subject, p.wr_artist, p.artist_slug, p.country, p.release_year, p.era_decade, p.tags, p.wr_youtube_id, p.content_type, p.wr_hit, p.like_count, p.play_count, p.is_mv, p.created_at`;
const KOREA_SONG_WHERE = `p.bo_table='music' AND p.status='active' AND p.wr_status='published' AND (p.content_type='song' OR p.content_type IS NULL) AND p.country='KR'`;
const KOREA_ARTIST_SQL = `SELECT a.artist_slug, a.name_ko, a.name_en, a.name_local, a.country, a.image_url, a.bio, a.popularity, a.initial_ko, a.initial_en,
  (SELECT COUNT(*) FROM posts p WHERE p.artist_slug = a.artist_slug AND p.bo_table='music' AND p.status='active' AND p.wr_status='published' AND (p.content_type='song' OR p.content_type IS NULL)) AS song_count,
  CASE WHEN EXISTS(SELECT 1 FROM artist_encyclopedia e WHERE e.artist_slug = a.artist_slug) THEN 1 ELSE 0 END AS has_encyclopedia
  FROM artists a WHERE a.country='KR' ORDER BY a.popularity DESC, song_count DESC, a.name_ko ASC`;

async function handleKorea(url, env) {
  const eraReq = (url.searchParams.get('era') || 'all').trim();
  const genreReq = (url.searchParams.get('genre') || 'all').trim();
  const era = KOREA_ERAS.some((e) => e.key === eraReq) ? eraReq : 'all';
  const genre = KOREA_GENRES.some((g) => g.key === genreReq) ? genreReq : 'all';
  const [{ results: songRows }, { results: artistRows }] = await Promise.all([
    env.DB.prepare(`SELECT ${KOREA_SONG_COLS} FROM posts p WHERE ${KOREA_SONG_WHERE}`).all(),
    env.DB.prepare(KOREA_ARTIST_SQL).all(),
  ]);
  const all = (songRows || []).map((r) => {
    const kGenres = koreaGenreKeys(r);
    return { ...r, k_era: koreaEraKey(r), k_genres: kGenres, k_genre: kGenres[0] };
  });
  const eraCounts = KOREA_ERAS.map((e) => ({ key: e.key, label: e.label, cnt: e.key === 'all' ? all.length : all.filter((s) => s.k_era === e.key).length }));
  const genreCounts = KOREA_GENRES.map((g) => ({ key: g.key, label: g.label, cnt: g.key === 'all' ? all.length : all.filter((s) => s.k_genres.includes(g.key)).length }));
  const score = (s) => Number(s.wr_hit || 0) + Number(s.like_count || 0) * 2 + Number(s.play_count || 0);
  const items = all
    .filter((s) => (era === 'all' || s.k_era === era) && (genre === 'all' || s.k_genres.includes(genre)))
    .sort((a, b) => score(b) - score(a) || Number(b.wr_id) - Number(a.wr_id));
  const artists = (artistRows || []).map((a) => ({ ...a, song_count: Number(a.song_count || 0), has_encyclopedia: Number(a.has_encyclopedia) ? 1 : 0 }));
  return json({
    era, genre,
    eras: eraCounts,
    genres: genreCounts,
    total: items.length,
    items,
    artists: artists.slice(0, 12),
    stats: {
      songs: all.length,
      artists: artists.length,
      encyclopedia_artists: artists.filter((a) => a.has_encyclopedia).length,
      unknown_era: all.filter((s) => !s.k_era).length,
    },
  });
}

// =====================================================================
// v5.6: 음악사전(프로필 표 · 본문 섹션 · 디스코그래피) + 자동 링크 매칭
//   · discography 트랙에 song_wr_id 가 없어도, 이 아티스트의 등록 곡(posts)과 제목을
//     정규화 비교해 자동으로 /song/:id 링크를 붙인다. 나중에 영상이 등록되면 재작업 없이 즉시 연결.
//   · 매칭 범위는 해당 아티스트 곡(artist_slug 일치 또는 아티스트명 일치)으로만 제한한다.
// =====================================================================
const TRACK_BRACKET_RE = /\([^()]*\)|\[[^\[\]]*\]|（[^（）]*）|【[^【】]*】/g;
const TRACK_SUFFIX_TOKENS = ['officialmusicvideo', 'officiallyricvideo', 'officialvideo', 'officialaudio', 'remasteredversion', 'lyricvideo', 'musicvideo', 'remastered', 'remaster', 'official', 'lyrics', 'lyric', '가사영상', '뮤직비디오', 'audio', 'video', 'topic', '가사', 'mv', 'hd', '4k'];

function normalizeTitleKey(input) {
  let s = String(input || '').normalize('NFKC').toLowerCase();
  // (Remastered), (feat. ...), [Official Video] 같은 부제를 반복 제거
  for (let i = 0; i < 3; i++) {
    const next = s.replace(TRACK_BRACKET_RE, ' ');
    if (next === s) break;
    s = next;
  }
  // 괄호 없이 붙은 'feat. ...' / 'ft. ...' 꼬리 제거
  s = s.replace(/\s(?:feat\.?|ft\.?)\s+.*$/i, ' ');
  s = s.replace(/&/g, ' and ');
  let key = s.replace(/[^\p{L}\p{N}]+/gu, '');
  // 'Official Video' · 'Lyrics' · 'Topic' 등 흔한 꼬리말 제거(남는 글자가 있을 때만)
  for (let i = 0; i < 4; i++) {
    const hit = TRACK_SUFFIX_TOKENS.find((tok) => key.length > tok.length && key.endsWith(tok));
    if (!hit) break;
    key = key.slice(0, -hit.length);
  }
  return key;
}

function buildArtistNameKeys(artist) {
  const keys = new Set();
  for (const n of [artist?.name_en, artist?.name_ko, artist?.name_local]) {
    const k = normalizeTitleKey(n);
    if (k) keys.add(k);
  }
  return keys;
}

// 곡 제목 하나에서 매칭 후보 키(원문 키 + '아티스트명 - 제목' 형태에서 아티스트명을 뗀 키)
function titleMatchKeys(title, artistKeys) {
  const out = new Set();
  const base = normalizeTitleKey(title);
  if (!base) return out;
  out.add(base);
  for (const ak of artistKeys || []) {
    if (base.length > ak.length && base.startsWith(ak)) {
      const rest = base.slice(ak.length);
      if (rest) out.add(rest);
    }
  }
  return out;
}

function parseJsonArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try { const v = JSON.parse(value); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  return [];
}

function normalizeDictValue(v) {
  if (Array.isArray(v)) {
    return v.map((x) => {
      if (x && typeof x === 'object') {
        const href = String(x.href || x.url || '').trim();
        const text = String(x.text || x.label || href || '').trim().slice(0, 120);
        return href && /^https?:\/\//i.test(href) ? { text, href: href.slice(0, 500) } : text;
      }
      return String(x ?? '').trim();
    }).filter((x) => (typeof x === 'string' ? x !== '' : (x.text || x.href)));
  }
  return typeof v === 'string' ? v.trim() : (v === null || v === undefined ? '' : String(v));
}

function normalizeProfileTable(input) {
  const out = [];
  for (const r of parseJsonArray(input)) {
    if (!r || typeof r !== 'object') continue;
    const label = String(r.label || r.key || '').trim().slice(0, 60);
    if (!label) continue;
    let value = r.value;
    if (value === undefined && r.links !== undefined) value = r.links;
    out.push({ label, value: normalizeDictValue(value) });
  }
  return out;
}

function normalizeBioSections(input) {
  const out = [];
  for (const s of parseJsonArray(input)) {
    if (!s || typeof s !== 'object') continue;
    const heading = String(s.heading || s.title || '').trim().slice(0, 80);
    if (!heading) continue;
    const raw = s.body !== undefined ? s.body : (s.content !== undefined ? s.content : s.text);
    let paragraphs = [];
    if (Array.isArray(raw)) paragraphs = raw.map((p) => String(p ?? '').trim()).filter(Boolean);
    else paragraphs = String(raw ?? '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    out.push({ id: String(s.id || '').trim().slice(0, 40), heading, body: paragraphs });
  }
  return out;
}

// discography / discography_json 둘 다 허용 · tracks 문자열 배열이면 객체로 정규화
function normalizeDiscography(input) {
  const out = [];
  for (const a of parseJsonArray(input)) {
    if (!a || typeof a !== 'object') continue;
    const album = String(a.album || a.title || '').trim().slice(0, 160);
    if (!album) continue;
    const rawTracks = Array.isArray(a.tracks) ? a.tracks : [];
    const tracks = [];
    for (const t of rawTracks) {
      if (typeof t === 'string') {
        const title = t.trim().slice(0, 200);
        if (title) tracks.push({ track_no: tracks.length + 1, title });
        continue;
      }
      if (!t || typeof t !== 'object') continue;
      const title = String(t.title || t.name || '').trim().slice(0, 200);
      if (!title) continue;
      const tno = Number(t.track_no);
      const rec = { track_no: Number.isFinite(tno) && tno > 0 ? tno : tracks.length + 1, title };
      if (t.note) rec.note = String(t.note).trim().slice(0, 240);
      if (t.song_wr_id !== undefined && t.song_wr_id !== null && t.song_wr_id !== '') {
        const id = Number(t.song_wr_id);
        if (Number.isFinite(id) && id > 0) rec.song_wr_id = id;
      }
      tracks.push(rec);
    }
    const year = Number(a.release_year ?? a.year);
    out.push({
      album,
      release_year: Number.isFinite(year) && year > 0 ? year : null,
      type: String(a.type || '').trim().slice(0, 30),
      label: String(a.label || '').trim().slice(0, 80),
      description: String(a.description || a.desc || '').trim().slice(0, 500),
      tracks,
    });
  }
  return out;
}

function normalizeEncyclopediaRow(row) {
  return {
    artist_slug: row.artist_slug,
    profile_table: normalizeProfileTable(row.profile_table),
    bio_sections: normalizeBioSections(row.bio_sections),
    discography: normalizeDiscography(row.discography_json),
    source_note: String(row.source_note || ''),
    updated_at: String(row.updated_at || ''),
  };
}

// 음악사전의 discography + v5.5 upcoming 을 하나의 앨범별 작품 목록으로 합치고,
// 등록 곡과 제목이 일치하면 자동으로 wr_id(=/song/:id 링크)를 붙인다.
function buildArtistDiscography(enc, upcoming, pool, artist) {
  const artistKeys = buildArtistNameKeys(artist);
  const byWrId = new Map();
  const byTitle = new Map();
  const titleKeyCache = new Map();
  const keysOfTitle = (title) => {
    const raw = String(title || '');
    if (!titleKeyCache.has(raw)) titleKeyCache.set(raw, titleMatchKeys(raw, artistKeys));
    return titleKeyCache.get(raw);
  };
  for (const s of pool || []) {
    const wid = Number(s.wr_id);
    if (!Number.isFinite(wid)) continue;
    byWrId.set(wid, s);
    for (const k of keysOfTitle(s.wr_subject)) {
      if (!byTitle.has(k)) byTitle.set(k, s); // 아티스트 일치·조회수 높은 순으로 먼저 들어온 곡 유지
    }
  }
  const linkSong = (title, explicitId) => {
    const tKeys = keysOfTitle(title);
    // 수동 song_wr_id 최우선 — 단 이 아티스트 곡이면서 제목이 실제로 일치할 때만(다른 곡으로 wr_id 가 바뀐 경우 방어)
    if (explicitId !== undefined && explicitId !== null && explicitId !== '') {
      const sid = Number(explicitId);
      const s = Number.isFinite(sid) ? byWrId.get(sid) : null;
      if (s) {
        const pKeys = keysOfTitle(s.wr_subject);
        for (const k of tKeys) { if (pKeys.has(k)) return s; }
      }
    }
    for (const k of tKeys) {
      if (byTitle.has(k)) return byTitle.get(k);
    }
    return null;
  };
  const trackOut = (title, tt, fallbackNo) => {
    const song = linkSong(title, tt?.song_wr_id);
    const tno = Number(tt?.track_no);
    return {
      track_no: Number.isFinite(tno) && tno > 0 ? tno : fallbackNo,
      title,
      note: String(tt?.note || ''),
      wr_id: song ? Number(song.wr_id) : null,
      wr_subject: song ? song.wr_subject : null,
      youtube_id: song ? (song.wr_youtube_id || '') : '',
      linked: !!song,
    };
  };
  const seenTitleKeys = new Set();
  const albums = [];
  const albumIdx = new Map();
  const rawAlbums = enc && Array.isArray(enc.discography) ? enc.discography : [];
  for (const a of rawAlbums) {
    if (!a || typeof a !== 'object') continue;
    const albumName = String(a.album || '').trim();
    if (!albumName) continue;
    const tracks = [];
    for (const t of Array.isArray(a.tracks) ? a.tracks : []) {
      const tt = typeof t === 'string' ? { title: t } : (t || {});
      const title = String(tt.title || tt.name || '').trim();
      if (!title) continue;
      tracks.push(trackOut(title, tt, tracks.length + 1));
      const tk = normalizeTitleKey(title);
      if (tk) seenTitleKeys.add(tk);
    }
    const year = Number(a.release_year);
    albums.push({
      album: albumName,
      release_year: Number.isFinite(year) && year > 0 ? year : null,
      type: String(a.type || ''),
      label: String(a.label || ''),
      description: String(a.description || ''),
      album_seq: String(a.album_seq || ''),
      tracks,
    });
    const ak = normalizeTitleKey(albumName);
    if (ak && !albumIdx.has(ak)) albumIdx.set(ak, albums.length - 1);
  }
  // v5.5 artist_upcoming_tracks(630곡) 흡수 — 이미 디스코그래피에 있는 곡은 건너뛴다
  for (const g of upcoming || []) {
    const akey = normalizeTitleKey(g.album);
    for (const t of g.tracks || []) {
      const title = String(t.title || '').trim();
      const tk = normalizeTitleKey(title);
      if (!title || !tk || seenTitleKeys.has(tk)) continue;
      let idx = akey ? albumIdx.get(akey) : undefined;
      if (idx === undefined) {
        albums.push({
          album: g.album || '앨범',
          release_year: g.album_year ?? null,
          type: g.album_type || '',
          label: '',
          description: '',
          album_seq: g.album_seq || '',
          tracks: [],
        });
        idx = albums.length - 1;
        if (akey) albumIdx.set(akey, idx);
      }
      albums[idx].tracks.push(trackOut(title, null, albums[idx].tracks.length + 1));
      seenTitleKeys.add(tk);
    }
  }
  const album_count = albums.length;
  const track_count = albums.reduce((n, a) => n + a.tracks.length, 0);
  const linked_count = albums.reduce((n, a) => n + a.tracks.reduce((m, t) => m + (t.linked ? 1 : 0), 0), 0);
  return {
    has_encyclopedia: !!(enc && ((enc.profile_table || []).length || (enc.bio_sections || []).length || rawAlbums.length)),
    albums,
    album_count,
    track_count,
    linked_count,
  };
}

async function handleGetArtist(env, slug) {
  const artist = await env.DB.prepare('SELECT * FROM artists WHERE artist_slug = ?').bind(slug).first();
  if (!artist) return json({ error: '아티스트를 찾을 수 없습니다.' }, 404);
  const { results: songs } = await env.DB
    .prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.artist_slug = ? AND p.status='active' AND p.wr_status='published' ORDER BY p.release_year DESC, p.wr_hit DESC`)
    .bind(slug)
    .all();
  // v5.5: '수집 예정 (앨범별)' — 아직 영상·해설이 없는 곡 제목만 앨범별로 묶어 반환(빈 /song/* 페이지 없음)
  let upcoming = [];
  let upcomingCount = 0;
  try {
    const { results: upRows } = await env.DB
      .prepare('SELECT aut_no AS no, album, album_seq, album_type, album_year, title, release_year, era_decade, verified FROM artist_upcoming_tracks WHERE artist_id = ? ORDER BY sort_order ASC, aut_id ASC')
      .bind(slug)
      .all();
    const albumIdx = new Map();
    for (const r of upRows || []) {
      const key = `${r.album_seq || ''}|${r.album || ''}|${r.album_year ?? ''}`;
      let grp = albumIdx.get(key);
      if (!grp) {
        grp = { album: r.album || '', album_seq: r.album_seq || '', album_type: r.album_type || '', album_year: Number.isFinite(Number(r.album_year)) && r.album_year !== null ? Number(r.album_year) : null, tracks: [] };
        albumIdx.set(key, grp);
        upcoming.push(grp);
      }
      grp.tracks.push({ no: Number(r.no), title: r.title || '', release_year: r.release_year === null || r.release_year === undefined ? null : Number(r.release_year), era_decade: r.era_decade || '', verified: Number(r.verified) === 1 });
      upcomingCount++;
    }
  } catch (e) { /* v5.5 테이블 미적용 DB에서도 기존 응답 그대로 */ }

  // v5.6: 음악사전 행(있으면) — 테이블 미적용 DB에서도 기존 응답 그대로
  let encRow = null;
  try {
    encRow = await env.DB.prepare('SELECT artist_slug, profile_table, bio_sections, discography_json, source_note, updated_at FROM artist_encyclopedia WHERE artist_slug = ?').bind(slug).first();
  } catch (e) { encRow = null; }
  const encyclopedia = encRow ? normalizeEncyclopediaRow(encRow) : null;

  // 자동 링크 매칭용 등록 곡 풀 — 이 아티스트 곡(artist_slug 일치 또는 아티스트명 일치)만 사용
  let matchPool = songs || [];
  try {
    const nameVals = [...new Set([artist.name_ko, artist.name_en, artist.name_local].map((v) => String(v || '').trim()).filter(Boolean))];
    if (nameVals.length) {
      const inPh = nameVals.map(() => 'lower(?)').join(', ');
      const { results: extra } = await env.DB
        .prepare(`SELECT ${SONG_COLS_LITE} FROM posts p WHERE p.status='active' AND p.wr_status='published' AND (p.artist_slug = ? OR lower(trim(p.wr_artist)) IN (${inPh})) ORDER BY CASE WHEN p.artist_slug = ? THEN 0 ELSE 1 END, p.wr_hit DESC, p.wr_id ASC`)
        .bind(slug, ...nameVals.map((v) => v.toLowerCase()), slug)
        .all();
      matchPool = extra || matchPool;
    }
  } catch (e) { matchPool = songs || []; }

  const discography = buildArtistDiscography(encyclopedia, upcoming, matchPool, artist);
  const encyclopediaOut = encyclopedia ? {
    artist_slug: encyclopedia.artist_slug,
    profile_table: encyclopedia.profile_table,
    bio_sections: encyclopedia.bio_sections,
    source_note: encyclopedia.source_note,
    updated_at: encyclopedia.updated_at,
  } : null;
  return json({ artist, songs: songs || [], upcoming, upcoming_count: upcomingCount, encyclopedia: encyclopediaOut, discography });
}

// v5.6: 관리자 음악사전 API
async function handleAdminListArtistEncyclopedia(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth || auth.user.mb_level < 10) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const { results } = await env.DB.prepare(
    `SELECT e.artist_slug, a.name_ko, a.name_en, e.updated_at, length(e.profile_table) AS profile_len, length(e.bio_sections) AS bio_len, length(e.discography_json) AS disc_len
     FROM artist_encyclopedia e LEFT JOIN artists a ON a.artist_slug = e.artist_slug ORDER BY e.updated_at DESC, e.artist_slug ASC`
  ).all();
  return json({ items: results || [], total: (results || []).length });
}

async function upsertArtistEncyclopediaItem(env, item) {
  if (!item || typeof item !== 'object') return { ok: false, error: '항목이 객체가 아닙니다.' };
  const slug = String(item.artist_slug || '').trim().toLowerCase();
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return { ok: false, artist_slug: slug, error: 'artist_slug 형식 오류(영문 소문자/숫자/하이픈)' };
  const exists = await env.DB.prepare('SELECT artist_slug FROM artists WHERE artist_slug = ?').bind(slug).first();
  if (!exists) return { ok: false, artist_slug: slug, error: 'artists 테이블에 없는 아티스트입니다.' };
  const profile_table = normalizeProfileTable(item.profile_table);
  const bio_sections = normalizeBioSections(item.bio_sections);
  const discography = normalizeDiscography(item.discography_json !== undefined ? item.discography_json : item.discography);
  const source_note = String(item.source_note || '').trim().slice(0, 1000);
  if (!profile_table.length && !bio_sections.length && !discography.length) return { ok: false, artist_slug: slug, error: 'profile_table · bio_sections · discography 중 하나 이상이 필요합니다.' };
  const pJson = JSON.stringify(profile_table);
  const bJson = JSON.stringify(bio_sections);
  const dJson = JSON.stringify(discography);
  if (pJson.length + bJson.length + dJson.length > 400000) return { ok: false, artist_slug: slug, error: '데이터가 너무 큽니다(최대 400KB).' };
  await env.DB.prepare(
    `INSERT INTO artist_encyclopedia (artist_slug, profile_table, bio_sections, discography_json, source_note, updated_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(artist_slug) DO UPDATE SET profile_table=excluded.profile_table, bio_sections=excluded.bio_sections, discography_json=excluded.discography_json, source_note=excluded.source_note, updated_at=datetime('now')`
  ).bind(slug, pJson, bJson, dJson, source_note).run();
  return { ok: true, artist_slug: slug, profile_rows: profile_table.length, sections: bio_sections.length, albums: discography.length, tracks: discography.reduce((n, a) => n + a.tracks.length, 0) };
}

async function handleAdminUpsertArtistEncyclopedia(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth || auth.user.mb_level < 10) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const body = await readJsonBody(request);
  const items = Array.isArray(body) ? body : (Array.isArray(body?.items) ? body.items : [body]);
  if (!items.length || items.length > 60) return json({ error: '1~60명의 아티스트 항목이 필요합니다.' }, 400);
  const results = [];
  let updated = 0;
  for (const item of items) {
    const r = await upsertArtistEncyclopediaItem(env, item);
    results.push(r);
    if (r.ok) updated++;
  }
  if (updated) { try { await logAudit(env, auth.user.mb_id, 'encyclopedia', `음악사전 ${updated}명 반영`); } catch (e) {} }
  return json({ ok: updated === items.length, updated, failed: items.length - updated, results });
}

async function handleAdminDeleteArtistEncyclopedia(request, env, slug) {
  const auth = await getCurrentUser(request, env);
  if (!auth || auth.user.mb_level < 10) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const r = await env.DB.prepare('DELETE FROM artist_encyclopedia WHERE artist_slug = ?').bind(slug).run();
  return json({ ok: true, artist_slug: slug, deleted: Number(r?.meta?.changes || 0) });
}

// =====================================================================
// v5.7: 곡 wr_artist → artists 자동 연결·생성
//   · 새 곡 등록(POST /api/posts · POST /api/agent/ingest · POST /api/admin/import) 시
//     wr_artist 가 artists 테이블에 없으면 artists 행을 자동 생성하고 posts.artist_slug 를 연결한다.
//   · 논스톱 모음(content_type='mix') · 음악 게시판이 아닌 글 · 빈 이름 · 제작사 표기는 건너뛴다.
//   · 이미 artist_slug 가 채워진 곡은 덮어쓰지 않는다.
//   · 표기 정규화(scripts 와 migrate_v57.sql 생성 규칙과 동일):
//       (feat. …) / feat. … 제거 → 끝 괄호는 별칭(방탄소년단 (BTS) → 방탄소년단 + BTS)
//       → '&' ',' '/' 앞의 첫 아티스트를 리드로 사용(Simon & Garfunkel 같은 활동명은 통째로 유지)
//   · slug 는 artist_upcoming_tracks.artist_id 와 같은 슬러그를 우선 사용 → '대표 앨범 · 수록곡' 자동 연결
// =====================================================================
const ARTIST_KEEP_WHOLE = { 'simon and garfunkel': 'simon-and-garfunkel', 'earth wind and fire': 'earth-wind-fire' };
const ARTIST_NON_NAMES = new Set(['various artists', 'media right productions']);
const ARTIST_SPECIAL_ALIAS = { 'dmitri shostakovich': 'shostakovich', 'andre rieu': 'shostakovich', '쇼스타코비치': 'shostakovich', '앙드레 류': 'shostakovich' };
const ARTIST_MASTER_ALIAS = { 'dave brubeck quartet': 'dave-brubeck', 'nat king cole trio': 'nat-king-cole' };
const ARTIST_KOREAN_ROMAN = { '유재하': ['Yoo Jae-ha', 'yoo-jaeha'] };
const ARTIST_CONTINENT = {
  KR: 'Asia', JP: 'Asia', CN: 'Asia', TW: 'Asia', HK: 'Asia', IN: 'Asia', TH: 'Asia', VN: 'Asia', PH: 'Asia', ID: 'Asia', MY: 'Asia', SG: 'Asia',
  US: 'North America', CA: 'North America', MX: 'North America', CU: 'North America', JM: 'North America', PR: 'North America', BB: 'North America', DO: 'North America',
  GB: 'Europe', DE: 'Europe', FR: 'Europe', IT: 'Europe', SE: 'Europe', NO: 'Europe', FI: 'Europe', PL: 'Europe', NL: 'Europe', AT: 'Europe', ES: 'Europe',
  RU: 'Europe', IE: 'Europe', GR: 'Europe', CH: 'Europe', BE: 'Europe', DK: 'Europe', PT: 'Europe', CZ: 'Europe', HU: 'Europe',
  CO: 'South America', BR: 'South America', AR: 'South America', CL: 'South America', PE: 'South America', VE: 'South America', EC: 'South America',
  NG: 'Africa', ZA: 'Africa', CM: 'Africa', GH: 'Africa', KE: 'Africa', EG: 'Africa', MA: 'Africa', ET: 'Africa', SN: 'Africa', TZ: 'Africa',
  AU: 'Oceania', NZ: 'Oceania',
};
const ARTIST_AUTO_BIO_RE = /^등록된 곡 \d+곡 · 상세 음악사전 정보 준비 중$/;
const ARTIST_HANGUL_CHO = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
const ARTIST_HANGUL_JUNG = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
const ARTIST_HANGUL_JONG = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'p', 'l', 'l', 'l', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];

function artistKey(input) {
  return String(input || '').normalize('NFKC').trim().toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[.'’`´]/g, '')
    .replace(/[^0-9a-z\uac00-\ud7a3\u3040-\u30ff\u4e00-\u9fff ]+/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

function parseArtistName(raw) {
  let s = String(raw || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  const aliases = [];
  const tm = s.match(/\s*\(([^()]*)\)\s*$/);
  if (tm && !/^(?:feat\.?|ft\.?|featuring|with)\b/i.test(String(tm[1] || '').trim())) {
    aliases.push(String(tm[1] || '').trim());
    s = s.slice(0, tm.index).trim().replace(/\s+/g, ' ');
  }
  s = s.replace(/\(\s*(?:feat\.?|ft\.?|featuring|with)\b[^()]*\)/gi, '').replace(/\s+/g, ' ').trim();
  s = s.replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.*$/i, '').trim();
  if (ARTIST_KEEP_WHOLE[artistKey(s)]) return { primary: s, aliases };
  const primary = s.split(/\s+(?:&|x|×|with)\s+|,\s+|\s+\/\s+/)[0].trim();
  return { primary, aliases };
}

function romanizeHangul(text) {
  let out = '';
  for (const ch of String(text || '')) {
    const code = ch.codePointAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) {
      const n = code - 0xAC00;
      out += ARTIST_HANGUL_CHO[Math.floor(n / 588)] + ARTIST_HANGUL_JUNG[Math.floor((n % 588) / 28)] + ARTIST_HANGUL_JONG[n % 28];
    } else out += ch;
  }
  return out;
}

function artistSlugify(name) {
  let s = String(name || '').normalize('NFKC');
  if (/[\uac00-\ud7a3]/.test(s)) s = romanizeHangul(s);
  s = s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  s = s.toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '');
  s = s.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/-+/g, '-');
  return s.slice(0, 60).replace(/^-+|-+$/g, '');
}

function artistInitialEn(name) {
  const m = String(name || '').match(/[A-Za-z]/);
  return m ? m[0].toUpperCase() : '';
}

function artistInitialKo(name) {
  const ch = String(name || '').trim().charAt(0);
  if (!ch) return '';
  const code = ch.codePointAt(0);
  if (code >= 0xAC00 && code <= 0xD7A3) {
    const table = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
    const basic = { 'ㄲ': 'ㄱ', 'ㄸ': 'ㄷ', 'ㅃ': 'ㅂ', 'ㅆ': 'ㅅ', 'ㅉ': 'ㅈ' };
    const c = table[Math.floor((code - 0xAC00) / 588)] || '';
    return basic[c] || c;
  }
  return '';
}

const artistLookupCache = new WeakMap();
async function loadArtistLookup(env) {
  const db = env.DB;
  const cached = artistLookupCache.get(db);
  if (cached && Date.now() - cached.ts < 30000) return cached;
  const map = { existing: new Map(), master: new Map(), slugs: new Set(), ts: Date.now() };
  try {
    const { results } = await db.prepare('SELECT artist_slug, name_ko, name_en, name_local FROM artists').all();
    for (const a of results || []) {
      if (!a || !a.artist_slug) continue;
      map.slugs.add(a.artist_slug);
      for (const v of [a.name_ko, a.name_en, a.name_local, String(a.artist_slug).replace(/-/g, ' ')]) {
        const k = artistKey(v);
        if (k && !map.existing.has(k)) map.existing.set(k, a.artist_slug);
      }
    }
  } catch (e) {}
  for (const [k, v] of Object.entries(ARTIST_SPECIAL_ALIAS)) map.existing.set(k, v);
  try {
    const { results } = await db.prepare('SELECT DISTINCT artist_id, artist_name FROM artist_upcoming_tracks').all();
    for (const r of results || []) {
      const disp = String(r.artist_name || '');
      const parts = [disp];
      const m = disp.match(/^(.*?)\s*\((.+)\)\s*$/);
      if (m) parts.push(m[1], m[2]);
      for (const part of parts) { const k = artistKey(part); if (k && !map.master.has(k)) map.master.set(k, r.artist_id); }
    }
  } catch (e) {}
  for (const [k, v] of Object.entries(ARTIST_MASTER_ALIAS)) if (!map.master.has(k)) map.master.set(k, v);
  artistLookupCache.set(db, map);
  return map;
}

async function createAutoArtistRow(env, lookup, slug, primary, country, youtubeId) {
  const kr = ARTIST_KOREAN_ROMAN[primary];
  const hasHangul = /[\uac00-\ud7a3]/.test(primary);
  const nameKo = primary;
  const nameEn = kr ? kr[0] : primary;
  const nameLocal = hasHangul ? nameKo : nameEn;
  const cc = (String(country || 'KR').toUpperCase().slice(0, 4)) || 'KR';
  const continent = ARTIST_CONTINENT[cc] || 'Asia';
  const row = {
    artist_slug: slug, name_ko: nameKo, name_en: nameEn, name_local: nameLocal,
    country: cc, continent, artist_type: 'solo',
    initial_ko: hasHangul ? artistInitialKo(nameKo) : '',
    initial_en: artistInitialEn(nameEn) || artistInitialEn(slug),
    image_url: youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` : '',
    bio: '등록된 곡 1곡 · 상세 음악사전 정보 준비 중',
    popularity: 1,
  };
  await env.DB.prepare(
    `INSERT OR IGNORE INTO artists (artist_slug, name_ko, name_en, name_local, country, continent, artist_type, initial_ko, initial_en, image_url, bio, popularity)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(row.artist_slug, row.name_ko, row.name_en, row.name_local, row.country, row.continent, row.artist_type, row.initial_ko, row.initial_en, row.image_url, row.bio, row.popularity).run();
  lookup.slugs.add(slug);
  for (const v of [nameKo, nameEn, nameLocal, slug.replace(/-/g, ' ')]) {
    const k = artistKey(v);
    if (k && !lookup.existing.has(k)) lookup.existing.set(k, slug);
  }
  return slug;
}

// 곡 정보로 아티스트 slug 를 찾거나(기존) 없으면 새로 만든다. 건너뛸 항목은 null.
async function resolveSongArtistSlug(env, { wrArtist, boTable, contentType, country, youtubeId }) {
  if (String(boTable || 'music') !== 'music') return null;
  if (String(contentType || 'song') === 'mix') return null;
  const raw = String(wrArtist || '').trim();
  const rawKey = artistKey(raw);
  if (!rawKey || ARTIST_NON_NAMES.has(rawKey)) return null;
  const { primary, aliases } = parseArtistName(raw);
  const cands = [primary, ...aliases.filter(Boolean), raw].map(artistKey).filter(Boolean);
  if (!cands.length) return null;
  const lookup = await loadArtistLookup(env);
  for (const k of cands) { if (lookup.existing.has(k)) return lookup.existing.get(k); }
  for (const k of cands) {
    if (lookup.master.has(k)) {
      const slug = lookup.master.get(k);
      if (lookup.slugs.has(slug)) return slug;
      if (/^[a-z0-9-]{2,60}$/.test(slug)) return createAutoArtistRow(env, lookup, slug, primary, country, youtubeId);
    }
  }
  const kr = ARTIST_KOREAN_ROMAN[primary];
  const base = (kr ? kr[1] : artistSlugify(primary)) || ('artist-' + (artistKey(primary) || 'x').split('').reduce((h, c) => ((h * 31 + c.codePointAt(0)) >>> 0), 7).toString(36));
  let slug = base.slice(0, 60).replace(/^-+|-+$/g, '');
  if (slug.length < 2) slug = (slug + '-artist').slice(0, 60);
  if (lookup.slugs.has(slug)) {
    const root = slug.slice(0, 56);
    let i = 2;
    while (lookup.slugs.has(`${root}-${i}`)) i++;
    slug = `${root}-${i}`;
  }
  return createAutoArtistRow(env, lookup, slug, primary, country, youtubeId);
}

// 자동 생성 아티스트(‘등록된 곡 N곡 · …’ bio)만 곡 수·인기도를 다시 맞춘다. 사람이 쓴 소개문은 건드리지 않는다.
async function refreshAutoArtistStats(env, slug) {
  if (!slug) return;
  try {
    const row = await env.DB.prepare('SELECT bio FROM artists WHERE artist_slug = ?').bind(slug).first();
    if (!row || !ARTIST_AUTO_BIO_RE.test(String(row.bio || ''))) return;
    const c = await env.DB.prepare("SELECT COUNT(*) AS n FROM posts WHERE artist_slug = ? AND status != 'hidden'").bind(slug).first();
    const n = Math.max(1, Number(c?.n || 0));
    await env.DB.prepare('UPDATE artists SET bio = ?, popularity = ? WHERE artist_slug = ?')
      .bind(`등록된 곡 ${n}곡 · 상세 음악사전 정보 준비 중`, Math.min(74, n), slug).run();
  } catch (e) {}
}

// 새로 저장된 곡 1건에 아티스트를 연결 (artist_slug 가 비어 있을 때만 채운다)
async function linkSongArtist(env, wrId, { boTable, contentType, wrArtist, country, youtubeId }) {
  try {
    const slug = await resolveSongArtistSlug(env, { wrArtist, boTable, contentType, country, youtubeId });
    if (!slug) return null;
    await env.DB.prepare("UPDATE posts SET artist_slug = ? WHERE wr_id = ? AND (artist_slug IS NULL OR artist_slug = '')").bind(slug, wrId).run();
    await refreshAutoArtistStats(env, slug);
    return slug;
  } catch (e) {
    console.error('linkSongArtist:', e);
    return null;
  }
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

  const newWrId = res.meta.last_row_id;
  // v5.7: 음악 곡이면 wr_artist → artists 자동 생성·연결 (논스톱 모음·매거진은 건너뜀)
  const artistSlug = await linkSongArtist(env, newWrId, { boTable: bo_table, contentType: content_type, wrArtist: wr_artist, country, youtubeId: yt.id });
  await addPointsOnce(env, auth.user.mb_id, POINT_POST_WRITE, `콘텐츠 등록: ${wr_subject.slice(0, 40)}`, 'post', String(newWrId));
  return json({ wr_id: newWrId, wr_status, ok: true, artist_slug: artistSlug }, 201);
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
  // v5.7: artist_slug 가 비어 있는 곡을 수정 저장하면 그 시점에 아티스트를 찾거나 생성해 연결
  try {
    const cur = await env.DB.prepare('SELECT artist_slug, bo_table, content_type, wr_artist, country, wr_youtube_id FROM posts WHERE wr_id = ?').bind(wrId).first();
    if (cur && !cur.artist_slug && cur.bo_table === 'music' && cur.content_type === 'song') {
      await linkSongArtist(env, wrId, { boTable: cur.bo_table, contentType: cur.content_type, wrArtist: cur.wr_artist, country: cur.country, youtubeId: cur.wr_youtube_id });
    }
  } catch (e) { console.error('update linkSongArtist:', e); }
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
    const ins = await env.DB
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
    // v5.7: 일괄 등록 곡도 wr_artist → artists 자동 생성·연결
    await linkSongArtist(env, ins.meta.last_row_id, { boTable, contentType: 'song', wrArtist: String(r.wr_artist || r.artist || ''), country: String(r.country || 'KR').trim().toUpperCase().slice(0, 4), youtubeId: yt.id });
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
    // v5.2: 마켓 설정 (무통장 입금 계좌 · 홍보 슬롯 가격)
    bank_name: '',
    bank_account: '',
    bank_holder: '',
    promote_slots: '[]',
    // v5.3: 결제수단 7종 ON/OFF · 포인트 결제 설정
    payment_methods: JSON.stringify(DEFAULT_PAYMENT_METHODS),
    point_min: '100',
    point_max_ratio: '100',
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
  const [songs, magPosts, artists, members, eras, views, broken, comments, pendingPosts, pendingReports, pendingInquiries, newMembers7, messages, marketItems, audioItems, pendingOrders, pendingPromote] = await Promise.all([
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
    env.DB.prepare('SELECT COUNT(*) AS c FROM market_items').first(),
    env.DB.prepare('SELECT COUNT(*) AS c FROM audio_products').first(),
    env.DB.prepare("SELECT COUNT(*) AS c FROM market_orders WHERE mo_status='pending'").first(),
    env.DB.prepare("SELECT COUNT(*) AS c FROM promote_requests WHERE pr_status='pending'").first(),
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
      market_items: Number(marketItems?.c || 0),
      audio_items: Number(audioItems?.c || 0),
      pending_orders: Number(pendingOrders?.c || 0),
      pending_promote: Number(pendingPromote?.c || 0),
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
  const allowedKeys = ['site_name', 'site_operator', 'seo_title', 'seo_description', 'adsense_enabled', 'adsense_client', 'adsense_slot_top', 'adsense_slot_bottom', 'coupang_enabled', 'coupang_partner_id', 'coupang_banner_id', 'ga4_enabled', 'ga4_id', 'hero_fixed_wr_id', 'nav_menu', 'shop_enabled', 'radio_autoplay', 'bank_name', 'bank_account', 'bank_holder', 'promote_slots', 'payment_methods', 'point_min', 'point_max_ratio'];
  const stmts = [];
  for (const key of allowedKeys) {
    if (body[key] === undefined) continue;
    let val = String(body[key]).trim().slice(0, 500);
    if (key === 'nav_menu') {
      const raw = typeof body[key] === 'string' ? body[key] : JSON.stringify(body[key]);
      val = String(raw).slice(0, 6000);
    } else if (key === 'promote_slots') {
      let arr = [];
      try { arr = typeof body[key] === 'string' ? JSON.parse(body[key]) : body[key]; } catch { arr = null; }
      if (!Array.isArray(arr)) return json({ error: 'promote_slots 형식이 올바르지 않습니다.' }, 400);
      val = JSON.stringify(parsePromoteSlots(arr));
    } else if (key === 'hero_fixed_wr_id') {
      const n = Number(body[key]);
      val = Number.isInteger(n) && n > 0 ? String(n) : '';
    } else if (key === 'payment_methods') {
      // v5.3: 결제수단별 ON/OFF (7종) — 최소 1종 이상 활성화 유지
      let obj = null;
      try { obj = typeof body[key] === 'string' ? JSON.parse(body[key]) : body[key]; } catch { obj = null; }
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return json({ error: 'payment_methods 형식이 올바르지 않습니다.' }, 400);
      const parsed = parsePaymentMethods(obj);
      if (!PAYMENT_METHOD_KEYS.some((k) => parsed[k])) return json({ error: '결제수단은 최소 1개 이상 활성화해야 합니다.' }, 400);
      val = JSON.stringify(parsed);
    } else if (key === 'point_min') {
      const n = Number(body[key]);
      if (!Number.isFinite(n) || n < 0 || n > 1000000) return json({ error: '최소 사용 포인트는 0~1,000,000 사이의 숫자로 입력하세요.' }, 400);
      val = String(Math.round(n));
    } else if (key === 'point_max_ratio') {
      const n = Number(body[key]);
      if (!Number.isFinite(n) || n < 1 || n > 100) return json({ error: '최대 할인 비율은 1~100 사이의 숫자로 입력하세요.' }, 400);
      val = String(Math.round(n));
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

    // v5.7: 입고된 음악 곡이면 wr_artist → artists 자동 생성·연결 (논스톱 모음·매거진은 건너뜀)
    const ingestArtistSlug = await linkSongArtist(env, ins.meta.last_row_id, {
      boTable: String(item.bo_table || 'music'),
      contentType,
      wrArtist: String(item.wr_artist || item.artist || '').trim(),
      country: String(item.country || 'KR').trim().toUpperCase().slice(0, 4),
      youtubeId: yt.id,
    });

    report.inserted++;
    report.results.push({ wr_id: ins.meta.last_row_id, subject, wr_status: 'pending', yt_status: ytStatus, artist_slug: ingestArtistSlug, warnings: itemWarnings });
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
  const target_type = b?.target_type === 'comment' ? 'comment' : (b?.target_type === 'audio' ? 'audio' : 'post');
  const target_id = Number(b?.target_id);
  const reason = String(b?.reason || '기타').trim().slice(0, 60) || '기타';
  const detail = String(b?.detail || '').trim().slice(0, 500);
  if (!Number.isInteger(target_id) || target_id <= 0) return json({ error: '신고 대상을 찾을 수 없습니다.' }, 400);
  if (target_type === 'post') {
    const p = await env.DB.prepare('SELECT 1 FROM posts WHERE wr_id = ?').bind(target_id).first();
    if (!p) return json({ error: '신고할 게시글을 찾을 수 없습니다.' }, 404);
  } else if (target_type === 'audio') {
    const ap = await env.DB.prepare('SELECT 1 FROM audio_products WHERE ap_id = ?').bind(target_id).first();
    if (!ap) return json({ error: '신고할 자작곡 상품을 찾을 수 없습니다.' }, 404);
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
                 WHEN r.target_type = 'audio' THEN (SELECT ap_title FROM audio_products ap WHERE ap.ap_id = r.target_id)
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

// --- 방문 통계 (경량 일별 카운터 + v5.4 유입 경로·봇·랜딩 상세) ----------

const OWN_REFERRER_HOSTS = new Set(['omp.kr', 'www.omp.kr', 'music-portal-cf.037979.workers.dev']);
const OTHER_SEARCH_DOMAINS = ['bing.com', 'search.yahoo.com', 'duckduckgo.com', 'search.brave.com', 'yandex.com', 'yandex.ru', 'baidu.com'];
const SOCIAL_REFERRER_DOMAINS = [
  'instagram.com', 'instagr.am', 'tiktok.com', 'youtube.com', 'youtu.be',
  'facebook.com', 'fb.com', 'fb.me', 't.co', 'twitter.com', 'x.com',
  'kakao.com', 'band.us',
];

function hostMatchesDomain(host, domain) {
  return host === domain || host.endsWith(`.${domain}`);
}

function isBotUserAgent(userAgent) {
  const ua = String(userAgent || '');
  if (!ua) return false;
  return /googlebot|bingbot|yandexbot|baiduspider|yeti\/|daumoa|slurp|duckduckbot|facebookexternalhit|kakaotalk-scrap|headlesschrome|playwright|puppeteer|phantomjs|curl\/|wget\/|python-requests|python-urllib|go-http-client|epochal-search|scrapy|crawler|spider|bot(?:[\/_\-\d]|$)/i.test(ua);
}

// Referer 헤더(또는 SPA 첫 진입 시 document.referrer)를 호스트·유입 유형으로 분류한다.
// - 자체 도메인(내부 이동)·빈 값·해석 불가 → direct (host '')
// - 검색엔진: google / naver / daum(다음 + 기타 검색엔진 버킷)
// - SNS: instagram · tiktok · youtube · facebook · X · kakao · band 등
function classifyReferrer(rawReferrer) {
  const raw = String(rawReferrer || '').trim();
  if (!raw) return { host: '', type: 'direct' };
  let parsed;
  try {
    parsed = new URL(raw.startsWith('//') ? `https:${raw}` : raw);
  } catch {
    return { host: '', type: 'direct' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return { host: '', type: 'direct' };
  let host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host) return { host: '', type: 'direct' };
  if (OWN_REFERRER_HOSTS.has(host) || host.endsWith('.omp.kr') || host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]') {
    return { host: '', type: 'direct' };
  }
  if (host.startsWith('www.')) host = host.slice(4);
  if (/(^|\.)google\.[a-z]{2,}(?:\.[a-z]{2,})?$/.test(host)) return { host, type: 'google' };
  if (hostMatchesDomain(host, 'naver.com') || hostMatchesDomain(host, 'naver.me')) return { host, type: 'naver' };
  if (hostMatchesDomain(host, 'daum.net') || OTHER_SEARCH_DOMAINS.some((d) => hostMatchesDomain(host, d))) return { host, type: 'daum' };
  if (SOCIAL_REFERRER_DOMAINS.some((d) => hostMatchesDomain(host, d))) return { host, type: 'social' };
  return { host, type: 'other' };
}

function pickPageReferrer(body, request) {
  // SPA 첫 진입: fetch 의 Referer 헤더는 현재 페이지(omp.kr) 자신이므로 body.referrer(document.referrer)를 우선한다.
  const bodyRef = typeof body?.referrer === 'string' ? body.referrer.trim().slice(0, 1000) : '';
  const raw = bodyRef || request.headers.get('Referer') || request.headers.get('Referrer') || '';
  return classifyReferrer(raw);
}

async function handlePageView(request, env, ctx) {
  try {
    const body = await readJsonBody(request);
    const p = String(body?.path || '/').split(/[?#]/)[0].slice(0, 120);
    if (!p.startsWith('/') || p.startsWith('/api/') || p === '/admin' || p.startsWith('/admin/')) return json({ ok: true });
    const today = kstDateKey();
    const cookies = parseCookies(request.headers.get('Cookie'));
    let vid = String(cookies[VISITOR_COOKIE] || '');
    let extra = {};
    if (!/^[a-zA-Z0-9-]{8,40}$/.test(vid)) {
      vid = crypto.randomUUID();
      extra = { 'Set-Cookie': `${VISITOR_COOKIE}=${encodeURIComponent(vid)}; Path=/; SameSite=Lax; Max-Age=${365 * 86400}` };
    }
    const userAgent = String(request.headers.get('User-Agent') || '').slice(0, 300);
    const isBot = isBotUserAgent(userAgent) ? 1 : 0;
    const referrer = pickPageReferrer(body, request);
    // 요청 응답을 블로킹하지 않도록 D1 기록은 ctx.waitUntil 로 비동기 실행 (로컬 하네스처럼 ctx 가 없으면 동기 대기)
    const record = (async () => {
      await env.DB.prepare(
        "INSERT INTO page_views (pv_date, pv_views, pv_visitors, updated_at) VALUES (?, 1, 0, datetime('now')) ON CONFLICT(pv_date) DO UPDATE SET pv_views = pv_views + 1, updated_at = datetime('now')"
      ).bind(today).run();
      const ins = await env.DB.prepare('INSERT OR IGNORE INTO visitor_days (vd_date, vd_vid) VALUES (?, ?)').bind(today, vid).run();
      const isLanding = Number(ins?.meta?.changes || 0) > 0 ? 1 : 0;
      if (isLanding) {
        await env.DB.prepare('UPDATE page_views SET pv_visitors = pv_visitors + 1 WHERE pv_date = ?').bind(today).run();
      }
      await env.DB.prepare(
        'INSERT INTO page_view_events (pve_date, pve_path, pve_visitor, pv_referrer_host, pv_referrer_type, pv_is_bot, pve_is_landing, pve_user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime(\'now\'))'
      ).bind(today, p, vid, referrer.host, referrer.type, isBot, isLanding, userAgent).run();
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
    main: rows.filter((b) => b.bn_type === 'main'),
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
  let reqUrl;
  try { reqUrl = new URL(request.url); } catch { reqUrl = new URL('https://omp.kr/api/admin/analytics'); }
  const excludeRaw = reqUrl.searchParams.get('exclude_bots');
  const includeRaw = reqUrl.searchParams.get('include_bots');
  let excludeBots = true; // 기본값: 봇 제외 보기 ON
  if (excludeRaw !== null) excludeBots = !['0', 'false', 'no', 'off'].includes(String(excludeRaw).toLowerCase());
  else if (includeRaw !== null) excludeBots = !['1', 'true', 'yes', 'on'].includes(String(includeRaw).toLowerCase());

  const days = [];
  for (let i = 13; i >= 0; i--) {
    days.push(new Date(Date.now() - i * 86400000 + 9 * 3600000).toISOString().slice(0, 10));
  }
  const from = days[0];
  const today = days[days.length - 1];
  const botWhere = excludeBots ? ' AND pv_is_bot = 0' : '';
  const safeAll = (p) => p.catch((e) => { console.error('analytics query:', e); return { results: [] }; });
  const [pvRes, evRes, typeRes, hostRes, landingRes, songsRes, kwRes, summaryRes, genreRes, boardRes] = await Promise.all([
    env.DB.prepare('SELECT pv_date, pv_views, pv_visitors FROM page_views WHERE pv_date >= ? ORDER BY pv_date ASC').bind(from).all(),
    safeAll(env.DB.prepare(
      `SELECT pve_date AS date, COUNT(*) AS views, COUNT(DISTINCT pve_visitor) AS visitors,
              SUM(CASE WHEN pv_is_bot = 1 THEN 1 ELSE 0 END) AS bot_views,
              COUNT(DISTINCT CASE WHEN pv_is_bot = 1 THEN pve_visitor END) AS bot_visitors
         FROM page_view_events WHERE pve_date >= ? GROUP BY pve_date`
    ).bind(from).all()),
    safeAll(env.DB.prepare(
      `SELECT pv_referrer_type AS type, COUNT(*) AS cnt FROM page_view_events WHERE pve_date >= ?${botWhere} GROUP BY pv_referrer_type`
    ).bind(from).all()),
    safeAll(env.DB.prepare(
      `SELECT pv_referrer_host AS host, pv_referrer_type AS type, COUNT(*) AS cnt FROM page_view_events
        WHERE pve_date >= ? AND pv_referrer_host <> ''${botWhere}
        GROUP BY pv_referrer_host, pv_referrer_type ORDER BY cnt DESC, host ASC LIMIT 10`
    ).bind(from).all()),
    safeAll(env.DB.prepare(
      `SELECT pve_path AS path, COUNT(*) AS cnt FROM page_view_events
        WHERE pve_date >= ? AND pve_is_landing = 1${botWhere}
        GROUP BY pve_path ORDER BY cnt DESC, path ASC LIMIT 10`
    ).bind(from).all()),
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
  const evByDate = {};
  for (const r of evRes.results || []) evByDate[r.date] = r;
  const daily = days.map((d) => {
    const pv = byDate[d];
    const ev = evByDate[d];
    let views = Number(pv?.pv_views || 0);
    let visitors = Number(pv?.pv_visitors || 0);
    if (!pv && ev && Number(ev.views || 0) > 0) {
      // 일별 집계 행이 없을 때만 개별 기록으로 대체(정상 운영에서는 page_views 가 항상 함께 갱신됨)
      const evViews = Number(ev.views || 0);
      const evVisitors = Number(ev.visitors || 0);
      views = excludeBots ? Math.max(0, evViews - Number(ev.bot_views || 0)) : evViews;
      visitors = excludeBots ? Math.max(0, evVisitors - Number(ev.bot_visitors || 0)) : evVisitors;
    } else if (excludeBots && ev && Number(ev.views || 0) > 0) {
      // v5.4 배포 당일 이전 집계(무손실)는 유지하고, 배포 이후 기록된 봇만 빼서 보여준다.
      views = Math.max(0, views - Number(ev.bot_views || 0));
      visitors = Math.max(0, visitors - Number(ev.bot_visitors || 0));
    }
    return { date: d, views, visitors };
  });
  const totals14 = daily.reduce((a, d) => ({ views: a.views + d.views, visitors: a.visitors + d.visitors }), { views: 0, visitors: 0 });
  const todayRow = daily[daily.length - 1] || { views: 0, visitors: 0 };

  const trafficDefs = [
    { key: 'google', label: '구글 검색' },
    { key: 'naver', label: '네이버 검색' },
    { key: 'daum', label: '다음/기타 검색' },
    { key: 'social', label: 'SNS' },
    { key: 'direct', label: '직접 접속' },
    { key: 'other', label: '기타 외부' },
  ];
  const typeMap = {};
  for (const r of typeRes.results || []) typeMap[String(r.type || 'direct')] = Number(r.cnt || 0);
  const trafficTotal = Object.values(typeMap).reduce((a, n) => a + n, 0);
  const trafficItems = trafficDefs.map((t) => {
    const count = Number(typeMap[t.key] || 0);
    return { ...t, count, pct: trafficTotal > 0 ? Math.round((count / trafficTotal) * 1000) / 10 : 0 };
  });
  const traffic = {
    total: trafficTotal,
    items: trafficItems,
    top_referrers: (hostRes.results || []).map((r) => ({ host: r.host, type: r.type, cnt: Number(r.cnt || 0) })),
    top_landing: (landingRes.results || []).map((r) => ({ path: r.path, cnt: Number(r.cnt || 0) })),
  };
  const s = summaryRes || {};
  return json({
    today,
    range: { from, to: today },
    bot_filter: { exclude_bots: excludeBots, mode: excludeBots ? 'exclude_bots' : 'include_all' },
    daily,
    totals_14d: totals14,
    today_stats: todayRow,
    traffic,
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


// =====================================================================
// v5.2: OMP 마켓플레이스 — 중고 직거래(/market) · 자작곡/BGM 마켓(/audio-market)
//   · 장바구니·주문·무통장 입금 확인(/cart, /my-purchases) · 홍보 슬롯 예약(/promote)
//   · 관리자 3탭(중고 매물 관리 · 주문/입금 확인 · 홍보 신청 관리)
// =====================================================================

const MARKET_CATEGORIES = [
  { key: 'guitar', label: '🎸 기타/베이스' },
  { key: 'keys', label: '🎹 건반/피아노' },
  { key: 'drums', label: '🥁 드럼/타악' },
  { key: 'mic', label: '🎤 마이크/오디오' },
  { key: 'speaker', label: '🔊 스피커/헤드폰' },
  { key: 'other', label: '📦 기타' },
];
const MARKET_CATEGORY_LABELS = Object.fromEntries(MARKET_CATEGORIES.map((c) => [c.key, c.label]));
const MARKET_STATUSES = [
  { key: 'selling', label: '판매중' },
  { key: 'reserved', label: '예약중' },
  { key: 'sold', label: '거래완료' },
];
const MARKET_STATUS_LABELS = Object.fromEntries(MARKET_STATUSES.map((s) => [s.key, s.label]));
const AUDIO_LICENSES = [
  { key: 'personal', label: '개인용' },
  { key: 'commercial', label: '상업용' },
];
const AUDIO_LICENSE_LABELS = Object.fromEntries(AUDIO_LICENSES.map((l) => [l.key, l.label]));
const AUDIO_COPYRIGHT_TEXT = '본인이 100% 저작권을 보유한 자작곡/직접 제작 음원임을 확인합니다 (타인 음원·유튜브 추출 무단 판매 금지)';
const DEFAULT_PROMOTE_SLOTS = [
  { id: 'main_banner', icon: '🏠', name: '메인 롤링 배너', days: 7, price: 50000, desc: '홈 상단 메인 롤링 배너에 지정 기간 동안 노출됩니다. 승인 시 배너가 자동 등록됩니다.' },
  { id: 'magazine', icon: '📰', name: '매거진 추천 소개 글', days: 30, price: 30000, desc: 'OMP 매거진(음악 뉴스) 게시판에 아티스트·신곡 추천 소개 글이 발행됩니다.' },
  { id: 'top_strip', icon: '📢', name: '상단 공지 띠 배너', days: 7, price: 30000, desc: '모든 페이지 상단 공지 띠에 신곡 홍보 문구가 지정 기간 동안 노출됩니다.' },
];
// D1 1행 2MB 한도 보호 — 클라이언트에서 5MB 이하 원본 이미지를 자동 압축(최대 1280px JPEG)해 DataURL 로 저장
const MARKET_IMAGE_MAX_BYTES = 1200000;

function parsePromoteSlots(raw) {
  let arr = [];
  try { const p = typeof raw === 'string' ? JSON.parse(raw) : raw; if (Array.isArray(p)) arr = p; } catch {}
  return DEFAULT_PROMOTE_SLOTS.map((def) => {
    const hit = arr.find((x) => x && x.id === def.id) || {};
    const price = Number.isFinite(Number(hit.price)) ? Math.max(0, Math.min(10000000, Math.round(Number(hit.price)))) : def.price;
    const days = Number.isFinite(Number(hit.days)) && Number(hit.days) > 0 ? Math.max(1, Math.min(90, Math.round(Number(hit.days)))) : def.days;
    return { ...def, price, days };
  });
}

function addDaysStr(dateStr, n) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const t = Date.UTC(y, (m || 1) - 1, d || 1) + n * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

function bankInfoFromSettings(s) {
  const bank_name = String(s?.bank_name || '').trim();
  const bank_account = String(s?.bank_account || '').trim();
  const bank_holder = String(s?.bank_holder || '').trim();
  const configured = Boolean(bank_name || bank_account);
  return {
    configured,
    bank_name,
    bank_account,
    bank_holder,
    text: configured ? `${bank_name} ${bank_account}${bank_holder ? ` (예금주: ${bank_holder})` : ''}`.trim() : '관리자 계좌 설정 예정',
  };
}

// =====================================================================
// v5.3: 결제수단 7종 (Multi-Payment) · OMP 포인트 결제 · 현금영수증
//   · 카드/카카오페이/네이버페이/토스페이/가상계좌 = PG 연동 구조 (TOSS_CLIENT_KEY · PORTONE_STORE_ID)
//   · 무통장 입금 = 즉시 실사용 (관리자 계좌 + 현금영수증 신청)
//   · OMP 포인트 = 즉시 실사용 (전액 즉시 paid · 부분 사용 · 취소 시 자동 환급)
// =====================================================================

const PAYMENT_METHOD_KEYS = ['card', 'kakaopay', 'naverpay', 'tosspay', 'bank', 'vbank', 'point'];
const DEFAULT_PAYMENT_METHODS = { card: true, kakaopay: true, naverpay: true, tosspay: true, bank: true, vbank: true, point: true };
const PAYMENT_METHODS = [
  { key: 'card', icon: '💳', label: '신용·체크카드', desc: '국내 모든 카드사 · 토스페이먼츠 / 포트원 결제창', color: '#3182f6', color_text: '#ffffff', pg: ['toss', 'portone'], requires_pg: true },
  { key: 'kakaopay', icon: '🟡', label: '카카오페이', desc: '카카오톡으로 간편 결제', color: '#fee500', color_text: '#191600', pg: ['toss', 'portone'], requires_pg: true },
  { key: 'naverpay', icon: '🟢', label: '네이버페이', desc: '네이버페이 포인트·머니로 간편 결제', color: '#03c75a', color_text: '#ffffff', pg: ['portone', 'toss'], requires_pg: true },
  { key: 'tosspay', icon: '🔵', label: '토스페이', desc: '토스 앱으로 간편 결제', color: '#3182f6', color_text: '#ffffff', pg: ['toss', 'portone'], requires_pg: true },
  { key: 'bank', icon: '🏦', label: '무통장 입금', desc: '관리자 계좌로 입금 · 확인 후 다운로드 오픈', color: '#64748b', color_text: '#ffffff', pg: [], requires_pg: false },
  { key: 'vbank', icon: '🏧', label: '실시간 계좌이체 · 가상계좌', desc: '입금 전용 가상계좌 발급 · 실시간 계좌이체', color: '#0ea5e9', color_text: '#ffffff', pg: ['toss', 'portone'], requires_pg: true },
  { key: 'point', icon: '⭐', label: 'OMP 포인트', desc: '보유 포인트로 전액 결제 · 즉시 구매 확정', color: '#f5c518', color_text: '#23154e', pg: [], requires_pg: false },
];
const PAYMENT_METHOD_LABELS = Object.fromEntries(PAYMENT_METHODS.map((m) => [m.key, m.label]));
const PG_NOT_CONFIGURED_MSG = 'PG 키 연동 전 — 무통장 입금 또는 포인트 결제를 이용해 주세요.';
const CASH_RECEIPT_LABELS = { '': '미신청', personal: '개인 소득공제', business: '사업자 지출증빙' };

function parsePaymentMethods(raw) {
  let obj = {};
  try { const p = typeof raw === 'string' ? JSON.parse(raw) : raw; if (p && typeof p === 'object' && !Array.isArray(p)) obj = p; } catch {}
  const out = {};
  for (const k of PAYMENT_METHOD_KEYS) {
    const v = obj[k];
    out[k] = v === undefined ? Boolean(DEFAULT_PAYMENT_METHODS[k]) : (v === true || v === 1 || v === '1' || v === 'true' || v === 'on');
  }
  return out;
}

function parsePointSettings(s) {
  const minRaw = Number(s?.point_min);
  const ratioRaw = Number(s?.point_max_ratio);
  const min = Number.isFinite(minRaw) ? Math.max(0, Math.min(1000000, Math.round(minRaw))) : 100;
  const max_ratio = Number.isFinite(ratioRaw) && ratioRaw >= 1 ? Math.max(1, Math.min(100, Math.round(ratioRaw))) : 100;
  return { min, max_ratio };
}

function paymentGatewayStatus(env) {
  const toss = Boolean(String(env?.TOSS_CLIENT_KEY || '').trim());
  const portone = Boolean(String(env?.PORTONE_STORE_ID || '').trim());
  return {
    toss_configured: toss,
    portone_configured: portone,
    providers: {
      toss: { key: 'toss', label: '토스페이먼츠', configured: toss, env_keys: ['TOSS_CLIENT_KEY', 'TOSS_SECRET_KEY'] },
      portone: { key: 'portone', label: '포트원 (PortOne)', configured: portone, env_keys: ['PORTONE_STORE_ID', 'PORTONE_API_SECRET'] },
    },
  };
}

// 결제수단 메타 + PG 연동 상태 (시크릿 값은 절대 포함하지 않음 — 불리언만)
function paymentMethodAvailability(env, s) {
  const enabledMap = parsePaymentMethods(s.payment_methods);
  const pg = paymentGatewayStatus(env);
  return PAYMENT_METHODS.map((m) => {
    const provider = m.requires_pg ? (m.pg.find((p) => pg.providers[p].configured) || '') : '';
    const pg_ready = m.requires_pg ? Boolean(provider) : true;
    const enabled = Boolean(enabledMap[m.key]);
    return {
      key: m.key, icon: m.icon, label: m.label, desc: m.desc, color: m.color, color_text: m.color_text || '',
      requires_pg: m.requires_pg, enabled, pg_ready,
      available: enabled && (!m.requires_pg || pg_ready),
      pg_provider: provider,
      pg_providers: m.pg,
      pg_note: m.requires_pg && !pg_ready ? PG_NOT_CONFIGURED_MSG : '',
    };
  });
}

function buildPaymentsView(env, s, auth) {
  const methods = paymentMethodAvailability(env, s);
  const pointCfg = parsePointSettings(s);
  const enabledMap = parsePaymentMethods(s.payment_methods);
  const pg = paymentGatewayStatus(env);
  return {
    methods,
    point: {
      enabled: Boolean(enabledMap.point),
      balance: auth ? Number(auth.user.mb_point || 0) : 0,
      min: pointCfg.min,
      max_ratio: pointCfg.max_ratio,
      unit: 1,
      unit_label: '1P = 1원',
    },
    pg: {
      toss_configured: pg.toss_configured,
      portone_configured: pg.portone_configured,
      toss_label: pg.providers.toss.label,
      portone_label: pg.providers.portone.label,
    },
  };
}

// 이미지 DataURL 보안 검증 — 형식(MIME) · 용량 · 매직 바이트(실제 파일 시그니처) 3중 확인
function validateImageDataUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return { ok: true, value: '' };
  const m = s.match(/^data:image\/(jpeg|jpg|png|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) return { ok: false, error: '이미지는 JPG · PNG · WEBP · GIF 형식만 첨부할 수 있습니다.' };
  const b64 = m[2].replace(/\s+/g, '');
  if (b64.length > Math.ceil(MARKET_IMAGE_MAX_BYTES * 4 / 3) + 8) {
    return { ok: false, error: '이미지가 너무 큽니다. 5MB 이하 이미지를 선택하면 자동으로 압축해 저장합니다.' };
  }
  let bin = '';
  try { bin = atob(b64); } catch { return { ok: false, error: '이미지 데이터가 손상되었습니다.' }; }
  if (bin.length > MARKET_IMAGE_MAX_BYTES) {
    return { ok: false, error: '이미지가 너무 큽니다. 5MB 이하 이미지를 선택하면 자동으로 압축해 저장합니다.' };
  }
  const at = (i) => bin.charCodeAt(i);
  const kind = m[1].toLowerCase();
  let sigOk = false;
  if (kind === 'jpeg' || kind === 'jpg') sigOk = at(0) === 0xFF && at(1) === 0xD8 && at(2) === 0xFF;
  else if (kind === 'png') sigOk = at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4E && at(3) === 0x47;
  else if (kind === 'gif') sigOk = bin.slice(0, 4) === 'GIF8';
  else if (kind === 'webp') sigOk = bin.slice(0, 4) === 'RIFF' && bin.slice(8, 12) === 'WEBP';
  if (!sigOk) return { ok: false, error: '이미지 파일 내용이 형식과 일치하지 않습니다.' };
  return { ok: true, value: `data:image/${kind === 'jpg' ? 'jpeg' : kind};base64,${b64}` };
}

function imageResponseFromDataUrl(dataUrl) {
  const m = String(dataUrl || '').match(/^data:image\/(jpeg|jpg|png|webp|gif);base64,(.+)$/);
  if (!m) return json({ error: '이미지가 없습니다.' }, 404);
  let bin = '';
  try { bin = atob(m[2]); } catch { return json({ error: '이미지가 없습니다.' }, 404); }
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  const mime = m[1] === 'jpg' ? 'image/jpeg' : `image/${m[1]}`;
  return new Response(arr, {
    status: 200,
    headers: { 'Content-Type': mime, 'Cache-Control': 'public, max-age=86400', ...SECURITY_HEADERS },
  });
}

// ---------- 🎸 중고 직거래 장터 (/api/market/*) ---------------------------

function normMarketBody(b, existing) {
  const pick = (k, max) => (b && b[k] !== undefined ? String(b[k] ?? '').trim().slice(0, max) : String(existing?.[k] ?? ''));
  const catRaw = pick('mi_category', 20);
  const mi_category = MARKET_CATEGORY_LABELS[catRaw] ? catRaw : (existing?.mi_category || 'other');
  const stRaw = pick('mi_status', 20);
  const mi_status = MARKET_STATUS_LABELS[stRaw] ? stRaw : (existing?.mi_status || 'selling');
  return {
    mi_title: pick('mi_title', 80),
    mi_category,
    mi_price: Math.max(0, Math.min(1000000000, Math.round(Number(b?.mi_price !== undefined ? b.mi_price : existing?.mi_price || 0) || 0))),
    mi_region: pick('mi_region', 40),
    mi_status,
    mi_desc: pick('mi_desc', 2000),
  };
}

async function handleMarketList(request, env, url) {
  const auth = await getCurrentUser(request, env);
  const me = auth ? auth.user.mb_id : '';
  const isAdmin = Boolean(auth && auth.user.mb_level >= 10);
  const { results } = await env.DB.prepare(
    `SELECT mi.mi_id, mi.mb_id, mi.mi_title, mi.mi_category, mi.mi_price, mi.mi_region, mi.mi_status,
            substr(mi.mi_desc, 1, 180) AS mi_desc, CASE WHEN mi.mi_image <> '' THEN 1 ELSE 0 END AS has_image,
            mi.is_example, mi.view_count, mi.created_at,
            m.mb_nick AS seller_nick, m.mb_icon AS seller_icon, m.mb_level AS seller_level
     FROM market_items mi LEFT JOIN members m ON m.mb_id = mi.mb_id
     WHERE mi.is_hidden = 0 ORDER BY mi.mi_id DESC LIMIT 200`
  ).all();
  const items = (results || []).map((it) => ({
    ...it,
    category_label: MARKET_CATEGORY_LABELS[it.mi_category] || it.mi_category,
    status_label: MARKET_STATUS_LABELS[it.mi_status] || it.mi_status,
    mine: Boolean(me && it.mb_id === me),
    can_edit: Boolean(me && (it.mb_id === me || isAdmin)),
  }));
  const counts = {};
  const regions = {};
  const statusCounts = {};
  for (const it of items) {
    counts[it.mi_category] = (counts[it.mi_category] || 0) + 1;
    statusCounts[it.mi_status] = (statusCounts[it.mi_status] || 0) + 1;
    if (it.mi_region) regions[it.mi_region] = (regions[it.mi_region] || 0) + 1;
  }
  const categories = MARKET_CATEGORIES.map((c) => ({ ...c, count: counts[c.key] || 0 }));
  const statuses = MARKET_STATUSES.map((s) => ({ ...s, count: statusCounts[s.key] || 0 }));
  const regionList = Object.keys(regions).sort((a, b) => regions[b] - regions[a] || a.localeCompare(b, 'ko'));
  return json({ items, total: items.length, categories, statuses, regions: regionList });
}

async function handleMarketGet(request, env, miId) {
  const auth = await getCurrentUser(request, env);
  const me = auth ? auth.user.mb_id : '';
  const isAdmin = Boolean(auth && auth.user.mb_level >= 10);
  const row = await env.DB.prepare(
    `SELECT mi.*, m.mb_nick AS seller_nick, m.mb_icon AS seller_icon, m.mb_level AS seller_level
     FROM market_items mi LEFT JOIN members m ON m.mb_id = mi.mb_id WHERE mi.mi_id = ?`
  ).bind(miId).first();
  if (!row) return json({ error: '매물을 찾을 수 없습니다.' }, 404);
  const mine = Boolean(me && row.mb_id === me);
  const can_edit = mine || Boolean(isAdmin);
  if (Number(row.is_hidden) && !can_edit) return json({ error: '숨김 처리된 매물입니다.' }, 404);
  try { await env.DB.prepare('UPDATE market_items SET view_count = view_count + 1 WHERE mi_id = ?').bind(miId).run(); } catch (e) {}
  const has_image = row.mi_image ? 1 : 0;
  const { mi_image, ...rest } = row;
  return json({
    item: {
      ...rest,
      has_image,
      category_label: MARKET_CATEGORY_LABELS[rest.mi_category] || rest.mi_category,
      status_label: MARKET_STATUS_LABELS[rest.mi_status] || rest.mi_status,
      mine,
      can_edit,
      is_hidden: Number(rest.is_hidden) ? 1 : 0,
    },
    seller: { mb_id: row.mb_id, mb_nick: row.seller_nick || row.mb_id, mb_icon: row.seller_icon || '', mb_level: row.seller_level || 1 },
    mine,
    can_edit,
  });
}

async function handleMarketCreate(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const blkIp = await blockIfBlockedIp(request, env, 'market_create');
  if (blkIp) return blkIp;
  const b = await readJsonBody(request);
  if (!b) return json({ error: '잘못된 요청입니다.' }, 400);
  const v = normMarketBody(b, null);
  if (!v.mi_title) return json({ error: '매물 제목은 1~80자로 입력하세요.' }, 400);
  const img = validateImageDataUrl(b.mi_image);
  if (!img.ok) return json({ error: img.error }, 400);
  const banned = await findBannedWord(env, `${v.mi_title} ${v.mi_desc}`);
  if (banned) return json({ error: `금칙어가 포함되어 있습니다: ${banned}` }, 400);
  const res = await env.DB.prepare(
    'INSERT INTO market_items (mb_id, mi_title, mi_category, mi_price, mi_region, mi_status, mi_desc, mi_image, is_example, is_hidden) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0)'
  ).bind(auth.user.mb_id, v.mi_title, v.mi_category, v.mi_price, v.mi_region, v.mi_status, v.mi_desc, img.value).run();
  return json({ ok: true, mi_id: res.meta.last_row_id }, 201);
}

async function handleMarketUpdate(request, env, miId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const existing = await env.DB.prepare('SELECT * FROM market_items WHERE mi_id = ?').bind(miId).first();
  if (!existing) return json({ error: '매물을 찾을 수 없습니다.' }, 404);
  if (existing.mb_id !== auth.user.mb_id && auth.user.mb_level < 10) return json({ error: '본인 매물만 수정할 수 있습니다.' }, 403);
  const b = await readJsonBody(request);
  if (!b) return json({ error: '잘못된 요청입니다.' }, 400);
  const v = normMarketBody(b, existing);
  if (!v.mi_title) return json({ error: '매물 제목은 1~80자로 입력하세요.' }, 400);
  let image = existing.mi_image;
  if (b.mi_image !== undefined) {
    const img = validateImageDataUrl(b.mi_image);
    if (!img.ok) return json({ error: img.error }, 400);
    image = img.value;
  }
  const banned = await findBannedWord(env, `${v.mi_title} ${v.mi_desc}`);
  if (banned) return json({ error: `금칙어가 포함되어 있습니다: ${banned}` }, 400);
  await env.DB.prepare(
    "UPDATE market_items SET mi_title=?, mi_category=?, mi_price=?, mi_region=?, mi_status=?, mi_desc=?, mi_image=?, updated_at=datetime('now') WHERE mi_id=?"
  ).bind(v.mi_title, v.mi_category, v.mi_price, v.mi_region, v.mi_status, v.mi_desc, image, miId).run();
  return json({ ok: true, mi_id: miId });
}

async function handleMarketDelete(request, env, miId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const existing = await env.DB.prepare('SELECT mi_id, mb_id, mi_title FROM market_items WHERE mi_id = ?').bind(miId).first();
  if (!existing) return json({ error: '매물을 찾을 수 없습니다.' }, 404);
  if (existing.mb_id !== auth.user.mb_id && auth.user.mb_level < 10) return json({ error: '본인 매물만 삭제할 수 있습니다.' }, 403);
  await env.DB.prepare('DELETE FROM market_items WHERE mi_id = ?').bind(miId).run();
  await logAudit(env, auth.user.mb_id, 'market', `중고 매물 삭제: #${miId} ${existing.mi_title}`.slice(0, 200));
  return json({ ok: true });
}

// ---------- 🎵 자작곡 · BGM 디지털 마켓 (/api/audio/*) --------------------

function normAudioBody(b, existing) {
  const pick = (k, max) => (b && b[k] !== undefined ? String(b[k] ?? '').trim().slice(0, max) : String(existing?.[k] ?? ''));
  const licRaw = pick('ap_license', 20);
  const ap_license = AUDIO_LICENSE_LABELS[licRaw] ? licRaw : (existing?.ap_license || 'personal');
  const pvRaw = pick('ap_preview_type', 12);
  const ap_preview_type = pvRaw === 'audio' ? 'audio' : 'youtube';
  const bpmRaw = b?.ap_bpm !== undefined ? b.ap_bpm : existing?.ap_bpm;
  const ap_bpm = bpmRaw === '' || bpmRaw === null || bpmRaw === undefined ? null : Math.max(0, Math.min(400, Math.round(Number(bpmRaw) || 0)));
  return {
    ap_title: pick('ap_title', 80),
    ap_genre: pick('ap_genre', 40),
    ap_bpm,
    ap_use: pick('ap_use', 80),
    ap_price: Math.max(0, Math.min(1000000000, Math.round(Number(b?.ap_price !== undefined ? b.ap_price : existing?.ap_price || 0) || 0))),
    ap_license,
    ap_desc: pick('ap_desc', 2000),
    ap_preview_type,
    ap_preview_url: pick('ap_preview_url', 500),
    ap_file_url: pick('ap_file_url', 500),
  };
}

async function handleAudioList(request, env, url) {
  const auth = await getCurrentUser(request, env);
  const me = auth ? auth.user.mb_id : '';
  const isAdmin = Boolean(auth && auth.user.mb_level >= 10);
  const { results } = await env.DB.prepare(
    `SELECT ap.ap_id, ap.mb_id, ap.ap_title, ap.ap_genre, ap.ap_bpm, ap.ap_use, ap.ap_price, ap.ap_license,
            substr(ap.ap_desc, 1, 180) AS ap_desc, ap.ap_preview_type, ap.ap_preview_url,
            CASE WHEN ap.ap_cover <> '' THEN 1 ELSE 0 END AS has_cover,
            ap.copyright_confirmed, ap.is_example, ap.view_count, ap.created_at,
            m.mb_nick AS seller_nick, m.mb_icon AS seller_icon, m.mb_level AS seller_level
     FROM audio_products ap LEFT JOIN members m ON m.mb_id = ap.mb_id
     WHERE ap.is_hidden = 0 ORDER BY ap.ap_id DESC LIMIT 200`
  ).all();
  const items = (results || []).map((it) => ({
    ...it,
    license_label: AUDIO_LICENSE_LABELS[it.ap_license] || it.ap_license,
    mine: Boolean(me && it.mb_id === me),
    can_edit: Boolean(me && (it.mb_id === me || isAdmin)),
  }));
  const genreCounts = {};
  for (const it of items) { const g = it.ap_genre || '기타'; genreCounts[g] = (genreCounts[g] || 0) + 1; }
  const genres = Object.keys(genreCounts).sort((a, b) => genreCounts[b] - genreCounts[a] || a.localeCompare(b, 'ko')).map((g) => ({ name: g, count: genreCounts[g] }));
  return json({ items, total: items.length, genres, licenses: AUDIO_LICENSES, copyright_text: AUDIO_COPYRIGHT_TEXT });
}

async function handleAudioGet(request, env, apId) {
  const auth = await getCurrentUser(request, env);
  const me = auth ? auth.user.mb_id : '';
  const isAdmin = Boolean(auth && auth.user.mb_level >= 10);
  const row = await env.DB.prepare(
    `SELECT ap.*, m.mb_nick AS seller_nick, m.mb_icon AS seller_icon, m.mb_level AS seller_level
     FROM audio_products ap LEFT JOIN members m ON m.mb_id = ap.mb_id WHERE ap.ap_id = ?`
  ).bind(apId).first();
  if (!row) return json({ error: '상품을 찾을 수 없습니다.' }, 404);
  const mine = Boolean(me && row.mb_id === me);
  const can_edit = mine || Boolean(isAdmin);
  if (Number(row.is_hidden) && !can_edit) return json({ error: '숨김 처리된 상품입니다.' }, 404);
  let purchased = false;
  if (me && !can_edit) {
    const p = await env.DB.prepare(
      "SELECT 1 FROM market_order_items moi JOIN market_orders mo ON mo.mo_id = moi.mo_id WHERE mo.mb_id = ? AND mo.mo_status = 'paid' AND moi.ap_id = ? LIMIT 1"
    ).bind(me, apId).first();
    purchased = Boolean(p);
  }
  const has_cover = row.ap_cover ? 1 : 0;
  const file_url = (can_edit || purchased) ? (row.ap_file_url || '') : '';
  const { ap_cover, ap_file_url, ...rest } = row;
  try { await env.DB.prepare('UPDATE audio_products SET view_count = view_count + 1 WHERE ap_id = ?').bind(apId).run(); } catch (e) {}
  return json({
    item: {
      ...rest,
      has_cover,
      license_label: AUDIO_LICENSE_LABELS[rest.ap_license] || rest.ap_license,
      mine,
      can_edit,
      is_hidden: Number(rest.is_hidden) ? 1 : 0,
    },
    seller: { mb_id: row.mb_id, mb_nick: row.seller_nick || row.mb_id, mb_icon: row.seller_icon || '', mb_level: row.seller_level || 1 },
    mine,
    can_edit,
    purchased,
    download_url: file_url,
    copyright_text: AUDIO_COPYRIGHT_TEXT,
  });
}

async function handleAudioCreate(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const blkIp = await blockIfBlockedIp(request, env, 'audio_create');
  if (blkIp) return blkIp;
  const b = await readJsonBody(request);
  if (!b) return json({ error: '잘못된 요청입니다.' }, 400);
  const confirm = b.copyright_confirmed === true || b.copyright_confirmed === 1 || b.copyright_confirmed === '1' || b.copyright_confirmed === 'true';
  if (!confirm) return json({ error: '저작권 확인 동의가 필요합니다 — 본인이 100% 저작권을 보유한 자작곡/직접 제작 음원임을 확인해 주세요.' }, 400);
  const v = normAudioBody(b, null);
  if (!v.ap_title) return json({ error: '곡·상품 제목은 1~80자로 입력하세요.' }, 400);
  if (v.ap_preview_url && !/^(https?:\/\/|\/)/.test(v.ap_preview_url)) return json({ error: '미리듣기 링크는 https:// 로 시작해야 합니다.' }, 400);
  if (v.ap_preview_type === 'youtube' && v.ap_preview_url && !extractYouTubeId(v.ap_preview_url).valid) {
    return json({ error: 'YouTube 미리듣기 링크(URL 또는 11자리 영상 ID)를 확인하세요.' }, 400);
  }
  if (!/^(https?:\/\/|\/)/.test(v.ap_file_url)) return json({ error: '구매자에게 공개할 다운로드 파일 URL(https:// 또는 /)을 입력하세요.' }, 400);
  if (v.ap_preview_type === 'youtube' && v.ap_preview_url) { const yt = extractYouTubeId(v.ap_preview_url); v.ap_preview_url = yt.valid ? yt.url : v.ap_preview_url; }
  const cover = validateImageDataUrl(b.ap_cover);
  if (!cover.ok) return json({ error: cover.error }, 400);
  const banned = await findBannedWord(env, `${v.ap_title} ${v.ap_desc} ${v.ap_use}`);
  if (banned) return json({ error: `금칙어가 포함되어 있습니다: ${banned}` }, 400);
  const res = await env.DB.prepare(
    `INSERT INTO audio_products (mb_id, ap_title, ap_genre, ap_bpm, ap_use, ap_price, ap_license, ap_desc, ap_cover, ap_preview_type, ap_preview_url, ap_file_url, copyright_confirmed, is_example, is_hidden)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 0)`
  ).bind(auth.user.mb_id, v.ap_title, v.ap_genre, v.ap_bpm, v.ap_use, v.ap_price, v.ap_license, v.ap_desc, cover.value, v.ap_preview_type, v.ap_preview_url, v.ap_file_url).run();
  return json({ ok: true, ap_id: res.meta.last_row_id }, 201);
}

async function handleAudioUpdate(request, env, apId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const existing = await env.DB.prepare('SELECT * FROM audio_products WHERE ap_id = ?').bind(apId).first();
  if (!existing) return json({ error: '상품을 찾을 수 없습니다.' }, 404);
  if (existing.mb_id !== auth.user.mb_id && auth.user.mb_level < 10) return json({ error: '본인 상품만 수정할 수 있습니다.' }, 403);
  const b = await readJsonBody(request);
  if (!b) return json({ error: '잘못된 요청입니다.' }, 400);
  const v = normAudioBody(b, existing);
  if (!v.ap_title) return json({ error: '곡·상품 제목은 1~80자로 입력하세요.' }, 400);
  if (v.ap_preview_url && !/^(https?:\/\/|\/)/.test(v.ap_preview_url)) return json({ error: '미리듣기 링크는 https:// 로 시작해야 합니다.' }, 400);
  if (!/^(https?:\/\/|\/)/.test(v.ap_file_url)) return json({ error: '구매자에게 공개할 다운로드 파일 URL(https:// 또는 /)을 입력하세요.' }, 400);
  let cover = existing.ap_cover;
  if (b.ap_cover !== undefined) {
    const cv = validateImageDataUrl(b.ap_cover);
    if (!cv.ok) return json({ error: cv.error }, 400);
    cover = cv.value;
  }
  await env.DB.prepare(
    "UPDATE audio_products SET ap_title=?, ap_genre=?, ap_bpm=?, ap_use=?, ap_price=?, ap_license=?, ap_desc=?, ap_cover=?, ap_preview_type=?, ap_preview_url=?, ap_file_url=?, updated_at=datetime('now') WHERE ap_id=?"
  ).bind(v.ap_title, v.ap_genre, v.ap_bpm, v.ap_use, v.ap_price, v.ap_license, v.ap_desc, cover, v.ap_preview_type, v.ap_preview_url, v.ap_file_url, apId).run();
  return json({ ok: true, ap_id: apId });
}

async function handleAudioDelete(request, env, apId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const existing = await env.DB.prepare('SELECT ap_id, mb_id, ap_title FROM audio_products WHERE ap_id = ?').bind(apId).first();
  if (!existing) return json({ error: '상품을 찾을 수 없습니다.' }, 404);
  if (existing.mb_id !== auth.user.mb_id && auth.user.mb_level < 10) return json({ error: '본인 상품만 삭제할 수 있습니다.' }, 403);
  await env.DB.prepare('DELETE FROM audio_products WHERE ap_id = ?').bind(apId).run();
  await env.DB.prepare('DELETE FROM cart_items WHERE ap_id = ?').bind(apId).run();
  await logAudit(env, auth.user.mb_id, 'audio', `자작곡 상품 삭제: #${apId} ${existing.ap_title}`.slice(0, 200));
  return json({ ok: true });
}

// ---------- 🛒 장바구니 · 주문 · 내 다운로드함 ------------------------------

async function handleCartList(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const s = await loadSettingsMap(env);
  const { results } = await env.DB.prepare(
    `SELECT ci.ci_id, ci.ap_id, ci.quantity, ci.created_at,
            ap.ap_title, ap.ap_price, ap.ap_genre, ap.ap_license, ap.ap_preview_type, ap.ap_preview_url,
            CASE WHEN ap.ap_cover <> '' THEN 1 ELSE 0 END AS has_cover,
            ap.mb_id AS seller_id, m.mb_nick AS seller_nick, ap.is_hidden, ap.is_example
     FROM cart_items ci JOIN audio_products ap ON ap.ap_id = ci.ap_id LEFT JOIN members m ON m.mb_id = ap.mb_id
     WHERE ci.mb_id = ? ORDER BY ci.ci_id DESC`
  ).bind(auth.user.mb_id).all();
  const items = (results || []).map((it) => ({
    ...it,
    license_label: AUDIO_LICENSE_LABELS[it.ap_license] || it.ap_license,
    subtotal: Number(it.ap_price || 0) * Number(it.quantity || 0),
  }));
  const total = items.reduce((a, it) => a + it.subtotal, 0);
  const count = items.reduce((a, it) => a + Number(it.quantity || 0), 0);
  const payments = buildPaymentsView(env, s, auth);
  return json({
    items, total, count,
    bank: bankInfoFromSettings(s),
    toss_configured: Boolean(String(env.TOSS_CLIENT_KEY || '').trim()),
    portone_configured: Boolean(String(env.PORTONE_STORE_ID || '').trim()),
    payments,
  });
}

async function handleCartAdd(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const b = await readJsonBody(request);
  const apId = Number(b?.ap_id);
  if (!Number.isInteger(apId) || apId <= 0) return json({ error: '상품을 찾을 수 없습니다.' }, 400);
  const ap = await env.DB.prepare('SELECT ap_id, ap_title, is_hidden FROM audio_products WHERE ap_id = ?').bind(apId).first();
  if (!ap || Number(ap.is_hidden)) return json({ error: '판매 중인 상품이 아닙니다.' }, 404);
  const qty = Math.max(1, Math.min(9, Math.round(Number(b?.quantity || 1) || 1)));
  await env.DB.prepare(
    `INSERT INTO cart_items (mb_id, ap_id, quantity) VALUES (?, ?, ?)
     ON CONFLICT(mb_id, ap_id) DO UPDATE SET quantity = MIN(9, cart_items.quantity + excluded.quantity)`
  ).bind(auth.user.mb_id, apId, qty).run();
  return json({ ok: true, ap_id: apId }, 201);
}

async function handleCartUpdate(request, env, ciId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const row = await env.DB.prepare('SELECT ci_id, mb_id FROM cart_items WHERE ci_id = ?').bind(ciId).first();
  if (!row || row.mb_id !== auth.user.mb_id) return json({ error: '장바구니 항목을 찾을 수 없습니다.' }, 404);
  const b = await readJsonBody(request);
  const qty = Math.round(Number(b?.quantity));
  if (!Number.isInteger(qty) || qty < 1 || qty > 9) return json({ error: '수량은 1~9개로 입력하세요.' }, 400);
  await env.DB.prepare('UPDATE cart_items SET quantity = ? WHERE ci_id = ?').bind(qty, ciId).run();
  return json({ ok: true, ci_id: ciId, quantity: qty });
}

async function handleCartRemove(request, env, ciId) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const row = await env.DB.prepare('SELECT ci_id, mb_id FROM cart_items WHERE ci_id = ?').bind(ciId).first();
  if (!row || row.mb_id !== auth.user.mb_id) return json({ error: '장바구니 항목을 찾을 수 없습니다.' }, 404);
  await env.DB.prepare('DELETE FROM cart_items WHERE ci_id = ?').bind(ciId).run();
  return json({ ok: true });
}

async function handleOrderCreate(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const blkIp = await blockIfBlockedIp(request, env, 'order_create');
  if (blkIp) return blkIp;
  const b = await readJsonBody(request);
  if (!b) return json({ error: '잘못된 요청입니다.' }, 400);
  const mo_name = String(b.mo_name || '').trim().slice(0, 40);
  const mo_contact = String(b.mo_contact || '').trim().slice(0, 80);
  const mo_memo = String(b.mo_memo || '').trim().slice(0, 300);
  if (!mo_name) return json({ error: '주문자 이름을 입력하세요.' }, 400);
  if (!mo_contact) return json({ error: '연락처를 입력하세요.' }, 400);
  const { results: cart } = await env.DB.prepare(
    `SELECT ci.ci_id, ci.ap_id, ci.quantity, ap.ap_title, ap.ap_price, ap.ap_file_url, ap.is_hidden
     FROM cart_items ci JOIN audio_products ap ON ap.ap_id = ci.ap_id WHERE ci.mb_id = ? ORDER BY ci.ci_id ASC`
  ).bind(auth.user.mb_id).all();
  const items = (cart || []).filter((it) => !Number(it.is_hidden));
  if (!items.length) return json({ error: '장바구니가 비어 있습니다.' }, 400);
  const total = items.reduce((a, it) => a + Number(it.ap_price || 0) * Number(it.quantity || 1), 0);

  const s = await loadSettingsMap(env);
  const bank = bankInfoFromSettings(s);
  const enabledMap = parsePaymentMethods(s.payment_methods);
  const pg = paymentGatewayStatus(env);
  const pointCfg = parsePointSettings(s);

  // v5.3: 결제수단 검증 (7종)
  const methodKey = String(b.payment_method || 'bank').trim().toLowerCase();
  const methodMeta = PAYMENT_METHODS.find((m) => m.key === methodKey);
  if (!methodMeta) return json({ error: '지원하지 않는 결제수단입니다.' }, 400);
  if (!enabledMap[methodKey]) {
    return json({ error: `현재 사용할 수 없는 결제수단입니다: ${methodMeta.label}. 다른 결제수단을 선택해 주세요.`, code: 'PAYMENT_DISABLED' }, 400);
  }
  let pgProvider = '';
  if (methodMeta.requires_pg) {
    pgProvider = methodMeta.pg.find((p) => pg.providers[p].configured) || '';
    if (!pgProvider) {
      return json({
        error: PG_NOT_CONFIGURED_MSG,
        code: 'PG_NOT_CONFIGURED',
        method: methodKey,
        fallback: ['bank', 'point'].filter((k) => enabledMap[k]),
      }, 400);
    }
  }

  // v5.3: OMP 포인트 — 전액(point) 또는 부분 사용
  const fresh = await env.DB.prepare('SELECT mb_point FROM members WHERE mb_id = ?').bind(auth.user.mb_id).first();
  const balance = Number(fresh?.mb_point || 0);
  let usePoints = 0;
  if (b.use_points !== undefined && b.use_points !== null && b.use_points !== '') {
    usePoints = Number(b.use_points);
    if (!Number.isFinite(usePoints) || usePoints < 0 || Math.round(usePoints) !== usePoints) {
      return json({ error: '사용 포인트는 0 이상의 정수로 입력하세요.', code: 'POINT_INVALID' }, 400);
    }
    usePoints = Math.round(usePoints);
  }
  const maxByRatio = Math.floor(total * pointCfg.max_ratio / 100);
  if (methodKey === 'point') {
    if (maxByRatio < total) {
      return json({ error: `포인트 최대 할인 비율(${pointCfg.max_ratio}%) 설정으로 전액 포인트 결제를 사용할 수 없습니다.`, code: 'POINT_RATIO_LIMIT' }, 400);
    }
    usePoints = total;
  }
  if (usePoints > 0) {
    if (!enabledMap.point) return json({ error: '포인트 결제가 현재 비활성화되어 있습니다.', code: 'POINT_DISABLED' }, 400);
    if (usePoints < pointCfg.min) {
      return json({ error: `최소 ${pointCfg.min.toLocaleString()}P 이상부터 포인트를 사용할 수 있습니다.`, code: 'POINT_MIN' }, 400);
    }
    if (usePoints > total) {
      return json({ error: `사용 포인트는 주문 금액(${total.toLocaleString()}원)을 넘을 수 없습니다.`, code: 'POINT_OVER_TOTAL' }, 400);
    }
    if (usePoints > maxByRatio) {
      return json({ error: `최대 할인 비율 ${pointCfg.max_ratio}% 기준으로 이 주문에는 ${maxByRatio.toLocaleString()}P까지 사용할 수 있습니다.`, code: 'POINT_RATIO_LIMIT' }, 400);
    }
    if (methodKey !== 'point' && usePoints === total) {
      return json({ error: '전액 포인트 결제는 결제수단에서 ⭐ OMP 포인트를 선택해 주세요.', code: 'POINT_FULL_REQUIRES_METHOD' }, 400);
    }
    if (usePoints > balance) {
      return json({ error: `포인트가 부족합니다. (보유 ${balance.toLocaleString()}P / 사용 요청 ${usePoints.toLocaleString()}P)`, code: 'POINT_INSUFFICIENT' }, 400);
    }
  }
  const payAmount = methodKey === 'point' ? 0 : total - usePoints;

  // v5.3: 현금영수증 (무통장 입금·가상계좌) — 미신청/개인 소득공제/사업자 지출증빙
  const crRaw = String(b.cash_receipt || '').trim().toLowerCase();
  const cashReceiptType = ['personal', 'business'].includes(crRaw) ? crRaw : '';
  let cashReceiptNo = '';
  if (cashReceiptType) {
    if (methodKey !== 'bank' && methodKey !== 'vbank') {
      return json({ error: '현금영수증은 무통장 입금·가상계좌 결제에서만 신청할 수 있습니다.' }, 400);
    }
    cashReceiptNo = String(b.cash_receipt_no || '').trim().slice(0, 20);
    if (cashReceiptNo && !/^[0-9-]{8,14}$/.test(cashReceiptNo)) {
      return json({ error: '현금영수증 번호는 휴대폰번호 또는 사업자번호(숫자·하이픈 8~14자)로 입력하세요.' }, 400);
    }
  }

  const isPaidNow = methodKey === 'point' && payAmount === 0;
  const orderStatus = isPaidNow ? 'paid' : 'pending';
  const bankText = methodKey === 'bank'
    ? bank.text
    : (methodKey === 'point'
      ? `OMP 포인트 전액 결제 (${usePoints.toLocaleString()}P)`
      : (methodKey === 'vbank'
        ? '가상계좌 발급 대기 (PG 연동)'
        : `${methodMeta.label} 결제 대기 (${pg.providers[pgProvider]?.label || pgProvider})`));

  const dayKey = kstDateKey().replace(/-/g, '');
  let orderNo = '';
  for (let i = 0; i < 5; i++) {
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    orderNo = `OMP-${dayKey}-${rand}`;
    const dupe = await env.DB.prepare('SELECT 1 FROM market_orders WHERE order_no = ?').bind(orderNo).first();
    if (!dupe) break;
  }

  // 포인트는 조건부 차감(잔액 >= 사용량)으로 동시 주문에도 안전하게 — 실패 시 400 (아무 것도 변경 없음)
  if (usePoints > 0) {
    const dres = await env.DB.prepare('UPDATE members SET mb_point = mb_point - ? WHERE mb_id = ? AND mb_point >= ?')
      .bind(usePoints, auth.user.mb_id, usePoints).run();
    if (!dres?.meta?.changes) {
      return json({ error: `포인트가 부족합니다. (보유 ${balance.toLocaleString()}P / 사용 요청 ${usePoints.toLocaleString()}P)`, code: 'POINT_INSUFFICIENT' }, 400);
    }
  }

  let moId = 0;
  try {
    const orderSql = isPaidNow
      ? `INSERT INTO market_orders (order_no, mb_id, mo_name, mo_contact, mo_memo, mo_total, mo_status, mo_bank_info, paid_at, paid_by, payment_method, mo_points, mo_pay_amount, cash_receipt_type, cash_receipt_no)
         VALUES (?, ?, ?, ?, ?, ?, 'paid', ?, datetime('now'), 'system:point', ?, ?, ?, ?, ?)`
      : `INSERT INTO market_orders (order_no, mb_id, mo_name, mo_contact, mo_memo, mo_total, mo_status, mo_bank_info, paid_at, paid_by, payment_method, mo_points, mo_pay_amount, cash_receipt_type, cash_receipt_no)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?)`;
    const orderParams = isPaidNow
      ? [orderNo, auth.user.mb_id, mo_name, mo_contact, mo_memo, total, bankText, methodKey, usePoints, payAmount, cashReceiptType, cashReceiptNo]
      : [orderNo, auth.user.mb_id, mo_name, mo_contact, mo_memo, total, orderStatus, bankText, methodKey, usePoints, payAmount, cashReceiptType, cashReceiptNo];
    const res = await env.DB.prepare(orderSql).bind(...orderParams).run();
    moId = res.meta.last_row_id;
    const stmts = items.map((it) => env.DB.prepare(
      'INSERT INTO market_order_items (mo_id, ap_id, ap_title, ap_price, quantity, ap_file_url) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(moId, it.ap_id, it.ap_title, Number(it.ap_price || 0), Number(it.quantity || 1), it.ap_file_url || ''));
    if (usePoints > 0) {
      stmts.push(env.DB.prepare(
        "INSERT INTO point_logs (mb_id, po_point, po_content, ref_type, ref_id) VALUES (?, ?, ?, 'order_use', ?)"
      ).bind(auth.user.mb_id, -usePoints, `주문 결제 포인트 사용 (${orderNo})`, orderNo));
    }
    stmts.push(env.DB.prepare('DELETE FROM cart_items WHERE mb_id = ?').bind(auth.user.mb_id));
    await env.DB.batch(stmts);
  } catch (err) {
    console.error('order create failed:', err);
    try {
      if (moId) {
        await env.DB.prepare('DELETE FROM market_order_items WHERE mo_id = ?').bind(moId).run();
        await env.DB.prepare('DELETE FROM market_orders WHERE mo_id = ?').bind(moId).run();
      }
      if (usePoints > 0) {
        await env.DB.prepare('UPDATE members SET mb_point = mb_point + ? WHERE mb_id = ?').bind(usePoints, auth.user.mb_id).run();
      }
    } catch (e2) { console.error('order rollback failed:', e2); }
    return json({ error: '주문 저장 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.' }, 500);
  }

  await logAudit(env, auth.user.mb_id, 'order', `주문 생성 ${orderNo} · ${methodMeta.label} · ${total}원 · 포인트 ${usePoints}P · 실결제 ${payAmount}원${isPaidNow ? ' (즉시 결제 완료)' : ''}`.slice(0, 200));
  return json({
    ok: true,
    order: {
      mo_id: moId, order_no: orderNo, mo_total: total, mo_points: usePoints, mo_pay_amount: payAmount,
      mo_status: orderStatus, payment_method: methodKey, payment_label: methodMeta.label,
      mo_bank_info: bankText, cash_receipt_type: cashReceiptType, cash_receipt_no: cashReceiptNo,
      mo_name, mo_contact, mo_memo,
    },
    bank,
    item_count: items.length,
    paid_now: isPaidNow,
    pg: methodMeta.requires_pg ? { provider: pgProvider } : null,
  }, 201);
}

async function handleMyPurchases(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const { results: orders } = await env.DB.prepare(
    `SELECT mo_id, order_no, mo_name, mo_contact, mo_memo, mo_total, mo_status, mo_bank_info, paid_at, created_at,
            payment_method, mo_points, cash_receipt_type, cash_receipt_no,
            CASE WHEN mo_points = 0 AND mo_pay_amount = 0 THEN mo_total ELSE mo_pay_amount END AS mo_pay_amount
     FROM market_orders WHERE mb_id = ? ORDER BY mo_id DESC LIMIT 100`
  ).bind(auth.user.mb_id).all();
  const list = orders || [];
  const ids = list.map((o) => o.mo_id);
  let items = [];
  if (ids.length) {
    const placeholders = ids.map(() => '?').join(',');
    const r = await env.DB.prepare(`SELECT mo_id, ap_id, ap_title, ap_price, quantity, ap_file_url FROM market_order_items WHERE mo_id IN (${placeholders}) ORDER BY moi_id ASC`).bind(...ids).all();
    items = r.results || [];
  }
  const out = list.map((o) => ({
    ...o,
    payment_method: o.payment_method || 'bank',
    payment_label: PAYMENT_METHOD_LABELS[o.payment_method || 'bank'] || '무통장 입금',
    mo_points: Number(o.mo_points || 0),
    mo_pay_amount: Number(o.mo_pay_amount || 0),
    cash_receipt_label: CASH_RECEIPT_LABELS[o.cash_receipt_type || ''] || '미신청',
    items: items.filter((i) => i.mo_id === o.mo_id).map((i) => ({
      ap_id: i.ap_id,
      ap_title: i.ap_title,
      ap_price: i.ap_price,
      quantity: i.quantity,
      download_url: o.mo_status === 'paid' ? i.ap_file_url : '',
    })),
  }));
  return json({ orders: out });
}

// ---------- 📣 홍보 슬롯 예약 (/api/promote/*) -----------------------------

async function handlePromoteSlots(env) {
  const s = await loadSettingsMap(env);
  // v5.3: /promote 신청서에서도 결제수단 7종 선택·안내 (포인트 잔액은 로그인 시 /api/cart 에서)
  const payments = buildPaymentsView(env, s, null);
  return json({ slots: parsePromoteSlots(s.promote_slots), payments });
}

async function handlePromoteCreate(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const blkIp = await blockIfBlockedIp(request, env, 'promote_create');
  if (blkIp) return blkIp;
  const b = await readJsonBody(request);
  if (!b) return json({ error: '잘못된 요청입니다.' }, 400);
  const s = await loadSettingsMap(env);
  const slots = parsePromoteSlots(s.promote_slots);
  const slot = slots.find((x) => x.id === String(b.pr_slot || ''));
  if (!slot) return json({ error: '홍보 상품을 선택하세요.' }, 400);
  const pr_title = String(b.pr_title || '').trim().slice(0, 80);
  const pr_url = String(b.pr_url || '').trim().slice(0, 300);
  const pr_copy = String(b.pr_copy || '').trim().slice(0, 600);
  const pr_contact = String(b.pr_contact || '').trim().slice(0, 80);
  const pr_start_date = String(b.pr_start_date || '').trim();
  if (!pr_title) return json({ error: '곡·아티스트명을 입력하세요.' }, 400);
  if (pr_url && !/^https?:\/\//.test(pr_url)) return json({ error: '곡/채널 URL은 https:// 로 시작해야 합니다.' }, 400);
  if (!pr_copy) return json({ error: '홍보 문구를 입력하세요.' }, 400);
  if (!pr_contact) return json({ error: '연락처를 입력하세요.' }, 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(pr_start_date)) return json({ error: '희망 시작일을 선택하세요.' }, 400);
  if (pr_start_date < kstDateKey()) return json({ error: '희망 시작일은 오늘 이후 날짜로 선택하세요.' }, 400);
  // v5.3: 신청 시 선택한 결제수단 (미전달 시 기존과 동일하게 빈값 허용)
  const pmRaw = String(b.payment_method || '').trim().toLowerCase();
  let pr_payment_method = '';
  if (pmRaw) {
    const pm = PAYMENT_METHODS.find((m) => m.key === pmRaw);
    if (!pm) return json({ error: '지원하지 않는 결제수단입니다.' }, 400);
    const enabledMap = parsePaymentMethods(s.payment_methods);
    if (!enabledMap[pm.key]) return json({ error: `현재 사용할 수 없는 결제수단입니다: ${pm.label}` }, 400);
    if (pm.requires_pg) {
      const pg = paymentGatewayStatus(env);
      if (!pm.pg.some((p) => pg.providers[p].configured)) {
        return json({ error: PG_NOT_CONFIGURED_MSG, code: 'PG_NOT_CONFIGURED', fallback: ['bank', 'point'].filter((k) => enabledMap[k]) }, 400);
      }
    }
    pr_payment_method = pm.key;
  }
  const banned = await findBannedWord(env, `${pr_title} ${pr_copy}`);
  if (banned) return json({ error: `금칙어가 포함되어 있습니다: ${banned}` }, 400);
  const res = await env.DB.prepare(
    "INSERT INTO promote_requests (mb_id, pr_slot, pr_title, pr_url, pr_copy, pr_contact, pr_start_date, pr_price, pr_status, pr_payment_method) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)"
  ).bind(auth.user.mb_id, slot.id, pr_title, pr_url, pr_copy, pr_contact, pr_start_date, slot.price, pr_payment_method).run();
  await logAudit(env, auth.user.mb_id, 'promote', `홍보 신청 #${res.meta.last_row_id} · ${slot.name}${pr_payment_method ? ` · ${PAYMENT_METHOD_LABELS[pr_payment_method]}` : ''}`.slice(0, 200));
  return json({ ok: true, pr_id: res.meta.last_row_id, slot: slot.id, pr_price: slot.price, pr_payment_method }, 201);
}

async function handlePromoteMine(request, env) {
  const auth = await getCurrentUser(request, env);
  if (!auth) return json({ error: '로그인이 필요합니다.' }, 401);
  const { results } = await env.DB.prepare(
    'SELECT pr_id, pr_slot, pr_title, pr_url, pr_copy, pr_contact, pr_start_date, pr_price, pr_status, admin_memo, handled_at, pr_payment_method, created_at FROM promote_requests WHERE mb_id = ? ORDER BY pr_id DESC LIMIT 50'
  ).bind(auth.user.mb_id).all();
  return json({ requests: results || [] });
}

// ---------- 관리자: 마켓 (중고 매물 · 자작곡) -------------------------------

async function handleAdminMarketList(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const [mi, ap, reports] = await Promise.all([
    env.DB.prepare(
      `SELECT mi.mi_id, mi.mb_id, mi.mi_title, mi.mi_category, mi.mi_price, mi.mi_region, mi.mi_status, mi.is_example, mi.is_hidden, mi.created_at, m.mb_nick AS seller_nick
       FROM market_items mi LEFT JOIN members m ON m.mb_id = mi.mb_id ORDER BY mi.mi_id DESC LIMIT 300`
    ).all(),
    env.DB.prepare(
      `SELECT ap.ap_id, ap.mb_id, ap.ap_title, ap.ap_genre, ap.ap_price, ap.ap_license, ap.copyright_confirmed, ap.is_example, ap.is_hidden, ap.created_at, m.mb_nick AS seller_nick
       FROM audio_products ap LEFT JOIN members m ON m.mb_id = ap.mb_id ORDER BY ap.ap_id DESC LIMIT 300`
    ).all(),
    env.DB.prepare(
      `SELECT r.rp_id, r.target_id, r.reason, r.detail, r.status, r.reporter_id, r.created_at, ap.ap_title AS target_label, m.mb_nick AS reporter_nick
       FROM reports r LEFT JOIN audio_products ap ON r.target_type = 'audio' AND ap.ap_id = r.target_id LEFT JOIN members m ON m.mb_id = r.reporter_id
       WHERE r.target_type = 'audio' ORDER BY r.rp_id DESC LIMIT 100`
    ).all(),
  ]);
  return json({ market_items: mi.results || [], audio_items: ap.results || [], audio_reports: reports.results || [] });
}

async function handleAdminMarketUpdate(request, env, miId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const existing = await env.DB.prepare('SELECT * FROM market_items WHERE mi_id = ?').bind(miId).first();
  if (!existing) return json({ error: '매물을 찾을 수 없습니다.' }, 404);
  const b = await readJsonBody(request);
  const is_hidden = b?.is_hidden !== undefined ? (Number(b.is_hidden) ? 1 : 0) : Number(existing.is_hidden);
  const stRaw = b?.mi_status !== undefined ? String(b.mi_status) : existing.mi_status;
  const mi_status = MARKET_STATUS_LABELS[stRaw] ? stRaw : existing.mi_status;
  await env.DB.prepare("UPDATE market_items SET is_hidden = ?, mi_status = ?, updated_at = datetime('now') WHERE mi_id = ?").bind(is_hidden, mi_status, miId).run();
  await logAudit(env, adminAuth.user.mb_id, 'market', `중고 매물 #${miId} 숨김=${is_hidden} 상태=${mi_status}`.slice(0, 200));
  return json({ ok: true, mi_id: miId, is_hidden, mi_status });
}

async function handleAdminMarketDelete(request, env, miId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const existing = await env.DB.prepare('SELECT mi_id, mi_title FROM market_items WHERE mi_id = ?').bind(miId).first();
  if (!existing) return json({ error: '매물을 찾을 수 없습니다.' }, 404);
  await env.DB.prepare('DELETE FROM market_items WHERE mi_id = ?').bind(miId).run();
  await logAudit(env, adminAuth.user.mb_id, 'market', `중고 매물 삭제(관리자): #${miId} ${existing.mi_title}`.slice(0, 200));
  return json({ ok: true });
}

async function handleAdminPurgeExamples(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const b = await readJsonBody(request);
  const target = String(b?.target || 'all'); // market | audio | all
  let market_deleted = 0;
  let audio_deleted = 0;
  if (target === 'market' || target === 'all') {
    const r = await env.DB.prepare('DELETE FROM market_items WHERE is_example = 1').run();
    market_deleted = Number(r?.meta?.changes || 0);
  }
  if (target === 'audio' || target === 'all') {
    const r = await env.DB.prepare('DELETE FROM audio_products WHERE is_example = 1').run();
    audio_deleted = Number(r?.meta?.changes || 0);
    await env.DB.prepare('DELETE FROM cart_items WHERE ap_id NOT IN (SELECT ap_id FROM audio_products)').run();
  }
  await logAudit(env, adminAuth.user.mb_id, 'market', `예시 일괄 삭제 target=${target} 중고=${market_deleted} 자작곡=${audio_deleted}`.slice(0, 200));
  return json({ ok: true, market_deleted, audio_deleted });
}

async function handleAdminAudioUpdate(request, env, apId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const existing = await env.DB.prepare('SELECT ap_id, is_hidden FROM audio_products WHERE ap_id = ?').bind(apId).first();
  if (!existing) return json({ error: '상품을 찾을 수 없습니다.' }, 404);
  const b = await readJsonBody(request);
  const is_hidden = b?.is_hidden !== undefined ? (Number(b.is_hidden) ? 1 : 0) : Number(existing.is_hidden);
  await env.DB.prepare("UPDATE audio_products SET is_hidden = ?, updated_at = datetime('now') WHERE ap_id = ?").bind(is_hidden, apId).run();
  await logAudit(env, adminAuth.user.mb_id, 'audio', `자작곡 상품 #${apId} 숨김=${is_hidden}`.slice(0, 200));
  return json({ ok: true, ap_id: apId, is_hidden });
}

async function handleAdminAudioDelete(request, env, apId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const existing = await env.DB.prepare('SELECT ap_id, ap_title FROM audio_products WHERE ap_id = ?').bind(apId).first();
  if (!existing) return json({ error: '상품을 찾을 수 없습니다.' }, 404);
  await env.DB.prepare('DELETE FROM audio_products WHERE ap_id = ?').bind(apId).run();
  await env.DB.prepare('DELETE FROM cart_items WHERE ap_id = ?').bind(apId).run();
  await logAudit(env, adminAuth.user.mb_id, 'audio', `자작곡 상품 삭제(관리자): #${apId} ${existing.ap_title}`.slice(0, 200));
  return json({ ok: true });
}

// ---------- 관리자: 주문 · 입금 확인 ----------------------------------------

async function handleAdminListOrders(request, env, url) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const status = (url.searchParams.get('status') || '').trim();
  const conds = [];
  const params = [];
  if (['pending', 'paid', 'cancelled'].includes(status)) { conds.push('o.mo_status = ?'); params.push(status); }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const { results: orders } = await env.DB.prepare(
    `SELECT o.*, CASE WHEN o.mo_points = 0 AND o.mo_pay_amount = 0 THEN o.mo_total ELSE o.mo_pay_amount END AS mo_pay_amount,
            m.mb_nick, m.mb_icon FROM market_orders o LEFT JOIN members m ON m.mb_id = o.mb_id ${where} ORDER BY o.mo_id DESC LIMIT 200`
  ).bind(...params).all();
  const list = orders || [];
  const ids = list.map((o) => o.mo_id);
  let items = [];
  if (ids.length) {
    const ph = ids.map(() => '?').join(',');
    const r = await env.DB.prepare(`SELECT * FROM market_order_items WHERE mo_id IN (${ph}) ORDER BY moi_id ASC`).bind(...ids).all();
    items = r.results || [];
  }
  for (const o of list) {
    o.items = items.filter((i) => i.mo_id === o.mo_id);
    o.payment_method = o.payment_method || 'bank';
    o.payment_label = PAYMENT_METHOD_LABELS[o.payment_method] || '무통장 입금';
    o.cash_receipt_label = CASH_RECEIPT_LABELS[o.cash_receipt_type || ''] || '미신청';
  }
  const s = await loadSettingsMap(env);
  const pg = paymentGatewayStatus(env);
  const methods = paymentMethodAvailability(env, s);
  const pointCfg = parsePointSettings(s);
  const enabledMap = parsePaymentMethods(s.payment_methods);
  return json({
    orders: list,
    bank: bankInfoFromSettings(s),
    toss_configured: pg.toss_configured,
    portone_configured: pg.portone_configured,
    // v5.3: 관리자 결제 설정 (ON/OFF 토글 · PG 연동 상태 배지 · 포인트 설정) — 시크릿 값은 불리언으로만
    payment_settings: {
      methods: methods.map((m) => ({
        key: m.key, icon: m.icon, label: m.label, desc: m.desc, color: m.color, color_text: m.color_text,
        requires_pg: m.requires_pg, pg: m.pg_providers, enabled: m.enabled, pg_ready: m.pg_ready, pg_provider: m.pg_provider,
      })),
      point: { enabled: Boolean(enabledMap.point), min: pointCfg.min, max_ratio: pointCfg.max_ratio },
      pg: {
        toss: { key: 'toss', label: pg.providers.toss.label, configured: pg.providers.toss.configured, env_keys: pg.providers.toss.env_keys },
        portone: { key: 'portone', label: pg.providers.portone.label, configured: pg.providers.portone.configured, env_keys: pg.providers.portone.env_keys },
      },
    },
  });
}

async function handleAdminUpdateOrder(request, env, moId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const o = await env.DB.prepare('SELECT * FROM market_orders WHERE mo_id = ?').bind(moId).first();
  if (!o) return json({ error: '주문을 찾을 수 없습니다.' }, 404);
  const b = await readJsonBody(request);
  const status = ['pending', 'paid', 'cancelled'].includes(b?.status) ? b.status : null;
  if (!status) return json({ error: '유효하지 않은 주문 상태입니다.' }, 400);
  if (status === 'paid') {
    await env.DB.prepare("UPDATE market_orders SET mo_status = 'paid', paid_at = COALESCE(paid_at, datetime('now')), paid_by = ? WHERE mo_id = ?").bind(adminAuth.user.mb_id, moId).run();
  } else {
    await env.DB.prepare("UPDATE market_orders SET mo_status = ?, paid_at = NULL, paid_by = NULL WHERE mo_id = ?").bind(status, moId).run();
  }
  // v5.3: 주문 취소 시 사용 포인트 자동 환급 (order_refund 유니크 인덱스로 1회만 — 중복 환급 불가)
  let refunded = 0;
  if (status === 'cancelled' && o.mo_status !== 'cancelled' && Number(o.mo_points || 0) > 0) {
    const okRefund = await addPointsOnce(env, o.mb_id, Number(o.mo_points), `주문 취소 포인트 환급 (${o.order_no})`, 'order_refund', o.order_no);
    if (okRefund) refunded = Number(o.mo_points);
  }
  await logAudit(env, adminAuth.user.mb_id, 'order', `주문 ${o.order_no} 상태 변경 → ${status}${status === 'paid' ? ' (입금 확인 완료 · 다운로드 오픈)' : ''}${refunded ? ` · 포인트 ${refunded}P 환급` : ''}`.slice(0, 200));
  return json({ ok: true, mo_id: moId, mo_status: status, order_no: o.order_no, refunded_points: refunded });
}

// ---------- 관리자: 홍보 신청 관리 ------------------------------------------

async function handleAdminListPromote(request, env) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const { results } = await env.DB.prepare(
    `SELECT pr.*, m.mb_nick, m.mb_icon FROM promote_requests pr LEFT JOIN members m ON m.mb_id = pr.mb_id ORDER BY pr.pr_id DESC LIMIT 200`
  ).all();
  const s = await loadSettingsMap(env);
  return json({ requests: results || [], slots: parsePromoteSlots(s.promote_slots) });
}

async function handleAdminUpdatePromote(request, env, prId) {
  const adminAuth = await requireAdmin(request, env);
  if (!adminAuth) return json({ error: '관리자 권한이 필요합니다.' }, 403);
  const pr = await env.DB.prepare('SELECT * FROM promote_requests WHERE pr_id = ?').bind(prId).first();
  if (!pr) return json({ error: '홍보 신청을 찾을 수 없습니다.' }, 404);
  const b = await readJsonBody(request);
  const status = ['pending', 'approved', 'rejected'].includes(b?.status) ? b.status : null;
  if (!status) return json({ error: '유효하지 않은 처리 상태입니다.' }, 400);
  const memo = b?.admin_memo !== undefined ? String(b.admin_memo || '').trim().slice(0, 300) : pr.admin_memo;
  const s = await loadSettingsMap(env);
  const slots = parsePromoteSlots(s.promote_slots);
  const slot = slots.find((x) => x.id === pr.pr_slot) || { id: pr.pr_slot, days: 7 };
  let linkedType = pr.pr_linked_type || '';
  let linkedId = pr.pr_linked_id || null;

  if (status === 'approved') {
    const start = pr.pr_start_date || kstDateKey();
    const end = addDaysStr(start, Math.max(1, slot.days) - 1);
    if (pr.pr_slot === 'top_strip' || pr.pr_slot === 'main_banner') {
      const bnType = pr.pr_slot === 'top_strip' ? 'strip' : 'main';
      if (linkedType === 'banner' && linkedId) {
        await env.DB.prepare(
          "UPDATE banners SET bn_type=?, bn_title=?, bn_content=?, bn_link=?, bn_link_label=?, bn_start_at=?, bn_end_at=?, bn_active=1, updated_at=datetime('now') WHERE bn_id=?"
        ).bind(bnType, pr.pr_title.slice(0, 120), pr.pr_copy.slice(0, 2000), pr.pr_url, '자세히 보기', start, end, linkedId).run();
      } else {
        const res = await env.DB.prepare(
          'INSERT INTO banners (bn_type, bn_title, bn_content, bn_link, bn_link_label, bn_start_at, bn_end_at, bn_active, bn_sort) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)'
        ).bind(bnType, pr.pr_title.slice(0, 120), pr.pr_copy.slice(0, 2000), pr.pr_url, '자세히 보기', start, end).run();
        linkedType = 'banner'; linkedId = res.meta.last_row_id;
      }
      if (bnType === 'strip') {
        await env.DB.prepare("UPDATE banners SET bn_active = 0 WHERE bn_type = 'strip' AND bn_id != ?").bind(linkedId).run();
      }
    } else if (pr.pr_slot === 'magazine') {
      const yt = extractYouTubeId(pr.pr_url || '');
      const bodyText = `${pr.pr_copy}${pr.pr_url ? `\n\n▶ 곡/채널 링크: ${pr.pr_url}` : ''}`;
      if (linkedType === 'post' && linkedId) {
        await env.DB.prepare("UPDATE posts SET wr_status = 'published' WHERE wr_id = ?").bind(linkedId).run();
      } else {
        const res = await env.DB.prepare(
          `INSERT INTO posts (bo_table, ca_name, content_type, wr_status, wr_lang, wr_subject, wr_artist, country, continent, wr_youtube_id, wr_youtube_url, wr_content, story_text, mb_id, is_mv, tags, status)
           VALUES ('news', '추천 소개', 'song', 'published', 'ko', ?, '', 'KR', 'Asia', ?, ?, ?, ?, ?, ?, '홍보,추천', 'active')`
        ).bind(`[추천] ${pr.pr_title}`.slice(0, 150), yt.valid ? yt.id : null, yt.valid ? yt.url : '', bodyText, bodyText, adminAuth.user.mb_id, yt.valid ? 1 : 0).run();
        linkedType = 'post'; linkedId = res.meta.last_row_id;
      }
    }
  } else {
    // 승인 취소/반려 → 연결된 배너 OFF · 매거진 글 숨김
    if (linkedType === 'banner' && linkedId) await env.DB.prepare('UPDATE banners SET bn_active = 0 WHERE bn_id = ?').bind(linkedId).run();
    if (linkedType === 'post' && linkedId) await env.DB.prepare("UPDATE posts SET wr_status = 'hidden' WHERE wr_id = ?").bind(linkedId).run();
  }

  await env.DB.prepare(
    "UPDATE promote_requests SET pr_status=?, admin_memo=?, pr_linked_type=?, pr_linked_id=?, handled_by=?, handled_at=datetime('now') WHERE pr_id=?"
  ).bind(status, memo, linkedType, linkedId, adminAuth.user.mb_id, prId).run();
  await logAudit(env, adminAuth.user.mb_id, 'promote', `홍보 신청 #${prId} → ${status}${linkedType ? ` (연결 ${linkedType} #${linkedId})` : ''}`.slice(0, 200));
  return json({ ok: true, pr_id: prId, pr_status: status, linked_type: linkedType, linked_id: linkedId });
}

// v5.4: 리퍼러·봇 분류 단위 테스트용 named export (Worker 기본 핸들러는 default export)
export { classifyReferrer, isBotUserAgent, artistKey, parseArtistName, artistSlugify, romanizeHangul, artistInitialKo, artistInitialEn };
