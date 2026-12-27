/* OMP 테마·보기 모드 초기화 — 첫 방문자 기본값은 dark · 자동(auto), 사용자가 고른 값(localStorage mp_theme / mp_view_mode)이 있으면 그 값 우선 */
(function () {
  try {
    var t = localStorage.getItem('mp_theme');
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
    else document.documentElement.dataset.theme = 'dark';
  } catch (e) {
    document.documentElement.dataset.theme = 'dark';
  }
  try {
    var m = localStorage.getItem('mp_view_mode');
    if (m !== 'pc' && m !== 'mobile') m = 'auto';
    document.documentElement.dataset.viewMode = m;
    var meta = document.querySelector('meta[name="viewport"]');
    if (meta) meta.setAttribute('content', m === 'pc' ? 'width=1280' : 'width=device-width, initial-scale=1.0');
  } catch (e) {}
})();
