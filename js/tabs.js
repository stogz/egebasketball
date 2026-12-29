/* ==========================================================================
   EGE in the NBA: the four tabs, and the pages inside each

     Home               #home     overalls, recent scores, news
     Cards              #cards    packs and your collection
     League             #league   standings, team pages, scores, players
     Player Dashboard   #me       everything you decide for your player

   The tab bar sits at the bottom of the screen on a phone and in the header
   on a PC. Tap an icon, or hold it and drag along the bar: the highlight
   follows your thumb (or the mouse) and the tab you let go on opens.

   Under the header, the tab you're on lists its pages (sectionsOf below).
   A view says where it belongs when it registers:
     EGE.view('scores', { title: 'Scores', tab: 'league', section: 'scores', mount: ... })
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var T = EGE.timeline;

  var TABS = [
    { key: 'home', href: '#home', label: 'Home' },
    { key: 'cards', href: '#cards', label: 'Cards' },
    { key: 'league', href: '#league', label: 'League' },
    { key: 'me', href: '#me', label: 'Player Dashboard' }
  ];

  /* before the six reach the NBA the League tab opens on their own results */
  function leagueFront() { return EGE.config.year < T.nbaFirst && !EGE.data.testing() ? 'scores' : 'teams'; }

  /* a tab's pages, in order. off: greyed out, with the reason */
  function sectionsOf(tab) {
    var me = EGE.shell.ctx.me;
    var admin = EGE.auth.isAdmin();
    var year = EGE.config.year;
    var out = [];
    if (tab === 'league') {
      var locked = EGE.shell.teamsLocked();
      out = [
        { key: 'scores', href: '#scores', label: 'Scores' },
        { key: 'standings', href: '#teams', label: 'Standings', off: locked ? EGE.shell.teamsOpen() : '' },
        { key: 'players', href: '#players', label: 'Players' }
      ];
      if (leagueFront() === 'teams') { out.splice(0, 2, out[1], out[0]); }
      if (year < T.classOf) { out.push({ key: 'rankings', href: '#rankings', label: 'Class of ' + T.classOf }); }
      out.push({ key: 'timeline', href: '#timeline', label: 'Timeline' });
      if (admin) {
        out.push({ key: 'admin', href: '#admin', label: 'Admin' });
        if (year >= T.nbaFirst) { out.push({ key: 'sim', href: '#sim', label: 'Sim' }); }
        out.push({ key: 'office', href: '#office', label: 'Office' });
      }
    }
    if (tab === 'me') {
      out = me ? [
        { key: 'overview', href: '#me', label: 'Overview' },
        { key: 'progression', href: '#shop', label: 'Progression' },
        { key: 'schedule', href: '#me/schedule', label: 'Schedule' },
        { key: 'sponsors', href: '#me/sponsors', label: 'Sponsors' }
      ] : [{ key: 'login', href: '#login/me', label: 'Log in' }];
      if (year < T.classOf) { out.push({ key: 'camps', href: '#camps', label: 'Camps' }); }
      if (me) { out.push({ key: 'career', href: '#me/career', label: 'Career' }); }
      out.push({ key: 'help', href: '#ratings', label: 'How it works' });
    }
    return out;
  }

  /* --- the bar ------------------------------------------------------------ */

  var bar = document.querySelector('.tabbar');
  bar.innerHTML = '<span class="tabbar__thumb" aria-hidden="true"></span>' + TABS.map(function (t) {
    return '<a class="tabbar__tab" href="' + t.href + '" data-tab="' + t.key + '" data-label="' + t.label + '" aria-label="' + t.label + '" draggable="false">' +
      EGE.icon('tab-' + t.key, 30) + '</a>';
  }).join('');
  var thumb = bar.firstChild;
  var links = Array.prototype.slice.call(bar.querySelectorAll('a'));
  var current = null;      /* the tab whose page is up */

  /* put the highlight on a tab, or on none (a page outside the four) */
  function light(link) {
    links.forEach(function (a) { a.classList.toggle('is-lit', a === link); });
    thumb.hidden = !link;
    if (!link) { return; }
    thumb.classList.toggle('tabbar__thumb--me', link.getAttribute('data-tab') === 'me');
    thumb.style.width = link.offsetWidth + 'px';
    slide(link.offsetLeft);
  }
  function slide(x) { thumb.style.transform = 'translateX(' + x + 'px)'; }
  function linkOf(tab) { return links.filter(function (a) { return a.getAttribute('data-tab') === tab; })[0] || null; }

  /* open a tab: its front page, or back to the top if that's the one up */
  function open(link) {
    var href = link.getAttribute('href');
    light(link);           /* now, not after the page has loaded */
    if (location.hash === href || (!location.hash && href === '#home')) { window.scrollTo(0, 0); } else { location.hash = href; }
  }

  /* --- holding and dragging ------------------------------------------------
     A finger picks the tab up as soon as it lands. A mouse has to pull a
     little first, so an ordinary click stays an ordinary click. */
  var MOUSE_PULL = 8;
  var hold = null;         /* { id, touch, x, moved, over } */

  function nearest(x) {
    var box = bar.getBoundingClientRect();
    return links.slice().sort(function (a, b) {
      return Math.abs(box.left + a.offsetLeft + a.offsetWidth / 2 - x) - Math.abs(box.left + b.offsetLeft + b.offsetWidth / 2 - x);
    })[0];
  }
  /* the highlight under the finger, inside the bar; the tab it's over lights up */
  function follow(x) {
    var over = nearest(x);
    if (over !== hold.over) {
      hold.over = over;
      light(over);
      if (hold.touch && navigator.vibrate) { navigator.vibrate(8); }
    }
    var first = links[0].offsetLeft;
    var last = links[links.length - 1];
    var at = x - bar.getBoundingClientRect().left - over.offsetWidth / 2;
    slide(Math.max(first, Math.min(last.offsetLeft + last.offsetWidth - over.offsetWidth, at)));
  }
  function drop() {
    hold = null;
    bar.classList.remove('is-held', 'is-dragged');
  }

  bar.addEventListener('pointerdown', function (e) {
    var link = e.target.closest('.tabbar__tab');
    if (hold || e.button !== 0 || !link) { return; }
    hold = { id: e.pointerId, touch: e.pointerType !== 'mouse', x: e.clientX, moved: false, over: null };
    if (hold.touch) {
      bar.classList.add('is-held');
      hold.over = link;
      light(link);
    }
  });
  bar.addEventListener('pointermove', function (e) {
    if (!hold || e.pointerId !== hold.id) { return; }
    if (!hold.moved) {
      if (Math.abs(e.clientX - hold.x) < (hold.touch ? 4 : MOUSE_PULL)) { return; }
      hold.moved = true;
      bar.classList.add('is-held', 'is-dragged');
      bar.setPointerCapture(e.pointerId);
    }
    follow(e.clientX);
  });
  bar.addEventListener('pointerup', function (e) {
    if (!hold || e.pointerId !== hold.id) { return; }
    var h = hold;
    drop();
    if (!h.touch && !h.moved) { return; }       /* a mouse click: the link does it */
    swallow = true;                             /* the click that comes after this */
    setTimeout(function () { swallow = false; }, 400);
    var to = h.over || linkOf(current);
    /* dragged back to where it started: nothing to open */
    if (h.moved && to === linkOf(current)) { light(to); } else if (to) { open(to); }
  });
  bar.addEventListener('pointercancel', function (e) {
    if (!hold || e.pointerId !== hold.id) { return; }
    drop();
    light(linkOf(current));
  });
  var swallow = false;
  bar.addEventListener('click', function (e) {
    var link = e.target.closest('.tabbar__tab');
    if (swallow) { swallow = false; e.preventDefault(); return; }
    /* a plain click or Enter; with Ctrl, Cmd or Shift it's the browser's */
    if (link && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); open(link); }
  });
  /* no picture of the link stuck to the mouse, no long-press menu on a phone */
  bar.addEventListener('dragstart', function (e) { e.preventDefault(); });
  bar.addEventListener('contextmenu', function (e) { if (hold && hold.touch) { e.preventDefault(); } });

  /* the bar changes size with the screen, and its icons move with it */
  function still(fn) {
    bar.classList.add('is-still');
    fn();
    void thumb.offsetWidth;
    bar.classList.remove('is-still');
  }
  new ResizeObserver(function () { if (!hold) { still(function () { light(linkOf(current)); }); } }).observe(bar);

  /* --- you, and the tab's pages --------------------------------------------- */

  var pages = document.querySelector('.sections');
  var strip = document.querySelector('.you');

  /* who you are and what you have to spend: on the two tabs that spend it */
  function drawYou() {
    var ctx = EGE.shell.ctx;
    var show = !!ctx.me && (current === 'me' || current === 'cards');
    strip.hidden = !show;
    if (!show) { strip.innerHTML = ''; return; }
    var p = ctx.player;
    strip.innerHTML = ui.tier(p.ovr, 'sm', false) +
      '<a class="you__who" href="#me"><b>' + ui.esc(p.name) + '</b><span>' + ui.esc(p.teamShort) + ' · ' + ui.esc(p.experience) + '</span></a>' +
      '<span class="you__purse"><span class="you__has you__has--xp" title="XP: buys ratings, boosters and training">' + EGE.icon('xp') + '<span data-xp>' + EGE.economy.fmtXp(ctx.wallet.xp) + '</span></span>' +
      '<span class="you__has you__has--cash" title="Cash: buys card packs">' + EGE.icon('cash') + '<span data-cash>' + EGE.economy.fmtCash(ctx.wallet.cash) + '</span></span></span>' +
      '<button class="btn btn--icon" type="button" data-signout aria-label="Log out" title="Log out">' + EGE.icon('log-out') + '</button>';
  }

  function drawSections(section) {
    var list = sectionsOf(current);
    pages.hidden = !list.length;
    pages.setAttribute('aria-label', current ? linkOf(current).getAttribute('data-label') + ' pages' : 'Pages');
    pages.innerHTML = list.map(function (s) {
      return '<a class="sections__link" ' + (s.off ? 'role="link" aria-disabled="true" title="' + ui.esc(s.off) + '"' : 'href="' + s.href + '"') +
        (s.key === section ? ' aria-current="page"' : '') + '>' + ui.esc(s.label) + '</a>';
    }).join('');
    /* on a phone the row scrolls: bring the page you're on into it */
    var on = pages.querySelector('[aria-current]');
    if (on) { pages.scrollLeft = on.offsetLeft - (pages.clientWidth - on.offsetWidth) / 2; }
  }

  EGE.tabs = {
    leagueFront: leagueFront,
    /* a page was drawn (js/router.js): its tab lights up, its pages show */
    mark: function (tab, section) {
      var first = current === null;
      current = tab;
      var link = linkOf(tab);
      links.forEach(function (a) { if (a === link) { a.setAttribute('aria-current', 'page'); } else { a.removeAttribute('aria-current'); } });
      if (first) { still(function () { light(link); }); } else if (!hold) { light(link); }
      drawYou();
      drawSections(section);
    },
    drawYou: drawYou
  };
}());
