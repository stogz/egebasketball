/* ==========================================================================
   EGE in the NBA: the season sim's data (EGE.data.sim*)
   Simulation section (Website.md). The admin plays the next two weeks
   (EGE.season.advance), looks them over, plays any game or the whole two
   weeks again, and publishes them, with the post for Discord. Until then
   nobody else sees them.

   RIGHT NOW (demo): the season's state lives in this browser
   (localStorage `ege.sim.v1`): published seasons, plus the two weeks
   waiting on the admin. Only scores and takes are kept; a game's box score
   and play-by-play are played again from its seed when someone opens it.

   LATER (Neon):
     seasons        (year, engine, champion, published_batch)
     games          (id, season, date, batch, home, away, round, series,
                     home_score, away_score, ot, take, live, published)
     box_lines      (game_id, player_id, team, sec, pts, ... pm)
     player_seasons (season, player_id, part 'rs'|'po', totals)
     plays          (game_id, seq, period, clock, side, type, data)
                    only games with the six
     boosts         (game_id, player_id, kind, rolled, hit)
     lives          (game_id, members, start_at)
   Simulating runs where the admin is (the sim is deterministic, so the
   server can check a take by playing it again); publishing is one RPC
   (publish_batch) that writes the games, lines and totals and flips the
   batch to public. The Discord post goes through the bot (bot/, like EGE
   Football's), never from the browser: the webhook stays secret.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var S = EGE.season;
  var T = EGE.timeline;
  var G = EGE.game;
  var X = EGE.economy;
  var CFG = EGE.config;
  var data = EGE.data;

  var KEY = 'ege.sim.v1';

  function ok(v) { return Promise.resolve(v); }
  function fail(m) { return Promise.reject(new Error(m)); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* LIVE (js/neon.js): one league_state row a season, 'sim:<year>' (that
     season plus its Discord posts, everyone reads it), and 'sim-preview'
     (the two weeks waiting on the admin, admins only). Only an admin's
     changes are sent; anyone else's (a season set up to look at it) stay in
     this visit's memory until the admin publishes something new. */
  var N = EGE.neon;
  function live() { return !!(N && N.live); }
  var mem = null;
  var memKey = null;
  function versions() {
    return Object.keys(N.league).filter(function (k) { return /^sim/.test(k); }).sort()
      .map(function (k) { return k + '@' + N.league[k].version; }).join(',');
  }
  function fromNeon() {
    var store = { seasons: {}, posts: {}, preview: null };
    Object.keys(N.league).forEach(function (k) {
      var m = /^sim:(\d{4})$/.exec(k);
      if (!m) { return; }
      var row = N.leagueState(k) || {};
      if (row.season) { store.seasons[m[1]] = row.season; }
      Object.keys(row.posts || {}).forEach(function (pk) { store.posts[pk] = row.posts[pk]; });
    });
    var pv = N.leagueState('sim-preview');
    store.preview = (pv && pv.preview) || null;
    store.undo = (pv && pv.undo) || {};
    return store;
  }
  function load() {
    if (live()) {
      var v = versions();
      if (!mem || memKey !== v) { mem = fromNeon(); memKey = v; }
      return clone(mem);
    }
    try { return JSON.parse(window.localStorage.getItem(KEY)) || { seasons: {}, preview: null }; } catch (e) { return { seasons: {}, preview: null }; }
  }
  function save(store) {
    if (live()) {
      mem = clone(store);
      if (N.admin) {
        var years = {};
        Object.keys(store.seasons || {}).forEach(function (y) { years[y] = true; });
        Object.keys(store.posts || {}).forEach(function (pk) { years[pk.split(':')[0]] = true; });
        Object.keys(N.league).forEach(function (k) { var m = /^sim:(\d{4})$/.exec(k); if (m) { years[m[1]] = true; } });
        Object.keys(years).forEach(function (y) {
          var posts = {};
          Object.keys(store.posts || {}).forEach(function (pk) { if (pk.split(':')[0] === y) { posts[pk] = store.posts[pk]; } });
          var row = { season: store.seasons[y] || null, posts: posts };
          var had = N.leagueState('sim:' + y) || { season: null, posts: {} };
          if (JSON.stringify(row) !== JSON.stringify({ season: had.season || null, posts: had.posts || {} })) { N.saveLeague('sim:' + y, row); }
        });
        /* the two weeks waiting, and the undo snapshots: admins only */
        var pv = { preview: store.preview || null, undo: store.undo || {} };
        var hadPv = N.leagueState('sim-preview') || {};
        if (JSON.stringify(pv) !== JSON.stringify({ preview: hadPv.preview || null, undo: hadPv.undo || {} })) { N.saveLeague('sim-preview', pv); }
      }
      memKey = versions();
      return;
    }
    try { window.localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* this visit only */ }
  }

  /* the season's opening rosters (js/real.js) */
  var ctxs = {};
  function ctxFor(year) {
    if (!ctxs[year]) { ctxs[year] = { year: year, teams: EGE.real.season(year, 0) }; }
    return ctxs[year];
  }
  function teamOf(year, id) {
    var c = ctxFor(year);
    for (var i = 0; i < c.teams.length; i += 1) { if (c.teams[i].id === id) { return c.teams[i]; } }
    return null;
  }
  function nameOf(year, pid) {
    var c = ctxFor(year);
    for (var i = 0; i < c.teams.length; i += 1) {
      for (var j = 0; j < c.teams[i].roster.length; j += 1) { if (c.teams[i].roster[j].id === pid) { return c.teams[i].roster[j].name; } }
    }
    return pid;
  }
  function seasonFor(store, year) {
    if (!store.seasons[year]) {
      var st = S.create(year, ctxFor(year));
      /* as soon as the schedule is out: five LIVES for each of the six on an
         NBA roster (none yet: the six aren't on NBA rosters) */
      S.assignLives(st, ctxFor(year), members(year));
      store.seasons[year] = st;
    }
    return store.seasons[year];
  }
  /* the six on NBA rosters this season: [{ id, team }] (none until they join) */
  function members(year) {
    var out = [];
    ctxFor(year).teams.forEach(function (t) { t.roster.forEach(function (p) { if (p.ege) { out.push({ id: p.id, team: t.id }); } }); });
    return out;
  }

  /* the next batch nobody has played: after the last published one */
  function nextBatch(st) {
    var bs = S.batches(st.year);
    return bs[st.published] || null;
  }
  function gamesIn(st, n) {
    var out = S.regular(st).filter(function (g) { return g.batch === n; });
    if (st.playoffs) {
      st.playoffs.series.forEach(function (se) { se.games.forEach(function (g) { if (g.batch === n) { out.push(g); } }); });
    }
    return out.sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
  }

  /* a LIVE nobody has premiered yet keeps its result to itself */
  function hidden(st, id) {
    var lv = st.lives[id];
    if (!lv) { return false; }
    if (!lv.startAt) { return true; }
    return Date.now() < lv.startAt + (lv.duration || 0);
  }

  /* the playoffs without the LIVES nobody has watched yet: a series stops
     before one, and whatever came of it isn't known */
  function shownPlayoffs(st) {
    if (!st.playoffs) { return null; }
    var po = clone(st.playoffs);
    var known = {};
    po.series = po.series.filter(function (se) {
      var k = se.id.charAt(2);
      var from = { 2: ['R1' + k + (se.slot * 2 - 1), 'R1' + k + se.slot * 2], 3: ['R2' + k + '1', 'R2' + k + '2'], 4: ['R3E1', 'R3W1'] }[se.round] || [];
      if (!from.every(function (id) { return known[id]; })) { return false; }
      for (var i = 0; i < se.games.length; i += 1) {
        if (hidden(st, se.games[i].id)) {
          se.games = se.games.slice(0, i);
          se.wins = [0, 0];
          se.games.forEach(function (g) { var s = st.results[g.id].s; se.wins[(s[0] > s[1]) === (g.home === se.hi) ? 0 : 1] += 1; });
          se.winner = null;
          se.end = null;
        }
      }
      known[se.id] = !!se.winner;
      return true;
    });
    return po;
  }

  /* the season's totals without the LIVES nobody has watched yet */
  function shownTotals(st) {
    var ids = Object.keys(st.lives).filter(function (id) { return st.results[id] && hidden(st, id); });
    if (!ids.length) { return st; }
    var out = { stats: clone(st.stats), team: clone(st.team || {}) };
    ids.forEach(function (id) { var g = api._replay(st, id); S.tally(out, g.meta, g.res, -1); });
    return out;
  }

  /* one game as the lists show it */
  function summary(st, g, opts) {
    var r = st.results[g.id];
    var h = teamOf(st.year, g.home);
    var a = teamOf(st.year, g.away);
    var hide = r && opts && opts.public && hidden(st, g.id);
    return {
      id: g.id, date: g.date, dateLabel: T.fmt(T.parse(g.date), false), batch: g.batch,
      home: { id: g.home, abbr: h ? h.abbr : g.home, full: h ? h.full : g.home },
      away: { id: g.away, abbr: a ? a.abbr : g.away, full: a ? a.full : g.away },
      played: !!r, score: r && !hide ? r.s : null, ot: r && !hide ? r.ot : 0, take: r ? r.t : null,
      round: g.round || 0, series: g.series || null, game: g.game || null,
      live: st.lives[g.id] ? { members: st.lives[g.id].members || [], test: !!st.lives[g.id].test, startAt: st.lives[g.id].startAt || null, hidden: !!hide } : null,
      boost: r && r.boost ? r.boost : null, boosts: st.boosts[g.id] || null
    };
  }

  /* the best nights in a set of games (Hollinger game score) */
  function topLines(st, metas, results, n) {
    var lines = [];
    metas.forEach(function (g) {
      var res = results[g.id];
      if (!res) { return; }
      res.box.forEach(function (side, s) {
        var team = s === 0 ? g.home : g.away;
        var opp = s === 0 ? g.away : g.home;
        side.forEach(function (b) {
          if (b.sec <= 0) { return; }
          lines.push({ game: g.id, date: g.date, player: b.id, name: b.name, team: team, opp: opp, home: s === 0,
            gs: X.gameScore(b), pts: b.pts, reb: b.oreb + b.dreb, ast: b.ast, stl: b.stl, blk: b.blk, min: Math.round(b.sec / 60) });
        });
      });
    });
    return lines.sort(function (x, y) { return y.gs - x.gs; }).slice(0, n || 10);
  }

  /* play the next two weeks onto a copy of the published season */
  function simulate(store, year, takes) {
    var pub = seasonFor(store, year);
    var batch = nextBatch(pub);
    if (!batch) { return null; }
    var st = clone(pub);
    var ctx = ctxFor(year);
    var results = {};
    var metas = [];
    var t0 = Date.now();
    S.advance(st, ctx, batch.end, { takes: takes || {}, onGame: function (meta, res) { results[meta.id] = res; metas.push(meta); } });
    var six = [];
    metas.forEach(function (g) {
      var res = results[g.id];
      res.box.forEach(function (side, s) {
        side.forEach(function (b) {
          var boosted = st.boosts[g.id] && st.boosts[g.id][b.id];
          if (!boosted && !isSix(b.id)) { return; }
          var ovr = ovrOf(ctx, b.id);
          var pay = X.gamePay({ phase: 'nba', ovr: ovr, minutes: b.sec / 60, box: b, playoff: !!g.round });
          six.push({ game: g.id, player: b.id, name: b.name, team: s === 0 ? g.home : g.away, booster: boosted || null,
            min: Math.round(b.sec / 60), pts: b.pts, reb: b.oreb + b.dreb, ast: b.ast, grade: pay.grade ? pay.grade.label : '', z: Math.round(pay.z * 100) / 100,
            xp: pay.xp, cash: pay.cash, standIn: !isSix(b.id) });
        });
      });
    });
    return {
      year: year, batch: batch.n, start: batch.start, end: batch.end, takes: takes || {},
      state: st, games: metas.map(function (g) { return g.id; }), top: topLines(st, metas, results, 10), six: six,
      ms: Date.now() - t0, at: Date.now()
    };
  }
  function isSix(id) { return !!(EGE.sample && EGE.sample.players.some(function (p) { return p.id === id; })); }
  function ovrOf(ctx, id) {
    for (var i = 0; i < ctx.teams.length; i += 1) {
      for (var j = 0; j < ctx.teams[i].roster.length; j += 1) { if (ctx.teams[i].roster[j].id === id) { return ctx.teams[i].roster[j].ovr; } }
    }
    return 75;
  }

  /* records for js/real.js once a season is played to the end */
  function shareRecords(st) {
    if (!EGE.real || !EGE.real.setRecords) { return; }
    var sched = S.regular(st);
    var done = sched.every(function (g) { return st.results[g.id]; });
    if (!done) { EGE.real.setRecords(st.year, null); return; }
    var rec = {};
    sched.forEach(function (g) {
      var r = st.results[g.id];
      [g.home, g.away].forEach(function (id) { rec[id] = rec[id] || [0, 0]; });
      rec[r.s[0] > r.s[1] ? g.home : g.away][0] += 1;
      rec[r.s[0] > r.s[1] ? g.away : g.home][1] += 1;
    });
    EGE.real.setRecords(st.year, rec);
  }
  function shareAll() {
    var store = load();
    Object.keys(store.seasons).forEach(function (y) { if (store.seasons[y].published) { shareRecords(store.seasons[y]); } });
  }
  shareAll();
  /* live: again once the published seasons are in, and when the admin publishes more */
  if (N) {
    N.onBoot = N.onBoot || [];
    N.onBoot.push(shareAll);
    N.onChange(function () { if (versions() !== memKey) { shareAll(); } });
  }

  /* --- the Discord post ----------------------------------------------------------------
     Built here, sent by the bot (bot/, like EGE Football: the webhook is a
     secret and never goes in this public repo). Each message under 2,000
     characters, Discord's limit. LIVES are listed as coming, never their
     scores. */
  function discordPost(store, pv) {
    var st = pv.state;
    var year = st.year;
    var abbr = function (id) { var t = teamOf(year, id); return t ? t.abbr : id.toUpperCase(); };
    var name = function (id) { var t = teamOf(year, id); return t ? t.full : id; };
    var head = '**EGE in the NBA · ' + T.seasonLabel(year) + ' · ' + T.fmt(T.parse(pv.start), false) + ' – ' + T.fmt(T.parse(pv.end), false) + '**';
    var metas = pv.games.map(function (id) { return S.gameMeta(st, id); });
    var lives = metas.filter(function (g) { return st.lives[g.id]; });
    var msgs = [];
    var first = [head, metas.length + ' games.'];
    if (st.champion && metas.some(function (g) { return g.round === 4; })) {
      first.push('🏆 **The ' + name(st.champion) + ' are NBA champions.**');
    }
    if (lives.length) {
      first.push('', '📺 **LIVE on the site** (no spoilers):');
      lives.forEach(function (g) { first.push('• ' + abbr(g.away) + ' @ ' + abbr(g.home) + ', ' + T.fmt(T.parse(g.date), false)); });
    }
    if (pv.six.length) {
      first.push('', '⭐ **The six**' + (pv.six.every(function (l) { return l.standIn; }) ? ' (booster test on stand-ins)' : '') + ':');
      pv.six.filter(function (l) { return !st.lives[l.game]; }).forEach(function (l) {
        first.push('• ' + l.name + ' (' + abbr(l.team) + '): ' + l.pts + ' pts, ' + l.reb + ' reb, ' + l.ast + ' ast · ' + l.grade + (l.booster ? ' · ' + X.boosters[l.booster].mult + ' booster' : ''));
      });
    }
    var top = pv.top.filter(function (l) { return !st.lives[l.game]; }).slice(0, 5);
    if (top.length) {
      first.push('', '🔥 **Biggest nights**:');
      top.forEach(function (l) {
        first.push('• ' + l.name + ' (' + abbr(l.team) + ') ' + l.pts + ' pts, ' + l.reb + ' reb, ' + l.ast + ' ast ' + (l.home ? 'vs ' : '@ ') + abbr(l.opp));
      });
    }
    msgs.push(first.join('\n'));

    /* standings, or the playoff picture */
    if (!metas.some(function (g) { return g.round; })) {
      var stand = S.standings(st, ctxFor(year));
      var lines = ['**Standings**'];
      ['East', 'West'].forEach(function (c) {
        lines.push('__' + c + '__: ' + stand[c].slice(0, 8).map(function (r, i) { return (i + 1) + '. ' + r.abbr + ' ' + r.w + '-' + r.l; }).join(' · '));
      });
      msgs.push(lines.join('\n'));
    } else if (st.playoffs) {
      var pl = ['**Playoffs**'];
      st.playoffs.series.forEach(function (se) {
        if (!se.games.length) { return; }
        var lead = se.wins[0] >= se.wins[1] ? se.hi : se.lo;
        var w = Math.max(se.wins[0], se.wins[1]);
        var l = Math.min(se.wins[0], se.wins[1]);
        pl.push('• ' + S.ROUND_NAMES[se.round] + ': ' + abbr(se.hi) + ' v ' + abbr(se.lo) + ' — ' +
          (se.winner ? abbr(se.winner) + ' win ' + w + '-' + l : (w === l ? 'tied ' + w + '-' + l : abbr(lead) + ' lead ' + w + '-' + l)));
      });
      msgs.push(pl.join('\n'));
    }

    /* every score, day by day */
    var byDay = {};
    metas.forEach(function (g) { (byDay[g.date] = byDay[g.date] || []).push(g); });
    var cur = '**Scores**';
    Object.keys(byDay).sort().forEach(function (d) {
      var line = '__' + T.fmt(T.parse(d), false) + '__: ' + byDay[d].map(function (g) {
        if (st.lives[g.id]) { return abbr(g.away) + ' @ ' + abbr(g.home) + ' (LIVE)'; }
        var r = st.results[g.id];
        var aw = r.s[1] > r.s[0];
        return (aw ? '**' : '') + abbr(g.away) + ' ' + r.s[1] + (aw ? '**' : '') + ' @ ' + (aw ? '' : '**') + abbr(g.home) + ' ' + r.s[0] + (aw ? '' : '**') + (r.ot ? ' (' + (r.ot > 1 ? r.ot : '') + 'OT)' : '');
      }).join(' · ');
      if ((cur + '\n' + line).length > 1900) { msgs.push(cur); cur = line; } else { cur += '\n' + line; }
    });
    msgs.push(cur);
    return msgs;
  }

  /* --- LIVE timing ------------------------------------------------------------------------
     A LIVE plays in real time, at half the game clock: a quarter in six
     minutes, at least a second and a half between plays, half a minute
     between quarters and two at halftime (like EGE Football's LIVE). */
  var TIMING = { clock: 0.5, minGap: 1500, quarter: 30000, half: 120000, start: 5000 };
  function liveFeed(log) {
    var ms = TIMING.start;
    var prev = null;
    return log.map(function (e) {
      if (prev) {
        if (prev[3] === 'end') {
          ms += prev[0] === 2 ? TIMING.half : TIMING.quarter;
        } else {
          var dt = e[0] === prev[0] ? (prev[1] - e[1]) / 10 * 1000 * TIMING.clock : 0;
          ms += Math.max(TIMING.minGap, dt);
        }
      }
      prev = e;
      return ms;
    });
  }

  /* --- the API -------------------------------------------------------------------------- */
  var api = {
    LIVE_TIMING: TIMING,

    /* Neon: GET /seasons?year=eq.<y> + games of the batch waiting on the admin */
    simStatus: function (year) {
      year = year || CFG.year;
      if (!EGE.real || !EGE.real.available) { return fail('No real league data.'); }
      if (year < T.nbaFirst) { return fail('The NBA side of the sim starts in ' + T.seasonLabel(T.nbaFirst) + '.'); }
      var store = load();
      var st = seasonFor(store, year);
      save(store);
      var pv = store.preview && store.preview.year === year ? store.preview : null;
      var bs = S.batches(year);
      var count = {};
      S.regular(st).forEach(function (g) { count[g.batch] = (count[g.batch] || 0) + 1; });
      return ok({
        year: year, label: T.seasonLabel(year), engine: G.VERSION, published: st.published, champion: st.champion,
        championName: st.champion ? teamOf(year, st.champion).full : null,
        batches: bs.map(function (b) {
          return { n: b.n, start: b.start, end: b.end, label: T.fmt(T.parse(b.start), false) + ' – ' + T.fmt(T.parse(b.end), false),
            games: count[b.n] || 0, postseason: b.postseason,
            status: b.n <= st.published ? 'published' : (pv && pv.batch === b.n ? 'preview' : (b.n === st.published + 1 ? 'next' : 'later')) };
        }),
        next: nextBatch(st) ? nextBatch(st).n : null,
        done: !!st.champion,
        undo: ((store.undo || {})[year] || []).length,
        preview: pv ? {
          batch: pv.batch, start: pv.start, end: pv.end, ms: pv.ms,
          games: pv.games.map(function (id) { return summary(pv.state, S.gameMeta(pv.state, id)); }),
          top: pv.top, six: pv.six, discord: discordPost(store, pv)
        } : null,
        lives: Object.keys(st.lives).length,
        boosts: Object.keys(st.boosts).map(function (id) {
          return Object.keys(st.boosts[id]).map(function (pid) {
            var r = st.results[id];
            return { game: id, player: pid, name: nameOf(year, pid), kind: st.boosts[id][pid], played: !!r, hit: !!(r && r.boost && r.boost.hit) };
          });
        }).reduce(function (a, x) { return a.concat(x); }, []),
        liveList: Object.keys(st.lives).map(function (id) {
          var lv = st.lives[id];
          return { game: id, members: lv.members || [], test: !!lv.test, played: !!st.results[id], started: !!lv.startAt };
        })
      });
    },

    /* the admin: play the next two weeks (nobody else sees them yet) */
    simNext: function (year) {
      year = year || CFG.year;
      var store = load();
      var st = seasonFor(store, year);
      if (st.champion) { return fail('The season is over: the ' + teamOf(year, st.champion).full + ' won it.'); }
      var pv = simulate(store, year, {});
      if (!pv) { return fail('Nothing left to play.'); }
      store.preview = pv;
      save(store);
      return api.simStatus(year);
    },

    /* the admin: play it again. A game id plays that game again (in the
       playoffs, it and what came after); none plays all two weeks again. */
    simReroll: function (gameId) {
      var store = load();
      var pv = store.preview;
      if (!pv) { return fail('Nothing waiting: play the next two weeks first.'); }
      var takes = Object.assign({}, pv.takes);
      var ids = gameId ? [gameId] : pv.games;
      ids.forEach(function (id) {
        var r = pv.state.results[id];
        var base = takes[id] || 0;
        /* a boosted take is 1000 and up: count from the take it started from */
        takes[id] = (r && r.t < 1000 ? r.t : base) + 1;
      });
      /* playoff games after a re-rolled one are new games: start them fresh */
      var fresh = simulate(store, pv.year, takes);
      store.preview = fresh;
      save(store);
      return api.simStatus(pv.year);
    },

    simDiscard: function () {
      var store = load();
      var y = store.preview ? store.preview.year : CFG.year;
      store.preview = null;
      save(store);
      return api.simStatus(y);
    },

    /* the admin: publish. Neon: POST /rpc/publish_batch */
    simPublish: function () {
      var store = load();
      var pv = store.preview;
      if (!pv) { return fail('Nothing waiting to publish.'); }
      var st = pv.state;
      /* keep the season as it was, so this publish can be taken back (the last 4) */
      store.undo = store.undo || {};
      store.undo[pv.year] = (store.undo[pv.year] || []).concat([{ batch: pv.batch, state: store.seasons[pv.year] ? clone(store.seasons[pv.year]) : null }]).slice(-4);
      st.published = pv.batch;
      store.seasons[pv.year] = st;
      store.preview = null;
      store.posts = store.posts || {};
      store.posts[pv.year + ':' + pv.batch] = discordPost(store, pv);
      save(store);
      shareRecords(st);
      return api.simStatus(pv.year).then(function (s) { s.posted = store.posts[pv.year + ':' + pv.batch]; return s; });
    },

    /* take the last published two weeks back off the site: the season goes
       back to how it was before, its Discord post is dropped, and "Play the
       next two weeks" plays them again (re-roll, publish) */
    simUnpublish: function (year) {
      year = year || CFG.year;
      var store = load();
      var stack = (store.undo || {})[year] || [];
      var last = stack.pop();
      if (!last) { return fail('Nothing to take back (the last 4 publishes can be).'); }
      if (last.state) { store.seasons[year] = last.state; } else { delete store.seasons[year]; }
      if (store.posts) { delete store.posts[year + ':' + last.batch]; }
      store.undo[year] = stack;
      store.preview = null;
      save(store);
      if (store.seasons[year]) { shareRecords(store.seasons[year]); } else if (EGE.real && EGE.real.setRecords) { EGE.real.setRecords(year, null); }
      return api.simStatus(year).then(function (st) { st.undone = last.batch; return st; });
    },

    /* start the season over (everything published is dropped) */
    simReset: function (year) {
      year = year || CFG.year;
      var store = load();
      delete store.seasons[year];
      if (store.undo) { delete store.undo[year]; }
      if (store.preview && store.preview.year === year) { store.preview = null; }
      save(store);
      if (EGE.real && EGE.real.setRecords) { EGE.real.setRecords(year, null); }
      return api.simStatus(year);
    },

    /* the Discord post of a published batch */
    simPost: function (year, batch) {
      var store = load();
      return ok((store.posts || {})[year + ':' + batch] || null);
    },

    /* a booster on a game that isn't played yet. For the six (from their
       player page, once they're on NBA rosters) and, for testing, the
       admin on anyone (a stand-in). Neon: POST /rpc/place_booster */
    simBoost: function (gameId, playerId, kind) {
      var store = load();
      var year = Number(gameId.split('-')[0]);
      var st = seasonFor(store, year);
      if (st.results[gameId]) { return fail('That game is already played.'); }
      if (kind && !X.boosters[kind]) { return fail('No such booster.'); }
      st.boosts[gameId] = st.boosts[gameId] || {};
      if (kind) { st.boosts[gameId][playerId] = kind; } else { delete st.boosts[gameId][playerId]; }
      if (!Object.keys(st.boosts[gameId]).length) { delete st.boosts[gameId]; }
      if (store.preview && store.preview.year === year) { store.preview = null; }
      save(store);
      return ok(st.boosts[gameId] || {});
    },

    /* the admin, testing: make any game that isn't published a LIVE */
    simMakeLive: function (gameId, on) {
      var store = load();
      var year = Number(gameId.split('-')[0]);
      var st = seasonFor(store, year);
      if (st.results[gameId]) { return fail('That game is already published.'); }
      if (on === false) { delete st.lives[gameId]; } else { st.lives[gameId] = st.lives[gameId] || { members: [], test: true }; }
      if (store.preview && store.preview.year === year) {
        if (on === false) { delete store.preview.state.lives[gameId]; } else { store.preview.state.lives[gameId] = st.lives[gameId]; }
      }
      save(store);
      return ok(true);
    },

    /* the admin kicks a LIVE off: everyone watching sees it from the start.
       Neon: POST /rpc/live_start { game_id } (start_at = now()) */
    liveStart: function (gameId) {
      var store = load();
      var year = Number(gameId.split('-')[0]);
      var st = store.seasons[year];
      if (!st || !st.lives[gameId] || !st.results[gameId]) { return fail('That LIVE isn\'t published yet.'); }
      var g = api._replay(st, gameId);
      var feed = liveFeed(g.res.log);
      st.lives[gameId].startAt = Date.now();
      st.lives[gameId].duration = feed[feed.length - 1] + 2000;
      save(store);
      return ok(st.lives[gameId]);
    },

    /* Neon: GET /games?season=eq.<y>&published=is.true (by batch) */
    listGames: function (year, batch) {
      year = year || CFG.year;
      var store = load();
      var st = store.seasons[year];
      if (!st || !st.published) { return ok({ year: year, label: T.seasonLabel(year), published: 0, batches: [], games: [] }); }
      var bs = S.batches(year).slice(0, st.published);
      var n = batch || st.published;
      return ok({
        year: year, label: T.seasonLabel(year), published: st.published, batch: n, champion: st.champion,
        championName: st.champion ? teamOf(year, st.champion).full : null,
        batches: bs.map(function (b) { return { n: b.n, label: T.fmt(T.parse(b.start), false) + ' – ' + T.fmt(T.parse(b.end), false) }; }),
        games: gamesIn(st, n).filter(function (g) { return st.results[g.id]; }).map(function (g) { return summary(st, g, { public: true }); })
      });
    },

    /* a published game: the score, and the box score and play-by-play
       played again from its seed. Neon: games + box_lines (+ plays for the six) */
    getGame: function (id, opts) {
      var year = Number(String(id).split('-')[0]);
      var store = load();
      var st = store.seasons[year];
      var pv = store.preview && store.preview.year === year ? store.preview : null;
      var fromPreview = false;
      if ((!st || !st.results[id]) && opts && opts.preview && pv && pv.state.results[id]) { st = pv.state; fromPreview = true; }
      if (!st || !st.results[id]) { return fail('That game isn\'t published yet.'); }
      var meta = S.gameMeta(st, id);
      var out = summary(st, meta, { public: !fromPreview && !(opts && opts.admin) });
      out.preview = fromPreview;
      out.year = year;
      out.roundName = meta.round ? S.ROUND_NAMES[meta.round] : null;
      if (out.live && out.live.hidden && !(opts && opts.admin)) { return ok(out); }
      var g = api._replay(st, id);
      out.box = g.res.box;
      out.team = g.res.team;
      out.periods = g.res.periods;
      out.names = g.names;
      out.plays = G.replay(g.res.log, g.names);
      out.check = g.res.score.join('-') === st.results[id].s.join('-');
      return ok(out);
    },

    _replay: function (st, id) {
      var meta = S.gameMeta(st, id);
      var ctx = ctxFor(st.year);
      var res = S.playGame(meta, ctx, st.results[id].t, true);
      var names = res.box.map(function (side) { return side.map(function (b) { return b.name; }); });
      return { meta: meta, res: res, names: names };
    },

    /* a LIVE: the plays with when each one comes up (ms from the start).
       opts.test: any published game, watched from now (admins). */
    getLive: function (id, opts) {
      var year = Number(String(id).split('-')[0]);
      var store = load();
      var st = store.seasons[year];
      if (!st || !st.results[id]) { return fail('That game isn\'t published yet.'); }
      var meta = S.gameMeta(st, id);
      var lv = st.lives[id] || null;
      var out = summary(st, meta, {});
      out.year = year;
      out.roundName = meta.round ? S.ROUND_NAMES[meta.round] : null;
      out.isLive = !!lv;
      out.startAt = lv ? lv.startAt || null : null;
      if (!lv && !(opts && opts.test)) { return ok(out); }
      if (lv && !lv.startAt && !(opts && opts.test)) { out.waiting = true; out.score = null; return ok(out); }
      var g = api._replay(st, id);
      var plays = G.replay(g.res.log, g.names);
      var at = liveFeed(g.res.log);
      plays.forEach(function (p, i) { p.ms = at[i]; });
      out.plays = plays;
      out.box = g.res.box;
      out.names = g.names;
      out.duration = at[at.length - 1] + 2000;
      out.final = g.res.score;
      return ok(out);
    },

    /* standings from the sim's published games (null if none yet) */
    simStandings: function (year) {
      year = year || CFG.year;
      var store = load();
      var st = store.seasons[year];
      if (!st || !st.published) { return ok(null); }
      /* LIVES nobody has watched yet don't count, so they don't spoil */
      var shown = clone(st);
      Object.keys(shown.results).forEach(function (id) { if (hidden(st, id)) { delete shown.results[id]; } });
      var table = S.standings(shown, ctxFor(year));
      var played = S.regular(shown).filter(function (g) { return shown.results[g.id]; }).length;
      var po = shownPlayoffs(st);
      return ok({ table: table, games: played, of: S.regular(shown).length, playoffs: po,
        champion: po && po.series.some(function (se) { return se.round === 4 && se.winner; }) ? st.champion : null });
    },

    /* the playoff bracket of a season (S.tree): as it was played, or, until
       the playoffs start, a preview off the standings (S.picture) with
       preview: true and done: how much of the season is played, 0 to 1 */
    bracket: function (year) {
      year = year || data.teamsYear();
      if (EGE.past && year === EGE.past.year) { return ok(EGE.past.bracket()); }
      var st = load().seasons[year];
      var po = st && st.published ? shownPlayoffs(st) : null;
      if (po) {
        return ok(S.tree(year, po.seeds, function (id) {
          var se = po.series.filter(function (x) { return x.id === id; })[0];
          if (!se) { return null; }
          var wins = {};
          wins[se.hi] = se.wins[0];
          wins[se.lo] = se.wins[1];
          return { wins: wins, winner: se.winner };
        }));
      }
      return data.listStandings(year).then(function (s) { return S.picture(year, { East: s.east, West: s.west }, s.of); });
    },

    /* a team's season in the sim: { players: { id: { rs, po } } totals,
       rating: { off, def } points scored and allowed per 100 possessions in
       the regular season }; null before its first published game */
    simTeam: function (id, year) {
      year = year || CFG.year;
      if (EGE.past && year === EGE.past.year) { return ok(EGE.past.stats(id)); }
      var st = load().seasons[year];
      if (!st || !st.published) { return ok(null); }
      var all = shownTotals(st);
      var players = {};
      Object.keys(all.stats).forEach(function (pid) {
        var s = all.stats[pid];
        if ((s.rs || s.po).team === id) { players[pid] = s; }
      });
      var t = ((all.team || {})[id] || {}).rs;
      return ok({ players: players, rating: t && t.poss > 0 ? { off: 100 * t.pts / t.poss, def: 100 * t.opp / t.oppPoss } : null });
    },

    /* a player's season in the sim: totals (regular season, playoffs) */
    simPlayerSeason: function (playerId, year) {
      year = year || CFG.year;
      var store = load();
      var st = store.seasons[year];
      return ok(st && st.stats[playerId] ? st.stats[playerId] : null);
    }
  };

  Object.keys(api).forEach(function (k) { data[k] = api[k]; });

  /* how last season ended, by the sim's own standings if it played it out */
  var guessFinish = data.lastFinish;
  data.lastFinish = function (year) {
    var st = year > T.nbaFirst ? load().seasons[year - 1] : null;
    if (!st || !S.regular(st).every(function (g) { return st.results[g.id]; })) { return guessFinish(year); }
    var table = S.standings(st, ctxFor(year - 1));
    var out = {};
    ['East', 'West'].forEach(function (c) { table[c].forEach(function (r) { out[r.id] = r.rank / 1e5 - r.pct; }); });
    return out;
  };

  /* the Standings tables: the sim's results once it has published any */
  var estimate = data.listStandings;
  data.listStandings = function (year) {
    year = year || CFG.year;
    return data.simStandings(year).then(function (sim) {
      if (!sim || !sim.games) { return estimate(year); }
      function label(r) {
        var t = teamOf(year, r.id);
        var shared = ctxFor(year).teams.filter(function (o) { return o.city === t.city; }).length > 1;
        return shared ? t.city.replace('Los Angeles', 'LA') + ' ' + t.name : t.city;
      }
      function rows(conf) {
        return sim.table[conf].map(function (r) {
          var t = teamOf(year, r.id);
          return { rank: r.rank, id: r.id, team: label(r), full: t.full, abbr: t.abbr, w: r.w, l: r.l, mode: t.mode,
            pct: r.pct.toFixed(3).replace(/^0/, ''), gb: r.rank === 1 ? '—' : r.gb.toFixed(1), streak: r.streak, l10: r.l10 };
        });
      }
      return { east: rows('East'), west: rows('West'), playoffLine: year >= 2020 ? 6 : 8, playInLine: year >= 2020 ? 10 : 0,
        games: Math.round(sim.games * 2 / ctxFor(year).teams.length), of: T.nba(year).games, sim: true, champion: sim.champion };
    });
  };
}());
