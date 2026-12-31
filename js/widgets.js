/* ==========================================================================
   EGE '99: widgets, what every page is made of
   A header with an icon, a title and a button that minimizes the widget or
   opens it again, over whatever is in it. A page only writes the inside:

     <section class="widget" data-widget="home-averages" data-icon="stats"
       data-title="Averages"> ... </section>

   data-widget   its own name, so this browser remembers it was minimized.
                 Leave it out and the widget is open every time (the login)
   data-icon     one from js/icons.js
   data-color    blue, cyan, purple, pink, red, orange or yellow (css/style.css,
                 section 1). Leave it out and it's blue
   data-share    an address: a share button left of the minimize one goes there.
                 data-share-label says what's there. Leave it out: no button
   data-close    an address: an X right of the minimize one goes there, with
                 data-close-label

   Something in it with data-head goes in the header, left of the buttons (the
   Stats tab's switches).

   js/router.js puts the headers on a page's template. A page that adds
   widgets later calls EGE.widgets.build(box) on what it added.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var KEY = 'ege.widgets';     /* the minimized ones: { "home-averages": 1 } */

  function minimized() {
    try { return JSON.parse(window.localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function remember(name, open) {
    var all = minimized();
    if (open) { delete all[name]; } else { all[name] = 1; }
    try { window.localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* this visit only */ }
  }

  function dress(box) {
    var name = box.getAttribute('data-widget');
    var title = box.getAttribute('data-title');
    var body = document.createElement('div');
    body.className = 'widget__body';
    body.append.apply(body, box.childNodes);

    var head = document.createElement('header');
    head.className = 'widget__head';
    head.innerHTML = EGE.icon(box.getAttribute('data-icon')) +
      '<h2 class="widget__title"></h2><button class="widget__btn widget__fold" type="button"><span></span></button>';
    head.querySelector('h2').textContent = title;
    var button = head.querySelector('.widget__fold');

    var link = function (kind) {
      if (!box.hasAttribute('data-' + kind)) { return ''; }
      var a = document.createElement('a');
      a.className = 'widget__btn widget__' + kind;
      a.href = box.getAttribute('data-' + kind);
      a.innerHTML = '<span>' + EGE.icon(kind, 12) + '</span>';
      a.title = box.getAttribute('data-' + kind + '-label');
      a.setAttribute('aria-label', a.title);
      return a;
    };
    var extra = body.querySelector('[data-head]');
    if (extra) { button.before(extra); }
    button.before(link('share'));
    button.after(link('close'));

    function show(open) {
      body.hidden = !open;
      button.setAttribute('aria-expanded', open);
      button.setAttribute('aria-label', (open ? 'Minimize ' : 'Open ') + title);
      button.title = open ? 'Minimize' : 'Open';
    }
    button.addEventListener('click', function () {
      var open = body.hidden;
      show(open);
      if (name) { remember(name, open); }
    });

    show(!(name && minimized()[name]));
    box.append(head, body);
  }

  EGE.widgets = {
    build: function (root) {
      root.querySelectorAll('.widget').forEach(function (box) {
        if (!box.querySelector('.widget__head')) { dress(box); }
      });
    }
  };
}());
