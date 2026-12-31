/* 뮤직 포털 v4.0 리자 최종 완성판 SPA 클라이언트 (Zero-dependency) */
const MUSIC_CATEGORIES = [
  'Pop', 'K-Pop', 'Rock', 'R&B / Soul', 'Jazz', 'Classical',
  'Latin', 'Electronic / Dance', 'Soundtrack / Instrumental', 'World',
  'Hip-Hop', 'Folk / Country',
];
const BOARD_SKINS = [
  { id: 'list', label: '기본 목록형 (list)' },
  { id: 'webzine', label: '썸네일 웹진형 (webzine)' },
  { id: 'gallery', label: '카드·갤러리형 (gallery)' },
  { id: 'video', label: '유튜브 16:9 비디오형 (video)' },
  { id: 'timeline', label: '연도별 타임라인형 (timeline)' },
];
const KO_INITIALS = ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const EN_INITIALS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const MAGAZINE_BOARDS = [
  { id: 'news', label: '음악 뉴스' },
  { id: 'new-releases', label: '신곡·새 앨범' },
  { id: 'history', label: '음악의 역사' },
  { id: 'guide', label: '장르·용어 백과' },
  { id: 'community', label: '자유·추천' },
];
const LOCAL_HISTORY_KEY = 'mp_local_history_v31';
const INITIAL_REFERRER = (() => { try { return typeof document !== 'undefined' ? (document.referrer || '') : ''; } catch { return ''; } })();
let initialReferrerSent = false;

// v5.4: 관리자 좌측 메뉴 5그룹 (기존 탭 키·URL·권한 100% 유지)
const ADMIN_NAV_GROUPS = [
  { id: 'overview', label: '기본 현황', items: [['dashboard', '대시보드'], ['analytics', '방문자·통계']] },
  { id: 'content', label: '회원·콘텐츠', items: [['members', '회원 관리'], ['boards', '게시판·메뉴 관리'], ['content', '음악 콘텐츠 관리'], ['banners', '배너·팝업·공지']] },
  { id: 'commerce', label: '쇼핑몰·마켓', items: [['shop', '장비샵 관리'], ['market', '중고 매물 관리'], ['orders', '주문·입금 확인'], ['promote', '홍보 신청 관리']] },
  { id: 'config', label: '연동·설정', items: [['settings', '환경설정'], ['integrations', '외부 키·광고 설정']] },
  { id: 'tools', label: '도구·보안', items: [['tools', '도구·자동화'], ['security', '보안·금칙어·백업']] },
];
const TRAFFIC_TYPE_LABELS = { google: '구글 검색', naver: '네이버 검색', daum: '다음/기타 검색', social: 'SNS', direct: '직접 접속', other: '기타 외부' };

// 동라디오 재생 모드 4단계 순환: 순차 반복 → 한곡 반복 → 랜덤 재생 → 한 번 재생
const RADIO_MODE_KEY = 'mp_radio_mode_v31';
const RADIO_MODES = [
  { id: 'repeat_all', icon: '🔁', label: '순차 반복' },
  { id: 'repeat_one', icon: '🔂', label: '한곡 반복' },
  { id: 'shuffle', icon: '🔀', label: '랜덤 재생' },
  { id: 'once', icon: '➡️', label: '한 번 재생' },
];
const YT_IFRAME_API_SRC = 'https://www.youtube.com/iframe_api';
function readSavedRadioMode() {
  try {
    const v = localStorage.getItem(RADIO_MODE_KEY);
    if (RADIO_MODES.some((m) => m.id === v)) return v;
  } catch {}
  return 'repeat_all';
}

// Lightweight i18n dictionary stub (default Korean, UI undisturbed)
const I18N = {
  ko: { home: '홈', artists: '아티스트', genres: '장르관', eras: '시대관', collections: '컬렉션', charts: '차트관', korea: '한국관', magazine: '매거진', discover: '발견', shop: '장비샵' },
  en: { home: 'Home', artists: 'Artists', genres: 'Genres', eras: 'Eras', collections: 'Collections', charts: 'Charts', korea: 'Korea', magazine: 'Magazine', discover: 'Discover', shop: 'Shop' },
};

const state = {
  user: null,
  lang: 'ko',
  settings: {},
  auth: {},
  regShownAt: 0,
  turnstileToken: '',
  turnstileWidgetId: null,
  rankTab: 'top10',
  adminTab: 'dashboard',
  adminStatsExcludeBots: true,
  blocked: new Set(),
  chatPoll: null,
  radio: {
    open: false,
    collapsed: false,
    drawerOpen: false,
    qTab: 'chart_top',
    era: '전체',
    genre: '전체',
    queues: { chart_top: [], latest: [], mixes: [], favorites: [] },
    index: 0,
    playing: false,
    current: null,
    // 재생 모드(4단계 순환) + YouTube IFrame Player 상태
    mode: readSavedRadioMode(),
    player: null,
    playerReady: false,
    playerFallback: false,
    playerPromise: null,
    pendingVideoId: null,
    videoId: null,
    skipTimer: null,
    errorCount: 0,
  },
};

const $ = (s, r = document) => r.querySelector(s);
const root = () => $('#appRoot');

function esc(str) {
  return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function validYtId(id) { return /^[a-zA-Z0-9_-]{11}$/.test(String(id || '')); }
function ytThumb(id) { return validYtId(id) ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : ''; }
function setVisible(el, show) { if (!el) return; el.hidden = !show; el.classList.toggle('hidden', !show); }

// =====================================================================
// v4.9: 회원 아이콘 16종 · 레벨 배지 · 회원 이름 트리거(팝업 메뉴)
// =====================================================================
const MEMBER_ICONS = [
  { key: 'music', emoji: '🎵', label: '음표' }, { key: 'headphones', emoji: '🎧', label: '헤드폰' },
  { key: 'vinyl', emoji: '💿', label: 'LP판' }, { key: 'mic', emoji: '🎤', label: '마이크' },
  { key: 'guitar', emoji: '🎸', label: '기타' }, { key: 'piano', emoji: '🎹', label: '피아노' },
  { key: 'melody', emoji: '🎶', label: '멜로디' }, { key: 'star', emoji: '⭐', label: '스타' },
  { key: 'cat', emoji: '🐱', label: '고양이' }, { key: 'dog', emoji: '🐶', label: '강아지' },
  { key: 'coffee', emoji: '☕', label: '커피' }, { key: 'moon', emoji: '🌙', label: '달' },
  { key: 'drum', emoji: '🥁', label: '드럼' }, { key: 'saxophone', emoji: '🎷', label: '색소폰' },
  { key: 'cassette', emoji: '📼', label: '카세트' }, { key: 'fire', emoji: '🔥', label: '열정' },
];
const ICON_EMOJI = Object.fromEntries(MEMBER_ICONS.map((i) => [i.key, i.emoji]));
function iconEmoji(key) { return ICON_EMOJI[key] || '🎵'; }
function iconHtml(key, extraClass = '') { return `<span class="mb-icon ${extraClass}" aria-hidden="true">${iconEmoji(key)}</span>`; }
function badgeHtml(level) {
  const lv = Number(level) || 1;
  if (lv >= 10) return `<span class="mb-badge mb-badge-staff" title="운영진 (레벨 ${lv})">S</span>`;
  return `<span class="mb-badge mb-badge-lv" title="레벨 ${lv}">${Math.max(1, Math.min(9, lv))}</span>`;
}
function memberTriggerHtml(m, opts = {}) {
  const mbId = m?.mb_id || '';
  const nick = m?.mb_nick || opts.fallback || '회원';
  const tag = opts.as === 'span' ? 'span' : 'button';
  const typeAttr = tag === 'button' ? ' type="button"' : ' role="button" tabindex="0"';
  return `<${tag}${typeAttr} class="mb-name-trigger" data-member-trigger data-mb-id="${esc(mbId)}" data-mb-nick="${esc(nick)}" data-mb-icon="${esc(m?.mb_icon || '')}" data-mb-level="${Number(m?.mb_level) || 1}" title="회원 메뉴 열기">${iconHtml(m?.mb_icon)}<span class="mb-name-text">${esc(nick)}</span>${badgeHtml(m?.mb_level)}</${tag}>`;
}
let blockedIdsPromise = null;
async function loadBlockedIds() {
  if (!state.user) { state.blocked = new Set(); return state.blocked; }
  try { const d = await api('/api/me/blocks'); state.blocked = new Set((d.blocks || []).map((b) => b.mb_id)); } catch { state.blocked = state.blocked || new Set(); }
  return state.blocked;
}

function toast(msg) {
  const el = $('#toast'); el.textContent = msg; setVisible(el, true);
  clearTimeout(toast._t); toast._t = setTimeout(() => setVisible(el, false), 2600);
}

async function api(path, opts = {}) {
  const res = await fetch(path, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }, ...opts });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `요청 오류 (${res.status})`);
  return data;
}

function saveLocalHistory(post) {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_HISTORY_KEY) || '[]');
    localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify([{ wr_id: post.wr_id, wr_subject: post.wr_subject, wr_artist: post.wr_artist, wr_youtube_id: post.wr_youtube_id, ca_name: post.ca_name }, ...raw.filter((x) => x.wr_id !== post.wr_id)].slice(0, 20)));
  } catch {}
}
function getLocalHistory() { try { return JSON.parse(localStorage.getItem(LOCAL_HISTORY_KEY) || '[]'); } catch { return []; } }

function updateNavAuth() {
  const loggedIn = Boolean(state.user);
  const isAdmin = loggedIn && state.user.mb_level >= 10;
  setVisible($('#navLogin'), !loggedIn);
  setVisible($('#navLogout'), loggedIn);
  setVisible($('#navMyMusic'), loggedIn);
  setVisible($('#navWrite'), loggedIn);
  setVisible($('#navAccount'), loggedIn);
  setVisible($('#navAdmin'), isAdmin);
  setVisible($('#mobileMenuBtn'), loggedIn);
}

function navigate(path) {
  $('#headerUserMenu')?.classList.remove('open');
  resetHeaderHiddenClass();
  hideMemberPopup();
  cleanupChatPoll();
  if (location.pathname + location.search !== path) history.pushState({}, '', path);
  renderRoute();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function songCardHtml(p) {
  return `<a class="song-card" href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">
    ${validYtId(p.wr_youtube_id) ? `<img src="${ytThumb(p.wr_youtube_id)}" alt="${esc(p.wr_subject)}" loading="lazy" />` : ''}
    <div class="song-card-body">
      <div class="song-card-title">${p.content_type === 'mix' ? '<span class="pill pill-warn">1h+</span> ' : ''}${esc(p.wr_subject)}</div>
      <div class="song-card-artist">${esc(p.wr_artist || '-')}</div>
      <div class="song-card-meta"><span>${esc(p.ca_name)}</span><span>조회 ${p.wr_hit || 0}</span></div>
    </div>
  </a>`;
}

// =====================================================================
// Sync --radio-h CSS var dynamically
// =====================================================================

function syncRadioHeight() {
  const bar = $('#radioPlayerBar');
  const panel = $('#radioQueuePanel');
  const h = (bar && !bar.hidden) ? bar.getBoundingClientRect().height : 0;
  document.documentElement.style.setProperty('--radio-h', `${Math.round(h)}px`);
  const dh = (panel && state.radio.drawerOpen) ? panel.getBoundingClientRect().height : 0;
  document.documentElement.style.setProperty('--radio-drawer-h', `${Math.round(dh)}px`);
}

function isMobileRadioViewport() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 720px)').matches;
}

if (typeof ResizeObserver !== 'undefined') {
  const ro = new ResizeObserver(syncRadioHeight);
  ro.observe($('#radioPlayerBar'));
}

// =====================================================================
// Persistent 동라디오 (200x200px YouTube Policy Compliant)
//   · YouTube IFrame Player API: ENDED → 모드별 자동 다음 곡, onError → 1초 후 자동 건너뛰기
//   · 재생 모드 4단계 순환: 순차 반복 → 한곡 반복 → 랜덤 재생 → 한 번 재생
// =====================================================================

let radioQueueSeq = 0;

async function loadRadioQueue(opts = {}) {
  const mySeq = ++radioQueueSeq;
  const p = new URLSearchParams();
  if (state.radio.era && state.radio.era !== '전체') p.set('era', state.radio.era);
  if (state.radio.genre && state.radio.genre !== '전체') p.set('genre', state.radio.genre);
  const data = await api(`/api/radio/queue?${p.toString()}`);
  if (mySeq !== radioQueueSeq) return; // 더 최신 필터 요청이 있으면 늦게 온 응답은 버림
  state.radio.queues.chart_top = data.chart_top || [];
  state.radio.queues.latest = data.latest || [];
  state.radio.queues.mixes = data.mixes || [];
  state.radio.queues.favorites = data.favorites || [];

  const eraSel = $('#radioEraFilter');
  const genSel = $('#radioGenreFilter');
  if (eraSel.options.length <= 1) {
    (data.eras || []).forEach((e) => eraSel.add(new Option(e, e)));
  }
  if (genSel.options.length <= 1) {
    (data.genres || []).forEach((g) => genSel.add(new Option(g, g)));
  }
  renderRadioQueue();
  // 시대·장르 필터 변경 시: 새 필터 결과의 1번 곡(셔플이면 랜덤 1곡)을 바로 재생 (PC·모바일 공통)
  if (opts.autoPlay) autoPlayFilteredQueue();
}

async function openDongRadio(trackToPlay = null) {
  const bar = $('#radioPlayerBar');
  bar.classList.remove('collapsed');
  state.radio.collapsed = false;
  state.radio.drawerOpen = false;
  $('#radioCollapseBtn').textContent = '접기';
  setVisible(bar, true);
  state.radio.open = true;
  // v4.8: 재생할 곡이 아직 없을 때는 '대기(▶)' 상태로 먼저 맞춘다 — 제목·버튼·iframe 상태가 어긋나지 않게
  const willPlayImmediate = Boolean(trackToPlay && validYtId(trackToPlay.wr_youtube_id));
  const hasCurrent = Boolean(state.radio.current && validYtId(state.radio.current.wr_youtube_id));
  if (!willPlayImmediate && !hasCurrent) {
    $('#radioNowTitle').textContent = '곡을 불러오는 중...';
    $('#radioNowArtist').textContent = '-';
    $('#radioPlayBtn').textContent = '▶';
  }
  await loadRadioQueue();
  if (willPlayImmediate) {
    state.radio.queues.mixes = [trackToPlay, ...state.radio.queues.mixes.filter((x) => x.wr_id !== trackToPlay.wr_id)];
    playRadioTrack(0, 'mixes');
  } else if (hasCurrent) {
    // 닫았던 라디오를 다시 열면 듣던 곡부터 다시 재생
    const list = state.radio.queues[state.radio.qTab] || [];
    const idx = list.findIndex((t) => t.wr_id === state.radio.current.wr_id);
    if (idx >= 0) playRadioTrack(idx);
    else if (state.radio.queues.chart_top.length) playRadioTrack(0, 'chart_top');
    else radioPlayVideo(state.radio.current.wr_youtube_id);
  } else if (state.radio.queues.chart_top.length) {
    playRadioTrack(0, 'chart_top');
  } else {
    // v4.8: 재생 목록이 비어 있으면 대기 상태 유지 (제목·아티스트·▶·iframe 없음)
    state.radio.playing = false;
    $('#radioNowTitle').textContent = '재생할 곡을 선택하세요';
    $('#radioNowArtist').textContent = '-';
    $('#radioPlayBtn').textContent = '▶';
  }
  syncRadioHeight();
}

// ---------------------------------------------------------------------
// YouTube IFrame Player API — 곡이 끝나면(ENDED) 모드별 자동 다음 곡,
// 임베드 차단·삭제 영상(onError)은 1초 후 자동으로 건너뛴다.
// ---------------------------------------------------------------------
let ytApiPromise = null;

function loadYouTubeIframeApi() {
  if (window.YT && typeof window.YT.Player === 'function') return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve, reject) => {
    let settled = false;
    let poll = null;
    let scriptEl = document.querySelector(`script[src="${YT_IFRAME_API_SRC}"]`);
    const timer = setTimeout(() => done(Boolean(window.YT && window.YT.Player)), 12000);
    function done(ok) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (poll) clearInterval(poll);
      if (ok) resolve(window.YT);
      else {
        // v4.8: 실패한 로더 스크립트는 치우고 다음 호출 때 다시 시도할 수 있게 한다
        if (scriptEl) { try { scriptEl.remove(); } catch {} }
        ytApiPromise = null;
        reject(new Error('YouTube IFrame API를 불러오지 못했습니다.'));
      }
    }
    window.onYouTubeIframeAPIReady = () => done(true);
    if (!scriptEl) {
      const s = document.createElement('script');
      s.src = YT_IFRAME_API_SRC;
      s.async = true;
      s.onerror = () => done(false);
      document.head.appendChild(s);
      scriptEl = s;
    }
    poll = setInterval(() => { if (window.YT && typeof window.YT.Player === 'function') done(true); }, 250);
  });
  return ytApiPromise;
}

function decorateRadioIframe(ifr) {
  if (!ifr) return;
  if (ifr.id !== 'radioIframe') ifr.id = 'radioIframe';
  ifr.setAttribute('width', '200');
  ifr.setAttribute('height', '200');
  ifr.setAttribute('title', '동라디오 플레이어');
  ifr.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
  ifr.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  ifr.setAttribute('allowfullscreen', '');
}

// v4.8: 닫힌 동라디오의 iframe 제거 — 숨은 iframe 이 현재 페이지를 다시 불러오지 않도록
//   · YT.Player 를 destroy() 하고 200×200 iframe 자리를 빈 마운트 div 로 복구한다(다시 열면 새로 생성)
function resetRadioMount() {
  const wrap = $('#radioIframeWrap');
  if (!wrap) return;
  const old = $('#radioIframe');
  if (old && old.tagName === 'IFRAME') {
    try { old.src = 'about:blank'; } catch {}
    old.remove();
  }
  if (!wrap.querySelector('#radioIframe')) {
    const mount = document.createElement('div');
    mount.id = 'radioIframe';
    mount.className = 'radio-player-mount';
    mount.title = '동라디오 플레이어';
    wrap.appendChild(mount);
  }
}

function teardownRadioPlayer() {
  const r = state.radio;
  const p = r.player;
  r.player = null;
  r.playerReady = false;
  r.playerPromise = null;
  r.playerFallback = false;
  r.videoId = null;
  if (p && typeof p.destroy === 'function') { try { p.destroy(); } catch {} }
  resetRadioMount();
}

function ensureRadioPlayer() {
  const r = state.radio;
  if (r.player) return Promise.resolve(r.player);
  if (r.playerPromise) return r.playerPromise;
  r.playerPromise = loadYouTubeIframeApi()
    .then(() => new Promise((resolve, reject) => {
      let mount = $('#radioIframe');
      if (!mount || mount.tagName !== 'DIV') { resetRadioMount(); mount = $('#radioIframe'); }
      if (!mount) { reject(new Error('플레이어 영역을 찾을 수 없습니다.')); return; }
      try {
        const player = new YT.Player(mount, {
          width: 200,
          height: 200,
          playerVars: { autoplay: 1, rel: 0, playsinline: 1 },
          events: {
            onReady: onRadioPlayerReady,
            onStateChange: onRadioPlayerStateChange,
            onError: onRadioPlayerError,
          },
        });
        r.player = player;
        r.playerFallback = false;
        decorateRadioIframe(player.getIframe ? player.getIframe() : null);
        resolve(player);
      } catch (err) {
        reject(err);
      }
    }))
    .catch((err) => {
      // API 로드·플레이어 생성 실패 시에도 라디오가 멈추지 않도록 일반 iframe 임베드로 폴백
      r.player = null;
      r.playerReady = false;
      r.playerPromise = null;
      r.playerFallback = true;
      const wrap = $('#radioIframeWrap');
      const old = $('#radioIframe');
      if (wrap && (!old || old.tagName !== 'IFRAME')) {
        if (old) old.remove();
        const ifr = document.createElement('iframe');
        decorateRadioIframe(ifr);
        wrap.appendChild(ifr);
      }
      if (r.playing && r.pendingVideoId) {
        const vid = r.pendingVideoId;
        r.pendingVideoId = null;
        const ifr = $('#radioIframe');
        if (ifr) ifr.src = `https://www.youtube.com/embed/${vid}?autoplay=1&rel=0`;
      }
      console.warn('[동라디오] YouTube IFrame API 연결 실패 — 기본 임베드로 폴백:', err && err.message);
      return null;
    });
  return r.playerPromise;
}

function onRadioPlayerReady(e) {
  const r = state.radio;
  r.playerReady = true;
  const target = (e && e.target) ? e.target : r.player;
  decorateRadioIframe(target && target.getIframe ? target.getIframe() : $('#radioIframe'));
  const pending = r.pendingVideoId;
  r.pendingVideoId = null;
  const vid = pending || (r.playing && r.current ? r.current.wr_youtube_id : null);
  if (vid && r.open && r.playing) {
    try { target.loadVideoById({ videoId: vid, startSeconds: 0 }); } catch {}
  }
}

function onRadioPlayerStateChange(e) {
  const YT = window.YT;
  if (!YT || !YT.PlayerState || !e) return;
  const r = state.radio;
  if (e.data === YT.PlayerState.PLAYING) {
    r.errorCount = 0;
    if (!r.playing) { r.playing = true; $('#radioPlayBtn').textContent = '⏸'; }
  } else if (e.data === YT.PlayerState.PAUSED) {
    r.playing = false;
    $('#radioPlayBtn').textContent = '▶';
  } else if (e.data === YT.PlayerState.ENDED) {
    handleRadioTrackEnded();
  }
}

function onRadioPlayerError() {
  // 2(잘못된 요청) · 5(HTML5 오류) · 100(영상 없음) · 101/150(임베드 차단) → 1초 후 다음 곡
  const r = state.radio;
  const failedId = r.videoId;
  if (r.skipTimer) clearTimeout(r.skipTimer);
  r.skipTimer = setTimeout(() => {
    r.skipTimer = null;
    if (!r.open || !r.playing) return;
    if (failedId && r.videoId !== failedId) return; // 그새 다른 곡으로 넘어갔으면 무시
    radioAdvanceNext({ fromError: true });
  }, 1000);
}

function stopRadioPlayback() {
  const r = state.radio;
  r.playing = false;
  r.pendingVideoId = null;
  if (r.skipTimer) { clearTimeout(r.skipTimer); r.skipTimer = null; }
  const btn = $('#radioPlayBtn'); if (btn) btn.textContent = '▶';
  const p = r.player;
  if (p && r.playerReady && typeof p.stopVideo === 'function') {
    // 숨김/접기 상태에서 영상이 계속 재생되는 일이 없도록 반드시 정지 (YouTube 정책 준수)
    try { p.stopVideo(); } catch {}
  } else if (r.playerFallback) {
    const ifr = $('#radioIframe');
    if (ifr) ifr.src = 'about:blank';
  }
}

// 접힌 상태에서 재생을 시작할 때는 반드시 먼저 펼쳐서 200×200 영상이 보이게 한다
// (화면 없는 상태의 백그라운드 재생 금지 — YouTube 정책 위반 방지)
function expandRadioBar() {
  const bar = $('#radioPlayerBar');
  if (!bar || !state.radio.collapsed) return false;
  state.radio.collapsed = false;
  bar.classList.remove('collapsed');
  const cbtn = $('#radioCollapseBtn');
  if (cbtn) cbtn.textContent = '접기';
  syncRadioHeight();
  return true;
}

function radioPlayVideo(videoId) {
  const r = state.radio;
  if (!validYtId(videoId)) return;
  if (r.collapsed) expandRadioBar();
  if (r.skipTimer) { clearTimeout(r.skipTimer); r.skipTimer = null; }
  r.videoId = videoId;
  r.pendingVideoId = videoId;
  r.playing = true;
  if (r.playerFallback) {
    r.pendingVideoId = null;
    const ifr = $('#radioIframe');
    if (ifr) ifr.src = `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`;
    return;
  }
  if (r.player && r.playerReady) {
    r.pendingVideoId = null;
    try { r.player.loadVideoById({ videoId, startSeconds: 0 }); return; } catch {}
  }
  ensureRadioPlayer();
}

function radioModeInfo(modeId = state.radio.mode) {
  return RADIO_MODES.find((m) => m.id === modeId) || RADIO_MODES[0];
}

function applyRadioModeUi() {
  const m = radioModeInfo();
  const btn = $('#radioShuffleBtn');
  if (!btn) return;
  btn.textContent = m.icon;
  btn.dataset.mode = m.id;
  btn.title = m.label;
  btn.setAttribute('aria-label', m.label);
}

function setRadioMode(modeId, announce = false) {
  const m = radioModeInfo(modeId);
  state.radio.mode = m.id;
  try { localStorage.setItem(RADIO_MODE_KEY, m.id); } catch {}
  applyRadioModeUi();
  if (announce) toast(`재생 모드: ${m.icon} ${m.label}`);
}

function pickRandomIndexExcluding(list, excludeWrId) {
  const valid = list.map((t, i) => (validYtId(t.wr_youtube_id) ? i : -1)).filter((i) => i >= 0);
  if (!valid.length) return -1;
  let pool = valid.filter((i) => list[i].wr_id !== excludeWrId);
  if (!pool.length) pool = valid; // 곡이 1개뿐이면 같은 곡을 다시
  return pool[Math.floor(Math.random() * pool.length)];
}

function handleRadioTrackEnded() {
  const r = state.radio;
  if (!r.open) return;
  if (r.mode === 'once') {
    // 한 번 재생: 자동으로 넘어가지 않고 정지
    r.playing = false;
    $('#radioPlayBtn').textContent = '▶';
    toast('재생 완료 — ➡️ 한 번 재생 모드');
    return;
  }
  if (r.mode === 'repeat_one') {
    // 한곡 반복: 현재 곡을 처음부터 다시 재생
    const cur = r.current;
    if (!cur || !validYtId(cur.wr_youtube_id)) { radioAdvanceNext(); return; }
    r.errorCount = 0;
    r.playing = true;
    $('#radioPlayBtn').textContent = '⏸';
    radioPlayVideo(cur.wr_youtube_id);
    return;
  }
  // repeat_all(순차 반복) · shuffle(랜덤 재생): 다음 곡
  radioAdvanceNext();
}

function radioAdvanceNext({ fromError = false } = {}) {
  const r = state.radio;
  const list = r.queues[r.qTab] || [];
  if (!list.some((t) => validYtId(t.wr_youtube_id))) return;
  if (fromError) {
    r.errorCount += 1;
    if (r.errorCount >= list.length) {
      // 목록 전체가 재생 불가 → 무한 건너뛰기 방지
      r.errorCount = 0;
      r.playing = false;
      $('#radioPlayBtn').textContent = '▶';
      toast('이 목록에서 재생할 수 있는 곡을 찾지 못했습니다.');
      return;
    }
  }
  if (r.mode === 'shuffle') {
    const idx = pickRandomIndexExcluding(list, r.current && r.current.wr_id);
    if (idx >= 0) playRadioTrack(idx, r.qTab, { preserveErrorCount: fromError });
    return;
  }
  // repeat_all · once(오류로 건너뛸 때) · repeat_one(오류로 건너뛸 때) → 다음 곡
  playRadioTrack(r.index + 1, r.qTab, { preserveErrorCount: fromError });
}

function playRadioTrack(idx, qTab = state.radio.qTab, opts = {}) {
  const r = state.radio;
  const list = r.queues[qTab] || [];
  if (!list.length) { toast('재생 목록이 비어 있습니다.'); return; }
  if (r.collapsed) expandRadioBar(); // 접힌 상태에서 곡을 틀면 먼저 펼쳐서 영상 노출
  // 유효한 유튜브 ID를 가진 곡까지 순환 탐색 (잘못된 ID 건너뜀)
  let safeIdx = ((idx % list.length) + list.length) % list.length;
  let track = list[safeIdx];
  for (let step = 0; step < list.length && !validYtId(track && track.wr_youtube_id); step += 1) {
    safeIdx = (safeIdx + 1) % list.length;
    track = list[safeIdx];
  }
  if (!track || !validYtId(track.wr_youtube_id)) { toast('재생할 수 있는 곡이 없습니다.'); return; }
  if (!opts.preserveErrorCount) r.errorCount = 0;
  r.qTab = qTab;
  r.index = safeIdx;
  r.current = track;
  r.playing = true;
  $('#radioNowTitle').textContent = track.wr_subject;
  $('#radioNowArtist').textContent = `${track.wr_artist || '-'} · ${track.ca_name}`;
  $('#radioPlayBtn').textContent = '⏸';
  radioPlayVideo(track.wr_youtube_id);
  renderRadioQueue();
}

function toggleRadioPlay() {
  const r = state.radio;
  if (!r.current) { playRadioTrack(0, r.qTab); return; }
  const btn = $('#radioPlayBtn');
  if (r.playing) {
    r.playing = false;
    if (btn) btn.textContent = '▶';
    const p = r.player;
    if (p && r.playerReady && typeof p.pauseVideo === 'function') { try { p.pauseVideo(); } catch {} }
    else if (r.playerFallback) { const ifr = $('#radioIframe'); if (ifr) ifr.src = 'about:blank'; }
    return;
  }
  r.playing = true;
  if (btn) btn.textContent = '⏸';
  if (r.collapsed) expandRadioBar(); // 접힌 상태에서 ▶ → 먼저 펼쳐서 200×200 영상 노출 후 재생
  const p = r.player;
  const YT = window.YT;
  const pState = (p && r.playerReady && typeof p.getPlayerState === 'function') ? p.getPlayerState() : null;
  const pausedOrBuffering = YT && YT.PlayerState && (pState === YT.PlayerState.PAUSED || pState === YT.PlayerState.BUFFERING);
  if (p && r.playerReady && r.videoId === r.current.wr_youtube_id && pausedOrBuffering) {
    try { p.playVideo(); return; } catch {}
  }
  radioPlayVideo(r.current.wr_youtube_id);
}

function autoPlayFilteredQueue() {
  const r = state.radio;
  if (!r.open) return;
  // 시대·장르 필터는 차트 TOP·최신곡 목록에 적용된다(모음·즐겨찾기는 전체 목록)
  let qTab = (r.qTab === 'chart_top' || r.qTab === 'latest') ? r.qTab : 'chart_top';
  if (!(r.queues[qTab] || []).some((t) => validYtId(t.wr_youtube_id))) {
    qTab = qTab === 'chart_top' ? 'latest' : 'chart_top';
  }
  const list = r.queues[qTab] || [];
  if (!list.some((t) => validYtId(t.wr_youtube_id))) {
    toast('선택한 필터에 해당하는 곡이 없습니다.');
    return;
  }
  const idx = r.mode === 'shuffle' ? pickRandomIndexExcluding(list, null) : 0;
  if (idx >= 0) playRadioTrack(idx, qTab);
}

function autoPlayTabQueue(qTab) {
  const r = state.radio;
  if (!r.open) return;
  const list = r.queues[qTab] || [];
  if (!list.some((t) => validYtId(t.wr_youtube_id))) return; // 즐겨찾기 비어 있음 등
  const idx = r.mode === 'shuffle' ? pickRandomIndexExcluding(list, null) : 0;
  if (idx >= 0) playRadioTrack(idx, qTab);
}

const RADIO_TAB_LABELS = { chart_top: '차트 TOP', latest: '최신곡', mixes: '모음(1h+)', favorites: '즐겨찾기' };
const RADIO_TAB_ICONS = { chart_top: '📊', latest: '🆕', mixes: '🎧', favorites: '♥' };

function renderRadioDrawerState() {
  const panel = $('#radioQueuePanel');
  if (!panel) return;
  const open = Boolean(state.radio.drawerOpen);
  panel.classList.toggle('drawer-open', open);
  $('#radioPlayerBar')?.classList.toggle('drawer-open', open);
  document.querySelectorAll('.rd-tab').forEach((t) => t.classList.toggle('active', t.dataset.qtab === state.radio.qTab));
  document.querySelectorAll('.rm-tab').forEach((b) => {
    const active = open && b.dataset.mdrawer === state.radio.qTab;
    b.classList.toggle('active', active);
    b.setAttribute('aria-expanded', String(active));
  });
  const title = $('#radioDrawerTitle');
  if (title) {
    const n = (state.radio.queues[state.radio.qTab] || []).length;
    title.textContent = `${RADIO_TAB_ICONS[state.radio.qTab] || ''} ${RADIO_TAB_LABELS[state.radio.qTab] || ''} · ${n}곡`;
  }
  syncRadioHeight();
}

function renderRadioQueue() {
  const list = state.radio.queues[state.radio.qTab] || [];
  const ul = $('#radioQueueList');
  if (!list.length) {
    ul.innerHTML = `<li class="rd-item rd-empty">${state.radio.qTab === 'favorites' ? '로그인 후 즐겨찾기를 담아보세요.' : '표시할 곡이 없습니다.'}</li>`;
    renderRadioDrawerState();
    return;
  }
  ul.innerHTML = list.map((t, i) => {
    const meta = [t.wr_artist || '-', t.content_type === 'mix' && t.duration_min ? `${t.duration_min}분` : ''].filter(Boolean).join(' · ');
    return `<li class="rd-item ${state.radio.current?.wr_id === t.wr_id ? 'active' : ''}" data-qidx="${i}">` +
      `<span class="rd-num">${i + 1}</span>` +
      `<span class="rd-text"><span class="rd-title">${esc(t.wr_subject)}</span><span class="rd-artist">${esc(meta)}</span></span>` +
      `</li>`;
  }).join('');
  ul.querySelectorAll('[data-qidx]').forEach((li) => li.addEventListener('click', () => {
    playRadioTrack(Number(li.dataset.qidx), state.radio.qTab);
    if (state.radio.drawerOpen) { state.radio.drawerOpen = false; renderRadioDrawerState(); }
  }));
  renderRadioDrawerState();
}

// =====================================================================
// Home (2-Column Light Portal + Artist Marquee + Mixes Sidebar)
// =====================================================================

function marqueeShelfHtml(items) {
  if (!items || !items.length) return '<p>등록된 곡이 없습니다.</p>';
  const cards = items.map(songCardHtml).join('');
  return `<div class="marquee-viewport" tabindex="0"><div class="marquee-track">${cards}${cards}</div></div>`;
}

// =====================================================================
// v4.7: 오늘의 추천 명곡 — 일일 5곡 롤링 캐러셀
//   · 5초 자동 회전 / 호버·포커스·터치 시 일시정지 / ‹ › 화살표 · 5개 닷 / SPA 라우트 이동 시 타이머 정리
// =====================================================================
const HERO_ROTATE_MS = 5000;
let heroCarouselCleanup = null;

function cleanupHeroCarousel() {
  if (typeof heroCarouselCleanup === 'function') {
    try { heroCarouselCleanup(); } catch {}
  }
  heroCarouselCleanup = null;
}

function heroStorySnippet(h, max = 150) {
  const raw = String(h.story_text || h.wr_content || '').replace(/\s+/g, ' ').trim();
  return raw.length > max ? raw.slice(0, max).trimEnd() + '…' : raw;
}

function heroSlideHtml(h, i, total) {
  const story = heroStorySnippet(h, 150);
  const yt = validYtId(h.wr_youtube_id) ? ytThumb(h.wr_youtube_id) : '';
  const active = i === 0;
  return `<article class="hero-slide${active ? ' is-active' : ''}" aria-roledescription="slide" aria-label="${i + 1} / ${total}"${active ? '' : ' aria-hidden="true" inert'}>
    <div class="hero-copy">
      <div class="hero-kicker-row"><span class="hero-kicker">오늘의 추천 명곡</span><span class="hero-count">${i + 1} / ${total}</span></div>
      <h1 class="hero-title">${esc(h.wr_subject)}</h1>
      <div class="hero-artist">${esc(h.wr_artist)} · ${esc(h.ca_name)}</div>
      <p class="hero-story">${esc(story)}</p>
      <a class="btn-cta" href="/song/${h.wr_id}" data-link="/song/${h.wr_id}"${active ? '' : ' tabindex="-1"'}>▶ 바로 듣기 · 곡 이야기</a>
    </div>
    ${yt ? `<a class="hero-thumb-link" href="/song/${h.wr_id}" data-link="/song/${h.wr_id}"${active ? '' : ' tabindex="-1" aria-hidden="true"'}><img class="hero-thumb" src="${yt}" alt="${esc(h.wr_subject)}" ${i === 0 ? '' : 'loading="lazy" '}decoding="async" /></a>` : '<span></span>'}
  </article>`;
}

function heroCarouselHtml(heroes) {
  const total = heroes.length;
  if (total === 1) {
    const h = heroes[0];
    return `<section class="hero-banner">
      <div>
        <div class="hero-kicker">오늘의 추천 명곡</div>
        <h1>${esc(h.wr_subject)}</h1>
        <div class="hero-artist">${esc(h.wr_artist)} · ${esc(h.ca_name)}</div>
        <p class="hero-story">${esc(heroStorySnippet(h, 150))}</p>
        <a class="btn-cta" href="/song/${h.wr_id}" data-link="/song/${h.wr_id}">▶ 바로 듣기 · 곡 이야기</a>
      </div>
      ${validYtId(h.wr_youtube_id) ? `<a href="/song/${h.wr_id}" data-link="/song/${h.wr_id}"><img class="hero-thumb" src="${ytThumb(h.wr_youtube_id)}" alt="${esc(h.wr_subject)}" /></a>` : ''}
    </section>`;
  }
  const slides = heroes.map((h, i) => heroSlideHtml(h, i, total)).join('');
  const dots = heroes.map((h, i) => `<button type="button" class="hero-dot${i === 0 ? ' is-active' : ''}" data-hero-dot="${i}" role="tab" aria-selected="${i === 0 ? 'true' : 'false'}" aria-current="${i === 0 ? 'true' : 'false'}" aria-label="${i + 1}번째 추천곡: ${esc(h.wr_subject)}"></button>`).join('');
  return `<section class="hero-carousel" aria-roledescription="carousel" aria-label="오늘의 추천 명곡" tabindex="0" data-hero-index="0">
    <div class="hero-viewport">
      <div class="hero-track" style="transform: translateX(0%)">${slides}</div>
    </div>
    <div class="hero-controls">
      <button type="button" class="hero-arrow hero-arrow-prev" aria-label="이전 추천곡" title="이전 추천곡">‹</button>
      <div class="hero-dots" role="tablist" aria-label="추천곡 선택">${dots}</div>
      <button type="button" class="hero-arrow hero-arrow-next" aria-label="다음 추천곡" title="다음 추천곡">›</button>
    </div>
  </section>`;
}

function initHeroCarousel(total) {
  cleanupHeroCarousel();
  const carousel = root().querySelector('.hero-carousel');
  if (!carousel || total < 2) return;
  const track = carousel.querySelector('.hero-track');
  const slides = Array.from(carousel.querySelectorAll('.hero-slide'));
  const dots = Array.from(carousel.querySelectorAll('[data-hero-dot]'));
  const prevBtn = carousel.querySelector('.hero-arrow-prev');
  const nextBtn = carousel.querySelector('.hero-arrow-next');
  if (!track || slides.length < 2 || !prevBtn || !nextBtn) return;

  let index = 0;
  let timer = null;
  let touchResumeTimer = null;
  let touchStartX = 0;
  let touchStartY = 0;
  let swipedAt = 0;
  const pauses = new Set();

  const apply = (animate = true) => {
    if (!animate) track.style.transition = 'none';
    track.style.transform = `translateX(-${index * 100}%)`;
    if (!animate) { void track.offsetWidth; track.style.transition = ''; }
    slides.forEach((s, i) => {
      const active = i === index;
      s.classList.toggle('is-active', active);
      if (active) { s.removeAttribute('aria-hidden'); s.removeAttribute('inert'); } else { s.setAttribute('aria-hidden', 'true'); s.setAttribute('inert', ''); }
      s.querySelectorAll('a').forEach((a) => { if (active) a.removeAttribute('tabindex'); else a.setAttribute('tabindex', '-1'); });
    });
    dots.forEach((d, i) => {
      const active = i === index;
      d.classList.toggle('is-active', active);
      d.setAttribute('aria-selected', active ? 'true' : 'false');
      d.setAttribute('aria-current', active ? 'true' : 'false');
    });
    carousel.dataset.heroIndex = String(index);
  };

  const stopTimer = () => { if (timer) { clearInterval(timer); timer = null; } };
  const startTimer = () => {
    stopTimer();
    if (pauses.size > 0) return;
    timer = setInterval(() => {
      if (!carousel.isConnected) { cleanupHeroCarousel(); return; }
      go(index + 1);
    }, HERO_ROTATE_MS);
  };
  const go = (next) => {
    index = ((next % total) + total) % total;
    apply(true);
    if (pauses.size === 0) startTimer();
  };
  const setPause = (reason, on) => {
    if (on) pauses.add(reason); else pauses.delete(reason);
    if (pauses.size > 0) stopTimer(); else startTimer();
  };

  // 마우스가 있을 때만 호버 일시정지 (터치 탭으로 생기는 고정 :hover 무시)
  const onMouseEnter = (e) => { if (e.pointerType !== 'touch' && e.pointerType !== 'pen') setPause('hover', true); };
  const onMouseLeave = (e) => { if (e.pointerType !== 'touch' && e.pointerType !== 'pen') setPause('hover', false); };
  const onFocusIn = () => setPause('focus', true);
  const onFocusOut = (e) => { if (!carousel.contains(e.relatedTarget)) setPause('focus', false); };
  const onTouchStart = (e) => {
    const t = e.touches && e.touches[0];
    if (t) { touchStartX = t.clientX; touchStartY = t.clientY; }
    if (touchResumeTimer) { clearTimeout(touchResumeTimer); touchResumeTimer = null; }
    setPause('touch', true);
  };
  const onTouchEnd = (e) => {
    const t = e.changedTouches && e.changedTouches[0];
    if (t) {
      const dx = t.clientX - touchStartX;
      const dy = t.clientY - touchStartY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) { swipedAt = Date.now(); go(dx < 0 ? index + 1 : index - 1); }
    }
    if (touchResumeTimer) clearTimeout(touchResumeTimer);
    touchResumeTimer = setTimeout(() => { touchResumeTimer = null; setPause('touch', false); }, 800);
  };
  const onTouchCancel = () => {
    if (touchResumeTimer) clearTimeout(touchResumeTimer);
    touchResumeTimer = setTimeout(() => { touchResumeTimer = null; setPause('touch', false); }, 800);
  };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1); }
  };
  const onClickCapture = (e) => {
    if (Date.now() - swipedAt < 400 && e.target.closest && e.target.closest('a')) { e.preventDefault(); e.stopPropagation(); }
  };
  const onPrevClick = (e) => { go(index - 1); if (e.detail > 0) prevBtn.blur(); };
  const onNextClick = (e) => { go(index + 1); if (e.detail > 0) nextBtn.blur(); };
  const onDotClick = (i) => (e) => { go(i); if (e.detail > 0) dots[i].blur(); };
  const dotHandlers = dots.map((d, i) => onDotClick(i));
  const onVisibility = () => setPause('hidden', Boolean(document.hidden));

  carousel.addEventListener('pointerenter', onMouseEnter);
  carousel.addEventListener('pointerleave', onMouseLeave);
  carousel.addEventListener('focusin', onFocusIn);
  carousel.addEventListener('focusout', onFocusOut);
  carousel.addEventListener('touchstart', onTouchStart, { passive: true });
  carousel.addEventListener('touchend', onTouchEnd, { passive: true });
  carousel.addEventListener('touchcancel', onTouchCancel, { passive: true });
  carousel.addEventListener('keydown', onKeyDown);
  carousel.addEventListener('click', onClickCapture, true);
  prevBtn.addEventListener('click', onPrevClick);
  nextBtn.addEventListener('click', onNextClick);
  dots.forEach((d, i) => d.addEventListener('click', dotHandlers[i]));
  document.addEventListener('visibilitychange', onVisibility);

  heroCarouselCleanup = () => {
    stopTimer();
    if (touchResumeTimer) { clearTimeout(touchResumeTimer); touchResumeTimer = null; }
    carousel.removeEventListener('pointerenter', onMouseEnter);
    carousel.removeEventListener('pointerleave', onMouseLeave);
    carousel.removeEventListener('focusin', onFocusIn);
    carousel.removeEventListener('focusout', onFocusOut);
    carousel.removeEventListener('touchstart', onTouchStart);
    carousel.removeEventListener('touchend', onTouchEnd);
    carousel.removeEventListener('touchcancel', onTouchCancel);
    carousel.removeEventListener('keydown', onKeyDown);
    carousel.removeEventListener('click', onClickCapture, true);
    prevBtn.removeEventListener('click', onPrevClick);
    nextBtn.removeEventListener('click', onNextClick);
    dots.forEach((d, i) => d.removeEventListener('click', dotHandlers[i]));
    document.removeEventListener('visibilitychange', onVisibility);
  };

  apply(false);
  if (document.hidden) pauses.add('hidden');
  startTimer();
}

async function renderHome() {
  const data = await api('/api/home');
  const bn = await api('/api/banners').catch(() => ({}));
  const mainBanners = bn.main || [];
  const heroes = (Array.isArray(data.heroes) && data.heroes.length ? data.heroes : (data.hero ? [data.hero] : [])).slice(0, 5);
  const initKoBtns = KO_INITIALS.map((c) => `<a class="idx-btn" href="/artists?initial_ko=${encodeURIComponent(c)}" data-link="/artists?initial_ko=${encodeURIComponent(c)}">${c}</a>`).join('');
  const initEnBtns = EN_INITIALS.slice(0, 13).map((c) => `<a class="idx-btn" href="/artists?initial_en=${c}" data-link="/artists?initial_en=${c}">${c}</a>`).join('');
  const artistCircles = (data.artists || []).map((a) => `
    <a class="artist-circle" href="/artist/${esc(a.artist_slug)}" data-link="/artist/${esc(a.artist_slug)}">
      <img src="${esc(a.image_url)}" alt="${esc(a.name_ko)}" loading="lazy" />
      <div>${esc(a.name_ko)}</div><span>${esc(a.name_en)}</span>
    </a>`).join('');

  root().innerHTML = `
    <div class="portal-grid">
      <div class="portal-main">
        ${heroes.length ? heroCarouselHtml(heroes) : ''}
        ${mainBannerHtml(mainBanners)}

        <section class="panel">
          <div class="panel-head"><h2>인기 아티스트 (ㄱ~ㅎ · A~Z)</h2><a class="more-link" href="/artists" data-link="/artists">전체 아티스트 →</a></div>
          <div class="index-bar">${initKoBtns} ${initEnBtns}</div>
          <div class="artist-shelf" tabindex="0">
            <div class="artist-marquee-track">${artistCircles}${artistCircles}</div>
          </div>
        </section>

        <section class="panel"><div class="panel-head"><h2>지금 인기 있는 곡</h2><a class="more-link" href="/charts?tab=top200" data-link="/charts?tab=top200">차트 전체 →</a></div>${marqueeShelfHtml(data.shelves.popular)}</section>
        <section class="panel"><div class="panel-head"><h2>1970s ~ 1990s 레전드 명곡</h2><a class="more-link" href="/eras" data-link="/eras">시대관 →</a></div>${marqueeShelfHtml(data.shelves.retro)}</section>
        <section class="panel"><div class="panel-head"><h2>🎬 영화음악 · 명작 OST</h2><a class="more-link" href="/charts?tab=genre&filter=Soundtrack%20%2F%20Instrumental" data-link="/charts?tab=genre&filter=Soundtrack%20%2F%20Instrumental">더 보기 →</a></div>${marqueeShelfHtml(data.shelves.movie_ost)}</section>
        <section class="panel"><div class="panel-head"><h2>국가별 · 글로벌 명곡</h2><a class="more-link" href="/discover?tab=trending" data-link="/discover?tab=trending">발견 →</a></div>${marqueeShelfHtml(data.shelves.global)}</section>
        <section class="panel home-shop-banner"><div class="home-shop-inner"><div><h2>🎧 음악 장비 추천샵 · 🏪 OMP 마켓</h2><p>헤드폰 · 블루투스 스피커 · LP 턴테이블/CD · USB 마이크 8종(쿠팡 파트너스)과 <strong>중고 직거래 · 자작곡/BGM 마켓 · 신곡 홍보 슬롯</strong>을 한곳에서 만나보세요.</p></div><div class="home-market-links"><a class="btn btn-accent" href="/shop" data-link="/shop">🛒 장비샵 →</a><a class="btn" href="/market" data-link="/market">🎸 중고 직거래</a><a class="btn" href="/audio-market" data-link="/audio-market">🎵 자작곡/BGM 마켓</a><a class="btn" href="/promote" data-link="/promote">📣 신곡 홍보 신청</a></div></div></section>
      </div>

      <aside class="portal-side">
        <div class="panel">
          <div class="panel-head"><h2>실시간 랭킹</h2></div>
          <div class="rank-tabs">
            <button type="button" class="rank-tab ${state.rankTab === 'top10' ? 'active' : ''}" data-rtab="top10">TOP 10</button>
            <button type="button" class="rank-tab ${state.rankTab === 'latest' ? 'active' : ''}" data-rtab="latest">최신</button>
            <button type="button" class="rank-tab ${state.rankTab === 'comments' ? 'active' : ''}" data-rtab="comments">댓글</button>
          </div>
          <ul id="rankList" class="rank-list">${renderRankItems(data.ranking, state.rankTab)}</ul>
        </div>

        <div class="panel">
          <div class="panel-head"><h2>논스톱 모음 (1h+)</h2><a class="more-link" href="/discover?tab=mixes" data-link="/discover?tab=mixes">전체 →</a></div>
          <div id="homeMixList">
            ${(data.mixes || []).map((m, i) => `
              <div class="mix-item" data-mix-idx="${i}">
                <span class="mix-badge">${m.duration_min ? `${m.duration_min}m` : '1h+'}</span>
                <div class="mix-meta">
                  <div class="mix-title">${esc(m.wr_subject)}</div>
                  <div class="mix-sub">${esc(m.ca_name)} · 클릭 시 동라디오</div>
                </div>
              </div>`).join('') || '<p style="font-size:12.5px; color:var(--muted); margin:0;">등록된 모음이 없습니다.</p>'}
          </div>
        </div>

        <div class="panel">
          <div class="panel-head"><h2>매거진 · 게시판</h2></div>
          <ul class="rank-list">
            ${MAGAZINE_BOARDS.map((b) => `<li class="rank-item"><a class="rank-title" href="/board/${b.id}" data-link="/board/${b.id}">${esc(b.label)}</a></li>`).join('')}
          </ul>
          ${(data.magazine_latest || []).length ? `<div style="margin-top:10px; border-top:1px solid var(--border); padding-top:8px;"><div style="font-size:12px; font-weight:800; color:var(--muted); margin-bottom:4px;">최신 매거진 글</div>${data.magazine_latest.map((m) => `<a class="rank-item" style="border-bottom:none; padding:5px 4px;" href="/song/${m.wr_id}" data-link="/song/${m.wr_id}"><span class="rank-info"><span class="rank-title" style="font-weight:600;">${esc(m.wr_subject)}</span><span class="rank-sub">${esc(m.bo_table)} · ${String(m.created_at).slice(0, 10)}</span></span></a>`).join('')}</div>` : ''}
        </div>
      </aside>
    </div>`;

  root().querySelectorAll('[data-rtab]').forEach((btn) => btn.addEventListener('click', () => {
    state.rankTab = btn.dataset.rtab;
    root().querySelectorAll('[data-rtab]').forEach((b) => b.classList.toggle('active', b === btn));
    $('#rankList').innerHTML = renderRankItems(data.ranking, state.rankTab);
  }));
  root().querySelectorAll('[data-mix-idx]').forEach((el) => el.addEventListener('click', () => {
    const mix = data.mixes[Number(el.dataset.mixIdx)];
    openDongRadio(mix);
  }));
  initHeroCarousel(heroes.length);
  initMainBanner(mainBanners.length);
}

function renderRankItems(ranking, tab) {
  if (tab === 'latest') return (ranking.latest || []).map((p, i) => `<li class="rank-item"><span class="rank-num">${i + 1}</span><a class="rank-info" href="/song/${p.wr_id}" data-link="/song/${p.wr_id}"><span class="rank-title">${esc(p.wr_subject)}</span><span class="rank-sub">${esc(p.wr_artist || p.ca_name)}</span></a></li>`).join('');
  if (tab === 'comments') return (ranking.comments || []).map((c) => `<li class="rank-item"><a class="rank-info" href="/song/${c.wr_id}" data-link="/song/${c.wr_id}"><span class="rank-title">${esc(c.co_content)}</span><span class="rank-sub">${c.mb_id ? memberTriggerHtml({ mb_id: c.mb_id, mb_nick: c.mb_nick, mb_icon: c.mb_icon, mb_level: c.mb_level || 1 }, { as: 'span' }) : esc(c.mb_nick || '회원')} · ${esc(c.wr_subject)}</span></a></li>`).join('');
  return (ranking.top10 || []).map((p, i) => `<li class="rank-item"><span class="rank-num">${i + 1}</span><a class="rank-info" href="/song/${p.wr_id}" data-link="/song/${p.wr_id}"><span class="rank-title">${esc(p.wr_subject)}</span><span class="rank-sub">${esc(p.wr_artist)} · ${p.wr_hit}</span></a></li>`).join('');
}

// =====================================================================
// 5 Board Skins, Charts, Artists, Eras, Discovery (incl. Mixes), Song Detail
// =====================================================================

function renderBoardBySkin(skin, posts) {
  if (!posts.length) return '<p>등록된 글이 없습니다.</p>';
  if (skin === 'gallery') return `<div class="card-grid">${posts.map(songCardHtml).join('')}</div>`;
  if (skin === 'video') return `<div class="skin-video-grid">${posts.map((p) => `<a class="song-card" href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">${validYtId(p.wr_youtube_id) ? `<img src="${ytThumb(p.wr_youtube_id)}" alt="${esc(p.wr_subject)}" loading="lazy" />` : ''}<div class="song-card-body"><div class="song-card-title">▶ ${esc(p.wr_subject)}</div><div class="song-card-artist">${esc(p.wr_artist || p.ca_name)}</div></div></a>`).join('')}</div>`;
  if (skin === 'webzine') return `<div>${posts.map((p) => `<article class="skin-webzine-item">${validYtId(p.wr_youtube_id) ? `<img src="${ytThumb(p.wr_youtube_id)}" alt="${esc(p.wr_subject)}" loading="lazy" />` : `<div class="era-year-badge"><strong>${esc(p.ca_name.slice(0,2))}</strong><span>${esc(String(p.created_at).slice(0,10))}</span></div>`}<div><span class="pill">${esc(p.ca_name)}</span><h3 style="margin:6px 0"><a href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">${esc(p.wr_subject)}</a></h3><p style="margin:0; font-size:13.5px; color:var(--muted);">${esc((p.story_text || p.wr_content || '').slice(0, 140))}</p></div></article>`).join('')}</div>`;
  if (skin === 'timeline') return `<div class="skin-timeline">${posts.map((p) => `<div class="skin-timeline-item"><span class="pill">${esc(p.release_year || String(p.created_at).slice(0, 10))}</span><h3 style="margin:5px 0"><a href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">${esc(p.wr_subject)}</a></h3><p style="margin:0; font-size:13.5px; color:var(--muted);">${esc((p.story_text || p.wr_content || '').slice(0, 140))}</p></div>`).join('')}</div>`;
  // v4.8: 모바일(≤640px)에서는 .board-table 이 카드형 목록으로 바뀐다 — 셀마다 data-label 로 항목명 표시
  return `<div class="table-scroll"><table class="data-table board-table"><thead><tr><th>분류</th><th>제목</th><th>작성자</th><th>조회</th><th>등록일</th></tr></thead><tbody>${posts.map((p) => `<tr><td data-label="분류"><span class="pill">${esc(p.ca_name)}</span></td><td data-label="제목"><a href="/song/${p.wr_id}" data-link="/song/${p.wr_id}"><strong>${esc(p.wr_subject)}</strong></a></td><td data-label="작성자">${p.mb_id ? memberTriggerHtml({ mb_id: p.mb_id, mb_nick: p.mb_nick, mb_icon: p.mb_icon, mb_level: p.mb_level || 1 }) : esc(p.mb_nick || '에디터')}</td><td data-label="조회">${p.wr_hit}</td><td data-label="등록일">${String(p.created_at).slice(0, 10)}</td></tr>`).join('')}</tbody></table></div>`;
}

async function renderBoard(boTable) {
  const [{ boards }, postsRes] = await Promise.all([api('/api/boards'), api(`/api/posts?bo_table=${encodeURIComponent(boTable)}&limit=30`)]);
  const info = boards.find((b) => b.bo_table === boTable) || { bo_subject: boTable, bo_skin: 'list', bo_desc: '', bo_write_level: 10 };
  const canWrite = state.user && state.user.mb_level >= info.bo_write_level;
  root().innerHTML = `<div class="panel"><div class="panel-head"><h2>매거진 · ${esc(info.bo_subject)} <span class="pill">${esc(info.bo_skin || 'list')}</span></h2>${canWrite ? `<a class="btn btn-accent" href="/write?bo_table=${esc(boTable)}" data-link="/write?bo_table=${esc(boTable)}">+ 글 작성</a>` : ''}</div><div class="sub-tabs">${boards.filter((b) => b.bo_table !== 'music').map((b) => `<a class="tab-btn ${b.bo_table === boTable ? 'active' : ''}" href="/board/${esc(b.bo_table)}" data-link="/board/${esc(b.bo_table)}">${esc(b.bo_subject)}</a>`).join('')}</div><p style="color:var(--muted); margin-top:0;">${esc(info.bo_desc)}</p>${renderBoardBySkin(info.bo_skin || 'list', postsRes.posts || [])}</div>`;
}

async function renderCharts(params) {
  const tab = params.get('tab') || 'top200';
  const filter = params.get('filter') || '';
  const data = await api(`/api/charts?tab=${encodeURIComponent(tab)}&filter=${encodeURIComponent(filter)}`);
  // v4.8: 필터 없이 진입하면 API 가 첫 번째 칩을 기본 선택해 돌려준다(data.filter) — 칩 하이라이트·안내에 사용
  const activeFilter = filter || data.filter || '';
  root().innerHTML = `<div class="panel"><div class="panel-head"><h2>차트관</h2></div><div class="sub-tabs"><a class="tab-btn ${tab === 'top200' ? 'active' : ''}" href="/charts?tab=top200" data-link="/charts?tab=top200">TOP 200</a><a class="tab-btn ${tab === 'genre' ? 'active' : ''}" href="/charts?tab=genre&filter=${encodeURIComponent(data.genres[0]?.ca_name || '')}" data-link="/charts?tab=genre&filter=${encodeURIComponent(data.genres[0]?.ca_name || '')}">장르별</a><a class="tab-btn ${tab === 'era' ? 'active' : ''}" href="/charts?tab=era&filter=${encodeURIComponent(data.eras[0]?.era_decade || '')}" data-link="/charts?tab=era&filter=${encodeURIComponent(data.eras[0]?.era_decade || '')}">시대별</a><a class="tab-btn ${tab === 'mv' ? 'active' : ''}" href="/charts?tab=mv" data-link="/charts?tab=mv">뮤직비디오</a></div>${tab === 'genre' ? `<div class="tag-cloud">${data.genres.map((g) => `<a class="idx-btn ${activeFilter === g.ca_name ? 'active' : ''}" href="/charts?tab=genre&filter=${encodeURIComponent(g.ca_name)}" data-link="/charts?tab=genre&filter=${encodeURIComponent(g.ca_name)}">${esc(g.ca_name)} (${g.cnt})</a>`).join('')}</div>` : ''}${tab === 'era' ? `<div class="tag-cloud">${data.eras.map((e) => `<a class="idx-btn ${activeFilter === e.era_decade ? 'active' : ''}" href="/charts?tab=era&filter=${encodeURIComponent(e.era_decade)}" data-link="/charts?tab=era&filter=${encodeURIComponent(e.era_decade)}">${esc(e.era_decade)} (${e.cnt})</a>`).join('')}</div>` : ''}${tab === 'mv' ? `<p class="chart-note">공식 뮤직비디오(Official Video · MV · M/V) 제목으로 판별한 곡만 좋아요·조회·재생 순으로 모은 목록입니다. (${(data.items || []).length}곡)</p>` : ''}<div class="card-grid">${(data.items || []).map(songCardHtml).join('') || '<p>조건에 맞는 곡이 없습니다.</p>'}</div></div>`;
}

// =====================================================================
// v5.8: /artists 개편 — 24명 페이지네이션 · 실시간 이름 검색 · 전체/한국(KR)/해외 · 초성(ㄱ~ㅎ/A~Z) · 정렬(곡수순/이름순) · 📖 음악사전 배지
// =====================================================================
const ARTISTS_PAGE_SIZE = 24;
function artistCardHtml(a) {
  const img = a.image_url ? `<img src="${esc(a.image_url)}" alt="${esc(a.name_ko)}" loading="lazy" />` : '';
  const dictBadge = Number(a.has_encyclopedia) ? '<span class="dict-badge" title="OMP 음악사전 등재 아티스트">📖 음악사전</span>' : '';
  return `<a class="song-card artist-card" href="/artist/${esc(a.artist_slug)}" data-link="/artist/${esc(a.artist_slug)}">
    <div class="artist-card-thumb">${img}${dictBadge}</div>
    <div class="song-card-body">
      <div class="song-card-title">${esc(a.name_ko)}</div>
      <div class="song-card-artist">${esc(a.name_en || '')}${a.country ? ` · ${esc(a.country)}` : ''}</div>
      <div class="song-card-meta"><span>🎵 ${Number(a.song_count || 0)}곡</span><span>${a.country === 'KR' ? '한국' : '해외'}</span></div>
    </div>
  </a>`;
}

async function renderArtists(params) {
  const data = await api('/api/artists');
  const all = Array.isArray(data.artists) ? data.artists : [];
  const normRegion = (v) => (v === 'kr' || v === 'KR' ? 'kr' : (v === 'global' ? 'global' : 'all'));
  const st = {
    q: params.get('q') || '',
    region: normRegion(params.get('region') || (params.get('country') === 'KR' ? 'kr' : '')),
    initial_ko: params.get('initial_ko') || '',
    initial_en: (params.get('initial_en') || '').toUpperCase(),
    sort: params.get('sort') === 'name' ? 'name' : 'songs',
    page: Math.max(1, Number(params.get('page') || 1) || 1),
  };
  if (st.initial_ko && st.initial_en) st.initial_en = '';
  const koreanCount = all.filter((a) => a.country === 'KR').length;
  const dictCount = all.filter((a) => Number(a.has_encyclopedia)).length;

  root().innerHTML = `<div class="panel artists-panel">
    <div class="panel-head"><h2>글로벌 아티스트 디렉토리</h2><span class="artists-total">전체 <strong>${all.length}</strong>명 · 한국 ${koreanCount}명 · 📖 음악사전 ${dictCount}명</span></div>
    <p class="artists-lead">이름으로 실시간 검색하고, 국가·초성으로 거르고, 곡수순·이름순으로 정렬하세요. <span class="dict-legend">📖 음악사전</span> 배지가 있는 아티스트는 OMP 음악사전 프로필·앨범·수록곡이 열립니다.</p>
    <div class="artists-controls">
      <div class="artists-search-row">
        <div class="artists-search-box">
          <span class="artists-search-icon" aria-hidden="true">🔍</span>
          <input type="search" id="artistSearchInput" placeholder="아티스트 이름 검색 — 한글 · 영문 (예: 방탄, BTS, 비비)" aria-label="아티스트 이름 검색" value="${esc(st.q)}" autocomplete="off" />
        </div>
        <label class="artists-sort"><span>정렬</span><select id="artistSortSelect" aria-label="정렬"><option value="songs" ${st.sort === 'songs' ? 'selected' : ''}>곡수순</option><option value="name" ${st.sort === 'name' ? 'selected' : ''}>이름순</option></select></label>
      </div>
      <div class="artists-filter-row" role="group" aria-label="국가 필터">
        <button type="button" class="idx-btn artists-region-btn" data-region="all">전체</button>
        <button type="button" class="idx-btn artists-region-btn" data-region="kr">한국(KR)</button>
        <button type="button" class="idx-btn artists-region-btn" data-region="global">해외</button>
      </div>
      <div class="artists-initial-rows">
        <div class="artists-initial-row" role="group" aria-label="한글 초성 필터"><span class="artists-initial-label">한글 초성</span><button type="button" class="idx-btn artists-initial-btn" data-initial-ko="">전체</button>${KO_INITIALS.map((c) => `<button type="button" class="idx-btn artists-initial-btn" data-initial-ko="${c}">${c}</button>`).join('')}</div>
        <div class="artists-initial-row" role="group" aria-label="영문 초성 필터"><span class="artists-initial-label">A–Z</span><button type="button" class="idx-btn artists-initial-btn" data-initial-en="">전체</button>${EN_INITIALS.map((c) => `<button type="button" class="idx-btn artists-initial-btn" data-initial-en="${c}">${c}</button>`).join('')}</div>
      </div>
    </div>
    <div class="artists-result-line"><span id="artistsResultInfo"></span><button type="button" class="artists-reset-btn hidden" id="artistsResetBtn">필터 초기화</button></div>
    <div class="card-grid artists-grid" id="artistsGrid"></div>
    <nav class="pagination artists-pagination" id="artistsPagination" aria-label="아티스트 페이지"></nav>
  </div>`;

  const panel = root().querySelector('.artists-panel');
  const input = root().querySelector('#artistSearchInput');
  const sortSel = root().querySelector('#artistSortSelect');
  const normName = (x) => String(x || '').toLowerCase().replace(/\s+/g, '');
  const sortName = (a) => String(a.name_ko || a.name_en || '').trim();

  function compute() {
    const q = normName(st.q.trim());
    const base = q ? all.filter((a) => [a.name_ko, a.name_en, a.name_local].some((n) => normName(n).includes(q))) : all;
    const isKr = (a) => a.country === 'KR';
    const countRegion = (r) => (r === 'all' ? base.length : base.filter((a) => (r === 'kr') === isKr(a)).length);
    const inRegion = st.region === 'all' ? base : base.filter((a) => (st.region === 'kr') === isKr(a));
    const countKo = (c) => inRegion.filter((a) => a.initial_ko === c).length;
    const countEn = (c) => inRegion.filter((a) => String(a.initial_en || '').toUpperCase() === c).length;
    const filtered = inRegion.filter((a) => (!st.initial_ko || a.initial_ko === st.initial_ko) && (!st.initial_en || String(a.initial_en || '').toUpperCase() === st.initial_en));
    filtered.sort((a, b) => {
      if (st.sort === 'name') return sortName(a).localeCompare(sortName(b), 'ko') || String(a.name_en || '').localeCompare(String(b.name_en || ''), 'en') || Number(a.wr_id || 0) - Number(b.wr_id || 0);
      return (Number(b.song_count || 0) - Number(a.song_count || 0)) || (Number(b.popularity || 0) - Number(a.popularity || 0)) || sortName(a).localeCompare(sortName(b), 'ko');
    });
    return { filtered, countRegion, countKo, countEn };
  }
  function pageNumbers(cur, totalPages) {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const set = new Set([1, totalPages, cur - 1, cur, cur + 1, cur - 2, cur + 2]);
    const pages = [...set].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
    const out = [];
    let prev = 0;
    for (const p of pages) {
      if (p - prev > 1) out.push('…');
      out.push(p);
      prev = p;
    }
    return out;
  }
  function syncUrl() {
    const p = new URLSearchParams();
    if (st.q.trim()) p.set('q', st.q.trim());
    if (st.region !== 'all') p.set('region', st.region);
    if (st.initial_ko) p.set('initial_ko', st.initial_ko);
    if (st.initial_en) p.set('initial_en', st.initial_en);
    if (st.sort !== 'songs') p.set('sort', st.sort);
    if (st.page > 1) p.set('page', String(st.page));
    const qs = p.toString();
    try { history.replaceState(null, '', '/artists' + (qs ? `?${qs}` : '')); } catch {}
  }
  function apply() {
    const { filtered, countRegion, countKo, countEn } = compute();
    const totalPages = Math.max(1, Math.ceil(filtered.length / ARTISTS_PAGE_SIZE));
    if (st.page > totalPages) st.page = totalPages;
    if (st.page < 1) st.page = 1;
    const start = (st.page - 1) * ARTISTS_PAGE_SIZE;
    const pageItems = filtered.slice(start, start + ARTISTS_PAGE_SIZE);
    const regionLabel = { all: '전체', kr: '한국(KR)', global: '해외' };
    panel.querySelectorAll('.artists-region-btn').forEach((b) => {
      const r = b.dataset.region;
      b.textContent = `${regionLabel[r]} (${countRegion(r)})`;
      b.classList.toggle('active', r === st.region);
    });
    panel.querySelectorAll('.artists-initial-btn').forEach((b) => {
      if (b.dataset.initialKo !== undefined) {
        const c = b.dataset.initialKo;
        if (!c) { b.classList.toggle('active', !st.initial_ko && !st.initial_en); return; }
        const n = countKo(c);
        b.disabled = n === 0;
        b.classList.toggle('is-empty', n === 0);
        b.classList.toggle('active', st.initial_ko === c);
        b.title = `한글 초성 ${c} · ${n}명`;
      } else {
        const c = b.dataset.initialEn;
        if (!c) { b.classList.toggle('active', !st.initial_ko && !st.initial_en); return; }
        const n = countEn(c);
        b.disabled = n === 0;
        b.classList.toggle('is-empty', n === 0);
        b.classList.toggle('active', st.initial_en === c);
        b.title = `영문 초성 ${c} · ${n}명`;
      }
    });
    root().querySelector('#artistsGrid').innerHTML = pageItems.map(artistCardHtml).join('') || '<p class="artists-empty">조건에 맞는 아티스트가 없습니다. 검색어나 필터를 바꿔 보세요.</p>';
    root().querySelector('#artistsResultInfo').textContent = filtered.length
      ? `총 ${filtered.length}명 · ${st.page} / ${totalPages} 페이지${st.q.trim() ? ` · 검색어 “${st.q.trim()}”` : ''}`
      : '검색 결과 0명';
    const nav = root().querySelector('#artistsPagination');
    if (totalPages <= 1) {
      nav.innerHTML = '';
    } else {
      const nums = pageNumbers(st.page, totalPages).map((x) => (x === '…' ? '<span class="page-ellipsis" aria-hidden="true">…</span>' : `<button type="button" class="page-btn ${x === st.page ? 'active' : ''}" data-page="${x}" aria-label="${x} 페이지"${x === st.page ? ' aria-current="page"' : ''}>${x}</button>`)).join('');
      nav.innerHTML = `<button type="button" class="page-btn page-nav" data-page="${st.page - 1}" ${st.page <= 1 ? 'disabled' : ''} aria-label="이전 페이지">‹ 이전</button>${nums}<button type="button" class="page-btn page-nav" data-page="${st.page + 1}" ${st.page >= totalPages ? 'disabled' : ''} aria-label="다음 페이지">다음 ›</button>`;
    }
    const hasFilter = Boolean(st.q.trim() || st.region !== 'all' || st.initial_ko || st.initial_en);
    root().querySelector('#artistsResetBtn').classList.toggle('hidden', !hasFilter);
    syncUrl();
  }
  input.addEventListener('input', () => { st.q = input.value; st.page = 1; apply(); });
  sortSel.addEventListener('change', () => { st.sort = sortSel.value === 'name' ? 'name' : 'songs'; st.page = 1; apply(); });
  panel.addEventListener('click', (e) => {
    const rb = e.target.closest('.artists-region-btn');
    if (rb) { st.region = rb.dataset.region; st.page = 1; apply(); return; }
    const ib = e.target.closest('.artists-initial-btn');
    if (ib) {
      const ko = ib.dataset.initialKo;
      if (ko !== undefined) {
        if (!ko) { st.initial_ko = ''; st.initial_en = ''; } else { st.initial_ko = st.initial_ko === ko ? '' : ko; st.initial_en = ''; }
      } else {
        const en = ib.dataset.initialEn || '';
        if (!en) { st.initial_ko = ''; st.initial_en = ''; } else { st.initial_en = st.initial_en === en ? '' : en; st.initial_ko = ''; }
      }
      st.page = 1; apply(); return;
    }
    const pb = e.target.closest('.page-btn');
    if (pb && !pb.disabled) {
      st.page = Number(pb.dataset.page || 1);
      apply();
      try { panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch {}
      return;
    }
    if (e.target.closest('#artistsResetBtn')) {
      st.q = ''; st.region = 'all'; st.initial_ko = ''; st.initial_en = ''; st.sort = 'songs'; st.page = 1;
      input.value = ''; sortSel.value = 'songs';
      apply();
    }
  });
  apply();
}

// =====================================================================
// v5.8: /korea 한국관 — D1 데이터 기반 자동 큐레이션 (연대별 · 장르 탭 · 대표 한국 아티스트 · 대표 곡)
// =====================================================================
const KOREA_GENRE_LABEL = { kpop: 'K-Pop', gayo: '가요', ballad: '발라드', trot: '트로트', indie: '인디·록', ost: 'OST·연주', hiphop: '힙합' };
const KOREA_PAGE_STEP = 24;
function koreaSongCardHtml(p) {
  const gl = (p.k_genres || []).slice(0, 2).map((k) => KOREA_GENRE_LABEL[k] || k).join(' · ');
  const eraLabel = p.release_year ? String(p.release_year) : (p.k_era || '');
  return `<a class="song-card korea-song-card" href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">
    ${validYtId(p.wr_youtube_id) ? `<img src="${ytThumb(p.wr_youtube_id)}" alt="${esc(p.wr_subject)}" loading="lazy" />` : ''}
    <div class="song-card-body">
      <div class="song-card-title">${esc(p.wr_subject)}</div>
      <div class="song-card-artist">${esc(p.wr_artist || '-')}</div>
      <div class="song-card-meta"><span>${esc(gl || p.ca_name || '')}</span><span>${esc(eraLabel)}</span></div>
    </div>
  </a>`;
}

async function renderKorea(params) {
  const eraParam = params.get('era') || 'all';
  const genreParam = params.get('genre') || 'all';
  const data = await api(`/api/korea?era=${encodeURIComponent(eraParam)}&genre=${encodeURIComponent(genreParam)}`);
  const eras = data.eras || [];
  const genres = data.genres || [];
  const activeEra = data.era || 'all';
  const activeGenre = data.genre || 'all';
  const st = data.stats || {};
  const items = Array.isArray(data.items) ? data.items : [];
  const hrefFor = (era, genre) => {
    const p = new URLSearchParams();
    if (era && era !== 'all') p.set('era', era);
    if (genre && genre !== 'all') p.set('genre', genre);
    const qs = p.toString();
    return `/korea${qs ? `?${qs}` : ''}`;
  };
  const eraTabs = eras.map((e) => `<a class="tab-btn ${e.key === activeEra ? 'active' : ''}" href="${hrefFor(e.key, activeGenre)}" data-link="${hrefFor(e.key, activeGenre)}" data-korea-era="${esc(e.key)}">${esc(e.label)} <span class="tab-cnt">${e.cnt}</span></a>`).join('');
  const genreTabs = genres.map((g) => `<a class="tab-btn ${g.key === activeGenre ? 'active' : ''}" href="${hrefFor(activeEra, g.key)}" data-link="${hrefFor(activeEra, g.key)}" data-korea-genre="${esc(g.key)}">${esc(g.label)} <span class="tab-cnt">${g.cnt}</span></a>`).join('');
  const artistCards = (data.artists || []).map((a) => `
    <a class="korea-artist-card" href="/artist/${esc(a.artist_slug)}" data-link="/artist/${esc(a.artist_slug)}">
      <span class="korea-artist-avatar">${a.image_url ? `<img src="${esc(a.image_url)}" alt="${esc(a.name_ko)}" loading="lazy" />` : ''}${Number(a.has_encyclopedia) ? '<span class="dict-badge dict-badge-sm" title="OMP 음악사전 등재">📖</span>' : ''}</span>
      <span class="korea-artist-name">${esc(a.name_ko)}</span>
      <span class="korea-artist-sub">${esc(a.name_en || '')}</span>
      <span class="korea-artist-meta">${Number(a.song_count || 0)}곡${Number(a.has_encyclopedia) ? ' · 📖 음악사전' : ''}</span>
    </a>`).join('');

  root().innerHTML = `
    <section class="korea-hero" aria-labelledby="koreaHeroTitle">
      <div class="korea-hero-kicker">KOREA PAVILION · 한국 음악 한자리</div>
      <h1 id="koreaHeroTitle">한국관</h1>
      <p class="korea-hero-lead">K-Pop부터 1970-80년대 가요, 90년대 발라드, 트로트, 인디·록, OST·연주까지 — OMP에 등록된 한국 곡과 한국 아티스트를 연대별·장르별로 자동 큐레이션한 한국 음악 전용 관입니다.</p>
      <div class="korea-stats">
        <span class="korea-stat"><strong>${Number(st.songs || 0)}</strong>한국 곡</span>
        <span class="korea-stat"><strong>${Number(st.artists || 0)}</strong>한국 아티스트</span>
        <span class="korea-stat"><strong>${Number(st.encyclopedia_artists || 0)}</strong>음악사전</span>
        <a class="korea-stat-link" href="/artists?region=kr" data-link="/artists?region=kr">한국 아티스트 전체 →</a>
      </div>
    </section>
    <section class="panel korea-artists-panel">
      <div class="panel-head"><h2>대표 한국 아티스트</h2><a class="more-link" href="/artists?region=kr" data-link="/artists?region=kr">한국 아티스트 전체 →</a></div>
      <div class="korea-artists-grid">${artistCards || '<p class="muted">등록된 한국 아티스트가 없습니다.</p>'}</div>
    </section>
    <section class="panel korea-songs-panel">
      <div class="panel-head"><h2>한국 곡 둘러보기</h2><span class="korea-result-count" id="koreaResultCount">${items.length}곡</span></div>
      <div class="korea-filter-block"><div class="korea-filter-label">연대별</div><div class="sub-tabs korea-tabs">${eraTabs}</div></div>
      <div class="korea-filter-block"><div class="korea-filter-label">장르</div><div class="sub-tabs korea-tabs">${genreTabs}</div></div>
      <p class="chart-note korea-note">※ 장르는 곡의 장르(ca_name)·태그로 자동 분류해 한 곡이 여러 장르 탭에 걸칠 수 있습니다.${Number(st.unknown_era || 0) ? ` 연대가 표기되지 않은 ${Number(st.unknown_era)}곡은 ‘전체’에서만 보입니다.` : ''}</p>
      <div class="card-grid korea-song-grid" id="koreaSongGrid">${items.slice(0, KOREA_PAGE_STEP).map(koreaSongCardHtml).join('') || '<p>조건에 맞는 한국 곡이 없습니다.</p>'}</div>
      <div class="korea-more-wrap"><button type="button" class="btn btn-accent korea-more-btn ${items.length > KOREA_PAGE_STEP ? '' : 'hidden'}" id="koreaMoreBtn">더 보기 (+${KOREA_PAGE_STEP}곡)</button></div>
    </section>`;
  let shown = KOREA_PAGE_STEP;
  const moreBtn = root().querySelector('#koreaMoreBtn');
  if (moreBtn) {
    moreBtn.addEventListener('click', () => {
      shown += KOREA_PAGE_STEP;
      const grid = root().querySelector('#koreaSongGrid');
      if (grid) grid.innerHTML = items.slice(0, shown).map(koreaSongCardHtml).join('');
      const left = items.length - shown;
      moreBtn.textContent = left > 0 ? `더 보기 (+${KOREA_PAGE_STEP}곡)` : '모두 표시';
      if (left <= 0) moreBtn.classList.add('hidden');
      const cnt = root().querySelector('#koreaResultCount');
      if (cnt) cnt.textContent = `${Math.min(shown, items.length)} / ${items.length}곡`;
    });
  }
}
const ALBUM_TYPE_LABELS = { album: '정규 앨범', ep: '미니 앨범', single: '싱글', compilation: '컴필레이션', live: '라이브', repackage: '리패키지', ost: 'OST' };
function albumTypeLabel(type) {
  const k = String(type || '').trim();
  if (!k) return '';
  return ALBUM_TYPE_LABELS[k.toLowerCase()] || k;
}
function dictValueHtml(v) {
  const one = (x) => {
    if (x && typeof x === 'object') {
      const text = esc(String(x.text || x.label || x.href || ''));
      const href = String(x.href || x.url || '');
      if (/^https?:\/\//i.test(href)) return `<a class="dict-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
      return text;
    }
    return esc(String(x ?? ''));
  };
  if (Array.isArray(v)) return v.filter((x) => x !== null && x !== undefined && (typeof x === 'object' || String(x).trim() !== '')).map(one).join('<span class="dict-sep">·</span>');
  return one(v);
}
function dictSectionParagraphs(body) {
  if (Array.isArray(body)) return body.map((p) => String(p ?? '').trim()).filter(Boolean);
  return String(body || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
}

async function renderArtistDetail(slug) {
  const data = await api(`/api/artists/${encodeURIComponent(slug)}`);
  const a = data.artist;
  const songs = Array.isArray(data.songs) ? data.songs : [];
  // v5.6: 음악사전(기본 정보 표·목차·본문 섹션) + 디스코그래피(앨범별 작품 목록)
  //   · v5.5 artist_upcoming_tracks 는 서버에서 discography 로 합쳐서 내려온다('수집 예정' 문구 제거)
  const enc = data.encyclopedia || null;
  const disc = data.discography || { albums: [] };
  const albums = Array.isArray(disc.albums) ? disc.albums : [];
  const hasDict = !!(enc && ((enc.profile_table || []).length || (enc.bio_sections || []).length));
  const albumCount = albums.length;
  const trackCount = albums.reduce((n, al) => n + ((al.tracks || []).length), 0);
  const linkedCount = Number(disc.linked_count || 0);

  // ── 1) 음악사전 프로필 (기본 정보 표 + 목차 + 접기/펼치기 섹션) ──
  let dictHtml = '';
  if (hasDict) {
    const rows = (enc.profile_table || []).map((r) => `<tr><th scope="row">${esc(r.label || '')}</th><td>${dictValueHtml(r.value)}</td></tr>`).join('');
    const secs = enc.bio_sections || [];
    const tocHtml = secs.map((s, i) => `<li><a href="#dict-sec-${i + 1}" data-dict-jump="dict-sec-${i + 1}"><span class="dict-toc-no">${i + 1}.</span> ${esc(s.heading || s.title || '')}</a></li>`).join('');
    const secHtml = secs.map((s, i) => {
      const paras = dictSectionParagraphs(s.body);
      return `<details class="dict-sec" id="dict-sec-${i + 1}" open><summary><span class="dict-sec-no">${i + 1}.</span> ${esc(s.heading || s.title || '')}</summary><div class="dict-sec-body">${paras.map((p) => `<p>${esc(p)}</p>`).join('')}</div></details>`;
    }).join('');
    const updated = enc.updated_at ? String(enc.updated_at).slice(0, 10) : '';
    dictHtml = `<section class="dict-panel" id="artistDictionary" aria-labelledby="dictTitle">
      <div class="dict-head"><h2 id="dictTitle">음악사전 프로필</h2>${updated ? `<span class="dict-updated">최종 정리 ${esc(updated)}</span>` : ''}</div>
      ${rows ? `<table class="dict-table"><tbody>${rows}</tbody></table>` : ''}
      ${secs.length ? `<nav class="dict-toc" aria-label="목차"><div class="dict-toc-head"><h3>목차</h3><button type="button" class="btn dict-toggle-all" id="btnDictToggleAll" aria-expanded="true">전체 접기</button></div><ol>${tocHtml}</ol></nav><div class="dict-sections">${secHtml}</div>` : ''}
      ${enc.source_note ? `<p class="dict-source">${esc(enc.source_note)}</p>` : ''}
    </section>`;
  }

  // ── 2) 작품 · 앨범 (디스코그래피) ──
  const albumCards = albums.map((al) => {
    const kind = al.album_seq || albumTypeLabel(al.type);
    const meta = [al.release_year ? String(al.release_year) : '', kind, al.label || ''].filter(Boolean).join(' · ');
    const tracks = (al.tracks || []).map((t) => {
      const link = (t.linked && t.wr_id)
        ? `<a class="album-track-link" href="/song/${t.wr_id}" data-link="/song/${t.wr_id}" aria-label="${esc(t.title)} 감상하기">▶ 감상</a>`
        : '<span class="album-track-soon">영상 준비 중</span>';
      return `<li class="album-track${t.linked ? ' is-linked' : ''}"><span class="album-track-no">${esc(String(t.track_no ?? ''))}</span><span class="album-track-main"><span class="album-track-title">${esc(t.title)}</span>${t.note ? `<span class="album-track-note">${esc(t.note)}</span>` : ''}</span>${link}</li>`;
    }).join('');
    return `<article class="album-card"><div class="album-head"><h4 class="album-name">${esc(al.album || '앨범')}</h4>${meta ? `<span class="album-meta">${esc(meta)}</span>` : ''}</div>${al.description ? `<p class="album-desc">${esc(al.description)}</p>` : ''}<ol class="album-tracks">${tracks}</ol></article>`;
  }).join('');
  const discTitle = disc.has_encyclopedia ? '디스코그래피' : '대표 앨범 · 수록곡';
  const albumsInner = albums.length ? `<div class="disc-head"><h3 class="disc-title">${discTitle}</h3><span class="disc-count">${albumCount}앨범 · ${trackCount}곡${linkedCount ? ` · 감상 가능 ${linkedCount}곡` : ''}</span></div>
    <p class="disc-note">앨범별 수록곡 목록입니다. <strong>▶ 감상</strong>이 붙은 곡은 omp.kr에 등록된 영상으로 바로 이동하며, 새 영상이 등록되면 자동으로 연결됩니다.</p>
    <div class="album-list">${albumCards}</div>` : '<p class="disc-empty">등록된 앨범 정보가 아직 없습니다.</p>';

  // ── 2-1) v5.7: 히어로 요약글(음악사전 개요 첫 문단) + 핵심 칩 2~3개 — 한 줄 소개 아래 남는 공간을 은은하게 채운다 ──
  let heroSummary = '';
  let heroChips = [];
  if (hasDict) {
    const secsH = enc.bio_sections || [];
    const firstParas = secsH.length ? dictSectionParagraphs(secsH[0].body) : [];
    heroSummary = firstParas.length ? firstParas[0] : '';
    if (heroSummary.length > 180) heroSummary = heroSummary.slice(0, 178).replace(/\s+\S*$/, '') + '…';
    const prof = enc.profile_table || [];
    const pickRow = (re) => prof.find((r) => re.test(String(r.label || '')));
    heroChips = [pickRow(/^출생/), pickRow(/^국적/), pickRow(/^활동/)].filter(Boolean).slice(0, 3).map((r) => {
      const label = String(r.label || '').split('·')[0].trim();
      const rawVal = Array.isArray(r.value ?? '') ? r.value.map((x) => (x && typeof x === 'object') ? (x.text || x.label || '') : String(x)).join(' · ') : String(r.value ?? '');
      let v = rawVal.split('—')[0].trim();
      if (/^출생/.test(label)) v = v.split(',')[0].trim();
      else if (/^국적/.test(label)) v = v.split('·')[0].trim();
      else v = v.replace(/\([^()]*\)/g, '').trim();
      return { label, value: v.slice(0, 30) };
    }).filter((c) => c.value);
  }

  // ── 3) 탭: 대표곡(영상) [기본] · 프로필 [음악사전] · 작품 · 앨범 [디스코그래피] ──
  const hasAlbums = albums.length > 0;
  const hasProfile = hasDict;
  const hasTabs = hasAlbums || hasProfile;
  const hashTab = location.hash === '#albums' ? 'albums' : (location.hash === '#profile' ? 'profile' : '');
  const initialTab = hasTabs && ((hashTab === 'albums' && hasAlbums) || (hashTab === 'profile' && hasProfile)) ? hashTab : 'songs';
  const songsInner = songs.length ? `<div class="card-grid">${songs.map(songCardHtml).join('')}</div>` : '<p class="disc-empty">아직 등록된 대표곡 영상이 없습니다.</p>';
  const tabPanelName = (name) => (name === 'songs' ? 'Songs' : name === 'profile' ? 'Profile' : 'Albums');
  const tabBtn = (name, id, label, countText) => `<button type="button" role="tab" id="${id}" class="artist-tab${initialTab === name ? ' is-active' : ''}" aria-selected="${initialTab === name ? 'true' : 'false'}" aria-controls="tabPanel${tabPanelName(name)}" tabindex="${initialTab === name ? '0' : '-1'}">${label}${countText ? ` <span class="artist-tab-count">${countText}</span>` : ''}</button>`;
  const songsPanel = hasTabs
    ? `<div id="tabPanelSongs" class="artist-tab-panel" role="tabpanel" aria-labelledby="tabBtnSongs"${initialTab !== 'songs' ? ' hidden' : ''}>${songsInner}</div>`
    : songsInner;
  const profilePanel = hasProfile ? `<div id="tabPanelProfile" class="artist-tab-panel" role="tabpanel" aria-labelledby="tabBtnProfile"${initialTab !== 'profile' ? ' hidden' : ''}>${dictHtml}</div>` : '';
  const albumsPanel = hasAlbums ? `<div id="tabPanelAlbums" class="artist-tab-panel" role="tabpanel" aria-labelledby="tabBtnAlbums"${initialTab !== 'albums' ? ' hidden' : ''}>${albumsInner}</div>` : '';
  const tabsBar = hasTabs
    ? `<div class="artist-tabs" role="tablist" aria-label="아티스트 콘텐츠 보기">${tabBtn('songs', 'tabBtnSongs', '대표곡 (영상)', String(songs.length))}${hasProfile ? tabBtn('profile', 'tabBtnProfile', '프로필', '') : ''}${hasAlbums ? tabBtn('albums', 'tabBtnAlbums', '작품 · 앨범', `${albumCount}앨범 · ${trackCount}곡`) : ''}</div>`
    : `<div class="panel-head"><h2>대표곡 (${songs.length})</h2></div>`;

  root().innerHTML = `<div class="panel artist-hero-panel"><div class="hero-banner"><div><div class="hero-kicker">${esc(a.continent)} · ${esc(a.country)}</div><div class="hero-title-row"><h1>${esc(a.name_ko)}</h1>${hasAlbums ? `<button type="button" id="btnOpenAlbums" class="artist-album-btn" aria-controls="tabPanelAlbums" aria-expanded="${initialTab === 'albums' ? 'true' : 'false'}"><span aria-hidden="true">♪</span> 작품 · 앨범</button>` : ''}</div><div class="hero-artist">${esc(a.name_en)}</div><p class="hero-story">${esc(a.bio)}</p>${heroSummary ? `<p class="hero-summary">${esc(heroSummary)}</p>` : ''}${heroChips.length ? `<div class="hero-facts">${heroChips.map((c) => `<span class="hero-fact"><b>${esc(c.label)}</b> ${esc(c.value)}</span>`).join('')}</div>` : ''}</div><img class="hero-thumb" src="${esc(a.image_url)}" alt="${esc(a.name_ko)}" /></div></div>
    <section class="panel artist-tabs-panel" id="artistTabs" aria-label="아티스트 작품">
      ${tabsBar}
      ${songsPanel}
      ${profilePanel}
      ${albumsPanel}
    </section>`;

  // 탭 전환 (대표곡 기본 · 프로필 · 작품·앨범) — URL 해시 #profile / #albums
  const tabMap = {
    songs: { btn: $('#tabBtnSongs'), panel: $('#tabPanelSongs') },
    profile: { btn: $('#tabBtnProfile'), panel: $('#tabPanelProfile') },
    albums: { btn: $('#tabBtnAlbums'), panel: $('#tabPanelAlbums') },
  };
  const tabOrder = ['songs', 'profile', 'albums'].filter((k) => tabMap[k].btn && tabMap[k].panel);
  const setTab = (name, opts = {}) => {
    const target = tabMap[name];
    if (!target || !target.btn || !target.panel) return;
    Object.keys(tabMap).forEach((k) => {
      const t = tabMap[k]; if (!t.btn || !t.panel) return;
      const on = k === name;
      t.btn.classList.toggle('is-active', on);
      t.btn.setAttribute('aria-selected', on ? 'true' : 'false');
      t.btn.tabIndex = on ? 0 : -1;
      t.panel.hidden = !on;
    });
    const ob = $('#btnOpenAlbums');
    if (ob) ob.setAttribute('aria-expanded', name === 'albums' ? 'true' : 'false');
    if (opts.hash !== false) { try { history.replaceState(null, '', location.pathname + location.search + (name === 'albums' ? '#albums' : name === 'profile' ? '#profile' : '')); } catch (e) {} }
  };
  if (tabOrder.length > 1) {
    tabOrder.forEach((k) => tabMap[k].btn.addEventListener('click', () => setTab(k)));
    tabOrder.forEach((k) => tabMap[k].btn.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const i = tabOrder.indexOf(k);
      const next = tabOrder[(i + (e.key === 'ArrowRight' ? 1 : tabOrder.length - 1)) % tabOrder.length];
      setTab(next); tabMap[next].btn.focus();
    }));
  }

  const openAlbumsBtn = $('#btnOpenAlbums');
  if (openAlbumsBtn) openAlbumsBtn.addEventListener('click', () => {
    setTab('albums');
    const sec = $('#artistTabs');
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (tabMap.albums.btn) tabMap.albums.btn.focus({ preventScroll: true });
  });

  // 목차 이동 · 전체 접기/펼치기
  document.querySelectorAll('[data-dict-jump]').forEach((link) => link.addEventListener('click', (e) => {
    e.preventDefault();
    const el = document.getElementById(link.dataset.dictJump);
    if (!el) return;
    if (el.tagName === 'DETAILS') el.open = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  const toggleAll = $('#btnDictToggleAll');
  const dictSecs = [...document.querySelectorAll('#artistDictionary details.dict-sec')];
  const syncToggleAll = () => {
    if (!toggleAll) return;
    const anyOpen = dictSecs.some((d) => d.open);
    toggleAll.setAttribute('aria-expanded', anyOpen ? 'true' : 'false');
    toggleAll.textContent = anyOpen ? '전체 접기' : '전체 펼치기';
  };
  if (toggleAll) toggleAll.addEventListener('click', () => {
    const anyOpen = dictSecs.some((d) => d.open);
    dictSecs.forEach((d) => { d.open = !anyOpen; });
    syncToggleAll();
  });
  dictSecs.forEach((d) => d.addEventListener('toggle', syncToggleAll));
}

async function renderEras() {
  const data = await api('/api/eras');
  const isAdmin = state.user && state.user.mb_level >= 10;
  const eraChartHref = (d) => `/charts?tab=era&filter=${encodeURIComponent(d)}`;
  root().innerHTML = `<div class="panel"><div class="panel-head"><h2>시대관 · 연도별 스토리 아카이브</h2>${isAdmin ? `<a href="/admin?tab=content" data-link="/admin?tab=content" class="btn btn-accent">관리자 편집</a>` : ''}</div><div class="tag-cloud">${(data.decades || []).map((d) => `<a class="idx-btn" href="${eraChartHref(d.era_decade)}" data-link="${eraChartHref(d.era_decade)}">${esc(d.era_decade)} (${d.cnt}곡)</a>`).join('')}</div>${(data.stories || []).map((e) => `<article class="era-card"><a class="era-year-link" href="${eraChartHref(e.era_decade)}" data-link="${eraChartHref(e.era_decade)}" aria-label="${e.year} ${esc(e.era_decade)} 차트 보기" title="${esc(e.era_decade)} 차트 보기"><div class="era-year-badge"><strong>${e.year}</strong><span>${esc(e.era_decade)}</span></div></a><div><span class="pill">${esc(e.category_label)}</span><h3 class="era-title" style="margin:6px 0"><a class="era-title-link" href="${eraChartHref(e.era_decade)}" data-link="${eraChartHref(e.era_decade)}">${esc(e.keyword_title)}</a></h3><p style="margin:0 0 10px; font-size:14px;">${esc(e.story_text)}</p>${e.featured_wr_id ? `<a class="btn btn-accent" href="/song/${e.featured_wr_id}" data-link="/song/${e.featured_wr_id}">▶ ${esc(e.wr_subject)} 바로 듣기</a>` : ''}</div>${validYtId(e.wr_youtube_id) ? `<img class="era-thumb" src="${ytThumb(e.wr_youtube_id)}" alt="${esc(e.wr_subject)}" loading="lazy" />` : ''}</article>`).join('')}</div>`;
}

async function renderDiscovery(params) {
  const tab = params.get('tab') || 'recommended'; const tag = params.get('tag') || ''; const q = params.get('q') || '';
  if (q) { const res = await api(`/api/posts?q=${encodeURIComponent(q)}&limit=40`); root().innerHTML = `<div class="panel"><div class="panel-head"><h2>"${esc(q)}" 통합 검색 (${res.total})</h2></div><div class="card-grid">${res.posts.map(songCardHtml).join('') || '<p>검색 결과 없음</p>'}</div></div>`; return; }
  if (tab === 'history') { root().innerHTML = `<div class="panel"><div class="panel-head"><h2>발견 · 히스토리</h2></div>${renderDiscoveryTabs(tab)}<div class="card-grid">${getLocalHistory().map(songCardHtml).join('') || '<p>기록 없음</p>'}</div></div>`; return; }
  const data = await api(`/api/discovery?tab=${encodeURIComponent(tab)}&tag=${encodeURIComponent(tag)}`);
  const list = tab === 'mixes' ? (data.mixes || []) : (data.items || []);
  root().innerHTML = `<div class="panel"><div class="panel-head"><h2>발견</h2></div>${renderDiscoveryTabs(tab)}${tab === 'tags' ? `<div class="tag-cloud">${data.tags.map((t) => `<a class="idx-btn ${tag === t.name ? 'active' : ''}" href="/discover?tab=tags&tag=${encodeURIComponent(t.name)}" data-link="/discover?tab=tags&tag=${encodeURIComponent(t.name)}">#${esc(t.name)} (${t.cnt})</a>`).join('')}</div>` : ''}<div class="card-grid">${list.map(songCardHtml).join('') || '<p>항목 없음</p>'}</div></div>`;
}
function renderDiscoveryTabs(active) {
  return `<div class="sub-tabs"><a class="tab-btn ${active === 'recommended' ? 'active' : ''}" href="/discover?tab=recommended" data-link="/discover?tab=recommended">추천</a><a class="tab-btn ${active === 'trending' ? 'active' : ''}" href="/discover?tab=trending" data-link="/discover?tab=trending">인기</a><a class="tab-btn ${active === 'tags' ? 'active' : ''}" href="/discover?tab=tags" data-link="/discover?tab=tags">태그</a><a class="tab-btn ${active === 'mixes' ? 'active' : ''}" href="/discover?tab=mixes" data-link="/discover?tab=mixes">논스톱 모음(1h+)</a><a class="tab-btn ${active === 'history' ? 'active' : ''}" href="/discover?tab=history" data-link="/discover?tab=history">히스토리</a></div>`;
}

async function renderSongDetail(wrId) {
  const data = await api(`/api/posts/${wrId}`); const p = data.post;
  saveLocalHistory(p); api(`/api/posts/${wrId}/play`, { method: 'POST' }).catch(() => {});
  const canEdit = Boolean(state.user && (state.user.mb_id === p.mb_id || state.user.mb_level >= 10));
  const qLyrics = encodeURIComponent(`${p.wr_artist} ${p.wr_subject} 가사`); const qGenius = encodeURIComponent(`${p.wr_artist} ${p.wr_subject} lyrics`);
  root().innerHTML = `<div class="detail-layout"><div class="panel">
    <div class="detail-top"><a href="/" data-link="/" class="btn">← 홈으로</a>${canEdit ? `<div class="detail-owner-actions" id="detailOwnerActions"><a href="/write?edit=${p.wr_id}" data-link="/write?edit=${p.wr_id}" class="btn">수정</a><button type="button" id="btnDeletePost" class="btn btn-danger">삭제</button></div>` : ''}</div>
    <span class="pill">${esc(p.ca_name)}</span> ${p.content_type === 'mix' ? `<span class="pill pill-warn">논스톱 모음 ${p.duration_min ? `${p.duration_min}분` : '1h+'}</span>` : ''} ${p.era_decade ? `<span class="pill">${esc(p.era_decade)}</span>` : ''}
    <h1 style="margin:8px 0 4px;">${esc(p.wr_subject)}</h1>
    <p style="margin:0 0 12px; color:var(--muted); font-size:14px;">${p.artist_slug ? `<a href="/artist/${esc(p.artist_slug)}" data-link="/artist/${esc(p.artist_slug)}"><strong>${esc(p.wr_artist)}</strong></a>` : `<strong>${esc(p.wr_artist || '-')}</strong>`} · 조회 ${p.wr_hit} · 좋아요 <span id="likeCount">${p.like_count || 0}</span></p>
    <div style="margin-bottom:10px; display:flex; gap:8px; flex-wrap:wrap;"><button type="button" id="btnFavToggle" class="btn">${data.is_favorited ? '♥ 좋아한 음악 해제' : '♡ 좋아한 음악 담기'}</button>${validYtId(p.wr_youtube_id) ? `<button type="button" id="btnSendRadio" class="btn btn-accent">동라디오로 듣기</button>` : ''}</div>
    ${validYtId(p.wr_youtube_id) ? `<div class="video-wrap"><iframe src="https://www.youtube.com/embed/${p.wr_youtube_id}?rel=0" title="${esc(p.wr_subject)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>` : ''}
    <div class="story-box"><h3>곡 이야기 · 배경 스토리</h3><p style="margin:0; white-space:pre-wrap;">${esc(p.story_text || p.wr_content || '등록된 해설이 없습니다.')}</p></div>
    ${p.listening_points ? `<div class="story-box"><h3>감상 포인트 · 추천 이유</h3><p style="margin:0; white-space:pre-wrap;">${esc(p.listening_points)}</p></div>` : ''}
    <div class="story-box"><h3>가사 검색 외부 연결 (저작권 보호)</h3><div class="lyrics-links"><a class="ext-link" href="https://search.naver.com/search.naver?query=${qLyrics}" target="_blank" rel="noopener noreferrer">네이버 가사 검색 ↗</a><a class="ext-link" href="https://www.google.com/search?q=${qLyrics}" target="_blank" rel="noopener noreferrer">Google 가사 검색 ↗</a><a class="ext-link" href="https://genius.com/search?q=${qGenius}" target="_blank" rel="noopener noreferrer">Genius (해외 곡) ↗</a></div></div>
  </div>
  <div class="panel"><h2>댓글 (${data.comments.length})</h2>${data.comments.map((c) => { const canDel = Boolean(state.user && (state.user.mb_id === c.mb_id || state.user.mb_level >= 10)); return `<div class="comment-item"><div class="comment-head"><span><strong>${esc(c.mb_nick || c.mb_id)}</strong> · ${esc(c.created_at)}</span>${canDel ? `<button type="button" class="btn btn-danger" data-del-cmt="${c.co_id}">삭제</button>` : ''}</div><div>${esc(c.co_content)}</div></div>`; }).join('') || '<p style="color:var(--muted);">첫 댓글을 남겨보세요.</p>'}<form id="commentForm" class="stack-form" style="margin-top:12px;"><textarea id="commentInput" rows="3" placeholder="로그인 후 댓글 작성 (+5P)"></textarea><button type="submit" class="btn btn-accent">댓글 등록</button></form></div>
  ${data.related?.length ? `<div class="panel"><h2>비슷한 추천 곡</h2><div class="card-grid">${data.related.map(songCardHtml).join('')}</div></div>` : ''}</div>`;

  $('#btnDeletePost')?.addEventListener('click', async () => { if (!confirm('삭제할까요?')) return; await api(`/api/posts/${p.wr_id}`, { method: 'DELETE' }); toast('삭제됨'); navigate('/'); });
  $('#btnSendRadio')?.addEventListener('click', () => openDongRadio(p));
  $('#btnFavToggle')?.addEventListener('click', async () => { if (!state.user) { navigate('/login'); return; } const r = await api(`/api/favorites/${p.wr_id}`, { method: 'POST' }); $('#btnFavToggle').textContent = r.favorited ? '♥ 좋아한 음악 해제' : '♡ 좋아한 음악 담기'; $('#likeCount').textContent = String(Math.max(0, Number($('#likeCount').textContent) + (r.favorited ? 1 : -1))); });
  root().querySelectorAll('[data-del-cmt]').forEach((b) => b.addEventListener('click', async () => { await api(`/api/comments/${b.dataset.delCmt}`, { method: 'DELETE' }); renderSongDetail(wrId); }));
  $('#commentForm').addEventListener('submit', async (e) => { e.preventDefault(); if (!state.user) { navigate('/login'); return; } const c = $('#commentInput').value.trim(); if (!c) return; await api(`/api/posts/${wrId}/comments`, { method: 'POST', body: JSON.stringify({ co_content: c }) }); toast('댓글 등록 (+5P)'); renderSongDetail(wrId); });
}

async function renderMyMusic(params) {
  if (!state.user) { navigate('/login'); return; }
  const tab = params.get('tab') || 'recommended'; const data = await api('/api/my/music');
  root().innerHTML = `<div class="panel"><div class="panel-head"><h2>내 음악 (구매 메뉴 제외 5종)</h2></div><div class="sub-tabs"><a class="tab-btn ${tab==='recommended'?'active':''}" href="/my-music?tab=recommended" data-link="/my-music?tab=recommended">맞춤 추천</a><a class="tab-btn ${tab==='recent'?'active':''}" href="/my-music?tab=recent" data-link="/my-music?tab=recent">최근 들은 곡</a><a class="tab-btn ${tab==='most_played'?'active':''}" href="/my-music?tab=most_played" data-link="/my-music?tab=most_played">가장 많이 들은 곡</a><a class="tab-btn ${tab==='favorites'?'active':''}" href="/my-music?tab=favorites" data-link="/my-music?tab=favorites">좋아한 음악</a><a class="tab-btn ${tab==='playlists'?'active':''}" href="/my-music?tab=playlists" data-link="/my-music?tab=playlists">내 앨범</a></div>${tab==='playlists' ? `<form id="newPlForm" class="stack-form" style="max-width:420px;margin-bottom:14px;"><input id="plTitle" required placeholder="새 앨범 이름"/><button class="btn btn-accent">만들기</button></form><div class="card-grid">${(data.playlists||[]).map((pl)=>`<div class="story-box"><h3>${esc(pl.pl_title)}</h3><p style="margin:0;font-size:12px;">수록곡 ${pl.item_count||0}곡</p></div>`).join('')}</div>` : `<div class="card-grid">${(data[tab]||[]).map(songCardHtml).join('')||'<p>기록이 없습니다.</p>'}</div>`}</div>`;
  $('#newPlForm')?.addEventListener('submit', async (e) => { e.preventDefault(); await api('/api/playlists', { method: 'POST', body: JSON.stringify({ pl_title: $('#plTitle').value.trim() }) }); renderMyMusic(params); });
}

// =====================================================================
// v5.0: 소셜 로그인 / 회원가입 아이콘 4종 (카카오 · 네이버 · 구글 · 페이스북)
//   · OAuth 키가 설정된 provider는 /api/auth/oauth/:provider/start 로 이동
//   · 미설정 provider는 「관리자 소셜 로그인 키 연동 전 — 곧 열려요」 안내(에러·500 없음)
// =====================================================================
const SOCIAL_LABELS = { kakao: '카카오', naver: '네이버', google: '구글', facebook: '페이스북' };
const OAUTH_NOT_CONFIGURED_MSG = '관리자 소셜 로그인 키 연동 전 — 곧 열려요';
const SOCIAL_PROVIDERS = ['kakao', 'naver', 'google', 'facebook'];

function socialIconSvg(provider) {
  if (provider === 'kakao') return `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#191919" d="M12 4.6c-3.9 0-7 2.4-7 5.4 0 1.9 1.2 3.5 3 4.5l-.7 2.1c-.1.3.2.5.5.3l2.5-1.7c.55.1 1.13.2 1.7.2 3.9 0 7-2.4 7-5.4s-3.1-5.4-7-5.4z"/></svg>`;
  if (provider === 'naver') return `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M16.273 12.845 7.376 0H0v24h7.726V11.156L16.624 24H24V0h-7.727v12.845Z"/></svg>`;
  if (provider === 'google') return `<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
  // facebook — 공식 소문자 f 마크
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M13.9 20.5v-7h2.35l.35-2.7h-2.7V9.06c0-.78.22-1.31 1.34-1.31h1.43V5.33c-.25-.03-1.1-.11-2.09-.11-2.07 0-3.48 1.26-3.48 3.58v2H8.75v2.7h2.35v7h2.8z"/></svg>`;
}

function socialButtonsHtml(mode) {
  const verb = mode === 'register' ? '회원가입' : '로그인';
  return SOCIAL_PROVIDERS.map((p) => {
    const label = SOCIAL_LABELS[p];
    const josa = p === 'facebook' ? '으로' : '로'; // 페이스북으로 · 카카오로 · 네이버로 · 구글로
    return `<button type="button" class="social-btn social-${p}" data-oauth="${p}" data-oauth-mode="${mode}" title="${label}${josa} ${verb}" aria-label="${label}${josa} ${verb}">${socialIconSvg(p)}</button>`;
  }).join('');
}

function oauthErrorMessage(errCode, provider) {
  const label = SOCIAL_LABELS[provider] || '소셜';
  if (errCode === 'not_configured') return `${label} 로그인: ${OAUTH_NOT_CONFIGURED_MSG}`;
  if (errCode === 'denied') return `${label} 로그인을 취소했습니다.`;
  if (errCode === 'state') return '로그인 요청이 만료되었습니다. 다시 시도해 주세요.';
  if (errCode === 'inactive') return '이용이 정지되었거나 탈퇴한 계정입니다.';
  return `${label} 로그인 처리 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요.`;
}

let turnstileScriptPromise = null;
function loadTurnstileScript() {
  if (window.turnstile) return Promise.resolve();
  if (turnstileScriptPromise) return turnstileScriptPromise;
  turnstileScriptPromise = new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true; s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => { turnstileScriptPromise = null; resolve(); };
    document.head.appendChild(s);
  });
  return turnstileScriptPromise;
}

async function setupTurnstile() {
  const box = $('#turnstileBox');
  const siteKey = (state.auth && state.auth.turnstile_site_key) || '';
  if (!box || !siteKey) { if (box) setVisible(box, false); return; }
  setVisible(box, true);
  await loadTurnstileScript();
  if (!window.turnstile) return;
  try {
    state.turnstileWidgetId = window.turnstile.render(box, {
      sitekey: siteKey,
      theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
      callback: (t) => { state.turnstileToken = t; },
      'expired-callback': () => { state.turnstileToken = ''; },
      'error-callback': () => { state.turnstileToken = ''; },
    });
  } catch (e) { console.warn('turnstile render failed', e); }
}

function renderLogin(params) {
  // v4.9: 로그인/회원가입 + 아이디 찾기 · 비밀번호 찾기 (로그인 폼 바로 아래)
  // v5.0: 소셜 로그인/회원가입 4종 + 회원가입 봇 방지(허니팟 · 제출 속도 · Turnstile)
  const search = (params && typeof params.get === 'function') ? params : new URLSearchParams(location.search);
  const oauthErr = search.get('oauth_error') || '';
  const oauthProvider = search.get('provider') || '';
  const oauthNotice = oauthErr ? oauthErrorMessage(oauthErr, oauthProvider) : '';
  const regShownAt = Date.now();
  state.regShownAt = regShownAt;
  state.turnstileToken = '';
  state.turnstileWidgetId = null;
  root().innerHTML = `<div class="two-col"><div class="panel"><h2>로그인</h2><div id="oauthNotice" class="notice-box ${oauthNotice ? '' : 'hidden'}" role="status" ${oauthNotice ? '' : 'hidden'}>${esc(oauthNotice)}</div><form id="loginForm" class="stack-form"><label>아이디 <input id="loginId" name="mb_id" autocomplete="username" placeholder="아이디를 입력하세요" required/></label><label>비밀번호 <input id="loginPw" name="mb_password" type="password" autocomplete="current-password" placeholder="비밀번호를 입력하세요" required/></label><button class="btn btn-accent">로그인</button></form>
    <div class="auth-links"><button type="button" class="auth-link-btn" data-auth-view="find-id">아이디 찾기</button><span class="auth-sep">·</span><button type="button" class="auth-link-btn" data-auth-view="request-reset">비밀번호 찾기</button></div>
    <div id="authHelper" class="auth-helper"></div>
    <div class="social-login" id="socialLoginBox">
      <div class="social-divider"><span>또는 소셜 계정으로 간편 로그인</span></div>
      <div class="social-btns" role="group" aria-label="소셜 로그인">${socialButtonsHtml('login')}</div>
      <p class="social-note">카카오 · 네이버 · 구글 · 페이스북 계정으로 로그인하면 처음이라도 자동 가입됩니다 (+100P)</p>
    </div></div><div class="panel"><h2>회원가입 (+100P)</h2><form id="regForm" class="stack-form"><label>아이디 <input id="regId" name="reg_id" autocomplete="username" placeholder="영문·숫자 아이디" required/></label><label>비밀번호 (8자 이상) <input id="regPw" name="reg_password" type="password" autocomplete="new-password" minlength="8" placeholder="8자 이상 비밀번호" required/></label><label>이름 <input id="regName" name="reg_name" autocomplete="name" placeholder="이름" required/></label><label>닉네임 <input id="regNick" name="reg_nick" autocomplete="nickname" placeholder="사이트에서 보여질 닉네임" required/></label><label>이메일 <input id="regEmail" name="reg_email" type="email" autocomplete="email" placeholder="name@example.com" required/></label><div class="hp-field" aria-hidden="true"><label for="regHp">웹사이트 주소 (빈칸으로 두세요)</label><input id="regHp" name="website" type="text" tabindex="-1" autocomplete="off" value=""/></div><div id="turnstileBox" class="turnstile-box hidden" hidden></div><button class="btn btn-primary" type="submit">가입하기</button></form>
    <div class="social-login" id="socialRegisterBox">
      <div class="social-divider"><span>또는 소셜 계정으로 간편 회원가입</span></div>
      <div class="social-btns" role="group" aria-label="소셜 회원가입">${socialButtonsHtml('register')}</div>
      <p class="social-note">소셜 계정으로 3초 만에 가입 — 별도 입력 없이 자동 회원가입됩니다</p>
    </div></div></div>`;
  $('#loginForm').addEventListener('submit', async (e) => { e.preventDefault(); try { const d = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ mb_id: $('#loginId').value.trim(), mb_password: $('#loginPw').value }) }); state.user = d.user; updateNavAuth(); toast(d.daily_attendance ? `환영합니다! 출석 체크 +${d.daily_attendance}P` : '환영합니다!'); navigate('/'); } catch (err) { toast(err.message); const h = $('#authHelper'); if (h) h.innerHTML = `<div class="notice-box">${esc(err.message)}${/잠겼/.test(err.message) ? '<br/><button type="button" class="auth-link-btn" data-auth-view="request-reset">비밀번호 찾기</button>' : ''}</div>`; } });
  $('#regForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const d = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({
        mb_id: $('#regId').value.trim(), mb_password: $('#regPw').value, mb_name: $('#regName').value.trim(), mb_nick: $('#regNick').value.trim(), mb_email: $('#regEmail').value.trim(),
        hp_field: ($('#regHp') && $('#regHp').value) || '',
        form_elapsed_ms: Date.now() - regShownAt,
        turnstile_token: state.turnstileToken || '',
      }) });
      state.user = d.user; updateNavAuth(); toast('가입 완료 (+100P)'); navigate('/');
    } catch (err) {
      toast(err.message);
      try { if (window.turnstile && state.turnstileWidgetId != null) { window.turnstile.reset(state.turnstileWidgetId); state.turnstileToken = ''; } } catch {}
    }
  });
  root().querySelectorAll('[data-auth-view]').forEach((b) => b.addEventListener('click', () => renderAuthHelper(b.dataset.authView)));
  root().querySelectorAll('[data-oauth]').forEach((b) => b.addEventListener('click', () => {
    const provider = b.dataset.oauth;
    const label = SOCIAL_LABELS[provider] || provider;
    const oauthMap = state.auth && state.auth.oauth;
    const known = Boolean(oauthMap && Object.prototype.hasOwnProperty.call(oauthMap, provider));
    if (known && !oauthMap[provider]) {
      const msg = `${label} ${(state.auth && state.auth.oauth_not_configured_message) || OAUTH_NOT_CONFIGURED_MSG}`;
      const box = $('#oauthNotice');
      if (box) { box.textContent = msg; setVisible(box, true); }
      toast(msg);
      return;
    }
    // 설정된 provider(또는 설정 여부를 아직 모를 때) — 서버 /start 로 이동(미설정이면 서버가 안내 페이지로 보냄)
    location.href = `/api/auth/oauth/${encodeURIComponent(provider)}/start?next=${encodeURIComponent('/')}`;
  }));
  if (oauthNotice) toast(oauthNotice);
  setupTurnstile();
}

function renderAuthHelper(view) {
  const box = $('#authHelper');
  if (!box) return;
  root().querySelectorAll('[data-auth-view]').forEach((b) => b.classList.toggle('active', b.dataset.authView === view));
  if (view === 'find-id') {
    box.innerHTML = `<div class="auth-helper-card"><h3>아이디 찾기</h3><p class="auth-desc">가입할 때 등록한 이메일(과 닉네임)으로 아이디 앞자리만 안내합니다.</p><form id="findIdForm" class="stack-form"><label>이메일 <input id="findEmail" name="find_email" type="email" autocomplete="email" placeholder="가입 시 등록한 이메일" required/></label><label>닉네임 (선택) <input id="findNick" name="find_nick" autocomplete="nickname" placeholder="기억나면 입력"/></label><button class="btn btn-accent" type="submit">아이디 찾기</button></form><div id="findIdResult"></div></div>`;
    $('#findIdForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = $('#findIdResult'); res.textContent = '확인 중...';
      try { const d = await api('/api/auth/find-id', { method: 'POST', body: JSON.stringify({ email: $('#findEmail').value.trim(), mb_nick: $('#findNick').value.trim() }) }); res.innerHTML = `<div class="notice-box">${esc(d.message)}</div>`; } catch (err) { res.innerHTML = `<div class="notice-box">${esc(err.message)}</div>`; }
    });
    return;
  }
  if (view === 'request-reset') {
    box.innerHTML = `<div class="auth-helper-card"><h3>비밀번호 찾기</h3><p class="auth-desc">가입한 이메일로 30분 동안 1회만 사용할 수 있는 재설정 링크를 보내드립니다.</p><form id="reqResetForm" class="stack-form"><label>이메일 <input id="resetEmail" name="reset_email" type="email" autocomplete="email" placeholder="가입 시 등록한 이메일" required/></label><button class="btn btn-accent" type="submit">재설정 링크 받기</button></form><div id="reqResetResult"></div></div>`;
    $('#reqResetForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = $('#reqResetResult'); res.textContent = '요청 중...';
      try {
        const d = await api('/api/auth/request-reset', { method: 'POST', body: JSON.stringify({ email: $('#resetEmail').value.trim() }) });
        res.innerHTML = `<div class="notice-box">${esc(d.message)}${d.email_configured === false ? '<br/><a class="auth-link-btn" href="/contact" data-link="/contact">문의하기로 관리자에게 요청 →</a>' : ''}</div>`;
      } catch (err) { res.innerHTML = `<div class="notice-box">${esc(err.message)}</div>`; }
    });
    return;
  }
  box.innerHTML = '';
}

function renderResetPassword(params) {
  const token = (params.get('token') || '').trim();
  if (!token) {
    root().innerHTML = `<div class="panel detail-layout"><h2>비밀번호 재설정</h2><div class="notice-box">재설정 링크가 올바르지 않습니다. <a class="auth-link-btn" href="/login" data-link="/login">로그인</a>에서 ‘비밀번호 찾기’를 다시 요청해 주세요.</div></div>`;
    return;
  }
  root().innerHTML = `<div class="panel detail-layout" style="max-width:520px;"><h2>비밀번호 재설정</h2><p class="auth-desc">새 비밀번호를 입력해 주세요. 링크는 30분 동안 1회만 사용할 수 있습니다.</p>
    <form id="resetPwForm" class="stack-form"><label>새 비밀번호 (8자 이상) <input id="resetNewPw" name="new_password" type="password" autocomplete="new-password" minlength="8" placeholder="새 비밀번호 8자 이상" required/></label><label>새 비밀번호 확인 <input id="resetNewPw2" name="new_password_confirm" type="password" autocomplete="new-password" minlength="8" placeholder="한 번 더 입력" required/></label><button class="btn btn-accent" type="submit">비밀번호 재설정</button></form><div id="resetPwResult"></div></div>`;
  $('#resetPwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = $('#resetNewPw').value; const pw2 = $('#resetNewPw2').value;
    const res = $('#resetPwResult');
    if (pw !== pw2) { res.innerHTML = '<div class="notice-box">두 비밀번호가 서로 다릅니다.</div>'; return; }
    res.textContent = '처리 중...';
    try {
      const d = await api('/api/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, new_password: pw }) });
      res.innerHTML = `<div class="notice-box">${esc(d.message)}<br/><a class="btn btn-accent" href="/login" data-link="/login">로그인하러 가기</a></div>`;
      $('#resetPwForm').reset();
      state.user = null; updateNavAuth();
    } catch (err) { res.innerHTML = `<div class="notice-box">${esc(err.message)}</div>`; }
  });
}

// =====================================================================
// v4.9: 회원 닉네임/아이콘 클릭 팝업 메뉴 (게시글보기 · 1:1채팅 · 쪽지 · 신고 · 차단)
// =====================================================================
function ensureMemberUi() {
  if ($('#memberPopup')) return;
  const pop = document.createElement('div');
  pop.id = 'memberPopup'; pop.className = 'member-popup hidden'; pop.hidden = true; pop.setAttribute('role', 'menu');
  document.body.appendChild(pop);
  const modal = document.createElement('div');
  modal.id = 'memberReportModal'; modal.className = 'modal-overlay hidden'; modal.hidden = true;
  modal.innerHTML = `<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="mrTitle"><h3 id="mrTitle">프로필 신고하기</h3><p class="auth-desc" id="mrTarget"></p><form id="memberReportForm" class="stack-form"><label>신고 사유 <select id="mrReason"><option value="스팸·광고">스팸 · 광고</option><option value="욕설·비하">욕설 · 비하</option><option value="사칭·사기">사칭 · 사기</option><option value="불쾌한 행동">불쾌한 행동 · 괴롭힘</option><option value="기타">기타</option></select></label><label>상세 내용 (선택) <textarea id="mrDetail" rows="3" maxlength="500" placeholder="신고 내용을 적어 주세요"></textarea></label><div class="modal-actions"><button type="button" class="btn" id="mrCancel">취소</button><button type="submit" class="btn btn-danger">신고 접수</button></div></form></div>`;
  document.body.appendChild(modal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeMemberReportModal(); });
  $('#mrCancel').addEventListener('click', closeMemberReportModal);
  $('#memberReportForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const targetId = modal.dataset.targetId;
    try {
      const r = await api(`/api/members/${encodeURIComponent(targetId)}/report`, { method: 'POST', body: JSON.stringify({ reason: $('#mrReason').value, detail: $('#mrDetail').value.trim() }) });
      toast(r.duplicated ? '이미 신고 접수된 회원입니다.' : '신고가 접수되었습니다. 확인 후 조치하겠습니다.');
      closeMemberReportModal();
    } catch (err) { toast(err.message); }
  });
}

function hideMemberPopup() {
  const pop = $('#memberPopup');
  if (pop) { pop.hidden = true; pop.classList.add('hidden'); pop.innerHTML = ''; }
  state.popupTarget = null;
}

function closeMemberReportModal() {
  const modal = $('#memberReportModal');
  if (modal) { modal.hidden = true; modal.classList.add('hidden'); }
}

function openMemberReportModal(mbId, nick) {
  ensureMemberUi();
  const modal = $('#memberReportModal');
  modal.dataset.targetId = mbId;
  $('#mrTarget').textContent = `대상: ${nick} (@${mbId})`;
  $('#mrDetail').value = '';
  $('#mrReason').value = '스팸·광고';
  modal.hidden = false; modal.classList.remove('hidden');
  $('#mrDetail').focus();
}

async function toggleMemberBlock(mbId, nick, forceBlocked) {
  if (!state.user) { toast('로그인 후 차단할 수 있습니다.'); navigate('/login'); return; }
  try {
    const willBlock = typeof forceBlocked === 'boolean' ? forceBlocked : !(state.blocked && state.blocked.has(mbId));
    const r = await api(`/api/members/${encodeURIComponent(mbId)}/block`, { method: 'POST', body: JSON.stringify({ blocked: willBlock }) });
    if (!state.blocked) state.blocked = new Set();
    if (r.blocked) state.blocked.add(mbId); else state.blocked.delete(mbId);
    toast(r.blocked ? `${nick}님을 차단했습니다.` : `${nick}님 차단을 해제했습니다.`);
    hideMemberPopup();
    renderRoute();
  } catch (err) { toast(err.message); }
}

async function openMemberPopup(trigger) {
  ensureMemberUi();
  const mbId = trigger.dataset.mbId || '';
  if (!mbId) return;
  const nick = trigger.dataset.mbNick || mbId;
  const icon = trigger.dataset.mbIcon || '';
  const level = Number(trigger.dataset.mbLevel || 1);
  if (state.popupTarget === mbId && !$('#memberPopup').hidden) { hideMemberPopup(); return; }
  state.popupTarget = mbId;
  // 차단 여부를 최신으로 맞춘다 (로그인 상태에서만)
  if (state.user) { try { await loadBlockedIds(); } catch {} }
  const isSelf = Boolean(state.user && state.user.mb_id === mbId);
  const isBlocked = Boolean(state.blocked && state.blocked.has(mbId));
  const pop = $('#memberPopup');
  const item = (action, label, cls = '') => `<button type="button" class="mp-item ${cls}" role="menuitem" data-mp-action="${action}">${label}</button>`;
  let items = item('posts', '게시글보기');
  if (isSelf) {
    items += item('account', '내 계정');
  } else {
    items += item('chat', '1:1 채팅');
    items += item('memo', '쪽지보내기');
    items += item('report', '프로필 신고하기', 'mp-item-danger');
    items += item('block', isBlocked ? '차단 해제' : '차단하기', isBlocked ? '' : 'mp-item-danger');
  }
  pop.innerHTML = `<div class="mp-head">${iconHtml(icon, 'mb-icon-circle')}<div class="mp-head-main"><div class="mp-head-name"><strong>${esc(nick)}</strong>${badgeHtml(level)}</div><div class="mp-head-sub">@${esc(mbId)}</div></div></div><div class="mp-divider"></div><div class="mp-items">${items}</div>`;
  pop.hidden = false; pop.classList.remove('hidden');
  // 위치: 클릭한 이름에 붙는 둥근 카드 (화면 밖으로 나가지 않게 보정, 아래 공간 부족 시 위로)
  const r = trigger.getBoundingClientRect();
  const pw = pop.offsetWidth || 190; const ph = pop.offsetHeight || 220;
  const vw = window.innerWidth; const vh = window.innerHeight;
  let left = Math.min(r.left, vw - pw - 8); left = Math.max(8, left);
  let top = r.bottom + 6;
  if (top + ph > vh - 8) top = Math.max(8, r.top - ph - 6);
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
  pop.querySelectorAll('[data-mp-action]').forEach((btn) => btn.addEventListener('click', async (e) => {
    e.preventDefault(); e.stopPropagation();
    const action = btn.dataset.mpAction;
    hideMemberPopup();
    if (action === 'posts') { navigate(`/member/${encodeURIComponent(mbId)}/posts`); return; }
    if (action === 'account') { navigate('/account'); return; }
    if (!state.user) { toast('로그인이 필요합니다.'); navigate('/login'); return; }
    if (action === 'chat') { navigate(`/messages?tab=chat&to=${encodeURIComponent(mbId)}`); return; }
    if (action === 'memo') { navigate(`/messages?compose=1&to=${encodeURIComponent(mbId)}`); return; }
    if (action === 'report') { openMemberReportModal(mbId, nick); return; }
    if (action === 'block') { await toggleMemberBlock(mbId, nick); }
  }));
}

// 전역 위임: 회원 이름/아이콘 클릭 → 팝업, 바깥 클릭/Escape → 닫기
document.addEventListener('click', (e) => {
  const trig = e.target.closest && e.target.closest('[data-member-trigger]');
  if (trig) { e.preventDefault(); e.stopPropagation(); openMemberPopup(trig); return; }
  const pop = $('#memberPopup');
  if (pop && !pop.hidden && !e.target.closest('#memberPopup')) hideMemberPopup();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { hideMemberPopup(); closeMemberReportModal(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('span[data-member-trigger]')) { e.preventDefault(); openMemberPopup(e.target); }
});

// =====================================================================
// v4.9: 1:1 채팅 폴링 정리 (채팅 화면이 열려 있을 때만 폴링)
// =====================================================================
function cleanupChatPoll() {
  if (state.chatPoll && state.chatPoll.timer) clearInterval(state.chatPoll.timer);
  state.chatPoll = null;
}

// =====================================================================
// v4.9: 회원 프로필 게시글 (/member/:mb_id/posts)
// =====================================================================
function fmtDateTime(s) { return String(s || '').replace('T', ' ').slice(0, 16); }

async function renderMemberPosts(mbId, params) {
  const tab = params && params.get && params.get('tab') === 'comments' ? 'comments' : 'posts';
  const data = await api(`/api/members/${encodeURIComponent(mbId)}/posts`);
  const m = data.member;
  const isSelf = Boolean(state.user && state.user.mb_id === m.mb_id);
  const head = `<div class="member-profile-head">${iconHtml(m.mb_icon, 'mb-icon-lg')}<div><div class="member-profile-name"><h2 style="margin:0; display:inline;">${esc(m.mb_nick)}</h2> ${badgeHtml(m.mb_level)} <small class="muted">@${esc(m.mb_id)}</small></div><div class="member-profile-sub">가입 ${String(m.created_at || '').slice(0, 10)} · 게시글 ${data.post_count} · 댓글 ${data.comment_count}${data.inactive ? ' · 비활성 계정' : ''}</div></div>${!isSelf ? `<div class="member-profile-actions">${state.user ? `<a class="btn btn-accent" href="/messages?tab=chat&to=${encodeURIComponent(m.mb_id)}" data-link="/messages?tab=chat&to=${encodeURIComponent(m.mb_id)}">💬 1:1 채팅</a><a class="btn" href="/messages?compose=1&to=${encodeURIComponent(m.mb_id)}" data-link="/messages?compose=1&to=${encodeURIComponent(m.mb_id)}">✉ 쪽지</a>` : ''}${state.user && data.is_blocked ? `<button type="button" class="btn" data-block-toggle="${esc(m.mb_id)}" data-block-nick="${esc(m.mb_nick)}">차단 해제</button>` : `<button type="button" class="btn btn-danger" data-block-toggle="${esc(m.mb_id)}" data-block-nick="${esc(m.mb_nick)}">차단하기</button>`}</div>` : ''}</div>`;
  const tabs = `<div class="sub-tabs"><a class="tab-btn ${tab === 'posts' ? 'active' : ''}" href="/member/${encodeURIComponent(m.mb_id)}/posts" data-link="/member/${encodeURIComponent(m.mb_id)}/posts">게시글 (${data.post_count})</a><a class="tab-btn ${tab === 'comments' ? 'active' : ''}" href="/member/${encodeURIComponent(m.mb_id)}/posts?tab=comments" data-link="/member/${encodeURIComponent(m.mb_id)}/posts?tab=comments">댓글 (${data.comment_count})</a></div>`;
  const postsHtml = (data.posts || []).length
    ? `<div class="table-scroll"><table class="data-table board-table"><thead><tr><th>게시판</th><th>제목</th><th>조회</th><th>등록일</th></tr></thead><tbody>${data.posts.map((p) => `<tr><td data-label="게시판"><span class="pill">${esc(p.ca_name || p.bo_table)}</span></td><td data-label="제목"><a href="/song/${p.wr_id}" data-link="/song/${p.wr_id}"><strong>${esc(p.wr_subject)}</strong></a></td><td data-label="조회">${p.wr_hit}</td><td data-label="등록일">${String(p.created_at).slice(0, 10)}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="muted">작성한 공개 게시글이 없습니다.</p>';
  const cmtHtml = (data.comments || []).length
    ? `<div class="table-scroll"><table class="data-table board-table"><thead><tr><th>댓글</th><th>글</th><th>일시</th></tr></thead><tbody>${data.comments.map((c) => `<tr><td data-label="댓글">${esc(c.co_content)}</td><td data-label="글"><a href="/song/${c.wr_id}" data-link="/song/${c.wr_id}">${esc(c.wr_subject)}</a></td><td data-label="일시">${String(c.created_at).slice(0, 10)}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="muted">작성한 댓글이 없습니다.</p>';
  const blockNotice = data.is_blocked ? `<div class="notice-box">🚫 이 회원을 차단한 상태입니다. 게시판 목록과 댓글에서 이 회원의 글이 숨겨집니다.</div>` : '';
  root().innerHTML = `<div class="panel detail-layout"><div class="detail-top"><a href="/" data-link="/" class="btn">← 홈으로</a></div>${head}${blockNotice}${tabs}${tab === 'comments' ? cmtHtml : postsHtml}</div>`;
  root().querySelectorAll('[data-block-toggle]').forEach((b) => b.addEventListener('click', () => {
    const tgt = b.dataset.blockToggle; const nick = b.dataset.blockNick || tgt;
    toggleMemberBlock(tgt, nick, !data.is_blocked);
  }));
}

async function renderWrite(params) {
  if (!state.user) { navigate('/login'); return; }
  const editId = params.get('edit'); const boTable = params.get('bo_table') || 'music';
  const post = editId ? (await api(`/api/posts/${editId}`)).post : null; const activeBoard = post ? post.bo_table : boTable;
  root().innerHTML = `<div class="panel detail-layout"><h2>${post ? '글/곡 수정' : '새 곡·글 등록'}</h2><form id="writeForm" class="stack-form">
    <div class="two-col"><label>게시판 <select id="wBoard"><option value="music" ${activeBoard==='music'?'selected':''}>music</option>${MAGAZINE_BOARDS.map((b)=>`<option value="${b.id}" ${activeBoard===b.id?'selected':''}>${b.label}</option>`).join('')}</select></label><label>유형 <select id="wType"><option value="song" ${post?.content_type!=='mix'?'selected':''}>단일 곡 (song)</option><option value="mix" ${post?.content_type==='mix'?'selected':''}>논스톱 모음 1h+ (mix)</option></select></label></div>
    <div class="two-col"><label>분류 <select id="wCat">${MUSIC_CATEGORIES.map((c)=>`<option value="${esc(c)}" ${post?.ca_name===c?'selected':''}>${esc(c)}</option>`).join('')}<option value="공연·투어">공연·투어</option><option value="일반">일반</option></select></label><label>재생시간(분, 모음용) <input id="wDur" type="number" value="${esc(post?.duration_min||'')}"/></label></div>
    <label>제목 * <input id="wTitle" required value="${esc(post?.wr_subject||'')}"/></label>
    <div class="two-col"><label>아티스트 <input id="wArtist" value="${esc(post?.wr_artist||'')}"/></label><label>국가코드 <input id="wCountry" value="${esc(post?.country||'KR')}"/></label></div>
    <div class="two-col"><label>발표연도 <input id="wYear" type="number" value="${esc(post?.release_year||'')}"/></label><label>언어 <select id="wLang"><option value="ko">ko</option><option value="en">en</option><option value="ja">ja</option></select></label></div>
    <label>태그 (쉼표 구분) <input id="wTags" value="${esc(post?.tags||'')}"/></label>
    <label>YouTube URL 또는 11자리 ID <input id="wYt" value="${esc(post?.wr_youtube_url||post?.wr_youtube_id||'')}"/></label>
    <label>본문 / 곡 이야기 <textarea id="wStory" rows="4">${esc(post?.story_text||post?.wr_content||'')}</textarea></label>
    <label>감상 포인트 <textarea id="wListen" rows="3">${esc(post?.listening_points||'')}</textarea></label>
    <button type="submit" class="btn btn-accent">저장하기</button></form></div>`;
  $('#writeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = { bo_table: $('#wBoard').value, content_type: $('#wType').value, duration_min: $('#wDur').value ? Number($('#wDur').value) : null, ca_name: $('#wCat').value, wr_subject: $('#wTitle').value.trim(), wr_artist: $('#wArtist').value.trim(), country: $('#wCountry').value.trim(), release_year: $('#wYear').value ? Number($('#wYear').value) : null, wr_lang: $('#wLang').value, tags: $('#wTags').value.trim(), wr_youtube_url: $('#wYt').value.trim(), story_text: $('#wStory').value.trim(), wr_content: $('#wStory').value.trim(), listening_points: $('#wListen').value.trim() };
    try {
      if (post) { await api(`/api/posts/${post.wr_id}`, { method: 'PUT', body: JSON.stringify(payload) }); toast('수정됨'); navigate(`/song/${post.wr_id}`); }
      else { const r = await api('/api/posts', { method: 'POST', body: JSON.stringify(payload) }); toast(r.wr_status === 'pending' ? '승인 대기 상태로 등록되었습니다.' : '등록 완료 (+20P)'); navigate(r.wr_status === 'pending' ? '/' : `/song/${r.wr_id}`); }
    } catch (err) { toast(err.message); }
  });
}

async function renderAccount() {
  const d = await api('/api/auth/me'); if (!d.user) { navigate('/login'); return; } const u = d.user;
  root().innerHTML = `<div class="two-col"><div class="panel"><h2>내 계정</h2><p><strong>${esc(u.mb_nick)}</strong> (${esc(u.mb_id)}) · Lv.${u.mb_level} · ${u.mb_point.toLocaleString()} P</p><h3>비밀번호 변경</h3><form id="pwForm" class="stack-form"><label>현재 비밀번호 <input id="curPw" type="password" required/></label><label>새 비밀번호 (8자 이상) <input id="newPw" type="password" minlength="8" required/></label><button class="btn btn-accent">변경</button></form></div><div class="panel"><h2>포인트 내역</h2><div class="table-scroll"><table class="data-table"><thead><tr><th>내역</th><th>포인트</th><th>일시</th></tr></thead><tbody>${(d.point_logs||[]).map((l)=>`<tr><td>${esc(l.po_content)}</td><td>${l.po_point}</td><td>${String(l.created_at).slice(0,10)}</td></tr>`).join('')}</tbody></table></div></div></div>`;
  $('#pwForm').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('/api/auth/password', { method: 'POST', body: JSON.stringify({ current_password: $('#curPw').value, new_password: $('#newPw').value }) }); toast('변경 완료'); $('#pwForm').reset(); } catch (err) { toast(err.message); } });
}

// =====================================================================
// Gnuboard 7-Style Left Sidebar Admin Center (7 Tabs — ALL APIs wired)
// =====================================================================

async function renderAdmin(params) {
  if (!state.user || state.user.mb_level < 10) { toast('관리자 권한(레벨 10)이 필요합니다.'); navigate('/'); return; }
  const tab = params.get('tab') || state.adminTab || 'dashboard';
  const statusFilter = params.get('wr_status') || '';
  state.adminTab = tab;

  const tabs = [
    ['dashboard', '대시보드'],
    ['settings', '환경설정'],
    ['members', '회원 관리'],
    ['boards', '게시판·매거진 관리'],
    ['content', '음악 콘텐츠 관리'],
    ['tools', '도구·자동화'],
    ['shop', '쇼핑몰 관리 (예약)'],
  ];

  root().innerHTML = `<div class="admin-shell"><aside class="admin-sidebar"><h2>관리자 센터 (G7)</h2>${tabs.map(([id, label]) => `<button type="button" class="admin-nav-btn ${tab === id ? 'active' : ''}" data-atab="${id}">${label}</button>`).join('')}</aside><div id="adminMain" class="panel"><div class="loading-box">불러오는 중...</div></div></div>`;
  root().querySelectorAll('[data-atab]').forEach((b) => b.addEventListener('click', () => navigate(`/admin?tab=${b.dataset.atab}`)));
  const main = $('#adminMain');

  if (tab === 'dashboard') {
    const { counts: c } = await api('/api/admin/dashboard');
    main.innerHTML = `<h2>대시보드</h2><div class="kpi-grid"><div class="kpi-card"><strong>${c.songs}</strong><span>등록 곡</span></div><div class="kpi-card"><strong>${c.artists}</strong><span>아티스트</span></div><div class="kpi-card"><strong>${c.members}</strong><span>회원 수</span></div><div class="kpi-card"><strong>${c.magazine_posts}</strong><span>매거진 글</span></div><div class="kpi-card"><strong>${c.eras}</strong><span>연도 스토리</span></div><div class="kpi-card"><strong>${c.total_views.toLocaleString()}</strong><span>총 조회수</span></div><div class="kpi-card"><strong>${c.broken_videos}</strong><span>점검 필요 영상</span></div>${c.market_items !== undefined ? `<div class="kpi-card"><strong>${c.market_items}</strong><span>중고 매물</span></div><div class="kpi-card"><strong>${c.audio_items}</strong><span>자작곡 상품</span></div><div class="kpi-card"><strong>${c.pending_orders}</strong><span>입금 대기 주문</span></div><div class="kpi-card"><strong>${c.pending_promote}</strong><span>홍보 신청 대기</span></div>` : ''}</div>`;
  } else if (tab === 'settings') {
    const { settings: s } = await api('/api/admin/settings');
    main.innerHTML = `<h2>환경설정 (D1 site_settings)</h2><form id="settingsForm" class="stack-form" style="max-width:560px;">
      <label>사이트명 <input id="stName" value="${esc(s.site_name)}"/></label>
      <label>운영자 표기 <input id="stOp" value="${esc(s.site_operator)}"/></label>
      <label>기본 SEO Title <input id="stSeoTitle" value="${esc(s.seo_title)}"/></label>
      <label>기본 SEO Description <textarea id="stSeoDesc" rows="2">${esc(s.seo_description)}</textarea></label>
      <label>AdSense 슬롯 <select id="stAds"><option value="0" ${s.adsense_enabled==='0'?'selected':''}>OFF</option><option value="1" ${s.adsense_enabled==='1'?'selected':''}>ON</option></select></label>
      <label>AdSense Client ID <input id="stAdsClient" placeholder="ca-pub-..." value="${esc(s.adsense_client||'')}"/></label>
      <label>동라디오 자동재생 <select id="stAutoplay"><option value="1" ${s.radio_autoplay!=='0'?'selected':''}>ON</option><option value="0" ${s.radio_autoplay==='0'?'selected':''}>OFF</option></select></label>
      <label>쇼핑몰 기능 (shop_enabled) <select id="stShop"><option value="0" ${s.shop_enabled==='0'?'selected':''}>0 (비노출 / 예약)</option><option value="1" ${s.shop_enabled==='1'?'selected':''}>1 (활성화 예약)</option></select></label>
      <button class="btn btn-accent">환경설정 저장</button></form>`;
    $('#settingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify({ site_name: $('#stName').value, site_operator: $('#stOp').value, seo_title: $('#stSeoTitle').value, seo_description: $('#stSeoDesc').value, adsense_enabled: $('#stAds').value, adsense_client: $('#stAdsClient').value, radio_autoplay: $('#stAutoplay').value, shop_enabled: $('#stShop').value }) });
      const bn = $('#brandSiteName'); if (bn) bn.textContent = $('#stName').value; toast('환경설정 저장 완료');
    });
  } else if (tab === 'members') {
    const { members } = await api('/api/admin/members');
    main.innerHTML = `<h2>회원 관리</h2><div class="table-scroll"><table class="data-table"><thead><tr><th>아이디</th><th>닉네임</th><th>레벨 (1/2/10)</th><th>포인트</th><th>상태</th><th>저장</th></tr></thead><tbody>${members.map((m) => `<tr><td>${esc(m.mb_id)}</td><td>${esc(m.mb_nick)}</td><td><input type="number" min="1" max="10" style="width:54px" data-lv="${esc(m.mb_id)}" value="${m.mb_level}"/></td><td><input type="number" style="width:76px" data-pt="${esc(m.mb_id)}" value="${m.mb_point}"/></td><td><select data-st="${esc(m.mb_id)}"><option value="active" ${m.mb_status==='active'?'selected':''}>정상</option><option value="suspended" ${m.mb_status==='suspended'?'selected':''}>차단</option><option value="withdrawn" ${m.mb_status==='withdrawn'?'selected':''}>탈퇴</option></select></td><td><button type="button" class="btn btn-accent" data-savemb="${esc(m.mb_id)}">저장</button></td></tr>`).join('')}</tbody></table></div>`;
    main.querySelectorAll('[data-savemb]').forEach((b) => b.addEventListener('click', async () => { const id = b.dataset.savemb; await api(`/api/admin/members/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ mb_level: Number(main.querySelector(`[data-lv="${CSS.escape(id)}"]`).value), mb_point: Number(main.querySelector(`[data-pt="${CSS.escape(id)}"]`).value), mb_status: main.querySelector(`[data-st="${CSS.escape(id)}"]`).value }) }); toast(`${id} 저장 완료`); }));
  } else if (tab === 'boards') {
    const [{ boards }, { posts }] = await Promise.all([api('/api/boards'), api(`/api/admin/posts?limit=60${statusFilter ? `&wr_status=${encodeURIComponent(statusFilter)}` : ''}`)]);
    main.innerHTML = `<h2>게시판·매거진 관리 (스킨 · 승인제 · 권한)</h2>
      <p style="font-size:12px; color:var(--muted); margin-top:0;">권한 안내: <strong>1=전체</strong> / <strong>2=회원</strong> / <strong>10=관리자</strong></p>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>ID</th><th>이름</th><th>읽기/쓰기</th><th>스킨</th><th>승인제</th><th>관리</th></tr></thead><tbody>${boards.map((b) => `<tr><td><code>${esc(b.bo_table)}</code></td><td><input style="width:110px" data-bn="${esc(b.bo_table)}" value="${esc(b.bo_subject)}"/></td><td><input type="number" min="1" max="10" style="width:44px" data-br="${esc(b.bo_table)}" value="${b.bo_read_level}"/> / <input type="number" min="1" max="10" style="width:44px" data-bw="${esc(b.bo_table)}" value="${b.bo_write_level}"/></td><td><select data-skin="${esc(b.bo_table)}">${BOARD_SKINS.map((s) => `<option value="${s.id}" ${(b.bo_skin||'list')===s.id?'selected':''}>${s.id}</option>`).join('')}</select></td><td><select data-ap="${esc(b.bo_table)}"><option value="0" ${!b.bo_use_approval?'selected':''}>즉시</option><option value="1" ${b.bo_use_approval?'selected':''}>승인제</option></select></td><td><button type="button" class="btn btn-accent" data-savebo="${esc(b.bo_table)}">저장</button>${b.bo_table!=='music'?` <button type="button" class="btn btn-danger" data-delbo="${esc(b.bo_table)}">삭제</button>`:''}</td></tr>`).join('')}</tbody></table></div>
      <h3>새 게시판 추가</h3>
      <form id="newBoardForm" class="stack-form" style="max-width:560px; margin-bottom:16px;"><div class="two-col"><input id="nbId" placeholder="ID (영문소문자-하이픈)" required/><input id="nbName" placeholder="게시판 이름" required/></div><input id="nbCats" placeholder="분류 (| 구분)" value="일반|추천"/><div class="two-col"><select id="nbSkin">${BOARD_SKINS.map((s)=>`<option value="${s.id}">${s.label}</option>`).join('')}</select><select id="nbAp"><option value="0">즉시 게시</option><option value="1">승인제</option></select></div><button class="btn btn-primary">게시판 추가</button></form>
      <div class="panel-head"><h3>게시글 / 승인 대기 관리 (${posts.length})</h3><div class="sub-tabs" style="margin:0;"><a class="idx-btn ${!statusFilter?'active':''}" href="/admin?tab=boards" data-link="/admin?tab=boards">전체</a><a class="idx-btn ${statusFilter==='pending'?'active':''}" href="/admin?tab=boards&wr_status=pending" data-link="/admin?tab=boards&wr_status=pending">승인 대기</a><a class="idx-btn ${statusFilter==='published'?'active':''}" href="/admin?tab=boards&wr_status=published" data-link="/admin?tab=boards&wr_status=published">공개</a><a class="idx-btn ${statusFilter==='hidden'?'active':''}" href="/admin?tab=boards&wr_status=hidden" data-link="/admin?tab=boards&wr_status=hidden">숨김</a></div></div>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>게시판</th><th>제목</th><th>승인 상태</th><th>작업</th></tr></thead><tbody>${posts.map((p) => `<tr><td>${esc(p.bo_table)}</td><td><a href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">${esc(p.wr_subject)}</a></td><td><span class="pill ${p.wr_status==='pending'?'pill-warn':''}">${esc(p.wr_status)}</span></td><td>${p.wr_status!=='published'?`<button type="button" class="btn btn-accent" data-pst="${p.wr_id}" data-val="published">승인</button> `:''}${p.wr_status!=='rejected'?`<button type="button" class="btn" data-pst="${p.wr_id}" data-val="rejected">반려</button> `:''}<button type="button" class="btn" data-pst="${p.wr_id}" data-val="hidden">숨김</button> <button type="button" class="btn btn-danger" data-delp="${p.wr_id}">삭제</button></td></tr>`).join('')}</tbody></table></div>`;
    main.querySelectorAll('[data-savebo]').forEach((b) => b.addEventListener('click', async () => { const id = b.dataset.savebo; await api(`/api/admin/boards/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ bo_subject: main.querySelector(`[data-bn="${CSS.escape(id)}"]`).value, bo_read_level: Number(main.querySelector(`[data-br="${CSS.escape(id)}"]`).value), bo_write_level: Number(main.querySelector(`[data-bw="${CSS.escape(id)}"]`).value), bo_skin: main.querySelector(`[data-skin="${CSS.escape(id)}"]`).value, bo_use_approval: Number(main.querySelector(`[data-ap="${CSS.escape(id)}"]`).value) }) }); toast(`${id} 저장 완료`); }));
    main.querySelectorAll('[data-delbo]').forEach((b) => b.addEventListener('click', async () => { if (!confirm('게시판을 삭제할까요?')) return; await api(`/api/admin/boards/${encodeURIComponent(b.dataset.delbo)}`, { method: 'DELETE' }); renderAdmin(params); }));
    $('#newBoardForm').addEventListener('submit', async (e) => { e.preventDefault(); await api('/api/admin/boards', { method: 'POST', body: JSON.stringify({ bo_table: $('#nbId').value.trim(), bo_subject: $('#nbName').value.trim(), bo_categories: $('#nbCats').value.trim(), bo_skin: $('#nbSkin').value, bo_use_approval: Number($('#nbAp').value) }) }); toast('게시판 추가 완료'); renderAdmin(params); });
    main.querySelectorAll('[data-pst]').forEach((b) => b.addEventListener('click', async () => { await api(`/api/posts/${b.dataset.pst}/status`, { method: 'PATCH', body: JSON.stringify({ wr_status: b.dataset.val }) }); toast(`상태 변경: ${b.dataset.val}`); renderAdmin(params); }));
    main.querySelectorAll('[data-delp]').forEach((b) => b.addEventListener('click', async () => { if (!confirm('삭제할까요?')) return; await api(`/api/posts/${b.dataset.delp}`, { method: 'DELETE' }); renderAdmin(params); }));
  } else if (tab === 'content') {
    const [{ stories }, { artists }] = await Promise.all([api('/api/eras'), api('/api/artists')]);
    main.innerHTML = `<h2>음악 콘텐츠 관리 (곡 · 아티스트 · 연도 스토리)</h2><p><a href="/write" data-link="/write" class="btn btn-accent">+ 새 곡/모음/글 등록</a></p>
      <h3>아티스트 추가 / 수정</h3>
      <form id="artistForm" class="stack-form" style="max-width:600px; margin-bottom:16px;"><div class="two-col"><input id="aSlug" placeholder="slug (예: iu)" required/><input id="aKo" placeholder="한글명" required/></div><div class="two-col"><input id="aEn" placeholder="영문명" required/><input id="aCountry" placeholder="국가코드 (KR/US)" value="KR"/></div><input id="aImg" placeholder="이미지 URL (https://i.ytimg.com/...)"/><textarea id="aBio" rows="2" placeholder="아티스트 소개"></textarea><button class="btn btn-primary">아티스트 저장</button></form>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>한글명</th><th>영문명</th><th>국가</th><th>관리</th></tr></thead><tbody>${artists.map((a) => `<tr><td>${esc(a.name_ko)}</td><td>${esc(a.name_en)}</td><td>${esc(a.country)}</td><td><button type="button" class="btn" data-edart="${esc(a.artist_slug)}">편집</button> <button type="button" class="btn btn-danger" data-delart="${esc(a.artist_slug)}">삭제</button></td></tr>`).join('')}</tbody></table></div>
      <h3 style="margin-top:18px;">연도별 스토리 추가 / 수정</h3>
      <form id="eraForm" class="stack-form" style="max-width:600px; margin-bottom:14px;"><input type="hidden" id="eId"/><div class="two-col"><input id="eYear" type="number" placeholder="연도 (예: 2025)" required/><input id="eCat" placeholder="분류 (예: 2025년 베스트 팝)"/></div><input id="eTitle" placeholder="키워드 제목" required/><textarea id="eStory" rows="2" placeholder="그 해의 음악 흐름 스토리"></textarea><button class="btn btn-primary" id="eSubmitBtn">연도 스토리 저장</button></form>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>연도</th><th>키워드 제목</th><th>관리</th></tr></thead><tbody>${stories.map((e) => `<tr><td><strong>${e.year}</strong></td><td>${esc(e.keyword_title)}</td><td><button type="button" class="btn" data-edera="${e.era_id}">편집</button> <button type="button" class="btn btn-danger" data-delera="${e.era_id}">삭제</button></td></tr>`).join('')}</tbody></table></div>`;
    $('#artistForm').addEventListener('submit', async (e) => { e.preventDefault(); await api('/api/admin/artists', { method: 'POST', body: JSON.stringify({ artist_slug: $('#aSlug').value.trim(), name_ko: $('#aKo').value.trim(), name_en: $('#aEn').value.trim(), country: $('#aCountry').value.trim(), image_url: $('#aImg').value.trim(), bio: $('#aBio').value.trim() }) }); toast('아티스트 저장 완료'); renderAdmin(params); });
    main.querySelectorAll('[data-edart]').forEach((b) => b.addEventListener('click', () => { const a = artists.find((x) => x.artist_slug === b.dataset.edart); if (!a) return; $('#aSlug').value = a.artist_slug; $('#aKo').value = a.name_ko; $('#aEn').value = a.name_en; $('#aCountry').value = a.country; $('#aImg').value = a.image_url; $('#aBio').value = a.bio; $('#aSlug').focus(); }));
    main.querySelectorAll('[data-delart]').forEach((b) => b.addEventListener('click', async () => { await api(`/api/admin/artists/${encodeURIComponent(b.dataset.delart)}`, { method: 'DELETE' }); renderAdmin(params); }));
    $('#eraForm').addEventListener('submit', async (e) => { e.preventDefault(); const eid = $('#eId').value; const payload = { year: Number($('#eYear').value), category_label: $('#eCat').value, keyword_title: $('#eTitle').value, story_text: $('#eStory').value }; if (eid) await api(`/api/admin/eras/${eid}`, { method: 'PUT', body: JSON.stringify(payload) }); else await api('/api/admin/eras', { method: 'POST', body: JSON.stringify(payload) }); toast('연도 스토리 저장 완료'); renderAdmin(params); });
    main.querySelectorAll('[data-edera]').forEach((b) => b.addEventListener('click', () => { const s = stories.find((x) => x.era_id === Number(b.dataset.edera)); if (!s) return; $('#eId').value = s.era_id; $('#eYear').value = s.year; $('#eCat').value = s.category_label; $('#eTitle').value = s.keyword_title; $('#eStory').value = s.story_text; $('#eYear').focus(); }));
    main.querySelectorAll('[data-delera]').forEach((b) => b.addEventListener('click', async () => { await api(`/api/admin/eras/${b.dataset.delera}`, { method: 'DELETE' }); renderAdmin(params); }));
  } else if (tab === 'tools') {
    main.innerHTML = `<h2>도구 · 자동화</h2>
      <div class="story-box"><h3>YouTube 깨진 영상 oEmbed 일괄 점검</h3><button type="button" id="btnCheckYt" class="btn btn-accent">지금 점검 실행 (20건)</button><p id="ytRes" style="font-size:13px; color:var(--muted);"></p></div>
      <div class="story-box"><h3>CSV / JSON 일괄 등록 (따옴표·쉼표 안전 파서)</h3><form id="impForm" class="stack-form"><div class="two-col"><select id="impBo"><option value="music">music</option>${MAGAZINE_BOARDS.map((b)=>`<option value="${b.id}">${b.label}</option>`).join('')}</select><select id="impFmt"><option value="csv">CSV</option><option value="json">JSON</option></select></div><textarea id="impData" rows="5" placeholder="wr_subject,wr_artist,ca_name,wr_youtube_id,release_year"></textarea><button class="btn btn-primary">일괄 가져오기</button></form><p id="impRes" style="font-size:13px; color:var(--muted);"></p></div>`;
    $('#btnCheckYt').addEventListener('click', async () => { $('#ytRes').textContent = '점검 중...'; const r = await api('/api/admin/check-youtube', { method: 'POST' }); $('#ytRes').textContent = `완료: ${r.checked.length}건 중 깨진 영상 ${r.checked.filter((x) => x.status === 'broken').length}건`; });
    $('#impForm').addEventListener('submit', async (e) => { e.preventDefault(); const fmt = $('#impFmt').value; const raw = $('#impData').value.trim(); const payload = { bo_table: $('#impBo').value, ...(fmt === 'csv' ? { format: 'csv', data: raw } : { format: 'json', items: JSON.parse(raw) }) }; const r = await api('/api/admin/import', { method: 'POST', body: JSON.stringify(payload) }); $('#impRes').textContent = `등록: ${r.inserted}건 / 건너뜀: ${r.skipped || 0}건`; toast(`등록 ${r.inserted}건 완료`); });
  } else if (tab === 'shop') {
    main.innerHTML = `<h2>쇼핑몰 관리 (추후 영카트형 확장 예약)</h2><p style="color:var(--muted);">현재 <code>shop_enabled=0</code> 상태이므로 사용자 UI에는 노출되지 않습니다.</p><div class="story-box"><ul><li><code>shop_products</code> / <code>shop_cart</code> / <code>shop_orders</code> 스키마 준비 완료</li><li>추후 연동 예정: 쿠폰·포인트 결제 훅, 토스페이먼츠 / 포트원 / Stripe API</li></ul></div>`;
  }
}

function renderStaticInfo(type) {
  const map = { about: ['사이트 소개', '전 세계의 명곡과 아티스트를 탐색하는 글로벌 음악 디렉토리입니다.'], privacy: ['개인정보처리방침', '최소 정보만 수집하며 PBKDF2-SHA256으로 암호화합니다.'], terms: ['이용약관', '저작권을 침해하는 가사 전문 게시를 금지합니다.'], contact: ['문의하기', '제휴 및 저작권 문의는 운영팀으로 연락해 주세요.'] };
  const [title, body] = map[type] || map.about;
  root().innerHTML = `<div class="panel detail-layout"><h1>${title}</h1><p>${body}</p></div>`;
}

// =====================================================================
// Router & Global Bindings
// =====================================================================

async function renderRoute() {
  const path = location.pathname; const params = new URLSearchParams(location.search);
  try {
    if (path === '/' || path === '/index.html') await renderHome();
    else if (path === '/charts') await renderCharts(params);
    else if (path === '/artists') await renderArtists(params);
    else if (path.startsWith('/artist/')) await renderArtistDetail(path.replace('/artist/', ''));
    else if (path === '/eras') await renderEras();
    else if (path === '/discover') await renderDiscovery(params);
    else if (path.startsWith('/board/')) await renderBoard(path.replace('/board/', ''));
    else if (path.startsWith('/song/')) await renderSongDetail(Number(path.replace('/song/', '')));
    else if (path === '/my-music') await renderMyMusic(params);
    else if (path === '/login' || path === '/register') renderLogin(params);
    else if (path === '/write') await renderWrite(params);
    else if (path === '/account') await renderAccount();
    else if (path === '/admin') await renderAdmin(params);
    else if (['/about', '/privacy', '/terms', '/contact'].includes(path)) renderStaticInfo(path.slice(1));
    else if (path === '/sitemap') renderSitemap();
    else await renderHome();
  } catch (err) { root().innerHTML = `<div class="panel"><h2>페이지를 불러올 수 없습니다</h2><p>${esc(err.message)}</p></div>`; }
}

document.addEventListener('click', (e) => { const link = e.target.closest('a[data-link]'); if (!link) return; e.preventDefault(); navigate(link.dataset.link); });
window.addEventListener('popstate', renderRoute);

$('#mobileMenuBtn').addEventListener('click', () => $('#headerUserMenu').classList.toggle('open'));
$('#langToggleBtn').addEventListener('click', () => {
  state.lang = state.lang === 'ko' ? 'en' : 'ko';
  const dict = I18N[state.lang];
  // v5.1: 동적 내비게이션 메뉴 — data-nav-id 기준으로 번역
  document.querySelectorAll('.main-nav a').forEach((a) => {
    const id = a.dataset.navId || '';
    if (dict[id]) a.textContent = dict[id];
  });
  toast(`언어 슬롯 전환: ${state.lang.toUpperCase()}`);
});
$('#themeToggleBtn').addEventListener('click', () => { const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = next; localStorage.setItem('mp_theme', next); });
$('#navLogout').addEventListener('click', async () => { await api('/api/auth/logout', { method: 'POST' }); state.user = null; updateNavAuth(); toast('로그아웃되었습니다.'); navigate('/'); });

// 동라디오 Controls
$('#dongRadioBtn').addEventListener('click', () => openDongRadio(null));
$('#radioPrevBtn').addEventListener('click', () => { state.radio.errorCount = 0; playRadioTrack(state.radio.index - 1); });
$('#radioNextBtn').addEventListener('click', () => {
  state.radio.errorCount = 0;
  const r = state.radio;
  const list = r.queues[r.qTab] || [];
  if (!list.length) { toast('재생 목록이 비어 있습니다.'); return; }
  if (r.mode === 'shuffle') {
    const idx = pickRandomIndexExcluding(list, r.current && r.current.wr_id);
    if (idx >= 0) playRadioTrack(idx);
    return;
  }
  playRadioTrack(r.index + 1);
});
// 가운데 버튼 = 재생 모드 4단계 순환 (순차 반복 → 한곡 반복 → 랜덤 재생 → 한 번 재생)
$('#radioShuffleBtn').addEventListener('click', () => {
  const i = RADIO_MODES.findIndex((m) => m.id === state.radio.mode);
  setRadioMode(RADIO_MODES[(i + 1) % RADIO_MODES.length].id, true);
});
$('#radioPlayBtn').addEventListener('click', toggleRadioPlay);
$('#radioLikeBtn').addEventListener('click', async () => { if (!state.radio.current) return; if (!state.user) { toast('로그인 후 즐겨찾기에 담을 수 있습니다.'); return; } const r = await api(`/api/favorites/${state.radio.current.wr_id}`, { method: 'POST' }); $('#radioLikeBtn').textContent = r.favorited ? '♥' : '♡'; toast(r.favorited ? '즐겨찾기 추가' : '즐겨찾기 해제'); });
$('#radioCollapseBtn').addEventListener('click', () => {
  const bar = $('#radioPlayerBar');
  state.radio.collapsed = !state.radio.collapsed;
  bar.classList.toggle('collapsed', state.radio.collapsed);
  state.radio.drawerOpen = false;
  $('#radioCollapseBtn').textContent = state.radio.collapsed ? '펼치기' : '접기';
  // 접을 때는 반드시 영상 정지(숨김 재생 금지 — YouTube 정책 준수)
  if (state.radio.collapsed) {
    stopRadioPlayback();
    toast('접기: 영상이 숨겨져 재생을 일시정지했어요');
  }
  renderRadioDrawerState();
  syncRadioHeight();
});
$('#radioCloseBtn').addEventListener('click', () => {
  state.radio.open = false;
  state.radio.drawerOpen = false;
  stopRadioPlayback();
  teardownRadioPlayer(); // v4.8: 닫기 = iframe 제거 (숨은 iframe 이 페이지를 중복 로드하지 않도록)
  setVisible($('#radioPlayerBar'), false);
  renderRadioDrawerState();
  syncRadioHeight();
});
// 목록 탭 변경 시: 새 목록의 1번 곡(셔플이면 랜덤 1곡) 즉시 재생
document.querySelectorAll('.rd-tab').forEach((btn) => btn.addEventListener('click', () => {
  const nextTab = btn.dataset.qtab;
  if (nextTab === state.radio.qTab) { renderRadioQueue(); return; }
  state.radio.qTab = nextTab;
  renderRadioQueue();
  autoPlayTabQueue(nextTab);
}));
// Mobile drawer tabs (📊차트 · 🆕최신 · 🎧모음 · ♥즐겨찾기): 같은 버튼 다시 누르면 닫힘
document.querySelectorAll('.rm-tab').forEach((btn) => btn.addEventListener('click', () => {
  const tab = btn.dataset.mdrawer;
  if (state.radio.drawerOpen && state.radio.qTab === tab) {
    state.radio.drawerOpen = false;
    renderRadioQueue();
    return;
  }
  const changed = state.radio.qTab !== tab;
  state.radio.qTab = tab;
  state.radio.drawerOpen = true;
  renderRadioQueue();
  if (changed) autoPlayTabQueue(tab);
}));
$('#radioDrawerClose').addEventListener('click', () => { state.radio.drawerOpen = false; renderRadioQueue(); });
window.addEventListener('resize', () => {
  if (state.radio.drawerOpen && !isMobileRadioViewport()) { state.radio.drawerOpen = false; renderRadioDrawerState(); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.radio.drawerOpen) { state.radio.drawerOpen = false; renderRadioDrawerState(); }
});
$('#radioEraFilter').addEventListener('change', (e) => { state.radio.era = e.target.value; loadRadioQueue({ autoPlay: true }); });
$('#radioGenreFilter').addEventListener('change', (e) => { state.radio.genre = e.target.value; loadRadioQueue({ autoPlay: true }); });

// Search
let suggestTimer;
$('#globalSearchInput').addEventListener('input', (e) => {
  const q = e.target.value.trim(); const box = $('#searchSuggest'); clearTimeout(suggestTimer);
  if (!q) { setVisible(box, false); return; }
  suggestTimer = setTimeout(async () => {
    const d = await api(`/api/search/suggest?q=${encodeURIComponent(q)}`);
    box.innerHTML = [...(d.artists || []).map((a) => `<a class="suggest-item" href="/artist/${esc(a.artist_slug)}" data-link="/artist/${esc(a.artist_slug)}"><img src="${esc(a.image_url)}" alt="" loading="lazy" /><div><strong>${esc(a.name_ko)}</strong></div></a>`), ...(d.songs || []).map((s) => `<a class="suggest-item" href="/song/${s.wr_id}" data-link="/song/${s.wr_id}"><img src="${ytThumb(s.wr_youtube_id)}" alt="" loading="lazy" /><div><strong>${esc(s.wr_subject)}</strong></div></a>`)].join('') || '<div class="suggest-item">검색 결과 없음</div>';
    setVisible(box, true);
  }, 180);
});
$('#globalSearchForm').addEventListener('submit', (e) => { e.preventDefault(); const q = $('#globalSearchInput').value.trim(); setVisible($('#searchSuggest'), false); if (q) { navigate(`/search?q=${encodeURIComponent(q)}`); api('/api/search/log', { method: 'POST', body: JSON.stringify({ q }) }).catch(() => {}); } });

// =====================================================================
// 보기 모드 전환 (푸터: 📱 모바일 모드 / 💻 PC 모드 / 자동) — localStorage mp_view_mode
//   pc     → <meta viewport> width=1280 + html[data-view-mode="pc"] (폰에서도 PC 2단 포털 그대로 축소)
//   mobile → width=device-width + html[data-view-mode="mobile"]     (PC에서는 390px 모바일 미리보기)
//   auto   → 반응형 그대로 (기본값)
// =====================================================================

const VIEW_MODE_KEY = 'mp_view_mode';
function normalizeViewMode(v) { return (v === 'pc' || v === 'mobile') ? v : 'auto'; }
function getSavedViewMode() { try { return normalizeViewMode(localStorage.getItem(VIEW_MODE_KEY)); } catch { return 'auto'; } }
function isMobileViewportNow() { return typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 720px)').matches : window.innerWidth <= 720; }
function effectiveViewMode(mode) { return mode === 'auto' ? (isMobileViewportNow() ? 'mobile' : 'pc') : mode; }
function syncViewModeUi(mode) {
  const eff = effectiveViewMode(mode);
  document.querySelectorAll('#viewModeSwitch [data-view-mode]').forEach((btn) => {
    const v = btn.dataset.viewMode;
    if (v === 'auto') {
      btn.classList.toggle('is-auto', mode === 'auto');
      btn.setAttribute('aria-pressed', mode === 'auto' ? 'true' : 'false');
    } else {
      const on = (v === eff);
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  });
}
function applyViewMode(mode) {
  const m = normalizeViewMode(mode);
  document.documentElement.dataset.viewMode = m;
  const meta = document.querySelector('meta[name="viewport"]');
  if (meta) meta.setAttribute('content', m === 'pc' ? 'width=1280' : 'width=device-width, initial-scale=1.0');
  syncViewModeUi(m);
  if (!(m === 'mobile' || isMobileViewportNow())) resetHeaderHiddenClass();
  try { syncRadioHeight(); } catch {}
}
function setViewMode(mode, notify = true) {
  const m = normalizeViewMode(mode);
  try { localStorage.setItem(VIEW_MODE_KEY, m); } catch {}
  applyViewMode(m);
  if (notify) {
    if (m === 'pc') toast('💻 PC 모드 — PC 화면(1280px)으로 표시합니다.');
    else if (m === 'mobile') toast('📱 모바일 모드 — 모바일 화면(390px)으로 표시합니다.');
    else toast('화면 크기에 맞춰 자동으로 전환합니다.');
  }
  if (state.radio.drawerOpen && !isMobileRadioViewport()) { state.radio.drawerOpen = false; renderRadioDrawerState(); }
}
document.querySelectorAll('#viewModeSwitch [data-view-mode]').forEach((btn) => {
  btn.addEventListener('click', () => setViewMode(btn.dataset.viewMode));
});
if (typeof window.matchMedia === 'function') {
  const vmmq = window.matchMedia('(max-width: 720px)');
  const onViewportChange = () => { if (getSavedViewMode() === 'auto') syncViewModeUi('auto'); };
  if (vmmq.addEventListener) vmmq.addEventListener('change', onViewportChange);
  else if (vmmq.addListener) vmmq.addListener(onViewportChange);
  window.addEventListener('resize', onViewportChange);
}

// =====================================================================
// v4.6 모바일 스크롤 시 상단 헤더 자동 숨김/복귀
//   · 모바일(≤720px 또는 data-view-mode="mobile")에서 아래로 스크롤(scrollY > 80)하면 헤더를 위로 숨김(translateY(-100%))
//   · 위로 스크롤하거나 맨 위 근처(scrollY ≤ 40)면 다시 표시
//   · 검색 입력 중 / 검색 제안 열림 / 사용자 메뉴 열림 / 동라디오 드로어 열림 중에는 숨기지 않음
// =====================================================================
function isMobileHeaderMode() {
  return isMobileViewportNow() || document.documentElement.dataset.viewMode === 'mobile';
}
function resetHeaderHiddenClass() {
  const header = document.querySelector('.site-header');
  if (header) header.classList.remove('header-hidden');
}
(function initMobileHeaderAutoHide() {
  const header = document.querySelector('.site-header');
  if (!header) return;
  let lastY = Math.max(0, window.scrollY || 0);
  let ticking = false;
  const keepVisible = () => {
    const ae = document.activeElement;
    if (ae && (ae.id === 'globalSearchInput' || (header.contains(ae) && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')))) return true;
    const sb = document.querySelector('#searchSuggest');
    if (sb && !sb.hidden) return true;
    const um = document.querySelector('#headerUserMenu');
    if (um && um.classList.contains('open')) return true;
    if (state.radio.drawerOpen) return true;
    return false;
  };
  function onScroll() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(() => {
      ticking = false;
      const y = Math.max(0, window.scrollY || 0);
      const dy = y - lastY;
      if (!isMobileHeaderMode()) { header.classList.remove('header-hidden'); lastY = y; return; }
      if (y <= 40 || keepVisible()) header.classList.remove('header-hidden');
      else if (dy > 2 && y > 80) header.classList.add('header-hidden');
      else if (dy < -2) header.classList.remove('header-hidden');
      lastY = y;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { if (!isMobileHeaderMode()) header.classList.remove('header-hidden'); });
})();

(async function init() {
  const savedTheme = localStorage.getItem('mp_theme'); if (savedTheme) document.documentElement.dataset.theme = savedTheme;
  applyViewMode(getSavedViewMode());
  // v5.1 성능: 캐시된 공용 설정(/api/settings)을 서버 응답보다 먼저 즉시 적용 (localStorage SWR)
  const cachedSt = swrRead('/api/settings');
  if (cachedSt && cachedSt.settings) { state.settings = cachedSt.settings; state.auth = cachedSt.auth || {}; applyNavMenu(); }
  // /api/auth/me 와 /api/settings 는 동시 호출 — 설정 응답은 첫 화면을 블로킹하지 않는다
  const pMe = api('/api/auth/me').catch(() => ({ user: null }));
  const pSt = api('/api/settings').then((st) => {
    state.settings = st.settings || {}; state.auth = st.auth || {};
    swrWrite('/api/settings', st);
    if (state.settings.site_name) { const bn = $('#brandSiteName'); if (bn) bn.textContent = state.settings.site_name; }
    applyNavMenu();
    return st;
  }).catch(() => null);
  applyRadioModeUi();
  const path0 = location.pathname;
  const needsUserFirst = ['/admin', '/account', '/messages', '/my-music', '/write', '/login', '/register', '/eras', '/market', '/audio-market', '/cart', '/my-purchases', '/promote'].some((p) => path0 === p || path0.startsWith(p + '/'))
    || path0.startsWith('/song/') || path0.startsWith('/board/') || path0.startsWith('/member/');
  if (needsUserFirst) {
    const me = await pMe; state.user = me.user || null; updateNavAuth();
    await renderRoute();
  } else {
    // 공개 페이지(홈·차트·컬렉션·장르·아티스트·발견·검색·장비샵 등)는 본문 API 를 /api/auth/me 와 병렬로 시작
    const routeP = renderRoute();
    const me = await pMe; state.user = me.user || null; updateNavAuth();
    await routeP;
  }
  pSt.then((st) => { if (st) applyNavMenu(); });
  initNoticeStripAndPopup();
})();

// =====================================================================
// v4.0 리자 최종 완성판 — 쪽지 · 스크랩 · 신고 · 문의 · 장르/컬렉션/검색 허브
//   · 관리자 8탭(신고·문의·보안) · 회원 관리자 메모
// (아래 함수 선언은 위쪽의 같은 이름 함수를 뒤에서 덮어쓴다)
// =====================================================================

function updateNavAuth() {
  const loggedIn = Boolean(state.user);
  const isAdmin = loggedIn && state.user.mb_level >= 10;
  setVisible($('#navLogin'), !loggedIn);
  setVisible($('#navLogout'), loggedIn);
  setVisible($('#navMyMusic'), loggedIn);
  setVisible($('#navWrite'), loggedIn);
  setVisible($('#navAccount'), loggedIn);
  setVisible($('#navAdmin'), isAdmin);
  setVisible($('#navMessages'), loggedIn);
  setVisible($('#mobileMenuBtn'), loggedIn);
  // v4.9: 헤더에 내 아이콘·닉네임·레벨 배지 표시
  if (loggedIn) {
    const acc = $('#navAccount');
    if (acc) {
      acc.innerHTML = `${iconHtml(state.user.mb_icon)}<span class="nav-user-nick">${esc(state.user.mb_nick || state.user.mb_id)}</span>${badgeHtml(state.user.mb_level)}`;
      acc.title = `내 계정 (${state.user.mb_id})`;
    }
    refreshUnreadBadge();
    loadBlockedIds();
  } else {
    const b = $('#navMsgBadge'); if (b) setVisible(b, false);
    state.blocked = new Set();
  }
}

async function refreshUnreadBadge() {
  if (!state.user) return;
  try {
    const d = await api('/api/messages/unread');
    const b = $('#navMsgBadge');
    if (!b) return;
    const total = Number(d.count || 0) + Number(d.chat_count || 0);
    b.textContent = String(total);
    setVisible(b, total > 0);
  } catch {}
}

// --- 장르관 -------------------------------------------------------------

async function renderGenres() {
  const data = await api('/api/genres');
  const gs = data.genres || [];
  root().innerHTML = `<div class="panel">
    <div class="panel-head"><h2>장르관 <span class="pill">${gs.length}개 장르</span></h2><a class="more-link" href="/charts?tab=genre" data-link="/charts?tab=genre">장르별 차트 →</a></div>
    <p style="color:var(--muted); margin-top:0;">장르를 고르면 해당 장르의 인기곡과 차트로 이어집니다.</p>
    <div class="genre-grid">${gs.map((g) => `
      <section class="genre-card">
        <div class="genre-head">
          <h3><a href="/charts?tab=genre&filter=${encodeURIComponent(g.ca_name)}" data-link="/charts?tab=genre&filter=${encodeURIComponent(g.ca_name)}">${esc(g.ca_name)}</a></h3>
          <span class="pill">${g.cnt}곡</span>
        </div>
        <div class="genre-mini">${(g.top || []).map((s) => `<a class="genre-mini-item" href="/song/${s.wr_id}" data-link="/song/${s.wr_id}">${validYtId(s.wr_youtube_id) ? `<img src="${ytThumb(s.wr_youtube_id)}" alt="" loading="lazy"/>` : ''}<span>${esc(s.wr_subject)}</span><small>${esc(s.wr_artist || '')}</small></a>`).join('')}</div>
        <a class="more-link" href="/charts?tab=genre&filter=${encodeURIComponent(g.ca_name)}" data-link="/charts?tab=genre&filter=${encodeURIComponent(g.ca_name)}">차트 보기 →</a>
      </section>`).join('') || '<p>등록된 장르가 없습니다.</p>'}</div>
  </div>`;
}

// --- 컬렉션(테마)관 --------------------------------------------------------

async function renderCollections(params) {
  const slug = params?.get('c') || '';
  // 컬렉션 상세 — 컬렉션을 클릭하면 해당 분위기·목적 필터로 걸러진 전체 목록을 보여준다
  if (slug) {
    const data = await api(`/api/collections?slug=${encodeURIComponent(slug)}`);
    const c = data.collection;
    const items = c.items || [];
    root().innerHTML = `<div class="panel">
      <div class="panel-head"><h2>${esc(c.title)} <span class="pill">${c.cnt}곡</span></h2><a class="more-link" href="/collections" data-link="/collections">← 컬렉션 전체</a></div>
      <p style="color:var(--muted); margin-top:0;">${esc(c.desc)}</p>
      <div class="card-grid">${items.map(songCardHtml).join('') || '<p>조건에 맞는 곡이 없습니다.</p>'}</div>
    </div>`;
    return;
  }
  const data = await api('/api/collections');
  const cols = data.collections || [];
  root().innerHTML = `<div class="panel">
    <div class="panel-head"><h2>컬렉션 · 분위기·상황·목적별 선곡</h2><a class="more-link" href="/discover?tab=tags" data-link="/discover?tab=tags">태그 전체 →</a></div>
    <p style="color:var(--muted); margin-top:0;">장르·시대와 겹치지 않는 분위기·상황·목적별 추천 모음입니다.</p>
    ${cols.map((c) => `<section class="collection-block">
      <div class="panel-head"><h3 style="margin:0; font-size:16px;"><a href="/collections?c=${encodeURIComponent(c.slug)}" data-link="/collections?c=${encodeURIComponent(c.slug)}">${esc(c.title)}</a> <span class="pill">${c.cnt}곡</span></h3><span style="font-size:12.5px; color:var(--muted);">${esc(c.desc)}</span><a class="more-link" href="/collections?c=${encodeURIComponent(c.slug)}" data-link="/collections?c=${encodeURIComponent(c.slug)}">전체 보기 →</a></div>
      <div class="card-grid">${c.top.map(songCardHtml).join('')}</div>
    </section>`).join('') || '<p>컬렉션이 없습니다.</p>'}
    <h3 style="margin-top:8px;">태그로 찾기</h3>
    <div class="tag-cloud">${(data.tags || []).map((t) => `<a class="idx-btn" href="/discover?tab=tags&tag=${encodeURIComponent(t.name)}" data-link="/discover?tab=tags&tag=${encodeURIComponent(t.name)}">#${esc(t.name)} (${t.cnt})</a>`).join('')}</div>
  </div>`;
}

// --- 통합 검색 (/search) ---------------------------------------------------

async function renderSearch(params) {
  const q = (params.get('q') || '').trim();
  const kw = await api('/api/search/popular').catch(() => ({ keywords: [] }));
  const kwList = kw.keywords || [];
  const kwHtml = kwList.length
    ? `<div class="tag-cloud">${kwList.map((k) => `<a class="idx-btn" href="/search?q=${encodeURIComponent(k.keyword)}" data-link="/search?q=${encodeURIComponent(k.keyword)}">🔥 ${esc(k.keyword)} <small>${k.cnt}</small></a>`).join('')}</div>`
    : '<p style="color:var(--muted); font-size:13px;">아직 검색 기록이 쌓이지 않았습니다.</p>';
  if (!q) {
    root().innerHTML = `<div class="panel"><div class="panel-head"><h2>통합 검색</h2></div>
      <p style="color:var(--muted); margin-top:0;">곡 제목·가수·태그·매거진 글을 한 번에 찾습니다. 위 검색창에 입력해 보세요.</p>
      <h3>인기 검색어 (최근 7일)</h3>${kwHtml}</div>`;
    return;
  }
  const [songsRes, artRes] = await Promise.all([
    api(`/api/posts?q=${encodeURIComponent(q)}&limit=40`),
    api(`/api/artists?q=${encodeURIComponent(q)}`),
  ]);
  api('/api/search/log', { method: 'POST', body: JSON.stringify({ q }) }).catch(() => {});
  const artists = artRes.artists || [];
  const posts = songsRes.posts || [];
  const articles = posts.filter((p) => p.bo_table !== 'music');
  root().innerHTML = `<div class="panel"><div class="panel-head"><h2>"${esc(q)}" 검색 결과</h2><span class="pill">곡 ${songsRes.total} · 아티스트 ${artists.length}</span></div>
    ${artists.length ? `<h3>아티스트</h3><div class="tag-cloud">${artists.map((a) => `<a class="idx-btn" href="/artist/${esc(a.artist_slug)}" data-link="/artist/${esc(a.artist_slug)}">${esc(a.name_ko)} (${esc(a.name_en)})</a>`).join('')}</div>` : ''}
    <h3>곡 (${songsRes.total})</h3>
    <div class="card-grid">${posts.map(songCardHtml).join('') || '<p>일치하는 곡이 없습니다.</p>'}</div>
    <h3 style="margin-top:16px;">인기 검색어</h3>${kwHtml}</div>`;
}

// --- 쪽지함 (/messages) ---------------------------------------------------

async function renderMessages(params) {
  if (!state.user) { navigate('/login'); return; }
  if (params.get('tab') === 'chat') { await renderChat(params); return; }
  const view = params.get('view');
  if (view) {
    const d = await api(`/api/messages/${encodeURIComponent(view)}`);
    const m = d.message;
    const backBox = d.role === 'receiver' ? 'inbox' : 'sent';
    const replyTo = d.role === 'receiver' ? m.sender_id : m.receiver_id;
    root().innerHTML = `<div class="panel detail-layout">
      <div class="detail-top"><a class="btn" href="/messages?box=${backBox}" data-link="/messages?box=${backBox}">← 쪽지함</a>
        <div class="detail-owner-actions"><a class="btn btn-accent" href="/messages?compose=1&to=${encodeURIComponent(replyTo)}" data-link="/messages?compose=1&to=${encodeURIComponent(replyTo)}">답장</a><button type="button" id="msgDeleteBtn" class="btn btn-danger">삭제</button></div></div>
      <h2 style="margin:6px 0;">${esc(m.msg_subject)}</h2>
      <p style="color:var(--muted); font-size:13px; margin:0 0 12px;">보낸 사람 <strong>${esc(m.sender_nick || m.sender_id)}</strong> → 받는 사람 <strong>${esc(m.receiver_nick || m.receiver_id)}</strong> · ${esc(String(m.created_at).slice(0, 16))}</p>
      <div class="story-box" style="white-space:pre-wrap;">${esc(m.msg_content)}</div></div>`;
    $('#msgDeleteBtn').addEventListener('click', async () => {
      if (!confirm('쪽지를 삭제할까요?')) return;
      await api(`/api/messages/${encodeURIComponent(view)}`, { method: 'DELETE' });
      toast('삭제되었습니다.'); refreshUnreadBadge(); navigate(`/messages?box=${backBox}`);
    });
    refreshUnreadBadge();
    return;
  }
  if (params.get('compose') !== null) {
    const to = params.get('to') || '';
    root().innerHTML = `<div class="panel detail-layout"><div class="panel-head"><h2>쪽지 쓰기</h2><a class="more-link" href="/messages" data-link="/messages">← 받은 쪽지함</a></div>
      <form id="msgForm" class="stack-form">
        <label>받는 사람 (아이디 또는 닉네임) <input id="msgTo" required value="${esc(to)}" autocomplete="off"/></label>
        <div id="msgToSuggest" class="tag-cloud" style="margin:-4px 0 4px;"></div>
        <label>제목 <input id="msgSubject" maxlength="100" placeholder="(제목 없음)"/></label>
        <label>내용 <textarea id="msgContent" rows="6" required maxlength="2000"></textarea></label>
        <button class="btn btn-accent" type="submit">쪽지 보내기</button>
      </form></div>`;
    let t;
    $('#msgTo').addEventListener('input', (e) => {
      clearTimeout(t);
      const q = e.target.value.trim();
      const box = $('#msgToSuggest');
      if (!q) { box.innerHTML = ''; return; }
      t = setTimeout(async () => {
        const r = await api(`/api/members/search?q=${encodeURIComponent(q)}`).catch(() => ({ members: [] }));
        box.innerHTML = (r.members || []).map((m) => `<button type="button" class="idx-btn" data-pickto="${esc(m.mb_id)}">${esc(m.mb_nick)} (${esc(m.mb_id)})</button>`).join('');
        box.querySelectorAll('[data-pickto]').forEach((b) => b.addEventListener('click', () => { $('#msgTo').value = b.dataset.pickto; box.innerHTML = ''; }));
      }, 200);
    });
    $('#msgForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const r = await api('/api/messages', { method: 'POST', body: JSON.stringify({ to: $('#msgTo').value.trim(), msg_subject: $('#msgSubject').value.trim(), msg_content: $('#msgContent').value.trim() }) });
        toast(`${r.receiver}님에게 쪽지를 보냈습니다.`);
        navigate('/messages?box=sent');
      } catch (err) { toast(err.message); }
    });
    return;
  }
  const box = params.get('box') === 'sent' ? 'sent' : 'inbox';
  const page = Math.max(1, Number(params.get('page') || 1));
  const data = await api(`/api/messages?box=${box}&page=${page}`);
  const items = data.items || [];
  const pages = Math.max(1, Math.ceil((data.total || 0) / (data.limit || 20)));
  root().innerHTML = `<div class="panel">
    <div class="panel-head"><h2>쪽지함 ${data.unread ? `<span class="pill pill-warn">안 읽은 쪽지 ${data.unread}</span>` : ''}</h2><a class="btn btn-accent" href="/messages?compose=1" data-link="/messages?compose=1">+ 쪽지 쓰기</a></div>
    ${messagesTopTabs('inbox')}
    <div class="sub-tabs"><a class="tab-btn ${box === 'inbox' ? 'active' : ''}" href="/messages?box=inbox" data-link="/messages?box=inbox">받은 쪽지 (${box === 'inbox' ? data.total : ''})</a><a class="tab-btn ${box === 'sent' ? 'active' : ''}" href="/messages?box=sent" data-link="/messages?box=sent">보낸 쪽지</a></div>
    <div class="table-scroll"><table class="data-table"><thead><tr><th>${box === 'inbox' ? '보낸 사람' : '받는 사람'}</th><th>제목</th><th>일시</th></tr></thead><tbody>${items.map((m) => `<tr><td>${esc(box === 'inbox' ? (m.sender_nick || m.sender_id) : (m.receiver_nick || m.receiver_id))}</td><td><a href="/messages?view=${m.msg_id}" data-link="/messages?view=${m.msg_id}">${box === 'inbox' && !m.is_read ? '<span class="pill pill-warn">새 쪽지</span> ' : ''}${esc(m.msg_subject)}</a></td><td>${esc(String(m.created_at).slice(0, 16))}</td></tr>`).join('') || '<tr><td colspan="3" style="color:var(--muted);">쪽지가 없습니다.</td></tr>'}</tbody></table></div>
    ${pages > 1 ? `<div class="tag-cloud" style="margin-top:10px;">${Array.from({ length: pages }, (_, i) => `<a class="idx-btn ${page === i + 1 ? 'active' : ''}" href="/messages?box=${box}&page=${i + 1}" data-link="/messages?box=${box}&page=${i + 1}">${i + 1}</a>`).join('')}</div>` : ''}
  </div>`;
}

// --- v4.9: 쪽지함 상단 탭 (받은 쪽지 / 1:1 채팅) -----------------------------
function messagesTopTabs(active) {
  return `<div class="sub-tabs msg-top-tabs"><a class="tab-btn ${active === 'inbox' ? 'active' : ''}" href="/messages?box=inbox" data-link="/messages?box=inbox">📩 쪽지함</a><a class="tab-btn ${active === 'chat' ? 'active' : ''}" href="/messages?tab=chat" data-link="/messages?tab=chat">💬 1:1 채팅</a></div>`;
}

function chatDateLabel(s) {
  const str = String(s || '').slice(0, 16);
  return str;
}

async function renderChat(params) {
  cleanupChatPoll();
  const to = (params.get('to') || '').trim();
  const me = state.user.mb_id;
  if (to && to !== me) {
    // 대화 화면 — 이 화면이 열려 있는 동안만 가볍게 폴링
    let data;
    try { data = await api(`/api/chats/${encodeURIComponent(to)}/messages`); }
    catch (err) { root().innerHTML = `<div class="panel detail-layout"><div class="notice-box">${esc(err.message)}</div><a class="btn" href="/messages?tab=chat" data-link="/messages?tab=chat">← 1:1 채팅 목록</a></div>`; return; }
    const peer = data.peer;
    const canSend = !data.blocked_by_me && !data.blocked_me;
    const notice = data.blocked_by_me ? '차단한 회원과는 채팅할 수 없습니다. 차단을 해제하면 다시 대화할 수 있습니다.' : (data.blocked_me ? '메시지를 보낼 수 없는 회원입니다.' : '');
    root().innerHTML = `<div class="panel detail-layout chat-panel">
      <div class="chat-head">
        <a class="btn" href="/messages?tab=chat" data-link="/messages?tab=chat">← 목록</a>
        <div class="chat-peer">${iconHtml(peer.mb_icon)}<strong>${esc(peer.mb_nick)}</strong>${badgeHtml(peer.mb_level)}<small class="muted">@${esc(peer.mb_id)}</small></div>
        <div class="chat-head-actions"><a class="btn" href="/messages?compose=1&to=${encodeURIComponent(peer.mb_id)}" data-link="/messages?compose=1&to=${encodeURIComponent(peer.mb_id)}">✉ 쪽지</a><a class="btn" href="/member/${encodeURIComponent(peer.mb_id)}/posts" data-link="/member/${encodeURIComponent(peer.mb_id)}/posts">게시글</a></div>
      </div>
      ${notice ? `<div class="notice-box">${esc(notice)}</div>` : ''}
      <div id="chatMessages" class="chat-messages" aria-live="polite">${(data.messages || []).map(chatBubbleHtml).join('') || '<p class="muted chat-empty">첫 메시지를 보내 보세요.</p>'}</div>
      <form id="chatForm" class="chat-form"><input id="chatInput" name="chat_message" autocomplete="off" maxlength="1000" placeholder="메시지를 입력하세요 (1~1000자)" ${canSend ? '' : 'disabled'}/><button type="submit" class="btn btn-accent" ${canSend ? '' : 'disabled'}>보내기</button></form>
    </div>`;
    const box = $('#chatMessages');
    if (box) box.scrollTop = box.scrollHeight;
    const msgs = data.messages || [];
    let lastId = msgs.length ? msgs[msgs.length - 1].cm_id : 0;
    const appendMsgs = (list) => {
      const empty = box.querySelector('.chat-empty'); if (empty) empty.remove();
      const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
      for (const m of list) { box.insertAdjacentHTML('beforeend', chatBubbleHtml(m)); }
      if (stick) box.scrollTop = box.scrollHeight;
    };
    // 폴링: 채팅 화면이 떠 있는 동안 3초 간격으로 새 메시지만 확인
    const timer = setInterval(async () => {
      if (!document.body.contains(box)) { cleanupChatPoll(); return; }
      try {
        const d = await api(`/api/chats/${encodeURIComponent(to)}/messages?after=${lastId}`);
        if (d.messages && d.messages.length) {
          lastId = d.messages[d.messages.length - 1].cm_id;
          appendMsgs(d.messages);
          refreshUnreadBadge();
        }
      } catch {}
    }, 3000);
    state.chatPoll = { timer, peer: to };
    $('#chatForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = $('#chatInput'); const text = inp.value.trim(); if (!text) return;
      inp.disabled = true;
      try {
        const r = await api(`/api/chats/${encodeURIComponent(to)}/messages`, { method: 'POST', body: JSON.stringify({ content: text }) });
        appendMsgs([{ cm_id: r.cm_id, sender_id: me, content: text, created_at: r.created_at, mine: true }]);
        lastId = Math.max(lastId, Number(r.cm_id || 0));
        inp.value = '';
      } catch (err) { toast(err.message); }
      inp.disabled = false; inp.focus();
    });
    refreshUnreadBadge();
    return;
  }
  // 대화 목록 + 새 대화 시작
  const d = await api('/api/chats');
  const chats = d.chats || [];
  root().innerHTML = `<div class="panel detail-layout">
    <div class="panel-head"><h2>1:1 채팅</h2></div>
    ${messagesTopTabs('chat')}
    <form id="chatStartForm" class="chat-start-form"><input id="chatStartId" name="chat_peer" autocomplete="off" placeholder="대화할 회원 아이디 또는 닉네임"/><button class="btn btn-accent" type="submit">대화 시작</button></form>
    <div id="chatStartSuggest" class="tag-cloud" style="margin:-4px 0 10px;"></div>
    <div class="chat-list">${chats.map((c) => `<a class="chat-row" href="/messages?tab=chat&to=${encodeURIComponent(c.peer_id)}" data-link="/messages?tab=chat&to=${encodeURIComponent(c.peer_id)}">
      ${iconHtml(c.peer_icon)}<div class="chat-row-main"><div class="chat-row-top"><strong>${esc(c.peer_nick || c.peer_id)}</strong> ${badgeHtml(c.peer_level)}${Number(c.unread) > 0 ? `<span class="msg-badge">${c.unread}</span>` : ''}</div><div class="chat-row-preview">${esc(c.last_message || '대화를 시작해 보세요.')}</div></div><small class="chat-row-time">${chatDateLabel(c.last_message_at || '')}</small></a>`).join('') || '<p class="muted">아직 1:1 대화가 없습니다. 위에서 회원을 검색해 대화를 시작해 보세요.</p>'}</div>
  </div>`;
  const startForm = $('#chatStartForm');
  const goStart = async (val) => {
    const q = String(val || '').trim(); if (!q) return;
    try {
      const r = await api(`/api/members/search?q=${encodeURIComponent(q)}`);
      const m = (r.members || []).find((x) => x.mb_id === q || x.mb_nick === q) || (r.members || [])[0];
      if (!m) { toast('회원을 찾을 수 없습니다.'); return; }
      if (m.mb_id === me) { toast('자기 자신과는 채팅할 수 없습니다.'); return; }
      navigate(`/messages?tab=chat&to=${encodeURIComponent(m.mb_id)}`);
    } catch (err) { toast(err.message); }
  };
  startForm.addEventListener('submit', (e) => { e.preventDefault(); goStart($('#chatStartId').value); });
  let st;
  $('#chatStartId').addEventListener('input', (e) => {
    clearTimeout(st); const q = e.target.value.trim(); const sb = $('#chatStartSuggest');
    if (!q) { sb.innerHTML = ''; return; }
    st = setTimeout(async () => {
      const r = await api(`/api/members/search?q=${encodeURIComponent(q)}`).catch(() => ({ members: [] }));
      sb.innerHTML = (r.members || []).filter((m) => m.mb_id !== me).map((m) => `<button type="button" class="idx-btn" data-startchat="${esc(m.mb_id)}">${iconHtml(m.mb_icon)} ${esc(m.mb_nick)} (${esc(m.mb_id)})</button>`).join('');
      sb.querySelectorAll('[data-startchat]').forEach((b) => b.addEventListener('click', () => navigate(`/messages?tab=chat&to=${encodeURIComponent(b.dataset.startchat)}`)));
    }, 200);
  });
}

function chatBubbleHtml(m) {
  return `<div class="chat-bubble ${m.mine ? 'mine' : 'theirs'}"><div class="chat-bubble-text">${esc(m.content)}</div><div class="chat-bubble-time">${chatDateLabel(m.created_at)}</div></div>`;
}

// --- 곡/글 상세 (스크랩 · 신고 · 댓글 신고 추가) ---------------------------

async function renderSongDetail(wrId) {
  const data = await api(`/api/posts/${wrId}`); const p = data.post;
  saveLocalHistory(p); api(`/api/posts/${wrId}/play`, { method: 'POST' }).catch(() => {});
  const canEdit = Boolean(state.user && (state.user.mb_id === p.mb_id || state.user.mb_level >= 10));
  const canReport = Boolean(state.user);
  const isArticle = p.bo_table !== 'music';
  const isBlockedAuthor = Boolean(data.blocked_by_me && !canEdit);
  const blkOpen = isBlockedAuthor ? `<div class="notice-box">🚫 차단한 회원의 글입니다. <button type="button" class="btn" data-block-toggle="${esc(p.mb_id)}" data-block-nick="${esc(p.mb_nick || p.mb_id)}">차단 해제</button></div><details class="blocked-box"><summary>차단한 회원의 글 — 눌러서 내용 보기</summary>` : '';
  const blkClose = isBlockedAuthor ? '</details>' : '';
  const qLyrics = encodeURIComponent(`${p.wr_artist} ${p.wr_subject} 가사`); const qGenius = encodeURIComponent(`${p.wr_artist} ${p.wr_subject} lyrics`);
  root().innerHTML = `<div class="detail-layout"><div class="panel">
    <div class="detail-top"><a href="/" data-link="/" class="btn">← 홈으로</a><div class="detail-owner-actions">${canEdit ? `<a href="/write?edit=${p.wr_id}" data-link="/write?edit=${p.wr_id}" class="btn">수정</a><button type="button" id="btnDeletePost" class="btn btn-danger">삭제</button>` : ''}${canReport ? `<button type="button" id="btnReportPost" class="btn">🚨 신고</button>` : ''}</div></div>
    ${isArticle ? `<span class="pill">${esc(p.ca_name)}</span>` : `<a class="pill pill-link" href="/charts?tab=genre&filter=${encodeURIComponent(p.ca_name || '')}" data-link="/charts?tab=genre&filter=${encodeURIComponent(p.ca_name || '')}" title="${esc(p.ca_name)} 장르별 차트 보기">${esc(p.ca_name)}</a>`} ${p.content_type === 'mix' ? `<span class="pill pill-warn">논스톱 모음 ${p.duration_min ? `${p.duration_min}분` : '1h+'}</span>` : ''} ${p.era_decade ? `<a class="pill pill-link" href="/charts?tab=era&filter=${encodeURIComponent(p.era_decade)}" data-link="/charts?tab=era&filter=${encodeURIComponent(p.era_decade)}" title="${esc(p.era_decade)} 시대별 차트 보기">${esc(p.era_decade)}</a>` : ''}
    <h1 style="margin:8px 0 4px;">${esc(p.wr_subject)}</h1>
    <div class="detail-author">작성자 ${memberTriggerHtml({ mb_id: p.mb_id, mb_nick: p.mb_nick || p.mb_id, mb_icon: p.mb_icon, mb_level: p.mb_level || 1 })}</div>
    <p style="margin:0 0 12px; color:var(--muted); font-size:14px;">${p.artist_slug ? `<a href="/artist/${esc(p.artist_slug)}" data-link="/artist/${esc(p.artist_slug)}"><strong>${esc(p.wr_artist)}</strong></a>` : `<strong>${esc(p.wr_artist || '-')}</strong>`} · 조회 ${p.wr_hit} · 좋아요 <span id="likeCount">${p.like_count || 0}</span></p>
    ${blkOpen}
    <div class="${isArticle ? 'song-actions song-actions-article' : 'song-actions'}">${isArticle ? '' : `<button type="button" id="btnFavToggle" class="btn">${data.is_favorited ? '♥ 좋아한 음악 해제' : '♡ 좋아한 음악 담기'}</button>`}${validYtId(p.wr_youtube_id) ? `<button type="button" id="btnSendRadio" class="btn btn-accent">동라디오로 듣기</button>` : ''}<button type="button" id="btnScrapToggle" class="btn">${data.is_scrapped ? '📌 스크랩 해제' : '📌 스크랩'}</button>${state.user && state.user.mb_id !== p.mb_id ? `<a class="btn" href="/messages?compose=1&to=${encodeURIComponent(p.mb_id)}" data-link="/messages?compose=1&to=${encodeURIComponent(p.mb_id)}">✉ 작성자에게 쪽지</a>` : ''}</div>
    ${validYtId(p.wr_youtube_id) ? `<div class="video-wrap"><iframe src="https://www.youtube.com/embed/${p.wr_youtube_id}?rel=0" title="${esc(p.wr_subject)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>` : ''}
    <div class="story-box"><h3>${isArticle ? '본문' : '곡 이야기 · 배경 스토리'}</h3><p style="margin:0; white-space:pre-wrap;">${esc(p.story_text || p.wr_content || '등록된 내용이 없습니다.')}</p></div>
    ${p.listening_points ? `<div class="story-box"><h3>감상 포인트 · 추천 이유</h3><p style="margin:0; white-space:pre-wrap;">${esc(p.listening_points)}</p></div>` : ''}
    ${isArticle ? '' : `<div class="story-box"><h3>가사 검색 외부 연결 (저작권 보호)</h3><div class="lyrics-links"><a class="ext-link" href="https://search.naver.com/search.naver?query=${qLyrics}" target="_blank" rel="noopener noreferrer">네이버 가사 검색 ↗</a><a class="ext-link" href="https://www.google.com/search?q=${qLyrics}" target="_blank" rel="noopener noreferrer">Google 가사 검색 ↗</a><a class="ext-link" href="https://genius.com/search?q=${qGenius}" target="_blank" rel="noopener noreferrer">Genius (해외 곡) ↗</a></div></div>`}${blkClose}
    ${shareBarHtml(p)}
  </div>
  <div class="panel"><h2>댓글 (${data.comments.length})</h2>${data.comments.map((c) => { const canDel = Boolean(state.user && (state.user.mb_id === c.mb_id || state.user.mb_level >= 10)); return `<div class="comment-item"><div class="comment-head"><span>${memberTriggerHtml({ mb_id: c.mb_id, mb_nick: c.mb_nick || c.mb_id, mb_icon: c.mb_icon, mb_level: c.mb_level || 1 })} · ${esc(c.created_at)}</span><span class="detail-owner-actions">${state.user && state.user.mb_id !== c.mb_id ? `<button type="button" class="btn" data-report-cmt="${c.co_id}">신고</button>` : ''}${canDel ? `<button type="button" class="btn btn-danger" data-del-cmt="${c.co_id}">삭제</button>` : ''}</span></div><div>${esc(c.co_content)}</div></div>`; }).join('') || '<p style="color:var(--muted);">첫 댓글을 남겨보세요.</p>'}<form id="commentForm" class="stack-form" style="margin-top:12px;"><textarea id="commentInput" rows="3" placeholder="로그인 후 댓글 작성 (+5P)"></textarea><button type="submit" class="btn btn-accent">댓글 등록</button></form></div>
  ${data.related?.length ? `<div class="panel"><h2>비슷한 추천 곡</h2><div class="card-grid">${data.related.map(songCardHtml).join('')}</div></div>` : ''}</div>`;

  $('#btnDeletePost')?.addEventListener('click', async () => { if (!confirm('삭제할까요?')) return; await api(`/api/posts/${p.wr_id}`, { method: 'DELETE' }); toast('삭제됨'); navigate('/'); });
  $('#btnSendRadio')?.addEventListener('click', () => openDongRadio(p));
  $('#btnFavToggle')?.addEventListener('click', async () => { if (!state.user) { navigate('/login'); return; } const r = await api(`/api/favorites/${p.wr_id}`, { method: 'POST' }); $('#btnFavToggle').textContent = r.favorited ? '♥ 좋아한 음악 해제' : '♡ 좋아한 음악 담기'; $('#likeCount').textContent = String(Math.max(0, Number($('#likeCount').textContent) + (r.favorited ? 1 : -1))); });
  $('#btnScrapToggle')?.addEventListener('click', async () => { if (!state.user) { navigate('/login'); return; } const r = await api(`/api/scraps/${p.wr_id}`, { method: 'POST' }); $('#btnScrapToggle').textContent = r.scrapped ? '📌 스크랩 해제' : '📌 스크랩'; toast(r.scrapped ? '스크랩에 담았습니다.' : '스크랩에서 뺐습니다.'); });
  $('#btnReportPost')?.addEventListener('click', async () => { const reason = prompt('신고 사유를 적어 주세요 (예: 스팸, 잘못된 정보, 저작권 침해, 부적절한 내용)'); if (!reason || !reason.trim()) return; try { const r = await api('/api/reports', { method: 'POST', body: JSON.stringify({ target_type: 'post', target_id: p.wr_id, reason: reason.trim().slice(0, 60), detail: reason.trim() }) }); toast(r.duplicated ? '이미 신고 접수된 글입니다.' : '신고가 접수되었습니다. 확인 후 조치하겠습니다.'); } catch (err) { toast(err.message); } });
  root().querySelectorAll('[data-report-cmt]').forEach((b) => b.addEventListener('click', async () => { const reason = prompt('댓글 신고 사유를 적어 주세요'); if (!reason || !reason.trim()) return; try { const r = await api('/api/reports', { method: 'POST', body: JSON.stringify({ target_type: 'comment', target_id: Number(b.dataset.reportCmt), reason: reason.trim().slice(0, 60), detail: reason.trim() }) }); toast(r.duplicated ? '이미 신고 접수된 댓글입니다.' : '댓글 신고가 접수되었습니다.'); } catch (err) { toast(err.message); } }));
  root().querySelectorAll('[data-del-cmt]').forEach((b) => b.addEventListener('click', async () => { await api(`/api/comments/${b.dataset.delCmt}`, { method: 'DELETE' }); renderSongDetail(wrId); }));
  root().querySelectorAll('[data-block-toggle]').forEach((b) => b.addEventListener('click', () => toggleMemberBlock(b.dataset.blockToggle, b.dataset.blockNick || b.dataset.blockToggle, false)));
  bindShareBar(p);
  $('#commentForm').addEventListener('submit', async (e) => { e.preventDefault(); if (!state.user) { navigate('/login'); return; } const c = $('#commentInput').value.trim(); if (!c) return; try { await api(`/api/posts/${wrId}/comments`, { method: 'POST', body: JSON.stringify({ co_content: c }) }); toast('댓글 등록 (+5P)'); renderSongDetail(wrId); } catch (err) { toast(err.message); } });
}

// --- 내 음악 (5종 + 스크랩) -------------------------------------------------

async function renderMyMusic(params) {
  if (!state.user) { navigate('/login'); return; }
  const tab = params.get('tab') || 'recommended'; const data = await api('/api/my/music');
  const tabs = [['recommended', '맞춤 추천'], ['recent', '최근 들은 곡'], ['most_played', '가장 많이 들은 곡'], ['favorites', '좋아한 음악'], ['playlists', '내 앨범'], ['scraps', '스크랩']];
  root().innerHTML = `<div class="panel"><div class="panel-head"><h2>내 음악</h2><a class="more-link" href="/messages" data-link="/messages">쪽지함 →</a></div><div class="sub-tabs">${tabs.map(([id, label]) => `<a class="tab-btn ${tab === id ? 'active' : ''}" href="/my-music?tab=${id}" data-link="/my-music?tab=${id}">${label}</a>`).join('')}</div>${tab === 'playlists' ? `<form id="newPlForm" class="stack-form" style="max-width:420px;margin-bottom:14px;"><input id="plTitle" required placeholder="새 앨범 이름"/><button class="btn btn-accent">만들기</button></form><div class="card-grid">${(data.playlists || []).map((pl) => `<div class="story-box"><h3>${esc(pl.pl_title)}</h3><p style="margin:0;font-size:12px;">수록곡 ${pl.item_count || 0}곡</p></div>`).join('')}</div>` : `<div class="card-grid">${(data[tab] || []).map(songCardHtml).join('') || '<p>기록이 없습니다.</p>'}</div>`}</div>`;
  $('#newPlForm')?.addEventListener('submit', async (e) => { e.preventDefault(); await api('/api/playlists', { method: 'POST', body: JSON.stringify({ pl_title: $('#plTitle').value.trim() }) }); renderMyMusic(params); });
}

// --- 내 계정 ---------------------------------------------------------------

async function renderAccount() {
  const d = await api('/api/auth/me'); if (!d.user) { navigate('/login'); return; } const u = d.user;
  const blk = await api('/api/me/blocks').catch(() => ({ blocks: [] }));
  const blocks = blk.blocks || [];
  const guide = d.points_guide || [];
  const curIcon = u.mb_icon || '';
  const iconBtns = MEMBER_ICONS.map((ic) => `<button type="button" class="icon-pick-btn ${curIcon === ic.key ? 'active' : ''}" data-pick-icon="${ic.key}" title="${esc(ic.label)}" aria-label="${esc(ic.label)}" aria-pressed="${curIcon === ic.key ? 'true' : 'false'}">${ic.emoji}<span>${esc(ic.label)}</span></button>`).join('');
  const logRows = (d.point_logs || []).map((l) => `<tr><td>${esc(l.po_content)}</td><td class="pt-cell ${l.po_point > 0 ? 'pt-plus' : 'pt-minus'}">${l.po_point > 0 ? '+' : ''}${l.po_point}</td><td>${String(l.created_at).slice(0, 16)}</td></tr>`).join('');
  root().innerHTML = `<div class="mypage-grid">
    <div class="panel mypage-profile">
      <h2>내 계정 (My Page)</h2>
      <div class="mypage-me">${iconHtml(curIcon, 'mb-icon-lg')}<div><div class="mypage-me-name"><strong>${esc(u.mb_nick)}</strong> ${badgeHtml(u.mb_level)}</div><div class="muted">@${esc(u.mb_id)} · Lv.${u.mb_level} · <strong class="pt-total">${Number(u.mb_point).toLocaleString()} P</strong></div></div></div>
      <p style="display:flex; gap:6px; flex-wrap:wrap;"><a class="btn" href="/member/${encodeURIComponent(u.mb_id)}/posts" data-link="/member/${encodeURIComponent(u.mb_id)}/posts">내 프로필·게시글</a><a class="btn" href="/my-music" data-link="/my-music">내 음악</a><a class="btn" href="/messages" data-link="/messages">쪽지함</a><a class="btn" href="/messages?tab=chat" data-link="/messages?tab=chat">1:1 채팅</a><a class="btn" href="/my-music?tab=scraps" data-link="/my-music?tab=scraps">스크랩</a></p>
      <h3>회원 아이콘 선택</h3>
      <p class="auth-desc">16종 아이콘 중 하나를 고르면 헤더·게시글·댓글·채팅 등 내 닉네임 옆에 표시됩니다.</p>
      <div class="icon-picker" id="iconPicker">${iconBtns}</div>
      <h3 style="margin-top:16px;">비밀번호 변경</h3>
      <form id="pwForm" class="stack-form"><label>현재 비밀번호 <input id="curPw" name="current_password" type="password" autocomplete="current-password" required/></label><label>새 비밀번호 (8자 이상) <input id="newPw" name="new_password" type="password" autocomplete="new-password" minlength="8" required/></label><button class="btn btn-accent">변경</button></form>
    </div>
    <div class="panel mypage-side">
      <h2>보유 포인트</h2>
      <div class="points-hero"><strong>${Number(u.mb_point).toLocaleString()}</strong> <span>P</span></div>
      <h3>포인트 적립 안내</h3>
      <ul class="points-guide">${guide.map((g) => `<li><span>${esc(g.action)} <small class="muted">${esc(g.note || '')}</small></span><strong>+${g.point}P</strong></li>`).join('')}</ul>
      <h3>포인트 내역</h3>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>내역</th><th>포인트</th><th>일시</th></tr></thead><tbody>${logRows || '<tr><td colspan="3" style="color:var(--muted);">내역이 없습니다.</td></tr>'}</tbody></table></div>
      <h3 style="margin-top:16px;">차단한 회원 (${blocks.length})</h3>
      <div class="block-list">${blocks.length ? blocks.map((b) => `<div class="block-row">${iconHtml(b.mb_icon)}<span><strong>${esc(b.mb_nick || b.mb_id)}</strong> <small class="muted">@${esc(b.mb_id)}</small></span><button type="button" class="btn" data-unblock="${esc(b.mb_id)}" data-nick="${esc(b.mb_nick || b.mb_id)}">차단 해제</button></div>`).join('') : '<p class="muted" style="font-size:12.5px;">차단한 회원이 없습니다. 회원 이름을 누르면 나오는 메뉴에서 차단할 수 있습니다.</p>'}</div>
    </div></div>`;
  $('#pwForm').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('/api/auth/password', { method: 'POST', body: JSON.stringify({ current_password: $('#curPw').value, new_password: $('#newPw').value }) }); toast('변경 완료'); $('#pwForm').reset(); } catch (err) { toast(err.message); } });
  root().querySelectorAll('[data-pick-icon]').forEach((b) => b.addEventListener('click', async () => {
    try {
      const r = await api('/api/me/icon', { method: 'POST', body: JSON.stringify({ icon: b.dataset.pickIcon }) });
      if (state.user) state.user.mb_icon = r.icon;
      root().querySelectorAll('[data-pick-icon]').forEach((x) => { const on = x.dataset.pickIcon === r.icon; x.classList.toggle('active', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      const me = root().querySelector('.mypage-me .mb-icon'); if (me) me.textContent = iconEmoji(r.icon);
      updateNavAuth();
      toast(`아이콘이 ${iconEmoji(r.icon)} 으로 변경되었습니다.`);
    } catch (err) { toast(err.message); }
  }));
  root().querySelectorAll('[data-unblock]').forEach((b) => b.addEventListener('click', () => toggleMemberBlock(b.dataset.unblock, b.dataset.nick || b.dataset.unblock, false)));
}

// --- 정적 안내 페이지 (소개·개인정보·약관·문의 폼) --------------------------

function renderStaticInfo(type) {
  const wrap = (title, inner) => `<div class="panel detail-layout"><h1>${title}</h1>${inner}</div>`;
  if (type === 'about') {
    root().innerHTML = wrap('사이트 소개', `
      <p>OMP(Open Music Platform)는 전 세계의 노래와 아티스트를 <strong>장르 · 시대 · 테마 · 아티스트</strong>의 축으로 탐색하는 글로벌 음악 디렉토리입니다. 공식 YouTube 영상 임베드와 함께, 곡마다 배경 이야기와 감상 포인트를 직접 정리해 제공합니다.</p>
      <h3>이런 것을 할 수 있습니다</h3>
      <ul>
        <li><strong>차트관</strong> — TOP 200 · 장르별 · 시대별 · 뮤직비디오 차트</li>
        <li><strong>아티스트관</strong> — ㄱ~ㅎ / A~Z 색인과 아티스트별 대표곡</li>
        <li><strong>장르관 · 시대관 · 컬렉션</strong> — 장르별 탐색, 연도별 스토리 아카이브, 테마 선곡</li>
        <li><strong>매거진</strong> — 음악 뉴스, 신곡·새 앨범, 음악의 역사, 장르·용어 백과, 자유·추천 게시판</li>
        <li><strong>동라디오</strong> — 페이지를 옮겨 다녀도 끊기지 않는 연속 재생 플레이어</li>
        <li><strong>내 음악</strong> — 맞춤 추천, 최근 들은 곡, 가장 많이 들은 곡, 좋아한 음악, 내 앨범, 스크랩</li>
      </ul>
      <h3>저작권 안내</h3>
      <p>본 사이트는 가사 전문과 악보를 게재하지 않습니다. 가사가 필요한 경우 네이버·구글·Genius 가사 검색으로 외부 연결만 제공하며, 모든 영상은 YouTube 공식 임베드를 통해 재생됩니다.</p>`);
    return;
  }
  if (type === 'privacy') {
    root().innerHTML = wrap('개인정보처리방침', `
      <p>OMP(Open Music Platform, 이하 "사이트")는 이용자의 개인정보를 최소한으로 수집하며, 아래와 같이 처리합니다.</p>
      <h3>1. 수집하는 항목</h3>
      <ul><li>회원가입 시: 아이디, 닉네임, 이름, 이메일 주소, 비밀번호(단방향 PBKDF2-SHA256 해시로만 저장)</li><li>서비스 이용 중 자동 생성: 재생 기록, 좋아한 음악, 스크랩, 댓글, 쪽지, 접속 세션 정보</li><li>문의하기: 이름, 이메일, 문의 내용</li></ul>
      <h3>2. 이용 목적</h3>
      <p>회원 식별과 로그인 유지, 개인화 추천(맞춤 추천·최근 들은 곡), 커뮤니티 기능(댓글·쪽지·신고), 문의 응대, 서비스 품질 개선에 이용합니다.</p>
      <h3>3. 보관 기간</h3>
      <p>회원 탈퇴 시 또는 수집 목적 달성 시 지체 없이 파기합니다. 다만 관계 법령에 따라 보존이 필요한 경우 해당 기간 동안 보관합니다.</p>
      <h3>4. 제3자 제공</h3>
      <p>이용자의 동의 없이 개인정보를 제3자에게 제공하지 않습니다. 다만 YouTube 임베드 재생 과정에서 Google의 쿠키·정책이 적용될 수 있습니다.</p>
      <h3>5. 이용자의 권리</h3>
      <p>이용자는 언제든지 내 계정에서 자신의 정보를 확인하고 비밀번호를 변경할 수 있으며, 문의하기를 통해 열람·정정·삭제를 요청할 수 있습니다.</p>
      <h3>6. 문의</h3>
      <p>개인정보 관련 문의는 <a href="/contact" data-link="/contact">문의하기</a>를 이용해 주세요.</p>`);
    return;
  }
  if (type === 'terms') {
    root().innerHTML = wrap('이용약관', `
      <h3>제1조 (목적)</h3><p>이 약관은 OMP(Open Music Platform)가 제공하는 음악 정보 탐색, 커뮤니티, 재생 서비스의 이용 조건과 절차를 정합니다.</p>
      <h3>제2조 (회원의 의무)</h3><p>회원은 타인의 저작권을 존중해야 하며, 가사 전문·음원 파일·불법 복제물을 게시하거나 공유해서는 안 됩니다. 스팸, 비방, 허위 정보, 음란물 게시는 금지되며 관리자에 의해 숨김·삭제될 수 있습니다.</p>
      <h3>제3조 (게시물 관리)</h3><p>사이트는 게시판별 승인제를 운영할 수 있으며, 신고된 게시물·댓글은 검토 후 숨김 또는 삭제 조치될 수 있습니다.</p>
      <h3>제4조 (콘텐츠의 출처)</h3><p>모든 영상은 YouTube 공식 임베드로 제공되며, 곡 해설과 아티스트 소개는 사이트가 직접 작성한 오리지널 콘텐츠입니다. 외부 콘텐츠의 권리는 각 권리자에게 있습니다.</p>
      <h3>제5조 (서비스 변경·중단)</h3><p>사이트는 운영상 필요에 따라 서비스 내용을 변경하거나 일시 중단할 수 있습니다.</p>
      <h3>제6조 (책임)</h3><p>사이트는 이용자가 게시한 정보의 정확성을 보증하지 않으며, 이용자 간 분쟁에 대해 책임지지 않습니다.</p>`);
    return;
  }
  // contact
  root().innerHTML = `<div class="panel detail-layout"><h1>문의하기</h1>
    <p>제휴, 저작권, 오류 제보(깨진 영상·잘못된 정보), 회원 관련 문의를 남겨 주세요. 확인 후 이메일로 답변드립니다.</p>
    <form id="contactForm" class="stack-form">
      <div class="two-col"><label>이름 <input id="ctName" value="${esc(state.user?.mb_nick || '')}" /></label><label>이메일 <input id="ctEmail" type="email" value="${esc(state.user?.mb_email || '')}" /></label></div>
      <label>제목 <input id="ctSubject" required maxlength="120" /></label>
      <label>내용 <textarea id="ctContent" rows="6" required maxlength="3000"></textarea></label>
      <button type="submit" class="btn btn-accent">문의 보내기</button>
    </form></div>`;
  $('#contactForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/contact', { method: 'POST', body: JSON.stringify({ iq_name: $('#ctName').value.trim(), iq_email: $('#ctEmail').value.trim(), iq_subject: $('#ctSubject').value.trim(), iq_content: $('#ctContent').value.trim() }) });
      toast('문의가 접수되었습니다. 감사합니다.'); $('#contactForm').reset();
    } catch (err) { toast(err.message); }
  });
}

// --- 관리자 센터 (8탭) ------------------------------------------------------

async function renderAdmin(params) {
  if (!state.user || state.user.mb_level < 10) { toast('관리자 권한(레벨 10)이 필요합니다.'); navigate('/'); return; }
  const rawTab = params.get('tab') || state.adminTab || 'dashboard';
  const tab = rawTab === 'stats' ? 'analytics' : rawTab; // v5.4: /admin?tab=stats 별칭 허용(기존 analytics 키 유지)
  const statusFilter = params.get('wr_status') || '';
  state.adminTab = tab;

  const menuHtml = ADMIN_NAV_GROUPS.map((g) => `<section class="admin-nav-group" aria-label="${esc(g.label)}"><div class="admin-nav-group-label">${esc(g.label)}</div><div class="admin-nav-items">${g.items.map(([id, label]) => `<button type="button" class="admin-nav-btn ${tab === id ? 'active' : ''}" data-atab="${id}">${label}</button>`).join('')}</div></section>`).join('');
  root().innerHTML = `<div class="admin-shell"><aside class="admin-sidebar" aria-label="관리자 메뉴"><h2>관리자 센터 (G7)</h2><nav class="admin-nav-groups">${menuHtml}</nav></aside><div id="adminMain" class="panel"><div class="loading-box">불러오는 중...</div></div></div>`;
  root().querySelectorAll('[data-atab]').forEach((b) => b.addEventListener('click', () => navigate(`/admin?tab=${b.dataset.atab}`)));
  const main = $('#adminMain');

  if (tab === 'dashboard') {
    const { counts: c } = await api('/api/admin/dashboard');
    main.innerHTML = `<h2>대시보드</h2><div class="kpi-grid"><div class="kpi-card"><strong>${c.songs}</strong><span>등록 곡</span></div><div class="kpi-card"><strong>${c.artists}</strong><span>아티스트</span></div><div class="kpi-card"><strong>${c.members}</strong><span>회원 수</span></div><div class="kpi-card"><strong>${c.magazine_posts}</strong><span>매거진 글</span></div><div class="kpi-card"><strong>${c.eras}</strong><span>연도 스토리</span></div><div class="kpi-card"><strong>${c.total_views.toLocaleString()}</strong><span>총 조회수</span></div><div class="kpi-card"><strong>${c.comments}</strong><span>댓글</span></div><div class="kpi-card"><strong>${c.pending_posts}</strong><span>승인 대기 글</span></div><div class="kpi-card"><strong>${c.pending_reports}</strong><span>미처리 신고</span></div><div class="kpi-card"><strong>${c.pending_inquiries}</strong><span>미답변 문의</span></div><div class="kpi-card"><strong>${c.new_members_7d}</strong><span>최근 7일 가입</span></div><div class="kpi-card"><strong>${c.messages}</strong><span>쪽지</span></div><div class="kpi-card"><strong>${c.broken_videos}</strong><span>점검 필요 영상</span></div>${c.market_items !== undefined ? `<div class="kpi-card"><strong>${c.market_items}</strong><span>중고 매물</span></div><div class="kpi-card"><strong>${c.audio_items}</strong><span>자작곡 상품</span></div><div class="kpi-card"><strong>${c.pending_orders}</strong><span>입금 대기 주문</span></div><div class="kpi-card"><strong>${c.pending_promote}</strong><span>홍보 신청 대기</span></div>` : ''}</div>`;
  } else if (tab === 'analytics') {
    await renderAdminAnalytics(main, state.adminStatsExcludeBots !== false);
  } else if (tab === 'settings') {
    const { settings: s } = await api('/api/admin/settings');
    main.innerHTML = `<h2>환경설정 (D1 site_settings)</h2><form id="settingsForm" class="stack-form" style="max-width:560px;">
      <label>사이트명 <input id="stName" value="${esc(s.site_name)}"/></label>
      <label>운영자 표기 <input id="stOp" value="${esc(s.site_operator)}"/></label>
      <label>기본 SEO Title <input id="stSeoTitle" value="${esc(s.seo_title)}"/></label>
      <label>기본 SEO Description <textarea id="stSeoDesc" rows="2">${esc(s.seo_description)}</textarea></label>
      <label>AdSense 슬롯 <select id="stAds"><option value="0" ${s.adsense_enabled === '0' ? 'selected' : ''}>OFF</option><option value="1" ${s.adsense_enabled === '1' ? 'selected' : ''}>ON</option></select></label>
      <label>AdSense Client ID <input id="stAdsClient" placeholder="ca-pub-..." value="${esc(s.adsense_client || '')}"/></label>
      <label>동라디오 자동재생 <select id="stAutoplay"><option value="1" ${s.radio_autoplay !== '0' ? 'selected' : ''}>ON</option><option value="0" ${s.radio_autoplay === '0' ? 'selected' : ''}>OFF</option></select></label>
      <label>쇼핑몰 기능 (shop_enabled) <select id="stShop"><option value="0" ${s.shop_enabled === '0' ? 'selected' : ''}>0 (비노출 / 예약)</option><option value="1" ${s.shop_enabled === '1' ? 'selected' : ''}>1 (활성화 예약)</option></select></label>
      <button class="btn btn-accent">환경설정 저장</button></form>`;
    $('#settingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify({ site_name: $('#stName').value, site_operator: $('#stOp').value, seo_title: $('#stSeoTitle').value, seo_description: $('#stSeoDesc').value, adsense_enabled: $('#stAds').value, adsense_client: $('#stAdsClient').value, radio_autoplay: $('#stAutoplay').value, shop_enabled: $('#stShop').value }) });
      const bn = $('#brandSiteName'); if (bn) bn.textContent = $('#stName').value; toast('환경설정 저장 완료');
    });
  } else if (tab === 'members') {
    const q = (params.get('q') || '').trim();
    const [{ members }, mrep] = await Promise.all([
      api(`/api/admin/members${q ? `?q=${encodeURIComponent(q)}` : ''}`),
      api('/api/admin/member-reports').catch(() => ({ reports: [] })),
    ]);
    const reports = mrep.reports || [];
    main.innerHTML = `<h2>회원 관리</h2>
      <p style="font-size:12px; color:var(--muted); margin-top:0;">회원 검색 · 레벨/상태/메모 저장 · 포인트 +/- 조정(사유 기록) · 로그인 잠금 해제 · 1회용 비밀번호 재설정 링크 발급 · 회원 신고 처리</p>
      <form id="admMbSearch" class="chat-start-form" style="margin-bottom:12px;"><input id="admMbQ" name="q" placeholder="아이디 · 닉네임 · 이름 · 이메일 검색" value="${esc(q)}"/><button class="btn btn-accent" type="submit">검색</button>${q ? `<a class="btn" href="/admin?tab=members" data-link="/admin?tab=members">전체</a>` : ''}</form>
      <div id="adminResetOut" class="notice-box hidden" hidden></div>
      <div class="table-scroll"><table class="data-table admin-members-table"><thead><tr><th>회원</th><th>레벨</th><th>포인트 / 증감</th><th>상태</th><th>글/댓글</th><th>잠금 · 최근 로그인</th><th>메모</th><th>작업</th></tr></thead><tbody>${members.map((m) => `<tr data-mb-row="${esc(m.mb_id)}">
        <td data-label="회원"><div class="adm-mb-cell">${iconHtml(m.mb_icon)}<div><strong>${esc(m.mb_nick)}</strong> ${badgeHtml(m.mb_level)}<br/><small class="muted">${esc(m.mb_id)} · ${esc(m.mb_email)}</small></div></div></td>
        <td data-label="레벨"><input type="number" min="1" max="10" style="width:54px" data-lv="${esc(m.mb_id)}" value="${m.mb_level}"/></td>
        <td data-label="포인트"><strong>${Number(m.mb_point).toLocaleString()} P</strong><div class="adm-pt-row"><input type="number" style="width:64px" data-pdelta="${esc(m.mb_id)}" placeholder="±P"/><input style="width:96px" data-preason="${esc(m.mb_id)}" placeholder="사유"/><button type="button" class="btn" data-ptapply="${esc(m.mb_id)}">적용</button></div></td>
        <td data-label="상태"><select data-st="${esc(m.mb_id)}"><option value="active" ${m.mb_status === 'active' ? 'selected' : ''}>정상</option><option value="suspended" ${m.mb_status === 'suspended' ? 'selected' : ''}>차단(정지)</option><option value="withdrawn" ${m.mb_status === 'withdrawn' ? 'selected' : ''}>탈퇴</option></select></td>
        <td data-label="글/댓글">${m.post_count || 0} / ${m.comment_count || 0}</td>
        <td data-label="잠금">${m.is_locked ? `<span class="pill pill-warn">잠김</span>` : (Number(m.fail_count) > 0 ? `<span class="pill">실패 ${m.fail_count}회</span>` : '—')}<br/><small class="muted">${m.mb_last_login ? esc(String(m.mb_last_login).slice(0, 16)) : '로그인 기록 없음'}</small>${(m.is_locked || Number(m.fail_count) > 0) ? `<br/><button type="button" class="btn" data-unlock="${esc(m.mb_id)}">🔓 잠금 해제</button>` : ''}</td>
        <td data-label="메모"><input style="width:130px" data-memo="${esc(m.mb_id)}" value="${esc(m.admin_memo || '')}" placeholder="메모"/></td>
        <td data-label="작업"><div class="adm-actions"><button type="button" class="btn btn-accent" data-savemb="${esc(m.mb_id)}">저장</button><button type="button" class="btn" data-resetlink="${esc(m.mb_id)}" data-nick="${esc(m.mb_nick)}">🔑 1회용 재설정 링크</button></div></td>
      </tr>`).join('') || '<tr><td colspan="8" style="color:var(--muted);">검색 결과가 없습니다.</td></tr>'}</tbody></table></div>
      <h3 style="margin-top:22px;">회원 신고 내역 (${reports.length}건)</h3>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>신고자 → 대상</th><th>사유 / 상세</th><th>일시</th><th>상태</th><th>처리</th></tr></thead><tbody>${reports.map((r) => `<tr><td>${r.mr_id}</td><td>${esc(r.reporter_nick || r.reporter_id)} → <strong>${esc(r.target_nick || r.target_id)}</strong> <small class="muted">@${esc(r.target_id)}${r.target_status === 'suspended' ? ' · 정지중' : ''}</small></td><td>${esc(r.reason)}${r.detail ? `<br/><small class="muted">${esc(r.detail)}</small>` : ''}</td><td>${esc(String(r.created_at).slice(0, 16))}</td><td><span class="pill ${r.status === 'pending' ? 'pill-warn' : ''}">${r.status === 'pending' ? '대기' : (r.status === 'resolved' ? '처리완료' : '기각')}</span></td><td>${r.status === 'pending' ? `<button type="button" class="btn btn-accent" data-mr="${r.mr_id}" data-val="resolved">처리완료</button> <button type="button" class="btn" data-mr="${r.mr_id}" data-val="rejected">기각</button>` : '—'}</td></tr>`).join('') || '<tr><td colspan="6" style="color:var(--muted);">접수된 회원 신고가 없습니다.</td></tr>'}</tbody></table></div>`;
    $('#admMbSearch').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#admMbQ').value.trim(); navigate(`/admin?tab=members${v ? `&q=${encodeURIComponent(v)}` : ''}`); });
    main.querySelectorAll('[data-savemb]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.savemb; const cid = CSS.escape(id);
      try {
        await api(`/api/admin/members/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({
          mb_level: Number(main.querySelector(`[data-lv="${cid}"]`).value),
          mb_status: main.querySelector(`[data-st="${cid}"]`).value,
          admin_memo: main.querySelector(`[data-memo="${cid}"]`).value,
        }) });
        toast(`${id} 저장 완료`); renderAdmin(params);
      } catch (err) { toast(err.message); }
    }));
    main.querySelectorAll('[data-ptapply]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.ptapply; const cid = CSS.escape(id);
      const delta = Number(main.querySelector(`[data-pdelta="${cid}"]`).value);
      if (!Number.isInteger(delta) || delta === 0) { toast('포인트 증감값(± 정수)을 입력하세요.'); return; }
      try {
        const r = await api(`/api/admin/members/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ point_delta: delta, point_reason: main.querySelector(`[data-preason="${cid}"]`).value.trim() }) });
        toast(`${id} 포인트 ${delta > 0 ? '+' : ''}${delta}P 적용 → ${Number(r.mb_point).toLocaleString()}P`); renderAdmin(params);
      } catch (err) { toast(err.message); }
    }));
    main.querySelectorAll('[data-unlock]').forEach((b) => b.addEventListener('click', async () => {
      try { await api(`/api/admin/members/${encodeURIComponent(b.dataset.unlock)}/unlock`, { method: 'POST', body: '{}' }); toast(`${b.dataset.unlock} 로그인 잠금 해제 완료`); renderAdmin(params); } catch (err) { toast(err.message); }
    }));
    main.querySelectorAll('[data-resetlink]').forEach((b) => b.addEventListener('click', async () => {
      try {
        const r = await api(`/api/admin/members/${encodeURIComponent(b.dataset.resetlink)}/reset-link`, { method: 'POST', body: '{}' });
        const out = $('#adminResetOut');
        out.hidden = false; out.classList.remove('hidden');
        out.innerHTML = `<strong>🔑 ${esc(r.mb_nick || r.mb_id)} 1회용 비밀번호 재설정 링크</strong> (${r.expires_in_min}분간 1회 사용)<div class="reset-link-row"><input id="adminResetUrl" readonly value="${esc(r.reset_url)}"/><button type="button" class="btn" id="copyResetUrl">복사</button></div><small class="muted">이 링크를 회원에게 전달하면 회원이 새 비밀번호를 직접 설정합니다.</small>`;
        $('#copyResetUrl').addEventListener('click', async () => { const inp = $('#adminResetUrl'); inp.select(); try { await navigator.clipboard.writeText(inp.value); toast('재설정 링크를 복사했습니다.'); } catch { document.execCommand('copy'); toast('복사했습니다.'); } });
        out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (err) { toast(err.message); }
    }));
    main.querySelectorAll('[data-mr]').forEach((b) => b.addEventListener('click', async () => {
      try { await api(`/api/admin/member-reports/${b.dataset.mr}`, { method: 'PATCH', body: JSON.stringify({ status: b.dataset.val }) }); toast('회원 신고 처리 완료'); renderAdmin(params); } catch (err) { toast(err.message); }
    }));
  } else if (tab === 'boards') {
    await renderAdminBoards(main, params);
  } else if (tab === 'boards__legacy') {
    const [{ boards }, { posts }] = await Promise.all([api('/api/boards'), api(`/api/admin/posts?limit=60${statusFilter ? `&wr_status=${encodeURIComponent(statusFilter)}` : ''}`)]);
    main.innerHTML = `<h2>게시판·매거진 관리 (스킨 · 승인제 · 권한)</h2>
      <p style="font-size:12px; color:var(--muted); margin-top:0;">권한 안내: <strong>1=전체</strong> / <strong>2=회원</strong> / <strong>10=관리자</strong></p>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>ID</th><th>이름</th><th>읽기/쓰기</th><th>스킨</th><th>승인제</th><th>관리</th></tr></thead><tbody>${boards.map((b) => `<tr><td><code>${esc(b.bo_table)}</code></td><td><input style="width:110px" data-bn="${esc(b.bo_table)}" value="${esc(b.bo_subject)}"/></td><td><input type="number" min="1" max="10" style="width:44px" data-br="${esc(b.bo_table)}" value="${b.bo_read_level}"/> / <input type="number" min="1" max="10" style="width:44px" data-bw="${esc(b.bo_table)}" value="${b.bo_write_level}"/></td><td><select data-skin="${esc(b.bo_table)}">${BOARD_SKINS.map((s) => `<option value="${s.id}" ${(b.bo_skin || 'list') === s.id ? 'selected' : ''}>${s.id}</option>`).join('')}</select></td><td><select data-ap="${esc(b.bo_table)}"><option value="0" ${!b.bo_use_approval ? 'selected' : ''}>즉시</option><option value="1" ${b.bo_use_approval ? 'selected' : ''}>승인제</option></select></td><td><button type="button" class="btn btn-accent" data-savebo="${esc(b.bo_table)}">저장</button>${b.bo_table !== 'music' ? ` <button type="button" class="btn btn-danger" data-delbo="${esc(b.bo_table)}">삭제</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
      <h3>새 게시판 추가</h3>
      <form id="newBoardForm" class="stack-form" style="max-width:560px; margin-bottom:16px;"><div class="two-col"><input id="nbId" placeholder="ID (영문소문자-하이픈)" required/><input id="nbName" placeholder="게시판 이름" required/></div><input id="nbCats" placeholder="분류 (| 구분)" value="일반|추천"/><div class="two-col"><select id="nbSkin">${BOARD_SKINS.map((s) => `<option value="${s.id}">${s.label}</option>`).join('')}</select><select id="nbAp"><option value="0">즉시 게시</option><option value="1">승인제</option></select></div><button class="btn btn-primary">게시판 추가</button></form>
      <div class="panel-head"><h3>게시글 / 승인 대기 관리 (${posts.length})</h3><div class="sub-tabs" style="margin:0;"><a class="idx-btn ${!statusFilter ? 'active' : ''}" href="/admin?tab=boards" data-link="/admin?tab=boards">전체</a><a class="idx-btn ${statusFilter === 'pending' ? 'active' : ''}" href="/admin?tab=boards&wr_status=pending" data-link="/admin?tab=boards&wr_status=pending">승인 대기</a><a class="idx-btn ${statusFilter === 'published' ? 'active' : ''}" href="/admin?tab=boards&wr_status=published" data-link="/admin?tab=boards&wr_status=published">공개</a><a class="idx-btn ${statusFilter === 'hidden' ? 'active' : ''}" href="/admin?tab=boards&wr_status=hidden" data-link="/admin?tab=boards&wr_status=hidden">숨김</a></div></div>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>게시판</th><th>제목</th><th>승인 상태</th><th>작업</th></tr></thead><tbody>${posts.map((p) => `<tr><td>${esc(p.bo_table)}</td><td><a href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">${esc(p.wr_subject)}</a></td><td><span class="pill ${p.wr_status === 'pending' ? 'pill-warn' : ''}">${esc(p.wr_status)}</span></td><td>${p.wr_status !== 'published' ? `<button type="button" class="btn btn-accent" data-pst="${p.wr_id}" data-val="published">승인</button> ` : ''}${p.wr_status !== 'rejected' ? `<button type="button" class="btn" data-pst="${p.wr_id}" data-val="rejected">반려</button> ` : ''}<button type="button" class="btn" data-pst="${p.wr_id}" data-val="hidden">숨김</button> <button type="button" class="btn btn-danger" data-delp="${p.wr_id}">삭제</button></td></tr>`).join('')}</tbody></table></div>`;
    main.querySelectorAll('[data-savebo]').forEach((b) => b.addEventListener('click', async () => { const id = b.dataset.savebo; await api(`/api/admin/boards/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ bo_subject: main.querySelector(`[data-bn="${CSS.escape(id)}"]`).value, bo_read_level: Number(main.querySelector(`[data-br="${CSS.escape(id)}"]`).value), bo_write_level: Number(main.querySelector(`[data-bw="${CSS.escape(id)}"]`).value), bo_skin: main.querySelector(`[data-skin="${CSS.escape(id)}"]`).value, bo_use_approval: Number(main.querySelector(`[data-ap="${CSS.escape(id)}"]`).value) }) }); toast(`${id} 저장 완료`); }));
    main.querySelectorAll('[data-delbo]').forEach((b) => b.addEventListener('click', async () => { if (!confirm('게시판을 삭제할까요?')) return; await api(`/api/admin/boards/${encodeURIComponent(b.dataset.delbo)}`, { method: 'DELETE' }); renderAdmin(params); }));
    $('#newBoardForm').addEventListener('submit', async (e) => { e.preventDefault(); await api('/api/admin/boards', { method: 'POST', body: JSON.stringify({ bo_table: $('#nbId').value.trim(), bo_subject: $('#nbName').value.trim(), bo_categories: $('#nbCats').value.trim(), bo_skin: $('#nbSkin').value, bo_use_approval: Number($('#nbAp').value) }) }); toast('게시판 추가 완료'); renderAdmin(params); });
    main.querySelectorAll('[data-pst]').forEach((b) => b.addEventListener('click', async () => { await api(`/api/posts/${b.dataset.pst}/status`, { method: 'PATCH', body: JSON.stringify({ wr_status: b.dataset.val }) }); toast(`상태 변경: ${b.dataset.val}`); renderAdmin(params); }));
    main.querySelectorAll('[data-delp]').forEach((b) => b.addEventListener('click', async () => { if (!confirm('삭제할까요?')) return; await api(`/api/posts/${b.dataset.delp}`, { method: 'DELETE' }); renderAdmin(params); }));
  } else if (tab === 'content') {
    const [{ stories }, { artists }] = await Promise.all([api('/api/eras'), api('/api/artists')]);
    main.innerHTML = `<h2>음악 콘텐츠 관리 (곡 · 아티스트 · 연도 스토리)</h2><p><a href="/write" data-link="/write" class="btn btn-accent">+ 새 곡/모음/글 등록</a></p>
      <h3>아티스트 추가 / 수정</h3>
      <form id="artistForm" class="stack-form" style="max-width:600px; margin-bottom:16px;"><div class="two-col"><input id="aSlug" placeholder="slug (예: iu)" required/><input id="aKo" placeholder="한글명" required/></div><div class="two-col"><input id="aEn" placeholder="영문명" required/><input id="aCountry" placeholder="국가코드 (KR/US)" value="KR"/></div><input id="aImg" placeholder="이미지 URL (https://i.ytimg.com/...)"/><textarea id="aBio" rows="2" placeholder="아티스트 소개"></textarea><button class="btn btn-primary">아티스트 저장</button></form>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>한글명</th><th>영문명</th><th>국가</th><th>관리</th></tr></thead><tbody>${artists.map((a) => `<tr><td>${esc(a.name_ko)}</td><td>${esc(a.name_en)}</td><td>${esc(a.country)}</td><td><button type="button" class="btn" data-edart="${esc(a.artist_slug)}">편집</button> <button type="button" class="btn btn-danger" data-delart="${esc(a.artist_slug)}">삭제</button></td></tr>`).join('')}</tbody></table></div>
      <h3 style="margin-top:18px;">연도별 스토리 추가 / 수정</h3>
      <form id="eraForm" class="stack-form" style="max-width:600px; margin-bottom:14px;"><input type="hidden" id="eId"/><div class="two-col"><input id="eYear" type="number" placeholder="연도 (예: 2025)" required/><input id="eCat" placeholder="분류 (예: 2025년 베스트 팝)"/></div><input id="eTitle" placeholder="키워드 제목" required/><textarea id="eStory" rows="2" placeholder="그 해의 음악 흐름 스토리"></textarea><button class="btn btn-primary" id="eSubmitBtn">연도 스토리 저장</button></form>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>연도</th><th>키워드 제목</th><th>관리</th></tr></thead><tbody>${stories.map((e) => `<tr><td><strong>${e.year}</strong></td><td>${esc(e.keyword_title)}</td><td><button type="button" class="btn" data-edera="${e.era_id}">편집</button> <button type="button" class="btn btn-danger" data-delera="${e.era_id}">삭제</button></td></tr>`).join('')}</tbody></table></div>`;
    $('#artistForm').addEventListener('submit', async (e) => { e.preventDefault(); await api('/api/admin/artists', { method: 'POST', body: JSON.stringify({ artist_slug: $('#aSlug').value.trim(), name_ko: $('#aKo').value.trim(), name_en: $('#aEn').value.trim(), country: $('#aCountry').value.trim(), image_url: $('#aImg').value.trim(), bio: $('#aBio').value.trim() }) }); toast('아티스트 저장 완료'); renderAdmin(params); });
    main.querySelectorAll('[data-edart]').forEach((b) => b.addEventListener('click', () => { const a = artists.find((x) => x.artist_slug === b.dataset.edart); if (!a) return; $('#aSlug').value = a.artist_slug; $('#aKo').value = a.name_ko; $('#aEn').value = a.name_en; $('#aCountry').value = a.country; $('#aImg').value = a.image_url; $('#aBio').value = a.bio; $('#aSlug').focus(); }));
    main.querySelectorAll('[data-delart]').forEach((b) => b.addEventListener('click', async () => { await api(`/api/admin/artists/${encodeURIComponent(b.dataset.delart)}`, { method: 'DELETE' }); renderAdmin(params); }));
    $('#eraForm').addEventListener('submit', async (e) => { e.preventDefault(); const eid = $('#eId').value; const payload = { year: Number($('#eYear').value), category_label: $('#eCat').value, keyword_title: $('#eTitle').value, story_text: $('#eStory').value }; if (eid) await api(`/api/admin/eras/${eid}`, { method: 'PUT', body: JSON.stringify(payload) }); else await api('/api/admin/eras', { method: 'POST', body: JSON.stringify(payload) }); toast('연도 스토리 저장 완료'); renderAdmin(params); });
    main.querySelectorAll('[data-edera]').forEach((b) => b.addEventListener('click', () => { const s = stories.find((x) => x.era_id === Number(b.dataset.edera)); if (!s) return; $('#eId').value = s.era_id; $('#eYear').value = s.year; $('#eCat').value = s.category_label; $('#eTitle').value = s.keyword_title; $('#eStory').value = s.story_text; $('#eYear').focus(); }));
    main.querySelectorAll('[data-delera]').forEach((b) => b.addEventListener('click', async () => { await api(`/api/admin/eras/${b.dataset.delera}`, { method: 'DELETE' }); renderAdmin(params); }));
  } else if (tab === 'tools') {
    main.innerHTML = `<h2>도구 · 자동화</h2>
      <div class="story-box"><h3>YouTube 깨진 영상 oEmbed 일괄 점검</h3><button type="button" id="btnCheckYt" class="btn btn-accent">지금 점검 실행 (20건)</button><p id="ytRes" style="font-size:13px; color:var(--muted);"></p></div>
      <div class="story-box"><h3>CSV / JSON 일괄 등록 (따옴표·쉼표 안전 파서)</h3><form id="impForm" class="stack-form"><div class="two-col"><select id="impBo"><option value="music">music</option>${MAGAZINE_BOARDS.map((b) => `<option value="${b.id}">${b.label}</option>`).join('')}</select><select id="impFmt"><option value="csv">CSV</option><option value="json">JSON</option></select></div><textarea id="impData" rows="5" placeholder="wr_subject,wr_artist,ca_name,wr_youtube_id,release_year"></textarea><button class="btn btn-primary">일괄 가져오기</button></form><p id="impRes" style="font-size:13px; color:var(--muted);"></p></div>`;
    $('#btnCheckYt').addEventListener('click', async () => { $('#ytRes').textContent = '점검 중...'; const r = await api('/api/admin/check-youtube', { method: 'POST' }); $('#ytRes').textContent = `완료: ${r.checked.length}건 중 깨진 영상 ${r.checked.filter((x) => x.status === 'broken').length}건`; });
    $('#impForm').addEventListener('submit', async (e) => { e.preventDefault(); const fmt = $('#impFmt').value; const raw = $('#impData').value.trim(); const payload = { bo_table: $('#impBo').value, ...(fmt === 'csv' ? { format: 'csv', data: raw } : { format: 'json', items: JSON.parse(raw) }) }; const r = await api('/api/admin/import', { method: 'POST', body: JSON.stringify(payload) }); $('#impRes').textContent = `등록: ${r.inserted}건 / 건너뜀: ${r.skipped || 0}건`; toast(`등록 ${r.inserted}건 완료`); });
  } else if (tab === 'banners') {
    await renderAdminBanners(main);
  } else if (tab === 'shop') {
    await renderAdminShop(main);
  } else if (tab === 'market') {
    await renderAdminMarket(main, params);
  } else if (tab === 'orders') {
    await renderAdminOrders(main);
  } else if (tab === 'promote') {
    await renderAdminPromote(main);
  } else if (tab === 'integrations') {
    await renderAdminIntegrations(main);
  } else if (tab === 'security') {
    await renderAdminSecurity(main);
  } else if (tab === 'security__legacy') {
    const [rep, inq, bw, logs] = await Promise.all([
      api('/api/admin/reports'),
      api('/api/admin/inquiries'),
      api('/api/admin/banned-words'),
      api('/api/admin/logs'),
    ]);
    const reports = rep.reports || [];
    const inquiries = inq.inquiries || [];
    const words = bw.words || [];
    main.innerHTML = `<h2>신고 · 문의 · 보안</h2>
      <h3>신고 접수 (${reports.length}건)</h3>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>종류</th><th>대상</th><th>사유</th><th>신고자</th><th>일시</th><th>상태</th><th>처리</th></tr></thead><tbody>${reports.map((r) => `<tr><td>${r.rp_id}</td><td>${r.target_type === 'post' ? '글' : (r.target_type === 'audio' ? '자작곡' : '댓글')}</td><td>${r.target_type === 'post' ? `<a href="/song/${r.target_id}" data-link="/song/${r.target_id}">${esc(r.target_label || ('#' + r.target_id))}</a>` : (r.target_type === 'audio' ? `<a href="/audio-market/${r.target_id}" data-link="/audio-market/${r.target_id}">${esc(r.target_label || ('#' + r.target_id))}</a>` : esc(r.target_label || ('#' + r.target_id)))}</td><td>${esc(r.reason)}${r.detail ? `<br/><small style="color:var(--muted);">${esc(r.detail)}</small>` : ''}</td><td>${esc(r.reporter_nick || r.reporter_id)}</td><td>${esc(String(r.created_at).slice(0, 16))}</td><td><span class="pill ${r.status === 'pending' ? 'pill-warn' : ''}">${esc(r.status)}</span></td><td>${r.status === 'pending' ? `<button type="button" class="btn btn-accent" data-rep="${r.rp_id}" data-val="resolved">처리완료</button> <button type="button" class="btn" data-rep="${r.rp_id}" data-val="dismissed">기각</button>` : '—'}</td></tr>`).join('') || '<tr><td colspan="8" style="color:var(--muted);">신고가 없습니다.</td></tr>'}</tbody></table></div>
      <h3 style="margin-top:18px;">문의 접수 (${inquiries.length}건)</h3>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>제목</th><th>문의자</th><th>일시</th><th>상태</th><th>답변</th></tr></thead><tbody>${inquiries.map((q) => `<tr><td>${q.iq_id}</td><td><strong>${esc(q.iq_subject)}</strong><div style="white-space:pre-wrap; font-size:12px; color:var(--muted);">${esc(q.iq_content)}</div></td><td>${esc(q.iq_name || '')}${q.iq_email ? `<br/><small>${esc(q.iq_email)}</small>` : ''}</td><td>${esc(String(q.created_at).slice(0, 16))}</td><td><span class="pill ${q.status === 'pending' ? 'pill-warn' : ''}">${esc(q.status)}</span></td><td><textarea rows="2" style="width:220px;" data-ans="${q.iq_id}" placeholder="답변 내용">${esc(q.answer || '')}</textarea><br/><button type="button" class="btn btn-accent" data-saveans="${q.iq_id}">답변 저장</button></td></tr>`).join('') || '<tr><td colspan="6" style="color:var(--muted);">문의가 없습니다.</td></tr>'}</tbody></table></div>
      <h3 style="margin-top:18px;">금칙어 (${words.length}개)</h3>
      <form id="bwForm" class="stack-form" style="max-width:420px; margin-bottom:10px;"><div class="two-col"><input id="bwWord" placeholder="금칙어 (댓글·글·쪽지에 차단)" required/><button class="btn btn-primary">추가</button></div></form>
      <div class="tag-cloud">${words.map((w) => `<button type="button" class="idx-btn" data-delbw="${w.bw_id}" title="눌러서 삭제">${esc(w.word)} ✕</button>`).join('') || '<span style="color:var(--muted); font-size:13px;">등록된 금칙어가 없습니다.</span>'}</div>
      <h3 style="margin-top:18px;">로그인 시도 기록 (최근 20건)</h3>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>키</th><th>실패 횟수</th><th>잠금 해제</th><th>갱신</th></tr></thead><tbody>${(logs.login_attempts || []).map((a) => `<tr><td>${esc(a.attempt_key)}</td><td>${a.fail_count}</td><td>${esc(a.locked_until || '—')}</td><td>${esc(a.updated_at)}</td></tr>`).join('') || '<tr><td colspan="4" style="color:var(--muted);">기록이 없습니다.</td></tr>'}</tbody></table></div>
      <h3 style="margin-top:18px;">관리자 감사 로그 (최근 50건)</h3>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>일시</th><th>관리자</th><th>작업</th><th>내용</th></tr></thead><tbody>${(logs.audit_logs || []).map((a) => `<tr><td>${esc(String(a.created_at).slice(0, 16))}</td><td>${esc(a.mb_id)}</td><td>${esc(a.action)}</td><td>${esc(a.detail)}</td></tr>`).join('') || '<tr><td colspan="4" style="color:var(--muted);">기록이 없습니다.</td></tr>'}</tbody></table></div>`;
    main.querySelectorAll('[data-rep]').forEach((b) => b.addEventListener('click', async () => { await api(`/api/admin/reports/${b.dataset.rep}`, { method: 'PATCH', body: JSON.stringify({ status: b.dataset.val }) }); toast('신고 처리 완료'); renderAdmin(params); }));
    main.querySelectorAll('[data-saveans]').forEach((b) => b.addEventListener('click', async () => { const id = b.dataset.saveans; const ans = main.querySelector(`[data-ans="${CSS.escape(id)}"]`).value.trim(); await api(`/api/admin/inquiries/${id}`, { method: 'PATCH', body: JSON.stringify({ answer: ans }) }); toast('답변 저장 완료'); renderAdmin(params); }));
    $('#bwForm').addEventListener('submit', async (e) => { e.preventDefault(); await api('/api/admin/banned-words', { method: 'POST', body: JSON.stringify({ word: $('#bwWord').value.trim() }) }); toast('금칙어 추가 완료'); renderAdmin(params); });
    main.querySelectorAll('[data-delbw]').forEach((b) => b.addEventListener('click', async () => { await api(`/api/admin/banned-words/${b.dataset.delbw}`, { method: 'DELETE' }); renderAdmin(params); }));
  } else if (tab === 'shop__legacy') {
    main.innerHTML = `<h2>쇼핑몰 관리 (추후 영카트형 확장 예약)</h2><p style="color:var(--muted);">현재 <code>shop_enabled=0</code> 상태이므로 사용자 UI에는 노출되지 않습니다.</p><div class="story-box"><ul><li><code>shop_products</code> / <code>shop_cart</code> / <code>shop_orders</code> 스키마 준비 완료</li><li>추후 연동 예정: 쿠폰·포인트 결제 훅, 토스페이먼츠 / 포트원 / Stripe API</li></ul></div>`;
  }
}

// --- 사람용 사이트맵 (/sitemap) — 검색엔진용 /sitemap.xml 과 별개 -------------------

function renderSitemap() {
  const groups = [
    { title: '음악 탐색', items: [
      ['/', '홈', '추천 명곡 · 실시간 랭킹 · 인기 아티스트'],
      ['/charts', '차트관', 'TOP 200 · 장르별 · 시대별 · 뮤직비디오 차트'],
      ['/genres', '장르관', '장르별 음악 탐색'],
      ['/eras', '시대관', '시대별 흐름과 연도별 스토리 아카이브'],
      ['/collections', '컬렉션', '분위기·상황·목적별 추천 선곡'],
      ['/artists', '아티스트관', 'ㄱ~ㅎ · A~Z 색인과 아티스트별 대표곡'],
      ['/korea', '한국관', 'K-Pop · 가요 · 발라드 · 트로트 · 인디 · OST — 연대별·장르별 한국 음악 큐레이션'],
      ['/discover', '발견', '추천 · 인기 급상승 · 태그 · 논스톱 모음'],
      ['/search', '통합 검색', '곡 · 아티스트 · 태그 검색'],
      ['/shop', '음악 장비 추천샵', '헤드폰 · 블루투스 스피커 · 턴테이블/CD · USB 마이크 (쿠팡 파트너스)'],
    ] },
    { title: '매거진', items: [
      ['/board/news', '음악 뉴스', '최신 음악계 소식, 페스티벌, 공연 이슈'],
      ['/board/new-releases', '신곡·새 앨범', '주목할 만한 신곡과 앨범 리뷰'],
      ['/board/history', '음악의 역사', '1960년대부터 현재까지 음악사의 결정적 순간들'],
      ['/board/guide', '장르·용어 백과', '장르 특징, 템포(BPM), 리듬 구조와 감상 백과'],
      ['/board/community', '자유·추천', '회원들이 자유롭게 곡을 추천하고 감상을 나누는 공간'],
    ] },
    { title: '내 음악 · 회원', items: [
      ['/my-music', '내 음악', '맞춤 추천 · 최근 들은 곡 · 좋아한 음악 · 내 앨범'],
      ['/messages', '쪽지함', '회원 간 쪽지'],
      ['/write', '곡 · 글 등록', '새 곡과 글 등록'],
      ['/login', '로그인 · 회원가입', '회원 로그인과 가입'],
      ['/account', '내 계정', '내 정보 · 비밀번호 변경 · 포인트 내역'],
    ] },
    { title: '서비스 안내', items: [
      ['/about', '사이트 소개', 'OMP(Open Music Platform) 소개'],
      ['/privacy', '개인정보처리방침', '개인정보 수집·이용 안내'],
      ['/terms', '이용약관', '서비스 이용 조건과 절차'],
      ['/contact', '문의하기', '제휴 · 저작권 · 오류 제보'],
    ] },
  ];
  const sec = (g) => `<section class="sitemap-group"><h2>${g.title}</h2><ul class="sitemap-list">${g.items.map(([href, label, desc]) => `<li><a href="${href}" data-link="${href}">${label}</a><span>${desc}</span></li>`).join('')}</ul></section>`;
  root().innerHTML = `<div class="panel detail-layout sitemap-page"><h1>사이트맵</h1><p class="sitemap-lead">OMP(Open Music Platform)의 주요 메뉴와 게시판을 한눈에 정리했습니다.</p>${groups.map(sec).join('')}<p class="sitemap-xml-note">검색엔진용 사이트맵: <a href="/sitemap.xml" target="_blank" rel="noopener">/sitemap.xml</a></p></div>`;
}

// =====================================================================
// v5.0: 공유 버튼 11종 (oob.kr 동일 구성)
//   카카오톡 · 네이버밴드 · 네이버 · 페이스북 · X(트위터) · 텀블러 · 핀터레스트 · 스레드 · 텔레그램 · 라인 · 링크 복사
//   · 각 버튼 = 플랫폼 실제 아이콘 인라인 SVG(외부 이미지 0) + 실제 공유 주소
//   · 카카오톡: JS SDK 키(KAKAO_JS_KEY) 설정 시 SDK 공유, 미설정 시 모바일 공유/링크 복사 폴백 + 안내 토스트
//   · 링크 복사: "주소가 복사되었습니다." 토스트
// =====================================================================
const SHARE_TILE = {
  kakao: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#FEE500"/><path fill="#191919" d="M12 5.1c-3.7 0-6.7 2.3-6.7 5.1 0 1.8 1.1 3.3 2.9 4.2l-.7 2c-.1.3.2.6.5.4l2.4-1.6c.5.1 1.1.15 1.6.15 3.7 0 6.7-2.3 6.7-5.1s-3-5.1-6.7-5.1z"/></svg>`,
  band: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#00C73C"/><path fill="#fff" d="M6.6 4.4h3.1v5.1c.9-1 2.1-1.6 3.6-1.6 2.9 0 5 2.2 5 5.4s-2.1 5.4-5 5.4c-1.5 0-2.7-.6-3.6-1.6v1.4H6.6V4.4zm5.9 7.1c-1.5 0-2.8 1.1-2.8 2.6s1.3 2.6 2.8 2.6 2.8-1.1 2.8-2.6-1.3-2.6-2.8-2.6z"/></svg>`,
  naver: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#03C75A"/><path fill="#fff" transform="translate(4.55 4.55) scale(0.62)" d="M16.273 12.845 7.376 0H0v24h7.726V11.156L16.624 24H24V0h-7.727v12.845Z"/></svg>`,
  facebook: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#1877F2"/><path fill="#fff" d="M13.9 20.5v-7h2.35l.35-2.7h-2.7V9.06c0-.78.22-1.31 1.34-1.31h1.43V5.33c-.25-.03-1.1-.11-2.09-.11-2.07 0-3.48 1.26-3.48 3.58v2H8.75v2.7h2.35v7h2.8z"/></svg>`,
  x: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#0F1419"/><path fill="#fff" transform="translate(5.2 5.2) scale(0.5667)" d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"/></svg>`,
  tumblr: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#36465D"/><path fill="#fff" transform="translate(4.8 4.2) scale(0.64)" d="M14.563 24c-5.093 0-7.031-3.756-7.031-6.411V9.747H5.116V6.648c3.63-1.313 4.512-4.596 4.71-6.469C9.84.051 9.941 0 9.999 0h3.517v6.114h4.801v3.633h-4.82v7.47c.016 1.001.375 2.371 2.207 2.371h.09c.631-.02 1.486-.205 1.936-.419l1.156 3.425c-.436.636-2.4 1.374-4.156 1.404h-.178l.011.002z"/></svg>`,
  pinterest: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#E60023"/><path fill="#fff" transform="translate(3.3 3.3) scale(0.725)" d="M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.663.967-2.911 2.168-2.911 1.024 0 1.518.769 1.518 1.688 0 1.029-.653 2.567-.992 3.992-.285 1.193.6 2.165 1.775 2.165 2.128 0 3.768-2.245 3.768-5.487 0-2.861-2.063-4.869-5.008-4.869-3.41 0-5.409 2.562-5.409 5.199 0 1.033.394 2.143.889 2.741.099.12.112.225.085.345-.09.375-.293 1.199-.334 1.363-.053.225-.172.271-.401.165-1.495-.69-2.433-2.878-2.433-4.646 0-3.776 2.748-7.252 7.92-7.252 4.158 0 7.392 2.967 7.392 6.923 0 4.135-2.607 7.462-6.233 7.462-1.214 0-2.354-.629-2.758-1.379l-.749 2.848c-.269 1.045-1.004 2.352-1.498 3.146 1.123.345 2.306.535 3.55.535 6.607 0 11.985-5.365 11.985-11.987C23.97 5.39 18.592.026 11.985.026L12.017 0z"/></svg>`,
  threads: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#101014"/><path fill="#fff" transform="translate(4.2 4.2) scale(0.65)" d="M12.186 24h-.007c-3.581-.024-6.334-1.205-8.184-3.509C2.35 18.44 1.5 15.586 1.472 12.01v-.017c.03-3.579.879-6.43 2.525-8.482C5.845 1.205 8.6.024 12.18 0h.014c2.746.02 5.043.725 6.826 2.098 1.677 1.29 2.858 3.13 3.509 5.467l-2.04.569c-1.104-3.96-3.898-5.984-8.304-6.015-2.91.022-5.11.936-6.54 2.717C4.307 6.504 3.616 8.914 3.589 12c.027 3.086.718 5.496 2.057 7.164 1.43 1.783 3.631 2.698 6.54 2.717 2.623-.02 4.358-.631 5.8-2.045 1.647-1.613 1.618-3.593 1.09-4.798-.31-.71-.873-1.3-1.634-1.75-.192 1.352-.622 2.446-1.284 3.272-.886 1.102-2.14 1.704-3.73 1.79-1.202.065-2.361-.218-3.259-.801-1.063-.689-1.685-1.74-1.752-2.964-.065-1.19.408-2.285 1.33-3.082.88-.76 2.119-1.207 3.583-1.291a13.853 13.853 0 0 1 3.02.142c-.126-.742-.375-1.332-.75-1.757-.513-.586-1.308-.883-2.359-.89h-.029c-.844 0-1.992.232-2.721 1.32L7.734 7.847c.98-1.454 2.568-2.256 4.478-2.256h.044c3.194.02 5.097 1.975 5.287 5.388.108.046.216.094.321.142 1.49.7 2.58 1.761 3.154 3.07.797 1.82.871 4.79-1.548 7.158-1.85 1.81-4.094 2.628-7.277 2.65Zm1.003-11.69c-.242 0-.487.007-.739.021-1.836.103-2.98.946-2.916 2.143.067 1.256 1.452 1.839 2.784 1.767 1.224-.065 2.818-.543 3.086-3.71a10.5 10.5 0 0 0-2.215-.221z"/></svg>`,
  telegram: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#26A5E4"/><path fill="#fff" transform="translate(4.5 4.5) scale(0.625)" d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>`,
  line: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#F7F7F7"/><rect x="0.5" y="0.5" width="23" height="23" rx="5.5" fill="none" stroke="#c9c9c9"/><path fill="#06C755" transform="translate(2.1 2.1) scale(0.825)" d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#64748B"/><path d="M9.7 14.3l4.6-4.6M8.2 11.9l-1.6 1.6a2.7 2.7 0 003.8 3.8l1.6-1.6M15.8 12.1l1.6-1.6a2.7 2.7 0 00-3.8-3.8l-1.6 1.6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>`,
};

function shareBarHtml(p) {
  const title = p.wr_subject || 'OMP';
  const url = `${location.origin}/song/${p.wr_id}`;
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const img = validYtId(p.wr_youtube_id) ? ytThumb(p.wr_youtube_id) : `${location.origin}/images/omp-favicon-192.png`;
  const desc = String(p.story_text || p.wr_content || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const body = encodeURIComponent(`${title}\n${url}`);
  const links = [
    { id: 'kakao', label: '카카오톡으로 보내기' },
    { id: 'band', label: '네이버밴드로 보내기', href: `https://band.us/plugin/share?body=${body}&route=${u}`, popup: '410,540' },
    { id: 'naver', label: '네이버로 보내기', href: `https://share.naver.com/web/shareView?url=${u}&title=${t}`, popup: '500,560' },
    { id: 'facebook', label: '페이스북으로 보내기', href: `https://www.facebook.com/sharer/sharer.php?u=${u}`, popup: '600,400' },
    { id: 'x', label: 'X(트위터)로 보내기', href: `https://twitter.com/intent/tweet?url=${u}&text=${t}`, popup: '600,400' },
    { id: 'tumblr', label: '텀블러로 보내기', href: `https://www.tumblr.com/widgets/share/tool?canonicalUrl=${u}&title=${t}`, popup: '540,600' },
    { id: 'pinterest', label: '핀터레스트로 보내기', href: `https://www.pinterest.com/pin/create/button/?url=${u}&media=${encodeURIComponent(img)}&description=${t}`, popup: '800,500' },
    { id: 'threads', label: '스레드로 보내기', href: `https://www.threads.net/intent/post?text=${body}`, popup: '600,600' },
    { id: 'telegram', label: '텔레그램으로 보내기', href: `https://t.me/share/url?url=${u}&text=${t}`, popup: '600,500' },
    { id: 'line', label: '라인으로 보내기', href: `https://social-plugins.line.me/lineit/share?url=${u}`, popup: '560,600' },
    { id: 'copy', label: '링크 복사' },
  ];
  const items = links.map((s) => {
    const svg = SHARE_TILE[s.id] || '';
    if (s.id === 'kakao' || s.id === 'copy') {
      return `<li><button type="button" class="share-btn share-${s.id}" data-share-service="${s.id}" title="${s.label}" aria-label="${s.label}">${svg}</button></li>`;
    }
    return `<li><a class="share-btn share-${s.id}" href="${esc(s.href)}" target="_blank" rel="noopener noreferrer" data-share-service="${s.id}" data-popup="${s.popup}" title="${s.label}" aria-label="${s.label}">${svg}</a></li>`;
  }).join('');
  return `<div class="share-box" id="shareBox" data-share-url="${esc(url)}" data-share-title="${esc(title)}" data-share-desc="${esc(desc)}" data-share-img="${esc(img)}">
    <span class="share-title">공유하기</span>
    <ul class="share-list" id="shareList" aria-label="공유 버튼 11종">${items}</ul>
  </div>`;
}

let kakaoSdkPromise = null;
function ensureKakaoSdk() {
  if (window.Kakao && window.Kakao.Share) return Promise.resolve();
  if (kakaoSdkPromise) return kakaoSdkPromise;
  kakaoSdkPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { kakaoSdkPromise = null; reject(new Error('kakao sdk load failed')); };
    document.head.appendChild(s);
  });
  return kakaoSdkPromise;
}

async function copyShareUrl(url) {
  try {
    if (navigator.clipboard && window.isSecureContext !== false) { await navigator.clipboard.writeText(url); return true; }
  } catch (e) {}
  try {
    const ta = document.createElement('textarea');
    ta.value = url; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, url.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (e) { return false; }
}

async function shareKakao(url, title, desc, img) {
  const key = (state.auth && state.auth.kakao_js_key) || '';
  if (key) {
    try {
      await ensureKakaoSdk();
      if (window.Kakao) {
        if (typeof window.Kakao.isInitialized === 'function' && !window.Kakao.isInitialized()) window.Kakao.init(key);
        if (window.Kakao.Share && typeof window.Kakao.Share.sendDefault === 'function') {
          window.Kakao.Share.sendDefault({
            objectType: 'feed',
            content: { title, description: desc || title, imageUrl: img, link: { mobileWebUrl: url, webUrl: url } },
            buttons: [{ title: 'OMP에서 듣기', link: { mobileWebUrl: url, webUrl: url } }],
          });
          return;
        }
      }
    } catch (e) { console.warn('kakao share error', e); }
  }
  // JS SDK 키 미설정/실패 → 모바일이면 기기 공유 시트, 아니면 링크 복사 + 안내 토스트
  if (isMobileViewportNow() && typeof navigator.share === 'function') {
    try { await navigator.share({ title, text: desc || title, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  await copyShareUrl(url);
  toast('카카오톡 공유 키 연동 전 — 주소를 복사했어요. 카카오톡에 붙여넣어 보내세요.');
}

function bindShareBar(p) {
  const bar = $('#shareList');
  if (!bar) return;
  const box = $('#shareBox');
  const url = (box && box.dataset.shareUrl) || `${location.origin}/song/${p.wr_id}`;
  const title = (box && box.dataset.shareTitle) || p.wr_subject || 'OMP';
  const desc = (box && box.dataset.shareDesc) || '';
  const img = (box && box.dataset.shareImg) || '';
  bar.querySelectorAll('a[data-popup]').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const [w, h] = String(a.dataset.popup || '600,500').split(',').map(Number);
      const left = Math.max(0, Math.round(((window.screenX || 0) + ((window.outerWidth || 1024) - w) / 2)));
      const top = Math.max(0, Math.round(((window.screenY || 0) + ((window.outerHeight || 768) - h) / 2)));
      const win = window.open(a.href, `ompShare_${a.dataset.shareService}`, `popup=yes,width=${w},height=${h},left=${left},top=${top}`);
      if (!win) window.open(a.href, '_blank', 'noopener,noreferrer');
    });
  });
  const kakao = bar.querySelector('[data-share-service="kakao"]');
  if (kakao) kakao.addEventListener('click', (e) => { e.preventDefault(); shareKakao(url, title, desc, img); });
  const copy = bar.querySelector('[data-share-service="copy"]');
  if (copy) copy.addEventListener('click', async (e) => {
    e.preventDefault();
    const ok = await copyShareUrl(url);
    if (!ok) { try { window.prompt('주소를 복사해 주세요', url); } catch {} }
    toast('주소가 복사되었습니다.');
  });
}

// --- 라우터 (새 허브 4개 추가 + 상단 메뉴 활성 표시) --------------------------

async function renderRoute() {
  cleanupHeroCarousel(); // SPA 라우트 이동 시 추천 명곡 캐러셀 타이머·리스너 정리
  if (state.mainBannerTimer) { clearInterval(state.mainBannerTimer); state.mainBannerTimer = null; }
  hideMemberPopup();
  if (!(location.pathname === '/messages' && new URLSearchParams(location.search).get('tab') === 'chat')) cleanupChatPoll();
  const path = location.pathname; const params = new URLSearchParams(location.search);
  try {
    if (path === '/' || path === '/index.html') await renderHome();
    else if (path === '/charts') await renderCharts(params);
    else if (path === '/artists') await renderArtists(params);
    else if (path.startsWith('/artist/')) await renderArtistDetail(path.replace('/artist/', ''));
    else if (path === '/genres') await renderGenres();
    else if (path === '/eras') await renderEras();
    else if (path === '/collections') await renderCollections(params);
    else if (path === '/search') await renderSearch(params);
    else if (path === '/discover') await renderDiscovery(params);
    else if (path.startsWith('/board/')) await renderBoard(path.replace('/board/', ''));
    else if (path.startsWith('/song/')) await renderSongDetail(Number(path.replace('/song/', '')));
    else if (path.startsWith('/member/')) await renderMemberPosts(decodeURIComponent(path.split('/')[2] || ''), params);
    else if (path === '/reset-password') renderResetPassword(params);
    else if (path === '/my-music') await renderMyMusic(params);
    else if (path === '/messages') await renderMessages(params);
    else if (path === '/login' || path === '/register') renderLogin(params);
    else if (path === '/write') await renderWrite(params);
    else if (path === '/account') await renderAccount();
    else if (path === '/admin') await renderAdmin(params);
    else if (['/about', '/privacy', '/terms', '/contact'].includes(path)) renderStaticInfo(path.slice(1));
    else if (path === '/sitemap') renderSitemap();
    else await renderHome();
  } catch (err) { root().innerHTML = `<div class="panel"><h2>페이지를 불러올 수 없습니다</h2><p>${esc(err.message)}</p></div>`; }
  try {
    const navMap = { '/': '/', '/charts': '/charts', '/artists': '/artists', '/genres': '/genres', '/eras': '/eras', '/collections': '/collections', '/discover': '/discover' };
    const activeHref = path.startsWith('/artist/') ? '/artists' : (path.startsWith('/board/') ? '/board/news' : (navMap[path] || ''));
    document.querySelectorAll('.main-nav a').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === activeHref));
  } catch {}
}

// =====================================================================
// v5.1: /shop 음악 장비 제휴샵 · 공지 띠/팝업 · 내비게이션 메뉴 · 성능(SWR·병렬 부팅)
// =====================================================================

// --- 성능: localStorage SWR 캐시 (공용 데이터 즉시 렌더 후 백그라운드 갱신) ---
const SWR_PREFIX = 'omp_swr_v1:';
function swrRead(path) { try { const raw = localStorage.getItem(SWR_PREFIX + path); return raw ? JSON.parse(raw) : null; } catch { return null; } }
function swrWrite(path, data) { try { localStorage.setItem(SWR_PREFIX + path, JSON.stringify(data)); } catch {} }

// --- 상단 내비게이션 메뉴 (site_settings.nav_menu) ---
const DEFAULT_NAV_MENU_CLIENT = [
  { id: 'artists', label: '아티스트', href: '/artists', visible: true, order: 1 },
  { id: 'genres', label: '장르관', href: '/genres', visible: true, order: 2 },
  { id: 'eras', label: '시대관', href: '/eras', visible: true, order: 3 },
  { id: 'collections', label: '컬렉션', href: '/collections', visible: true, order: 4 },
  { id: 'charts', label: '차트관', href: '/charts', visible: true, order: 5 },
  { id: 'korea', label: '한국관', href: '/korea', visible: true, order: 6 },
  { id: 'magazine', label: '매거진', href: '/board/news', visible: true, order: 7 },
  { id: 'discover', label: '발견', href: '/discover', visible: true, order: 8 },
  { id: 'shop', label: '장비샵', href: '/shop', visible: false, order: 9 },
];
function navMenuItems() {
  let raw = state.settings && state.settings.nav_menu;
  let arr = null;
  if (Array.isArray(raw)) arr = raw;
  else if (typeof raw === 'string' && raw.trim()) { try { arr = JSON.parse(raw); } catch { arr = null; } }
  if (!Array.isArray(arr) || !arr.length) arr = DEFAULT_NAV_MENU_CLIENT;
  return arr.map((it, i) => ({
    id: String(it.id || `m${i}`),
    label: String(it.label || ''),
    href: String(it.href || '/'),
    visible: !(it.visible === false || it.visible === 0 || it.visible === '0'),
    order: Number(it.order ?? i + 1),
  })).sort((a, b) => a.order - b.order || String(a.id).localeCompare(String(b.id)));
}
function applyNavMenu() {
  const nav = document.querySelector('.main-nav');
  if (!nav) return;
  const items = navMenuItems().filter((it) => it.visible && it.label && it.href);
  if (!items.length) return;
  nav.innerHTML = items.map((it) => `<a href="${esc(it.href)}" data-link="${esc(it.href)}" data-nav-id="${esc(it.id)}">${esc(it.label)}</a>`).join('');
  try {
    const path = location.pathname;
    const navMap = { '/': '/', '/charts': '/charts', '/artists': '/artists', '/genres': '/genres', '/eras': '/eras', '/collections': '/collections', '/discover': '/discover', '/shop': '/shop', '/korea': '/korea' };
    const activeHref = path.startsWith('/artist/') ? '/artists' : (path.startsWith('/board/') ? '/board/news' : (navMap[path] || ''));
    nav.querySelectorAll('a').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === activeHref));
  } catch {}
}

// --- 방문 기록 (비동기 · 화면 렌더를 블로킹하지 않음) ---
function trackPageView(path) {
  try {
    if (!path || path.startsWith('/admin') || path.startsWith('/api/')) return;
    const payload = { path };
    // v5.4: 첫 랜딩에서만 실제 document.referrer(외부 유입)를 보조 전달 — 이후 SPA 이동은 서버가 내부 이동(direct)으로 처리
    if (!initialReferrerSent) {
      initialReferrerSent = true;
      if (INITIAL_REFERRER) payload.referrer = INITIAL_REFERRER;
    }
    fetch('/api/pageview', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).catch(() => {});
  } catch {}
}

// --- /shop 음악 장비 제휴샵 ---
const SHOP_DISCLOSURE_DEFAULT = '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';
const SHOP_PRICE_NOTICE_DEFAULT = '가격·재고·평점은 확인 시점 기준이며 변동될 수 있습니다.';
const SHOP_CATEGORY_LABELS = {
  headphones: '🎧 헤드폰/이어폰',
  speakers: '🔊 블루투스 스피커',
  player: '💿 턴테이블/CD',
  microphones: '🎙️ USB 마이크',
};
function shopPriceFmt(n) { return `${Number(n || 0).toLocaleString('ko-KR')}원`; }
function shopCardHtml(it) {
  const img = it.image_url || '';
  const catLabel = it.category_label || SHOP_CATEGORY_LABELS[it.category] || it.category || '';
  return `<article class="shop-card" data-shop-item data-shop-cat="${esc(it.category)}" data-shop-id="${it.si_id}">
    <div class="shop-thumb-wrap">${img ? `<img class="shop-thumb" src="${esc(img)}" alt="${esc(it.name)}" loading="lazy" decoding="async" />` : '<div class="shop-thumb shop-thumb-empty">🎵</div>'}</div>
    <div class="shop-card-body">
      <span class="shop-cat-pill">${esc(catLabel)}</span>
      <h3 class="shop-name">${esc(it.name)}</h3>
      <div class="shop-price-row"><strong class="shop-price">${shopPriceFmt(it.price)}</strong>${it.delivery ? `<span class="shop-delivery">${esc(it.delivery)}</span>` : ''}</div>
      ${it.price_note ? `<div class="shop-price-note">${esc(it.price_note)}</div>` : ''}
      <div class="shop-rating"><span class="shop-star">★</span> <strong>${Number(it.rating || 0).toFixed(1)}</strong> · 리뷰 ${Number(it.review_count || 0).toLocaleString('ko-KR')}개</div>
      <p class="shop-tagline">${esc(it.tagline || '')}</p>
      <a class="shop-buy-btn" href="${esc(it.affiliate_url)}" target="_blank" rel="noopener noreferrer sponsored">쿠팡에서 보기 ↗</a>
      <div class="shop-price-notice-sm">※ 가격·재고는 확인 시점 기준 변동될 수 있음</div>
    </div>
  </article>`;
}
async function renderShop(params) {
  const data = await api('/api/shop');
  const items = data.items || [];
  const cats = data.categories || [];
  const disclosure = data.disclosure || SHOP_DISCLOSURE_DEFAULT;
  const priceNotice = data.price_notice || SHOP_PRICE_NOTICE_DEFAULT;
  const sel = params.get('cat') || 'all';
  const chip = (key, label, count) => `<button type="button" class="shop-chip ${sel === key ? 'active' : ''}" data-shop-cat="${esc(key)}">${esc(label)}<span class="shop-chip-n">${count}</span></button>`;
  const chips = [chip('all', '전체', items.length), ...cats.map((c) => chip(c.key, c.label, c.count))].join('');
  root().innerHTML = `<div class="panel shop-page">
    ${marketTabsHtml('shop')}
    <div class="shop-head">
      <div><h1 class="shop-title">🎧 음악 장비 추천샵</h1><p class="shop-sub">OMP가 직접 골라 링크를 확인한 음악 장비 ${items.length}종입니다. 구매는 쿠팡에서 바로 이어집니다.</p></div>
      <span class="pill">쿠팡 파트너스</span>
    </div>
    <div class="shop-disclosure" data-shop-disclosure="top">${esc(disclosure)}</div>
    <p class="shop-notice">※ ${esc(priceNotice)} 가격·재고는 쿠팡에서 확인해 주세요.</p>
    <div class="shop-chips" role="tablist" aria-label="카테고리 필터">${chips}</div>
    <div id="shopGrid" class="shop-grid">${items.map(shopCardHtml).join('') || '<p class="shop-empty">등록된 상품이 없습니다.</p>'}</div>
    <div class="shop-disclosure" data-shop-disclosure="bottom">${esc(disclosure)}</div>
  </div>`;
  const apply = (key) => {
    root().querySelectorAll('[data-shop-cat][role], .shop-chip').forEach((b) => b.classList.toggle('active', b.dataset.shopCat === key));
    root().querySelectorAll('#shopGrid [data-shop-item]').forEach((el) => {
      const show = key === 'all' || el.dataset.shopCat === key;
      el.hidden = !show; el.classList.toggle('hidden', !show);
    });
    const u = new URL(location.href);
    if (key === 'all') u.searchParams.delete('cat'); else u.searchParams.set('cat', key);
    history.replaceState({}, '', u.pathname + u.search);
  };
  root().querySelectorAll('.shop-chip').forEach((b) => b.addEventListener('click', () => apply(b.dataset.shopCat)));
  if (sel !== 'all') apply(sel);
}

// --- 공지 띠 배너 · 공지 팝업 ---
const POPUP_HIDE_PREFIX = 'omp_popup_hide_';
let noticePopupQueue = [];
let noticePopupIdx = 0;
function kstTodayStr() { try { return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10); } catch { return ''; } }
async function initNoticeStripAndPopup() {
  try {
    // 관리자 센터에서는 공지 띠·팝업을 띄우지 않는다 (관리 화면 가림 방지)
    if (location.pathname.startsWith('/admin')) { renderNoticeStrip(null); closeNoticePopup(); return; }
    const data = await api('/api/banners');
    renderNoticeStrip(data.strip || null);
    const today = kstTodayStr();
    const popups = (data.popups || []).filter((p) => { try { return localStorage.getItem(POPUP_HIDE_PREFIX + p.bn_id) !== today; } catch { return true; } });
    noticePopupQueue = popups; noticePopupIdx = 0;
    showNextNoticePopup();
  } catch {}
}
function renderNoticeStrip(strip) {
  const host = $('#noticeStrip');
  if (!host) return;
  if (!strip || !(strip.bn_title || strip.bn_content)) { host.hidden = true; host.classList.add('hidden'); host.innerHTML = ''; return; }
  const text = strip.bn_title || strip.bn_content;
  const isExt = /^https?:/.test(strip.bn_link || '');
  const inner = strip.bn_link
    ? `<a href="${esc(strip.bn_link)}" ${isExt ? 'target="_blank" rel="noopener"' : `data-link="${esc(strip.bn_link)}"`}>${esc(text)} ${strip.bn_link_label ? `<strong>${esc(strip.bn_link_label)} →</strong>` : '→'}</a>`
    : `<span>${esc(text)}</span>`;
  host.innerHTML = `<div class="notice-strip-inner"><span class="notice-strip-badge">공지</span>${inner}</div>`;
  host.hidden = false; host.classList.remove('hidden');
}
function closeNoticePopup() { const el = $('#noticePopup'); if (el) { el.hidden = true; el.classList.add('hidden'); el.innerHTML = ''; } }
function showNextNoticePopup() {
  const el = $('#noticePopup');
  if (!el) return;
  while (noticePopupIdx < noticePopupQueue.length) {
    const p = noticePopupQueue[noticePopupIdx];
    noticePopupIdx += 1;
    if (!p || !(p.bn_title || p.bn_content)) continue;
    const isExt = /^https?:/.test(p.bn_link || '');
    const linkHtml = p.bn_link ? `<a class="btn btn-accent notice-popup-link" href="${esc(p.bn_link)}" ${isExt ? 'target="_blank" rel="noopener"' : `data-link="${esc(p.bn_link)}"`} data-popup-link="1">${esc(p.bn_link_label || '자세히 보기')}</a>` : '';
    el.innerHTML = `<div class="notice-popup-card" role="dialog" aria-modal="true" aria-label="${esc(p.bn_title || '공지')}">
      <button type="button" class="notice-popup-close" data-popup-close="1" aria-label="닫기">✕</button>
      <h2 class="notice-popup-title">${esc(p.bn_title || '공지사항')}</h2>
      <div class="notice-popup-body">${esc(p.bn_content || '').replace(/\n/g, '<br/>')}</div>
      <div class="notice-popup-actions">${linkHtml}<button type="button" class="btn" data-popup-hide="1">오늘 하루 보지 않기</button><button type="button" class="btn btn-accent" data-popup-close="1">닫기</button></div>
    </div>`;
    el.hidden = false; el.classList.remove('hidden');
    el.querySelectorAll('[data-popup-close]').forEach((b) => b.addEventListener('click', () => { closeNoticePopup(); showNextNoticePopup(); }));
    const hideBtn = el.querySelector('[data-popup-hide]');
    if (hideBtn) hideBtn.addEventListener('click', () => { try { localStorage.setItem(POPUP_HIDE_PREFIX + p.bn_id, kstTodayStr()); } catch {} closeNoticePopup(); showNextNoticePopup(); });
    el.querySelectorAll('[data-popup-link]').forEach((a) => a.addEventListener('click', () => { closeNoticePopup(); }));
    return;
  }
  closeNoticePopup();
}

// =====================================================================
// 관리자 v5.1 — 방문자 통계 / 게시판·메뉴 / 배너·팝업 / 장비샵 / 외부 키·광고 / 보안·백업
// =====================================================================

function svgBarChart(daily) {
  const W = 720, H = 220, padL = 42, padR = 12, padT = 16, padB = 30;
  const n = daily.length || 1;
  const maxV = Math.max(10, ...daily.map((d) => Math.max(Number(d.views || 0), Number(d.visitors || 0))));
  const innerW = W - padL - padR, innerH = H - padT - padB;
  const step = innerW / n;
  const barW = Math.max(4, Math.min(26, step * 0.55));
  const y = (v) => padT + innerH - (v / maxV) * innerH;
  const bars = daily.map((d, i) => {
    const cx = padL + step * i + step / 2;
    const vh = (Number(d.views || 0) / maxV) * innerH;
    return `<rect x="${(cx - barW / 2).toFixed(1)}" y="${(padT + innerH - vh).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0, vh).toFixed(1)}" rx="3" fill="url(#ompBarGrad)"><title>${esc(d.date)} 페이지뷰 ${d.views} · 방문자 ${d.visitors}</title></rect>`;
  }).join('');
  const linePts = daily.map((d, i) => `${(padL + step * i + step / 2).toFixed(1)},${y(Number(d.visitors || 0)).toFixed(1)}`).join(' ');
  const dots = daily.map((d, i) => `<circle cx="${(padL + step * i + step / 2).toFixed(1)}" cy="${y(Number(d.visitors || 0)).toFixed(1)}" r="3" fill="#22c55e"><title>${esc(d.date)} 방문자 ${d.visitors}</title></circle>`).join('');
  const labels = daily.map((d, i) => (i % 2 === 0 || i === n - 1) ? `<text x="${(padL + step * i + step / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#94a3b8">${esc(String(d.date).slice(5))}</text>` : '').join('');
  const gridLines = [0, 0.5, 1].map((r) => { const gy = padT + innerH - r * innerH; return `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" stroke="currentColor" stroke-opacity="0.14" stroke-width="1"/><text x="${padL - 6}" y="${gy + 3}" text-anchor="end" font-size="10" fill="#94a3b8">${Math.round(maxV * r)}</text>`; }).join('');
  return `<svg class="adm-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="최근 14일 페이지뷰·방문자 추이" preserveAspectRatio="xMidYMid meet">
    <defs><linearGradient id="ompBarGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#8b5cf6"/><stop offset="100%" stop-color="#6d28d9"/></linearGradient></defs>
    ${gridLines}${bars}<polyline points="${linePts}" fill="none" stroke="#22c55e" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${dots}${labels}
  </svg>`;
}

async function renderAdminAnalytics(main, excludeBots = true) {
  const d = await api(`/api/admin/analytics?exclude_bots=${excludeBots ? 1 : 0}`);
  const s = d.summary || {};
  const totals = d.totals_14d || { views: 0, visitors: 0 };
  const today = d.today_stats || { views: 0, visitors: 0 };
  const modeLabel = excludeBots ? '봇 제외' : '봇 포함 전체';
  const traffic = d.traffic || { total: 0, items: [], top_referrers: [], top_landing: [] };
  const trafficTotal = Math.max(0, Number(traffic.total || 0));
  const trafficItems = traffic.items || [];
  const topReferrers = traffic.top_referrers || [];
  const topLanding = traffic.top_landing || [];
  const maxHost = Math.max(1, ...topReferrers.map((r) => Number(r.cnt || 0)));
  const maxLanding = Math.max(1, ...topLanding.map((r) => Number(r.cnt || 0)));
  const songScore = (p) => Number(p.wr_hit || 0) + Number(p.play_count || 0) * 2;
  const maxSong = Math.max(1, ...(d.top_songs || []).map(songScore));
  const genreTotal = Math.max(1, (d.genres || []).reduce((a, g) => a + Number(g.cnt || 0), 0));
  const postTotal = Math.max(1, Number(s.total_posts || 0));
  const trafficBarsHtml = trafficItems.map((it) => {
    const count = Number(it.count || 0);
    const pct = Number(it.pct || 0);
    const w = trafficTotal > 0 ? Math.max(count > 0 ? 2 : 0, Math.round((count / trafficTotal) * 100)) : 0;
    return `<div class="adm-hbar-row adm-traffic-row"><span class="adm-hbar-label">${esc(it.label || TRAFFIC_TYPE_LABELS[it.key] || it.key)}</span><div class="adm-hbar-track"><span class="adm-hbar-fill" style="width:${w}%"></span></div><span class="adm-hbar-val">${count.toLocaleString()}건 · ${pct.toFixed(1)}%</span></div>`;
  }).join('');
  const topReferrersHtml = topReferrers.length
    ? `<ol class="adm-rank-list adm-traffic-rank">${topReferrers.map((r, i) => {
        const cnt = Number(r.cnt || 0);
        const w = Math.max(4, Math.round((cnt / maxHost) * 100));
        return `<li><span class="adm-rank-num">${i + 1}</span><span class="adm-traffic-name">${esc(r.host)}</span><small class="muted">${esc(TRAFFIC_TYPE_LABELS[r.type] || r.type || '기타')} · ${cnt.toLocaleString()}건</small><span class="adm-bar" style="width:${w}%"></span></li>`;
      }).join('')}</ol>`
    : '<p class="muted">아직 외부 유입 리퍼러가 없습니다. v5.4 배포 이후 외부 링크·검색에서 들어오면 여기에 쌓입니다.</p>';
  const topLandingHtml = topLanding.length
    ? `<ol class="adm-rank-list adm-traffic-rank">${topLanding.map((r, i) => {
        const cnt = Number(r.cnt || 0);
        const w = Math.max(4, Math.round((cnt / maxLanding) * 100));
        return `<li><span class="adm-rank-num">${i + 1}</span><a href="${esc(r.path)}" data-link="${esc(r.path)}">${esc(r.path)}</a><small class="muted">${cnt.toLocaleString()}건</small><span class="adm-bar" style="width:${w}%"></span></li>`;
      }).join('')}</ol>`
    : '<p class="muted">아직 랜딩 페이지 기록이 없습니다. v5.4 배포 이후 첫 방문 페이지부터 집계됩니다.</p>';
  main.innerHTML = `<div class="adm-analytics-head">
      <div>
        <h2>방문자 · 유입 통계 대시보드</h2>
        <p class="adm-note">최근 14일 (${esc(d.range?.from || '')} ~ ${esc(d.range?.to || '')}, KST) · 현재 보기: <strong>${modeLabel}</strong> · D1 <code>page_views</code> / <code>page_view_events</code> / <code>search_logs</code> / <code>posts</code> / <code>members</code> 집계</p>
      </div>
      <label class="adm-bot-toggle" for="admExcludeBots">
        <input id="admExcludeBots" type="checkbox" ${excludeBots ? 'checked' : ''} />
        <span class="adm-bot-toggle-track" aria-hidden="true"></span>
        <span class="adm-bot-toggle-text"><strong>봇 제외 보기</strong><small>${excludeBots ? 'ON · 검색봇 등 제외' : 'OFF · 봇 포함 전체'}</small></span>
      </label>
    </div>
    <p class="adm-note adm-v54-note">2026-12-29 v5.4 배포 이후 접속부터 유입 경로·봇 구분이 정확히 쌓입니다. 검색 노출·클릭 수는 구글 서치콘솔에서 별도 확인.</p>
    <div class="kpi-grid">
      <div class="kpi-card"><strong>${Number(today.views || 0).toLocaleString()}</strong><span>오늘 페이지뷰</span></div>
      <div class="kpi-card"><strong>${Number(today.visitors || 0).toLocaleString()}</strong><span>오늘 방문자</span></div>
      <div class="kpi-card"><strong>${Number(totals.views || 0).toLocaleString()}</strong><span>14일 합계 (페이지뷰)</span></div>
      <div class="kpi-card"><strong>${Number(totals.visitors || 0).toLocaleString()}</strong><span>14일 합계 (방문자)</span></div>
      <div class="kpi-card"><strong>${Number(s.new_members_7d || 0).toLocaleString()}</strong><span>신규 가입 (7일)</span></div>
      <div class="kpi-card"><strong>${Number(s.new_members_30d || 0).toLocaleString()}</strong><span>신규 가입 (30일)</span></div>
      <div class="kpi-card"><strong>${Number(s.total_members || 0).toLocaleString()}</strong><span>전체 회원</span></div>
      <div class="kpi-card"><strong>${Number(s.posts_7d || 0).toLocaleString()}</strong><span>신규 게시글 (7일)</span></div>
      <div class="kpi-card"><strong>${Number(s.total_posts || 0).toLocaleString()}</strong><span>전체 게시글</span></div>
      <div class="kpi-card"><strong>${Number(s.comments_7d || 0).toLocaleString()}</strong><span>신규 댓글 (7일)</span></div>
      <div class="kpi-card"><strong>${Number(s.total_comments || 0).toLocaleString()}</strong><span>전체 댓글</span></div>
      <div class="kpi-card"><strong>${Number(s.total_views || 0).toLocaleString()}</strong><span>누적 조회수</span></div>
    </div>
    <div class="adm-chart-box">
      <div class="adm-chart-legend"><span class="lg-bars">▮ 페이지뷰 (${modeLabel})</span><span class="lg-line">— 방문자(고유)</span></div>
      ${svgBarChart(d.daily || [])}
    </div>
    <section class="story-box adm-traffic-box">
      <div class="adm-traffic-head">
        <h3>🧭 유입 경로 요약 <small class="muted">(최근 14일 · ${modeLabel})</small></h3>
        <span class="adm-traffic-total">총 <strong>${trafficTotal.toLocaleString()}</strong>건</span>
      </div>
      ${trafficTotal === 0 ? '<p class="adm-traffic-empty muted">아직 유입 경로 데이터가 없습니다. v5.4 배포 이후 첫 접속부터 집계됩니다.</p>' : ''}
      <div class="adm-traffic-bars">${trafficBarsHtml}</div>
    </section>
    <div class="adm-two-col">
      <section class="story-box"><h3>🔗 외부 유입 리퍼러 도메인 TOP 10 <small class="muted">(${modeLabel})</small></h3>
        ${topReferrersHtml}
      </section>
      <section class="story-box"><h3>📍 유입 인기 랜딩 페이지 TOP 10 <small class="muted">(${modeLabel})</small></h3>
        ${topLandingHtml}
      </section>
    </div>
    <div class="adm-two-col">
      <section class="story-box"><h3>🎵 인기 곡 TOP 10 <small class="muted">(조회수 + 재생수×2)</small></h3>
        <ol class="adm-rank-list">${(d.top_songs || []).map((p, i) => `<li><span class="adm-rank-num">${i + 1}</span><a href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">${esc(p.wr_subject)}</a><small class="muted">${esc(p.wr_artist || '')} · 조회 ${Number(p.wr_hit || 0).toLocaleString()} · 재생 ${Number(p.play_count || 0).toLocaleString()}</small><span class="adm-bar" style="width:${Math.max(4, Math.round((songScore(p) / maxSong) * 100))}%"></span></li>`).join('') || '<li class="muted">데이터가 없습니다.</li>'}</ol>
      </section>
      <section class="story-box"><h3>🔍 인기 검색어 TOP 10 <small class="muted">(최근 30일)</small></h3>
        <ol class="adm-rank-list">${(d.top_keywords || []).map((k, i) => `<li><span class="adm-rank-num">${i + 1}</span><strong>${esc(k.keyword)}</strong><small class="muted">${Number(k.cnt || 0).toLocaleString()}회</small></li>`).join('') || '<li class="muted">검색 기록이 없습니다.</li>'}</ol>
      </section>
    </div>
    <div class="adm-two-col">
      <section class="story-box"><h3>🎼 장르별 비중</h3>
        ${(d.genres || []).map((g) => `<div class="adm-hbar-row"><span class="adm-hbar-label">${esc(g.name)}</span><div class="adm-hbar-track"><span class="adm-hbar-fill" style="width:${Math.max(2, Math.round((Number(g.cnt || 0) / genreTotal) * 100))}%"></span></div><span class="adm-hbar-val">${Number(g.cnt || 0)}곡 · ${Math.round((Number(g.cnt || 0) / genreTotal) * 100)}%</span></div>`).join('') || '<p class="muted">데이터가 없습니다.</p>'}
      </section>
      <section class="story-box"><h3>🗂 게시판별 게시글</h3>
        ${(d.boards || []).map((b) => `<div class="adm-hbar-row"><span class="adm-hbar-label">${esc(b.name)}</span><div class="adm-hbar-track"><span class="adm-hbar-fill" style="width:${Math.max(2, Math.round((Number(b.cnt || 0) / postTotal) * 100))}%"></span></div><span class="adm-hbar-val">${Number(b.cnt || 0)}건</span></div>`).join('') || '<p class="muted">데이터가 없습니다.</p>'}
      </section>
    </div>`;
  const botToggle = $('#admExcludeBots');
  if (botToggle) {
    botToggle.addEventListener('change', () => {
      state.adminStatsExcludeBots = botToggle.checked;
      renderAdminAnalytics(main, botToggle.checked).catch((err) => toast(err.message || '통계를 불러오지 못했습니다.'));
    });
  }
}

async function renderAdminBoards(main, params) {
  const statusFilter = params.get('wr_status') || '';
  const [{ boards }, { posts }, adminSettings] = await Promise.all([
    api('/api/admin/boards'),
    api(`/api/admin/posts?limit=60${statusFilter ? `&wr_status=${encodeURIComponent(statusFilter)}` : ''}`),
    api('/api/admin/settings'),
  ]);
  let navItems = [];
  try { navItems = JSON.parse(adminSettings.settings.nav_menu || '[]'); } catch { navItems = []; }
  if (!Array.isArray(navItems) || !navItems.length) navItems = DEFAULT_NAV_MENU_CLIENT.slice();
  navItems = navItems.slice().sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));
  main.innerHTML = `<h2>게시판 · 메뉴 관리</h2>
    <h3>게시판 목록 (${boards.length}개)</h3>
    <p class="adm-note">이름·설명·읽기/글쓰기 최소 레벨·스킨·승인제·숨김/노출·정렬 순서를 저장합니다. 숨김 게시판은 공개 목록에서 빠지고 글 목록도 비어 보입니다.</p>
    <div class="table-scroll"><table class="data-table adm-boards-table"><thead><tr><th>ID</th><th>이름 / 설명</th><th>읽기/쓰기</th><th>스킨</th><th>승인제</th><th>숨김</th><th>순서</th><th>글</th><th>관리</th></tr></thead><tbody>${boards.map((b) => `<tr data-bo-row="${esc(b.bo_table)}">
      <td><code>${esc(b.bo_table)}</code></td>
      <td><input style="width:130px" data-bn="${esc(b.bo_table)}" value="${esc(b.bo_subject)}" placeholder="게시판 이름" aria-label="게시판 이름"/><input style="width:130px; margin-top:4px" data-bd="${esc(b.bo_table)}" value="${esc(b.bo_desc || '')}" placeholder="설명" aria-label="게시판 설명"/></td>
      <td><input type="number" min="1" max="10" style="width:44px" data-br="${esc(b.bo_table)}" value="${b.bo_read_level}"/> / <input type="number" min="1" max="10" style="width:44px" data-bw="${esc(b.bo_table)}" value="${b.bo_write_level}"/></td>
      <td><select data-skin="${esc(b.bo_table)}">${BOARD_SKINS.map((s) => `<option value="${s.id}" ${(b.bo_skin || 'list') === s.id ? 'selected' : ''}>${s.id}</option>`).join('')}</select></td>
      <td><select data-ap="${esc(b.bo_table)}"><option value="0" ${!b.bo_use_approval ? 'selected' : ''}>즉시</option><option value="1" ${b.bo_use_approval ? 'selected' : ''}>승인제</option></select></td>
      <td><select data-hd="${esc(b.bo_table)}"><option value="0" ${!Number(b.bo_hidden) ? 'selected' : ''}>노출</option><option value="1" ${Number(b.bo_hidden) ? 'selected' : ''}>숨김</option></select></td>
      <td><input type="number" style="width:52px" data-ord="${esc(b.bo_table)}" value="${Number(b.bo_order || 0)}"/></td>
      <td>${Number(b.post_count || 0)}</td>
      <td><button type="button" class="btn btn-accent" data-savebo="${esc(b.bo_table)}">저장</button>${b.bo_table !== 'music' ? ` <button type="button" class="btn btn-danger" data-delbo="${esc(b.bo_table)}">삭제</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
    <h3>새 게시판 추가</h3>
    <form id="newBoardForm" class="stack-form" style="max-width:620px; margin-bottom:16px;">
      <div class="two-col"><input id="nbId" placeholder="ID (영문소문자-하이픈)" required/><input id="nbName" placeholder="게시판 이름" required/></div>
      <input id="nbDesc" placeholder="게시판 설명 (선택)"/>
      <input id="nbCats" placeholder="분류 (| 구분)" value="일반|추천"/>
      <div class="two-col"><select id="nbSkin">${BOARD_SKINS.map((s) => `<option value="${s.id}">${s.label}</option>`).join('')}</select><select id="nbAp"><option value="0">즉시 게시</option><option value="1">승인제</option></select></div>
      <div class="two-col"><input id="nbRead" type="number" min="1" max="10" value="1" placeholder="읽기 최소 레벨"/><input id="nbWrite" type="number" min="1" max="10" value="10" placeholder="글쓰기 최소 레벨"/></div>
      <button class="btn btn-primary">게시판 추가</button></form>
    <h3>상단 내비게이션 메뉴 (노출/숨김 · 이름 · 순서)</h3>
    <p class="adm-note">메뉴 이름·링크·순서·노출을 바꾸면 사이트 상단 메뉴에 즉시 반영됩니다. 모바일 한 줄에는 8개까지가 가장 깔끔합니다(장비샵은 기본 숨김 — 노출로 바꾸면 메뉴에 추가).</p>
    <form id="navMenuForm" class="stack-form" style="max-width:760px; margin-bottom:18px;">
      <div class="table-scroll"><table class="data-table adm-nav-table"><thead><tr><th>ID</th><th>이름</th><th>링크</th><th>노출</th><th>순서</th></tr></thead><tbody>${navItems.map((n, i) => `<tr>
        <td><code>${esc(n.id || `m${i}`)}</code></td>
        <td><input style="width:110px" data-nv-label="${i}" value="${esc(n.label || '')}"/></td>
        <td><input style="width:130px" data-nv-href="${i}" value="${esc(n.href || '')}"/></td>
        <td><select data-nv-visible="${i}"><option value="1" ${!(n.visible === false || n.visible === 0 || n.visible === '0') ? 'selected' : ''}>노출</option><option value="0" ${n.visible === false || n.visible === 0 || n.visible === '0' ? 'selected' : ''}>숨김</option></select></td>
        <td><input type="number" style="width:56px" data-nv-order="${i}" value="${Number(n.order ?? i + 1)}"/></td></tr>`).join('')}</tbody></table></div>
      <button class="btn btn-accent" type="submit">내비게이션 메뉴 저장</button>
    </form>
    <h3>게시글 / 승인 대기 관리 (${posts.length})</h3>
    <div class="sub-tabs" style="margin:0 0 8px;"><a class="idx-btn ${!statusFilter ? 'active' : ''}" href="/admin?tab=boards" data-link="/admin?tab=boards">전체</a><a class="idx-btn ${statusFilter === 'pending' ? 'active' : ''}" href="/admin?tab=boards&wr_status=pending" data-link="/admin?tab=boards&wr_status=pending">승인 대기</a><a class="idx-btn ${statusFilter === 'published' ? 'active' : ''}" href="/admin?tab=boards&wr_status=published" data-link="/admin?tab=boards&wr_status=published">공개</a><a class="idx-btn ${statusFilter === 'hidden' ? 'active' : ''}" href="/admin?tab=boards&wr_status=hidden" data-link="/admin?tab=boards&wr_status=hidden">숨김</a></div>
    <div class="table-scroll"><table class="data-table"><thead><tr><th>게시판</th><th>제목</th><th>승인 상태</th><th>작업</th></tr></thead><tbody>${posts.map((p) => `<tr><td>${esc(p.bo_table)}</td><td><a href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">${esc(p.wr_subject)}</a></td><td><span class="pill ${p.wr_status === 'pending' ? 'pill-warn' : ''}">${esc(p.wr_status)}</span></td><td>${p.wr_status !== 'published' ? `<button type="button" class="btn btn-accent" data-pst="${p.wr_id}" data-val="published">승인</button> ` : ''}${p.wr_status !== 'rejected' ? `<button type="button" class="btn" data-pst="${p.wr_id}" data-val="rejected">반려</button> ` : ''}<button type="button" class="btn" data-pst="${p.wr_id}" data-val="hidden">숨김</button> <button type="button" class="btn btn-danger" data-delp="${p.wr_id}">삭제</button></td></tr>`).join('')}</tbody></table></div>`;
  main.querySelectorAll('[data-savebo]').forEach((b) => b.addEventListener('click', async () => {
    const id = b.dataset.savebo; const q = CSS.escape(id);
    try {
      await api(`/api/admin/boards/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({
        bo_subject: main.querySelector(`[data-bn="${q}"]`).value,
        bo_desc: main.querySelector(`[data-bd="${q}"]`).value,
        bo_read_level: Number(main.querySelector(`[data-br="${q}"]`).value),
        bo_write_level: Number(main.querySelector(`[data-bw="${q}"]`).value),
        bo_skin: main.querySelector(`[data-skin="${q}"]`).value,
        bo_use_approval: Number(main.querySelector(`[data-ap="${q}"]`).value),
        bo_hidden: Number(main.querySelector(`[data-hd="${q}"]`).value),
        bo_order: Number(main.querySelector(`[data-ord="${q}"]`).value),
      }) });
      toast(`${id} 저장 완료`); renderAdmin(params);
    } catch (err) { toast(err.message); }
  }));
  main.querySelectorAll('[data-delbo]').forEach((b) => b.addEventListener('click', async () => { if (!confirm('게시판을 삭제할까요?')) return; await api(`/api/admin/boards/${encodeURIComponent(b.dataset.delbo)}`, { method: 'DELETE' }); renderAdmin(params); }));
  $('#newBoardForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/boards', { method: 'POST', body: JSON.stringify({ bo_table: $('#nbId').value.trim(), bo_subject: $('#nbName').value.trim(), bo_desc: $('#nbDesc').value.trim(), bo_categories: $('#nbCats').value.trim(), bo_skin: $('#nbSkin').value, bo_use_approval: Number($('#nbAp').value), bo_read_level: Number($('#nbRead').value || 1), bo_write_level: Number($('#nbWrite').value || 10) }) });
      toast('게시판 추가 완료'); renderAdmin(params);
    } catch (err) { toast(err.message); }
  });
  $('#navMenuForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const arr = navItems.map((n, i) => ({
      id: n.id || `m${i}`,
      label: main.querySelector(`[data-nv-label="${i}"]`).value.trim(),
      href: main.querySelector(`[data-nv-href="${i}"]`).value.trim() || '/',
      visible: main.querySelector(`[data-nv-visible="${i}"]`).value === '1',
      order: Number(main.querySelector(`[data-nv-order="${i}"]`).value || i + 1),
    }));
    try {
      const r = await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify({ nav_menu: JSON.stringify(arr) }) });
      state.settings = r.settings || { ...state.settings, nav_menu: JSON.stringify(arr) };
      swrWrite('/api/settings', { settings: state.settings, auth: state.auth });
      applyNavMenu();
      toast('내비게이션 메뉴 저장 완료'); renderAdmin(params);
    } catch (err) { toast(err.message); }
  });
  main.querySelectorAll('[data-pst]').forEach((b) => b.addEventListener('click', async () => { await api(`/api/posts/${b.dataset.pst}/status`, { method: 'PATCH', body: JSON.stringify({ wr_status: b.dataset.val }) }); toast(`상태 변경: ${b.dataset.val}`); renderAdmin(params); }));
  main.querySelectorAll('[data-delp]').forEach((b) => b.addEventListener('click', async () => { if (!confirm('삭제할까요?')) return; await api(`/api/posts/${b.dataset.delp}`, { method: 'DELETE' }); renderAdmin(params); }));
}

async function renderAdminBanners(main) {
  const d = await api('/api/admin/banners');
  const banners = d.banners || [];
  const strip = banners.find((b) => b.bn_type === 'strip') || null;
  const popups = banners.filter((b) => b.bn_type === 'popup');
  const hero = d.hero_fixed || null;
  main.innerHTML = `<h2>배너 · 팝업 · 공지 관리</h2>
    <section class="story-box"><h3>🏠 홈 히어로 고정 곡 (오늘의 추천 명곡)</h3>
      <p class="adm-note">고정 곡을 지정하면 홈 히어로가 그 곡으로 고정됩니다. 해제하면 기존 KST 날짜 시드 5곡 자동 롤링으로 돌아갑니다.</p>
      <div class="adm-hero-fixed">${hero ? `<strong>${esc(hero.wr_subject)}</strong> <small class="muted">${esc(hero.wr_artist || '')} · #${hero.wr_id}</small> <button type="button" class="btn btn-danger" id="heroUnfixBtn">고정 해제</button>` : '<span class="muted">현재 고정 곡 없음 — KST 5곡 자동 롤링 중</span>'}</div>
      <form id="heroFixForm" class="chat-start-form" style="margin-top:8px;"><input id="heroFixQ" placeholder="곡 제목·아티스트 검색"/><button class="btn" type="submit">검색</button></form>
      <div id="heroFixResults" class="tag-cloud" style="margin-top:8px;"></div>
    </section>
    <section class="story-box"><h3>📢 상단 공지 띠 배너</h3>
      <form id="stripForm" class="stack-form" style="max-width:640px;">
        <select id="stripActive" aria-label="상단 공지 띠 ON/OFF"><option value="1" ${!strip || Number(strip.bn_active) ? 'selected' : ''}>ON (노출)</option><option value="0" ${strip && !Number(strip.bn_active) ? 'selected' : ''}>OFF</option></select>
        <label>문구 <input id="stripTitle" value="${esc(strip?.bn_title || '')}" placeholder="예: 🎄 연말 댄스파티 시즌 — 새 소식 확인하기"/></label>
        <div class="two-col"><input id="stripLink" value="${esc(strip?.bn_link || '')}" placeholder="링크 (https:// 또는 /, 선택)"/><input id="stripLinkLabel" value="${esc(strip?.bn_link_label || '')}" placeholder="링크 문구 (선택)"/></div>
        <button class="btn btn-accent" type="submit">상단 공지 띠 저장</button>
      </form></section>
    <section class="story-box"><h3>🪟 긴급/이벤트 공지 팝업 (${popups.length}건)</h3>
      <p class="adm-note">활성 팝업은 방문자에게 뜨며, 방문자는 「오늘 하루 보지 않기」로 당일 숨길 수 있습니다(localStorage).</p>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>제목</th><th>노출 기간</th><th>활성</th><th>순서</th><th>관리</th></tr></thead><tbody>${popups.map((p) => `<tr><td>${p.bn_id}</td><td><strong>${esc(p.bn_title)}</strong><br/><small class="muted">${esc(String(p.bn_content || '').slice(0, 60))}</small></td><td>${esc(p.bn_start_at || '상시')} ~ ${esc(p.bn_end_at || '상시')}</td><td><span class="pill ${Number(p.bn_active) ? '' : 'pill-warn'}">${Number(p.bn_active) ? 'ON' : 'OFF'}</span></td><td>${Number(p.bn_sort || 0)}</td><td><button type="button" class="btn" data-bn-toggle="${p.bn_id}" data-bn-active="${Number(p.bn_active) ? 0 : 1}">${Number(p.bn_active) ? 'OFF로' : 'ON으로'}</button> <button type="button" class="btn" data-bn-edit="${p.bn_id}">편집</button> <button type="button" class="btn btn-danger" data-bn-del="${p.bn_id}">삭제</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">등록된 팝업이 없습니다.</td></tr>'}</tbody></table></div>
      <form id="popupForm" class="stack-form" style="max-width:680px; margin-top:12px;">
        <input type="hidden" id="popupId"/>
        <div class="two-col"><input id="popupTitle" placeholder="팝업 제목" required/><select id="popupActive" aria-label="팝업 활성"><option value="1">활성 ON</option><option value="0">비활성 OFF</option></select></div>
        <textarea id="popupContent" rows="3" placeholder="팝업 내용 (줄바꿈 허용)"></textarea>
        <div class="two-col"><input id="popupLink" placeholder="링크 (https:// 또는 /, 선택)"/><input id="popupLinkLabel" placeholder="버튼 문구 (예: 자세히 보기)"/></div>
        <div class="two-col"><input id="popupStart" type="date" aria-label="노출 시작일"/><input id="popupEnd" type="date" aria-label="노출 종료일"/></div>
        <div class="two-col"><input id="popupSort" type="number" value="0" placeholder="정렬 순서"/><button class="btn btn-primary" type="submit" id="popupSubmitBtn">팝업 추가</button></div>
      </form></section>`;
  $('#heroFixForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('#heroFixQ').value.trim();
    if (!q) return;
    try {
      const r = await api(`/api/search/suggest?q=${encodeURIComponent(q)}`);
      const songs = r.songs || [];
      const box = $('#heroFixResults');
      box.innerHTML = songs.map((s) => `<button type="button" class="idx-btn" data-hero-pick="${s.wr_id}" title="${esc(s.wr_artist || '')}">▶ ${esc(s.wr_subject)} <small>${esc(s.wr_artist || '')}</small></button>`).join('') || '<span class="muted">검색 결과가 없습니다.</span>';
      box.querySelectorAll('[data-hero-pick]').forEach((b) => b.addEventListener('click', async () => {
        try {
          await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify({ hero_fixed_wr_id: Number(b.dataset.heroPick) }) });
          toast('홈 히어로 고정 곡 지정 완료'); renderAdmin(new URLSearchParams('tab=banners'));
        } catch (err) { toast(err.message); }
      }));
    } catch (err) { toast(err.message); }
  });
  const unfix = $('#heroUnfixBtn');
  if (unfix) unfix.addEventListener('click', async () => {
    try { await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify({ hero_fixed_wr_id: '' }) }); toast('고정 해제 — KST 5곡 자동 롤링으로 복귀'); renderAdmin(new URLSearchParams('tab=banners')); } catch (err) { toast(err.message); }
  });
  $('#stripForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = { bn_type: 'strip', bn_title: $('#stripTitle').value.trim(), bn_content: '', bn_link: $('#stripLink').value.trim(), bn_link_label: $('#stripLinkLabel').value.trim(), bn_active: Number($('#stripActive').value), bn_sort: 0 };
    try {
      if (strip) await api(`/api/admin/banners/${strip.bn_id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      else await api('/api/admin/banners', { method: 'POST', body: JSON.stringify(payload) });
      toast('상단 공지 띠 저장 완료'); renderAdmin(new URLSearchParams('tab=banners'));
    } catch (err) { toast(err.message); }
  });
  main.querySelectorAll('[data-bn-toggle]').forEach((b) => b.addEventListener('click', async () => {
    try { await api(`/api/admin/banners/${b.dataset.bnToggle}`, { method: 'PATCH', body: JSON.stringify({ bn_active: Number(b.dataset.bnActive) }) }); toast('팝업 활성 상태 변경'); renderAdmin(new URLSearchParams('tab=banners')); } catch (err) { toast(err.message); }
  }));
  main.querySelectorAll('[data-bn-edit]').forEach((b) => b.addEventListener('click', () => {
    const p = popups.find((x) => String(x.bn_id) === String(b.dataset.bnEdit)); if (!p) return;
    $('#popupId').value = p.bn_id; $('#popupTitle').value = p.bn_title || ''; $('#popupContent').value = p.bn_content || '';
    $('#popupLink').value = p.bn_link || ''; $('#popupLinkLabel').value = p.bn_link_label || '';
    $('#popupStart').value = p.bn_start_at || ''; $('#popupEnd').value = p.bn_end_at || '';
    $('#popupActive').value = Number(p.bn_active) ? '1' : '0'; $('#popupSort').value = Number(p.bn_sort || 0);
    $('#popupSubmitBtn').textContent = '팝업 저장';
    $('#popupForm').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }));
  main.querySelectorAll('[data-bn-del]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('팝업을 삭제할까요?')) return;
    try { await api(`/api/admin/banners/${b.dataset.bnDel}`, { method: 'DELETE' }); toast('팝업 삭제 완료'); renderAdmin(new URLSearchParams('tab=banners')); } catch (err) { toast(err.message); }
  }));
  $('#popupForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = $('#popupId').value;
    const payload = { bn_type: 'popup', bn_title: $('#popupTitle').value.trim(), bn_content: $('#popupContent').value.trim(), bn_link: $('#popupLink').value.trim(), bn_link_label: $('#popupLinkLabel').value.trim(), bn_start_at: $('#popupStart').value, bn_end_at: $('#popupEnd').value, bn_active: Number($('#popupActive').value), bn_sort: Number($('#popupSort').value || 0) };
    try {
      if (id) await api(`/api/admin/banners/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      else await api('/api/admin/banners', { method: 'POST', body: JSON.stringify(payload) });
      toast(id ? '팝업 저장 완료' : '팝업 추가 완료'); renderAdmin(new URLSearchParams('tab=banners'));
    } catch (err) { toast(err.message); }
  });
}

async function renderAdminShop(main) {
  const d = await api('/api/admin/shop');
  const items = d.items || [];
  const catOpts = Object.entries(SHOP_CATEGORY_LABELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  main.innerHTML = `<h2>장비샵 관리 (/shop) <a class="btn btn-accent" href="/shop" data-link="/shop" style="margin-left:8px;">/shop 미리보기 →</a></h2>
    <p class="adm-note">공정위 고지: 「${esc(d.disclosure)}」 · 쿠팡 파트너스 ID <code>${esc(d.coupang_partner_id || '-')}</code> · 이미지는 repo <code>public/shop/파일명</code> 에 넣고 경로를 입력하세요(예: <code>/shop/01_qcy_h3s.jpg</code>).</p>
    <div class="table-scroll"><table class="data-table adm-shop-table"><thead><tr><th>순서</th><th>상품</th><th>카테고리</th><th>가격</th><th>평점·리뷰</th><th>노출</th><th>관리</th></tr></thead><tbody>${items.map((it) => `<tr data-shop-row="${it.si_id}"><td><input type="number" style="width:56px" data-si-order="${it.si_id}" value="${Number(it.sort_order || 0)}" aria-label="노출 순서"/></td><td><strong>${esc(it.name)}</strong><br/><small class="muted">${esc(String(it.affiliate_url || '').slice(0, 46))}…</small></td><td>${esc(it.category_label || it.category)}</td><td>${Number(it.price || 0).toLocaleString()}원</td><td>★ ${Number(it.rating || 0).toFixed(1)} · ${Number(it.review_count || 0).toLocaleString()}</td><td><span class="pill ${Number(it.is_visible) ? '' : 'pill-warn'}">${Number(it.is_visible) ? '노출' : '숨김'}</span></td><td><button type="button" class="btn" data-si-toggle="${it.si_id}" data-si-vis="${Number(it.is_visible) ? 0 : 1}">${Number(it.is_visible) ? '숨김으로' : '노출로'}</button> <button type="button" class="btn" data-si-edit="${it.si_id}">편집</button> <button type="button" class="btn btn-danger" data-si-del="${it.si_id}">삭제</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">상품이 없습니다.</td></tr>'}</tbody></table></div>
    <h3 style="margin-top:16px;">상품 추가 / 수정</h3>
    <form id="shopForm" class="stack-form" style="max-width:720px;">
      <input type="hidden" id="siId"/>
      <label>상품명 <input id="siName" required placeholder="예: QCY H3S 무선 블루투스 헤드폰"/></label>
      <div class="two-col"><select id="siCat" aria-label="카테고리">${catOpts}</select><input id="siSlug" placeholder="slug (선택 · 영문소문자-하이픈)"/></div>
      <div class="two-col"><input id="siPrice" type="number" placeholder="가격 (원)" value="0"/><input id="siDelivery" placeholder="배송 (예: 로켓배송)"/></div>
      <input id="siPriceNote" placeholder="가격 메모 (예: 정가 56,560원 · 쿠폰 할인)"/>
      <div class="two-col"><input id="siRating" type="number" step="0.1" min="0" max="5" placeholder="평점 (4.7)" value="0"/><input id="siReviews" type="number" placeholder="리뷰 수" value="0"/></div>
      <input id="siAffiliate" placeholder="제휴 링크 (https://link.coupang.com/a/...)" required/>
      <div class="two-col"><input id="siImage" placeholder="이미지 경로 (/shop/01_qcy_h3s.jpg)"/><input id="siOrder" type="number" placeholder="노출 순서" value="0"/></div>
      <textarea id="siTagline" rows="2" placeholder="한줄 추천 문구"></textarea>
      <div class="two-col"><select id="siVisible" aria-label="노출 여부"><option value="1">노출</option><option value="0">숨김</option></select><button class="btn btn-primary" type="submit" id="siSubmitBtn">상품 추가</button></div>
    </form>`;
  main.querySelectorAll('[data-si-toggle]').forEach((b) => b.addEventListener('click', async () => {
    try { await api(`/api/admin/shop/${b.dataset.siToggle}`, { method: 'PATCH', body: JSON.stringify({ is_visible: Number(b.dataset.siVis) }) }); toast('노출 상태 변경'); renderAdmin(new URLSearchParams('tab=shop')); } catch (err) { toast(err.message); }
  }));
  main.querySelectorAll('[data-si-del]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('상품을 삭제할까요?')) return;
    try { await api(`/api/admin/shop/${b.dataset.siDel}`, { method: 'DELETE' }); toast('상품 삭제 완료'); renderAdmin(new URLSearchParams('tab=shop')); } catch (err) { toast(err.message); }
  }));
  main.querySelectorAll('[data-si-order]').forEach((inp) => inp.addEventListener('change', async () => {
    try { await api(`/api/admin/shop/${inp.dataset.siOrder}`, { method: 'PATCH', body: JSON.stringify({ sort_order: Number(inp.value || 0) }) }); toast('노출 순서 저장'); } catch (err) { toast(err.message); }
  }));
  main.querySelectorAll('[data-si-edit]').forEach((b) => b.addEventListener('click', () => {
    const it = items.find((x) => String(x.si_id) === String(b.dataset.siEdit)); if (!it) return;
    $('#siId').value = it.si_id; $('#siName').value = it.name || ''; $('#siCat').value = it.category || 'headphones'; $('#siSlug').value = it.si_slug || '';
    $('#siPrice').value = it.price || 0; $('#siDelivery').value = it.delivery || ''; $('#siPriceNote').value = it.price_note || '';
    $('#siRating').value = it.rating || 0; $('#siReviews').value = it.review_count || 0; $('#siAffiliate').value = it.affiliate_url || '';
    $('#siImage').value = it.image_url || ''; $('#siOrder').value = it.sort_order || 0; $('#siTagline').value = it.tagline || '';
    $('#siVisible').value = Number(it.is_visible) ? '1' : '0'; $('#siSubmitBtn').textContent = '상품 저장';
    $('#shopForm').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }));
  $('#shopForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = $('#siId').value;
    const payload = {
      si_slug: $('#siSlug').value.trim(), category: $('#siCat').value, name: $('#siName').value.trim(), price: Number($('#siPrice').value || 0),
      price_note: $('#siPriceNote').value.trim(), rating: Number($('#siRating').value || 0), review_count: Number($('#siReviews').value || 0),
      delivery: $('#siDelivery').value.trim(), affiliate_url: $('#siAffiliate').value.trim(), image_url: $('#siImage').value.trim(),
      tagline: $('#siTagline').value.trim(), sort_order: Number($('#siOrder').value || 0), is_visible: Number($('#siVisible').value),
    };
    try {
      if (id) await api(`/api/admin/shop/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      else await api('/api/admin/shop', { method: 'POST', body: JSON.stringify(payload) });
      toast(id ? '상품 저장 완료' : '상품 추가 완료'); renderAdmin(new URLSearchParams('tab=shop'));
    } catch (err) { toast(err.message); }
  });
}

async function renderAdminIntegrations(main) {
  const d = await api('/api/admin/integrations');
  const badge = (ok) => ok ? '<span class="pill pill-ok">● 연결됨</span>' : '<span class="pill pill-warn">○ 미설정</span>';
  const oauthGuides = {
    kakao: 'developers.kakao.com → 내 애플리케이션 → 카카오 로그인 활성화 → Redirect URI 등록 · 동의항목: 닉네임(필수), 카카오계정 이메일(선택)',
    naver: 'developers.naver.com → Application → 사용 API 「네이버 로그인」 (회원이름·이메일·별명) → 서비스 URL + Callback URL 등록',
    google: 'console.cloud.google.com → API 및 서비스 → OAuth 동의 화면 → 사용자 인증 정보 → OAuth 클라이언트 ID(웹) → 승인된 리디렉션 URI 등록',
    facebook: 'developers.facebook.com → 내 앱 → Facebook 로그인 → 설정 → 유효한 OAuth 리디렉션 URI 등록 (scope: email,public_profile)',
  };
  const oauthCards = ['kakao', 'naver', 'google', 'facebook'].map((p) => {
    const o = d.oauth[p] || {};
    return `<div class="adm-int-card"><div class="adm-int-head"><strong>${esc(o.label || p)} OAuth</strong>${badge(o.configured)}</div>
      <div class="adm-int-uri"><input class="adm-uri-input" id="uri-${p}" readonly value="${esc(o.redirect_uri || '')}" aria-label="${esc(o.label || p)} Redirect URI"/><button type="button" class="btn" data-copy-uri="uri-${p}">복사</button></div>
      <div class="adm-int-keys">환경변수: ${(o.env_keys || []).map((k) => `<code>${esc(k)}</code>`).join(' ')} · Client ID ${o.client_id_set ? '설정됨' : '미설정'} / Secret ${o.client_secret_set ? '설정됨' : '미설정'}</div>
      <p class="adm-int-guide">${esc(oauthGuides[p] || '')}</p></div>`;
  }).join('');
  const s = d.ads || {};
  const sel = (id, v) => `<select id="${id}"><option value="1" ${v === '1' ? 'selected' : ''}>ON</option><option value="0" ${v !== '1' ? 'selected' : ''}>OFF</option></select>`;
  main.innerHTML = `<h2>외부 키 · 광고 연동 상태</h2>
    <p class="adm-note">보안상 시크릿 값은 화면·API에 절대 표시하지 않고 「연결됨/미설정」 상태만 보여줍니다. 키는 Cloudflare Workers → Settings → Variables and Secrets 에서 환경변수로 추가하세요(추가 후 재배포 시 즉시 적용).</p>
    <h3>소셜 로그인 (OAuth 4종)</h3>
    <div class="adm-int-grid">${oauthCards}</div>
    <h3>봇 방지 · 메일 · 데이터 API</h3>
    <div class="adm-int-grid">
      <div class="adm-int-card"><div class="adm-int-head"><strong>Cloudflare Turnstile</strong>${badge(d.turnstile?.configured)}</div><div class="adm-int-keys">환경변수: ${(d.turnstile?.env_keys || []).map((k) => `<code>${esc(k)}</code>`).join(' ')} · Site Key ${d.turnstile?.site_key_set ? '설정됨' : '미설정'} / Secret ${d.turnstile?.secret_key_set ? '설정됨' : '미설정'}</div><p class="adm-int-guide">Cloudflare Dashboard → Turnstile → 사이트 추가 → 두 키를 환경변수에 등록하면 회원가입 위젯이 자동 활성화됩니다.</p></div>
      <div class="adm-int-card"><div class="adm-int-head"><strong>Resend 이메일</strong>${badge(d.resend?.configured)}</div><div class="adm-int-keys">환경변수: ${(d.resend?.env_keys || []).map((k) => `<code>${esc(k)}</code>`).join(' ')} · 발신 주소 ${d.resend?.from_set ? '직접 설정됨' : '기본 OMP &lt;noreply@omp.kr&gt;'}</div><p class="adm-int-guide">비밀번호 재설정 링크 발송에 사용합니다.</p></div>
      <div class="adm-int-card"><div class="adm-int-head"><strong>YouTube Data API v3</strong>${badge(d.youtube_api?.configured)}</div><div class="adm-int-keys">환경변수: ${(d.youtube_api?.env_keys || []).map((k) => `<code>${esc(k)}</code>`).join(' ')}</div><p class="adm-int-guide">곡 자동 수집·영상 점검용 무료 API 키(일 10,000유닛)입니다.</p></div>
      <div class="adm-int-card"><div class="adm-int-head"><strong>카카오톡 공유 JS SDK</strong>${badge(d.kakao_js?.configured)}</div><div class="adm-int-keys">환경변수: ${(d.kakao_js?.env_keys || []).map((k) => `<code>${esc(k)}</code>`).join(' ')}</div><p class="adm-int-guide">JavaScript 키(32자 hex)를 넣으면 공유 버튼이 카카오톡 SDK 공유로 동작합니다.</p></div>
      <div class="adm-int-card"><div class="adm-int-head"><strong>에이전트 입고 API</strong>${badge(d.agent_api?.configured)}</div><div class="adm-int-keys">환경변수: ${(d.agent_api?.env_keys || []).map((k) => `<code>${esc(k)}</code>`).join(' ')}</div><p class="adm-int-guide">POST /api/agent/ingest (X-Agent-Key) 일괄 입고용 키입니다.</p></div>
    </div>
    <h3>광고 · 수익 설정 (site_settings)</h3>
    <form id="adsForm" class="stack-form" style="max-width:820px;">
      <div class="adm-two-col">
        <div class="story-box"><h4>Google AdSense</h4>
          <label>사용 여부 ${sel('adEnabled', s.adsense_enabled)}</label>
          <label>클라이언트 ID <input id="adClient" value="${esc(s.adsense_client || '')}" placeholder="ca-pub-XXXXXXXXXXXXXXXX"/></label>
          <label>상단 슬롯 ID <input id="adSlotTop" value="${esc(s.adsense_slot_top || '')}" placeholder="1234567890"/></label>
          <label>하단 슬롯 ID <input id="adSlotBottom" value="${esc(s.adsense_slot_bottom || '')}" placeholder="1234567890"/></label>
        </div>
        <div class="story-box"><h4>쿠팡 파트너스</h4>
          <label>사용 여부 ${sel('cpEnabled', s.coupang_enabled)}</label>
          <label>파트너 ID <input id="cpPartner" value="${esc(s.coupang_partner_id || '')}" placeholder="AF5728702"/></label>
          <label>배너 ID <input id="cpBanner" value="${esc(s.coupang_banner_id || '')}" placeholder="배너 ID (선택)"/></label>
          <h4 style="margin-top:12px">Google Analytics 4</h4>
          <label>사용 여부 ${sel('gaEnabled', s.ga4_enabled)}</label>
          <label>측정 ID <input id="gaId" value="${esc(s.ga4_id || '')}" placeholder="G-XXXXXXXXXX"/></label>
        </div>
      </div>
      <button class="btn btn-accent" type="submit">광고 설정 저장</button>
    </form>`;
  main.querySelectorAll('[data-copy-uri]').forEach((b) => b.addEventListener('click', async () => {
    const inp = document.getElementById(b.dataset.copyUri);
    if (!inp) return;
    try { await navigator.clipboard.writeText(inp.value); toast('복사했습니다.'); } catch { inp.select(); try { document.execCommand('copy'); toast('복사했습니다.'); } catch { toast('복사할 수 없습니다 — 직접 선택해 주세요.'); } }
  }));
  $('#adsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify({
        adsense_enabled: $('#adEnabled').value, adsense_client: $('#adClient').value.trim(), adsense_slot_top: $('#adSlotTop').value.trim(), adsense_slot_bottom: $('#adSlotBottom').value.trim(),
        coupang_enabled: $('#cpEnabled').value, coupang_partner_id: $('#cpPartner').value.trim(), coupang_banner_id: $('#cpBanner').value.trim(),
        ga4_enabled: $('#gaEnabled').value, ga4_id: $('#gaId').value.trim(),
      }) });
      toast('광고 설정 저장 완료');
    } catch (err) { toast(err.message); }
  });
}

async function renderAdminSecurity(main) {
  const [rep, inq, bw, logs, blocked] = await Promise.all([
    api('/api/admin/reports'),
    api('/api/admin/inquiries'),
    api('/api/admin/banned-words'),
    api('/api/admin/logs'),
    api('/api/admin/blocked-ips'),
  ]);
  const reports = rep.reports || [];
  const inquiries = inq.inquiries || [];
  const words = bw.words || [];
  const ips = blocked.blocked_ips || [];
  main.innerHTML = `<h2>보안 · 금칙어 · 원클릭 백업</h2>
    <section class="story-box"><h3>💾 원클릭 데이터 백업</h3>
      <p class="adm-note">D1 핵심 테이블 8종(<code>boards · posts · artists · site_settings · shop_items · banners · blocked_ips · banned_words</code>)을 JSON 파일로 즉시 내려받습니다. 비밀번호 해시·세션 토큰·OAuth 시크릿·회원 개인정보 테이블은 포함하지 않습니다.</p>
      <button type="button" class="btn btn-accent" id="btnBackup">⬇ JSON 백업 다운로드</button>
    </section>
    <h3>🚫 IP 차단 목록 (${ips.length}건)</h3>
    <p class="adm-note">차단된 IP는 글쓰기·댓글·쪽지·회원가입 요청이 403으로 거부되고 감사 로그에 기록됩니다.</p>
    <form id="ipForm" class="stack-form" style="max-width:520px; margin-bottom:10px;"><div class="two-col"><input id="ipAddr" placeholder="IP 주소 (예: 203.0.113.10)" required/><input id="ipReason" placeholder="사유 (선택)"/><button class="btn btn-primary">IP 차단 추가</button></div></form>
    <div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>IP</th><th>사유</th><th>등록</th><th>해제</th></tr></thead><tbody>${ips.map((x) => `<tr><td>${x.bi_id}</td><td><code>${esc(x.bi_ip)}</code></td><td>${esc(x.bi_reason || '')}</td><td>${esc(String(x.created_at).slice(0, 16))}</td><td><button type="button" class="btn btn-danger" data-delip="${x.bi_id}">차단 해제</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">차단된 IP가 없습니다.</td></tr>'}</tbody></table></div>
    <h3 style="margin-top:18px;">신고 접수 (${reports.length}건)</h3>
    <div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>종류</th><th>대상</th><th>사유</th><th>신고자</th><th>일시</th><th>상태</th><th>처리</th></tr></thead><tbody>${reports.map((r) => `<tr><td>${r.rp_id}</td><td>${r.target_type === 'post' ? '글' : (r.target_type === 'audio' ? '자작곡' : '댓글')}</td><td>${r.target_type === 'post' ? `<a href="/song/${r.target_id}" data-link="/song/${r.target_id}">${esc(r.target_label || ('#' + r.target_id))}</a>` : (r.target_type === 'audio' ? `<a href="/audio-market/${r.target_id}" data-link="/audio-market/${r.target_id}">${esc(r.target_label || ('#' + r.target_id))}</a>` : esc(r.target_label || ('#' + r.target_id)))}</td><td>${esc(r.reason)}${r.detail ? `<br/><small style="color:var(--muted);">${esc(r.detail)}</small>` : ''}</td><td>${esc(r.reporter_nick || r.reporter_id)}</td><td>${esc(String(r.created_at).slice(0, 16))}</td><td><span class="pill ${r.status === 'pending' ? 'pill-warn' : ''}">${esc(r.status)}</span></td><td>${r.status === 'pending' ? `<button type="button" class="btn btn-accent" data-rep="${r.rp_id}" data-val="resolved">처리완료</button> <button type="button" class="btn" data-rep="${r.rp_id}" data-val="dismissed">기각</button>` : '—'}</td></tr>`).join('') || '<tr><td colspan="8" style="color:var(--muted);">신고가 없습니다.</td></tr>'}</tbody></table></div>
    <h3 style="margin-top:18px;">문의 접수 (${inquiries.length}건)</h3>
    <div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>제목</th><th>문의자</th><th>일시</th><th>상태</th><th>답변</th></tr></thead><tbody>${inquiries.map((q) => `<tr><td>${q.iq_id}</td><td><strong>${esc(q.iq_subject)}</strong><div style="white-space:pre-wrap; font-size:12px; color:var(--muted);">${esc(q.iq_content)}</div></td><td>${esc(q.iq_name || '')}${q.iq_email ? `<br/><small>${esc(q.iq_email)}</small>` : ''}</td><td>${esc(String(q.created_at).slice(0, 16))}</td><td><span class="pill ${q.status === 'pending' ? 'pill-warn' : ''}">${esc(q.status)}</span></td><td><textarea rows="2" style="width:220px;" data-ans="${q.iq_id}" placeholder="답변 내용">${esc(q.answer || '')}</textarea><br/><button type="button" class="btn btn-accent" data-saveans="${q.iq_id}">답변 저장</button></td></tr>`).join('') || '<tr><td colspan="6" style="color:var(--muted);">문의가 없습니다.</td></tr>'}</tbody></table></div>
    <h3 style="margin-top:18px;">금칙어 (${words.length}개) — 글·댓글·쪽지·채팅 작성 차단 + 감사 로그</h3>
    <form id="bwForm" class="stack-form" style="max-width:420px; margin-bottom:10px;"><div class="two-col"><input id="bwWord" placeholder="금칙어 (댓글·글·쪽지에 차단)" required/><button class="btn btn-primary">추가</button></div></form>
    <div class="tag-cloud">${words.map((w) => `<button type="button" class="idx-btn" data-delbw="${w.bw_id}" title="눌러서 삭제">${esc(w.word)} ✕</button>`).join('') || '<span style="color:var(--muted); font-size:13px;">등록된 금칙어가 없습니다.</span>'}</div>
    <h3 style="margin-top:18px;">로그인 시도 기록 (최근 20건)</h3>
    <div class="table-scroll"><table class="data-table"><thead><tr><th>키</th><th>실패 횟수</th><th>잠금 해제</th><th>갱신</th></tr></thead><tbody>${(logs.login_attempts || []).map((a) => `<tr><td>${esc(a.attempt_key)}</td><td>${a.fail_count}</td><td>${esc(a.locked_until || '—')}</td><td>${esc(a.updated_at)}</td></tr>`).join('') || '<tr><td colspan="4" style="color:var(--muted);">기록이 없습니다.</td></tr>'}</tbody></table></div>
    <h3 style="margin-top:18px;">관리자 감사 로그 (최근 50건)</h3>
    <div class="table-scroll"><table class="data-table"><thead><tr><th>일시</th><th>관리자</th><th>작업</th><th>내용</th></tr></thead><tbody>${(logs.audit_logs || []).map((a) => `<tr><td>${esc(String(a.created_at).slice(0, 16))}</td><td>${esc(a.mb_id)}</td><td>${esc(a.action)}</td><td>${esc(a.detail)}</td></tr>`).join('') || '<tr><td colspan="4" style="color:var(--muted);">기록이 없습니다.</td></tr>'}</tbody></table></div>`;
  $('#btnBackup').addEventListener('click', async () => {
    try {
      const res = await fetch('/api/admin/backup', { credentials: 'same-origin' });
      if (!res.ok) { let msg = `백업 오류 (${res.status})`; try { msg = (await res.json()).error || msg; } catch {} throw new Error(msg); }
      const blob = await res.blob();
      const cd = res.headers.get('Content-Disposition') || '';
      const m = cd.match(/filename="([^"]+)"/);
      const name = m ? m[1] : `omp-backup-${Date.now()}.json`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast(`백업 파일 다운로드: ${name}`);
    } catch (err) { toast(err.message); }
  });
  $('#ipForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/blocked-ips', { method: 'POST', body: JSON.stringify({ ip: $('#ipAddr').value.trim(), reason: $('#ipReason').value.trim() }) });
      toast('IP 차단 추가 완료'); renderAdmin(new URLSearchParams('tab=security'));
    } catch (err) { toast(err.message); }
  });
  main.querySelectorAll('[data-delip]').forEach((b) => b.addEventListener('click', async () => {
    try { await api(`/api/admin/blocked-ips/${b.dataset.delip}`, { method: 'DELETE' }); toast('IP 차단 해제'); renderAdmin(new URLSearchParams('tab=security')); } catch (err) { toast(err.message); }
  }));
  main.querySelectorAll('[data-rep]').forEach((b) => b.addEventListener('click', async () => { await api(`/api/admin/reports/${b.dataset.rep}`, { method: 'PATCH', body: JSON.stringify({ status: b.dataset.val }) }); toast('신고 처리 완료'); renderAdmin(new URLSearchParams('tab=security')); }));
  main.querySelectorAll('[data-saveans]').forEach((b) => b.addEventListener('click', async () => { const id = b.dataset.saveans; const ans = main.querySelector(`[data-ans="${CSS.escape(id)}"]`).value.trim(); await api(`/api/admin/inquiries/${id}`, { method: 'PATCH', body: JSON.stringify({ answer: ans }) }); toast('답변 저장 완료'); renderAdmin(new URLSearchParams('tab=security')); }));
  $('#bwForm').addEventListener('submit', async (e) => { e.preventDefault(); await api('/api/admin/banned-words', { method: 'POST', body: JSON.stringify({ word: $('#bwWord').value.trim() }) }); toast('금칙어 추가 완료'); renderAdmin(new URLSearchParams('tab=security')); });
  main.querySelectorAll('[data-delbw]').forEach((b) => b.addEventListener('click', async () => { await api(`/api/admin/banned-words/${b.dataset.delbw}`, { method: 'DELETE' }); renderAdmin(new URLSearchParams('tab=security')); }));
}

// --- 라우터 v5.1 (/shop 추가 + 방문 기록) -------------------------------------

async function renderRoute() {
  cleanupHeroCarousel(); // SPA 라우트 이동 시 추천 명곡 캐러셀 타이머·리스너 정리
  if (state.mainBannerTimer) { clearInterval(state.mainBannerTimer); state.mainBannerTimer = null; }
  hideMemberPopup();
  if (!(location.pathname === '/messages' && new URLSearchParams(location.search).get('tab') === 'chat')) cleanupChatPoll();
  const path = location.pathname; const params = new URLSearchParams(location.search);
  try {
    if (path === '/' || path === '/index.html') await renderHome();
    else if (path === '/charts') await renderCharts(params);
    else if (path === '/artists') await renderArtists(params);
    else if (path === '/korea') await renderKorea(params);
    else if (path.startsWith('/artist/')) await renderArtistDetail(path.replace('/artist/', ''));
    else if (path === '/genres') await renderGenres();
    else if (path === '/eras') await renderEras();
    else if (path === '/collections') await renderCollections(params);
    else if (path === '/search') await renderSearch(params);
    else if (path === '/discover') await renderDiscovery(params);
    else if (path === '/shop') await renderShop(params);
    else if (path === '/market') await renderMarket(params);
    else if (path === '/market/new') await renderMarketForm(params);
    else if (/^\/market\/\d+$/.test(path)) await renderMarketDetail(Number(path.split('/')[2]));
    else if (path === '/audio-market') await renderAudioMarket(params);
    else if (path === '/audio-market/new') await renderAudioForm(params);
    else if (/^\/audio-market\/\d+$/.test(path)) await renderAudioDetail(Number(path.split('/')[2]));
    else if (path === '/cart') await renderCart(params);
    else if (path === '/my-purchases') await renderMyPurchases(params);
    else if (path === '/promote') await renderPromote(params);
    else if (path.startsWith('/board/')) await renderBoard(path.replace('/board/', ''));
    else if (path.startsWith('/song/')) await renderSongDetail(Number(path.replace('/song/', '')));
    else if (path.startsWith('/member/')) await renderMemberPosts(decodeURIComponent(path.split('/')[2] || ''), params);
    else if (path === '/reset-password') renderResetPassword(params);
    else if (path === '/my-music') await renderMyMusic(params);
    else if (path === '/messages') await renderMessages(params);
    else if (path === '/login' || path === '/register') renderLogin(params);
    else if (path === '/write') await renderWrite(params);
    else if (path === '/account') await renderAccount();
    else if (path === '/admin') await renderAdmin(params);
    else if (['/about', '/privacy', '/terms', '/contact'].includes(path)) renderStaticInfo(path.slice(1));
    else if (path === '/sitemap') renderSitemap();
    else await renderHome();
  } catch (err) { root().innerHTML = `<div class="panel"><h2>페이지를 불러올 수 없습니다</h2><p>${esc(err.message)}</p></div>`; }
  try {
    const navMap = { '/': '/', '/charts': '/charts', '/artists': '/artists', '/genres': '/genres', '/eras': '/eras', '/collections': '/collections', '/discover': '/discover', '/shop': '/shop', '/korea': '/korea' };
    const activeHref = path.startsWith('/artist/') ? '/artists' : (path.startsWith('/board/') ? '/board/news' : (navMap[path] || ''));
    document.querySelectorAll('.main-nav a').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === activeHref));
  } catch {}
  trackPageView(path);
}


// =====================================================================
// v5.2: OMP 마켓플레이스 SPA — 중고 직거래(/market) · 자작곡/BGM 마켓(/audio-market)
//   · 장바구니/주문/내 다운로드함(/cart, /my-purchases) · 홍보 슬롯(/promote)
//   · 관리자 3탭(중고 매물 관리 · 주문/입금 확인 · 홍보 신청 관리)
// =====================================================================

const MARKET_CATS = [
  { key: 'guitar', label: '🎸 기타/베이스' },
  { key: 'keys', label: '🎹 건반/피아노' },
  { key: 'drums', label: '🥁 드럼/타악' },
  { key: 'mic', label: '🎤 마이크/오디오' },
  { key: 'speaker', label: '🔊 스피커/헤드폰' },
  { key: 'other', label: '📦 기타' },
];
const MARKET_CAT_LABELS = Object.fromEntries(MARKET_CATS.map((c) => [c.key, c.label]));
const MARKET_CAT_ICON = { guitar: '🎸', keys: '🎹', drums: '🥁', mic: '🎤', speaker: '🔊', other: '📦' };
const MARKET_STS = [
  { key: 'selling', label: '판매중' },
  { key: 'reserved', label: '예약중' },
  { key: 'sold', label: '거래완료' },
];
const AUDIO_LIC_C = [
  { key: 'personal', label: '개인용' },
  { key: 'commercial', label: '상업용' },
];
const AUDIO_LIC_LABELS = Object.fromEntries(AUDIO_LIC_C.map((l) => [l.key, l.label]));
const AUDIO_COPYRIGHT_TEXT = '본인이 100% 저작권을 보유한 자작곡/직접 제작 음원임을 확인합니다 (타인 음원·유튜브 추출 무단 판매 금지)';
const PROMO_SLOT_NAME = { main_banner: '🏠 메인 롤링 배너', magazine: '📰 매거진 추천 소개 글', top_strip: '📢 상단 공지 띠 배너' };

function mmFmt(n) { return `${Number(n || 0).toLocaleString('ko-KR')}원`; }
function marketTabsHtml(active) {
  const tabs = [
    ['shop', '/shop', '🛒 추천 장비샵'],
    ['market', '/market', '🎸 중고 직거래'],
    ['audio', '/audio-market', '🎵 자작곡/BGM 마켓'],
    ['promote', '/promote', '📣 신곡 홍보 신청'],
  ];
  return `<nav class="market-tabs" aria-label="OMP 마켓 메뉴">${tabs.map(([id, href, label]) => `<a class="market-tab ${active === id ? 'active' : ''}" href="${href}" data-link="${href}">${label}</a>`).join('')}</nav>`;
}
function promoStatusLabel(s) { return s === 'approved' ? '승인됨' : (s === 'rejected' ? '반려' : '대기'); }
function orderStatusLabel(s, method) { if (s === 'paid') return method === 'point' ? '결제 완료' : '입금 확인 완료'; if (s === 'cancelled') return '취소'; return method === 'bank' ? '입금 대기' : '결제 대기'; }

// ---------- v5.3: 결제수단 7종 · 포인트 결제 UI 헬퍼 ----------
const PAY_METHOD_META = {
  card: { icon: '💳', label: '신용·체크카드', color: '#3182f6', text: '#ffffff' },
  kakaopay: { icon: '🟡', label: '카카오페이', color: '#fee500', text: '#191600' },
  naverpay: { icon: '🟢', label: '네이버페이', color: '#03c75a', text: '#ffffff' },
  tosspay: { icon: '🔵', label: '토스페이', color: '#3182f6', text: '#ffffff' },
  bank: { icon: '🏦', label: '무통장 입금', color: '#64748b', text: '#ffffff' },
  vbank: { icon: '🏧', label: '실시간 계좌이체 · 가상계좌', color: '#0ea5e9', text: '#ffffff' },
  point: { icon: '⭐', label: 'OMP 포인트', color: '#f5c518', text: '#23154e' },
};
const CASH_RECEIPT_OPTS = [
  ['', '미신청'],
  ['personal', '개인 소득공제 (휴대폰번호)'],
  ['business', '사업자 지출증빙 (사업자번호)'],
];
function payMethodLabel(k) {
  const m = PAY_METHOD_META[k] || PAY_METHOD_META.bank;
  return `${m.icon} ${m.label}`;
}
function cashReceiptLabel(k) {
  const hit = CASH_RECEIPT_OPTS.find((o) => o[0] === (k || ''));
  return hit ? hit[1].replace(/\s*\(.+\)$/, '') : '미신청';
}
function payMethodBadgeHtml(k) {
  const m = PAY_METHOD_META[k] || PAY_METHOD_META.bank;
  return `<span class="pay-badge" style="--pm-color:${m.color};--pm-text:${m.text}">${m.icon} ${esc(m.label)}</span>`;
}
function payCardsHtml(methods, selectedKey, radioName) {
  return (methods || []).map((m) => {
    const meta = PAY_METHOD_META[m.key] || {};
    const color = m.color || meta.color || '#64748b';
    const text = m.color_text || meta.text || '#ffffff';
    const pgPending = m.requires_pg && !m.pg_ready;
    return `<label class="pay-card ${m.key === selectedKey ? 'selected' : ''} ${pgPending ? 'pay-card-pg-pending' : ''}" data-pay-card="${esc(m.key)}" style="--pm-color:${esc(color)};--pm-text:${esc(text)}">
      <input type="radio" name="${esc(radioName || 'paymentMethod')}" value="${esc(m.key)}" data-pay-radio="${esc(m.key)}" ${m.key === selectedKey ? 'checked' : ''}/>
      <span class="pay-card-icon" aria-hidden="true">${esc(m.icon || meta.icon || '💳')}</span>
      <span class="pay-card-body"><strong>${esc(m.label || meta.label || m.key)}</strong><small>${esc(m.desc || '')}</small>${pgPending ? '<em class="pay-card-flag">PG 연동 전</em>' : ''}</span>
    </label>`;
  }).join('');
}

// 5MB 이하 이미지 → 캔버스로 최대 1280px JPEG 자동 압축 (DataURL 저장 · D1 행 크기 보호)
async function compressImageFile(file, maxDim = 1280, quality = 0.82) {
  if (!file || !/^image\//.test(file.type || '')) throw new Error('이미지 파일만 선택할 수 있습니다.');
  if (file.size > 5 * 1024 * 1024) throw new Error('5MB 이하 이미지만 업로드할 수 있습니다.');
  const dataUrl = await new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result || ''));
    fr.onerror = () => rej(new Error('파일을 읽을 수 없습니다.'));
    fr.readAsDataURL(file);
  });
  const img = await new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('이미지를 열 수 없습니다. 다른 이미지를 선택해 주세요.'));
    im.src = dataUrl;
  });
  const w0 = img.naturalWidth || img.width || 1;
  const h0 = img.naturalHeight || img.height || 1;
  const scale = Math.min(1, maxDim / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * scale));
  const h = Math.max(1, Math.round(h0 * scale));
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  let out = cv.toDataURL('image/jpeg', quality);
  if (out.length > 1000000) out = cv.toDataURL('image/jpeg', 0.62);
  if (out.length > 1000000) out = cv.toDataURL('image/jpeg', 0.48);
  return out;
}

async function addToCart(apId) {
  if (!state.user) { toast('로그인이 필요합니다.'); navigate('/login'); return; }
  try {
    await api('/api/cart', { method: 'POST', body: JSON.stringify({ ap_id: apId }) });
    toast('장바구니에 담았습니다. 🛒 장바구니에서 주문하세요.');
  } catch (err) { toast(err.message); }
}

// ---------- 🎸 중고 직거래 장터 (/market) ---------------------------------

async function renderMarket(params) {
  const data = await api('/api/market/items');
  const items = data.items || [];
  const cats = data.categories || [];
  const statuses = data.statuses || [];
  const regions = data.regions || [];
  const selCat = params.get('cat') || 'all';
  const selStatus = params.get('status') || 'all';
  const selRegion = params.get('region') || 'all';
  const q = params.get('q') || '';
  const catChip = (key, label, count) => `<button type="button" class="shop-chip ${selCat === key ? 'active' : ''}" data-mkt-cat="${esc(key)}">${esc(label)}<span class="shop-chip-n">${count}</span></button>`;
  const chips = [catChip('all', '전체', items.length), ...cats.map((c) => catChip(c.key, c.label, c.count))].join('');
  const statusChip = (key, label, count) => `<button type="button" class="mkt-status-chip ${selStatus === key ? 'active' : ''}" data-mkt-status="${esc(key)}">${esc(label)}<span class="shop-chip-n">${count}</span></button>`;
  const statusChips = [statusChip('all', '전체 상태', items.length), ...statuses.map((s) => statusChip(s.key, s.label, s.count))].join('');
  const regionOpts = [`<option value="all">전체 지역</option>`, ...regions.map((r) => `<option value="${esc(r)}" ${selRegion === r ? 'selected' : ''}>${esc(r)}</option>`)].join('');
  const cardHtml = (it) => {
    const img = it.has_image
      ? `<img class="mkt-thumb" src="/api/market/items/${it.mi_id}/image" alt="${esc(it.mi_title)}" loading="lazy" decoding="async" />`
      : `<div class="mkt-thumb mkt-thumb-empty" aria-hidden="true">${MARKET_CAT_ICON[it.mi_category] || '📦'}</div>`;
    return `<a class="mkt-card" href="/market/${it.mi_id}" data-link="/market/${it.mi_id}" data-mkt-item data-cat="${esc(it.mi_category)}" data-status="${esc(it.mi_status)}" data-region="${esc(it.mi_region)}" data-title="${esc(String(it.mi_title || '').toLowerCase())}">
      <div class="mkt-thumb-wrap">${img}${Number(it.is_example) ? '<span class="mkt-example">예시</span>' : ''}<span class="mkt-status mkt-status-${esc(it.mi_status)}">${esc(it.status_label)}</span></div>
      <div class="mkt-body">
        <span class="mkt-cat">${esc(it.category_label)}</span>
        <h3 class="mkt-title">${esc(it.mi_title)}</h3>
        <strong class="mkt-price">${mmFmt(it.mi_price)}</strong>
        <div class="mkt-meta"><span>📍 ${esc(it.mi_region || '지역 미입력')}</span><span>${esc(it.seller_nick || it.mb_id)}</span></div>
      </div>
    </a>`;
  };
  root().innerHTML = `<div class="panel market-page">
    ${marketTabsHtml('market')}
    <div class="shop-head">
      <div><h1 class="shop-title">🎸 중고 악기·장비 직거래 장터</h1><p class="shop-sub">기타·건반·드럼·마이크·스피커 중고 장비를 카테고리·지역·상태별로 찾고, 판매자와 1:1 채팅으로 바로 이야기하세요. <strong>[예시]</strong> 표시는 안내용 예시 매물입니다.</p></div>
      <a class="btn btn-accent" href="/market/new" data-link="/market/new">+ 매물 등록</a>
    </div>
    <div class="shop-chips" role="tablist" aria-label="카테고리 필터">${chips}</div>
    <div class="mkt-toolbar">
      <div class="mkt-status-chips" role="group" aria-label="상태 필터">${statusChips}</div>
      <select id="mktRegion" class="mkt-select" aria-label="지역 필터">${regionOpts}</select>
      <input id="mktSearch" class="mkt-search" type="search" placeholder="매물 검색 (제목)" value="${esc(q)}" aria-label="매물 검색" />
    </div>
    <div id="marketGrid" class="mkt-grid">${items.map(cardHtml).join('') || '<p class="shop-empty">등록된 매물이 없습니다. 첫 매물을 등록해 보세요.</p>'}</div>
    <p id="mktEmpty" class="shop-empty hidden" hidden>조건에 맞는 매물이 없습니다.</p>
  </div>`;
  const st = { cat: selCat, status: selStatus, region: selRegion, q };
  const apply = () => {
    let shown = 0;
    root().querySelectorAll('[data-mkt-item]').forEach((el) => {
      const ok = (st.cat === 'all' || el.dataset.cat === st.cat)
        && (st.status === 'all' || el.dataset.status === st.status)
        && (st.region === 'all' || el.dataset.region === st.region)
        && (!st.q || el.dataset.title.includes(st.q.toLowerCase()));
      el.hidden = !ok; el.classList.toggle('hidden', !ok);
      if (ok) shown += 1;
    });
    const em = $('#mktEmpty');
    if (em) { em.hidden = shown > 0; em.classList.toggle('hidden', shown > 0); }
    const u = new URL(location.href);
    const setP = (k, v) => { if (v === 'all' || !v) u.searchParams.delete(k); else u.searchParams.set(k, v); };
    setP('cat', st.cat); setP('status', st.status); setP('region', st.region); setP('q', st.q);
    history.replaceState({}, '', u.pathname + u.search);
  };
  root().querySelectorAll('[data-mkt-cat]').forEach((b) => b.addEventListener('click', () => {
    st.cat = b.dataset.mktCat;
    root().querySelectorAll('[data-mkt-cat]').forEach((x) => x.classList.toggle('active', x === b));
    apply();
  }));
  root().querySelectorAll('[data-mkt-status]').forEach((b) => b.addEventListener('click', () => {
    st.status = b.dataset.mktStatus;
    root().querySelectorAll('[data-mkt-status]').forEach((x) => x.classList.toggle('active', x === b));
    apply();
  }));
  $('#mktRegion').addEventListener('change', (e) => { st.region = e.target.value; apply(); });
  $('#mktSearch').addEventListener('input', (e) => { st.q = e.target.value.trim(); apply(); });
  if (selCat !== 'all' || selStatus !== 'all' || selRegion !== 'all' || q) apply();
}

async function renderMarketForm(params) {
  if (!state.user) { toast('로그인이 필요합니다.'); navigate('/login'); return; }
  const editId = Number(params.get('edit') || 0);
  let item = null;
  if (editId) {
    const d = await api(`/api/market/items/${editId}`);
    if (!d.can_edit) { toast('본인 매물만 수정할 수 있습니다.'); navigate(`/market/${editId}`); return; }
    item = d.item;
  }
  const backHref = item ? `/market/${item.mi_id}` : '/market';
  root().innerHTML = `<div class="panel market-page">
    ${marketTabsHtml('market')}
    <div class="shop-head"><div><h1 class="shop-title">${item ? '매물 수정' : '중고 매물 등록'}</h1><p class="shop-sub">직거래 매물 정보를 입력하세요. 이미지는 5MB 이하 파일을 자동 압축해 저장합니다.</p></div><a class="btn" href="${backHref}" data-link="${backHref}">← 돌아가기</a></div>
    <form id="mktForm" class="stack-form" style="max-width:680px;">
      <label>제목 * <input id="mTitle" required maxlength="80" value="${esc(item?.mi_title || '')}" placeholder="예: 야마하 FG830 어쿠스틱 기타"/></label>
      <div class="two-col">
        <label>카테고리 <select id="mCat">${MARKET_CATS.map((c) => `<option value="${c.key}" ${item?.mi_category === c.key ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select></label>
        <label>상태 <select id="mStatus">${MARKET_STS.map((s) => `<option value="${s.key}" ${(item?.mi_status || 'selling') === s.key ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>
      </div>
      <div class="two-col">
        <label>가격 (원) <input id="mPrice" type="number" min="0" step="1000" value="${esc(item?.mi_price ?? '')}" placeholder="0 = 나눔"/></label>
        <label>지역 <input id="mRegion" maxlength="40" value="${esc(item?.mi_region || '')}" placeholder="예: 부산 해운대 · 온라인(전국)"/></label>
      </div>
      <label>설명 <textarea id="mDesc" rows="5" maxlength="2000" placeholder="상태·구성품·거래 방식 등을 적어 주세요.">${esc(item?.mi_desc || '')}</textarea></label>
      <label>사진 (5MB 이하 이미지 1장 · 선택) <input id="mImg" type="file" accept="image/jpeg,image/png,image/webp,image/gif"/></label>
      <div id="mImgPreview" class="upload-preview">${item?.has_image ? `<img src="/api/market/items/${item.mi_id}/image" alt="현재 사진"/><small>새 이미지를 선택하면 교체됩니다.</small>` : '<small class="muted">선택한 이미지가 없습니다.</small>'}</div>
      <div class="form-actions"><button type="submit" class="btn btn-accent">${item ? '수정 저장' : '매물 등록'}</button><a class="btn" href="/market" data-link="/market">취소</a></div>
    </form>
  </div>`;
  let imgData = '';
  $('#mImg').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    try {
      imgData = await compressImageFile(f);
      $('#mImgPreview').innerHTML = `<img src="${imgData}" alt="선택한 사진 미리보기"/><small>자동 압축 완료 (약 ${Math.round(imgData.length * 0.75 / 1024)}KB)</small>`;
    } catch (err) { imgData = ''; toast(err.message); e.target.value = ''; }
  });
  $('#mktForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      mi_title: $('#mTitle').value.trim(), mi_category: $('#mCat').value, mi_status: $('#mStatus').value,
      mi_price: Number($('#mPrice').value || 0), mi_region: $('#mRegion').value.trim(), mi_desc: $('#mDesc').value.trim(),
    };
    if (imgData) payload.mi_image = imgData;
    try {
      if (item) { await api(`/api/market/items/${item.mi_id}`, { method: 'PUT', body: JSON.stringify(payload) }); toast('매물이 수정되었습니다.'); navigate(`/market/${item.mi_id}`); }
      else { const r = await api('/api/market/items', { method: 'POST', body: JSON.stringify(payload) }); toast('매물이 등록되었습니다.'); navigate(`/market/${r.mi_id}`); }
    } catch (err) { toast(err.message); }
  });
}

async function renderMarketDetail(miId) {
  const d = await api(`/api/market/items/${miId}`);
  const it = d.item;
  const seller = d.seller;
  const img = it.has_image
    ? `<img class="mkt-detail-img" src="/api/market/items/${miId}/image" alt="${esc(it.mi_title)}"/>`
    : `<div class="mkt-detail-img mkt-thumb-empty" aria-hidden="true">${MARKET_CAT_ICON[it.mi_category] || '📦'}</div>`;
  const chatHref = `/messages?tab=chat&to=${encodeURIComponent(seller.mb_id)}`;
  const memoHref = `/messages?compose=1&to=${encodeURIComponent(seller.mb_id)}`;
  root().innerHTML = `<div class="panel market-page">
    ${marketTabsHtml('market')}
    <div class="detail-top"><a class="btn" href="/market" data-link="/market">← 중고 장터</a>${it.can_edit ? `<div class="detail-owner-actions"><a class="btn" href="/market/new?edit=${miId}" data-link="/market/new?edit=${miId}">수정</a><button type="button" class="btn btn-danger" id="mktDelBtn">삭제</button></div>` : ''}</div>
    <div class="mkt-detail">
      <div class="mkt-detail-media">${img}${Number(it.is_example) ? '<span class="mkt-example">예시 매물</span>' : ''}</div>
      <div class="mkt-detail-info">
        <div class="mkt-badge-row"><span class="mkt-cat">${esc(it.category_label)}</span><span class="mkt-status mkt-status-${esc(it.mi_status)}">${esc(it.status_label)}</span>${Number(it.is_hidden) ? '<span class="pill pill-warn">관리자 숨김</span>' : ''}</div>
        <h1 class="mkt-detail-title">${esc(it.mi_title)}</h1>
        <div class="mkt-detail-price">${mmFmt(it.mi_price)}</div>
        <div class="mkt-detail-meta"><span>📍 ${esc(it.mi_region || '지역 미입력')}</span><span>🕒 ${esc(String(it.created_at).slice(0, 16))}</span><span>👁 ${Number(it.view_count || 0)}</span></div>
        <div class="mkt-seller">${iconHtml(seller.mb_icon)}<strong>${esc(seller.mb_nick)}</strong>${badgeHtml(seller.mb_level)}<small class="muted">@${esc(seller.mb_id)}</small></div>
        <div class="mkt-desc">${esc(it.mi_desc || '설명이 없습니다.').replace(/\n/g, '<br/>')}</div>
        <div class="mkt-actions">
          <a class="btn btn-accent" href="${chatHref}" data-link="${chatHref}">💬 판매자와 1:1 채팅</a>
          <a class="btn" href="${memoHref}" data-link="${memoHref}">✉ 쪽지 보내기</a>
        </div>
        ${it.mine ? `<div class="notice-box" style="margin-top:10px;">내가 올린 매물입니다. 거래 상태를 바꾸면 장터 카드에 바로 반영됩니다.</div>
        <div class="mkt-owner-status"><label>상태 변경 <select id="mktOwnerStatus">${MARKET_STS.map((s) => `<option value="${s.key}" ${it.mi_status === s.key ? 'selected' : ''}>${s.label}</option>`).join('')}</select></label><button type="button" class="btn btn-accent" id="mktStatusSave">상태 저장</button></div>` : ''}
      </div>
    </div>
  </div>`;
  $('#mktDelBtn')?.addEventListener('click', async () => {
    if (!confirm('이 매물을 삭제할까요?')) return;
    try { await api(`/api/market/items/${miId}`, { method: 'DELETE' }); toast('삭제되었습니다.'); navigate('/market'); } catch (err) { toast(err.message); }
  });
  $('#mktStatusSave')?.addEventListener('click', async () => {
    try {
      await api(`/api/market/items/${miId}`, { method: 'PUT', body: JSON.stringify({ mi_status: $('#mktOwnerStatus').value }) });
      toast('상태가 변경되었습니다.'); renderMarketDetail(miId);
    } catch (err) { toast(err.message); }
  });
}

// ---------- 🎵 자작곡 · BGM 마켓 (/audio-market) --------------------------

async function renderAudioMarket(params) {
  const data = await api('/api/audio/items');
  const items = data.items || [];
  const genres = data.genres || [];
  const selGenre = params.get('genre') || 'all';
  const q = params.get('q') || '';
  const gChip = (key, label, count) => `<button type="button" class="shop-chip ${selGenre === key ? 'active' : ''}" data-am-genre="${esc(key)}">${esc(label)}<span class="shop-chip-n">${count}</span></button>`;
  const chips = [gChip('all', '전체 장르', items.length), ...genres.map((g) => gChip(g.name, g.name, g.count))].join('');
  const cardHtml = (it) => {
    const cover = it.has_cover
      ? `<img class="am-cover" src="/api/audio/items/${it.ap_id}/image" alt="${esc(it.ap_title)}" loading="lazy" decoding="async" />`
      : `<div class="am-cover am-cover-empty" aria-hidden="true">🎵</div>`;
    return `<article class="am-card" data-am-item data-genre="${esc(it.ap_genre || '기타')}" data-title="${esc(String(it.ap_title || '').toLowerCase())}" data-id="${it.ap_id}">
      <a class="am-cover-wrap" href="/audio-market/${it.ap_id}" data-link="/audio-market/${it.ap_id}">${cover}${Number(it.is_example) ? '<span class="mkt-example">예시</span>' : ''}<span class="am-license am-license-${esc(it.ap_license)}">${esc(it.license_label)}</span></a>
      <div class="am-body">
        <a class="am-card-link" href="/audio-market/${it.ap_id}" data-link="/audio-market/${it.ap_id}">
          <span class="mkt-cat">${esc(it.ap_genre || '장르 미지정')}</span>
          <h3 class="mkt-title">${esc(it.ap_title)}</h3>
        </a>
        <div class="am-meta">${it.ap_bpm ? `${Number(it.ap_bpm)} BPM · ` : ''}${esc(it.ap_use || '용도 미입력')}</div>
        <div class="am-price-row"><strong class="mkt-price">${mmFmt(it.ap_price)}</strong><button type="button" class="btn btn-accent am-cart-btn" data-add-cart="${it.ap_id}">🛒 장바구니 담기</button></div>
        <div class="mkt-meta"><span>${esc(it.seller_nick || it.mb_id)}</span><span>${it.ap_preview_url ? '🎧 미리듣기' : '미리듣기 없음'}</span></div>
      </div>
    </article>`;
  };
  root().innerHTML = `<div class="panel market-page">
    ${marketTabsHtml('audio')}
    <div class="shop-head">
      <div><h1 class="shop-title">🎵 자작곡 · BGM 팩 디지털 마켓</h1><p class="shop-sub">아티스트가 직접 제작하고 100% 저작권을 보유한 자작곡·BGM 팩을 미리듣고 구매합니다. <strong>[예시]</strong> 표시는 안내용 예시 상품입니다.</p></div>
      <div class="mkt-head-btns"><a class="btn" href="/cart" data-link="/cart">🛒 장바구니</a><a class="btn" href="/my-purchases" data-link="/my-purchases">📥 내 다운로드함</a><a class="btn btn-accent" href="/audio-market/new" data-link="/audio-market/new">+ 음원 등록</a></div>
    </div>
    <div class="notice-box am-safety">🔒 <strong>저작권 안전장치</strong> — 등록 시 “본인이 100% 저작권을 보유한 자작곡/직접 제작 음원임을 확인합니다”에 동의해야 하며, 타인 음원·유튜브 추출 무단 판매는 금지됩니다. 의심 상품은 상세 페이지의 <strong>신고하기</strong>로 접수할 수 있습니다.</div>
    <div class="shop-chips" role="tablist" aria-label="장르 필터">${chips}</div>
    <div class="am-toolbar"><input id="amSearch" class="mkt-search" type="search" placeholder="곡·상품 검색 (제목)" value="${esc(q)}" aria-label="상품 검색" /></div>
    <div id="audioGrid" class="am-grid">${items.map(cardHtml).join('') || '<p class="shop-empty">등록된 자작곡·BGM 상품이 없습니다.</p>'}</div>
    <p id="amEmpty" class="shop-empty hidden" hidden>조건에 맞는 상품이 없습니다.</p>
  </div>`;
  const st = { genre: selGenre, q };
  const apply = () => {
    let shown = 0;
    root().querySelectorAll('[data-am-item]').forEach((el) => {
      const ok = (st.genre === 'all' || el.dataset.genre === st.genre) && (!st.q || el.dataset.title.includes(st.q.toLowerCase()));
      el.hidden = !ok; el.classList.toggle('hidden', !ok);
      if (ok) shown += 1;
    });
    const em = $('#amEmpty');
    if (em) { em.hidden = shown > 0; em.classList.toggle('hidden', shown > 0); }
    const u = new URL(location.href);
    if (st.genre === 'all') u.searchParams.delete('genre'); else u.searchParams.set('genre', st.genre);
    if (st.q) u.searchParams.set('q', st.q); else u.searchParams.delete('q');
    history.replaceState({}, '', u.pathname + u.search);
  };
  root().querySelectorAll('[data-am-genre]').forEach((b) => b.addEventListener('click', () => {
    st.genre = b.dataset.amGenre;
    root().querySelectorAll('[data-am-genre]').forEach((x) => x.classList.toggle('active', x === b));
    apply();
  }));
  $('#amSearch').addEventListener('input', (e) => { st.q = e.target.value.trim(); apply(); });
  root().querySelectorAll('[data-add-cart]').forEach((b) => b.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    addToCart(Number(b.dataset.addCart));
  }));
  if (selGenre !== 'all' || q) apply();
}

async function renderAudioForm(params) {
  if (!state.user) { toast('로그인이 필요합니다.'); navigate('/login'); return; }
  const editId = Number(params.get('edit') || 0);
  let item = null;
  if (editId) {
    const d = await api(`/api/audio/items/${editId}`);
    if (!d.can_edit) { toast('본인 상품만 수정할 수 있습니다.'); navigate(`/audio-market/${editId}`); return; }
    item = d.item;
    item.ap_file_url = d.download_url || '';
  }
  const backHref = item ? `/audio-market/${item.ap_id}` : '/audio-market';
  const genreList = ['발라드', '재즈', '일렉트로닉', '힙합', '클래식', '트로트', 'BGM', '로파이', 'OST', '기타'];
  root().innerHTML = `<div class="panel market-page">
    ${marketTabsHtml('audio')}
    <div class="shop-head"><div><h1 class="shop-title">${item ? '자작곡 · BGM 상품 수정' : '자작곡 · BGM 상품 등록'}</h1><p class="shop-sub">커버 이미지는 5MB 이하 파일을 자동 압축해 저장합니다. 다운로드 파일 URL은 입금 확인 후 구매자에게만 열립니다.</p></div><a class="btn" href="${backHref}" data-link="${backHref}">← 돌아가기</a></div>
    <form id="amForm" class="stack-form" style="max-width:700px;">
      <label>제목 * <input id="aTitle" required maxlength="80" value="${esc(item?.ap_title || '')}" placeholder="예: 새벽 카페 BGM — 루프 가능한 재즈 피아노"/></label>
      <div class="two-col">
        <label>장르 <input id="aGenre" maxlength="40" list="amGenreList" value="${esc(item?.ap_genre || '')}" placeholder="예: 재즈"/></label>
        <label>BPM <input id="aBpm" type="number" min="0" max="400" value="${esc(item?.ap_bpm ?? '')}" placeholder="예: 82"/></label>
      </div>
      <datalist id="amGenreList">${genreList.map((g) => `<option value="${g}"></option>`).join('')}</datalist>
      <div class="two-col">
        <label>용도 <input id="aUse" maxlength="80" value="${esc(item?.ap_use || '')}" placeholder="예: 카페 · 브이로그 배경음악"/></label>
        <label>가격 (원) * <input id="aPrice" type="number" min="0" step="100" required value="${esc(item?.ap_price ?? '')}" placeholder="예: 9900"/></label>
      </div>
      <label>라이선스 <select id="aLicense">${AUDIO_LIC_C.map((l) => `<option value="${l.key}" ${(item?.ap_license || 'personal') === l.key ? 'selected' : ''}>${esc(l.label)}</option>`).join('')}</select></label>
      <label>설명 <textarea id="aDesc" rows="4" maxlength="2000" placeholder="곡 소개·구성(트랙 수·길이·포함 파일)을 적어 주세요.">${esc(item?.ap_desc || '')}</textarea></label>
      <label>커버 이미지 (5MB 이하 · 선택) <input id="aCover" type="file" accept="image/jpeg,image/png,image/webp,image/gif"/></label>
      <div id="aCoverPreview" class="upload-preview">${item?.has_cover ? `<img src="/api/audio/items/${item.ap_id}/image" alt="현재 커버"/><small>새 이미지를 선택하면 교체됩니다.</small>` : '<small class="muted">선택한 이미지가 없습니다.</small>'}</div>
      <div class="two-col">
        <label>미리듣기 유형 <select id="aPvType"><option value="youtube" ${(item?.ap_preview_type || 'youtube') === 'youtube' ? 'selected' : ''}>YouTube 링크</option><option value="audio" ${item?.ap_preview_type === 'audio' ? 'selected' : ''}>오디오 URL</option></select></label>
        <label>미리듣기 링크 <input id="aPvUrl" maxlength="500" value="${esc(item?.ap_preview_url || '')}" placeholder="YouTube URL 또는 오디오 URL"/></label>
      </div>
      <label>다운로드 파일 URL * <input id="aFileUrl" required maxlength="500" value="${esc(item?.ap_file_url || '')}" placeholder="https://... (입금 확인 후 구매자에게 공개)"/></label>
      <label class="am-check"><input type="checkbox" id="aCopyright" required ${item ? 'checked' : ''}/> <span>${esc(AUDIO_COPYRIGHT_TEXT)}</span></label>
      <p class="adm-note">※ 위 저작권 확인에 체크하지 않으면 등록할 수 없습니다. 타인 음원·유튜브 추출 무단 판매는 즉시 삭제되며 계정이 제한될 수 있습니다.</p>
      <div class="form-actions"><button type="submit" class="btn btn-accent">${item ? '수정 저장' : '상품 등록'}</button><a class="btn" href="/audio-market" data-link="/audio-market">취소</a></div>
    </form>
  </div>`;
  let coverData = '';
  $('#aCover').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    try {
      coverData = await compressImageFile(f);
      $('#aCoverPreview').innerHTML = `<img src="${coverData}" alt="선택한 커버 미리보기"/><small>자동 압축 완료 (약 ${Math.round(coverData.length * 0.75 / 1024)}KB)</small>`;
    } catch (err) { coverData = ''; toast(err.message); e.target.value = ''; }
  });
  $('#amForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!$('#aCopyright').checked) { toast('저작권 확인에 동의해야 등록할 수 있습니다.'); return; }
    const payload = {
      ap_title: $('#aTitle').value.trim(), ap_genre: $('#aGenre').value.trim(), ap_bpm: $('#aBpm').value === '' ? null : Number($('#aBpm').value),
      ap_use: $('#aUse').value.trim(), ap_price: Number($('#aPrice').value || 0), ap_license: $('#aLicense').value,
      ap_desc: $('#aDesc').value.trim(), ap_preview_type: $('#aPvType').value, ap_preview_url: $('#aPvUrl').value.trim(),
      ap_file_url: $('#aFileUrl').value.trim(), copyright_confirmed: $('#aCopyright').checked,
    };
    if (coverData) payload.ap_cover = coverData;
    try {
      if (item) { await api(`/api/audio/items/${item.ap_id}`, { method: 'PUT', body: JSON.stringify(payload) }); toast('상품이 수정되었습니다.'); navigate(`/audio-market/${item.ap_id}`); }
      else { const r = await api('/api/audio/items', { method: 'POST', body: JSON.stringify(payload) }); toast('자작곡 상품이 등록되었습니다.'); navigate(`/audio-market/${r.ap_id}`); }
    } catch (err) { toast(err.message); }
  });
}

function openAudioReportModal(apId, title) {
  if (!state.user) { toast('신고하려면 로그인이 필요합니다.'); navigate('/login'); return; }
  let el = $('#audioReportModal');
  if (!el) {
    el = document.createElement('div');
    el.id = 'audioReportModal';
    el.className = 'notice-popup hidden';
    el.hidden = true;
    document.body.appendChild(el);
  }
  const close = () => { el.hidden = true; el.classList.add('hidden'); el.innerHTML = ''; };
  el.innerHTML = `<div class="notice-popup-card" role="dialog" aria-modal="true" aria-label="신고하기">
    <button type="button" class="notice-popup-close" data-ar-close="1" aria-label="닫기">✕</button>
    <h2 class="notice-popup-title">🚨 저작권 · 부적절 상품 신고</h2>
    <p class="shop-sub" style="margin-bottom:8px;"><strong>${esc(title)}</strong></p>
    <form id="audioReportForm" class="stack-form">
      <label>신고 사유 <select id="arReason"><option value="저작권 침해 의심">저작권 침해 의심</option><option value="타인 음원 무단 판매">타인 음원 무단 판매</option><option value="허위·과장 정보">허위·과장 정보</option><option value="기타">기타</option></select></label>
      <label>상세 내용 (선택) <textarea id="arDetail" rows="3" maxlength="500"></textarea></label>
      <div class="notice-popup-actions"><button type="button" class="btn" data-ar-close="1">취소</button><button type="submit" class="btn btn-danger">신고 접수</button></div>
    </form></div>`;
  el.hidden = false; el.classList.remove('hidden');
  el.querySelectorAll('[data-ar-close]').forEach((b) => b.addEventListener('click', close));
  el.onclick = (e) => { if (e.target === el) close(); };
  $('#audioReportForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/reports', { method: 'POST', body: JSON.stringify({ target_type: 'audio', target_id: apId, reason: $('#arReason').value, detail: $('#arDetail').value.trim() }) });
      toast('신고가 접수되었습니다. 관리자가 확인 후 처리합니다.');
      close();
    } catch (err) { toast(err.message); }
  });
}

async function renderAudioDetail(apId) {
  const d = await api(`/api/audio/items/${apId}`);
  const it = d.item;
  const seller = d.seller;
  const cover = it.has_cover
    ? `<img class="mkt-detail-img" src="/api/audio/items/${apId}/image" alt="${esc(it.ap_title)}"/>`
    : `<div class="mkt-detail-img mkt-thumb-empty" aria-hidden="true">🎵</div>`;
  let previewHtml = '';
  if (it.ap_preview_url) {
    const yt = it.ap_preview_type === 'youtube' ? extractYouTubeIdClient(it.ap_preview_url) : '';
    if (yt) {
      previewHtml = `<div class="am-preview-embed"><iframe src="https://www.youtube.com/embed/${yt}" title="미리듣기" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div><p class="adm-note"><a href="https://www.youtube.com/watch?v=${yt}" target="_blank" rel="noopener noreferrer">YouTube에서 미리듣기 ↗</a></p>`;
    } else if (it.ap_preview_type === 'audio') {
      previewHtml = `<audio class="am-audio" controls preload="none" src="${esc(it.ap_preview_url)}"></audio><p class="adm-note"><a href="${esc(it.ap_preview_url)}" target="_blank" rel="noopener noreferrer">미리듣기 링크 열기 ↗</a></p>`;
    } else {
      previewHtml = `<p class="adm-note"><a class="btn" href="${esc(it.ap_preview_url)}" target="_blank" rel="noopener noreferrer">🎧 미리듣기 링크 열기 ↗</a></p>`;
    }
  } else {
    previewHtml = '<p class="muted">등록된 미리듣기 링크가 없습니다.</p>';
  }
  const downloadHtml = d.download_url
    ? `<div class="notice-box am-download-box"><strong>${d.purchased ? '✅ 구매 완료 — 입금이 확인되어 다운로드가 열렸습니다.' : '🔑 판매자·관리자 전용 다운로드 링크'}</strong><div style="margin-top:8px;"><a class="btn btn-accent" href="${esc(d.download_url)}" target="_blank" rel="noopener noreferrer">⬇ 다운로드 파일 열기</a></div></div>`
    : '';
  root().innerHTML = `<div class="panel market-page">
    ${marketTabsHtml('audio')}
    <div class="detail-top"><a class="btn" href="/audio-market" data-link="/audio-market">← 자작곡 마켓</a>${it.can_edit ? `<div class="detail-owner-actions"><a class="btn" href="/audio-market/new?edit=${apId}" data-link="/audio-market/new?edit=${apId}">수정</a><button type="button" class="btn btn-danger" id="amDelBtn">삭제</button></div>` : ''}</div>
    <div class="mkt-detail">
      <div class="mkt-detail-media">${cover}${Number(it.is_example) ? '<span class="mkt-example">예시 상품</span>' : ''}</div>
      <div class="mkt-detail-info">
        <div class="mkt-badge-row"><span class="mkt-cat">${esc(it.ap_genre || '장르 미지정')}</span><span class="am-license am-license-${esc(it.ap_license)}">${esc(it.license_label)} 라이선스</span>${Number(it.is_hidden) ? '<span class="pill pill-warn">관리자 숨김</span>' : ''}</div>
        <h1 class="mkt-detail-title">${esc(it.ap_title)}</h1>
        <div class="mkt-detail-price">${mmFmt(it.ap_price)}</div>
        <div class="mkt-detail-meta">${it.ap_bpm ? `<span>🎚 ${Number(it.ap_bpm)} BPM</span>` : ''}<span>🎯 ${esc(it.ap_use || '용도 미입력')}</span><span>👁 ${Number(it.view_count || 0)}</span></div>
        <div class="mkt-seller">${iconHtml(seller.mb_icon)}<strong>${esc(seller.mb_nick)}</strong>${badgeHtml(seller.mb_level)}<small class="muted">@${esc(seller.mb_id)}</small></div>
        <div class="mkt-desc">${esc(it.ap_desc || '설명이 없습니다.').replace(/\n/g, '<br/>')}</div>
        <div class="mkt-actions">
          <button type="button" class="btn btn-accent" data-add-cart="${apId}">🛒 장바구니 담기</button>
          <button type="button" class="btn btn-danger" id="amReportBtn">🚨 신고하기</button>
        </div>
        ${downloadHtml}
        ${it.mine ? '<div class="notice-box" style="margin-top:10px;">내가 등록한 자작곡 상품입니다. 구매자에게는 입금 확인 후 다운로드 링크가 열립니다.</div>' : ''}
      </div>
    </div>
    <section class="story-box" style="margin-top:14px;"><h3>🎧 미리듣기</h3>${previewHtml}</section>
    <section class="story-box am-license-box"><h3>📜 라이선스 안내</h3><p class="adm-note" style="margin:0;">${it.ap_license === 'commercial' ? '상업용 라이선스 — 유튜브·광고·방송·카페 등 수익 활동에 사용할 수 있습니다(재판매·재배포 금지).' : '개인용 라이선스 — 개인 청음·비수익 개인 영상에 사용할 수 있습니다(상업적 사용·재배포 금지).'}</p></section>
  </div>`;
  root().querySelectorAll('[data-add-cart]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); addToCart(Number(b.dataset.addCart)); }));
  $('#amReportBtn')?.addEventListener('click', () => openAudioReportModal(apId, it.ap_title));
  $('#amDelBtn')?.addEventListener('click', async () => {
    if (!confirm('이 상품을 삭제할까요?')) return;
    try { await api(`/api/audio/items/${apId}`, { method: 'DELETE' }); toast('삭제되었습니다.'); navigate('/audio-market'); } catch (err) { toast(err.message); }
  });
}
function extractYouTubeIdClient(raw) {
  const s = String(raw || '').trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1, 12);
    if (u.pathname === '/watch') return u.searchParams.get('v') || '';
    const m = u.pathname.match(/^\/(embed|shorts|live)\/([a-zA-Z0-9_-]{11})/);
    if (m) return m[2];
  } catch {}
  return '';
}

// ---------- 🛒 장바구니 · 주문 · 내 다운로드함 --------------------------------

async function renderCart() {
  if (!state.user) { navigate('/login'); return; }
  const d = await api('/api/cart');
  const items = d.items || [];
  const bank = d.bank || { configured: false, text: '관리자 계좌 설정 예정' };
  const total = Number(d.total || 0);
  const payments = d.payments || { methods: [], point: { enabled: false, balance: 0, min: 0, max_ratio: 100 } };
  const methods = (payments.methods || []).filter((m) => m.enabled);
  const pointCfg = Object.assign({ enabled: false, balance: 0, min: 0, max_ratio: 100 }, payments.point || {});
  const balance = Number(pointCfg.balance || 0);
  const maxRatioPts = Math.floor(total * Number(pointCfg.max_ratio || 100) / 100);
  const maxNonPoint = Math.max(0, Math.min(balance, maxRatioPts, Math.max(0, total - 1)));
  const hasMethod = (k) => methods.some((m) => m.key === k);
  let selected = hasMethod('bank') ? 'bank' : ((methods.find((m) => m.available && !m.requires_pg) || methods.find((m) => m.available) || methods[0] || {}).key || '');
  let usePoints = 0;

  const rows = items.map((it) => {
    const thumb = it.has_cover
      ? `<img class="cart-thumb" src="/api/audio/items/${it.ap_id}/image" alt="${esc(it.ap_title)}"/>`
      : `<span class="cart-thumb cart-thumb-empty" aria-hidden="true">🎵</span>`;
    return `<tr data-cart-row="${it.ci_id}">
      <td data-label="상품"><div class="cart-item-cell">${thumb}<div><a href="/audio-market/${it.ap_id}" data-link="/audio-market/${it.ap_id}"><strong>${esc(it.ap_title)}</strong></a><br/><small class="muted">${esc(it.ap_genre || '')} · ${esc(it.license_label)} 라이선스 · 판매자 ${esc(it.seller_nick || it.seller_id)}</small></div></div></td>
      <td data-label="가격">${mmFmt(it.ap_price)}</td>
      <td data-label="수량"><div class="cart-qty"><button type="button" class="btn" data-cart-dec="${it.ci_id}" aria-label="수량 줄이기">−</button><strong>${Number(it.quantity)}</strong><button type="button" class="btn" data-cart-inc="${it.ci_id}" aria-label="수량 늘리기">+</button></div></td>
      <td data-label="소계"><strong>${mmFmt(it.subtotal)}</strong></td>
      <td data-label="삭제"><button type="button" class="btn btn-danger" data-cart-del="${it.ci_id}">삭제</button></td>
    </tr>`;
  }).join('');

  root().innerHTML = `<div class="panel market-page">
    ${marketTabsHtml('audio')}
    <div class="shop-head"><div><h1 class="shop-title">🛒 장바구니</h1><p class="shop-sub">담은 자작곡·BGM을 확인하고 결제수단을 선택해 주문하세요.</p></div><div class="mkt-head-btns"><a class="btn" href="/audio-market" data-link="/audio-market">← 자작곡 마켓</a><a class="btn" href="/my-purchases" data-link="/my-purchases">📥 내 다운로드함</a></div></div>
    ${items.length ? `<div class="table-scroll"><table class="data-table cart-table"><thead><tr><th>상품</th><th>가격</th><th>수량</th><th>소계</th><th>삭제</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="cart-total"><span>총 결제 금액</span><strong>${mmFmt(total)}</strong><small class="muted"> (${Number(d.count || 0)}개)</small></div>
    <section class="story-box pay-box">
      <h3>💳 결제수단 선택</h3>
      <p class="shop-sub" style="margin-bottom:10px;">공식 컬러 카드에서 원하는 결제수단을 선택하세요. <strong>무통장 입금</strong>과 <strong>OMP 포인트</strong>는 지금 바로 사용할 수 있습니다.</p>
      <div id="payMethods" class="pay-methods" role="radiogroup" aria-label="결제수단">${methods.length ? payCardsHtml(methods, selected, 'paymentMethod') : '<p class="muted">현재 사용할 수 있는 결제수단이 없습니다. 관리자에게 문의해 주세요.</p>'}</div>
      <div id="payPgNote" class="pay-note" hidden></div>
      <div id="payPointBox" class="pay-point-box" hidden>
        <div class="pay-point-head"><strong>⭐ OMP 포인트</strong><span class="pay-balance">보유 <strong id="payBalance">${balance.toLocaleString()} P</strong></span></div>
        <div class="pay-point-row">
          <label>사용할 포인트 (P) <input id="oUsePoints" type="number" min="0" step="1" value="0" inputmode="numeric"/></label>
          <button type="button" class="btn" id="payUseMax">최대 사용</button>
          <button type="button" class="btn" id="payUseZero">0P</button>
        </div>
        <p class="adm-note" id="payPointHint"></p>
      </div>
      <div id="payBankAccount" class="pay-bank-box" hidden>
        <div class="cart-bank ${bank.configured ? '' : 'cart-bank-pending'}">${bank.configured ? `입금 계좌: <strong>${esc(bank.text)}</strong>` : '🏦 <strong>관리자 계좌 설정 예정</strong> — 주문 접수 후 관리자가 입금 계좌를 안내합니다.'}</div>
      </div>
      <div id="payCrBox" class="pay-cr-box" hidden>
        <h4>🧾 현금영수증 (선택)</h4>
        <div class="two-col">
          <label>현금영수증 신청 <select id="oCashReceipt">${CASH_RECEIPT_OPTS.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></label>
          <label>현금영수증 번호 (선택) <input id="oCashReceiptNo" maxlength="20" placeholder="휴대폰번호 또는 사업자번호" inputmode="numeric"/></label>
        </div>
      </div>
      <div class="pay-summary" aria-live="polite">
        <div><span>상품 합계</span><strong id="payTotal">${mmFmt(total)}</strong></div>
        <div><span>포인트 사용</span><strong id="payUseShow">0 P</strong></div>
        <div class="pay-summary-final"><span>실결제 금액</span><strong id="payPayable">${mmFmt(total)}</strong></div>
      </div>
    </section>
    <section class="story-box">
      <h3>📝 주문서</h3>
      <p class="shop-sub" style="margin-bottom:8px;">주문자 정보를 입력하고 주문을 완료하세요.</p>
      <form id="orderForm" class="stack-form" style="max-width:640px;">
        <div class="two-col">
          <label>주문자 이름 * <input id="oName" required maxlength="40" value="${esc(state.user?.mb_name || state.user?.mb_nick || '')}" placeholder="입금자명과 같게 적어 주세요"/></label>
          <label>연락처 * <input id="oContact" required maxlength="80" value="${esc(state.user?.mb_email || '')}" placeholder="전화번호 또는 이메일"/></label>
        </div>
        <label>요청 메모 (선택) <textarea id="oMemo" rows="2" maxlength="300" placeholder="예: 입금자명이 다를 경우 적어 주세요"></textarea></label>
        <div class="form-actions"><button type="submit" class="btn btn-accent" id="orderSubmitBtn">주문하기 (${mmFmt(total)})</button><a class="btn" href="/audio-market" data-link="/audio-market">계속 둘러보기</a></div>
      </form>
    </section>` : `<div class="notice-box">장바구니가 비어 있습니다. <a class="btn btn-accent" href="/audio-market" data-link="/audio-market">자작곡/BGM 마켓 가기 →</a></div>`}
  </div>`;
  if (!items.length) return;

  const $p = (sel) => root().querySelector(sel);
  const cur = () => methods.find((m) => m.key === selected) || null;
  const pgMissing = () => { const m = cur(); return Boolean(m && m.requires_pg && !m.pg_ready); };
  const isPointFull = () => selected === 'point';
  const curUsePoints = () => (isPointFull() ? total : usePoints);

  const updSummary = () => {
    const used = curUsePoints();
    const payable = Math.max(0, total - used);
    const useEl = $p('#payUseShow'), payEl = $p('#payPayable');
    if (useEl) useEl.textContent = `${Number(used).toLocaleString()} P`;
    if (payEl) payEl.textContent = mmFmt(payable);
    const hint = $p('#payPointHint');
    let pointBlock = '';
    if (hint && pointCfg.enabled) {
      let extra = '';
      if (isPointFull()) {
        if (balance < total) pointBlock = `포인트가 부족합니다 — 보유 ${balance.toLocaleString()}P / 필요 ${total.toLocaleString()}P (부족 ${(total - balance).toLocaleString()}P)`;
        else if (maxRatioPts < total) pointBlock = `최대 할인 비율(${pointCfg.max_ratio}%) 설정으로 전액 포인트 결제를 사용할 수 없습니다.`;
        extra = pointBlock
          ? `<br/><span class="pay-warn" data-pay-error="point">⚠️ ${esc(pointBlock)}</span>`
          : `<br/>⭐ 전액 ${total.toLocaleString()}P로 즉시 결제 완료 — 다운로드가 바로 열립니다. (결제 후 잔액 ${(balance - total).toLocaleString()}P)`;
      } else if (used > 0) {
        if (used < Number(pointCfg.min || 0)) {
          pointBlock = `최소 ${Number(pointCfg.min).toLocaleString()}P 이상부터 포인트를 사용할 수 있습니다.`;
          extra = `<br/><span class="pay-warn" data-pay-error="point">⚠️ ${esc(pointBlock)}</span>`;
        } else {
          extra = `<br/>⭐ ${used.toLocaleString()}P 사용 — 실결제 ${mmFmt(payable)} (결제 후 잔액 ${(balance - used).toLocaleString()}P)`;
        }
      }
      hint.innerHTML = `${esc(pointCfg.unit_label || '1P = 1원')} · 최소 ${Number(pointCfg.min || 0).toLocaleString()}P · 최대 할인 ${Number(pointCfg.max_ratio || 100)}% (이 주문 최대 ${Math.min(balance, maxRatioPts, total).toLocaleString()}P 사용 가능)${extra}`;
    }
    const btn = $p('#orderSubmitBtn');
    if (btn) {
      let blockMsg = '';
      if (pgMissing()) blockMsg = 'PG 연동 전 결제수단 — 무통장 입금 또는 포인트로 전환해 주세요.';
      else if (isPointFull() && balance < total) blockMsg = '포인트가 부족합니다.';
      else if (isPointFull() && maxRatioPts < total) blockMsg = '최대 할인 비율로 전액 포인트 결제 불가.';
      else if (!isPointFull() && used > 0 && used < Number(pointCfg.min || 0)) blockMsg = `최소 ${Number(pointCfg.min).toLocaleString()}P 이상 사용하거나 0P로 되돌려 주세요.`;
      btn.disabled = Boolean(blockMsg);
      btn.textContent = isPointFull() ? `⭐ 포인트 결제하기 (${total.toLocaleString()}P)` : `주문하기 (${mmFmt(payable)})`;
    }
  };

  const syncPay = () => {
    root().querySelectorAll('[data-pay-card]').forEach((c) => c.classList.toggle('selected', c.dataset.payCard === selected));
    const radio = root().querySelector(`[data-pay-radio="${CSS.escape(selected)}"]`);
    if (radio) radio.checked = true;
    const note = $p('#payPgNote');
    if (pgMissing()) {
      const m = cur();
      note.hidden = false; note.classList.remove('hidden');
      const fb = [];
      if (hasMethod('bank') && selected !== 'bank') fb.push('<button type="button" class="btn btn-accent" id="payFallbackBank">🏦 무통장 입금으로 전환</button>');
      if (hasMethod('point') && selected !== 'point') fb.push('<button type="button" class="btn" id="payFallbackPoint">⭐ OMP 포인트로 전환</button>');
      note.innerHTML = `<strong>⚠️ ${esc(m.label)} — PG 키 연동 전</strong> — 무통장 입금 또는 포인트 결제를 이용해 주세요. ${fb.join(' ')}`;
      $p('#payFallbackBank')?.addEventListener('click', () => { selected = 'bank'; usePoints = 0; syncPay(); });
      $p('#payFallbackPoint')?.addEventListener('click', () => { selected = 'point'; syncPay(); });
    } else {
      note.hidden = true; note.classList.add('hidden'); note.innerHTML = '';
    }
    const pbox = $p('#payPointBox');
    const showPoint = Boolean(pointCfg.enabled);
    pbox.hidden = !showPoint; pbox.classList.toggle('hidden', !showPoint);
    const inp = $p('#oUsePoints');
    if (showPoint && inp) {
      if (isPointFull()) { usePoints = total; inp.disabled = true; inp.value = String(total); }
      else {
        inp.disabled = false;
        if (usePoints > maxNonPoint) usePoints = maxNonPoint;
        if (document.activeElement !== inp) inp.value = String(usePoints);
      }
      const maxBtn = $p('#payUseMax'), zeroBtn = $p('#payUseZero');
      if (maxBtn) maxBtn.disabled = isPointFull();
      if (zeroBtn) zeroBtn.disabled = isPointFull();
    }
    const acct = $p('#payBankAccount');
    if (acct) { acct.hidden = selected !== 'bank'; acct.classList.toggle('hidden', selected !== 'bank'); }
    const cr = $p('#payCrBox');
    if (cr) { const showCr = selected === 'bank' || selected === 'vbank'; cr.hidden = !showCr; cr.classList.toggle('hidden', !showCr); }
    updSummary();
  };

  const findItem = (ci) => items.find((x) => Number(x.ci_id) === Number(ci));
  root().querySelectorAll('[data-cart-dec]').forEach((b) => b.addEventListener('click', async () => {
    const it = findItem(b.dataset.cartDec); if (!it) return;
    if (Number(it.quantity) <= 1) { toast('최소 수량은 1개입니다.'); return; }
    await api(`/api/cart/${it.ci_id}`, { method: 'PATCH', body: JSON.stringify({ quantity: Number(it.quantity) - 1 }) }); renderCart();
  }));
  root().querySelectorAll('[data-cart-inc]').forEach((b) => b.addEventListener('click', async () => {
    const it = findItem(b.dataset.cartInc); if (!it) return;
    if (Number(it.quantity) >= 9) { toast('최대 수량은 9개입니다.'); return; }
    await api(`/api/cart/${it.ci_id}`, { method: 'PATCH', body: JSON.stringify({ quantity: Number(it.quantity) + 1 }) }); renderCart();
  }));
  root().querySelectorAll('[data-cart-del]').forEach((b) => b.addEventListener('click', async () => {
    const it = findItem(b.dataset.cartDel); if (!it) return;
    await api(`/api/cart/${it.ci_id}`, { method: 'DELETE' }); toast('장바구니에서 삭제했습니다.'); renderCart();
  }));
  root().querySelectorAll('[data-pay-radio]').forEach((r) => r.addEventListener('change', () => {
    if (!r.checked) return;
    selected = r.value;
    if (selected !== 'point') usePoints = 0;
    syncPay();
  }));
  $p('#oUsePoints')?.addEventListener('input', (e) => {
    let v = Math.floor(Number(e.target.value || 0));
    if (!Number.isFinite(v) || v < 0) v = 0;
    if (v > maxNonPoint) v = maxNonPoint;
    usePoints = v;
    updSummary();
  });
  $p('#oUsePoints')?.addEventListener('blur', (e) => { e.target.value = String(usePoints); });
  $p('#payUseMax')?.addEventListener('click', () => { usePoints = maxNonPoint; const inp = $p('#oUsePoints'); if (inp) inp.value = String(usePoints); updSummary(); });
  $p('#payUseZero')?.addEventListener('click', () => { usePoints = 0; const inp = $p('#oUsePoints'); if (inp) inp.value = '0'; updSummary(); });
  syncPay();

  $('#orderForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (pgMissing()) { toast('PG 키 연동 전 — 무통장 입금 또는 포인트 결제를 이용해 주세요.'); return; }
    if (!selected) { toast('결제수단을 선택해 주세요.'); return; }
    const payload = {
      mo_name: $('#oName').value.trim(),
      mo_contact: $('#oContact').value.trim(),
      mo_memo: $('#oMemo').value.trim(),
      payment_method: selected,
      use_points: isPointFull() ? total : usePoints,
    };
    if (selected === 'bank' || selected === 'vbank') {
      payload.cash_receipt = $('#oCashReceipt')?.value || '';
      payload.cash_receipt_no = $('#oCashReceiptNo')?.value.trim() || '';
    }
    try {
      const r = await api('/api/orders', { method: 'POST', body: JSON.stringify(payload) });
      toast(r.paid_now ? `포인트 결제가 완료되었습니다 (${r.order.order_no})` : `주문이 접수되었습니다 (${r.order.order_no})`);
      navigate(`/my-purchases?new=${r.order.mo_id}`);
    } catch (err) { toast(err.message); }
  });
}

async function renderMyPurchases(params) {
  if (!state.user) { navigate('/login'); return; }
  const d = await api('/api/my-purchases');
  const orders = d.orders || [];
  const newId = Number(params.get('new') || 0);
  const newOrder = orders.find((o) => Number(o.mo_id) === newId);
  const pending = orders.filter((o) => o.mo_status === 'pending');
  const others = orders.filter((o) => o.mo_status !== 'pending');
  const orderCard = (o) => {
    const pm = o.payment_method || 'bank';
    const statusCls = o.mo_status === 'pending' ? 'pill-warn' : (o.mo_status === 'paid' ? 'pill-ok' : '');
    const usedPts = Number(o.mo_points || 0);
    const payAmt = usedPts > 0 ? Number(o.mo_pay_amount || 0) : Number(o.mo_total || 0);
    const rows = (o.items || []).map((i) => `<li class="my-purchase-item">
      <span class="my-purchase-title">${esc(i.ap_title)} <small class="muted">× ${Number(i.quantity)} · ${mmFmt(i.ap_price)}</small></span>
      ${i.download_url ? `<a class="btn btn-accent" href="${esc(i.download_url)}" target="_blank" rel="noopener noreferrer">⬇ 다운로드</a>` : (o.mo_status === 'cancelled' ? '<span class="pill">취소됨</span>' : `<span class="pill pill-warn">${pm === 'bank' ? '입금 확인 후 열림' : '결제 확인 후 열림'}</span>`)}
    </li>`).join('');
    return `<div class="my-order-card" data-order-id="${o.mo_id}">
      <div class="my-order-head"><strong>${esc(o.order_no)}</strong><span class="pill ${statusCls}">${orderStatusLabel(o.mo_status, pm)}</span>${payMethodBadgeHtml(pm)}<small class="muted">${esc(String(o.created_at).slice(0, 16))}</small></div>
      <ul class="my-purchase-list">${rows}</ul>
      <div class="my-order-meta">주문 금액 <strong>${mmFmt(o.mo_total)}</strong>${usedPts > 0 ? ` · 사용 포인트 <strong>${usedPts.toLocaleString()} P</strong>` : ''} · 실결제 금액 <strong>${mmFmt(payAmt)}</strong>${o.cash_receipt_type ? ` · 현금영수증 ${esc(cashReceiptLabel(o.cash_receipt_type))}${o.cash_receipt_no ? ` (${esc(o.cash_receipt_no)})` : ''}` : ''}</div>
      <div class="my-order-foot">총 <strong>${mmFmt(payAmt)}</strong>${o.mo_status === 'pending' ? (pm === 'bank' ? ` · 입금 계좌: <strong>${esc(o.mo_bank_info || '관리자 계좌 설정 예정')}</strong>` : ` · ${esc(payMethodLabel(pm))} 결제 대기 (${esc(o.mo_bank_info || '')})`) : ''}${o.mo_status === 'paid' && o.paid_at ? ` · ${pm === 'point' ? '포인트 결제 완료' : '입금 확인'} ${esc(String(o.paid_at).slice(0, 16))}` : ''}${o.mo_status === 'cancelled' && usedPts > 0 ? ` · 사용 포인트 ${usedPts.toLocaleString()}P 자동 환급` : ''}</div>
    </div>`;
  };
  const newOrderPayAmt = newOrder ? (Number(newOrder.mo_points || 0) > 0 ? Number(newOrder.mo_pay_amount || 0) : Number(newOrder.mo_total || 0)) : 0;
  const isPointPaid = newOrder && newOrder.mo_status === 'paid' && (newOrder.payment_method === 'point');
  root().innerHTML = `<div class="panel market-page">
    ${marketTabsHtml('audio')}
    <div class="shop-head"><div><h1 class="shop-title">📥 내 다운로드함</h1><p class="shop-sub">주문 내역과 결제 확인 후 열리는 다운로드 링크를 확인합니다.</p></div><div class="mkt-head-btns"><a class="btn" href="/cart" data-link="/cart">🛒 장바구니</a><a class="btn" href="/audio-market" data-link="/audio-market">← 자작곡 마켓</a></div></div>
    ${newOrder ? `<div class="notice-box order-success"><strong>${isPointPaid ? '✅ 포인트 결제가 완료되었습니다' : '✅ 주문이 접수되었습니다'} — ${esc(newOrder.order_no)}</strong><br/>결제수단: <strong>${esc(payMethodLabel(newOrder.payment_method || 'bank'))}</strong> · 주문 ${mmFmt(newOrder.mo_total)}${Number(newOrder.mo_points || 0) > 0 ? ` · 사용 포인트 ${Number(newOrder.mo_points).toLocaleString()}P` : ''} · 실결제 <strong>${mmFmt(newOrderPayAmt)}</strong><br/>${newOrder.mo_status === 'pending' ? ((newOrder.payment_method || 'bank') === 'bank' ? `입금 계좌: <strong>${esc(newOrder.mo_bank_info || '관리자 계좌 설정 예정')}</strong><br/>입금 후 관리자가 <strong>입금 확인 완료</strong>를 누르면 이 주문의 다운로드 버튼이 바로 열립니다.` : `${esc(payMethodLabel(newOrder.payment_method))} 결제 대기 상태입니다. 결제가 확인되면 다운로드 버튼이 열립니다.`) : (isPointPaid ? '⭐ 포인트 전액 결제가 즉시 완료되어 다운로드가 바로 열렸습니다.' : '결제가 확인되어 다운로드가 열렸습니다.')}</div>` : ''}
    <h3>⏳ 결제 대기 주문 (${pending.length}건)</h3>
    ${pending.length ? pending.map(orderCard).join('') : '<p class="muted">결제 대기 중인 주문이 없습니다.</p>'}
    <h3 style="margin-top:18px;">✅ 결제 완료 · 구매 완료 (${others.length}건)</h3>
    ${others.length ? others.map(orderCard).join('') : '<p class="muted">완료된 주문이 없습니다.</p>'}
  </div>`;
}

// ---------- 📣 홍보 슬롯 예약 (/promote) ------------------------------------

async function renderPromote(params) {
  const mineP = state.user ? api('/api/promote/mine').catch(() => ({ requests: [] })) : Promise.resolve({ requests: [] });
  const [d, mine] = await Promise.all([api('/api/promote/slots'), mineP]);
  const slots = d.slots || [];
  const pp = d.payments || {};
  const pmMethods = (pp.methods || []).filter((m) => m.enabled && m.key !== 'point');
  const hasBank = pmMethods.some((m) => m.key === 'bank');
  let selPm = hasBank ? 'bank' : ((pmMethods.find((m) => m.available && !m.requires_pg) || pmMethods.find((m) => m.available) || pmMethods[0] || {}).key || '');
  const selSlot = params.get('slot') || slots[0]?.id || 'main_banner';
  const today = kstTodayStr();
  root().innerHTML = `<div class="panel market-page">
    ${marketTabsHtml('promote')}
    <div class="shop-head"><div><h1 class="shop-title">📣 인디 아티스트 · 신곡 홍보 슬롯 예약</h1><p class="shop-sub">OMP 방문자에게 신곡과 채널을 소개하는 유료 홍보 슬롯입니다. 신청 접수 → 관리자 확인·승인 → 지정한 시작일부터 노출됩니다.</p></div><span class="pill">유료 홍보</span></div>
    <div class="promo-grid">${slots.map((s) => `<article class="promo-card ${s.id === selSlot ? 'selected' : ''}" data-promo-slot="${esc(s.id)}">
      <div class="promo-icon" aria-hidden="true">${esc(s.icon)}</div>
      <h3 class="promo-name">${esc(s.name)}</h3>
      <div class="promo-price">${mmFmt(s.price)} <small>/ ${Number(s.days)}일</small></div>
      <p class="promo-desc">${esc(s.desc)}</p>
      <button type="button" class="btn btn-accent" data-pick-slot="${esc(s.id)}">이 슬롯 신청하기</button>
    </article>`).join('')}</div>
    <section class="story-box" id="promoFormBox">
      <h3>📝 예약 신청서</h3>
      ${!state.user ? `<div class="notice-box">로그인 후 홍보 슬롯을 신청할 수 있습니다. <a class="btn btn-accent" href="/login" data-link="/login">로그인</a></div>` : ''}
      <form id="promoForm" class="stack-form" style="max-width:680px;">
        <label>홍보 상품 <select id="pSlot" ${state.user ? '' : 'disabled'}>${slots.map((s) => `<option value="${esc(s.id)}" ${s.id === selSlot ? 'selected' : ''}>${esc(s.icon)} ${esc(s.name)} — ${mmFmt(s.price)} / ${Number(s.days)}일</option>`).join('')}</select></label>
        <div class="two-col">
          <label>곡 · 아티스트명 * <input id="pTitle" required maxlength="80" placeholder="예: 신곡 '첫 눈' — 홍길동" ${state.user ? '' : 'disabled'}/></label>
          <label>희망 시작일 * <input id="pStart" type="date" required value="${today}" min="${today}" ${state.user ? '' : 'disabled'}/></label>
        </div>
        <label>곡 / 채널 URL <input id="pUrl" type="url" maxlength="300" placeholder="https://youtu.be/... 또는 채널 링크" ${state.user ? '' : 'disabled'}/></label>
        <label>홍보 문구 * <textarea id="pCopy" required rows="4" maxlength="600" placeholder="배너·공지 띠·매거진 글에 들어갈 홍보 문구를 적어 주세요." ${state.user ? '' : 'disabled'}></textarea></label>
        <label>연락처 * <input id="pContact" required maxlength="80" value="${esc(state.user?.mb_email || '')}" placeholder="전화번호 또는 이메일" ${state.user ? '' : 'disabled'}/></label>
        <div class="pay-promo-box">
          <h4>💳 결제수단 선택</h4>
          <p class="adm-note" style="margin-bottom:8px;">홍보 슬롯 결제에 사용할 결제수단을 선택하세요. <strong>포인트 결제</strong>는 자작곡 마켓 주문서(/cart)에서 사용할 수 있습니다.</p>
          <div id="promoPayMethods" class="pay-methods pay-methods-compact" role="radiogroup" aria-label="홍보 결제수단">${payCardsHtml(pmMethods, selPm, 'promoPay')}</div>
          <div id="promoPayNote" class="pay-note" hidden></div>
        </div>
        <div class="form-actions"><button type="submit" class="btn btn-accent" id="promoSubmitBtn" ${state.user ? '' : 'disabled'}>홍보 슬롯 예약 신청</button></div>
      </form>
      <p class="adm-note">※ 신청 접수 후 관리자가 확인·승인하면 상단 공지 띠 · 메인 롤링 배너 · 매거진 추천 글에 자동으로 연결됩니다. 결제·입금 안내는 승인 시 선택하신 결제수단으로 함께 전달됩니다.</p>
    </section>
    ${state.user ? `<section class="story-box"><h3>📋 내 홍보 신청 내역 (${(mine.requests || []).length}건)</h3>${(mine.requests || []).length ? `<div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>상품</th><th>제목</th><th>희망 시작일</th><th>금액</th><th>결제수단</th><th>상태</th><th>신청일</th></tr></thead><tbody>${mine.requests.map((r) => `<tr><td>${r.pr_id}</td><td>${esc(PROMO_SLOT_NAME[r.pr_slot] || r.pr_slot)}</td><td>${esc(r.pr_title)}</td><td>${esc(r.pr_start_date)}</td><td>${mmFmt(r.pr_price)}</td><td>${r.pr_payment_method ? payMethodBadgeHtml(r.pr_payment_method) : '—'}</td><td><span class="pill ${r.pr_status === 'pending' ? 'pill-warn' : (r.pr_status === 'approved' ? 'pill-ok' : '')}">${promoStatusLabel(r.pr_status)}</span>${r.admin_memo ? `<br/><small class="muted">${esc(r.admin_memo)}</small>` : ''}</td><td>${esc(String(r.created_at).slice(0, 10))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">아직 신청한 홍보 슬롯이 없습니다.</p>'}</section>` : ''}
  </div>`;
  root().querySelectorAll('[data-pick-slot]').forEach((b) => b.addEventListener('click', () => {
    const slot = b.dataset.pickSlot;
    const sel = $('#pSlot');
    if (sel) sel.value = slot;
    root().querySelectorAll('.promo-card').forEach((c) => c.classList.toggle('selected', c.dataset.promoSlot === slot));
    $('#promoFormBox')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (!state.user) toast('로그인 후 신청할 수 있습니다.');
  }));
  const promoPaySync = () => {
    root().querySelectorAll('#promoPayMethods [data-pay-card]').forEach((c) => c.classList.toggle('selected', c.dataset.payCard === selPm));
    const m = pmMethods.find((x) => x.key === selPm) || null;
    const note = $('#promoPayNote');
    if (note) {
      const bad = Boolean(m && m.requires_pg && !m.pg_ready);
      if (bad) {
        note.hidden = false; note.classList.remove('hidden');
        note.innerHTML = `<strong>⚠️ ${esc(m.label)} — PG 키 연동 전</strong> — 무통장 입금 또는 포인트 결제를 이용해 주세요. ${hasBank && selPm !== 'bank' ? '<button type="button" class="btn btn-accent" id="promoFallbackBank">🏦 무통장 입금으로 전환</button>' : ''}`;
        $('#promoFallbackBank')?.addEventListener('click', () => { selPm = 'bank'; const r = root().querySelector('#promoPayMethods [data-pay-radio="bank"]'); if (r) r.checked = true; promoPaySync(); });
      } else { note.hidden = true; note.classList.add('hidden'); note.innerHTML = ''; }
      const btn = $('#promoSubmitBtn');
      if (btn) btn.disabled = bad || !selPm || !state.user;
    }
  };
  root().querySelectorAll('#promoPayMethods [data-pay-radio]').forEach((r) => r.addEventListener('change', () => { if (r.checked) { selPm = r.value; promoPaySync(); } }));
  promoPaySync();
  $('#promoForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.user) { toast('로그인이 필요합니다.'); navigate('/login'); return; }
    try {
      const r = await api('/api/promote/requests', { method: 'POST', body: JSON.stringify({ pr_slot: $('#pSlot').value, pr_title: $('#pTitle').value.trim(), pr_url: $('#pUrl').value.trim(), pr_start_date: $('#pStart').value, pr_copy: $('#pCopy').value.trim(), pr_contact: $('#pContact').value.trim(), payment_method: selPm }) });
      toast(`홍보 슬롯 신청이 접수되었습니다 (${mmFmt(r.pr_price)})`);
      renderPromote(new URLSearchParams(`slot=${r.slot}`));
    } catch (err) { toast(err.message); }
  });
}

// ---------- 🏠 홈 메인 롤링 배너 (승인된 홍보 슬롯) --------------------------

function mainBannerHtml(list) {
  if (!list || !list.length) return '';
  const slides = list.map((b, i) => {
    const isExt = /^https?:/.test(b.bn_link || '');
    const link = b.bn_link ? `<a class="btn btn-accent main-banner-btn" href="${esc(b.bn_link)}" ${isExt ? 'target="_blank" rel="noopener noreferrer"' : `data-link="${esc(b.bn_link)}"`}>${esc(b.bn_link_label || '자세히 보기')} →</a>` : '';
    return `<div class="main-banner-slide ${i === 0 ? 'active' : ''}" data-banner-slide="${i}">
      <div class="main-banner-text"><span class="main-banner-badge">📣 홍보</span><strong class="main-banner-title">${esc(b.bn_title || '')}</strong><span class="main-banner-desc">${esc(String(b.bn_content || '').replace(/\n/g, ' '))}</span>${link}</div>
    </div>`;
  }).join('');
  const dots = list.length > 1 ? `<div class="main-banner-dots">${list.map((_, i) => `<button type="button" class="main-banner-dot ${i === 0 ? 'active' : ''}" data-banner-dot="${i}" aria-label="홍보 배너 ${i + 1}"></button>`).join('')}</div>` : '';
  return `<section class="main-banner" aria-label="OMP 홍보 배너"><div class="main-banner-track">${slides}</div>${dots}</section>`;
}
function initMainBanner(count) {
  if (state.mainBannerTimer) { clearInterval(state.mainBannerTimer); state.mainBannerTimer = null; }
  if (!count || count < 2) return;
  let idx = 0;
  const show = (n) => {
    idx = (n + count) % count;
    document.querySelectorAll('[data-banner-slide]').forEach((el) => el.classList.toggle('active', Number(el.dataset.bannerSlide) === idx));
    document.querySelectorAll('[data-banner-dot]').forEach((el) => el.classList.toggle('active', Number(el.dataset.bannerDot) === idx));
  };
  document.querySelectorAll('[data-banner-dot]').forEach((el) => el.addEventListener('click', () => show(Number(el.dataset.bannerDot))));
  state.mainBannerTimer = setInterval(() => { if (!document.querySelector('[data-banner-slide]')) { clearInterval(state.mainBannerTimer); state.mainBannerTimer = null; return; } show(idx + 1); }, 5000);
}

// =====================================================================
// 관리자 v5.2 — 마켓 3탭 (중고 매물 관리 · 주문/입금 확인 · 홍보 신청 관리)
// =====================================================================

async function renderAdminMarket(main, params) {
  const d = await api('/api/admin/market');
  const mi = d.market_items || [];
  const ap = d.audio_items || [];
  const reps = d.audio_reports || [];
  main.innerHTML = `<h2>중고 매물 관리 · 자작곡 마켓</h2>
    <p class="adm-note">숨김·삭제·상태 변경과 [예시] 매물 일괄 정리를 한 화면에서 처리합니다. 자작곡 신고 내역도 아래에 표시됩니다(처리 완료/기각은 보안 탭).</p>
    <h3>🎸 중고 직거래 매물 (${mi.length}건) <button type="button" class="btn btn-danger" id="purgeMktExamples" ${mi.some((x) => Number(x.is_example)) ? '' : 'disabled'}>🧹 [예시] 매물 일괄 삭제</button></h3>
    <div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>제목</th><th>카테고리</th><th>가격</th><th>지역</th><th>상태</th><th>판매자</th><th>예시</th><th>노출</th><th>관리</th></tr></thead><tbody>${mi.map((x) => `<tr>
      <td>${x.mi_id}</td>
      <td>${Number(x.is_hidden) ? '<span class="pill pill-warn">숨김</span> ' : ''}<a href="/market/${x.mi_id}" data-link="/market/${x.mi_id}">${esc(x.mi_title)}</a></td>
      <td>${esc(MARKET_CAT_LABELS[x.mi_category] || x.mi_category)}</td>
      <td>${mmFmt(x.mi_price)}</td>
      <td>${esc(x.mi_region || '')}</td>
      <td><select data-adm-mst="${x.mi_id}">${MARKET_STS.map((s) => `<option value="${s.key}" ${x.mi_status === s.key ? 'selected' : ''}>${s.label}</option>`).join('')}</select></td>
      <td>${esc(x.seller_nick || x.mb_id)}</td>
      <td>${Number(x.is_example) ? '예시' : ''}</td>
      <td>${Number(x.is_hidden) ? '숨김' : '노출'}</td>
      <td><button type="button" class="btn" data-adm-mhide="${x.mi_id}" data-val="${Number(x.is_hidden) ? 0 : 1}">${Number(x.is_hidden) ? '노출로' : '숨김'}</button> <button type="button" class="btn btn-accent" data-adm-msave="${x.mi_id}">상태 저장</button> <button type="button" class="btn btn-danger" data-adm-mdel="${x.mi_id}">삭제</button></td></tr>`).join('') || '<tr><td colspan="10" class="muted">등록된 매물이 없습니다.</td></tr>'}</tbody></table></div>
    <h3 style="margin-top:20px;">🎵 자작곡/BGM 마켓 상품 (${ap.length}건) <button type="button" class="btn btn-danger" id="purgeAudioExamples" ${ap.some((x) => Number(x.is_example)) ? '' : 'disabled'}>🧹 [예시] 상품 일괄 삭제</button></h3>
    <div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>제목</th><th>장르</th><th>가격</th><th>라이선스</th><th>저작권확인</th><th>판매자</th><th>노출</th><th>관리</th></tr></thead><tbody>${ap.map((x) => `<tr>
      <td>${x.ap_id}</td>
      <td>${Number(x.is_hidden) ? '<span class="pill pill-warn">숨김</span> ' : ''}<a href="/audio-market/${x.ap_id}" data-link="/audio-market/${x.ap_id}">${esc(x.ap_title)}</a>${Number(x.is_example) ? ' <span class="pill">예시</span>' : ''}</td>
      <td>${esc(x.ap_genre || '')}</td><td>${mmFmt(x.ap_price)}</td><td>${esc(AUDIO_LIC_LABELS[x.ap_license] || x.ap_license)}</td>
      <td>${Number(x.copyright_confirmed) ? '✅' : '—'}</td><td>${esc(x.seller_nick || x.mb_id)}</td><td>${Number(x.is_hidden) ? '숨김' : '노출'}</td>
      <td><button type="button" class="btn" data-adm-ahide="${x.ap_id}" data-val="${Number(x.is_hidden) ? 0 : 1}">${Number(x.is_hidden) ? '노출로' : '숨김'}</button> <button type="button" class="btn btn-danger" data-adm-adel="${x.ap_id}">삭제</button></td></tr>`).join('') || '<tr><td colspan="9" class="muted">등록된 자작곡 상품이 없습니다.</td></tr>'}</tbody></table></div>
    <h3 style="margin-top:20px;">🚨 자작곡 신고 접수 (${reps.length}건)</h3>
    <div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>상품</th><th>사유</th><th>신고자</th><th>상태</th><th>일시</th></tr></thead><tbody>${reps.map((r) => `<tr><td>${r.rp_id}</td><td><a href="/audio-market/${r.target_id}" data-link="/audio-market/${r.target_id}">${esc(r.target_label || ('#' + r.target_id))}</a></td><td>${esc(r.reason)}${r.detail ? `<br/><small class="muted">${esc(r.detail)}</small>` : ''}</td><td>${esc(r.reporter_nick || r.reporter_id)}</td><td><span class="pill ${r.status === 'pending' ? 'pill-warn' : ''}">${esc(r.status)}</span></td><td>${esc(String(r.created_at).slice(0, 16))}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">자작곡 신고 접수 없음</td></tr>'}</tbody></table></div>`;
  const rerender = () => renderAdmin(new URLSearchParams('tab=market'));
  $('#purgeMktExamples').addEventListener('click', async () => {
    if (!confirm('[예시] 중고 매물을 한 번에 삭제할까요?')) return;
    try { const r = await api('/api/admin/market/purge-examples', { method: 'POST', body: JSON.stringify({ target: 'market' }) }); toast(`예시 매물 ${r.market_deleted}건 삭제`); rerender(); } catch (err) { toast(err.message); }
  });
  $('#purgeAudioExamples').addEventListener('click', async () => {
    if (!confirm('[예시] 자작곡 상품을 한 번에 삭제할까요?')) return;
    try { const r = await api('/api/admin/market/purge-examples', { method: 'POST', body: JSON.stringify({ target: 'audio' }) }); toast(`예시 상품 ${r.audio_deleted}건 삭제`); rerender(); } catch (err) { toast(err.message); }
  });
  main.querySelectorAll('[data-adm-mhide]').forEach((b) => b.addEventListener('click', async () => {
    try { await api(`/api/admin/market/${b.dataset.admMhide}`, { method: 'PATCH', body: JSON.stringify({ is_hidden: Number(b.dataset.val) }) }); toast(Number(b.dataset.val) ? '숨김 처리했습니다.' : '노출로 바꿨습니다.'); rerender(); } catch (err) { toast(err.message); }
  }));
  main.querySelectorAll('[data-adm-msave]').forEach((b) => b.addEventListener('click', async () => {
    const id = b.dataset.admMsave;
    const sel = main.querySelector(`[data-adm-mst="${CSS.escape(id)}"]`);
    try { await api(`/api/admin/market/${id}`, { method: 'PATCH', body: JSON.stringify({ mi_status: sel.value }) }); toast('매물 상태 저장 완료'); rerender(); } catch (err) { toast(err.message); }
  }));
  main.querySelectorAll('[data-adm-mdel]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('이 매물을 삭제할까요?')) return;
    try { await api(`/api/admin/market/${b.dataset.admMdel}`, { method: 'DELETE' }); toast('삭제했습니다.'); rerender(); } catch (err) { toast(err.message); }
  }));
  main.querySelectorAll('[data-adm-ahide]').forEach((b) => b.addEventListener('click', async () => {
    try { await api(`/api/admin/audio/${b.dataset.admAhide}`, { method: 'PATCH', body: JSON.stringify({ is_hidden: Number(b.dataset.val) }) }); toast(Number(b.dataset.val) ? '숨김 처리했습니다.' : '노출로 바꿨습니다.'); rerender(); } catch (err) { toast(err.message); }
  }));
  main.querySelectorAll('[data-adm-adel]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('이 자작곡 상품을 삭제할까요?')) return;
    try { await api(`/api/admin/audio/${b.dataset.admAdel}`, { method: 'DELETE' }); toast('삭제했습니다.'); rerender(); } catch (err) { toast(err.message); }
  }));
}

async function renderAdminOrders(main) {
  const d = await api('/api/admin/orders');
  const orders = d.orders || [];
  const bank = d.bank || {};
  const ps = d.payment_settings || { methods: [], point: {}, pg: {} };
  const methods = ps.methods || [];
  const pgToss = (ps.pg && ps.pg.toss) || { configured: Boolean(d.toss_configured), label: '토스페이먼츠' };
  const pgPortone = (ps.pg && ps.pg.portone) || { configured: Boolean(d.portone_configured), label: '포트원 (PortOne)' };
  const pgBadge = (m) => (m.requires_pg
    ? (m.pg_ready ? `<span class="pill pill-ok" data-pg-badge="${esc(m.key)}">PG 연동 완료</span>` : `<span class="pill pill-warn" data-pg-badge="${esc(m.key)}">PG 키 연동 전</span>`)
    : `<span class="pill pill-ok" data-pg-badge="${esc(m.key)}">즉시 사용 가능</span>`);
  const orderRows = orders.map((o) => {
    const pm = o.payment_method || 'bank';
    const usedPts = Number(o.mo_points || 0);
    const payAmt = usedPts > 0 ? Number(o.mo_pay_amount || 0) : Number(o.mo_total || 0);
    const cr = o.cash_receipt_type
      ? `${esc(o.cash_receipt_label || cashReceiptLabel(o.cash_receipt_type))}${o.cash_receipt_no ? `<br/><small class="muted">${esc(o.cash_receipt_no)}</small>` : ''}`
      : '<span class="muted">미신청</span>';
    return `<tr data-order-row="${o.mo_id}">
      <td>${o.mo_id}</td>
      <td><strong>${esc(o.order_no)}</strong>${o.mo_memo ? `<br/><small class="muted">${esc(o.mo_memo)}</small>` : ''}</td>
      <td>${esc(o.mb_nick || o.mb_id)} <small class="muted">@${esc(o.mb_id)}</small><br/><small class="muted">${esc(o.mo_name)}</small></td>
      <td>${esc(o.mo_contact)}</td>
      <td>${(o.items || []).map((i) => `${esc(i.ap_title)} × ${Number(i.quantity)}`).join('<br/>')}</td>
      <td data-label="결제수단">${payMethodBadgeHtml(pm)}${pm === 'bank' || pm === 'point' ? '' : `<br/><small class="muted">${esc(o.mo_bank_info || '')}</small>`}</td>
      <td data-label="주문금액">${mmFmt(o.mo_total)}</td>
      <td data-label="사용 포인트">${usedPts > 0 ? `<strong>${usedPts.toLocaleString()} P</strong>` : '<span class="muted">—</span>'}</td>
      <td data-label="실결제 금액"><strong>${mmFmt(payAmt)}</strong></td>
      <td data-label="현금영수증">${cr}</td>
      <td><span class="pill ${o.mo_status === 'pending' ? 'pill-warn' : (o.mo_status === 'paid' ? 'pill-ok' : '')}">${orderStatusLabel(o.mo_status, pm)}</span></td>
      <td>${esc(String(o.created_at).slice(0, 16))}${o.paid_at ? `<br/><small class="muted">${pm === 'point' ? '결제완료' : '입금확인'} ${esc(String(o.paid_at).slice(0, 16))} (${esc(o.paid_by || '')})</small>` : ''}</td>
      <td>${o.mo_status === 'pending' ? `<button type="button" class="btn btn-accent" data-adm-paid="${o.mo_id}">입금 확인 완료</button> <button type="button" class="btn" data-adm-ocancel="${o.mo_id}">취소</button>` : ''}${o.mo_status === 'paid' ? `<button type="button" class="btn" data-adm-opending="${o.mo_id}">확인 취소</button>${usedPts > 0 ? ` <button type="button" class="btn btn-danger" data-adm-ocancel="${o.mo_id}">취소 · 포인트 환급</button>` : ''}` : ''}${o.mo_status === 'cancelled' ? `<button type="button" class="btn" data-adm-opending="${o.mo_id}">대기로</button>` : ''}</td></tr>`;
  }).join('');
  main.innerHTML = `<h2>주문 · 결제 관리</h2>
    <section class="story-box pay-settings-box">
      <h3>💳 결제수단 7종 · 포인트 결제 설정</h3>
      <p class="adm-note">결제수단별 ON/OFF와 포인트 결제 한도를 설정합니다. PG 연동 상태는 <strong>연동 여부만</strong> 표시하며 시크릿 키 값은 절대 노출하지 않습니다.</p>
      <div class="pg-status-row">
        <span class="pill ${pgToss.configured ? 'pill-ok' : 'pill-warn'}" data-pg-status="toss">${pgToss.configured ? '✅ 연동됨' : '⚪ 미연동'} · ${esc(pgToss.label)} <code>TOSS_CLIENT_KEY</code></span>
        <span class="pill ${pgPortone.configured ? 'pill-ok' : 'pill-warn'}" data-pg-status="portone">${pgPortone.configured ? '✅ 연동됨' : '⚪ 미연동'} · ${esc(pgPortone.label)} <code>PORTONE_STORE_ID</code></span>
      </div>
      <form id="paySettingsForm" class="stack-form" style="max-width:960px;">
        <div class="pay-admin-grid">${methods.map((m) => `<label class="pay-admin-row ${m.enabled ? 'on' : ''}" data-pay-admin="${esc(m.key)}" style="--pm-color:${esc(m.color || '#64748b')};--pm-text:${esc(m.color_text || '#ffffff')}">
          <span class="pay-card-icon" aria-hidden="true">${esc(m.icon)}</span>
          <span class="pay-admin-info"><strong>${esc(m.label)}</strong><small>${esc(m.desc || '')}</small></span>
          <span class="pay-admin-badge">${pgBadge(m)}</span>
          <span class="pay-switch"><input type="checkbox" data-pm-toggle="${esc(m.key)}" ${m.enabled ? 'checked' : ''}/><span class="pay-switch-label">${m.enabled ? 'ON' : 'OFF'}</span></span>
        </label>`).join('')}</div>
        <div class="pay-admin-point">
          <h4>⭐ OMP 포인트 결제 설정</h4>
          <div class="two-col">
            <label>최소 사용 포인트 (P) <input id="ptMin" type="number" min="0" max="1000000" step="100" value="${Number(ps.point && ps.point.min !== undefined ? ps.point.min : 100)}"/></label>
            <label>최대 할인 비율 (%) <input id="ptMaxRatio" type="number" min="1" max="100" step="1" value="${Number(ps.point && ps.point.max_ratio !== undefined ? ps.point.max_ratio : 100)}"/></label>
          </div>
          <p class="adm-note" style="margin:0;">1P = 1원 · 포인트 결제 ON/OFF는 위 <strong>⭐ OMP 포인트</strong> 토글입니다. 전액 포인트 결제는 즉시 결제 완료·다운로드 오픈, 주문 취소 시 포인트 자동 환급 + 포인트 로그 기록.</p>
        </div>
        <div class="form-actions"><button class="btn btn-accent" type="submit" id="paySettingsSave">결제 설정 저장</button></div>
      </form>
    </section>
    <section class="story-box"><h3>🏦 무통장 입금 계좌 설정</h3>
      <p class="adm-note">무통장 입금 주문에서 구매자에게 안내되는 입금 계좌입니다. 비어 있으면 “관리자 계좌 설정 예정”으로 안내됩니다.</p>
      <form id="bankForm" class="stack-form" style="max-width:700px;">
        <div class="two-col"><label>은행 <input id="bkName" value="${esc(bank.bank_name || '')}" placeholder="예: 국민은행"/></label><label>계좌번호 <input id="bkAcct" value="${esc(bank.bank_account || '')}" placeholder="예: 123-45-6789-012"/></label></div>
        <label>예금주 <input id="bkHolder" value="${esc(bank.bank_holder || '')}" placeholder="예: OMP 운영팀"/></label>
        <div class="form-actions"><button class="btn btn-accent" type="submit">입금 계좌 저장</button></div>
      </form>
    </section>
    <h3>주문 목록 (${orders.length}건)</h3>
    <p class="adm-note">무통장 입금 주문은 <strong>입금 확인 완료</strong>를 누르면 구매자 /my-purchases(내 다운로드함)의 다운로드 링크가 즉시 열립니다. 포인트 전액 결제 주문은 자동으로 결제 완료 처리되며, <strong>취소</strong> 시 사용 포인트가 자동 환급됩니다.</p>
    <div class="table-scroll"><table class="data-table orders-table"><thead><tr><th>#</th><th>주문번호</th><th>주문자</th><th>연락처</th><th>상품</th><th>결제수단</th><th>주문금액</th><th>사용 포인트</th><th>실결제 금액</th><th>현금영수증</th><th>상태</th><th>일시 / 결제확인</th><th>관리</th></tr></thead><tbody>${orderRows || '<tr><td colspan="13" class="muted">주문이 없습니다.</td></tr>'}</tbody></table></div>`;
  const rerender = () => renderAdmin(new URLSearchParams('tab=orders'));
  $('#paySettingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pm = {};
    main.querySelectorAll('[data-pm-toggle]').forEach((c) => { pm[c.dataset.pmToggle] = c.checked; });
    try {
      await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify({ payment_methods: JSON.stringify(pm), point_min: Number($('#ptMin').value || 0), point_max_ratio: Number($('#ptMaxRatio').value || 100) }) });
      toast('결제 설정을 저장했습니다.'); rerender();
    } catch (err) { toast(err.message); }
  });
  main.querySelectorAll('[data-pm-toggle]').forEach((c) => c.addEventListener('change', () => {
    const lbl = c.parentElement.querySelector('.pay-switch-label');
    if (lbl) lbl.textContent = c.checked ? 'ON' : 'OFF';
    const row = c.closest('.pay-admin-row');
    if (row) row.classList.toggle('on', c.checked);
  }));
  $('#bankForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify({ bank_name: $('#bkName').value.trim(), bank_account: $('#bkAcct').value.trim(), bank_holder: $('#bkHolder').value.trim() }) });
      toast('입금 계좌를 저장했습니다.'); rerender();
    } catch (err) { toast(err.message); }
  });
  const setStatus = async (id, status, msg) => {
    try {
      const r = await api(`/api/admin/orders/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      toast(Number(r.refunded_points) > 0 ? `${msg} · 포인트 ${Number(r.refunded_points).toLocaleString()}P 환급 완료` : msg);
      rerender();
    } catch (err) { toast(err.message); }
  };
  main.querySelectorAll('[data-adm-paid]').forEach((b) => b.addEventListener('click', () => setStatus(b.dataset.admPaid, 'paid', '입금 확인 완료 — 구매자 다운로드가 열렸습니다.')));
  main.querySelectorAll('[data-adm-ocancel]').forEach((b) => b.addEventListener('click', () => { if (confirm('이 주문을 취소할까요? 사용한 포인트는 자동 환급됩니다.')) setStatus(b.dataset.admOcancel, 'cancelled', '주문을 취소했습니다.'); }));
  main.querySelectorAll('[data-adm-opending]').forEach((b) => b.addEventListener('click', () => setStatus(b.dataset.admOpending, 'pending', '대기 상태로 되돌렸습니다.')));
}

async function renderAdminPromote(main) {
  const d = await api('/api/admin/promote');
  const reqs = d.requests || [];
  const slots = d.slots || [];
  main.innerHTML = `<h2>홍보 신청 관리</h2>
    <section class="story-box"><h3>💰 홍보 상품 가격 · 기간 설정</h3>
      <p class="adm-note">가격(원)과 노출 기간(일)을 바꾸면 /promote 페이지와 신규 신청 금액에 즉시 반영됩니다.</p>
      <form id="promoSlotsForm" class="stack-form" style="max-width:900px;">
        <div class="table-scroll"><table class="data-table"><thead><tr><th>상품</th><th>가격(원)</th><th>기간(일)</th><th>설명</th></tr></thead><tbody>${slots.map((s) => `<tr><td><strong>${esc(s.icon)} ${esc(s.name)}</strong><br/><small class="muted">${esc(s.id)}</small></td><td><input type="number" min="0" step="1000" style="width:110px" data-slot-price="${esc(s.id)}" value="${Number(s.price)}"/></td><td><input type="number" min="1" max="90" style="width:70px" data-slot-days="${esc(s.id)}" value="${Number(s.days)}"/></td><td><small class="muted">${esc(s.desc)}</small></td></tr>`).join('')}</tbody></table></div>
        <button class="btn btn-accent" type="submit">홍보 상품 가격 저장</button>
      </form>
    </section>
    <h3>홍보 신청 목록 (${reqs.length}건)</h3>
    <p class="adm-note">승인하면 슬롯에 따라 <strong>상단 공지 띠 배너 · 홈 메인 롤링 배너 · 매거진 추천 글</strong>이 지정 시작일부터 자동 등록됩니다. 반려·승인 취소 시 연결된 배너는 OFF, 매거진 글은 숨김 처리됩니다.</p>
    <div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>상품</th><th>곡·아티스트 / URL</th><th>홍보 문구</th><th>희망 시작일</th><th>연락처</th><th>신청자</th><th>결제수단</th><th>금액</th><th>상태</th><th>관리</th></tr></thead><tbody>${reqs.map((r) => `<tr>
      <td>${r.pr_id}</td><td>${esc(PROMO_SLOT_NAME[r.pr_slot] || r.pr_slot)}</td>
      <td><strong>${esc(r.pr_title)}</strong>${r.pr_url ? `<br/><small><a href="${esc(r.pr_url)}" target="_blank" rel="noopener noreferrer">${esc(r.pr_url.slice(0, 60))}</a></small>` : ''}</td>
      <td style="max-width:220px;"><small>${esc(r.pr_copy)}</small></td>
      <td>${esc(r.pr_start_date)}</td><td>${esc(r.pr_contact)}</td><td>${esc(r.mb_nick || r.mb_id)}</td><td>${r.pr_payment_method ? payMethodBadgeHtml(r.pr_payment_method) : '—'}</td><td>${mmFmt(r.pr_price)}</td>
      <td><span class="pill ${r.pr_status === 'pending' ? 'pill-warn' : (r.pr_status === 'approved' ? 'pill-ok' : '')}">${promoStatusLabel(r.pr_status)}</span>${r.pr_linked_type ? `<br/><small class="muted">연결: ${esc(r.pr_linked_type)} #${r.pr_linked_id}</small>` : ''}</td>
      <td><input style="width:120px" data-promo-memo="${r.pr_id}" value="${esc(r.admin_memo || '')}" placeholder="관리 메모"/>${r.pr_status !== 'approved' ? ` <button type="button" class="btn btn-accent" data-promo-set="${r.pr_id}" data-val="approved">승인</button>` : ''}${r.pr_status !== 'rejected' ? ` <button type="button" class="btn" data-promo-set="${r.pr_id}" data-val="rejected">반려</button>` : ''}${r.pr_status === 'approved' ? ` <button type="button" class="btn" data-promo-set="${r.pr_id}" data-val="pending">승인 취소</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="11" class="muted">홍보 신청이 없습니다.</td></tr>'}</tbody></table></div>`;
  const rerender = () => renderAdmin(new URLSearchParams('tab=promote'));
  $('#promoSlotsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const arr = slots.map((s) => ({
      id: s.id,
      price: Number(main.querySelector(`[data-slot-price="${CSS.escape(s.id)}"]`).value || 0),
      days: Number(main.querySelector(`[data-slot-days="${CSS.escape(s.id)}"]`).value || s.days),
    }));
    try {
      await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify({ promote_slots: JSON.stringify(arr) }) });
      toast('홍보 상품 가격·기간을 저장했습니다.'); rerender();
    } catch (err) { toast(err.message); }
  });
  main.querySelectorAll('[data-promo-set]').forEach((b) => b.addEventListener('click', async () => {
    const id = b.dataset.promoSet;
    const val = b.dataset.val;
    const memo = main.querySelector(`[data-promo-memo="${CSS.escape(id)}"]`)?.value || '';
    try {
      const r = await api(`/api/admin/promote/${id}`, { method: 'PATCH', body: JSON.stringify({ status: val, admin_memo: memo }) });
      const msg = val === 'approved'
        ? (r.linked_type === 'banner' ? '승인 완료 — 배너에 자동 연결되었습니다.' : (r.linked_type === 'post' ? '승인 완료 — 매거진 추천 글이 발행되었습니다.' : '승인 완료'))
        : (val === 'rejected' ? '반려 처리했습니다. 연결된 배너/글은 숨김 처리됩니다.' : '승인을 취소했습니다.');
      toast(msg); rerender();
    } catch (err) { toast(err.message); }
  }));
}
