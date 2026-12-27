/* OMP 테마 초기화 — 첫 방문자 기본값은 dark, 사용자가 고른 값(localStorage mp_theme)이 있으면 그 값 우선 */
(function () {
  try {
    var t = localStorage.getItem('mp_theme');
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
    else document.documentElement.dataset.theme = 'dark';
  } catch (e) {
    document.documentElement.dataset.theme = 'dark';
  }
})();
