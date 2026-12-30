/* ==========================================================================
   EGE '99: the Player Dashboard, in tabs
   Yours alone: js/router.js shows the login here until you log in.

     #me                 Stats         js/pages/me-stats.js
     #me/progression     Progression   js/pages/me-progression.js (#shop too)
     #me/contracts       Contracts     js/pages/me-contracts.js

   A tab is a function in a file of its own that fills a box:
     EGE.dashboard.stats = function (box, me, signal) { ... };
   To add one, write that and give it a line in TABS. The button to log out
   is under all of them.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;

  var TABS = [
    { key: 'stats', label: 'Stats' },
    { key: 'progression', label: 'Progression' },
    { key: 'contracts', label: 'Contracts' }
  ];
  /* addresses from before the tabs, and where that is now */
  var MOVED = { schedule: 'stats', sponsors: 'contracts', career: 'contracts' };

  EGE.dashboard = {};

  EGE.view('me', {
    title: 'Player Dashboard', tab: 'me', own: true,
    mount: function (ctx, arg, signal) {
      var tab = TABS.filter(function (t) { return t.key === (MOVED[arg] || arg); })[0] || TABS[0];
      document.querySelector('[data-tabs]').innerHTML = TABS.map(function (t) {
        return '<a href="#me' + (t === TABS[0] ? '' : '/' + t.key) + '"' + (t === tab ? ' aria-current="page"' : '') + '>' + t.label + '</a>';
      }).join('');
      document.title = document.title.replace('Player Dashboard', tab.label);
      EGE.dashboard[tab.key](document.querySelector('[data-inside]'), ctx.me, signal);
      document.querySelector('[data-logout]').addEventListener('click', function (e) { EGE.shell.logOut(e.currentTarget); });
    }
  });
}());
