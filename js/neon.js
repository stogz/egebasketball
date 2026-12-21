/* ==========================================================================
   EGE in the NBA: the Neon connection (accounts and saves)
   Logins are Neon Auth (Better Auth) and data is the Neon Data API
   (PostgREST), both called with fetch: no SDK, no build. The tables and the
   functions that guard every write are in neon/schema.sql.

   How it fits together:
   - boot() runs once before the first page is drawn. It gets a token (yours
     if you're logged in, otherwise an anonymous one), then reads the six's
     saves and the published sim. Rows are cached in this browser with their
     version, so a visit only downloads what changed (the free plan has 5 GB
     a month of egress).
   - js/data.js and js/sim-data.js read that cache, as they used to read
     localStorage, and hand their changes to savePlayer() / saveLeague(),
     which send them to Postgres in the background (one at a time, the
     latest wins). A save from a stale copy (another tab or device saved
     since) is refused by the server; the site then reloads the fresh copy.
   - sync() checks the versions again (at most every 20 seconds, before a
     page is drawn), so a sim the admin just published shows up without a
     reload.

   Sample mode: with no Neon URLs in js/config.js, with ?demo in the address,
   or when Neon can't be reached, nothing here runs and the site keeps its
   old sample data in this browser.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var CFG = EGE.config;

  var AUTH = (CFG.neonAuthUrl || '').replace(/\/$/, '');
  var API = (CFG.neonDataApiUrl || '').replace(/\/$/, '');
  var DOMAIN = '@ege-nba.invalid';
  var K = { session: 'ege.neon.session', jwt: 'ege.neon.jwt', cache: 'ege.neon.cache.v1', demo: 'ege.neon.demo' };
  var SYNC_EVERY = 20000;

  function get(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* private mode: this visit only */ } }
  function del(k) { try { window.localStorage.removeItem(k); } catch (e) { /* nothing saved */ } }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }

  /* ?demo turns sample mode on for this browser, ?live turns it back off */
  var q = window.location && window.location.search || '';
  if (/[?&]demo\b/.test(q)) { set(K.demo, '1'); }
  if (/[?&]live\b/.test(q)) { del(K.demo); }
  var wanted = !!(AUTH && API && window.fetch) && get(K.demo) !== '1';

  var neon = EGE.neon = {
    wanted: wanted,
    live: false,          /* true once boot() read the database */
    error: null,          /* why boot() fell back to sample mode */
    me: null,             /* your player id, once logged in */
    admin: false,
    players: {},          /* id -> { name, claimed, admin } */
    saves: {},            /* id -> { state, version } */
    league: {},           /* key -> { state, version } */
    status: 'idle',       /* the save light in the footer: idle, saving, saved, error */
    emailFor: function (id) { return id + DOMAIN; }
  };
  CFG.demo = !wanted;

  /* --- tokens ------------------------------------------------------------------
     Signing in gives a session token (kept here) and sets Neon Auth's own
     cookie. The Data API wants a short-lived JWT, fetched from /token with
     either of them, and cached until a minute before it runs out. */

  function jwtClaims(t) {
    try {
      var p = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(decodeURIComponent(escape(window.atob(p + '==='.slice((p.length + 3) % 4)))));
    } catch (e) { return null; }
  }
  function fresh(t) { var c = t && jwtClaims(t); return !!(c && c.exp && c.exp * 1000 > Date.now() + 60000); }

  function authFetch(path, opts) {
    opts = opts || {};
    var headers = { 'Content-Type': 'application/json' };
    var session = get(K.session);
    if (session) { headers.Authorization = 'Bearer ' + session; }
    return window.fetch(AUTH + path, {
      method: opts.method || 'GET',
      credentials: 'include',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (res) {
      return res.text().then(function (text) {
        var body = null;
        try { body = text ? JSON.parse(text) : null; } catch (e) { body = null; }
        if (!res.ok) {
          var err = new Error((body && (body.message || body.error)) || ('Neon Auth said ' + res.status + '.'));
          err.status = res.status; err.code = body && body.code;
          throw err;
        }
        return { body: body, headers: res.headers };
      });
    });
  }

  var anonToken = null;
  function userJwt() {
    var cached = get(K.jwt);
    if (fresh(cached)) { return Promise.resolve(cached); }
    if (!get(K.session) && !neon.me) { return Promise.resolve(null); }
    return authFetch('/token').then(function (r) {
      return (r.body && r.body.token) || r.headers.get('set-auth-jwt');
    }).catch(function () {
      return authFetch('/get-session').then(function (r) { return r.headers.get('set-auth-jwt'); });
    }).then(function (t) {
      if (!t) { throw new Error('no token'); }
      set(K.jwt, t);
      return t;
    }).catch(function () {
      /* the session ran out: you're logged out */
      del(K.jwt); del(K.session);
      neon.me = null; neon.admin = false;
      return null;
    });
  }
  function token() {
    return userJwt().then(function (t) {
      if (t) { return t; }
      if (fresh(anonToken)) { return anonToken; }
      return authFetch('/token/anonymous').then(function (r) {
        anonToken = r.body && r.body.token;
        return anonToken;
      }).catch(function () { return null; });
    });
  }

  /* --- the Data API --------------------------------------------------------------- */

  function api(path, opts) {
    opts = opts || {};
    return token().then(function (t) {
      var headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
      if (t) { headers.Authorization = 'Bearer ' + t; }
      return window.fetch(API + path, {
        method: opts.method || 'GET',
        headers: headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined
      });
    }).then(function (res) {
      return res.text().then(function (text) {
        var body = null;
        try { body = text ? JSON.parse(text) : null; } catch (e) { body = text; }
        if (!res.ok) {
          var err = new Error((body && body.message) || ('The database said ' + res.status + '.'));
          err.status = res.status;
          throw err;
        }
        return body;
      });
    });
  }
  function rpc(name, args) { return api('/rpc/' + name, { method: 'POST', body: args || {} }); }

  /* --- the cache --------------------------------------------------------------------- */

  function loadCache() { try { return JSON.parse(get(K.cache)) || { saves: {}, league: {} }; } catch (e) { return { saves: {}, league: {} }; } }
  function storeCache() { set(K.cache, JSON.stringify({ saves: neon.saves, league: neon.league })); }

  function readPlayers() {
    return api('/players?select=id,name,is_admin,claimed_at').then(function (rows) {
      var out = {};
      rows.forEach(function (r) { out[r.id] = { name: r.name, claimed: !!r.claimed_at, admin: !!r.is_admin }; });
      neon.players = out;
      neon.admin = !!(neon.me && out[neon.me] && out[neon.me].admin);
    });
  }

  /* fetch only the rows whose version moved; true if anything changed */
  function readRows(table, idCol, into) {
    return api('/' + table + '?select=' + idCol + ',version').then(function (rows) {
      var stale = rows.filter(function (r) { return !into[r[idCol]] || into[r[idCol]].version !== r.version; }).map(function (r) { return r[idCol]; });
      var gone = Object.keys(into).filter(function (id) { return !rows.some(function (r) { return r[idCol] === id; }); });
      gone.forEach(function (id) { delete into[id]; });
      if (!stale.length) { return gone.length > 0; }
      var list = stale.map(function (id) { return '"' + id.replace(/"/g, '') + '"'; }).join(',');
      return api('/' + table + '?select=' + idCol + ',version,state&' + idCol + '=in.(' + encodeURIComponent(list) + ')').then(function (full) {
        full.forEach(function (r) {
          /* a save of ours still on its way wins over what the server had */
          var slot = (table === 'saves' ? 'save:' : 'league:') + r[idCol];
          if (pending[slot] !== undefined || inflight[slot]) { return; }
          into[r[idCol]] = { state: r.state || {}, version: r.version };
        });
        return true;
      });
    });
  }

  var lastSync = 0;
  var listeners = [];
  function readAll() {
    return Promise.all([readPlayers(), readRows('saves', 'player_id', neon.saves), readRows('league_state', 'key', neon.league)])
      .then(function (r) {
        lastSync = Date.now();
        storeCache();
        var changed = r[1] || r[2];
        if (changed) { listeners.forEach(function (fn) { try { fn(); } catch (e) { /* a listener's own problem */ } }); }
        return changed;
      });
  }

  /* who the JWT says you are (the server checks it again on every write) */
  function whoFromJwt(t) {
    var c = t && jwtClaims(t);
    var email = c && (c.email || '').toLowerCase();
    return email && email.slice(-DOMAIN.length) === DOMAIN ? email.slice(0, -DOMAIN.length) : null;
  }

  neon.boot = function () {
    if (!wanted) { return Promise.resolve(false); }
    var cache = loadCache();
    neon.saves = cache.saves || {};
    neon.league = cache.league || {};
    return userJwt().then(function (t) {
      neon.me = whoFromJwt(t);
      return readAll();
    }).then(function () {
      neon.live = true;
      CFG.demo = false;
      (neon.onBoot || []).forEach(function (fn) { try { fn(); } catch (e) { /* its own problem */ } });
      return true;
    }, function (err) {
      neon.error = err.message || String(err);
      neon.live = false;
      CFG.demo = true;
      if (window.console) { window.console.warn('EGE: Neon unreachable, sample mode.', err); }
      return false;
    });
  };

  /* check for new saves or a new sim (throttled); resolves true if anything changed */
  neon.sync = function (force) {
    if (!neon.live) { return Promise.resolve(false); }
    if (!force && Date.now() - lastSync < SYNC_EVERY) { return Promise.resolve(false); }
    lastSync = Date.now();
    return readAll().catch(function () { return false; });
  };
  neon.onChange = function (fn) { listeners.push(fn); };

  /* --- logging in ----------------------------------------------------------------------- */

  function afterLogin(id, body) {
    if (body && body.token) { set(K.session, body.token); }
    del(K.jwt);
    return userJwt().then(function (t) {
      if (!t) { throw new Error('Logged in, but Neon Auth gave no token. Try again, or try another browser.'); }
      neon.me = whoFromJwt(t) || id;
      return rpc('claim_player', { p_id: id });
    }).then(function () { return readAll(); }).then(function () { return neon.me; });
  }

  neon.signUp = function (id, pw) {
    var name = (neon.players[id] && neon.players[id].name) || id;
    return authFetch('/sign-up/email', { method: 'POST', body: { email: neon.emailFor(id), password: pw, name: name } })
      .then(function (r) { return afterLogin(id, r.body); }, function (err) {
        /* already signed up (the claim didn't finish last time): log in instead */
        if (err.status === 422 || /exist/i.test(err.message)) { return neon.signIn(id, pw); }
        throw err;
      });
  };

  neon.signIn = function (id, pw) {
    return authFetch('/sign-in/email', { method: 'POST', body: { email: neon.emailFor(id), password: pw } })
      .then(function (r) { return afterLogin(id, r.body); }, function (err) {
        if (err.status === 401 || /invalid/i.test(err.message)) { throw new Error('Wrong password.'); }
        throw err;
      });
  };

  neon.signOut = function () {
    var done = function () {
      del(K.session); del(K.jwt);
      neon.me = null; neon.admin = false;
      return true;
    };
    return authFetch('/sign-out', { method: 'POST', body: {} }).then(done, done);
  };

  /* --- saving --------------------------------------------------------------------------
     One request at a time per row; while one is out, newer changes wait and
     only the latest is sent. */

  var pending = {};      /* id -> the newest state not sent yet */
  var inflight = {};
  var statusListeners = [];
  function setStatus(s, why) {
    neon.status = s;
    neon.statusWhy = why || '';
    statusListeners.forEach(function (fn) { try { fn(s, why); } catch (e) { /* ignore */ } });
  }
  neon.onStatus = function (fn) { statusListeners.push(fn); };

  function busy() { return Object.keys(pending).length + Object.keys(inflight).length > 0; }

  function flush(kind, id) {
    var slot = kind + ':' + id;
    if (inflight[slot] || pending[slot] === undefined) { return; }
    var state = pending[slot];
    delete pending[slot];
    var rows = kind === 'save' ? neon.saves : neon.league;
    var version = rows[id] ? rows[id].version : 0;
    inflight[slot] = true;
    setStatus('saving');
    /* your own save, or the admin saving someone else's (#admin) */
    var call = kind === 'save' ? (id === neon.me ? rpc('save_player', { p_state: state, p_version: version })
      : rpc('admin_save_player', { p_id: id, p_state: state, p_version: version }))
      : rpc('save_league', { p_key: id, p_state: state, p_version: version });
    call.then(function (v) {
      /* keep a newer change made meanwhile; only the version moves */
      rows[id] = { state: pending[slot] !== undefined ? rows[id].state : state, version: Number(v) };
      storeCache();
      delete inflight[slot];
      if (pending[slot] !== undefined) { flush(kind, id); } else if (!busy()) { setStatus('saved'); settle(null); }
    }, function (err) {
      delete inflight[slot];
      delete pending[slot];
      if (/stale/.test(err.message)) {
        /* saved from somewhere else since: take theirs and redraw */
        setStatus('error', 'This was changed in another tab or device. Loaded the newest copy; do that again if it didn\'t stick.');
        readAll().then(function () { if (EGE.router) { EGE.router.go(); } });
      } else {
        setStatus('error', 'Not saved: ' + err.message);
      }
      if (!busy()) { settle(err); }
    });
  }

  /* resolves once everything is saved (rejects if the last save failed) */
  var waiters = [];
  function settle(err) {
    var w = waiters; waiters = [];
    w.forEach(function (fn) { fn(err); });
  }
  neon.whenSaved = function () {
    if (!busy()) { return neon.status === 'error' ? Promise.reject(new Error(neon.statusWhy)) : Promise.resolve(true); }
    return new Promise(function (resolve, reject) { waiters.push(function (err) { if (err) { reject(err); } else { resolve(true); } }); });
  };

  /* your player's save (the server refuses anyone else's) */
  neon.savePlayer = function (id, state) {
    if (!neon.live || id !== neon.me) { return; }
    var copy = clone(state);
    neon.saves[id] = { state: copy, version: neon.saves[id] ? neon.saves[id].version : 0 };
    pending['save:' + id] = copy;
    flush('save', id);
  };
  /* the admin saving anyone's (the server checks players.is_admin) */
  neon.adminSavePlayer = function (id, state) {
    if (!neon.live || !neon.admin) { return; }
    if (id === neon.me) { neon.savePlayer(id, state); return; }
    var copy = clone(state);
    neon.saves[id] = { state: copy, version: neon.saves[id] ? neon.saves[id].version : 0 };
    pending['save:' + id] = copy;
    flush('save', id);
  };
  /* the admin frees a player's login (forgotten password): his Neon Auth
     user goes, his save stays, and the next password set claims him */
  neon.adminRelease = function (id) {
    return rpc('admin_release_player', { p_id: id }).then(function () { return readAll(); });
  };

  /* the league (admins only) */
  neon.saveLeague = function (key, state) {
    if (!neon.live || !neon.admin) { return; }
    var copy = clone(state);
    neon.league[key] = { state: copy, version: neon.league[key] ? neon.league[key].version : 0 };
    pending['league:' + key] = copy;
    flush('league', key);
  };
  neon.saveState = function (id) { return neon.saves[id] ? clone(neon.saves[id].state) : null; };
  neon.leagueState = function (key) { return neon.league[key] ? clone(neon.league[key].state) : null; };

  /* leaving with a save on its way: ask first */
  window.addEventListener('beforeunload', function (e) {
    if (neon.live && busy()) { e.preventDefault(); e.returnValue = ''; }
  });
}());
