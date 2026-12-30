/* ==========================================================================
   EGE '99: the four tabs

     Home               #home
     Cards              #cards
     League             #league
     Player Dashboard   #me

   The tab bar sits at the bottom of the screen on a phone and in the header
   on a PC. Tap an icon, or hold it and drag along the bar: the highlight
   follows your thumb (or the mouse) and the tab you let go on opens.

   A page says which tab it belongs to when it registers:
     EGE.view('scores', { title: 'Scores', tab: 'league' })
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;

  var TABS = [
    { key: 'home', color: 'blue', href: '#home', label: 'Home' },
    { key: 'cards', color: 'pink', href: '#cards', label: 'Cards' },
    { key: 'league', color: 'yellow', href: '#league', label: 'League' },
    { key: 'me', color: 'cyan', href: '#me', label: 'Player Dashboard' }
  ];

  /* --- the bar ------------------------------------------------------------ */

  var bar = document.querySelector('.tabbar');
  bar.innerHTML = '<span class="tabbar__thumb" aria-hidden="true"></span>' + TABS.map(function (t) {
    return '<a class="tabbar__tab" href="' + t.href + '" data-tab="' + t.key + '" data-color="' + t.color + '" aria-label="' + t.label + '" draggable="false">' +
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
    var at = x - bar.getBoundingClientRect().left - bar.clientLeft - over.offsetWidth / 2;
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

  EGE.tabs = {
    /* a page was drawn (js/router.js): its tab lights up */
    mark: function (tab) {
      var first = current === null;
      current = tab;
      var link = linkOf(tab);
      links.forEach(function (a) { if (a === link) { a.setAttribute('aria-current', 'page'); } else { a.removeAttribute('aria-current'); } });
      if (first) { still(function () { light(link); }); } else if (!hold) { light(link); }
    }
  };
}());
