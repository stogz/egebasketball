/* ==========================================================================
   EGE '99: the router
   One page. The part after # says what to show, and changing it swaps the
   page without reloading the site: #home (or nothing), #cards, #league, #me,
   and the pages inside each tab (js/pages/blank.js lists them all).

     #scores/3      the page "scores", with "3" for it to use
     #stogsdill     one of the six: their Player Dashboard, for anyone to look
                    at (#stogsdill/progression). Yours is still #me
     #1234          anything else that isn't a page is an NBA player's id
     #dashboard     the same as #me, and so is #login
     #shop          the same as #me/progression

   Your own pages (own: true) show the login instead until you log in, and
   then themselves.

   A page is what registered with EGE.view(): { title, tab, own, mount }. If
   index.html has a <template id="view-NAME"> it's drawn first (template: the
   NAME of another page's, to share it); with neither a
   template nor a mount the page is blank. Leaving a page aborts its `signal`,
   which removes any listeners it put on document or window.

   A page with tabs of its own can stay up while you go through them: keep(ctx,
   arg) says whose page it is, and as long as that's the same it isn't drawn
   again and the screen doesn't move. mount gets called, with stayed: true.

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
  var kept = '';

  function parse() {
    var raw = location.hash.replace(/^#\/?/, '');
    var parts = raw.split('/');
    var name = decodeURIComponent(parts[0] || 'home').toLowerCase();
    var arg = decodeURIComponent(parts.slice(1).join('/'));
    if (name === 'dashboard' || name === 'login') { return { name: 'me', arg: '' }; }
    if (name === 'shop') { return { name: 'me', arg: 'progression' }; }
    if (EGE.sample.players.some(function (p) { return p.id === name; })) {
      return name === EGE.shell.ctx.me ? { name: 'me', arg: arg } : { name: 'visit', arg: name + '/' + arg };
    }
    /* anything else that isn't a page is a player's id */
    if (!EGE.views[name] || name === 'player' || name === 'visit') { return { name: 'player', arg: name }; }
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
    var tpl = document.getElementById('view-' + (def.template || show));

    if (running) { running.abort(); }
    running = new AbortController();

    var keep = def.keep ? show + ' ' + def.keep(EGE.shell.ctx, now.arg) : '';
    var stayed = !!keep && keep === kept;
    kept = keep;
    if (!stayed) {
      outlet.replaceChildren(tpl ? tpl.content.cloneNode(true) : blank(def));
      EGE.widgets.build(outlet);
      outlet.setAttribute('data-view', show);
    }
    document.title = (def.title ? def.title + ' · ' : '') + SITE;
    EGE.shell.closeBell();
    EGE.tabs.mark(def.tab);
    if (def.mount) { def.mount(EGE.shell.ctx, now.arg, running.signal, stayed); }

    /* to the top, and focus to the new page for keyboard and screen-reader users */
    if (!first && !stayed) {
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

  /* fn, but no longer than ms: something slow never holds up a page */
  function within(ms, promise) {
    return Promise.race([promise, new Promise(function (r) { setTimeout(r, ms); })]);
  }
  function lightTab() { EGE.tabs.mark(EGE.views[parse().name].tab); }

  /* live (js/neon.js): look for new saves or a new sim before drawing, at
     most every 20 seconds; if there are any, the bell again too */
  var ready = false;
  function onHash() {
    if (!ready) { lightTab(); return; }        /* starting up: the page comes in a moment */
    if (!EGE.neon || !EGE.neon.live) { draw(); return; }
    within(1500, EGE.neon.sync().then(function (changed) { return changed ? EGE.shell.refresh() : null; })).then(draw, draw);
  }
  window.addEventListener('hashchange', onHash);

  /* starting up. The tab is lit first, and the bell is there already
     (js/shell.js), because the database can take a while to answer. Whatever
     goes wrong on the way, the page is drawn. */
  function oops(err) { if (window.console) { window.console.error(err); } }
  lightTab();
  (EGE.neon ? EGE.neon.boot() : Promise.resolve(false))
    .then(function () { return within(4000, EGE.testLeague.boot()); }).then(null, oops)
    .then(function () { return EGE.shell.refresh(); }).then(null, oops)
    .then(function () { ready = true; draw(); });
}());
