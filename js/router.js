/* ==========================================================================
   EGE '99: the router
   One page. The part after # says what to show, and changing it swaps the
   page without reloading the site: #home (or nothing), #cards, #league, #me,
   and the pages inside each tab (js/pages/blank.js lists them all).

     #scores/3      the page "scores", with "3" for it to use
     #stogsdill     anything that isn't a page is a player's id
     #dashboard     the same as #me, and so is #login

   Your own pages (own: true) show the login instead until you log in, and
   then themselves.

   A page is what registered with EGE.view(): { title, tab, own, mount }. If
   index.html has a <template id="view-NAME"> it's drawn first; with neither a
   template nor a mount the page is blank. Leaving a page aborts its `signal`,
   which removes any listeners it put on document or window.

   No element may have a page's address as its id: the browser would jump to
   it when that address is opened.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var SITE = 'EGE \'99';
  var outlet = document.getElementById('view');
  var running = null;
  var now = { name: 'home', arg: '' };
  var first = true;

  function parse() {
    var raw = location.hash.replace(/^#\/?/, '');
    var parts = raw.split('/');
    var name = decodeURIComponent(parts[0] || 'home').toLowerCase();
    var arg = decodeURIComponent(parts.slice(1).join('/'));
    if (name === 'dashboard' || name === 'login') { return { name: 'me', arg: '' }; }
    /* anything that isn't a page is a player id: #stogsdill */
    if (!EGE.views[name] || name === 'player') { return { name: 'player', arg: name }; }
    return { name: name, arg: arg };
  }

  /* a blank page still says where you are to a screen reader */
  function blank(def) {
    var h = document.createElement('h1');
    h.className = 'sr-only';
    h.textContent = def.title || SITE;
    return h;
  }

  function draw() {
    now = parse();
    var login = EGE.views[now.name].own && (!EGE.shell.ctx.me || EGE.views.login.back());
    var show = login ? 'login' : now.name;
    var def = EGE.views[show];
    var tpl = document.getElementById('view-' + show);

    if (running) { running.abort(); }
    running = new AbortController();

    outlet.replaceChildren(tpl ? tpl.content.cloneNode(true) : blank(def));
    outlet.setAttribute('data-view', show);
    document.title = (def.title ? def.title + ' · ' : '') + SITE;
    EGE.shell.closeBell();
    EGE.tabs.mark(def.tab);
    if (def.mount) { def.mount(EGE.shell.ctx, now.arg, running.signal); }

    /* to the top, and focus to the new page for keyboard and screen-reader users */
    if (!first) {
      window.scrollTo(0, 0);
      outlet.focus({ preventScroll: true });
    }
    first = false;
  }

  EGE.router = {
    current: function () { return now; },
    /* draw the current address again (after logging in or out) */
    go: draw
  };

  /* live (js/neon.js): look for new saves or a new sim before drawing, at
     most every 20 seconds; if there are any, the bell again too */
  function onHash() {
    if (!EGE.neon || !EGE.neon.live) { draw(); return; }
    EGE.neon.sync().then(function (changed) { return changed ? EGE.shell.refresh() : null; }).then(draw, draw);
  }

  window.addEventListener('hashchange', onHash);
  var boot = EGE.neon ? EGE.neon.boot() : Promise.resolve(false);
  boot.then(function () { return EGE.testLeague.boot(); }).then(function () { return EGE.shell.refresh(); }).then(draw);
}());
