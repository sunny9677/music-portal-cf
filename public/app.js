/* 뮤직 포털 v2 SPA 클라이언트 (Zero-dependency) */
const MUSIC_CATEGORIES = [
  '가요·K-POP', '팝', '록', 'R&B·힙합', '일렉트로닉·디스코',
  '댄스스포츠', '왈츠', '룸바', '지터벅', '트로트',
  '재즈·클래식', 'OST·뉴에이지', '곡 이야기·감상 포인트',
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
const LOCAL_HISTORY_KEY = 'mp_local_history_v2';

const state = {
  user: null,
  rankTab: 'top10',
  homeData: null,
};

const $ = (s, root = document) => root.querySelector(s);
const root = () => $('#appRoot');

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function ytThumb(id) {
  return id ? `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg` : '';
}

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  el.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.hidden = true; el.classList.add('hidden'); }, 2600);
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

function setVisible(el, show) {
  if (!el) return;
  el.hidden = !show;
  el.classList.toggle('hidden', !show);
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
  if (location.pathname + location.search !== path) {
    history.pushState({}, '', path);
  }
  renderRoute();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function songCardHtml(p) {
  return `<a class="song-card" href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">
    ${p.wr_youtube_id ? `<img src="${ytThumb(p.wr_youtube_id)}" alt="${esc(p.wr_subject)}" loading="lazy" />` : ''}
    <div class="song-card-body">
      <div class="song-card-title">${esc(p.wr_subject)}</div>
      <div class="song-card-artist">${esc(p.wr_artist || '-')}</div>
      <div class="song-card-meta"><span>${esc(p.ca_name)}</span><span>조회 ${p.wr_hit || 0}</span></div>
    </div>
  </a>`;
}

// =====================================================================
// Views
// =====================================================================

async function renderHome() {
  const data = await api('/api/home');
  state.homeData = data;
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
          ${h.wr_youtube_id ? `<a href="/song/${h.wr_id}" data-link="/song/${h.wr_id}"><img class="hero-thumb" src="${ytThumb(h.wr_youtube_id)}" alt="${esc(h.wr_subject)}" /></a>` : ''}
        </section>` : ''}

        <section class="panel">
          <div class="panel-head">
            <h2>인기 아티스트 (ㄱ~ㅎ · A~Z)</h2>
            <a class="more-link" href="/artists" data-link="/artists">전체 아티스트 →</a>
          </div>
          <div class="index-bar">${initKoBtns} ${initEnBtns}</div>
          <div class="artist-shelf">
            ${(data.artists || []).map((a) => `
              <a class="artist-circle" href="/artist/${esc(a.artist_slug)}" data-link="/artist/${esc(a.artist_slug)}">
                <img src="${esc(a.image_url)}" alt="${esc(a.name_ko)}" loading="lazy" />
                <div>${esc(a.name_ko)}</div>
                <span>${esc(a.name_en)}</span>
              </a>`).join('')}
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><h2>지금 인기 있는 곡</h2><a class="more-link" href="/charts?tab=top200" data-link="/charts?tab=top200">차트 전체 →</a></div>
          <div class="card-shelf">${(data.shelves.popular || []).map(songCardHtml).join('')}</div>
        </section>

        <section class="panel">
          <div class="panel-head"><h2>1970s ~ 1990s 레전드 명곡</h2><a class="more-link" href="/eras" data-link="/eras">시대관 →</a></div>
          <div class="card-shelf">${(data.shelves.retro || []).map(songCardHtml).join('')}</div>
        </section>

        <section class="panel">
          <div class="panel-head"><h2>댄스스포츠 연습곡 (왈츠·룸바·지터벅)</h2><a class="more-link" href="/charts?tab=genre&filter=${encodeURIComponent('댄스스포츠')}" data-link="/charts?tab=genre&filter=${encodeURIComponent('댄스스포츠')}">더 보기 →</a></div>
          <div class="card-shelf">${(data.shelves.dance || []).map(songCardHtml).join('')}</div>
        </section>

        <section class="panel">
          <div class="panel-head"><h2>국가별 · 글로벌 명곡</h2><a class="more-link" href="/discover?tab=trending" data-link="/discover?tab=trending">발견 →</a></div>
          <div class="card-shelf">${(data.shelves.global || []).map(songCardHtml).join('')}</div>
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
    </div>
  `;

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
    return (ranking.latest || []).map((p, i) => `
      <li class="rank-item"><span class="rank-num">${i + 1}</span>
        <a class="rank-info" href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">
          <span class="rank-title">${esc(p.wr_subject)}</span>
          <span class="rank-sub">${esc(p.wr_artist || p.ca_name)}</span>
        </a>
      </li>`).join('');
  }
  if (tab === 'comments') {
    return (ranking.comments || []).map((c) => `
      <li class="rank-item">
        <a class="rank-info" href="/song/${c.wr_id}" data-link="/song/${c.wr_id}">
          <span class="rank-title">${esc(c.co_content)}</span>
          <span class="rank-sub">${esc(c.mb_nick || '회원')} · ${esc(c.wr_subject)}</span>
        </a>
      </li>`).join('');
  }
  return (ranking.top10 || []).map((p, i) => `
    <li class="rank-item"><span class="rank-num">${i + 1}</span>
      <a class="rank-info" href="/song/${p.wr_id}" data-link="/song/${p.wr_id}">
        <span class="rank-title">${esc(p.wr_subject)}</span>
        <span class="rank-sub">${esc(p.wr_artist)} · ${p.wr_hit}</span>
      </a>
    </li>`).join('');
}

async function renderCharts(params) {
  const tab = params.get('tab') || 'top200';
  const filter = params.get('filter') || '';
  const data = await api(`/api/charts?tab=${encodeURIComponent(tab)}&filter=${encodeURIComponent(filter)}`);

  root().innerHTML = `
    <div class="panel">
      <div class="panel-head"><h2>차트관</h2></div>
      <div class="sub-tabs">
        <a class="tab-btn ${tab === 'top200' ? 'active' : ''}" href="/charts?tab=top200" data-link="/charts?tab=top200">TOP 200</a>
        <a class="tab-btn ${tab === 'genre' ? 'active' : ''}" href="/charts?tab=genre&filter=${encodeURIComponent(data.genres[0]?.ca_name || '')}" data-link="/charts?tab=genre&filter=${encodeURIComponent(data.genres[0]?.ca_name || '')}">장르별</a>
        <a class="tab-btn ${tab === 'era' ? 'active' : ''}" href="/charts?tab=era&filter=${encodeURIComponent(data.eras[0]?.era_decade || '')}" data-link="/charts?tab=era&filter=${encodeURIComponent(data.eras[0]?.era_decade || '')}">시대별</a>
        <a class="tab-btn ${tab === 'mv' ? 'active' : ''}" href="/charts?tab=mv" data-link="/charts?tab=mv">뮤직비디오</a>
      </div>
      ${tab === 'genre' ? `<div class="tag-cloud">${data.genres.map((g) => `<a class="idx-btn ${filter === g.ca_name ? 'active' : ''}" href="/charts?tab=genre&filter=${encodeURIComponent(g.ca_name)}" data-link="/charts?tab=genre&filter=${encodeURIComponent(g.ca_name)}">${esc(g.ca_name)} (${g.cnt})</a>`).join('')}</div>` : ''}
      ${tab === 'era' ? `<div class="tag-cloud">${data.eras.map((e) => `<a class="idx-btn ${filter === e.era_decade ? 'active' : ''}" href="/charts?tab=era&filter=${encodeURIComponent(e.era_decade)}" data-link="/charts?tab=era&filter=${encodeURIComponent(e.era_decade)}">${esc(e.era_decade)} (${e.cnt})</a>`).join('')}</div>` : ''}
      <div class="card-grid">${(data.items || []).map(songCardHtml).join('') || '<p>조건에 맞는 곡이 없습니다.</p>'}</div>
    </div>
  `;
}

async function renderArtists(params) {
  const ko = params.get('initial_ko') || '';
  const en = params.get('initial_en') || '';
  const q = params.get('q') || '';
  const data = await api(`/api/artists?initial_ko=${encodeURIComponent(ko)}&initial_en=${encodeURIComponent(en)}&q=${encodeURIComponent(q)}`);

  root().innerHTML = `
    <div class="panel">
      <div class="panel-head"><h2>글로벌 아티스트 디렉토리</h2></div>
      <div class="index-bar">
        <a class="idx-btn ${!ko && !en ? 'active' : ''}" href="/artists" data-link="/artists">전체</a>
        ${KO_INITIALS.map((c) => `<a class="idx-btn ${ko === c ? 'active' : ''}" href="/artists?initial_ko=${encodeURIComponent(c)}" data-link="/artists?initial_ko=${encodeURIComponent(c)}">${c}</a>`).join('')}
        ${EN_INITIALS.map((c) => `<a class="idx-btn ${en === c ? 'active' : ''}" href="/artists?initial_en=${c}" data-link="/artists?initial_en=${c}">${c}</a>`).join('')}
      </div>
      <div class="card-grid">
        ${(data.artists || []).map((a) => `
          <a class="song-card" href="/artist/${esc(a.artist_slug)}" data-link="/artist/${esc(a.artist_slug)}">
            <img src="${esc(a.image_url)}" alt="${esc(a.name_ko)}" loading="lazy" />
            <div class="song-card-body">
              <div class="song-card-title">${esc(a.name_ko)}</div>
              <div class="song-card-artist">${esc(a.name_en)} · ${esc(a.country)}</div>
            </div>
          </a>`).join('') || '<p>해당 색인에 등록된 아티스트가 없습니다.</p>'}
      </div>
    </div>
  `;
}

async function renderArtistDetail(slug) {
  const data = await api(`/api/artists/${encodeURIComponent(slug)}`);
  const a = data.artist;
  root().innerHTML = `
    <div class="panel">
      <div class="hero-banner">
        <div>
          <div class="hero-kicker">${esc(a.continent)} · ${esc(a.country)} · ${esc(a.artist_type)}</div>
          <h1>${esc(a.name_ko)}</h1>
          <div class="hero-artist">${esc(a.name_en)}${a.name_local && a.name_local !== a.name_ko ? ` / ${esc(a.name_local)}` : ''}</div>
          <p class="hero-story">${esc(a.bio)}</p>
        </div>
        <img class="hero-thumb" src="${esc(a.image_url)}" alt="${esc(a.name_ko)}" />
      </div>
      <h2>대표곡 · 발표연도별 목록 (${data.songs.length})</h2>
      <div class="card-grid">${(data.songs || []).map(songCardHtml).join('')}</div>
    </div>
  `;
}

async function renderEras() {
  const data = await api('/api/eras');
  root().innerHTML = `
    <div class="panel">
      <div class="panel-head"><h2>시대관 · 연도별 스토리 아카이브</h2></div>
      <div class="tag-cloud">${(data.decades || []).map((d) => `<a class="idx-btn" href="/charts?tab=era&filter=${encodeURIComponent(d.era_decade)}" data-link="/charts?tab=era&filter=${encodeURIComponent(d.era_decade)}">${esc(d.era_decade)} (${d.cnt}곡)</a>`).join('')}</div>
      ${(data.stories || []).map((e) => `
        <article class="era-card">
          <div class="era-year-badge"><strong>${e.year}</strong><span>${esc(e.era_decade)}</span></div>
          <div>
            <span class="pill">${esc(e.category_label)}</span>
            <h3 style="margin:6px 0">${esc(e.keyword_title)}</h3>
            <p style="margin:0 0 10px; font-size:14px;">${esc(e.story_text)}</p>
            ${e.featured_wr_id ? `<a class="btn btn-accent" href="/song/${e.featured_wr_id}" data-link="/song/${e.featured_wr_id}">▶ ${esc(e.wr_subject)} 바로 듣기</a>` : ''}
          </div>
          ${e.wr_youtube_id ? `<a href="/song/${e.featured_wr_id}" data-link="/song/${e.featured_wr_id}"><img class="era-thumb" src="${ytThumb(e.wr_youtube_id)}" alt="${esc(e.wr_subject)}" loading="lazy" /></a>` : ''}
        </article>`).join('')}
    </div>
  `;
}

async function renderDiscovery(params) {
  const tab = params.get('tab') || 'recommended';
  const tag = params.get('tag') || '';
  const q = params.get('q') || '';

  if (q) {
    const res = await api(`/api/posts?q=${encodeURIComponent(q)}&limit=40`);
    root().innerHTML = `<div class="panel"><div class="panel-head"><h2>"${esc(q)}" 통합 검색 결과 (${res.total})</h2></div><div class="card-grid">${res.posts.map(songCardHtml).join('') || '<p>검색 결과가 없습니다.</p>'}</div></div>`;
    return;
  }
  if (tab === 'history') {
    const list = getLocalHistory();
    root().innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>발견 · 최근 들은 곡 / 본 글 히스토리</h2></div>
        ${renderDiscoveryTabs(tab)}
        <div class="card-grid">${list.map(songCardHtml).join('') || '<p>아직 감상한 곡이 없습니다.</p>'}</div>
      </div>`;
    return;
  }
  const data = await api(`/api/discovery?tab=${encodeURIComponent(tab)}&tag=${encodeURIComponent(tag)}`);
  root().innerHTML = `
    <div class="panel">
      <div class="panel-head"><h2>발견</h2></div>
      ${renderDiscoveryTabs(tab)}
      ${tab === 'tags' ? `<div class="tag-cloud">${data.tags.map((t) => `<a class="idx-btn ${tag === t.name ? 'active' : ''}" href="/discover?tab=tags&tag=${encodeURIComponent(t.name)}" data-link="/discover?tab=tags&tag=${encodeURIComponent(t.name)}">#${esc(t.name)} (${t.cnt})</a>`).join('')}</div>` : ''}
      <div class="card-grid">${data.items.map(songCardHtml).join('')}</div>
    </div>`;
}

function renderDiscoveryTabs(active) {
  return `<div class="sub-tabs">
    <a class="tab-btn ${active === 'recommended' ? 'active' : ''}" href="/discover?tab=recommended" data-link="/discover?tab=recommended">추천</a>
    <a class="tab-btn ${active === 'trending' ? 'active' : ''}" href="/discover?tab=trending" data-link="/discover?tab=trending">인기</a>
    <a class="tab-btn ${active === 'tags' ? 'active' : ''}" href="/discover?tab=tags" data-link="/discover?tab=tags">태그</a>
    <a class="tab-btn ${active === 'history' ? 'active' : ''}" href="/discover?tab=history" data-link="/discover?tab=history">히스토리</a>
  </div>`;
}

async function renderBoard(boTable) {
  const [{ boards }, postsRes] = await Promise.all([api('/api/boards'), api(`/api/posts?bo_table=${encodeURIComponent(boTable)}&limit=30`)]);
  const info = boards.find((b) => b.bo_table === boTable) || { bo_subject: boTable, bo_desc: '' };
  root().innerHTML = `
    <div class="panel">
      <div class="panel-head"><h2>매거진 · ${esc(info.bo_subject)}</h2></div>
      <div class="sub-tabs">
        ${MAGAZINE_BOARDS.map((b) => `<a class="tab-btn ${b.id === boTable ? 'active' : ''}" href="/board/${b.id}" data-link="/board/${b.id}">${esc(b.label)}</a>`).join('')}
      </div>
      <p style="color:var(--muted); margin-top:0;">${esc(info.bo_desc)}</p>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>분류</th><th>제목</th><th>작성자</th><th>조회</th><th>등록일</th></tr></thead>
          <tbody>
            ${postsRes.posts.map((p) => `<tr><td><span class="pill">${esc(p.ca_name)}</span></td><td><a href="/song/${p.wr_id}" data-link="/song/${p.wr_id}"><strong>${esc(p.wr_subject)}</strong></a></td><td>${esc(p.mb_nick || '에디터')}</td><td>${p.wr_hit}</td><td>${String(p.created_at).slice(0, 10)}</td></tr>`).join('') || '<tr><td colspan="5">등록된 글이 없습니다.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>`;
}

async function renderSongDetail(wrId) {
  const data = await api(`/api/posts/${wrId}`);
  const p = data.post;
  saveLocalHistory(p);
  api(`/api/posts/${wrId}/play`, { method: 'POST' }).catch(() => {});

  // CRITICAL BUG FIX: Strictly hide Edit/Delete for logged-out users or non-owners/non-admins
  const canEdit = Boolean(state.user && (state.user.mb_id === p.mb_id || state.user.mb_level >= 10));
  const qLyrics = encodeURIComponent(`${p.wr_artist} ${p.wr_subject} 가사`);
  const qGenius = encodeURIComponent(`${p.wr_artist} ${p.wr_subject} lyrics`);

  root().innerHTML = `
    <div class="detail-layout">
      <div class="panel">
        <div class="detail-top">
          <a href="/" data-link="/" class="btn">← 홈으로</a>
          ${canEdit ? `<div class="detail-owner-actions" id="detailOwnerActions">
            <a href="/write?edit=${p.wr_id}" data-link="/write?edit=${p.wr_id}" class="btn">수정</a>
            <button type="button" id="btnDeletePost" class="btn btn-danger">삭제</button>
          </div>` : ''}
        </div>

        <span class="pill">${esc(p.ca_name)}</span>
        ${p.era_decade ? `<span class="pill">${esc(p.era_decade)}</span>` : ''}
        <h1 style="margin:8px 0 4px;">${esc(p.wr_subject)}</h1>
        <p style="margin:0 0 12px; color:var(--muted); font-size:14px;">
          ${p.artist_slug ? `<a href="/artist/${esc(p.artist_slug)}" data-link="/artist/${esc(p.artist_slug)}"><strong>${esc(p.wr_artist)}</strong></a>` : `<strong>${esc(p.wr_artist || '-')}</strong>`}
          · 조회 ${p.wr_hit} · 좋아요 <span id="likeCount">${p.like_count || 0}</span>
        </p>

        <div style="margin-bottom:10px; display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" id="btnFavToggle" class="btn">${data.is_favorited ? '♥ 좋아한 음악 해제' : '♡ 좋아한 음악 담기'}</button>
        </div>

        ${p.wr_youtube_id ? `<div class="video-wrap"><iframe src="https://www.youtube.com/embed/${encodeURIComponent(p.wr_youtube_id)}?rel=0" title="${esc(p.wr_subject)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>` : ''}

        <div class="story-box">
          <h3>곡 이야기 · 배경 스토리</h3>
          <p style="margin:0; white-space:pre-wrap;">${esc(p.story_text || p.wr_content || '등록된 해설이 없습니다.')}</p>
        </div>
        ${p.listening_points ? `<div class="story-box"><h3>감상 포인트 · 추천 이유</h3><p style="margin:0; white-space:pre-wrap;">${esc(p.listening_points)}</p></div>` : ''}

        <div class="story-box">
          <h3>가사 검색 외부 연결 (저작권 보호)</h3>
          <p style="margin:0; font-size:12.5px; color:var(--muted);">본 포털은 저작권 보호를 위해 가사 전문을 게재하지 않으며, 공식 검색 링크를 제공합니다.</p>
          <div class="lyrics-links">
            <a class="ext-link" href="https://search.naver.com/search.naver?query=${qLyrics}" target="_blank" rel="noopener noreferrer">네이버 가사 검색 ↗</a>
            <a class="ext-link" href="https://www.google.com/search?q=${qLyrics}" target="_blank" rel="noopener noreferrer">Google 가사 검색 ↗</a>
            <a class="ext-link" href="https://genius.com/search?q=${qGenius}" target="_blank" rel="noopener noreferrer">Genius (해외 곡) ↗</a>
          </div>
        </div>
      </div>

      <div class="panel">
        <h2>댓글 (${data.comments.length})</h2>
        <div>
          ${data.comments.map((c) => {
            const canDelCmt = Boolean(state.user && (state.user.mb_id === c.mb_id || state.user.mb_level >= 10));
            return `<div class="comment-item">
              <div class="comment-head">
                <span><strong>${esc(c.mb_nick || c.mb_id)}</strong> · ${esc(c.created_at)}</span>
                ${canDelCmt ? `<button type="button" class="btn btn-danger" data-del-cmt="${c.co_id}">삭제</button>` : ''}
              </div>
              <div>${esc(c.co_content)}</div>
            </div>`;
          }).join('') || '<p style="color:var(--muted);">첫 댓글을 남겨보세요.</p>'}
        </div>
        <form id="commentForm" class="stack-form" style="margin-top:12px;">
          <textarea id="commentInput" rows="3" placeholder="로그인 후 댓글을 작성할 수 있습니다. (+5 포인트)"></textarea>
          <button type="submit" class="btn btn-accent">댓글 등록</button>
        </form>
      </div>

      ${data.related?.length ? `<div class="panel"><h2>비슷한 추천 곡</h2><div class="card-grid">${data.related.map(songCardHtml).join('')}</div></div>` : ''}
    </div>
  `;

  if (canEdit) {
    $('#btnDeletePost')?.addEventListener('click', async () => {
      if (!confirm('정말 삭제할까요?')) return;
      await api(`/api/posts/${p.wr_id}`, { method: 'DELETE' });
      toast('삭제되었습니다.');
      navigate('/');
    });
  }

  $('#btnFavToggle')?.addEventListener('click', async () => {
    if (!state.user) { toast('로그인 후 좋아한 음악에 담을 수 있습니다.'); navigate('/login'); return; }
    const res = await api(`/api/favorites/${p.wr_id}`, { method: 'POST' });
    $('#btnFavToggle').textContent = res.favorited ? '♥ 좋아한 음악 해제' : '♡ 좋아한 음악 담기';
    const cnt = Number($('#likeCount').textContent || '0') + (res.favorited ? 1 : -1);
    $('#likeCount').textContent = String(Math.max(0, cnt));
  });

  root().querySelectorAll('[data-del-cmt]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('댓글을 삭제할까요?')) return;
      await api(`/api/comments/${btn.dataset.delCmt}`, { method: 'DELETE' });
      toast('댓글이 삭제되었습니다.');
      renderSongDetail(wrId);
    });
  });

  $('#commentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.user) { toast('로그인 후 댓글을 등록하세요.'); navigate('/login'); return; }
    const co_content = $('#commentInput').value.trim();
    if (!co_content) return;
    await api(`/api/posts/${wrId}/comments`, { method: 'POST', body: JSON.stringify({ co_content }) });
    toast('댓글 등록! (+5 포인트)');
    renderSongDetail(wrId);
  });
}

async function renderMyMusic(params) {
  if (!state.user) { navigate('/login'); return; }
  const tab = params.get('tab') || 'recommended';
  const data = await api('/api/my/music');

  root().innerHTML = `
    <div class="panel">
      <div class="panel-head"><h2>내 음악 (구매 메뉴 제외 5종)</h2></div>
      <div class="sub-tabs">
        <a class="tab-btn ${tab === 'recommended' ? 'active' : ''}" href="/my-music?tab=recommended" data-link="/my-music?tab=recommended">맞춤 추천</a>
        <a class="tab-btn ${tab === 'recent' ? 'active' : ''}" href="/my-music?tab=recent" data-link="/my-music?tab=recent">최근 들은 곡</a>
        <a class="tab-btn ${tab === 'most_played' ? 'active' : ''}" href="/my-music?tab=most_played" data-link="/my-music?tab=most_played">가장 많이 들은 곡</a>
        <a class="tab-btn ${tab === 'favorites' ? 'active' : ''}" href="/my-music?tab=favorites" data-link="/my-music?tab=favorites">좋아한 음악</a>
        <a class="tab-btn ${tab === 'playlists' ? 'active' : ''}" href="/my-music?tab=playlists" data-link="/my-music?tab=playlists">내 앨범</a>
      </div>
      ${tab === 'playlists'
        ? `<form id="newPlForm" class="stack-form" style="max-width:420px; margin-bottom:16px;">
             <input type="text" id="plTitle" placeholder="새 앨범(플레이리스트) 이름" required />
             <button type="submit" class="btn btn-accent">앨범 만들기</button>
           </form>
           <div class="card-grid">${(data.playlists || []).map((pl) => `<div class="story-box"><h3>${esc(pl.pl_title)}</h3><p style="margin:0; font-size:12px; color:var(--muted);">수록곡 ${pl.item_count || 0}곡</p></div>`).join('') || '<p>만든 앨범이 없습니다.</p>'}</div>`
        : `<div class="card-grid">${(data[tab] || []).map(songCardHtml).join('') || '<p>아직 기록된 곡이 없습니다.</p>'}</div>`}
    </div>`;

  $('#newPlForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await api('/api/playlists', { method: 'POST', body: JSON.stringify({ pl_title: $('#plTitle').value.trim() }) });
    toast('새 앨범이 생성되었습니다.');
    renderMyMusic(params);
  });
}

function renderLogin() {
  root().innerHTML = `
    <div class="two-col">
      <div class="panel"><h2>로그인</h2>
        <form id="loginForm" class="stack-form">
          <label>아이디 <input id="loginId" required /></label>
          <label>비밀번호 <input id="loginPw" type="password" required /></label>
          <button class="btn btn-accent" type="submit">로그인</button>
        </form>
      </div>
      <div class="panel"><h2>회원가입 (+100 포인트)</h2>
        <form id="regForm" class="stack-form">
          <label>아이디 <input id="regId" required /></label>
          <label>비밀번호 (8자 이상) <input id="regPw" type="password" required minlength="8" /></label>
          <label>이름 <input id="regName" required /></label>
          <label>닉네임 <input id="regNick" required /></label>
          <label>이메일 <input id="regEmail" type="email" required /></label>
          <button class="btn btn-primary" type="submit">가입하기</button>
        </form>
      </div>
    </div>`;
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const d = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ mb_id: $('#loginId').value.trim(), mb_password: $('#loginPw').value }) });
      state.user = d.user; updateNavAuth(); toast(`${d.user.mb_nick}님 환영합니다!`); navigate('/');
    } catch (err) { toast(err.message); }
  });
  $('#regForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const d = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ mb_id: $('#regId').value.trim(), mb_password: $('#regPw').value, mb_name: $('#regName').value.trim(), mb_nick: $('#regNick').value.trim(), mb_email: $('#regEmail').value.trim() }) });
      state.user = d.user; updateNavAuth(); toast('회원가입 완료! (+100 포인트)'); navigate('/');
    } catch (err) { toast(err.message); }
  });
}

async function renderWrite(params) {
  if (!state.user) { navigate('/login'); return; }
  const editId = params.get('edit');
  let post = null;
  if (editId) post = (await api(`/api/posts/${editId}`)).post;

  root().innerHTML = `<div class="panel detail-layout">
    <h2>${post ? '곡 정보 수정' : '새 곡 등록 (+20 포인트)'}</h2>
    <form id="writeForm" class="stack-form">
      <label>분류 <select id="wCat">${MUSIC_CATEGORIES.map((c) => `<option value="${esc(c)}" ${post?.ca_name === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
      <label>곡 제목 * <input id="wTitle" required value="${esc(post?.wr_subject || '')}" /></label>
      <label>아티스트 <input id="wArtist" value="${esc(post?.wr_artist || '')}" /></label>
      <label>국가코드 (KR/US/GB/JP 등) <input id="wCountry" value="${esc(post?.country || 'KR')}" /></label>
      <label>발표연도 <input id="wYear" type="number" value="${esc(post?.release_year || '')}" placeholder="예: 1982" /></label>
      <label>태그 (쉼표 구분) <input id="wTags" value="${esc(post?.tags || '')}" placeholder="드라이브,레트로,감성" /></label>
      <label>YouTube URL 또는 11자리 영상 ID <input id="wYt" value="${esc(post?.wr_youtube_url || post?.wr_youtube_id || '')}" /></label>
      <label>곡 이야기 · 배경 스토리 <textarea id="wStory" rows="4">${esc(post?.story_text || '')}</textarea></label>
      <label>감상 포인트 · 추천 이유 <textarea id="wListen" rows="3">${esc(post?.listening_points || '')}</textarea></label>
      <button type="submit" class="btn btn-accent">저장하기</button>
    </form>
  </div>`;

  $('#writeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      bo_table: 'music',
      ca_name: $('#wCat').value,
      wr_subject: $('#wTitle').value.trim(),
      wr_artist: $('#wArtist').value.trim(),
      country: $('#wCountry').value.trim(),
      release_year: $('#wYear').value ? Number($('#wYear').value) : null,
      tags: $('#wTags').value.trim(),
      wr_youtube_url: $('#wYt').value.trim(),
      story_text: $('#wStory').value.trim(),
      listening_points: $('#wListen').value.trim(),
    };
    try {
      if (post) {
        await api(`/api/posts/${post.wr_id}`, { method: 'PUT', body: JSON.stringify(payload) });
        toast('수정되었습니다.');
        navigate(`/song/${post.wr_id}`);
      } else {
        const res = await api('/api/posts', { method: 'POST', body: JSON.stringify(payload) });
        toast('등록되었습니다! (+20 포인트)');
        navigate(`/song/${res.wr_id}`);
      }
    } catch (err) { toast(err.message); }
  });
}

async function renderAccount() {
  const d = await api('/api/auth/me');
  if (!d.user) { navigate('/login'); return; }
  const u = d.user;
  root().innerHTML = `
    <div class="two-col">
      <div class="panel"><h2>내 계정</h2>
        <p><strong>${esc(u.mb_nick)}</strong> (${esc(u.mb_id)}) · 레벨 ${u.mb_level} · ${u.mb_point.toLocaleString()} P</p>
        <h3>비밀번호 변경</h3>
        <form id="pwForm" class="stack-form">
          <label>현재 비밀번호 <input id="curPw" type="password" required /></label>
          <label>새 비밀번호 (8자 이상) <input id="newPw" type="password" minlength="8" required /></label>
          <button class="btn btn-accent" type="submit">변경하기</button>
        </form>
      </div>
      <div class="panel"><h2>포인트 로그</h2>
        <table class="data-table"><thead><tr><th>내역</th><th>포인트</th><th>일시</th></tr></thead>
        <tbody>${(d.point_logs || []).map((l) => `<tr><td>${esc(l.po_content)}</td><td>${l.po_point}</td><td>${String(l.created_at).slice(0, 10)}</td></tr>`).join('') || '<tr><td colspan="3">내역 없음</td></tr>'}</tbody></table>
      </div>
    </div>`;
  $('#pwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/auth/password', { method: 'POST', body: JSON.stringify({ current_password: $('#curPw').value, new_password: $('#newPw').value }) });
      toast('비밀번호가 변경되었습니다.'); $('#pwForm').reset();
    } catch (err) { toast(err.message); }
  });
}

async function renderAdmin() {
  if (!state.user || state.user.mb_level < 10) { toast('관리자 권한이 필요합니다.'); navigate('/'); return; }
  const data = await api('/api/admin/members');
  root().innerHTML = `
    <div class="panel">
      <div class="panel-head"><h2>관리자 센터</h2><button type="button" id="btnCheckYt" class="btn btn-accent">YouTube 깨진 영상 일괄 점검 (20건)</button></div>
      <div id="ytCheckResult" style="font-size:12.5px; margin-bottom:10px; color:var(--muted);"></div>
      <h3>회원 관리</h3>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>아이디</th><th>닉네임</th><th>레벨</th><th>포인트</th><th>상태</th></tr></thead>
      <tbody>${data.members.map((m) => `<tr><td>${esc(m.mb_id)}</td><td>${esc(m.mb_nick)}</td><td>${m.mb_level}</td><td>${m.mb_point}</td><td>${esc(m.mb_status)}</td></tr>`).join('')}</tbody></table></div>
    </div>
    <div class="panel">
      <h3>CSV / JSON 일괄 등록</h3>
      <form id="importForm" class="stack-form">
        <select id="impFmt"><option value="csv">CSV</option><option value="json">JSON 배열</option></select>
        <textarea id="impData" rows="5" placeholder='wr_subject,wr_artist,ca_name,wr_youtube_id,release_year'></textarea>
        <button type="submit" class="btn btn-primary">일괄 가져오기</button>
      </form>
    </div>`;
  $('#btnCheckYt').addEventListener('click', async () => {
    $('#ytCheckResult').textContent = 'YouTube oEmbed 점검 중...';
    const res = await api('/api/admin/check-youtube', { method: 'POST' });
    const broken = res.checked.filter((c) => c.status === 'broken').length;
    $('#ytCheckResult').textContent = `점검 완료: ${res.checked.length}건 중 깨진 영상 ${broken}건`;
  });
  $('#importForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fmt = $('#impFmt').value;
    const raw = $('#impData').value.trim();
    const payload = fmt === 'csv' ? { format: 'csv', data: raw } : { format: 'json', items: JSON.parse(raw) };
    const res = await api('/api/admin/import', { method: 'POST', body: JSON.stringify(payload) });
    toast(`${res.inserted}건 등록 완료!`);
  });
}

function renderStaticInfo(type) {
  const map = {
    about: ['사이트 소개', '뮤직포털은 전 세계의 명곡과 아티스트를 장르·시대·국가·테마로 탐색하고 오리지널 곡 이야기와 감상 포인트로 즐기는 글로벌 음악 디렉토리입니다.'],
    privacy: ['개인정보처리방침', '회원가입 시 최소한의 아이디·이름·닉네임·이메일만 수집하며, 비밀번호는 PBKDF2-SHA256 단방향 해시로 암호화하여 저장합니다.'],
    terms: ['이용약관', '회원은 저작권을 침해하는 가사 전문이나 불법 복제 링크를 게시할 수 없으며, 공식 YouTube 임베드 ID와 오리지널 감상평을 작성해야 합니다.'],
    contact: ['문의하기', '제휴, 콘텐츠 수정, 저작권 관련 문의는 운영팀 이메일로 연락해 주세요.'],
  };
  const [title, body] = map[type] || map.about;
  root().innerHTML = `<div class="panel detail-layout"><h1>${title}</h1><p>${body}</p></div>`;
}

// =====================================================================
// Router & Global Listeners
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
    else if (path === '/admin') await renderAdmin();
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
  state.user = null;
  updateNavAuth();
  toast('로그아웃되었습니다.');
  navigate('/');
});

let suggestTimer;
$('#globalSearchInput').addEventListener('input', (e) => {
  const q = e.target.value.trim();
  const box = $('#searchSuggest');
  clearTimeout(suggestTimer);
  if (!q) { setVisible(box, false); return; }
  suggestTimer = setTimeout(async () => {
    const d = await api(`/api/search/suggest?q=${encodeURIComponent(q)}`);
    const items = [
      ...(d.artists || []).map((a) => `<a class="suggest-item" href="/artist/${esc(a.artist_slug)}" data-link="/artist/${esc(a.artist_slug)}"><img src="${esc(a.image_url)}" alt="" /><div><strong>${esc(a.name_ko)}</strong> (${esc(a.name_en)})</div></a>`),
      ...(d.songs || []).map((s) => `<a class="suggest-item" href="/song/${s.wr_id}" data-link="/song/${s.wr_id}"><img src="${ytThumb(s.wr_youtube_id)}" alt="" /><div><strong>${esc(s.wr_subject)}</strong> · ${esc(s.wr_artist)}</div></a>`),
    ];
    box.innerHTML = items.join('') || '<div class="suggest-item">검색 결과 없음</div>';
    setVisible(box, true);
  }, 180);
});

$('#globalSearchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = $('#globalSearchInput').value.trim();
  setVisible($('#searchSuggest'), false);
  if (q) navigate(`/discover?q=${encodeURIComponent(q)}`);
});

(async function init() {
  const savedTheme = localStorage.getItem('mp_theme');
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;
  try { state.user = (await api('/api/auth/me')).user; } catch { state.user = null; }
  updateNavAuth();
  await renderRoute();
})();
