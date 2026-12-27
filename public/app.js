/* 뮤직 포털 v3 SPA 클라이언트 (Zero-dependency)
 * - 동라디오 persistent bottom mini player + queue drawer (outside #appRoot)
 * - Infinite marquee auto-scroll horizontal card shelves (pause on hover/focus, reduced-motion)
 * - Custom 5 board skins: list | webzine | gallery | video | timeline
 * - Magazine 5 boards + era_stories Admin CRUD
 * - Gnuboard 7-style left-sidebar Admin Center (7 tabs)
 */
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
const LOCAL_HISTORY_KEY = 'mp_local_history_v3';

const state = {
  user: null,
  settings: {},
  rankTab: 'top10',
  adminTab: 'dashboard',
  radio: {
    open: false,
    drawerOpen: false,
    qTab: 'chart_top',
    queues: { chart_top: [], favorites: [] },
    index: 0,
    playing: false,
    current: null,
  },
};

const $ = (s, r = document) => r.querySelector(s);
const root = () => $('#appRoot');

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function validYtId(id) { return /^[a-zA-Z0-9_-]{11}$/.test(String(id || '')); }
function ytThumb(id) { return validYtId(id) ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : ''; }

function setVisible(el, show) {
  if (!el) return;
  el.hidden = !show;
  el.classList.toggle('hidden', !show);
}

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  setVisible(el, true);
  clearTimeout(toast._t);
  toast._t = setTimeout(() => setVisible(el, false), 2600);
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `요청 오류 (${res.status})`);
  return data;
}

function saveLocalHistory(post) {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_HISTORY_KEY) || '[]');
    const next = [{ wr_id: post.wr_id, wr_subject: post.wr_subject, wr_artist: post.wr_artist, wr_youtube_id: post.wr_youtube_id, ca_name: post.ca_name }, ...raw.filter((x) => x.wr_id !== post.wr_id)].slice(0, 20);
    localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(next));
  } catch {}
}
function getLocalHistory() {
  try { return JSON.parse(localStorage.getItem(LOCAL_HISTORY_KEY) || '[]'); } catch { return []; }
}

function updateNavAuth() {
  const loggedIn = Boolean(state.user);
  const isAdmin = loggedIn && state.user.mb_level >= 10;
  setVisible($('#navLogin'), !loggedIn);
  setVisible($('#navLogout'), loggedIn);
  setVisible($('#navMyMusic'), loggedIn);
  setVisible($('#navWrite'), loggedIn);
  setVisible($('#navAccount'), loggedIn);
  setVisible($('#navAdmin'), isAdmin);
}

function navigate(path) {
  if (location.pathname + location.search !== path) history.pushState({}, '', path);
  renderRoute();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function songCardHtml(p) {
  return `<a class="song-card" href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">
    ${validYtId(p.wr_youtube_id) ? `<img src="${ytThumb(p.wr_youtube_id)}" alt="${esc(p.wr_subject)}" loading="lazy" />` : ''}
    <div class="song-card-body">
      <div class="song-card-title">${esc(p.wr_subject)}</div>
      <div class="song-card-artist">${esc(p.wr_artist || '-')}</div>
      <div class="song-card-meta"><span>${esc(p.ca_name)}</span><span>조회 ${p.wr_hit || 0}</span></div>
    </div>
  </a>`;
}

// =====================================================================
// Persistent Bottom Mini Player (동라디오)
// =====================================================================

async function openDongRadio() {
  setVisible($('#radioPlayerBar'), true);
  state.radio.open = true;
  const data = await api('/api/radio/queue');
  state.radio.queues.chart_top = data.chart_top || [];
  state.radio.queues.favorites = data.favorites || [];
  renderRadioQueue();
  if (!state.radio.current && state.radio.queues.chart_top.length) {
    playRadioTrack(0, 'chart_top');
  }
}

function playRadioTrack(idx, qTab = state.radio.qTab) {
  const list = state.radio.queues[qTab] || [];
  if (!list.length) { toast('재생 목록이 비어 있습니다.'); return; }
  const safeIdx = ((idx % list.length) + list.length) % list.length;
  const track = list[safeIdx];
  if (!validYtId(track.wr_youtube_id)) { toast('유효하지 않은 YouTube ID입니다.'); return; }
  state.radio.qTab = qTab;
  state.radio.index = safeIdx;
  state.radio.current = track;
  state.radio.playing = true;
  $('#radioNowTitle').textContent = track.wr_subject;
  $('#radioNowArtist').textContent = `${track.wr_artist || '-'} · ${track.ca_name}`;
  $('#radioPlayBtn').textContent = '⏸';
  $('#radioIframe').src = `https://www.youtube.com/embed/${track.wr_youtube_id}?autoplay=1&rel=0`;
  renderRadioQueue();
}

function toggleRadioPlay() {
  if (!state.radio.current) { playRadioTrack(0, state.radio.qTab); return; }
  if (state.radio.playing) {
    state.radio.playing = false;
    $('#radioIframe').src = '';
    $('#radioPlayBtn').textContent = '▶';
  } else {
    state.radio.playing = true;
    $('#radioIframe').src = `https://www.youtube.com/embed/${state.radio.current.wr_youtube_id}?autoplay=1&rel=0`;
    $('#radioPlayBtn').textContent = '⏸';
  }
}

function renderRadioQueue() {
  const list = state.radio.queues[state.radio.qTab] || [];
  const ul = $('#radioQueueList');
  document.querySelectorAll('.rd-tab').forEach((t) => t.classList.toggle('active', t.dataset.qtab === state.radio.qTab));
  if (!list.length) {
    ul.innerHTML = `<li class="rd-item">${state.radio.qTab === 'favorites' ? '로그인 후 좋아한 곡을 담아보세요.' : '곡이 없습니다.'}</li>`;
    return;
  }
  ul.innerHTML = list.map((t, i) => `
    <li class="rd-item ${state.radio.current?.wr_id === t.wr_id ? 'active' : ''}" data-qidx="${i}">
      <span>${i + 1}. ${esc(t.wr_subject)}</span>
      <small>${esc(t.wr_artist || '')}</small>
    </li>`).join('');
  ul.querySelectorAll('[data-qidx]').forEach((li) => {
    li.addEventListener('click', () => playRadioTrack(Number(li.dataset.qidx), state.radio.qTab));
  });
}

// =====================================================================
// Home (Multi-Column + Infinite Marquee Auto-Scroll Shelves)
// =====================================================================

function marqueeShelfHtml(items) {
  if (!items || !items.length) return '<p>등록된 곡이 없습니다.</p>';
  const cards = items.map(songCardHtml).join('');
  // Duplicate track once for seamless infinite loop
  return `<div class="marquee-viewport" tabindex="0"><div class="marquee-track">${cards}${cards}</div></div>`;
}

async function renderHome() {
  const data = await api('/api/home');
  const h = data.hero;
  const initKoBtns = KO_INITIALS.map((c) => `<a class="idx-btn" href="/artists?initial_ko=${encodeURIComponent(c)}" data-link="/artists?initial_ko=${encodeURIComponent(c)}">${c}</a>`).join('');
  const initEnBtns = EN_INITIALS.slice(0, 13).map((c) => `<a class="idx-btn" href="/artists?initial_en=${c}" data-link="/artists?initial_en=${c}">${c}</a>`).join('');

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
          <div class="artist-shelf">
            ${(data.artists || []).map((a) => `
              <a class="artist-circle" href="/artist/${esc(a.artist_slug)}" data-link="/artist/${esc(a.artist_slug)}">
                <img src="${esc(a.image_url)}" alt="${esc(a.name_ko)}" loading="lazy" />
                <div>${esc(a.name_ko)}</div><span>${esc(a.name_en)}</span>
              </a>`).join('')}
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><h2>지금 인기 있는 곡</h2><a class="more-link" href="/charts?tab=top200" data-link="/charts?tab=top200">차트 전체 →</a></div>
          ${marqueeShelfHtml(data.shelves.popular)}
        </section>
        <section class="panel">
          <div class="panel-head"><h2>1970s ~ 1990s 레전드 명곡</h2><a class="more-link" href="/eras" data-link="/eras">시대관 →</a></div>
          ${marqueeShelfHtml(data.shelves.retro)}
        </section>
        <section class="panel">
          <div class="panel-head"><h2>댄스스포츠 연습곡 (왈츠·룸바·지터벅)</h2><a class="more-link" href="/charts?tab=genre&filter=${encodeURIComponent('댄스스포츠')}" data-link="/charts?tab=genre&filter=${encodeURIComponent('댄스스포츠')}">더 보기 →</a></div>
          ${marqueeShelfHtml(data.shelves.dance)}
        </section>
        <section class="panel">
          <div class="panel-head"><h2>국가별 · 글로벌 명곡</h2><a class="more-link" href="/discover?tab=trending" data-link="/discover?tab=trending">발견 →</a></div>
          ${marqueeShelfHtml(data.shelves.global)}
        </section>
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
          <div class="panel-head"><h2>매거진 · 게시판</h2></div>
          <ul class="rank-list">
            ${MAGAZINE_BOARDS.map((b) => `<li class="rank-item"><a class="rank-title" href="/board/${b.id}" data-link="/board/${b.id}">${esc(b.label)}</a></li>`).join('')}
          </ul>
        </div>
      </aside>
    </div>`;

  root().querySelectorAll('[data-rtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.rankTab = btn.dataset.rtab;
      root().querySelectorAll('[data-rtab]').forEach((b) => b.classList.toggle('active', b === btn));
      $('#rankList').innerHTML = renderRankItems(data.ranking, state.rankTab);
    });
  });
}

function renderRankItems(ranking, tab) {
  if (tab === 'latest') {
    return (ranking.latest || []).map((p, i) => `<li class="rank-item"><span class="rank-num">${i + 1}</span><a class="rank-info" href="/song/${p.wr_id}" data-link="/song/${p.wr_id}"><span class="rank-title">${esc(p.wr_subject)}</span><span class="rank-sub">${esc(p.wr_artist || p.ca_name)}</span></a></li>`).join('');
  }
  if (tab === 'comments') {
    return (ranking.comments || []).map((c) => `<li class="rank-item"><a class="rank-info" href="/song/${c.wr_id}" data-link="/song/${c.wr_id}"><span class="rank-title">${esc(c.co_content)}</span><span class="rank-sub">${esc(c.mb_nick || '회원')} · ${esc(c.wr_subject)}</span></a></li>`).join('');
  }
  return (ranking.top10 || []).map((p, i) => `<li class="rank-item"><span class="rank-num">${i + 1}</span><a class="rank-info" href="/song/${p.wr_id}" data-link="/song/${p.wr_id}"><span class="rank-title">${esc(p.wr_subject)}</span><span class="rank-sub">${esc(p.wr_artist)} · ${p.wr_hit}</span></a></li>`).join('');
}

// =====================================================================
// Boards with 5 Custom Skins + Admin Inline Create/Edit/Delete
// =====================================================================

function renderBoardBySkin(skin, posts) {
  if (!posts.length) return '<p>등록된 글이 없습니다.</p>';
  if (skin === 'gallery') {
    return `<div class="card-grid">${posts.map(songCardHtml).join('')}</div>`;
  }
  if (skin === 'video') {
    return `<div class="skin-video-grid">${posts.map((p) => `
      <a class="song-card" href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">
        ${validYtId(p.wr_youtube_id) ? `<img src="${ytThumb(p.wr_youtube_id)}" alt="${esc(p.wr_subject)}" loading="lazy" />` : ''}
        <div class="song-card-body">
          <div class="song-card-title">▶ ${esc(p.wr_subject)}</div>
          <div class="song-card-artist">${esc(p.wr_artist || p.ca_name)}</div>
        </div>
      </a>`).join('')}</div>`;
  }
  if (skin === 'webzine') {
    return `<div>${posts.map((p) => `
      <article class="skin-webzine-item">
        ${validYtId(p.wr_youtube_id) ? `<img src="${ytThumb(p.wr_youtube_id)}" alt="${esc(p.wr_subject)}" loading="lazy" />` : `<div class="era-year-badge"><strong>${esc(p.ca_name.slice(0,2))}</strong><span>${esc(String(p.created_at).slice(0,10))}</span></div>`}
        <div>
          <span class="pill">${esc(p.ca_name)}</span>
          <h3 style="margin:6px 0"><a href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">${esc(p.wr_subject)}</a></h3>
          <p style="margin:0; font-size:13.5px; color:var(--muted);">${esc((p.story_text || p.wr_content || '').slice(0, 140))}</p>
        </div>
      </article>`).join('')}</div>`;
  }
  if (skin === 'timeline') {
    return `<div class="skin-timeline">${posts.map((p) => `
      <div class="skin-timeline-item">
        <span class="pill">${esc(p.release_year || String(p.created_at).slice(0, 10))}</span>
        <h3 style="margin:5px 0"><a href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">${esc(p.wr_subject)}</a></h3>
        <p style="margin:0; font-size:13.5px; color:var(--muted);">${esc((p.story_text || p.wr_content || '').slice(0, 140))}</p>
      </div>`).join('')}</div>`;
  }
  // Default: list
  return `<div class="table-scroll"><table class="data-table"><thead><tr><th>분류</th><th>제목</th><th>작성자</th><th>조회</th><th>등록일</th></tr></thead>
    <tbody>${posts.map((p) => `<tr><td><span class="pill">${esc(p.ca_name)}</span></td><td><a href="/song/${p.wr_id}" data-link="/song/${p.wr_id}"><strong>${esc(p.wr_subject)}</strong></a></td><td>${esc(p.mb_nick || '에디터')}</td><td>${p.wr_hit}</td><td>${String(p.created_at).slice(0, 10)}</td></tr>`).join('')}</tbody></table></div>`;
}

async function renderBoard(boTable) {
  const [{ boards }, postsRes] = await Promise.all([api('/api/boards'), api(`/api/posts?bo_table=${encodeURIComponent(boTable)}&limit=30`)]);
  const info = boards.find((b) => b.bo_table === boTable) || { bo_subject: boTable, bo_skin: 'list', bo_desc: '', bo_write_level: 10 };
  const canWrite = state.user && state.user.mb_level >= info.bo_write_level;

  root().innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <h2>매거진 · ${esc(info.bo_subject)} <span class="pill">스킨: ${esc(info.bo_skin || 'list')}</span></h2>
        ${canWrite ? `<a class="btn btn-accent" href="/write?bo_table=${esc(boTable)}" data-link="/write?bo_table=${esc(boTable)}">+ 글 작성</a>` : ''}
      </div>
      <div class="sub-tabs">
        ${boards.filter((b) => b.bo_table !== 'music').map((b) => `<a class="tab-btn ${b.bo_table === boTable ? 'active' : ''}" href="/board/${esc(b.bo_table)}" data-link="/board/${esc(b.bo_table)}">${esc(b.bo_subject)}</a>`).join('')}
      </div>
      <p style="color:var(--muted); margin-top:0;">${esc(info.bo_desc)}</p>
      ${renderBoardBySkin(info.bo_skin || 'list', postsRes.posts || [])}
    </div>`;
}

// =====================================================================
// Charts, Artists, Eras, Discovery, My Music, Song Detail, Account
// =====================================================================

async function renderCharts(params) {
  const tab = params.get('tab') || 'top200';
  const filter = params.get('filter') || '';
  const data = await api(`/api/charts?tab=${encodeURIComponent(tab)}&filter=${encodeURIComponent(filter)}`);
  root().innerHTML = `
    <div class="panel"><div class="panel-head"><h2>차트관</h2></div>
      <div class="sub-tabs">
        <a class="tab-btn ${tab === 'top200' ? 'active' : ''}" href="/charts?tab=top200" data-link="/charts?tab=top200">TOP 200</a>
        <a class="tab-btn ${tab === 'genre' ? 'active' : ''}" href="/charts?tab=genre&filter=${encodeURIComponent(data.genres[0]?.ca_name || '')}" data-link="/charts?tab=genre&filter=${encodeURIComponent(data.genres[0]?.ca_name || '')}">장르별</a>
        <a class="tab-btn ${tab === 'era' ? 'active' : ''}" href="/charts?tab=era&filter=${encodeURIComponent(data.eras[0]?.era_decade || '')}" data-link="/charts?tab=era&filter=${encodeURIComponent(data.eras[0]?.era_decade || '')}">시대별</a>
        <a class="tab-btn ${tab === 'mv' ? 'active' : ''}" href="/charts?tab=mv" data-link="/charts?tab=mv">뮤직비디오</a>
      </div>
      ${tab === 'genre' ? `<div class="tag-cloud">${data.genres.map((g) => `<a class="idx-btn ${filter === g.ca_name ? 'active' : ''}" href="/charts?tab=genre&filter=${encodeURIComponent(g.ca_name)}" data-link="/charts?tab=genre&filter=${encodeURIComponent(g.ca_name)}">${esc(g.ca_name)} (${g.cnt})</a>`).join('')}</div>` : ''}
      ${tab === 'era' ? `<div class="tag-cloud">${data.eras.map((e) => `<a class="idx-btn ${filter === e.era_decade ? 'active' : ''}" href="/charts?tab=era&filter=${encodeURIComponent(e.era_decade)}" data-link="/charts?tab=era&filter=${encodeURIComponent(e.era_decade)}">${esc(e.era_decade)} (${e.cnt})</a>`).join('')}</div>` : ''}
      <div class="card-grid">${(data.items || []).map(songCardHtml).join('') || '<p>조건에 맞는 곡이 없습니다.</p>'}</div>
    </div>`;
}

async function renderArtists(params) {
  const ko = params.get('initial_ko') || '';
  const en = params.get('initial_en') || '';
  const data = await api(`/api/artists?initial_ko=${encodeURIComponent(ko)}&initial_en=${encodeURIComponent(en)}`);
  root().innerHTML = `<div class="panel"><div class="panel-head"><h2>글로벌 아티스트 디렉토리</h2></div>
    <div class="index-bar"><a class="idx-btn ${!ko && !en ? 'active' : ''}" href="/artists" data-link="/artists">전체</a>
      ${KO_INITIALS.map((c) => `<a class="idx-btn ${ko === c ? 'active' : ''}" href="/artists?initial_ko=${encodeURIComponent(c)}" data-link="/artists?initial_ko=${encodeURIComponent(c)}">${c}</a>`).join('')}
      ${EN_INITIALS.map((c) => `<a class="idx-btn ${en === c ? 'active' : ''}" href="/artists?initial_en=${c}" data-link="/artists?initial_en=${c}">${c}</a>`).join('')}
    </div>
    <div class="card-grid">${(data.artists || []).map((a) => `<a class="song-card" href="/artist/${esc(a.artist_slug)}" data-link="/artist/${esc(a.artist_slug)}"><img src="${esc(a.image_url)}" alt="${esc(a.name_ko)}" loading="lazy" /><div class="song-card-body"><div class="song-card-title">${esc(a.name_ko)}</div><div class="song-card-artist">${esc(a.name_en)} · ${esc(a.country)}</div></div></a>`).join('')}</div></div>`;
}

async function renderArtistDetail(slug) {
  const data = await api(`/api/artists/${encodeURIComponent(slug)}`);
  const a = data.artist;
  root().innerHTML = `<div class="panel"><div class="hero-banner"><div><div class="hero-kicker">${esc(a.continent)} · ${esc(a.country)}</div><h1>${esc(a.name_ko)}</h1><div class="hero-artist">${esc(a.name_en)}</div><p class="hero-story">${esc(a.bio)}</p></div><img class="hero-thumb" src="${esc(a.image_url)}" alt="${esc(a.name_ko)}" /></div><h2>대표곡 (${data.songs.length})</h2><div class="card-grid">${data.songs.map(songCardHtml).join('')}</div></div>`;
}

async function renderEras() {
  const data = await api('/api/eras');
  const isAdmin = state.user && state.user.mb_level >= 10;
  root().innerHTML = `<div class="panel"><div class="panel-head"><h2>시대관 · 연도별 스토리 아카이브</h2>${isAdmin ? `<a href="/admin?tab=content" data-link="/admin?tab=content" class="btn btn-accent">관리자 편집</a>` : ''}</div>
    <div class="tag-cloud">${(data.decades || []).map((d) => `<a class="idx-btn" href="/charts?tab=era&filter=${encodeURIComponent(d.era_decade)}" data-link="/charts?tab=era&filter=${encodeURIComponent(d.era_decade)}">${esc(d.era_decade)} (${d.cnt}곡)</a>`).join('')}</div>
    ${(data.stories || []).map((e) => `<article class="era-card"><div class="era-year-badge"><strong>${e.year}</strong><span>${esc(e.era_decade)}</span></div><div><span class="pill">${esc(e.category_label)}</span><h3 style="margin:6px 0">${esc(e.keyword_title)}</h3><p style="margin:0 0 10px; font-size:14px;">${esc(e.story_text)}</p>${e.featured_wr_id ? `<a class="btn btn-accent" href="/song/${e.featured_wr_id}" data-link="/song/${e.featured_wr_id}">▶ ${esc(e.wr_subject)} 바로 듣기</a>` : ''}</div>${validYtId(e.wr_youtube_id) ? `<img class="era-thumb" src="${ytThumb(e.wr_youtube_id)}" alt="${esc(e.wr_subject)}" loading="lazy" />` : ''}</article>`).join('')}</div>`;
}

async function renderDiscovery(params) {
  const tab = params.get('tab') || 'recommended';
  const tag = params.get('tag') || '';
  const q = params.get('q') || '';
  if (q) {
    const res = await api(`/api/posts?q=${encodeURIComponent(q)}&limit=40`);
    root().innerHTML = `<div class="panel"><div class="panel-head"><h2>"${esc(q)}" 통합 검색 (${res.total})</h2></div><div class="card-grid">${res.posts.map(songCardHtml).join('') || '<p>검색 결과 없음</p>'}</div></div>`;
    return;
  }
  if (tab === 'history') {
    root().innerHTML = `<div class="panel"><div class="panel-head"><h2>발견 · 히스토리</h2></div>${renderDiscoveryTabs(tab)}<div class="card-grid">${getLocalHistory().map(songCardHtml).join('') || '<p>감상 기록이 없습니다.</p>'}</div></div>`;
    return;
  }
  const data = await api(`/api/discovery?tab=${encodeURIComponent(tab)}&tag=${encodeURIComponent(tag)}`);
  root().innerHTML = `<div class="panel"><div class="panel-head"><h2>발견</h2></div>${renderDiscoveryTabs(tab)}${tab === 'tags' ? `<div class="tag-cloud">${data.tags.map((t) => `<a class="idx-btn ${tag === t.name ? 'active' : ''}" href="/discover?tab=tags&tag=${encodeURIComponent(t.name)}" data-link="/discover?tab=tags&tag=${encodeURIComponent(t.name)}">#${esc(t.name)} (${t.cnt})</a>`).join('')}</div>` : ''}<div class="card-grid">${data.items.map(songCardHtml).join('')}</div></div>`;
}

function renderDiscoveryTabs(active) {
  return `<div class="sub-tabs"><a class="tab-btn ${active === 'recommended' ? 'active' : ''}" href="/discover?tab=recommended" data-link="/discover?tab=recommended">추천</a><a class="tab-btn ${active === 'trending' ? 'active' : ''}" href="/discover?tab=trending" data-link="/discover?tab=trending">인기</a><a class="tab-btn ${active === 'tags' ? 'active' : ''}" href="/discover?tab=tags" data-link="/discover?tab=tags">태그</a><a class="tab-btn ${active === 'history' ? 'active' : ''}" href="/discover?tab=history" data-link="/discover?tab=history">히스토리</a></div>`;
}

async function renderSongDetail(wrId) {
  const data = await api(`/api/posts/${wrId}`);
  const p = data.post;
  saveLocalHistory(p);
  api(`/api/posts/${wrId}/play`, { method: 'POST' }).catch(() => {});
  const canEdit = Boolean(state.user && (state.user.mb_id === p.mb_id || state.user.mb_level >= 10));
  const qLyrics = encodeURIComponent(`${p.wr_artist} ${p.wr_subject} 가사`);
  const qGenius = encodeURIComponent(`${p.wr_artist} ${p.wr_subject} lyrics`);

  root().innerHTML = `<div class="detail-layout"><div class="panel">
    <div class="detail-top"><a href="/" data-link="/" class="btn">← 홈으로</a>
      ${canEdit ? `<div class="detail-owner-actions" id="detailOwnerActions"><a href="/write?edit=${p.wr_id}" data-link="/write?edit=${p.wr_id}" class="btn">수정</a><button type="button" id="btnDeletePost" class="btn btn-danger">삭제</button></div>` : ''}
    </div>
    <span class="pill">${esc(p.ca_name)}</span> ${p.era_decade ? `<span class="pill">${esc(p.era_decade)}</span>` : ''}
    <h1 style="margin:8px 0 4px;">${esc(p.wr_subject)}</h1>
    <p style="margin:0 0 12px; color:var(--muted); font-size:14px;">${p.artist_slug ? `<a href="/artist/${esc(p.artist_slug)}" data-link="/artist/${esc(p.artist_slug)}"><strong>${esc(p.wr_artist)}</strong></a>` : `<strong>${esc(p.wr_artist || '-')}</strong>`} · 조회 ${p.wr_hit} · 좋아요 <span id="likeCount">${p.like_count || 0}</span></p>
    <div style="margin-bottom:10px; display:flex; gap:8px; flex-wrap:wrap;">
      <button type="button" id="btnFavToggle" class="btn">${data.is_favorited ? '♥ 좋아한 음악 해제' : '♡ 좋아한 음악 담기'}</button>
      ${validYtId(p.wr_youtube_id) ? `<button type="button" id="btnSendRadio" class="btn btn-accent">동라디오로 듣기</button>` : ''}
    </div>
    ${validYtId(p.wr_youtube_id) ? `<div class="video-wrap"><iframe src="https://www.youtube.com/embed/${p.wr_youtube_id}?rel=0" title="${esc(p.wr_subject)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>` : ''}
    <div class="story-box"><h3>곡 이야기 · 배경 스토리</h3><p style="margin:0; white-space:pre-wrap;">${esc(p.story_text || p.wr_content || '등록된 해설이 없습니다.')}</p></div>
    ${p.listening_points ? `<div class="story-box"><h3>감상 포인트 · 추천 이유</h3><p style="margin:0; white-space:pre-wrap;">${esc(p.listening_points)}</p></div>` : ''}
    <div class="story-box"><h3>가사 검색 외부 연결 (저작권 보호)</h3><div class="lyrics-links">
      <a class="ext-link" href="https://search.naver.com/search.naver?query=${qLyrics}" target="_blank" rel="noopener noreferrer">네이버 가사 검색 ↗</a>
      <a class="ext-link" href="https://www.google.com/search?q=${qLyrics}" target="_blank" rel="noopener noreferrer">Google 가사 검색 ↗</a>
      <a class="ext-link" href="https://genius.com/search?q=${qGenius}" target="_blank" rel="noopener noreferrer">Genius (해외 곡) ↗</a>
    </div></div>
  </div>
  <div class="panel"><h2>댓글 (${data.comments.length})</h2>
    ${data.comments.map((c) => {
      const canDelCmt = Boolean(state.user && (state.user.mb_id === c.mb_id || state.user.mb_level >= 10));
      return `<div class="comment-item"><div class="comment-head"><span><strong>${esc(c.mb_nick || c.mb_id)}</strong> · ${esc(c.created_at)}</span>${canDelCmt ? `<button type="button" class="btn btn-danger" data-del-cmt="${c.co_id}">삭제</button>` : ''}</div><div>${esc(c.co_content)}</div></div>`;
    }).join('') || '<p style="color:var(--muted);">첫 댓글을 남겨보세요.</p>'}
    <form id="commentForm" class="stack-form" style="margin-top:12px;"><textarea id="commentInput" rows="3" placeholder="로그인 후 댓글을 작성할 수 있습니다. (+5 포인트)"></textarea><button type="submit" class="btn btn-accent">댓글 등록</button></form>
  </div>
  ${data.related?.length ? `<div class="panel"><h2>비슷한 추천 곡</h2><div class="card-grid">${data.related.map(songCardHtml).join('')}</div></div>` : ''}</div>`;

  $('#btnDeletePost')?.addEventListener('click', async () => {
    if (!confirm('정말 삭제할까요?')) return;
    await api(`/api/posts/${p.wr_id}`, { method: 'DELETE' });
    toast('삭제되었습니다.'); navigate('/');
  });
  $('#btnSendRadio')?.addEventListener('click', async () => {
    setVisible($('#radioPlayerBar'), true);
    state.radio.queues.chart_top = [p, ...state.radio.queues.chart_top.filter((x) => x.wr_id !== p.wr_id)];
    playRadioTrack(0, 'chart_top');
  });
  $('#btnFavToggle')?.addEventListener('click', async () => {
    if (!state.user) { toast('로그인이 필요합니다.'); navigate('/login'); return; }
    const res = await api(`/api/favorites/${p.wr_id}`, { method: 'POST' });
    $('#btnFavToggle').textContent = res.favorited ? '♥ 좋아한 음악 해제' : '♡ 좋아한 음악 담기';
    $('#likeCount').textContent = String(Math.max(0, Number($('#likeCount').textContent) + (res.favorited ? 1 : -1)));
  });
  root().querySelectorAll('[data-del-cmt]').forEach((btn) => btn.addEventListener('click', async () => {
    if (!confirm('댓글을 삭제할까요?')) return;
    await api(`/api/comments/${btn.dataset.delCmt}`, { method: 'DELETE' });
    renderSongDetail(wrId);
  }));
  $('#commentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.user) { toast('로그인 후 댓글을 작성하세요.'); navigate('/login'); return; }
    const co_content = $('#commentInput').value.trim();
    if (!co_content) return;
    await api(`/api/posts/${wrId}/comments`, { method: 'POST', body: JSON.stringify({ co_content }) });
    toast('댓글 등록 (+5P)'); renderSongDetail(wrId);
  });
}

async function renderMyMusic(params) {
  if (!state.user) { navigate('/login'); return; }
  const tab = params.get('tab') || 'recommended';
  const data = await api('/api/my/music');
  root().innerHTML = `<div class="panel"><div class="panel-head"><h2>내 음악 (구매 메뉴 제외 5종)</h2></div>
    <div class="sub-tabs">
      <a class="tab-btn ${tab === 'recommended' ? 'active' : ''}" href="/my-music?tab=recommended" data-link="/my-music?tab=recommended">맞춤 추천</a>
      <a class="tab-btn ${tab === 'recent' ? 'active' : ''}" href="/my-music?tab=recent" data-link="/my-music?tab=recent">최근 들은 곡</a>
      <a class="tab-btn ${tab === 'most_played' ? 'active' : ''}" href="/my-music?tab=most_played" data-link="/my-music?tab=most_played">가장 많이 들은 곡</a>
      <a class="tab-btn ${tab === 'favorites' ? 'active' : ''}" href="/my-music?tab=favorites" data-link="/my-music?tab=favorites">좋아한 음악</a>
      <a class="tab-btn ${tab === 'playlists' ? 'active' : ''}" href="/my-music?tab=playlists" data-link="/my-music?tab=playlists">내 앨범</a>
    </div>
    ${tab === 'playlists' ? `<form id="newPlForm" class="stack-form" style="max-width:420px; margin-bottom:14px;"><input id="plTitle" required placeholder="새 앨범 이름" /><button class="btn btn-accent">만들기</button></form><div class="card-grid">${(data.playlists || []).map((pl) => `<div class="story-box"><h3>${esc(pl.pl_title)}</h3><p style="margin:0; font-size:12px;">수록곡 ${pl.item_count || 0}곡</p></div>`).join('')}</div>` : `<div class="card-grid">${(data[tab] || []).map(songCardHtml).join('') || '<p>기록이 없습니다.</p>'}</div>`}</div>`;
  $('#newPlForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await api('/api/playlists', { method: 'POST', body: JSON.stringify({ pl_title: $('#plTitle').value.trim() }) });
    renderMyMusic(params);
  });
}

function renderLogin() {
  root().innerHTML = `<div class="two-col">
    <div class="panel"><h2>로그인</h2><form id="loginForm" class="stack-form"><label>아이디 <input id="loginId" required /></label><label>비밀번호 <input id="loginPw" type="password" required /></label><button class="btn btn-accent">로그인</button></form></div>
    <div class="panel"><h2>회원가입 (+100P)</h2><form id="regForm" class="stack-form"><label>아이디 <input id="regId" required /></label><label>비밀번호 (8자 이상) <input id="regPw" type="password" minlength="8" required /></label><label>이름 <input id="regName" required /></label><label>닉네임 <input id="regNick" required /></label><label>이메일 <input id="regEmail" type="email" required /></label><button class="btn btn-primary">가입하기</button></form></div>
  </div>`;
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { const d = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ mb_id: $('#loginId').value.trim(), mb_password: $('#loginPw').value }) }); state.user = d.user; updateNavAuth(); toast('환영합니다!'); navigate('/'); } catch (err) { toast(err.message); }
  });
  $('#regForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { const d = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ mb_id: $('#regId').value.trim(), mb_password: $('#regPw').value, mb_name: $('#regName').value.trim(), mb_nick: $('#regNick').value.trim(), mb_email: $('#regEmail').value.trim() }) }); state.user = d.user; updateNavAuth(); toast('가입 완료! (+100P)'); navigate('/'); } catch (err) { toast(err.message); }
  });
}

async function renderWrite(params) {
  if (!state.user) { navigate('/login'); return; }
  const editId = params.get('edit');
  const boTable = params.get('bo_table') || 'music';
  const post = editId ? (await api(`/api/posts/${editId}`)).post : null;
  const activeBoard = post ? post.bo_table : boTable;
  root().innerHTML = `<div class="panel detail-layout"><h2>${post ? '글/곡 수정' : (activeBoard === 'music' ? '곡 등록 (+20P)' : `${activeBoard} 글 작성`)}</h2>
    <form id="writeForm" class="stack-form">
      <label>게시판 <select id="wBoard"><option value="music" ${activeBoard === 'music' ? 'selected' : ''}>music (곡 디렉토리)</option>${MAGAZINE_BOARDS.map((b) => `<option value="${b.id}" ${activeBoard === b.id ? 'selected' : ''}>${b.label}</option>`).join('')}</select></label>
      <label>분류 <select id="wCat">${MUSIC_CATEGORIES.map((c) => `<option value="${esc(c)}" ${post?.ca_name === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}<option value="공연·투어">공연·투어</option><option value="일반">일반</option></select></label>
      <label>제목 * <input id="wTitle" required value="${esc(post?.wr_subject || '')}" /></label>
      <label>아티스트/작성표기 <input id="wArtist" value="${esc(post?.wr_artist || '')}" /></label>
      <label>국가코드 <input id="wCountry" value="${esc(post?.country || 'KR')}" /></label>
      <label>발표연도 <input id="wYear" type="number" value="${esc(post?.release_year || '')}" /></label>
      <label>태그 (쉼표 구분) <input id="wTags" value="${esc(post?.tags || '')}" /></label>
      <label>YouTube URL 또는 11자리 ID <input id="wYt" value="${esc(post?.wr_youtube_url || post?.wr_youtube_id || '')}" /></label>
      <label>본문 / 곡 이야기 <textarea id="wStory" rows="5">${esc(post?.story_text || post?.wr_content || '')}</textarea></label>
      <label>감상 포인트 <textarea id="wListen" rows="3">${esc(post?.listening_points || '')}</textarea></label>
      <button type="submit" class="btn btn-accent">저장하기</button>
    </form></div>`;
  $('#writeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = { bo_table: $('#wBoard').value, ca_name: $('#wCat').value, wr_subject: $('#wTitle').value.trim(), wr_artist: $('#wArtist').value.trim(), country: $('#wCountry').value.trim(), release_year: $('#wYear').value ? Number($('#wYear').value) : null, tags: $('#wTags').value.trim(), wr_youtube_url: $('#wYt').value.trim(), story_text: $('#wStory').value.trim(), wr_content: $('#wStory').value.trim(), listening_points: $('#wListen').value.trim() };
    try {
      if (post) { await api(`/api/posts/${post.wr_id}`, { method: 'PUT', body: JSON.stringify(payload) }); toast('수정 완료'); navigate(`/song/${post.wr_id}`); }
      else { const res = await api('/api/posts', { method: 'POST', body: JSON.stringify(payload) }); toast('등록 완료 (+20P)'); navigate(`/song/${res.wr_id}`); }
    } catch (err) { toast(err.message); }
  });
}

async function renderAccount() {
  const d = await api('/api/auth/me');
  if (!d.user) { navigate('/login'); return; }
  const u = d.user;
  root().innerHTML = `<div class="two-col">
    <div class="panel"><h2>내 계정</h2><p><strong>${esc(u.mb_nick)}</strong> (${esc(u.mb_id)}) · Lv.${u.mb_level} · ${u.mb_point.toLocaleString()} P</p>
      <h3>비밀번호 변경</h3><form id="pwForm" class="stack-form"><label>현재 비밀번호 <input id="curPw" type="password" required /></label><label>새 비밀번호 <input id="newPw" type="password" minlength="8" required /></label><button class="btn btn-accent">변경</button></form>
    </div>
    <div class="panel"><h2>포인트 내역</h2><table class="data-table"><thead><tr><th>내역</th><th>포인트</th><th>일시</th></tr></thead><tbody>${(d.point_logs || []).map((l) => `<tr><td>${esc(l.po_content)}</td><td>${l.po_point}</td><td>${String(l.created_at).slice(0,10)}</td></tr>`).join('')}</tbody></table></div>
  </div>`;
  $('#pwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api('/api/auth/password', { method: 'POST', body: JSON.stringify({ current_password: $('#curPw').value, new_password: $('#newPw').value }) }); toast('비밀번호 변경 완료'); $('#pwForm').reset(); } catch (err) { toast(err.message); }
  });
}

// =====================================================================
// Gnuboard 7-Style Left Sidebar Admin Center (7 Tabs)
// =====================================================================

async function renderAdmin(params) {
  if (!state.user || state.user.mb_level < 10) { toast('관리자 권한(레벨 10)이 필요합니다.'); navigate('/'); return; }
  const tab = params.get('tab') || state.adminTab || 'dashboard';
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

  root().innerHTML = `<div class="admin-shell">
    <aside class="admin-sidebar">
      <h2>관리자 센터 (G7)</h2>
      ${tabs.map(([id, label]) => `<button type="button" class="admin-nav-btn ${tab === id ? 'active' : ''}" data-atab="${id}">${label}</button>`).join('')}
    </aside>
    <div id="adminMain" class="panel"><div class="loading-box">불러오는 중...</div></div>
  </div>`;

  root().querySelectorAll('[data-atab]').forEach((btn) => btn.addEventListener('click', () => navigate(`/admin?tab=${btn.dataset.atab}`)));
  const main = $('#adminMain');

  if (tab === 'dashboard') {
    const { counts: c } = await api('/api/admin/dashboard');
    main.innerHTML = `<h2>대시보드</h2><div class="kpi-grid">
      <div class="kpi-card"><strong>${c.songs}</strong><span>등록 곡</span></div>
      <div class="kpi-card"><strong>${c.artists}</strong><span>아티스트</span></div>
      <div class="kpi-card"><strong>${c.members}</strong><span>회원 수</span></div>
      <div class="kpi-card"><strong>${c.magazine_posts}</strong><span>매거진 글</span></div>
      <div class="kpi-card"><strong>${c.eras}</strong><span>연도 스토리</span></div>
      <div class="kpi-card"><strong>${c.total_views.toLocaleString()}</strong><span>총 조회수</span></div>
      <div class="kpi-card"><strong>${c.broken_videos}</strong><span>점검 필요 영상</span></div>
    </div>`;
  } else if (tab === 'settings') {
    const { settings: s } = await api('/api/admin/settings');
    main.innerHTML = `<h2>환경설정 (D1 site_settings)</h2>
      <form id="settingsForm" class="stack-form" style="max-width:560px;">
        <label>사이트명 <input id="stName" value="${esc(s.site_name)}" /></label>
        <label>운영자 표기 <input id="stOp" value="${esc(s.site_operator)}" /></label>
        <label>기본 SEO Title <input id="stSeoTitle" value="${esc(s.seo_title)}" /></label>
        <label>기본 SEO Description <textarea id="stSeoDesc" rows="2">${esc(s.seo_description)}</textarea></label>
        <label>AdSense 슬롯 <select id="stAds"><option value="0" ${s.adsense_enabled === '0' ? 'selected' : ''}>OFF (비활성)</option><option value="1" ${s.adsense_enabled === '1' ? 'selected' : ''}>ON (활성)</option></select></label>
        <label>쇼핑몰 기능 (shop_enabled) <select id="stShop"><option value="0" ${s.shop_enabled === '0' ? 'selected' : ''}>0 (사용자 UI 숨김 / 확장 대기)</option><option value="1" ${s.shop_enabled === '1' ? 'selected' : ''}>1 (활성화 예약)</option></select></label>
        <button class="btn btn-accent">환경설정 저장</button>
      </form>`;
    $('#settingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify({ site_name: $('#stName').value, site_operator: $('#stOp').value, seo_title: $('#stSeoTitle').value, seo_description: $('#stSeoDesc').value, adsense_enabled: $('#stAds').value, shop_enabled: $('#stShop').value }) });
      $('#brandSiteName').textContent = $('#stName').value;
      toast('환경설정이 D1에 저장되었습니다.');
    });
  } else if (tab === 'members') {
    const { members } = await api('/api/admin/members');
    main.innerHTML = `<h2>회원 관리</h2><div class="table-scroll"><table class="data-table"><thead><tr><th>아이디</th><th>닉네임</th><th>레벨</th><th>포인트</th><th>상태</th><th>저장</th></tr></thead>
      <tbody>${members.map((m) => `<tr><td>${esc(m.mb_id)}</td><td>${esc(m.mb_nick)}</td>
        <td><input type="number" min="1" max="10" style="width:58px" data-lv="${esc(m.mb_id)}" value="${m.mb_level}" /></td>
        <td><input type="number" style="width:82px" data-pt="${esc(m.mb_id)}" value="${m.mb_point}" /></td>
        <td><select data-st="${esc(m.mb_id)}"><option value="active" ${m.mb_status==='active'?'selected':''}>정상</option><option value="suspended" ${m.mb_status==='suspended'?'selected':''}>차단</option><option value="withdrawn" ${m.mb_status==='withdrawn'?'selected':''}>탈퇴</option></select></td>
        <td><button type="button" class="btn btn-accent" data-savemb="${esc(m.mb_id)}">저장</button></td></tr>`).join('')}</tbody></table></div>`;
    main.querySelectorAll('[data-savemb]').forEach((btn) => btn.addEventListener('click', async () => {
      const id = btn.dataset.savemb;
      await api(`/api/admin/members/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ mb_level: Number(main.querySelector(`[data-lv="${CSS.escape(id)}"]`).value), mb_point: Number(main.querySelector(`[data-pt="${CSS.escape(id)}"]`).value), mb_status: main.querySelector(`[data-st="${CSS.escape(id)}"]`).value }) });
      toast(`${id} 저장 완료`);
    }));
  } else if (tab === 'boards') {
    const [{ boards }, { posts }] = await Promise.all([api('/api/boards'), api('/api/admin/posts?limit=30')]);
    main.innerHTML = `<h2>게시판·매거진 관리 (bo_skin)</h2>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>ID</th><th>이름</th><th>읽기/쓰기</th><th>스킨</th><th>저장</th></tr></thead>
        <tbody>${boards.map((b) => `<tr><td><code>${esc(b.bo_table)}</code></td><td>${esc(b.bo_subject)}</td><td>${b.bo_read_level}/${b.bo_write_level}</td>
          <td><select data-skin="${esc(b.bo_table)}">${BOARD_SKINS.map((s) => `<option value="${s.id}" ${(b.bo_skin||'list')===s.id?'selected':''}>${s.label}</option>`).join('')}</select></td>
          <td><button type="button" class="btn btn-accent" data-savebo="${esc(b.bo_table)}">적용</button></td></tr>`).join('')}</tbody></table></div>
      <h3 style="margin-top:18px;">최근 게시글/곡 (${posts.length})</h3>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>게시판</th><th>제목</th><th>조회</th><th>삭제</th></tr></thead>
        <tbody>${posts.map((p) => `<tr><td>${esc(p.bo_table)}</td><td><a href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">${esc(p.wr_subject)}</a></td><td>${p.wr_hit}</td><td><button type="button" class="btn btn-danger" data-delp="${p.wr_id}">삭제</button></td></tr>`).join('')}</tbody></table></div>`;
    main.querySelectorAll('[data-savebo]').forEach((btn) => btn.addEventListener('click', async () => {
      const bo = btn.dataset.savebo;
      const bo_skin = main.querySelector(`[data-skin="${CSS.escape(bo)}"]`).value;
      await api(`/api/admin/boards/${encodeURIComponent(bo)}`, { method: 'PATCH', body: JSON.stringify({ bo_skin }) });
      toast(`${bo} 스킨이 ${bo_skin}(으)로 저장되었습니다.`);
    }));
    main.querySelectorAll('[data-delp]').forEach((btn) => btn.addEventListener('click', async () => {
      if (!confirm('삭제할까요?')) return;
      await api(`/api/posts/${btn.dataset.delp}`, { method: 'DELETE' });
      renderAdmin(params);
    }));
  } else if (tab === 'content') {
    const [{ stories }, { artists }] = await Promise.all([api('/api/eras'), api('/api/artists')]);
    main.innerHTML = `<h2>음악 콘텐츠 관리 (곡 · 아티스트 · 연도 스토리)</h2>
      <p><a href="/write" data-link="/write" class="btn btn-accent">+ 새 곡/글 등록</a></p>
      <h3>연도별 스토리 (${stories.length})</h3>
      <form id="eraForm" class="stack-form" style="max-width:560px; margin-bottom:14px;">
        <div class="two-col"><input id="eYear" type="number" placeholder="연도 (예: 2025)" required /><input id="eCat" placeholder="분류 (예: 2025년 베스트 팝)" /></div>
        <input id="eTitle" placeholder="키워드 제목" required />
        <textarea id="eStory" rows="2" placeholder="그 해의 음악 흐름 스토리"></textarea>
        <button class="btn btn-primary">연도 스토리 추가</button>
      </form>
      <table class="data-table"><thead><tr><th>연도</th><th>키워드 제목</th><th>삭제</th></tr></thead>
        <tbody>${stories.map((e) => `<tr><td><strong>${e.year}</strong></td><td>${esc(e.keyword_title)}</td><td><button type="button" class="btn btn-danger" data-delera="${e.era_id}">삭제</button></td></tr>`).join('')}</tbody></table>
      <h3 style="margin-top:18px;">등록 아티스트 (${artists.length})</h3>
      <table class="data-table"><thead><tr><th>한글명</th><th>영문명</th><th>국가</th><th>삭제</th></tr></thead>
        <tbody>${artists.slice(0, 12).map((a) => `<tr><td>${esc(a.name_ko)}</td><td>${esc(a.name_en)}</td><td>${esc(a.country)}</td><td><button type="button" class="btn btn-danger" data-delart="${esc(a.artist_slug)}">삭제</button></td></tr>`).join('')}</tbody></table>`;
    $('#eraForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await api('/api/admin/eras', { method: 'POST', body: JSON.stringify({ year: Number($('#eYear').value), category_label: $('#eCat').value, keyword_title: $('#eTitle').value, story_text: $('#eStory').value }) });
      toast('연도 스토리 추가 완료'); renderAdmin(params);
    });
    main.querySelectorAll('[data-delera]').forEach((btn) => btn.addEventListener('click', async () => { await api(`/api/admin/eras/${btn.dataset.delera}`, { method: 'DELETE' }); renderAdmin(params); }));
    main.querySelectorAll('[data-delart]').forEach((btn) => btn.addEventListener('click', async () => { await api(`/api/admin/artists/${encodeURIComponent(btn.dataset.delart)}`, { method: 'DELETE' }); renderAdmin(params); }));
  } else if (tab === 'tools') {
    main.innerHTML = `<h2>도구 · 자동화</h2>
      <div class="story-box"><h3>YouTube 깨진 영상 oEmbed 일괄 점검</h3><button type="button" id="btnCheckYt" class="btn btn-accent">지금 점검 실행 (20건)</button><p id="ytRes" style="font-size:13px; color:var(--muted);"></p></div>
      <div class="story-box"><h3>CSV / JSON 일괄 등록 (따옴표·쉼표 안전 파서)</h3>
        <form id="impForm" class="stack-form"><select id="impFmt"><option value="csv">CSV</option><option value="json">JSON</option></select>
        <textarea id="impData" rows="5" placeholder="wr_subject,wr_artist,ca_name,wr_youtube_id,release_year"></textarea><button class="btn btn-primary">일괄 가져오기</button></form>
      </div>`;
    $('#btnCheckYt').addEventListener('click', async () => {
      $('#ytRes').textContent = '점검 중...';
      const r = await api('/api/admin/check-youtube', { method: 'POST' });
      $('#ytRes').textContent = `완료: ${r.checked.length}건 중 깨진 영상 ${r.checked.filter((x) => x.status === 'broken').length}건`;
    });
    $('#impForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fmt = $('#impFmt').value; const raw = $('#impData').value.trim();
      const r = await api('/api/admin/import', { method: 'POST', body: JSON.stringify(fmt === 'csv' ? { format: 'csv', data: raw } : { format: 'json', items: JSON.parse(raw) }) });
      toast(`${r.inserted}건 등록 완료`);
    });
  } else if (tab === 'shop') {
    main.innerHTML = `<h2>쇼핑몰 관리 (추후 영카트형 확장 예약)</h2>
      <p style="color:var(--muted);">현재 <code>shop_enabled=0</code> 상태이므로 사용자 화면에는 노출되지 않습니다.</p>
      <div class="story-box"><h3>준비된 DB 확장 테이블</h3><ul>
        <li><code>shop_products</code> — 악보·굿즈·디지털 콘텐츠 상품 테이블</li>
        <li><code>shop_cart</code> — 회원 장바구니 테이블</li>
        <li><code>shop_orders</code> — 주문/결제 상태 관리 테이블</li>
        <li>추후 연동 예정: 쿠폰·포인트 결제 훅, 토스페이먼츠 / 포트원 / Stripe API</li>
      </ul></div>`;
  }
}

function renderStaticInfo(type) {
  const map = {
    about: ['사이트 소개', '뮤직포털은 전 세계의 명곡과 아티스트를 장르·시대·국가·테마로 탐색하고 오리지널 곡 이야기와 감상 포인트로 즐기는 글로벌 음악 디렉토리입니다.'],
    privacy: ['개인정보처리방침', '회원가입 시 최소한의 아이디·이름·닉네임·이메일만 수집하며, 비밀번호는 PBKDF2-SHA256 단방향 해시로 암호화합니다.'],
    terms: ['이용약관', '회원은 저작권을 침해하는 가사 전문이나 불법 복제 링크를 게시할 수 없습니다.'],
    contact: ['문의하기', '제휴, 콘텐츠 수정, 저작권 관련 문의는 운영팀으로 연락해 주세요.'],
  };
  const [title, body] = map[type] || map.about;
  root().innerHTML = `<div class="panel detail-layout"><h1>${title}</h1><p>${body}</p></div>`;
}

// =====================================================================
// Router & Global Bindings
// =====================================================================

async function renderRoute() {
  const path = location.pathname;
  const params = new URLSearchParams(location.search);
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
  } catch (err) {
    root().innerHTML = `<div class="panel"><h2>페이지를 불러올 수 없습니다</h2><p>${esc(err.message)}</p></div>`;
  }
}

document.addEventListener('click', (e) => {
  const link = e.target.closest('a[data-link]');
  if (!link) return;
  e.preventDefault();
  navigate(link.dataset.link);
});
window.addEventListener('popstate', renderRoute);

$('#themeToggleBtn').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('mp_theme', next);
});
$('#navLogout').addEventListener('click', async () => {
  await api('/api/auth/logout', { method: 'POST' });
  state.user = null; updateNavAuth(); toast('로그아웃되었습니다.'); navigate('/');
});

// 동라디오 Controls
$('#dongRadioBtn').addEventListener('click', openDongRadio);
$('#radioPrevBtn').addEventListener('click', () => playRadioTrack(state.radio.index - 1));
$('#radioNextBtn').addEventListener('click', () => playRadioTrack(state.radio.index + 1));
$('#radioPlayBtn').addEventListener('click', toggleRadioPlay);
$('#radioLikeBtn').addEventListener('click', async () => {
  if (!state.radio.current) return;
  if (!state.user) { toast('로그인 후 좋아한 음악에 담을 수 있습니다.'); return; }
  const r = await api(`/api/favorites/${state.radio.current.wr_id}`, { method: 'POST' });
  $('#radioLikeBtn').textContent = r.favorited ? '♥' : '♡';
  toast(r.favorited ? '즐겨찾기에 추가했습니다.' : '즐겨찾기에서 해제했습니다.');
});
$('#radioDrawerBtn').addEventListener('click', () => {
  state.radio.drawerOpen = !state.radio.drawerOpen;
  setVisible($('#radioDrawer'), state.radio.drawerOpen);
});
$('#radioDrawerClose').addEventListener('click', () => { state.radio.drawerOpen = false; setVisible($('#radioDrawer'), false); });
$('#radioCloseBtn').addEventListener('click', () => {
  state.radio.open = false; state.radio.playing = false;
  $('#radioIframe').src = '';
  setVisible($('#radioPlayerBar'), false);
  setVisible($('#radioDrawer'), false);
});
document.querySelectorAll('.rd-tab').forEach((btn) => btn.addEventListener('click', () => {
  state.radio.qTab = btn.dataset.qtab; renderRadioQueue();
}));

// Search Autocomplete
let suggestTimer;
$('#globalSearchInput').addEventListener('input', (e) => {
  const q = e.target.value.trim(); const box = $('#searchSuggest');
  clearTimeout(suggestTimer);
  if (!q) { setVisible(box, false); return; }
  suggestTimer = setTimeout(async () => {
    const d = await api(`/api/search/suggest?q=${encodeURIComponent(q)}`);
    box.innerHTML = [
      ...(d.artists || []).map((a) => `<a class="suggest-item" href="/artist/${esc(a.artist_slug)}" data-link="/artist/${esc(a.artist_slug)}"><img src="${esc(a.image_url)}" alt="" /><div><strong>${esc(a.name_ko)}</strong> (${esc(a.name_en)})</div></a>`),
      ...(d.songs || []).map((s) => `<a class="suggest-item" href="/song/${s.wr_id}" data-link="/song/${s.wr_id}"><img src="${ytThumb(s.wr_youtube_id)}" alt="" /><div><strong>${esc(s.wr_subject)}</strong> · ${esc(s.wr_artist)}</div></a>`),
    ].join('') || '<div class="suggest-item">검색 결과 없음</div>';
    setVisible(box, true);
  }, 180);
});
$('#globalSearchForm').addEventListener('submit', (e) => {
  e.preventDefault(); const q = $('#globalSearchInput').value.trim(); setVisible($('#searchSuggest'), false);
  if (q) navigate(`/discover?q=${encodeURIComponent(q)}`);
});

(async function init() {
  const savedTheme = localStorage.getItem('mp_theme');
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;
  try {
    const [me, st] = await Promise.all([api('/api/auth/me'), api('/api/settings')]);
    state.user = me.user;
    state.settings = st.settings || {};
    if (state.settings.site_name) $('#brandSiteName').textContent = state.settings.site_name;
  } catch { state.user = null; }
  updateNavAuth();
  await renderRoute();
})();
