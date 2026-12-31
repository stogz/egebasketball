/* ==========================================================================
   EGE '99: the Player Dashboard, in tabs
   Yours: js/router.js shows the login here until you log in.

     #me                 Stats         js/pages/me-stats.js
     #me/progression     Progression   js/pages/me-progression.js (#shop too)
     #me/contracts       Contracts     js/pages/me-contracts.js
     #me/awards          Awards        js/pages/me-awards.js
     #me/locker          Locker        js/pages/me-locker.js

   And the rest of the six's, to look at (Home's share buttons go there):
   #stogsdill, #stogsdill/progression and so on. No boosters, no XP and
   nothing to press; an X goes back to yours.

   The tabs are all as wide: an icon, and its name too where there's room
   (css/style.css).

   Over the tabs, on all of them, is a widget with who it is: headshot, name,
   height, weight, age, team and overall.

   A tab is a function in a file of its own that fills a box:
     EGE.dashboard.stats = function (box, id, mine, signal, changed) { ... };
   id is whose it is. mine: it's yours. If not, show only what everybody may
   see (and never call getInventory or getWallet for him). It calls changed()
   when it did something that can change your overall. To add one, write that
   and give it a line in TABS. The button to log out is under all of your own.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var esc = EGE.ui.esc;

  var TABS = [
    { key: 'stats', label: 'Stats', icon: 'stats' },
    { key: 'progression', label: 'Progression', icon: 'xp' },
    { key: 'contracts', label: 'Contracts', icon: 'contract' },
    { key: 'awards', label: 'Awards', icon: 'league' },
    { key: 'locker', label: 'Locker', icon: 'jersey' }
  ];
  /* addresses from before the tabs, and where that is now */
  var MOVED = { schedule: 'stats', sponsors: 'contracts', career: 'contracts' };

  /* --- who it is ----------------------------------------------------------- */

  /* p: EGE.data.getPlayer()'s, or the header's copy of it (EGE.shell.ctx) */
  function facts(p) {
    var pounds = parseInt(p.weight, 10);
    var school = EGE.schools.highSchoolOf(p.id);
    var tbd = function (what) { return '<span class="dim">' + what + '</span>'; };
    return '<div class="six__about"><p>' + (p.inches ? Math.floor(p.inches / 12) + '\'' + p.inches % 12 + '"' : tbd('Height TBD')) + ' · ' + (pounds ? pounds + ' lb' : tbd('TBD lb')) + '</p>' +
      '<p>' + p.age + ' years old</p>' +
      '<p class="dim">' + esc(school && school.name === p.team ? EGE.schools.called(school) : p.team) + '</p></div>' +
      '<p class="six__ovr"><span class="six__label">OVR</span>' + p.ovr + '</p>';
  }
  /* laid out like the player's widget on Home, with the name in it, large, and
     the overall at the right end */
  function whoWidget(p, back) {
    var six = EGE.sample.players.filter(function (x) { return x.id === p.id; })[0];
    return '<section class="widget" data-widget="' + (back ? 'visit' : 'me') + '-player" data-icon="players" data-color="' + six.color + '" data-title="Player Dashboard"' +
      (back ? ' data-close="' + back + '" data-close-label="Back to your Player Dashboard"' : '') + '>' +
      '<div class="six who"><img class="six__shot" src="img/headshots/' + esc(p.id) + '.webp" alt="" width="600" height="440">' +
      '<div class="who__text"><p class="who__name">' + esc(p.name).replace(' ', ' <br>') + '</p><div class="who__facts" data-who>' + facts(p) + '</div></div></div></section>';
  }

  EGE.dashboard = {};

  /* whose: one of the six's id. arg: the tab */
  function mount(ctx, whose, arg, signal) {
    var mine = whose === ctx.me;
    var tab = TABS.filter(function (t) { return t.key === (MOVED[arg] || arg); })[0] || TABS[0];
    var address = function (who, t) { return '#' + who + (t === TABS[0] ? '' : '/' + t.key); };
    var nav = document.querySelector('[data-tabs]');
    nav.innerHTML = TABS.map(function (t) {
      return '<a href="' + address(mine ? 'me' : whose, t) + '"' + (t === tab ? ' aria-current="page"' : '') + ' aria-label="' + t.label + '" title="' + t.label + '">' + EGE.icon(t.icon) + '<span>' + t.label + '</span></a>';
    }).join('');
    document.title = document.title.replace('Player Dashboard', tab.label);

    function show(p) {
      nav.insertAdjacentHTML('beforebegin', whoWidget(p, mine ? '' : address('me', tab)));
      EGE.widgets.build(nav.parentNode);
    }
    var changed = function () {
      return EGE.data.getPlayer(whose).then(function (p) {
        if (mine) { ctx.player = p; }
        if (signal.aborted) { return; }
        var at = document.querySelector('[data-who]');
        if (at) { at.innerHTML = facts(p); } else { show(p); document.title = p.name + ', ' + document.title; }
      });
    };
    if (mine) { show(ctx.player); }      /* the header's copy, which can be from before your last points */
    changed();

    EGE.dashboard[tab.key](document.querySelector('[data-inside]'), whose, mine, signal, changed);
    var out = document.querySelector('[data-logout]');
    if (mine) { out.addEventListener('click', function () { EGE.shell.logOut(out); }); } else { out.closest('.widget').remove(); }
  }

  EGE.view('me', {
    title: 'Player Dashboard', tab: 'me', own: true,
    mount: function (ctx, arg, signal) { mount(ctx, ctx.me, arg, signal); }
  });
  /* somebody else's. arg: 'stogsdill/progression' (js/router.js) */
  EGE.view('visit', {
    title: 'Player Dashboard', tab: 'me', template: 'me',
    mount: function (ctx, arg, signal) { mount(ctx, arg.split('/')[0], arg.split('/')[1], signal); }
  });
}());
