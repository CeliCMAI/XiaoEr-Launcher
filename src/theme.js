// Runs before first paint (loaded in <head>) so the window never flashes the wrong theme.
// Uses the saved choice if there is one, otherwise follows Windows light/dark mode.
(function () {
  var saved = null;
  try { saved = localStorage.getItem('xiaoer-theme'); } catch (e) { /* storage unavailable */ }
  var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
