/* ==========================================================================
   EGE '99: light and dark
   Dark is black, green and orange; light is white, green and orange (the
   colours are at the top of css/style.css). index.html puts the right one on
   before anything is drawn: the one you picked, or else what your computer or
   phone is set to. The sun or moon by the bell switches, and this browser
   remembers it.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var KEY = 'ege.theme';
  var root = document.documentElement;
  var button = document.querySelector('.theme');
  var system = window.matchMedia('(prefers-color-scheme: light)');

  function current() { return root.getAttribute('data-theme'); }
  function saved() { try { return window.localStorage.getItem(KEY); } catch (e) { return null; } }

  function show(theme) {
    root.setAttribute('data-theme', theme);
    document.querySelector('meta[name="theme-color"]').content = theme === 'light' ? '#ffffff' : '#000000';
    /* the button shows what it switches to */
    var other = theme === 'light' ? 'dark' : 'light';
    button.innerHTML = EGE.icon(other === 'light' ? 'sun' : 'moon');
    button.setAttribute('aria-label', 'Switch to ' + other + ' mode');
    button.title = button.getAttribute('aria-label');
  }

  button.addEventListener('click', function () {
    var theme = current() === 'light' ? 'dark' : 'light';
    try { window.localStorage.setItem(KEY, theme); } catch (e) { /* this visit only */ }
    show(theme);
  });
  /* until you pick one, it follows the computer or phone */
  system.addEventListener('change', function () { if (!saved()) { show(system.matches ? 'light' : 'dark'); } });
  /* switched in another tab */
  window.addEventListener('storage', function (e) { if (e.key === KEY && (e.newValue === 'light' || e.newValue === 'dark')) { show(e.newValue); } });

  show(current());
}());
