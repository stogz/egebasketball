/* ==========================================================================
   EGE in the NBA: the Neon connection (accounts and saves)
   Logins are Neon Auth (Better Auth) and data is the Neon Data API, both
   called with fetch: no SDK, no build. The tables and the functions that
   guard every read and write are in neon/schema.sql (version 2).

   How it fits together:
   - Logging in goes through a small server of ours (neon/functions/login),
     which knows the six's emails. It gives a session token (kept in this browser). Every call
     to the database goes with an anonymous Data API token and hands the
     session token to the function it calls, which looks it up in Neon
     Auth's own session table. So who you are never rides on a short-lived
     token that can run out mid-click, and only the server can say your
     login is over (it lasts seven days from the last day you used it).
   - boot() runs once before the first page is drawn: one ege_sync call
     returns who you are, the six's saves and the league rows. Rows are
     cached in this browser with their version, so a visit only downloads
     what changed (the free plan has 5 GB a month of egress). If the answer
     takes long (the database sleeps when nobody's on), the site starts from
     that copy and the answer goes in when it comes.
   - js/data.js and js/sim-data.js read that cache. A change goes through
     transact(fn): a fresh copy first, then every row fn touched is saved
     in one ege_commit call, all of them or none. If someone else saved one
     of those rows meanwhile ('stale'), fn runs again on the newest copy.
     Small background saves (notifications read, a camp paying out) go
     through a queue, one at a time per row.
   - sync() checks the versions again (at most every 20 seconds, before a
     page is drawn, and when the tab comes back into view), so a week the
     admin just published shows up without a reload. Other tabs of this
     browser hear about logins, logouts and saves straight away.

   Sample mode: with no Neon URLs in js/config.js, with ?demo in the
   address, or when Neon can't be reached on a first visit, nothing here
   runs and the site keeps its old sample data in this browser.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var CFG = EGE.config;

  var AUTH = (CFG.neonAuthUrl || '').replace(/\/$/, '');
  var API = (CFG.neonDataApiUrl || '').replace(/\/$/, '');
  var K = {
    session: 'ege.neon.session',     /* the login: Neon Auth's session token */
    who: 'ege.neon.who',             /* who it was, last time the server said (for offline only) */
    anon: 'ege.neon.anon',           /* the anonymous Data API token */
    cache: 'ege.neon.cache.v1',
    demo: 'ege.neon.demo',
    oldJwt: 'ege.neon.jwt'           /* the old login JWT (before version 2) */
  };
  var SYNC_EVERY = 20000;
  var PATIENCE = 2500;       /* starting up: this long for the database, then the copy in this browser will do */
  var HUNG = 12000;          /* no answer to a call after this long: there won't be one */

  function get(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* private mode: this visit only */ } }
  function del(k) { try { window.localStorage.removeItem(k); } catch (e) { /* nothing saved */ } }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function each(list, fn) { list.slice().forEach(function (f) { try { fn(f); } catch (e) { if (window.console) { window.console.error(e); } } }); }

  /* ?demo turns sample mode on for this browser, ?live turns it back off */
  var q = window.location && window.location.search || '';
  if (/[?&]demo\b/.test(q)) { set(K.demo, '1'); }
  if (/[?&]live\b/.test(q)) { del(K.demo); }
  var wanted = !!(AUTH && API && window.fetch) && get(K.demo) !== '1';

  var neon = EGE.neon = {
    wanted: wanted,
    live: false,          /* true once boot() read the database (or its copy in this browser) */
    offline: false,       /* the database couldn't be reached last time we tried */
    error: null,          /* why boot() fell back to sample mode */
    me: null,             /* your player id, as the server last said */
    admin: false,
    players: {},          /* id -> { name, claimed, admin, login } */
    saves: {},            /* id -> { state, version } */
    league: {},           /* key -> { state, version } */
    status: 'idle',       /* the light in the footer: idle, saving, saved, error, offline */
    statusWhy: ''
  };
  CFG.demo = !wanted;

  /* --- listeners --------------------------------------------------------------------- */

  var changeFns = [];       /* rows changed: fn(local), local when it was this tab's own transaction */
  var authFns = [];         /* who you are changed: (why) 'login', 'logout', 'expired', 'tab' */
  var statusFns = [];
  neon.onChange = function (fn) { changeFns.push(fn); };
  neon.onAuth = function (fn) { authFns.push(fn); };
  neon.onStatus = function (fn) { statusFns.push(fn); };
  function changed(local) { each(changeFns, function (fn) { fn(!!local); }); }
  function setStatus(s, why) {
    neon.status = s;
    neon.statusWhy = why || '';
    each(statusFns, function (fn) { fn(s, why || ''); });
  }

  /* --- the two kinds of token -------------------------------------------------------- */

  function session() { return get(K.session); }

  function jwtClaims(t) {
    try {
      var p = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(decodeURIComponent(escape(window.atob(p + '==='.slice((p.length + 3) % 4)))));
    } catch (e) { return null; }
  }

  /* fetch that always ends. A phone can leave a call hanging for good, say
     when the app was put away halfway, and everything after it would wait
     forever. Answers { ok, status, text }; rejects if nothing came back. */
  function call(url, opts, ms) {
    var stop = new AbortController();
    var timer = setTimeout(function () { stop.abort(); }, ms || HUNG);
    opts.signal = stop.signal;
    var p = window.fetch(url, opts).then(function (res) {
      /* it's coming: a big one may take a while on a slow connection */
      clearTimeout(timer);
      timer = setTimeout(function () { stop.abort(); }, 60000);
      return res.text().then(function (text) { return { ok: res.ok, status: res.status, text: text }; });
    });
    var done = function () { clearTimeout(timer); };
    p.then(done, done);
    return p;
  }

  function authFetch(path, opts) {
    opts = opts || {};
    return call(AUTH + path, {
      method: opts.method || 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (res) {
      var body = null;
      try { body = res.text ? JSON.parse(res.text) : null; } catch (e) { body = null; }
      if (!res.ok) {
        var err = new Error((body && (body.message || body.error)) || ('Neon Auth said ' + res.status + '.'));
        err.status = res.status; err.code = body && body.code;
        throw err;
      }
      return { body: body };
    }, function () {
      var err = new Error('Couldn\'t reach the login server. Check your connection and try again.');
      err.network = true;
      throw err;
    });
  }

  /* the anonymous token the Data API wants with every call: fetched once,
     shared by every call and tab, renewed a minute before it runs out
     (by the server's clock, in case this computer's is off) */
  var anon = (function () {
    try { var a = JSON.parse(get(K.anon)); if (a && a.token) { return a; } } catch (e) { /* none yet */ }
    return { token: null, exp: 0, skew: 0 };
  }());
  var anonWaiting = null;
  function anonFresh() { return !!(anon.token && anon.exp * 1000 > Date.now() + anon.skew + 60000); }
  function anonToken(renew) {
    if (!renew && anonFresh()) { return Promise.resolve(anon.token); }
    if (anonWaiting) { return anonWaiting; }
    anonWaiting = authFetch('/token/anonymous').then(function (r) {
      var t = r.body && r.body.token;
      var c = t && jwtClaims(t);
      if (!c) { throw new Error('Neon Auth gave no token.'); }
      var skew = c.iat ? c.iat * 1000 - Date.now() : 0;
      anon = { token: t, exp: c.exp || Math.floor((Date.now() + skew) / 1000) + 600, skew: skew };
      set(K.anon, JSON.stringify(anon));
      return t;
    }).then(function (t) { anonWaiting = null; return t; }, function (err) { anonWaiting = null; err.network = true; throw err; });
    return anonWaiting;
  }

  /* --- the Data API ---------------------------------------------------------------------
     Every call is a function (POST /rpc/<name>). A problem the function
     itself reports comes back in the answer ({ error }); a failed call
     rejects with err.network (try again), err.missing (the database hasn't
     got that function yet) or err.status. */
  function rpc(name, args, retried) {
    return anonToken(false).then(function (t) {
      return call(API + '/rpc/' + name, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: 'Bearer ' + t },
        body: JSON.stringify(args || {})
      }, name === 'ege_commit' ? 60000 : HUNG).then(null, function () {      /* (a save can be a lot to send) */
        var err = new Error('Couldn\'t reach the database.');
        err.network = true;
        throw err;
      });
    }).then(function (res) {
      var body = null;
      try { body = res.text ? JSON.parse(res.text) : null; } catch (e) { body = res.text; }
      if (res.ok) { return body; }
      /* a token that ran out (or a clock that's off): a new one, once */
      if (res.status === 401 && !retried) { anon.exp = 0; return rpc(name, args, true); }
      var err = new Error((body && body.message) || ('The database said ' + res.status + '.'));
      err.status = res.status;
      err.code = body && body.code;
      err.network = res.status >= 500 || res.status === 401 || res.status === 429;
      err.missing = res.status === 404 || (body && body.code === 'PGRST202');
      if (/^stale$/.test(err.message)) { err.stale = true; err.network = false; }
      throw err;
    });
  }

  /* --- the cache ------------------------------------------------------------------------ */

  function loadCache() {
    try {
      var c = JSON.parse(get(K.cache));
      if (c && c.saves && c.league) { return c; }
    } catch (e) { /* none */ }
    return { saves: {}, league: {}, players: {} };
  }
  function storeCache() {
    set(K.cache, JSON.stringify({ saves: neon.saves, league: neon.league, players: neon.players }));
  }

  /* saves on their way (the queue) and inside a transaction: a sync never
     overwrites those */
  var pending = {};
  var inflight = {};
  var savedAt = {};        /* slot -> when one of our saves of it went in */
  function busySlot(slot) { return pending[slot] !== undefined || !!inflight[slot]; }
  function busy() { return Object.keys(pending).length + Object.keys(inflight).length > 0; }

  /* what the server said, into the cache; true if anything changed.
     started: when that sync left, so a save of ours that went in after it
     isn't undone by its older answer */
  function merge(kind, from, started) {
    var into = kind === 'save' ? neon.saves : neon.league;
    var any = false;
    function ours(id) { var slot = kind + ':' + id; return busySlot(slot) || (savedAt[slot] || 0) > started; }
    Object.keys(from).forEach(function (id) {
      var r = from[id];
      if (!('state' in r) || ours(id)) { return; }       /* (the server sends it whenever ours differs) */
      into[id] = { state: r.state || {}, version: r.v };
      any = true;
    });
    /* gone, or not for your eyes any more (logged out of the admin) */
    Object.keys(into).forEach(function (id) {
      if (!(id in from) && !ours(id)) { delete into[id]; any = true; }
    });
    return any;
  }

  /* --- syncing ---------------------------------------------------------------------------- */

  var lastSync = 0;
  var syncing = null;
  function have() {
    var out = { saves: {}, league: {} };
    Object.keys(neon.saves).forEach(function (id) { out.saves[id] = neon.saves[id].version; });
    Object.keys(neon.league).forEach(function (k) { out.league[k] = neon.league[k].version; });
    return out;
  }
  /* who you are changed: tell the pages (not while booting: the first
     draw comes after) */
  var told = 'null|false';
  function tellAuth(why) {
    var now = neon.me + '|' + neon.admin;
    if (!neon.live || (now === told && why !== 'expired')) { told = now; return; }
    told = now;
    each(authFns, function (fn) { fn(why); });
  }

  /* one round trip; rejects if the database can't be reached. quiet: the
     caller tells the pages who you are */
  function syncNow(quiet) {
    if (syncing) { return syncing; }
    var sent = session();
    var started = Date.now();
    syncing = rpc('ege_sync', { p_session: sent, p_have: have() }).then(function (r) {
      syncing = null;
      lastSync = Date.now();
      if (neon.offline) { neon.offline = false; setStatus(busy() ? 'saving' : 'idle'); }
      var players = {};
      (r.players || []).forEach(function (p) { players[p.id] = { name: p.name, claimed: !!p.claimed, admin: !!p.admin, login: p.login || (p.claimed ? 'ready' : 'new') }; });
      var news = JSON.stringify(players) !== JSON.stringify(neon.players);
      neon.players = players;
      news = merge('save', r.saves || {}, started) || news;
      news = merge('league', r.league || {}, started) || news;
      /* who you are: the server's word, every time */
      var why = 'server';
      if (session() === sent) {
        if (sent && (!r.signedIn || !r.me)) { why = 'expired'; forget(); } else { neon.me = r.me || null; neon.admin = !!(r.me && r.admin); }
      }
      set(K.who, JSON.stringify({ me: neon.me, admin: neon.admin }));
      storeCache();
      if (news) { changed(); }
      if (!quiet || why === 'expired') { tellAuth(why); }
      return news;
    }, function (err) {
      syncing = null;
      if (err.network) {
        neon.offline = true;
        setStatus('offline', 'Can\'t reach the database right now. Nothing new will save until it\'s back.');
      }
      throw err;
    });
    return syncing;
  }

  /* a sync that tries again (three times in all) while the database can't
     be reached */
  function syncSure(n) {
    n = n || 1;
    return syncNow().then(null, function (err) {
      if (err.network && n < 3) { return wait(n * 1200).then(function () { return syncSure(n + 1); }); }
      throw err;
    });
  }

  /* the login is over: forget it here (the server already has) */
  function forget() {
    del(K.session);
    neon.me = null;
    neon.admin = false;
  }

  neon.boot = function () {
    if (!wanted) { return Promise.resolve(false); }
    var cache = loadCache();
    neon.saves = cache.saves || {};
    neon.league = cache.league || {};
    neon.players = cache.players || {};
    var hadCopy = Object.keys(neon.saves).length > 0;
    function attempt(n) {
      return syncNow().then(null, function (err) {
        if (err.network && n < 3) { return wait(n * 1500).then(function () { return attempt(n + 1); }); }
        throw err;
      });
    }
    var answer = upgradeLogin().then(function () { return attempt(1); });
    /* there's a copy here: nobody waits long for a slow database. When its
       answer does come it goes in like any other news (syncNow) */
    var first = !hadCopy ? answer : Promise.race([answer, wait(PATIENCE).then(function () { throw new Error('No answer yet.'); })]);
    return first.then(function () {
      neon.live = true;
      told = neon.me + '|' + neon.admin;
      CFG.demo = false;
      if (EGE.neon.onBoot) { each(EGE.neon.onBoot, function (fn) { fn(); }); }
      return true;
    }, function (err) {
      if (window.console) { window.console.warn('EGE: Neon unreachable.', err); }
      if (hadCopy) {
        /* the copy in this browser, read-only until the database is back */
        try {
          var who = JSON.parse(get(K.who)) || {};
          if (session()) { neon.me = who.me || null; neon.admin = !!who.admin; }
        } catch (e) { /* nobody */ }
        neon.live = true;
        neon.offline = true;
        told = neon.me + '|' + neon.admin;
        CFG.demo = false;
        if (EGE.neon.onBoot) { each(EGE.neon.onBoot, function (fn) { fn(); }); }
        setStatus('offline', 'Can\'t reach the database right now. This is the copy saved in this browser; nothing new will save until it\'s back.');
        return true;
      }
      neon.error = err.message || String(err);
      neon.live = false;
      CFG.demo = true;
      return false;
    });
  };

  /* before version 2 the site kept a login JWT; if this browser still has
     Neon Auth's cookie, find the session token behind it once, so nobody
     has to log in again for the change */
  function upgradeLogin() {
    if (!get(K.oldJwt)) { return Promise.resolve(); }
    del(K.oldJwt);
    if (session()) { return Promise.resolve(); }
    return authFetch('/get-session').then(function (r) {
      var t = r.body && r.body.session && r.body.session.token;
      if (t) { set(K.session, t); }
    }, function () { /* logged out, or the cookie is blocked: log in again */ });
  }

  /* check for news (throttled); resolves true if anything changed, false
     otherwise (or if the database can't be reached) */
  neon.sync = function (force, every) {
    if (!neon.live) { return Promise.resolve(false); }
    if (!force && Date.now() - lastSync < (every == null ? SYNC_EVERY : every)) { return Promise.resolve(false); }
    return syncNow().catch(function () { return false; });
  };

  /* --- saving --------------------------------------------------------------------------------- */

  function opId() { return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); }

  /* one ege_commit call (the same request again if the answer got lost) */
  function commit(writes) {
    var s = session();
    if (!s) {
      var e0 = new Error('Log in first.');
      e0.session = true;
      return Promise.reject(e0);
    }
    var id = opId();
    function attempt(n) {
      return rpc('ege_commit', { p_session: s, p_writes: writes, p_op: id }).then(function (r) {
        if (r && r.ok) { return r; }
        var err = new Error((r && r.message) || 'Not saved.');
        if (r && r.error === 'session') {
          err.session = true;
          err.message = 'Your login ran out. Log in again, then do that again.';
          if (session() === s) { forget(); tellAuth('expired'); }
        } else if (r && r.error === 'admin') {
          err.admin = true;
          err.message = 'Only the admin can do that.';
          syncNow().catch(function () { /* the next sync tells */ });
        } else if (r && r.error === 'stale') {
          err.stale = true;
          err.rows = r.stale || [];
          err.message = 'Someone saved this at the same moment. Try again.';
        }
        throw err;
      }, function (err) {
        if (err.network && n < 3) { return wait(n * 1200).then(function () { return attempt(n + 1); }); }
        if (err.network) {
          neon.offline = true;
          err.message = 'Couldn\'t reach the database, so that may not have saved. Check your connection, then look again.';
        }
        throw err;
      });
    }
    return attempt(1);
  }
  function applied(writes, r) {
    writes.forEach(function (w) {
      var rows = w.t === 'save' ? neon.saves : neon.league;
      var v = (w.t === 'save' ? r.saves : r.league)[w.id];
      if (v != null) { rows[w.id] = { state: clone(w.state), version: Number(v) }; savedAt[w.t + ':' + w.id] = Date.now(); }
    });
    storeCache();
  }

  /* the queue: small saves in the background, one request at a time per
     row; while one is out, newer changes wait and only the latest goes */
  function queue(kind, id, state) {
    var rows = kind === 'save' ? neon.saves : neon.league;
    var copy = clone(state);
    rows[id] = { state: copy, version: rows[id] ? rows[id].version : 0 };
    pending[kind + ':' + id] = copy;
    storeCache();
    flush(kind, id);
  }
  var idleFns = [];
  var lastErr = null;
  function settle(err) {
    lastErr = err || null;
    var w = idleFns;
    idleFns = [];
    w.forEach(function (fn) { fn(err || null); });
  }
  function flush(kind, id) {
    var slot = kind + ':' + id;
    if (inflight[slot] || pending[slot] === undefined) { return; }
    var state = pending[slot];
    delete pending[slot];
    var rows = kind === 'save' ? neon.saves : neon.league;
    var w = { t: kind, id: id, v: rows[id] ? rows[id].version : 0, state: state };
    inflight[slot] = true;
    setStatus('saving');
    commit([w]).then(function (r) {
      delete inflight[slot];
      var v = (kind === 'save' ? r.saves : r.league)[id];
      /* keep a newer change made meanwhile; only the version moves */
      rows[id] = { state: pending[slot] !== undefined ? rows[id].state : state, version: Number(v) };
      savedAt[slot] = Date.now();
      lastErr = null;
      storeCache();
      if (pending[slot] !== undefined) { flush(kind, id); return; }
      if (!busy()) { setStatus('saved'); settle(null); }
    }, function (err) {
      delete inflight[slot];
      delete pending[slot];
      if (err.stale) {
        /* saved from somewhere else since: take theirs */
        setStatus('error', 'That was changed somewhere else at the same moment, so it didn\'t save. The newest copy is loaded.');
        syncNow().then(function () { changed(); }, function () { /* offline: said so */ });
      } else {
        setStatus(err.network ? 'offline' : 'error', err.message);
      }
      if (!busy()) { settle(err); }
    });
  }
  /* resolves once the queue is empty (rejects if the last save failed) */
  neon.whenSaved = function () {
    if (!busy()) { return lastErr ? Promise.reject(lastErr) : Promise.resolve(true); }
    return new Promise(function (resolve, reject) { idleFns.push(function (err) { if (err) { reject(err); } else { resolve(true); } }); });
  };
  function whenIdle() {
    if (!busy()) { return Promise.resolve(); }
    return new Promise(function (resolve) { idleFns.push(function () { resolve(); }); });
  }

  /* --- transactions ----------------------------------------------------------------------------
     transact(fn): fn reads the cache and makes its changes the usual way
     (savePlayer, adminSavePlayer, saveLeague); here they're held back,
     and once fn is done they go to the server together, each with the
     version it was made from. All of them are saved or none is. If one of
     those rows was saved somewhere else meanwhile, fn runs again on the
     newest copy (three tries). fn may return a value or a Promise (a
     rejected one saves nothing); its changes must be made before it
     returns. opts.fresh: skip the sync first if the last one is younger
     than that many ms. */
  var tx = null;
  var txChain = Promise.resolve();
  function txWrite(kind, id, state) {
    var slot = kind + ':' + id;
    var rows = kind === 'save' ? neon.saves : neon.league;
    if (!tx.writes[slot]) {
      tx.order.push(slot);
      tx.writes[slot] = { t: kind, id: id, v: rows[id] ? rows[id].version : 0, state: null };
    }
    tx.writes[slot].state = clone(state);
  }
  function runTx(fn, opts) {
    var tries = 0;
    function attempt() {
      tries += 1;
      var skip = tries === 1 && opts.fresh && Date.now() - lastSync < opts.fresh && !neon.offline;
      return whenIdle().then(function () { return skip ? null : syncSure(); }).then(function () {
        var t = { writes: {}, order: [] };
        var out;
        tx = t;
        try { out = fn(); } catch (e) { out = Promise.reject(e); }
        tx = null;
        return Promise.resolve(out).then(function (value) {
          if (!t.order.length) { return value; }
          var writes = t.order.map(function (slot) { return t.writes[slot]; });
          setStatus('saving');
          return commit(writes).then(function (r) {
            applied(writes, r);
            setStatus('saved');
            changed(true);
            return value;
          }, function (err) {
            if (err.stale && tries < 3) { return attempt(); }
            setStatus(err.network ? 'offline' : 'idle', err.network ? err.message : '');
            throw err;
          });
        });
      }, function (err) {
        if (err.network) { err.message = 'Couldn\'t reach the database, so nothing was saved. Check your connection and try again.'; }
        throw err;
      });
    }
    return attempt();
  }
  var txOut = 0;
  neon.transact = function (fn, opts) {
    if (!neon.live) { return Promise.resolve().then(fn); }
    txOut += 1;
    var p = txChain.then(function () { return runTx(fn, opts || {}); });
    var done = function () { txOut -= 1; };
    p.then(done, done);
    txChain = p.then(null, function () { /* the next one runs anyway */ });
    return p;
  };
  neon.inTransaction = function () { return !!tx; };

  /* your own save (anyone else's needs the admin) */
  neon.savePlayer = function (id, state) {
    if (!neon.live) { return; }
    if (tx) { txWrite('save', id, state); return; }
    if (id !== neon.me) { return; }
    queue('save', id, state);
  };
  /* the admin saving anyone's (the server checks players.is_admin) */
  neon.adminSavePlayer = function (id, state) {
    if (!neon.live) { return; }
    if (tx) { txWrite('save', id, state); return; }
    if (!neon.admin && id !== neon.me) { return; }
    queue('save', id, state);
  };
  /* the league (the admin's) */
  neon.saveLeague = function (key, state) {
    if (!neon.live) { return; }
    if (tx) { txWrite('league', key, state); return; }
    if (!neon.admin) { return; }
    queue('league', key, state);
  };

  /* reads see what a transaction has changed so far */
  neon.saveState = function (id) {
    if (tx && tx.writes['save:' + id]) { return clone(tx.writes['save:' + id].state); }
    return neon.saves[id] ? clone(neon.saves[id].state) : null;
  };
  neon.leagueState = function (key) {
    if (tx && tx.writes['league:' + key]) { return clone(tx.writes['league:' + key].state); }
    return neon.league[key] ? clone(neon.league[key].state) : null;
  };
  neon.saveIds = function () {
    var ids = Object.keys(neon.saves);
    if (tx) { tx.order.forEach(function (slot) { var m = /^save:(.+)$/.exec(slot); if (m && ids.indexOf(m[1]) === -1) { ids.push(m[1]); } }); }
    return ids;
  };

  /* --- logging in -------------------------------------------------------------------------------- */

  /* the login server (neon/functions/login): it knows everyone's email, so
     this browser doesn't have to. Problems reject with err.why, the server's
     word for what went wrong ('wrong', 'sent', 'old', 'wait' ...). */
  function loginCall(body) {
    return call(CFG.neonLoginUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }, 45000).then(function (res) {
      try { return JSON.parse(res.text) || {}; } catch (e) { return {}; }
    }, function () {
      var err = new Error('Couldn\'t reach the login server. Check your connection and try again.');
      err.network = true;
      throw err;
    }).then(function (r) {
      if (r.ok) { return r; }
      var err = new Error(r.message || 'The login server had a problem. Try again in a minute.');
      err.why = r.error || 'down';
      throw err;
    });
  }
  /* a login is kept in this browser (the server may yet say it's over) */
  neon.hasSession = function () { return !!session(); };
  /* where a player's login stands: 'new' (no password), 'sent' (saved one,
     the link in the email not opened yet) or 'ready' */
  neon.loginState = function (id) { return (neon.players[id] && neon.players[id].login) || 'new'; };
  /* a sync that leaves from now on, not one already on its way */
  function syncAgain() { return (syncing ? syncing.then(null, function () { /* this one tells */ }) : Promise.resolve()).then(function () { return syncNow(true); }); }
  function fresh(r) { return syncAgain().then(function () { return r; }, function () { return r; }); }

  /* a first password: an email goes out, and it works once its link is opened.
     Answers { mail }: 'reset' or 'verify', how that email is worded */
  neon.setPassword = function (id, pw) {
    return loginCall({ op: 'password', player: id, password: pw, back: window.location.origin + window.location.pathname }).then(fresh, function (err) {
      if (err.why === 'taken') { return fresh().then(function () { throw err; }); }
      throw err;
    });
  };
  /* back from that link, with its key */
  neon.openLink = function (id, key) { return loginCall({ op: 'open', player: id, key: key }).then(fresh); };

  neon.signIn = function (id, pw) {
    return loginCall({ op: 'login', player: id, password: pw }).then(function (r) {
      var old = session();
      if (old && old !== r.token) { dropSession(old); }
      set(K.session, r.token);
      return syncAgain();
    }).then(function () {
      if (neon.me !== id) { throw new Error('Logged in, but the database didn\'t take it. Try again.'); }
      tellAuth('login');
      return neon.me;
    });
  };

  /* a session token, gone for good on the server */
  function dropSession(token) {
    return rpc('ege_sign_out', { p_session: token }).then(null, function () { /* it runs out on its own */ });
  }
  function signOutServer(token) {
    var b = authFetch('/sign-out', { method: 'POST', body: {} }).then(null, function () { /* no cookie: fine */ });
    return Promise.all([dropSession(token), b]);
  }
  neon.signOut = function () {
    var token = session();
    forget();
    return (token ? signOutServer(token) : Promise.resolve()).then(function () {
      /* what only the admin may read goes from this browser too */
      return syncNow(true).catch(function () {
        var any = false;
        Object.keys(neon.league).forEach(function (k) { if (/^(discord|week-preview|sim-preview)$/.test(k)) { delete neon.league[k]; any = true; } });
        storeCache();
        if (any) { changed(); }
      });
    }).then(function () {
      tellAuth('logout');
      return true;
    });
  };

  /* the admin frees a player's login (forgotten password): his Neon Auth
     user goes, his save stays, and he sets a new password by email again */
  neon.adminRelease = function (id) {
    var s = session();
    if (!s) { return Promise.reject(new Error('Log in first.')); }
    return rpc('ege_release', { p_session: s, p_id: id }).then(function (r) {
      if (r && r.ok) { return syncNow(); }
      if (r && r.error === 'session') { forget(); tellAuth('expired'); throw new Error('Your login ran out. Log in again.'); }
      throw new Error(r && r.error === 'admin' ? 'Only the admin can do that.' : ((r && r.message) || 'That didn\'t work.'));
    });
  };

  /* --- other tabs, and coming back to this one ------------------------------------------------- */

  window.addEventListener('storage', function (e) {
    if (!neon.live) { return; }
    if (e.key === K.session) {
      /* logged in or out in another tab */
      if (!e.newValue) { neon.me = null; neon.admin = false; }
      syncNow(true).then(null, function () { /* offline: the copy here */ }).then(function () { tellAuth('tab'); });
      return;
    }
    if (e.key === K.cache && e.newValue) {
      /* another tab saved or synced: take any newer copies */
      var other = null;
      try { other = JSON.parse(e.newValue); } catch (err) { return; }
      var any = false;
      [['save', neon.saves, other.saves || {}], ['league', neon.league, other.league || {}]].forEach(function (x) {
        Object.keys(x[2]).forEach(function (id) {
          var theirs = x[2][id];
          var mine = x[1][id];
          if (busySlot(x[0] + ':' + id) || !theirs || (mine && mine.version >= theirs.version)) { return; }
          x[1][id] = theirs;
          any = true;
        });
      });
      if (any) { changed(); }
    }
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && neon.live) { neon.sync(false, 5000); }
  });

  /* leaving with a save on its way: ask first */
  window.addEventListener('beforeunload', function (e) {
    if (neon.live && (busy() || txOut > 0)) { e.preventDefault(); e.returnValue = ''; }
  });
}());
