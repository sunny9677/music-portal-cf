/* 뮤직 포털 v3.1 SPA 클라이언트 (Zero-dependency) */
const MUSIC_CATEGORIES = [
  '가요·K-POP', '팝', '록', 'R&B·힙합', '일렉트로닉·디스코',
  '댄스스포츠', '왈츠', '룸바', '지터벅', '트로트',
  '재즈·클래식', 'OST·뉴에이지', '곡 이야기·감상 포인트',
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
  ko: { home: '홈', charts: '차트관', artists: '아티스트', eras: '시대관', magazine: '매거진', discover: '발견' },
  en: { home: 'Home', charts: 'Charts', artists: 'Artists', eras: 'Eras', magazine: 'Magazine', discover: 'Discover' },
};

const state = {
  user: null,
  lang: 'ko',
  settings: {},
  rankTab: 'top10',
  adminTab: 'dashboard',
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
  await loadRadioQueue();
  if (trackToPlay && validYtId(trackToPlay.wr_youtube_id)) {
    state.radio.queues.mixes = [trackToPlay, ...state.radio.queues.mixes.filter((x) => x.wr_id !== trackToPlay.wr_id)];
    playRadioTrack(0, 'mixes');
  } else if (state.radio.current && validYtId(state.radio.current.wr_youtube_id)) {
    // 닫았던 라디오를 다시 열면 듣던 곡부터 다시 재생
    const list = state.radio.queues[state.radio.qTab] || [];
    const idx = list.findIndex((t) => t.wr_id === state.radio.current.wr_id);
    if (idx >= 0) playRadioTrack(idx);
    else if (state.radio.queues.chart_top.length) playRadioTrack(0, 'chart_top');
    else radioPlayVideo(state.radio.current.wr_youtube_id);
  } else if (state.radio.queues.chart_top.length) {
    playRadioTrack(0, 'chart_top');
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
    const timer = setTimeout(() => done(Boolean(window.YT && window.YT.Player)), 12000);
    function done(ok) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (poll) clearInterval(poll);
      if (ok) resolve(window.YT);
      else { ytApiPromise = null; reject(new Error('YouTube IFrame API를 불러오지 못했습니다.')); }
    }
    window.onYouTubeIframeAPIReady = () => done(true);
    if (!document.querySelector(`script[src="${YT_IFRAME_API_SRC}"]`)) {
      const s = document.createElement('script');
      s.src = YT_IFRAME_API_SRC;
      s.async = true;
      s.onerror = () => done(false);
      document.head.appendChild(s);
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

function ensureRadioPlayer() {
  const r = state.radio;
  if (r.player) return Promise.resolve(r.player);
  if (r.playerPromise) return r.playerPromise;
  r.playerPromise = loadYouTubeIframeApi()
    .then(() => new Promise((resolve, reject) => {
      const mount = $('#radioIframe');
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
    if (ifr) ifr.src = '';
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
    else if (r.playerFallback) { const ifr = $('#radioIframe'); if (ifr) ifr.src = ''; }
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

async function renderHome() {
  const data = await api('/api/home');
  const h = data.hero;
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
        ${h ? `<section class="hero-banner">
          <div>
            <div class="hero-kicker">오늘의 추천 명곡</div>
            <h1>${esc(h.wr_subject)}</h1>
            <div class="hero-artist">${esc(h.wr_artist)} · ${esc(h.ca_name)}</div>
            <p class="hero-story">${esc((h.story_text || '').slice(0, 150))}</p>
            <a class="btn-cta" href="/song/${h.wr_id}" data-link="/song/${h.wr_id}">▶ 바로 듣기 · 곡 이야기</a>
          </div>
          ${validYtId(h.wr_youtube_id) ? `<a href="/song/${h.wr_id}" data-link="/song/${h.wr_id}"><img class="hero-thumb" src="${ytThumb(h.wr_youtube_id)}" alt="${esc(h.wr_subject)}" /></a>` : ''}
        </section>` : ''}

        <section class="panel">
          <div class="panel-head"><h2>인기 아티스트 (ㄱ~ㅎ · A~Z)</h2><a class="more-link" href="/artists" data-link="/artists">전체 아티스트 →</a></div>
          <div class="index-bar">${initKoBtns} ${initEnBtns}</div>
          <div class="artist-shelf" tabindex="0">
            <div class="artist-marquee-track">${artistCircles}${artistCircles}</div>
          </div>
        </section>

        <section class="panel"><div class="panel-head"><h2>지금 인기 있는 곡</h2><a class="more-link" href="/charts?tab=top200" data-link="/charts?tab=top200">차트 전체 →</a></div>${marqueeShelfHtml(data.shelves.popular)}</section>
        <section class="panel"><div class="panel-head"><h2>1970s ~ 1990s 레전드 명곡</h2><a class="more-link" href="/eras" data-link="/eras">시대관 →</a></div>${marqueeShelfHtml(data.shelves.retro)}</section>
        <section class="panel"><div class="panel-head"><h2>댄스스포츠 연습곡 (왈츠·룸바·지터벅)</h2><a class="more-link" href="/charts?tab=genre&filter=${encodeURIComponent('댄스스포츠')}" data-link="/charts?tab=genre&filter=${encodeURIComponent('댄스스포츠')}">더 보기 →</a></div>${marqueeShelfHtml(data.shelves.dance)}</section>
        <section class="panel"><div class="panel-head"><h2>국가별 · 글로벌 명곡</h2><a class="more-link" href="/discover?tab=trending" data-link="/discover?tab=trending">발견 →</a></div>${marqueeShelfHtml(data.shelves.global)}</section>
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
}

function renderRankItems(ranking, tab) {
  if (tab === 'latest') return (ranking.latest || []).map((p, i) => `<li class="rank-item"><span class="rank-num">${i + 1}</span><a class="rank-info" href="/song/${p.wr_id}" data-link="/song/${p.wr_id}"><span class="rank-title">${esc(p.wr_subject)}</span><span class="rank-sub">${esc(p.wr_artist || p.ca_name)}</span></a></li>`).join('');
  if (tab === 'comments') return (ranking.comments || []).map((c) => `<li class="rank-item"><a class="rank-info" href="/song/${c.wr_id}" data-link="/song/${c.wr_id}"><span class="rank-title">${esc(c.co_content)}</span><span class="rank-sub">${esc(c.mb_nick || '회원')} · ${esc(c.wr_subject)}</span></a></li>`).join('');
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
  return `<div class="table-scroll"><table class="data-table"><thead><tr><th>분류</th><th>제목</th><th>작성자</th><th>조회</th><th>등록일</th></tr></thead><tbody>${posts.map((p) => `<tr><td><span class="pill">${esc(p.ca_name)}</span></td><td><a href="/song/${p.wr_id}" data-link="/song/${p.wr_id}"><strong>${esc(p.wr_subject)}</strong></a></td><td>${esc(p.mb_nick || '에디터')}</td><td>${p.wr_hit}</td><td>${String(p.created_at).slice(0, 10)}</td></tr>`).join('')}</tbody></table></div>`;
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
  root().innerHTML = `<div class="panel"><div class="panel-head"><h2>차트관</h2></div><div class="sub-tabs"><a class="tab-btn ${tab === 'top200' ? 'active' : ''}" href="/charts?tab=top200" data-link="/charts?tab=top200">TOP 200</a><a class="tab-btn ${tab === 'genre' ? 'active' : ''}" href="/charts?tab=genre&filter=${encodeURIComponent(data.genres[0]?.ca_name || '')}" data-link="/charts?tab=genre&filter=${encodeURIComponent(data.genres[0]?.ca_name || '')}">장르별</a><a class="tab-btn ${tab === 'era' ? 'active' : ''}" href="/charts?tab=era&filter=${encodeURIComponent(data.eras[0]?.era_decade || '')}" data-link="/charts?tab=era&filter=${encodeURIComponent(data.eras[0]?.era_decade || '')}">시대별</a><a class="tab-btn ${tab === 'mv' ? 'active' : ''}" href="/charts?tab=mv" data-link="/charts?tab=mv">뮤직비디오</a></div>${tab === 'genre' ? `<div class="tag-cloud">${data.genres.map((g) => `<a class="idx-btn ${filter === g.ca_name ? 'active' : ''}" href="/charts?tab=genre&filter=${encodeURIComponent(g.ca_name)}" data-link="/charts?tab=genre&filter=${encodeURIComponent(g.ca_name)}">${esc(g.ca_name)} (${g.cnt})</a>`).join('')}</div>` : ''}${tab === 'era' ? `<div class="tag-cloud">${data.eras.map((e) => `<a class="idx-btn ${filter === e.era_decade ? 'active' : ''}" href="/charts?tab=era&filter=${encodeURIComponent(e.era_decade)}" data-link="/charts?tab=era&filter=${encodeURIComponent(e.era_decade)}">${esc(e.era_decade)} (${e.cnt})</a>`).join('')}</div>` : ''}<div class="card-grid">${(data.items || []).map(songCardHtml).join('') || '<p>조건에 맞는 곡이 없습니다.</p>'}</div></div>`;
}

async function renderArtists(params) {
  const ko = params.get('initial_ko') || ''; const en = params.get('initial_en') || '';
  const data = await api(`/api/artists?initial_ko=${encodeURIComponent(ko)}&initial_en=${encodeURIComponent(en)}`);
  root().innerHTML = `<div class="panel"><div class="panel-head"><h2>글로벌 아티스트 디렉토리</h2></div><div class="index-bar"><a class="idx-btn ${!ko && !en ? 'active' : ''}" href="/artists" data-link="/artists">전체</a>${KO_INITIALS.map((c) => `<a class="idx-btn ${ko === c ? 'active' : ''}" href="/artists?initial_ko=${encodeURIComponent(c)}" data-link="/artists?initial_ko=${encodeURIComponent(c)}">${c}</a>`).join('')}${EN_INITIALS.map((c) => `<a class="idx-btn ${en === c ? 'active' : ''}" href="/artists?initial_en=${c}" data-link="/artists?initial_en=${c}">${c}</a>`).join('')}</div><div class="card-grid">${(data.artists || []).map((a) => `<a class="song-card" href="/artist/${esc(a.artist_slug)}" data-link="/artist/${esc(a.artist_slug)}"><img src="${esc(a.image_url)}" alt="${esc(a.name_ko)}" loading="lazy" /><div class="song-card-body"><div class="song-card-title">${esc(a.name_ko)}</div><div class="song-card-artist">${esc(a.name_en)} · ${esc(a.country)}</div></div></a>`).join('')}</div></div>`;
}

async function renderArtistDetail(slug) {
  const data = await api(`/api/artists/${encodeURIComponent(slug)}`); const a = data.artist;
  root().innerHTML = `<div class="panel"><div class="hero-banner"><div><div class="hero-kicker">${esc(a.continent)} · ${esc(a.country)}</div><h1>${esc(a.name_ko)}</h1><div class="hero-artist">${esc(a.name_en)}</div><p class="hero-story">${esc(a.bio)}</p></div><img class="hero-thumb" src="${esc(a.image_url)}" alt="${esc(a.name_ko)}" /></div><h2>대표곡 (${data.songs.length})</h2><div class="card-grid">${data.songs.map(songCardHtml).join('')}</div></div>`;
}

async function renderEras() {
  const data = await api('/api/eras');
  const isAdmin = state.user && state.user.mb_level >= 10;
  root().innerHTML = `<div class="panel"><div class="panel-head"><h2>시대관 · 연도별 스토리 아카이브</h2>${isAdmin ? `<a href="/admin?tab=content" data-link="/admin?tab=content" class="btn btn-accent">관리자 편집</a>` : ''}</div><div class="tag-cloud">${(data.decades || []).map((d) => `<a class="idx-btn" href="/charts?tab=era&filter=${encodeURIComponent(d.era_decade)}" data-link="/charts?tab=era&filter=${encodeURIComponent(d.era_decade)}">${esc(d.era_decade)} (${d.cnt}곡)</a>`).join('')}</div>${(data.stories || []).map((e) => `<article class="era-card"><div class="era-year-badge"><strong>${e.year}</strong><span>${esc(e.era_decade)}</span></div><div><span class="pill">${esc(e.category_label)}</span><h3 style="margin:6px 0">${esc(e.keyword_title)}</h3><p style="margin:0 0 10px; font-size:14px;">${esc(e.story_text)}</p>${e.featured_wr_id ? `<a class="btn btn-accent" href="/song/${e.featured_wr_id}" data-link="/song/${e.featured_wr_id}">▶ ${esc(e.wr_subject)} 바로 듣기</a>` : ''}</div>${validYtId(e.wr_youtube_id) ? `<img class="era-thumb" src="${ytThumb(e.wr_youtube_id)}" alt="${esc(e.wr_subject)}" loading="lazy" />` : ''}</article>`).join('')}</div>`;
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

function renderLogin() {
  root().innerHTML = `<div class="two-col"><div class="panel"><h2>로그인</h2><form id="loginForm" class="stack-form"><label>아이디 <input id="loginId" required/></label><label>비밀번호 <input id="loginPw" type="password" required/></label><button class="btn btn-accent">로그인</button></form></div><div class="panel"><h2>회원가입 (+100P)</h2><form id="regForm" class="stack-form"><label>아이디 <input id="regId" required/></label><label>비밀번호 (8자 이상) <input id="regPw" type="password" minlength="8" required/></label><label>이름 <input id="regName" required/></label><label>닉네임 <input id="regNick" required/></label><label>이메일 <input id="regEmail" type="email" required/></label><button class="btn btn-primary">가입하기</button></form></div></div>`;
  $('#loginForm').addEventListener('submit', async (e) => { e.preventDefault(); try { const d = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ mb_id: $('#loginId').value.trim(), mb_password: $('#loginPw').value }) }); state.user = d.user; updateNavAuth(); toast('환영합니다!'); navigate('/'); } catch (err) { toast(err.message); } });
  $('#regForm').addEventListener('submit', async (e) => { e.preventDefault(); try { const d = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ mb_id: $('#regId').value.trim(), mb_password: $('#regPw').value, mb_name: $('#regName').value.trim(), mb_nick: $('#regNick').value.trim(), mb_email: $('#regEmail').value.trim() }) }); state.user = d.user; updateNavAuth(); toast('가입 완료 (+100P)'); navigate('/'); } catch (err) { toast(err.message); } });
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
    main.innerHTML = `<h2>대시보드</h2><div class="kpi-grid"><div class="kpi-card"><strong>${c.songs}</strong><span>등록 곡</span></div><div class="kpi-card"><strong>${c.artists}</strong><span>아티스트</span></div><div class="kpi-card"><strong>${c.members}</strong><span>회원 수</span></div><div class="kpi-card"><strong>${c.magazine_posts}</strong><span>매거진 글</span></div><div class="kpi-card"><strong>${c.eras}</strong><span>연도 스토리</span></div><div class="kpi-card"><strong>${c.total_views.toLocaleString()}</strong><span>총 조회수</span></div><div class="kpi-card"><strong>${c.broken_videos}</strong><span>점검 필요 영상</span></div></div>`;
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
      $('#brandSiteName').textContent = $('#stName').value; toast('환경설정 저장 완료');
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
    else if (path === '/login') renderLogin();
    else if (path === '/write') await renderWrite(params);
    else if (path === '/account') await renderAccount();
    else if (path === '/admin') await renderAdmin(params);
    else if (['/about', '/privacy', '/terms', '/contact'].includes(path)) renderStaticInfo(path.slice(1));
    else await renderHome();
  } catch (err) { root().innerHTML = `<div class="panel"><h2>페이지를 불러올 수 없습니다</h2><p>${esc(err.message)}</p></div>`; }
}

document.addEventListener('click', (e) => { const link = e.target.closest('a[data-link]'); if (!link) return; e.preventDefault(); navigate(link.dataset.link); });
window.addEventListener('popstate', renderRoute);

$('#mobileMenuBtn').addEventListener('click', () => $('#headerUserMenu').classList.toggle('open'));
$('#langToggleBtn').addEventListener('click', () => {
  state.lang = state.lang === 'ko' ? 'en' : 'ko';
  const dict = I18N[state.lang];
  const links = document.querySelectorAll('.main-nav a');
  const keys = ['home', 'charts', 'artists', 'eras', 'magazine', 'discover'];
  links.forEach((a, i) => { if (keys[i]) a.textContent = dict[keys[i]]; });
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
    box.innerHTML = [...(d.artists || []).map((a) => `<a class="suggest-item" href="/artist/${esc(a.artist_slug)}" data-link="/artist/${esc(a.artist_slug)}"><img src="${esc(a.image_url)}" alt="" /><div><strong>${esc(a.name_ko)}</strong></div></a>`), ...(d.songs || []).map((s) => `<a class="suggest-item" href="/song/${s.wr_id}" data-link="/song/${s.wr_id}"><img src="${ytThumb(s.wr_youtube_id)}" alt="" /><div><strong>${esc(s.wr_subject)}</strong></div></a>`)].join('') || '<div class="suggest-item">검색 결과 없음</div>';
    setVisible(box, true);
  }, 180);
});
$('#globalSearchForm').addEventListener('submit', (e) => { e.preventDefault(); const q = $('#globalSearchInput').value.trim(); setVisible($('#searchSuggest'), false); if (q) navigate(`/discover?q=${encodeURIComponent(q)}`); });

(async function init() {
  const savedTheme = localStorage.getItem('mp_theme'); if (savedTheme) document.documentElement.dataset.theme = savedTheme;
  try { const [me, st] = await Promise.all([api('/api/auth/me'), api('/api/settings')]); state.user = me.user; state.settings = st.settings || {}; if (state.settings.site_name) $('#brandSiteName').textContent = state.settings.site_name; } catch { state.user = null; }
  applyRadioModeUi();
  updateNavAuth(); await renderRoute();
})();
