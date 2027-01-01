/* ==========================================================================
   EGE '99: the Player Dashboard, in tabs
   Yours: js/router.js shows the login here until you log in.

     #me                 Home          js/pages/me-home.js
     #me/progression     Progression   js/pages/me-progression.js (#shop too)
     #me/stats           Stats         js/pages/me-stats.js
     #me/awards          Awards        js/pages/me-awards.js
     #me/contracts       Contracts     js/pages/me-contracts.js

   And the rest of the six's, to look at (Home's share buttons go there):
   #stogsdill, #stogsdill/progression and so on. No boosters, no XP and
   nothing to press; an X goes back to yours.

   The tabs are all as wide: an icon, and its name too where there's room
   (css/style.css). Tap one or drag along them (js/slide.js). Everything but
   what's in the tab stays up when you go to another one. The highlight is his
   colour.

   Over the tabs, on all of them, is a widget with who it is: headshot, name,
   height, weight, age, team and overall.

   A tab is a function in a file of its own that fills a box:
     EGE.dashboard.stats = function (box, id, mine, signal, changed) { ... };
   id is whose it is. mine: it's yours. If not, show only what everybody may
   see (and never call getInventory or getWallet for him). It calls changed()
   when it did something that can change your overall. To add one, write that
   and give it a line in TABS. The button to log out is under all of your own.

   Contracts has nothing in it on somebody else's yet (yours: true), and Awards
   on nobody's (soon: true). It's written: take soon out and it's back.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var esc = EGE.ui.esc;

  var TABS = [
    { key: 'home', label: 'Home', icon: 'home' },
    { key: 'progression', label: 'Progression', icon: 'xp' },
    { key: 'stats', label: 'Stats', icon: 'stats' },
    { key: 'awards', label: 'Awards', icon: 'league', soon: true },
    { key: 'contracts', label: 'Contracts', icon: 'contract', yours: true }
  ];
  /* addresses from before the tabs, and where that is now */
  var MOVED = { schedule: 'home', sponsors: 'contracts', career: 'contracts' };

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

  var slider;

  /* whose: one of the six's id. arg: the tab. stayed: his dashboard is up
     already, on another tab (js/router.js) */
  function mount(ctx, whose, arg, signal, stayed) {
    var mine = whose === ctx.me;
    var tab = TABS.filter(function (t) { return t.key === (MOVED[arg] || arg); })[0] || TABS[0];
    var address = function (who, t) { return '#' + who + (t === TABS[0] ? '' : '/' + t.key); };
    var nav = document.querySelector('[data-tabs]');
    var six = EGE.sample.players.filter(function (p) { return p.id === whose; })[0];
    var name = mine ? '' : six.first + ' ' + six.last;
    document.title = document.title.replace('Player Dashboard', tab === TABS[0] ? name || 'Player Dashboard' : (name && name + ', ') + tab.label);

    function show(p) {
      nav.insertAdjacentHTML('beforebegin', whoWidget(p, mine ? '' : address('me', tab)));
      EGE.widgets.build(nav.parentNode);
    }
    var changed = function () {
      return EGE.data.getPlayer(whose).then(function (p) {
        if (mine) { ctx.player = p; }
        if (signal.aborted) { return; }
        var at = document.querySelector('[data-who]');
        if (at) { at.innerHTML = facts(p); } else { show(p); }
      });
    };

    nav.setAttribute('data-color', six.color);

    if (stayed) {
      var back = document.querySelector('.widget__close');
      if (back) { back.setAttribute('href', address('me', tab)); }
    } else {
      nav.innerHTML = TABS.map(function (t) {
        return '<a class="slide__tab" href="' + address(mine ? 'me' : whose, t) + '" data-tab="' + t.key + '" aria-label="' + t.label + '" title="' + t.label + '" draggable="false">' + EGE.icon(t.icon) + '<span>' + t.label + '</span></a>';
      }).join('');
      slider = EGE.slide(nav, function (link) { location.hash = link.getAttribute('href'); });
      if (mine) { show(ctx.player); }      /* the header's copy, which can be from before your last points */
      var out = document.querySelector('[data-logout]');
      if (mine) { out.addEventListener('click', function () { EGE.shell.logOut(out); }); } else { out.closest('.widget').remove(); }
    }
    slider.mark(nav.querySelector('[data-tab="' + tab.key + '"]'));
    changed();

    /* far down the last tab (the Back button, say): start this one at its top */
    if (stayed && nav.getBoundingClientRect().top < 0) { window.scrollTo(0, 0); }

    /* a new box every time: the last tab's listeners go with the old one */
    var old = document.querySelector('[data-inside]');
    var box = old.cloneNode(false);
    old.replaceWith(box);
    if (tab.soon || (tab.yours && !mine)) { box.innerHTML = '<p class="nothing">Nothing here yet.</p>'; } else { EGE.dashboard[tab.key](box, whose, mine, signal, changed); }
  }

  EGE.view('me', {
    title: 'Player Dashboard', tab: 'me', own: true,
    keep: function (ctx) { return ctx.me; },
    mount: function (ctx, arg, signal, stayed) { mount(ctx, ctx.me, arg, signal, stayed); }
  });
  /* somebody else's. arg: 'stogsdill/progression' (js/router.js) */
  EGE.view('visit', {
    title: 'Player Dashboard', tab: 'me', template: 'me',
    keep: function (ctx, arg) { return arg.split('/')[0]; },
    mount: function (ctx, arg, signal, stayed) { mount(ctx, arg.split('/')[0], arg.split('/')[1], signal, stayed); }
  });
}());
