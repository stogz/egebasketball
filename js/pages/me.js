/* ==========================================================================
   EGE '99: the Player Dashboard, in tabs
   Yours alone: js/router.js shows the login here until you log in.

     #me                 Stats         js/pages/me-stats.js
     #me/progression     Progression   js/pages/me-progression.js (#shop too)
     #me/contracts       Contracts     js/pages/me-contracts.js

   Over the tabs, on all of them, is a widget with who you are: headshot,
   name, height, weight, age, team and overall.

   A tab is a function in a file of its own that fills a box:
     EGE.dashboard.stats = function (box, me, signal, changed) { ... };
   It calls changed() when it did something that can change your overall. To
   add one, write that and give it a line in TABS. The button to log out is
   under all of them.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var esc = EGE.ui.esc;

  var TABS = [
    { key: 'stats', label: 'Stats' },
    { key: 'progression', label: 'Progression' },
    { key: 'contracts', label: 'Contracts' }
  ];
  /* addresses from before the tabs, and where that is now */
  var MOVED = { schedule: 'stats', sponsors: 'contracts', career: 'contracts' };

  /* --- who you are ----------------------------------------------------------- */

  /* p: EGE.data.getPlayer()'s, or the header's copy of it (EGE.shell.ctx) */
  function facts(p) {
    var tbd = '<span class="dim">TBD</span>';
    var pounds = parseInt(p.weight, 10);
    return [
      ['Height', p.inches ? Math.floor(p.inches / 12) + '\'' + p.inches % 12 + '"' : tbd],
      ['Weight', pounds ? pounds + ' lb' : tbd],
      ['Age', p.age],
      ['Team', esc(p.team)],
      ['Overall', '<b>' + p.ovr + '</b>']
    ].map(function (f) { return '<div><dt>' + f[0] + '</dt><dd>' + f[1] + '</dd></div>'; }).join('');
  }
  function whoWidget(p) {
    var own = EGE.sample.players.filter(function (x) { return x.id === p.id; })[0];
    return '<section class="widget" data-widget="me-player" data-icon="players" data-color="' + (own ? own.color : 'blue') + '" data-title="Player Dashboard">' +
      '<div class="who"><img class="who__shot" src="img/headshots/' + esc(p.id) + '.webp" alt="" width="600" height="440">' +
      '<div class="who__about"><p class="who__name">' + esc(p.name) + '</p><dl class="who__facts" data-who>' + facts(p) + '</dl></div></div></section>';
  }

  EGE.dashboard = {};

  EGE.view('me', {
    title: 'Player Dashboard', tab: 'me', own: true,
    mount: function (ctx, arg, signal) {
      var tab = TABS.filter(function (t) { return t.key === (MOVED[arg] || arg); })[0] || TABS[0];
      var nav = document.querySelector('[data-tabs]');
      nav.innerHTML = TABS.map(function (t) {
        return '<a href="#me' + (t === TABS[0] ? '' : '/' + t.key) + '"' + (t === tab ? ' aria-current="page"' : '') + '>' + t.label + '</a>';
      }).join('');
      document.title = document.title.replace('Player Dashboard', tab.label);

      nav.insertAdjacentHTML('beforebegin', whoWidget(ctx.player));
      EGE.widgets.build(nav.parentNode);
      var changed = function () {
        return EGE.data.getPlayer(ctx.me).then(function (p) {
          ctx.player = p;
          if (!signal.aborted) { document.querySelector('[data-who]').innerHTML = facts(p); }
        });
      };
      changed();      /* the header's copy can be from before your last points */

      EGE.dashboard[tab.key](document.querySelector('[data-inside]'), ctx.me, signal, changed);
      document.querySelector('[data-logout]').addEventListener('click', function (e) { EGE.shell.logOut(e.currentTarget); });
    }
  });
}());
