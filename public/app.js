const CATEGORIES = [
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

const state = {
  user: null,
  currentCategory: '전체',
  currentQuery: '',
  currentPage: 1,
  currentPost: null,
  categoryCounts: {},
};

const $ = (sel) => document.querySelector(sel);

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtDate(iso) {
  if (!iso) return '-';
  return String(iso).slice(0, 10);
}

let toastTimer;
function showToast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2800);
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `요청 실패 (${res.status})`);
  return data;
}

function showView(name) {
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  const target = $(`#view-${name}`);
  if (target) target.classList.add('active');
  if (name === 'detail') window.scrollTo({ top: 0, behavior: 'smooth' });
  if (name !== 'detail') {
    const iframe = $('#detailYoutubeIframe');
    if (iframe) iframe.src = '';
  }
}

function updateNav() {
  const loggedIn = Boolean(state.user);
  $('#navLoginBtn').hidden = loggedIn;
  $('#navLogoutBtn').hidden = !loggedIn;
  $('#navProfileBtn').hidden = !loggedIn;
  $('#navAdminBtn').hidden = !(loggedIn && state.user.mb_level >= 10);
}

function populateCategorySelects() {
  const searchSel = $('#searchCategory');
  const postSel = $('#postCategory');
  searchSel.innerHTML = `<option value="전체">전체 분류</option>` +
    CATEGORIES.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  postSel.innerHTML = CATEGORIES.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
}

function renderCategoryGrid() {
  const allTotal = Object.values(state.categoryCounts).reduce((a, b) => a + b, 0);
  const items = [{ name: '전체', cnt: allTotal }, ...CATEGORIES.map((c) => ({ name: c, cnt: state.categoryCounts[c] || 0 }))];
  $('#categoryGrid').innerHTML = items
    .map(
      (it) => `<button type="button" class="cat-tile ${state.currentCategory === it.name ? 'active' : ''}" data-cat="${esc(it.name)}">
        <span>${esc(it.name)}</span>
        <span class="cnt">${it.cnt}</span>
      </button>`
    )
    .join('');

  document.querySelectorAll('.cat-tile').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.currentCategory = btn.dataset.cat;
      state.currentPage = 1;
      $('#searchCategory').value = state.currentCategory;
      loadPosts();
    });
  });
}

async function fetchMe() {
  try {
    const data = await api('/api/auth/me');
    state.user = data.user;
    updateNav();
    return data;
  } catch {
    state.user = null;
    updateNav();
    return { user: null, point_logs: [] };
  }
}

async function loadPosts() {
  const params = new URLSearchParams({
    bo_table: 'music',
    page: String(state.currentPage),
    limit: '15',
  });
  if (state.currentCategory && state.currentCategory !== '전체') {
    params.set('ca_name', state.currentCategory);
  }
  if (state.currentQuery) params.set('q', state.currentQuery);

  const data = await api(`/api/posts?${params.toString()}`);
  state.categoryCounts = {};
  (data.categories || []).forEach((c) => { state.categoryCounts[c.ca_name] = c.cnt; });
  renderCategoryGrid();

  $('#totalCountBadge').textContent = `총 ${data.total}곡`;
  $('#listTitle').textContent = state.currentQuery
    ? `"${state.currentQuery}" 검색 결과`
    : state.currentCategory === '전체'
      ? '전체 최신 등록곡'
      : `${state.currentCategory} 목록`;

  const tbody = $('#postListBody');
  if (!data.posts.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-row">등록된 곡이 없습니다.</td></tr>`;
  } else {
    tbody.innerHTML = data.posts
      .map(
        (p) => `<tr>
          <td class="col-no">${p.wr_id}</td>
          <td class="col-ca"><span class="cat-pill">${esc(p.ca_name)}</span></td>
          <td>
            <button class="song-link" data-id="${p.wr_id}">${esc(p.wr_subject)}</button>
            ${p.wr_youtube_id ? '<span class="yt-tag">YT</span>' : ''}
            ${p.comment_count > 0 ? `<span class="cmt-badge">[${p.comment_count}]</span>` : ''}
            ${p.wr_artist ? `<span class="song-artist">${esc(p.wr_artist)}</span>` : ''}
          </td>
          <td class="col-nick">${esc(p.mb_nick || p.mb_id)}</td>
          <td class="col-hit">${p.wr_hit}</td>
          <td class="col-date">${fmtDate(p.created_at)}</td>
        </tr>`
      )
      .join('');

    tbody.querySelectorAll('.song-link').forEach((btn) => {
      btn.addEventListener('click', () => openPost(Number(btn.dataset.id)));
    });
  }

  const totalPages = Math.max(1, Math.ceil(data.total / data.limit));
  const pag = $('#pagination');
  pag.innerHTML = '';
  if (totalPages > 1) {
    for (let i = 1; i <= totalPages; i++) {
      const b = document.createElement('button');
      b.className = `page-btn ${i === state.currentPage ? 'active' : ''}`;
      b.textContent = String(i);
      b.addEventListener('click', () => { state.currentPage = i; loadPosts(); });
      pag.appendChild(b);
    }
  }
}

async function openPost(wrId) {
  try {
    const data = await api(`/api/posts/${wrId}`);
    const p = data.post;
    state.currentPost = p;

    $('#detailCategory').textContent = p.ca_name;
    $('#detailTitle').textContent = p.wr_subject;
    $('#detailArtist').textContent = p.wr_artist || '-';
    $('#detailNick').textContent = p.mb_nick || p.mb_id;
    $('#detailHit').textContent = String(p.wr_hit);
    $('#detailDate').textContent = fmtDate(p.created_at);
    $('#detailContent').textContent = p.wr_content || '등록된 설명이 없습니다.';

    const canEdit = state.user && (state.user.mb_id === p.mb_id || state.user.mb_level >= 10);
    $('#detailOwnerActions').hidden = !canEdit;

    const videoWrap = $('#detailVideoWrap');
    const iframe = $('#detailYoutubeIframe');
    if (p.wr_youtube_id && /^[a-zA-Z0-9_-]{11}$/.test(p.wr_youtube_id)) {
      iframe.src = `https://www.youtube.com/embed/${p.wr_youtube_id}?rel=0`;
      videoWrap.hidden = false;
    } else {
      iframe.src = '';
      videoWrap.hidden = true;
    }

    const comments = data.comments || [];
    $('#commentCount').textContent = String(comments.length);
    const listEl = $('#commentList');
    if (!comments.length) {
      listEl.innerHTML = `<p class="muted-note">첫 번째 댓글을 남겨보세요.</p>`;
    } else {
      listEl.innerHTML = comments
        .map((c) => {
          const canDel = state.user && (state.user.mb_id === c.mb_id || state.user.mb_level >= 10);
          return `<div class="comment-item">
            <div class="comment-meta">
              <span><strong>${esc(c.mb_nick || c.mb_id)}</strong> · ${esc(c.created_at)}</span>
              ${canDel ? `<button class="btn-sm btn-danger" data-del-cmt="${c.co_id}">삭제</button>` : ''}
            </div>
            <div class="comment-text">${esc(c.co_content)}</div>
          </div>`;
        })
        .join('');

      listEl.querySelectorAll('[data-del-cmt]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!confirm('댓글을 삭제할까요?')) return;
          try {
            await api(`/api/comments/${btn.dataset.delCmt}`, { method: 'DELETE' });
            showToast('댓글이 삭제되었습니다.');
            openPost(wrId);
          } catch (e) { showToast(e.message); }
        });
      });
    }

    showView('detail');
  } catch (e) {
    showToast(e.message);
  }
}

function openWriteForm(post = null) {
  if (!state.user) {
    showToast('로그인 후 곡을 등록할 수 있습니다.');
    showView('login');
    return;
  }
  $('#editPostId').value = post ? String(post.wr_id) : '';
  $('#writeHeading').textContent = post ? '곡 정보 수정' : '새 곡 등록 (+20 포인트)';
  $('#postCategory').value = post ? post.ca_name : (state.currentCategory !== '전체' ? state.currentCategory : CATEGORIES[0]);
  $('#postTitle').value = post ? post.wr_subject : '';
  $('#postArtist').value = post ? post.wr_artist : '';
  $('#postYoutube').value = post ? (post.wr_youtube_url || post.wr_youtube_id || '') : '';
  $('#postContent').value = post ? post.wr_content : '';
  showView('write');
}

async function openProfile() {
  const data = await fetchMe();
  if (!data.user) { showView('login'); return; }
  const u = data.user;
  $('#profileLevelBadge').textContent = u.mb_level >= 10 ? `레벨 ${u.mb_level} (관리자)` : `레벨 ${u.mb_level}`;
  $('#profileInfo').innerHTML = `
    <div class="profile-box"><span>아이디</span><strong>${esc(u.mb_id)}</strong></div>
    <div class="profile-box"><span>이름</span><strong>${esc(u.mb_name)}</strong></div>
    <div class="profile-box"><span>닉네임</span><strong>${esc(u.mb_nick)}</strong></div>
    <div class="profile-box"><span>이메일</span><strong>${esc(u.mb_email)}</strong></div>
    <div class="profile-box"><span>보유 포인트</span><strong>${u.mb_point.toLocaleString()} P</strong></div>
    <div class="profile-box"><span>상태</span><strong>${esc(u.mb_status)}</strong></div>
  `;
  const logs = data.point_logs || [];
  $('#pointLogBody').innerHTML = logs.length
    ? logs.map((l) => `<tr><td>${esc(l.po_content)}</td><td class="col-hit">${l.po_point > 0 ? '+' : ''}${l.po_point}</td><td class="col-date">${fmtDate(l.created_at)}</td></tr>`).join('')
    : `<tr><td colspan="3" class="empty-row">포인트 내역이 없습니다.</td></tr>`;
  showView('profile');
}

async function openAdmin() {
  try {
    const data = await api('/api/admin/members');
    $('#adminMembersBody').innerHTML = (data.members || [])
      .map(
        (m) => `<tr>
          <td>${esc(m.mb_id)}</td>
          <td>${esc(m.mb_nick)}</td>
          <td>${esc(m.mb_email)}</td>
          <td><input type="number" class="admin-input" min="1" max="10" data-lv="${esc(m.mb_id)}" value="${m.mb_level}" /></td>
          <td><input type="number" class="admin-input" data-pt="${esc(m.mb_id)}" value="${m.mb_point}" /></td>
          <td>
            <select data-st="${esc(m.mb_id)}">
              <option value="active" ${m.mb_status === 'active' ? 'selected' : ''}>active</option>
              <option value="suspended" ${m.mb_status === 'suspended' ? 'selected' : ''}>suspended</option>
              <option value="withdrawn" ${m.mb_status === 'withdrawn' ? 'selected' : ''}>withdrawn</option>
            </select>
          </td>
          <td><button class="btn-sm" data-save-mb="${esc(m.mb_id)}">적용</button></td>
        </tr>`
      )
      .join('');

    document.querySelectorAll('[data-save-mb]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.saveMb;
        const mb_level = Number(document.querySelector(`[data-lv="${CSS.escape(id)}"]`).value);
        const mb_point = Number(document.querySelector(`[data-pt="${CSS.escape(id)}"]`).value);
        const mb_status = document.querySelector(`[data-st="${CSS.escape(id)}"]`).value;
        try {
          await api(`/api/admin/members/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ mb_level, mb_point, mb_status }),
          });
          showToast(`${id} 회원 정보가 수정되었습니다.`);
        } catch (e) { showToast(e.message); }
      });
    });

    showView('admin');
  } catch (e) {
    showToast(e.message);
  }
}

// --- Event Listeners ---
function bindEvents() {
  $('#logoBtn').addEventListener('click', (e) => {
    e.preventDefault();
    state.currentCategory = '전체';
    state.currentQuery = '';
    state.currentPage = 1;
    $('#searchInput').value = '';
    $('#searchCategory').value = '전체';
    showView('home');
    loadPosts();
  });

  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.view;
      if (view === 'home') { showView('home'); loadPosts(); }
      else if (view === 'write') openWriteForm(null);
      else if (view === 'profile') openProfile();
      else if (view === 'admin') openAdmin();
      else if (view === 'login') showView('login');
    });
  });

  $('#navLogoutBtn').addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' });
    state.user = null;
    updateNav();
    showToast('로그아웃되었습니다.');
    showView('home');
  });

  $('#searchForm').addEventListener('submit', (e) => {
    e.preventDefault();
    state.currentCategory = $('#searchCategory').value;
    state.currentQuery = $('#searchInput').value.trim();
    state.currentPage = 1;
    showView('home');
    loadPosts();
  });

  $('#quickWriteBtn').addEventListener('click', () => openWriteForm(null));
  $('#backToListBtn').addEventListener('click', () => { showView('home'); loadPosts(); });
  $('#cancelWriteBtn').addEventListener('click', () => showView('home'));
  $('#editPostBtn').addEventListener('click', () => openWriteForm(state.currentPost));

  $('#deletePostBtn').addEventListener('click', async () => {
    if (!state.currentPost || !confirm('이 곡을 삭제할까요?')) return;
    try {
      await api(`/api/posts/${state.currentPost.wr_id}`, { method: 'DELETE' });
      showToast('삭제되었습니다.');
      showView('home');
      loadPosts();
    } catch (e) { showToast(e.message); }
  });

  $('#postForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = $('#editPostId').value;
    const payload = {
      ca_name: $('#postCategory').value,
      wr_subject: $('#postTitle').value.trim(),
      wr_artist: $('#postArtist').value.trim(),
      wr_youtube_url: $('#postYoutube').value.trim(),
      wr_content: $('#postContent').value.trim(),
    };
    try {
      if (editId) {
        await api(`/api/posts/${editId}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('수정되었습니다.');
        openPost(Number(editId));
      } else {
        const res = await api('/api/posts', { method: 'POST', body: JSON.stringify(payload) });
        showToast('곡이 등록되었습니다! (+20 포인트)');
        await fetchMe();
        openPost(res.wr_id);
      }
    } catch (err) { showToast(err.message); }
  });

  $('#commentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.user) { showToast('로그인 후 댓글을 작성하세요.'); showView('login'); return; }
    const co_content = $('#commentInput').value.trim();
    if (!co_content) return;
    try {
      await api(`/api/posts/${state.currentPost.wr_id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ co_content }),
      });
      $('#commentInput').value = '';
      showToast('댓글이 등록되었습니다! (+5 포인트)');
      await fetchMe();
      openPost(state.currentPost.wr_id);
    } catch (err) { showToast(err.message); }
  });

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ mb_id: $('#loginId').value.trim(), mb_password: $('#loginPw').value }),
      });
      state.user = data.user;
      updateNav();
      showToast(`${data.user.mb_nick}님 환영합니다!`);
      showView('home');
      loadPosts();
    } catch (err) { showToast(err.message); }
  });

  $('#registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          mb_id: $('#regId').value.trim(),
          mb_password: $('#regPw').value,
          mb_name: $('#regName').value.trim(),
          mb_nick: $('#regNick').value.trim(),
          mb_email: $('#regEmail').value.trim(),
        }),
      });
      state.user = data.user;
      updateNav();
      showToast('회원가입 완료! (+100 포인트 지급)');
      showView('home');
      loadPosts();
    } catch (err) { showToast(err.message); }
  });

  $('#adminRefreshBtn').addEventListener('click', openAdmin);
}

(async function init() {
  populateCategorySelects();
  bindEvents();
  await fetchMe();
  await loadPosts();
})();
