/* ==========================================================================
   EGE '99: what every page shares
   Who is logged in, and the bell with your notifications, which is only
   there while you are. The four tabs are js/tabs.js; js/router.js draws the
   page you're on into <main id="view">. A page that spends XP can also show
   what you have up in the header (purse).

   EGE.shell.ctx is what every page gets: { me, wallet, player, season },
   where me is the logged-in player's id or null.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var data = EGE.data;
  var icon = EGE.icon;

  var ui = EGE.ui = {
    esc: function (s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }
  };

  /* --- the team pages wait for the NBA ------------------------------------
     While the six are in high school (before 1997-98) the standings and team
     pages are for the admin only, who sees the league as it will be on its
     first opening night (data.teamsYear()). They open by themselves when the
     league's date reaches 1997-98. Those pages ask here when they're rebuilt. */
  function teamsLocked() { return EGE.config.year < EGE.timeline.nbaFirst && !EGE.auth.isAdmin(); }
  function teamsOpen() { return 'Opens with the ' + EGE.timeline.seasonLabel(EGE.timeline.nbaFirst) + ' season.'; }

  /* --- the bell -----------------------------------------------------------
     Only while you're logged in: <html data-in> makes room for it
     (css/style.css; index.html sets it first, so nothing jumps). What it
     opens is plain text for now: its design is still to come. */

  var notice = '';             /* trouble to tell you about, over the list */

  function bellHtml(inside) {
    return '<details class="bell"><summary aria-label="Notifications">' + icon('bell') +
      '<span class="bell__badge" aria-hidden="true" hidden></span></summary>' +
      '<section class="bell__pop" aria-label="Notifications">' + inside + '</section></details>';
  }
  var BELL = '<ul data-bell-list></ul><p><button type="button" data-bell-read>Mark all read</button> ' +
    '<button type="button" data-signout>Log out</button></p>';
  function makeRoom(on) { document.documentElement.toggleAttribute('data-in', on); }

  function fillBell(side, me) {
    return data.listNotifications(me).then(function (list) {
      var unread = list.filter(function (n) { return n.unread; }).length;
      var badge = side.querySelector('.bell__badge');
      badge.textContent = unread;
      badge.hidden = unread === 0;
      side.querySelector('.bell').classList.toggle('has-new', unread > 0);      /* orange; blue without */
      side.querySelector('.bell > summary').setAttribute('aria-label', 'Notifications, ' + unread + ' new');
      side.querySelector('[data-bell-list]').innerHTML =
        (notice ? '<li role="alert">' + ui.esc(notice) + '</li>' : '') +
        list.map(function (n) { return '<li>' + ui.esc(n.text) + ' ' + n.time + '</li>'; }).join('');
    });
  }

  var wiring = null;           /* aborted when the bell is rebuilt */

  function wireBell(side, me) {
    wiring = new AbortController();
    var on = { signal: wiring.signal };
    var bell = side.querySelector('.bell');
    side.querySelector('[data-bell-read]').addEventListener('click', function () {
      notice = '';
      data.markNotificationsRead(me).then(function () { return fillBell(side, me); }, function (err) { tell(err.message); });
    });
    var out = side.querySelector('[data-signout]');
    out.addEventListener('click', function () { logOut(out); });
    /* close the pop-up on a click elsewhere, on Escape, or on a link in it */
    document.addEventListener('click', function (e) {
      if (bell.open && (!bell.contains(e.target) || e.target.closest('.bell__pop a'))) { bell.open = false; }
    }, on);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && bell.open) { bell.open = false; bell.querySelector('summary').focus(); }
    }, on);
  }

  /* what every log out button does: the session is deleted, and the page is
     drawn again (your own pages turn back into the login) */
  function logOut(button) {
    button.disabled = true;
    /* live: js/neon.js tells everyone (onAuth below redraws) */
    EGE.auth.signOut().then(function () {
      if (!(EGE.neon && EGE.neon.live)) { return refresh().then(function () { EGE.router.go(); }); }
    }).catch(function (err) { button.disabled = false; tell(err.message); });
  }

  /* the XP you have, in the header, for as long as the page that asked is up
     (signal is the one its mount() got) */
  function purse(xp, signal) {
    var el = document.querySelector('.purse');
    if (xp == null || signal.aborted) { return; }
    el.innerHTML = icon('xp') + '<span class="sr-only">You have </span><b>' + Number(xp).toLocaleString('en-US') + '</b> <small>XP</small>';
    el.hidden = false;
    signal.addEventListener('abort', function () { el.hidden = true; });
  }

  function closeBell() {
    var bell = document.querySelector('.bell');
    if (bell) { bell.open = false; }
  }

  /* something went wrong (a save, a login that ran out): the bell opens on
     it, or if you're logged out the login page says it (js/pages/login.js) */
  function tell(text) {
    var side = document.querySelector('.site-side');
    notice = text;
    if (!built || !ctx.me) { return; }
    fillBell(side, ctx.me).then(function () { side.querySelector('.bell').open = true; });
  }
  function takeNotice() {
    var text = notice;
    notice = '';
    return text;
  }

  /* --- start ------------------------------------------------------------ */

  if (EGE.neon) {
    EGE.neon.onStatus(function (s, why) {
      if (s === 'error' && why) { tell(why); }
      if (s === 'saved') { notice = ''; }
    });
    /* who you are changed (logged out in another tab, the login ran out,
       logged in elsewhere): the bell and the page again. The login page
       goes on by itself after a login. */
    EGE.neon.onAuth(function (why) {
      notice = '';
      if (why === 'login') { return; }
      refresh().then(function () {
        if (why === 'expired') { tell('Your login ran out. Log in again to keep going.'); }
        if (EGE.router) { EGE.router.go(); }
      });
    });
    /* new saves or a new week from somewhere else: the bell now; the page
       too if the league's date moved (a week was published) */
    EGE.neon.onChange(function (local) {
      if (!built) { return; }
      var moved = drawnOn !== today();
      /* (a change made on this page redraws it itself) */
      refresh().then(function () { if (moved && !local && EGE.router) { EGE.router.go(); } });
    });
  }

  var ctx = { me: null, wallet: null, player: null, season: null };
  var built = false;
  var drawnOn = null;          /* the league's date when the bell was built */
  var refreshing = null;
  function today() { return String(EGE.config.date && EGE.config.date.getTime()); }

  /* who's logged in, what he has, and the bell again */
  function refresh() {
    if (refreshing) { return refreshing; }
    refreshing = build().then(function (c) { refreshing = null; return c; }, function (err) { refreshing = null; throw err; });
    return refreshing;
  }
  function build() {
    var me = EGE.auth.current();
    var side = document.querySelector('.site-side');
    var who = me ? Promise.all([data.getWallet(me), data.getPlayer(me)]) : Promise.resolve([null, null]);
    return Promise.all([who, data.season()]).then(function (res) {
      ctx.wallet = res[0][0];
      ctx.player = res[0][1];
      ctx.season = res[1];
      /* reading it while something new comes in: it stays open */
      var open = (!built || ctx.me === me) && !!side.querySelector('.bell[open]');
      ctx.me = me;
      if (wiring) { wiring.abort(); }
      makeRoom(!!me);
      side.innerHTML = me ? bellHtml(BELL) : '';
      if (me) {
        side.querySelector('.bell').open = open;
        wireBell(side, me);
        fillBell(side, me);
      }
      built = true;
      drawnOn = today();
      return ctx;
    }, function (err) {
      /* sample mode: a saved login for a player that isn't one of the six */
      if (me && !(EGE.neon && EGE.neon.live)) { return EGE.auth.signOut().then(build); }
      throw err;
    });
  }

  /* the header stays at the top; once the page has gone under it, there's a
     slight gradient below it (css/style.css, section 3) */
  function down() { document.documentElement.toggleAttribute('data-down', window.scrollY > 2); }
  window.addEventListener('scroll', down, { passive: true });
  down();

  /* before anything has loaded: the bell is there if you were logged in */
  makeRoom(EGE.auth.kept());
  if (EGE.auth.kept()) { document.querySelector('.site-side').innerHTML = bellHtml('One moment.'); }

  EGE.shell = {
    ctx: ctx,
    refresh: refresh,
    closeBell: closeBell,
    purse: purse,
    logOut: logOut,
    tell: tell,
    takeNotice: takeNotice,
    teamsLocked: teamsLocked,
    teamsOpen: teamsOpen
  };

  /* pages register themselves here (js/pages/); js/router.js draws them */
  var views = {};
  EGE.view = function (name, def) { views[name] = def; };
  EGE.views = views;
}());
