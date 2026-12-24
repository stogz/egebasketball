/* ==========================================================================
   EGE in the NBA: the router
   One page, like EGE Football. The part after # says what to show, and
   changing it swaps the view without reloading the site:

     #home  (or nothing)        the dashboard      #home/news scrolls to News
     #players  #players/stew    the list, filtered
     #teams    #teams/standings (locked for all but the admin until 1997-98)
     #shop  #shop/boosters  #shop/training
     #cards
     #login  #login/shop        log in, then go back to the shop
     #ratings  #ratings/lineup  how ratings work (scale, overall, attributes,
                                archetypes, lineup check, team identities)
     #teams/98                  the standings of another season (1997-98)
     #team/lal98                one team in one season: the 1997-98 Lakers
                                (#team/lal: this season)
     #ratings/ai                how the front-office AI works
     #camps                     the summer camps after the junior year
     #sim  #sim/trades  #sim/rosters  running the league, real or test (admins;
                                #office, where the test league was, goes there)
     #stogsdill                 a player's card (any player's id)

   Each view is a <template id="view-NAME"> in index.html plus a script in
   js/pages/ that registers it with EGE.view(). Leaving a view aborts its
   `signal`, which removes any listeners it put on document or window.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var outlet = document.getElementById('view');
  var running = null;
  var again = null;       /* the view on the screen draws itself again with this, if it gave us one */
  var now = { name: 'home', arg: '' };
  var first = true;

  function parse() {
    var raw = location.hash.replace(/^#\/?/, '');
    var parts = raw.split('/');
    var name = decodeURIComponent(parts[0] || 'home').toLowerCase();
    var arg = decodeURIComponent(parts.slice(1).join('/'));
    if (name === 'office') {
      name = 'sim';
      arg = arg.replace(/^teams/, 'rosters');
      history.replaceState(history.state, '', '#sim' + (arg ? '/' + arg : ''));
    }
    /* anything that isn't a view is a player id: #stogsdill */
    if (!EGE.views[name] || name === 'player') { return { name: 'player', arg: name }; }
    return { name: name, arg: arg };
  }

  function draw() {
    now = parse();
    var def = EGE.views[now.name];
    var tpl = document.getElementById('view-' + now.name);

    if (running) { running.abort(); }
    running = new AbortController();

    var old = document.querySelector('.toast');
    if (old) { old.remove(); }

    outlet.replaceChildren(tpl.content.cloneNode(true));
    outlet.setAttribute('data-view', now.name);
    document.title = (def.title ? def.title + ' · ' : '') + 'EGE in the NBA';
    EGE.shell.markTab(def.tab || now.name, def.title || now.name);
    EGE.shell.testBar();

    if (EGE.shell.teamsLocked()) { EGE.ui.lockTeamLinks(outlet); }
    again = def.mount(EGE.shell.ctx, now.arg, running.signal);

    /* #home/news, #teams/standings: scroll to that part; anything else: to the top */
    var target = now.arg && /^[a-z-]+$/.test(now.arg) ? outlet.querySelector('#' + now.arg) : null;
    if (target) {
      target.scrollIntoView();
    } else if (!first) {
      window.scrollTo(0, 0);
    }
    /* move focus to the new view for keyboard and screen-reader users */
    if (!first) { outlet.focus({ preventScroll: true }); }
    first = false;
  }

  EGE.router = {
    current: function () { return now; },
    /* draw the current address again (after logging in or out) */
    go: draw,
    /* the same after a change to what's on the page. A view whose mount()
       gives back a function does it in place, without going to the top */
    redraw: function () { if (typeof again === 'function') { again(); } else { draw(); } }
  };

  /* live (js/neon.js): look for new saves or a new sim before drawing, at
     most every 20 seconds; if the header's wallet changed, rebuild it */
  function onHash() {
    if (!EGE.neon || !EGE.neon.live) { draw(); return; }
    EGE.neon.sync().then(function (changed) { return changed ? EGE.shell.refresh() : null; }).then(draw, draw);
  }

  window.addEventListener('hashchange', onHash);
  var boot = EGE.neon ? EGE.neon.boot() : Promise.resolve(false);
  boot.then(function () { return EGE.testLeague.boot(); }).then(function () { return EGE.shell.refresh(); }).then(draw);
}());
