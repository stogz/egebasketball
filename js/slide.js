/* ==========================================================================
   EGE '99: a bar of tabs with a highlight that slides between them
   The four tabs (js/tabs.js) and the Player Dashboard's own (js/pages/me.js).
   Tap a tab, or hold it and drag along the bar: the highlight follows your
   thumb (or the mouse) and the tab you let go on opens.

     var slider = EGE.slide(bar, open)
       bar: an element with an <a class="slide__tab" draggable="false"> per tab
       (or a button: the switches on the Stats tab)
       open(link): a tab was picked, and is lit already. Go to its page
     slider.mark(link)
       this one's page is up now (null: none of them)

   On a bar with .slide--inpage a swipe up or down still scrolls the page.
   ========================================================================== */

(function () {
  'use strict';

  /* A finger picks the tab up as soon as it lands. A mouse has to pull a
     little first, so an ordinary click stays an ordinary click. */
  var MOUSE_PULL = 8;
  var SWIPE = 90;          /* ms: on a bar in the page, a finger that's only scrolling is gone by then */

  window.EGE.slide = function (bar, open) {
    bar.classList.add('slide');
    bar.insertAdjacentHTML('afterbegin', '<span class="slide__thumb" aria-hidden="true"></span>');
    var thumb = bar.firstChild;
    var links = Array.prototype.slice.call(bar.querySelectorAll('.slide__tab'));
    var inPage = bar.classList.contains('slide--inpage');
    var current;             /* the tab whose page is up. undefined: not known yet */

    /* put the highlight on a tab, or on none */
    function light(link) {
      links.forEach(function (a) { a.classList.toggle('is-lit', a === link); });
      thumb.hidden = !link;
      if (!link) { return; }
      thumb.style.width = link.offsetWidth + 'px';
      put(link.offsetLeft);
    }
    function put(x) { thumb.style.transform = 'translateX(' + x + 'px)'; }
    function pick(link) {
      light(link);           /* now, not after the page has loaded */
      open(link);
    }

    /* --- holding and dragging --------------------------------------------- */

    var hold = null;         /* { id, touch, x, moved, over, wait } */
    var swallow = false;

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
      put(Math.max(first, Math.min(last.offsetLeft + last.offsetWidth - over.offsetWidth, at)));
    }
    function grab(link) {
      bar.classList.add('is-held');
      hold.over = link;
      light(link);
    }
    function drop() {
      clearTimeout(hold.wait);
      hold = null;
      bar.classList.remove('is-held', 'is-dragged');
    }

    bar.addEventListener('pointerdown', function (e) {
      var link = e.target.closest('.slide__tab');
      if (hold || e.button !== 0 || !link) { return; }
      hold = { id: e.pointerId, touch: e.pointerType !== 'mouse', x: e.clientX, moved: false, over: null };
      if (hold.touch && inPage) { hold.wait = setTimeout(grab, SWIPE, link); } else if (hold.touch) { grab(link); }
    });
    bar.addEventListener('pointermove', function (e) {
      if (!hold || e.pointerId !== hold.id) { return; }
      if (!hold.moved) {
        if (Math.abs(e.clientX - hold.x) < (hold.touch ? 4 : MOUSE_PULL)) { return; }
        clearTimeout(hold.wait);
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
      var to = h.over || nearest(e.clientX);
      /* dragged back to where it started: nothing to open */
      if (h.moved && to === current) { light(to); } else { pick(to); }
    });
    bar.addEventListener('pointercancel', function (e) {
      if (!hold || e.pointerId !== hold.id) { return; }
      drop();
      light(current);
    });
    bar.addEventListener('click', function (e) {
      var link = e.target.closest('.slide__tab');
      if (swallow) { swallow = false; e.preventDefault(); return; }
      /* a plain click or Enter; with Ctrl, Cmd or Shift it's the browser's */
      if (link && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); pick(link); }
    });
    /* no picture of the link stuck to the mouse, no long-press menu on a phone */
    bar.addEventListener('dragstart', function (e) { e.preventDefault(); });
    bar.addEventListener('contextmenu', function (e) { if (hold && hold.touch) { e.preventDefault(); } });

    /* the bar changes size with the screen, and the highlight moves with it */
    function still(link) {
      bar.classList.add('is-still');
      light(link);
      void thumb.offsetWidth;
      bar.classList.remove('is-still');
    }
    new ResizeObserver(function () { if (!hold) { still(current); } }).observe(bar);

    return {
      mark: function (link) {
        var first = current === undefined;
        current = link;
        links.forEach(function (a) { if (a === link) { a.setAttribute('aria-current', a.href ? 'page' : 'true'); } else { a.removeAttribute('aria-current'); } });
        if (first) { still(link); } else if (!hold) { light(link); }
      }
    };
  };
}());
