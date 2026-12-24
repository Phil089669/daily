/* Optional light theme for the static legal pages. No tracking, no network. */
(function () {
  try {
    var raw = window.localStorage.getItem('dayclear.appearance.v1');
    if (!raw) return;
    var value = JSON.parse(raw);
    if (!value || value.theme !== 'light') return;
    var root = document.documentElement;
    root.dataset.dcTheme = 'light';
    if (value.highContrast === true) root.dataset.dcContrast = 'high';
    var scheme = document.querySelector('meta[name="color-scheme"]');
    if (scheme) scheme.setAttribute('content', 'light');
    var themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.setAttribute('content', '#ecece9');
  } catch (error) {
    /* Private mode or blocked storage: keep the dark default. */
  }
})();
