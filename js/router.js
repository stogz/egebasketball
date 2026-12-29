/* ==========================================================================
   EGE in the NBA: the router
   One page, like EGE Football. The part after # says what to show, and
   changing it swaps the view without reloading the site:

     #home  (or nothing)        overalls, scores, news    #home/news scrolls there
     #cards                     packs and your collection

     #league                    the League tab: #scores until the six are in
                                the NBA, #teams from then on
     #teams  #teams/98          the standings (of 1997-98); locked for all but
                                the admin until the league's date gets there
     #team/lal98                one team in one season: the 1997-98 Lakers
                                (#team/lal: this season)
     #scores  #game/<id>  #live/<id>
     #players  #players/stew    the list, filtered
     #stogsdill                 a player's card (any player's id)
     #rankings                  the class of 1997 with the six in it
     #timeline                  the calendar, the road, the drafts, the eras
     #admin  #sim  #office  #office/trades      the admin's

     #me                        the Player Dashboard (#dashboard too)
     #me/schedule  #me/sponsors  #me/career
     #shop  #shop/boosters  #shop/training      Progression
     #camps                     the summer camps after the junior year
     #ratings  #ratings/lineup  how it all works
     #login  #login/shop        log in, then go back to Progression

   Each view is a <template id="view-NAME"> in index.html plus a script in
   js/pages/ that registers it with EGE.view(). Leaving a view aborts its
   `signal`, which removes any listeners it put on document or window.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var outlet = document.getElementById('view');
  var running = null;
  var now = { name: 'home', arg: '' };
  var first = true;

  function parse() {
    var raw = location.hash.replace(/^#\/?/, '');
    var parts = raw.split('/');
    var name = decodeURIComponent(parts[0] || 'home').toLowerCase();
    var arg = decodeURIComponent(parts.slice(1).join('/'));
    if (name === 'league') { name = EGE.tabs.leagueFront(); }
    if (name === 'dashboard') { name = 'me'; }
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
    EGE.shell.markPage(def.title || now.name);
    EGE.tabs.mark(def.tab, typeof def.section === 'function' ? def.section(now.arg) : def.section);

    if (EGE.shell.teamsLocked()) { EGE.ui.lockTeamLinks(outlet); }
    def.mount(EGE.shell.ctx, now.arg, running.signal);

    /* #home/news, #teams/standings: scroll to that part; anything else: to the top.
       (Nothing on a page may have that page's address as its id: the browser would jump
       to it when that address is opened. A page's own box is id="NAME-page".) */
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
    go: draw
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
