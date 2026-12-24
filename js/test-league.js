/* ==========================================================================
   EGE in the NBA: the test league (EGE.testLeague)
   A copy of the NBA the admin can play with: whole seasons, the draft,
   trades, free agency (js/office.js), as many years as he likes, and back
   to the start whenever he wants. Nobody else ever sees it and nothing in
   it touches the real league: it lives in the admin's own browser
   (IndexedDB `ege-test`), never in the database.

   While it's on (on()), the team pages, standings, scores, box scores and
   player cards show the test league instead of the real one, for him only,
   with a bar across the top that says so (js/shell.js). js/data.js and
   js/sim-data.js ask here instead of EGE.real then.

   SAVED: 'lg' (the league, EGE.office), 'sim:<year>' (that season's games,
   like js/sim-data.js keeps them), 'past:<year>' (a finished season's
   rosters), 'mark:season' and 'mark:summer' (the league as this season
   and the last summer began, to do either over).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var O = EGE.office;
  var T = EGE.timeline;
  var FLAG = 'ege.test.on';

  /* --- the browser's database --------------------------------------------------------------
     (in memory only if there isn't one: a private window) */
  var db = null;
  var trouble = null;      /* why nothing gets saved */
  function connect() {
    return new Promise(function (done) {
      if (!window.indexedDB) { done(null); return; }
      try {
        var req = window.indexedDB.open('ege-test', 1);
        req.onupgradeneeded = function () { req.result.createObjectStore('kv'); };
        req.onsuccess = function () { done(req.result); };
        req.onerror = req.onblocked = function () { done(null); };
      } catch (e) { done(null); }
    });
  }
  function write(pairs, gone) {
    if (!db) { return Promise.resolve(); }
    return new Promise(function (done) {
      var tx = db.transaction('kv', 'readwrite');
      var kv = tx.objectStore('kv');
      (gone || []).forEach(function (k) { kv.delete(k); });
      Object.keys(pairs).forEach(function (k) { kv.put(pairs[k], k); });
      tx.oncomplete = function () { trouble = null; done(); };
      tx.onerror = tx.onabort = function () { trouble = 'This browser is out of room: the test league isn\'t being saved.'; done(); };
    });
  }
  function readAll() {
    return new Promise(function (done) {
      var out = {};
      if (!db) { done(out); return; }
      var req = db.transaction('kv').objectStore('kv').openCursor();
      req.onsuccess = function () {
        var c = req.result;
        if (!c) { done(out); return; }
        out[c.key] = c.value;
        c.continue();
      };
      req.onerror = function () { done(out); };
    });
  }

  /* --- what's loaded ------------------------------------------------------------------------- */

  var lg = null;
  var sim = { seasons: {}, posts: {}, moves: {}, preview: null, undo: {} };
  var past = {};
  var marks = {};
  var flag = false;

  /* js/management.js keeps each player's composites on him: work them out again */
  function pack(o) { return JSON.stringify(o, function (k, v) { return k === 'c' || k === 'cFor' ? undefined : v; }); }
  function readFlag() { try { return window.localStorage.getItem(FLAG) === '1'; } catch (e) { return false; } }
  function setFlag(yes) {
    flag = yes;
    try { if (yes) { window.localStorage.setItem(FLAG, '1'); } else { window.localStorage.removeItem(FLAG); } } catch (e) { /* this visit only */ }
  }
  /* a run from before players had habits (js/real-arcs.js): give them theirs */
  function upgrade(old) {
    if (!old || old.v >= 2) { return old; }
    old.v = 2;
    old.teams.reduce(function (all, t) { return all.concat(t.roster, t.stash || []); }, []).concat(old.free).forEach(function (p) {
      if (p.real && !p.habits) { p.habits = EGE.real.habitsAt(p.id, p.age); }
    });
    return old;
  }
  function unpack(all) {
    lg = all.lg ? upgrade(JSON.parse(all.lg)) : null;
    sim.seasons = {};
    past = {};
    marks = {};
    Object.keys(all).forEach(function (k) {
      var m = /^(sim|past|mark):(\w+)$/.exec(k);
      if (!m) { return; }
      if (m[1] === 'mark') { marks[m[2]] = all[k]; } else { (m[1] === 'sim' ? sim.seasons : past)[m[2]] = JSON.parse(all[k]); }
    });
  }
  var opened = null;
  function openBox() {
    opened = opened || connect().then(function (d) { db = d; return readAll(); }).then(function (all) { if (!lg) { unpack(all); } });
    return opened;
  }
  /* before the first page is drawn (js/router.js), if he left it on */
  function boot() {
    if (!readFlag()) { return Promise.resolve(); }
    return openBox().then(function () { flag = !!lg; });
  }
  function admin() { return !!(EGE.auth && EGE.auth.isAdmin()); }
  function on() { return flag && !!lg && admin(); }

  function save(more, gone) {
    var out = Object.assign({ lg: pack(lg) }, more);
    return write(out, gone);
  }
  /* how the league stands now, to come back to */
  function mark(name) {
    marks[name] = { year: lg.year, lg: pack(lg) };
    var out = {};
    out['mark:' + name] = marks[name];
    return out;
  }

  /* --- starting, leaving, starting over ---------------------------------------------------------- */

  function need() { if (!admin()) { throw new Error('Admins only.'); } }
  function seed() { return Math.random().toString(36).slice(2, 8); }
  /* every run has its own luck: which take of each game counts (js/season.js) */
  function takeOf() {
    var h = 0;
    lg.seed.split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) % 900; });
    return 1 + h;
  }
  function fresh(s) {
    var year = Math.max(EGE.config.year, T.nbaFirst);
    var gone = Object.keys(past).map(function (y) { return 'past:' + y; }).concat(Object.keys(sim.seasons).map(function (y) { return 'sim:' + y; }), ['mark:summer']);
    lg = O.create(year, s || seed());
    sim.seasons = {};
    past = {};
    marks = {};
    return save(mark('season'), gone);
  }
  /* turn it on: the run he left, or a new one */
  function start(s) {
    return openBox().then(function () {
      need();
      setFlag(true);
      return lg ? null : fresh(s);
    });
  }
  function stop() { setFlag(false); return Promise.resolve(); }
  function reset(s) { return Promise.resolve().then(need).then(function () { return fresh(s); }); }

  /* back to this season's opening night ('season') or to the end of the
     last one ('summer'), with new luck from there on */
  function redo(what) {
    return Promise.resolve().then(function () {
      need();
      if (!canRedo(what)) { throw new Error('There\'s nothing to do over yet.'); }
      var gone = [];
      lg = upgrade(JSON.parse(marks[what].lg));
      lg.seed = seed();
      lg.rev += 1;
      Object.keys(sim.seasons).forEach(function (y) {
        if (Number(y) > lg.year || (Number(y) === lg.year && !lg.over)) { delete sim.seasons[y]; gone.push('sim:' + y); }
      });
      Object.keys(past).forEach(function (y) { if (Number(y) >= lg.year) { delete past[y]; gone.push('past:' + y); } });
      if (marks.summer && !lg.over && marks.summer.year >= lg.year) { delete marks.summer; gone.push('mark:summer'); }
      return save(null, gone);
    });
  }
  function canRedo(what) {
    if (!lg || !marks[what]) { return false; }
    if (what === 'season') { return marks.season.year === lg.year && lg.stretch > 0; }
    return lg.phase !== 'season' || !lg.over;
  }

  /* --- the season ---------------------------------------------------------------------------------- */

  function regularDone(st) { return EGE.season.regular(st).every(function (g) { return st.results[g.id]; }); }
  function records(st) {
    var rec = {};
    EGE.season.regular(st).forEach(function (g) {
      var r = st.results[g.id];
      [g.home, g.away].forEach(function (id) { rec[id] = rec[id] || [0, 0]; });
      rec[r.s[0] > r.s[1] ? g.home : g.away][0] += 1;
      rec[r.s[0] > r.s[1] ? g.away : g.home][1] += 1;
    });
    return rec;
  }
  /* a line for HISTORY.DAT: who won it, against whom, the best record, the
     scoring leader (70 games, or the most points of anyone) */
  function lineOf(st, rec) {
    var last = st.playoffs.series.filter(function (s) { return s.round === 4; })[0];
    var best = Object.keys(rec).sort(function (a, b) { return rec[b][0] - rec[a][0] || (a < b ? -1 : 1); })[0];
    var top = Object.keys(st.stats).map(function (id) { return { id: id, s: st.stats[id].rs }; }).filter(function (x) { return x.s && x.s.g >= 58; })
      .sort(function (a, b) { return b.s.pts / b.s.g - a.s.pts / a.s.g; })[0];
    var name = null;
    O.season(lg).forEach(function (t) { t.roster.forEach(function (p) { if (top && p.id === top.id) { name = p.name; } }); });
    return { y: st.year, champ: st.champion, other: last.hi === st.champion ? last.lo : last.hi, games: last.games.length,
      best: best, w: rec[best][0], l: rec[best][1], top: top ? { id: top.id, name: name || top.id, t: top.s.team, ppg: Math.round(top.s.pts / top.s.g * 10) / 10 } : null };
  }
  /* play until 'next' (two weeks), 'deadline' (the last stretch before it is
     next), 'playoffs' (the regular season is over) or 'end' (a champion;
     it stops at the deadline if there are trade offers to answer).
     tick(label) after every two weeks. Gives { stopped } if it did */
  function play(until, tick) {
    var ran = 0;
    function step() {
      var st = EGE.data._playStretch(lg.year, takeOf());
      ran += 1;
      O.played(lg, st.published);
      var more = {};
      if (st.champion) {
        var rec = records(st);
        O.finished(lg, rec, lineOf(st, rec));
        Object.assign(more, mark('summer'));
      }
      more['sim:' + lg.year] = JSON.stringify(st);
      return save(more).then(function () {
        if (tick) { tick(st); }
        if (st.champion || until === 'next') { return {}; }
        if (until === 'deadline' && O.lastCall(lg)) { return {}; }
        if (until === 'playoffs' && regularDone(st)) { return {}; }
        if (until === 'end' && O.lastCall(lg) && lg.offers.length) { return { stopped: true }; }
        /* let the page draw in between */
        return new Promise(function (r) { setTimeout(r, 0); }).then(step);
      });
    }
    return Promise.resolve().then(function () {
      need();
      if (lg.phase !== 'season' || lg.over) { throw new Error('The season is over.'); }
      return step();
    }).then(function (r) { r.ran = ran; return r; });
  }

  /* --- everything else ----------------------------------------------------------------------------------
     act('trade', offer) runs EGE.office.trade(lg, offer) and saves. july
     also puts the season that's over away; open marks the new season's start */
  function act(name) {
    var args = [lg].concat(Array.prototype.slice.call(arguments, 1));
    return Promise.resolve().then(function () {
      need();
      var out = O[name].apply(null, args);
      var more = {};
      if (name === 'july') { past[out.year] = out; more['past:' + out.year] = pack(out); }
      if (name === 'open') { Object.assign(more, mark('season')); }
      return save(more).then(function () { return out; });
    });
  }

  /* --- instead of EGE.real, for js/data.js and js/sim-data.js --------------------------------------------- */

  function season(year, games, n) {
    if (!lg || year < lg.start) { return EGE.real.season(year, games, n); }
    if (year === lg.year) { return O.season(lg, n); }
    if (past[year]) { return O.season(past[year], n); }
    throw new Error('The test league hasn\'t reached ' + T.seasonLabel(year) + '.');
  }

  EGE.testLeague = {
    /* on for him now? is there a run to go back to? */
    on: on,
    boot: boot,
    open: openBox,
    any: function () { return !!lg; },
    start: start,
    stop: stop,
    reset: reset,
    redo: redo,
    canRedo: canRedo,
    trouble: function () { return trouble; },
    league: function () { return lg; },
    sim: function () { return sim; },
    play: play,
    act: act,
    teams: function () { return O.season(lg); },
    /* like EGE.real */
    maxRoster: O.rules.max,
    year: function () { return lg.year; },
    from: function () { return lg.start; },
    season: season,
    free: function (year) { return season(year, 0).free; }
  };
}());
