/* ==========================================================================
   EGE in the NBA: a season, two weeks at a time
   Simulation section (Website.md). Like EGE Football's sim: the admin plays
   the next two weeks, looks them over, plays them again if he doesn't like
   them, and publishes them (with a post for Discord).

   EGE.season.divisions(year)         { Atlantic: [ids], ... } for that season
   EGE.season.schedule(year, ids)     every regular-season game, with dates:
                                      [{ id, n, date, home, away, batch }]
   EGE.season.batches(year)           the two-week windows: [{ n, start, end,
                                      postseason }] (js/timeline.js weeks)
   EGE.season.create(year, ctx)       a new season's state (nothing played)
   EGE.season.advance(state, ctx, until, opts)
                                      plays every game up to the date (the
                                      playoffs as they come), in place
   EGE.season.tally(state, meta, res, sign)
                                      a game into the season's totals (1) or
                                      back out of them (-1)
   EGE.season.standings(state, ctx)   both conferences, NBA tiebreakers
   EGE.season.playGame(meta, ctx, take, log)
                                      one game, the same every time for the
                                      same take (EGE.game, seeded)
   EGE.season.boost(...)              a booster's pick of takes (see below)
   EGE.season.assignLives(...)        five LIVES a season for each of the six

   ctx: { year, teams: [{ id, conf, abbr, roster, identity, ... }] }
   (EGE.real.season(year, 0): the season's opening rosters)

   WHAT IS KEPT (state, plain JSON):
     results   { gameId: { s: [home, away], ot, t (take), ... } } for every
               game played. Only the score and the take: a game is played
               again from its seed to show its box score and play-by-play
               (EGE.game is deterministic: the same seed, rosters and engine
               version give the same game, event for event).
     playoffs  seeds, series and their games, as they're played
     stats     every player's season totals (regular season, playoffs)
     team      every team's points and possessions, its own and its
               opponents' (regular season, playoffs), for its ratings
     boosts    { gameId: { playerId: 'holo' | 'gold' | 'silver' } }
     lives     { gameId: { members: [ids], ... } }
   The database stores the same (games, box lines, season totals). Play-by-
   play is stored only for games with the six, so 20 seasons stay small:
   about 1,200 games a season x 500 events would be 300 MB over 20 years;
   the six's games are under 400 a season. Every other game's play-by-play
   comes back from its seed when someone opens it.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var T = EGE.timeline;
  var G = EGE.game;
  var X = EGE.economy;

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function iso(d) { return T.iso ? T.iso(d) : d.toISOString().slice(0, 10); }
  function dayOf(s) { return T.parse ? T.parse(s) : new Date(s + 'T00:00:00Z'); }
  function addDays(s, n) { return iso(T.addDays(dayOf(s), n)); }

  /* --- divisions ----------------------------------------------------------------
     Until 2003-04 four divisions of seven or eight (the Hornets, in
     New Orleans from 2002, stayed in the Central); from 2004-05 six of five. */
  var DIVISIONS = {
    1997: {
      Atlantic: ['bos', 'mia', 'bkn', 'nyk', 'orl', 'phi', 'was'],
      Central: ['atl', 'nop', 'chi', 'cle', 'det', 'ind', 'mil', 'tor'],
      Midwest: ['dal', 'den', 'hou', 'min', 'sas', 'uta', 'mem'],
      Pacific: ['gsw', 'lac', 'lal', 'phx', 'por', 'sac', 'okc']
    },
    2004: {
      Atlantic: ['bos', 'bkn', 'nyk', 'phi', 'tor'],
      Central: ['chi', 'cle', 'det', 'ind', 'mil'],
      Southeast: ['atl', 'cha', 'mia', 'orl', 'was'],
      Northwest: ['den', 'min', 'okc', 'por', 'uta'],
      Pacific: ['gsw', 'lac', 'lal', 'phx', 'sac'],
      Southwest: ['dal', 'hou', 'mem', 'nop', 'sas']
    }
  };
  function divisions(year) { return DIVISIONS[year >= 2004 ? 2004 : 1997]; }
  function divisionOf(year, id) {
    var d = divisions(year);
    for (var k in d) { if (d[k].indexOf(id) !== -1) { return k; } }
    return null;
  }

  /* --- the schedule ----------------------------------------------------------------
     82 games: twice against every team in the other conference, three or
     four times against the rest of your own, four against your division.
     The 1998-99 lockout season (50 games) was conference games only; the
     2011-12 one (66) once against the other conference. Dates run from
     opening night to the last day of the regular season, no games over the
     All-Star break or on Christmas Eve, nobody plays three nights running. */
  var schedules = {};
  function schedule(year, ids) {
    var key = year + ':' + ids.join(',');
    if (schedules[key]) { return schedules[key]; }
    var n = T.nba(year);
    var conf = {};
    var div = {};
    ids.forEach(function (id) { conf[id] = confOf(year, id); div[id] = divisionOf(year, id); });
    var cross = n.games === 82 ? 2 : (n.games >= 60 ? 1 : 0);
    var pairs = null;
    for (var attempt = 0; attempt < 60 && !pairs; attempt += 1) {
      pairs = matchups(ids, conf, div, cross, n.games, EGE.rng('schedule:' + year + ':' + attempt));
    }
    if (!pairs) { throw new Error('No schedule for ' + year); }
    var games = homeAndAway(pairs, ids, EGE.rng('venues:' + year));
    var out = dates(games, ids, n, EGE.rng('dates:' + year));
    var batches = batchesOf(year);
    out.forEach(function (g, i) {
      g.n = i + 1;
      g.id = year + '-' + ('000' + (i + 1)).slice(-4);
      g.batch = batchOn(batches, g.date);
    });
    schedules[key] = out;
    return out;
  }
  function confOf(year, id) {
    var f = EGE.franchises.forSeason(year).filter(function (x) { return x.id === id; })[0];
    return f ? f.conf : null;
  }
  /* seeded shuffle. Never sort by a random number instead: each browser sorts
     its own way, so they'd each get another schedule (and other standings) */
  function shuffle(list, rnd) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i -= 1) {
      var j = Math.floor(rnd() * (i + 1));
      var x = out[i];
      out[i] = out[j];
      out[j] = x;
    }
    return out;
  }
  function pairKey(a, b) { return a < b ? a + '|' + b : b + '|' + a; }

  /* how many times each pair meets: the base, then the extra games
     go to division rivals first, then the rest of the conference */
  function matchups(ids, conf, div, cross, total, rnd) {
    var count = {};
    var need = {};
    ids.forEach(function (a) {
      need[a] = total;
      ids.forEach(function (b) {
        if (a >= b) { return; }
        var c = conf[a] === conf[b] ? 3 : cross;
        count[pairKey(a, b)] = c;
      });
    });
    ids.forEach(function (a) {
      ids.forEach(function (b) { if (a !== b) { need[a] -= count[pairKey(a, b)]; } });
    });
    var guard = 0;
    while (guard < 5000) {
      guard += 1;
      var open = ids.filter(function (a) { return need[a] > 0; });
      if (!open.length) { return count; }
      var most = Math.max.apply(null, open.map(function (id) { return need[id]; }));
      var neediest = open.filter(function (id) { return need[id] === most; });
      var a = neediest[Math.floor(rnd() * neediest.length)];
      var best = null;
      var bestScore = -Infinity;
      open.forEach(function (b) {
        var same = conf[a] === conf[b];
        /* the 66-game season has room for a second game with a few teams out west (or east) */
        if (b === a || (!same && !(cross === 1))) { return; }
        var k = pairKey(a, b);
        if (count[k] >= (same ? 4 : 2)) { return; }
        /* the neediest first (so nobody is left with nobody to play),
           your own conference, then division rivals, among equals */
        var sc = need[b] * 10 + (same ? 15 : 0) + (div[a] === div[b] ? 3 : 0) - count[k] + rnd() * 0.6;
        if (sc > bestScore) { bestScore = sc; best = b; }
      });
      if (!best) { return null; }
      count[pairKey(a, best)] += 1;
      need[a] -= 1;
      need[best] -= 1;
    }
    return null;
  }

  /* each pair splits its games home and away; an odd game goes to whoever
     has fewer home games so far, so everyone ends near 41 */
  function homeAndAway(count, ids, rnd) {
    var games = [];
    var homes = {};
    ids.forEach(function (id) { homes[id] = 0; });
    var odd = [];
    Object.keys(count).forEach(function (k) {
      var ab = k.split('|');
      var c = count[k];
      for (var i = 0; i < Math.floor(c / 2); i += 1) {
        games.push({ home: ab[0], away: ab[1] });
        games.push({ home: ab[1], away: ab[0] });
        homes[ab[0]] += 1;
        homes[ab[1]] += 1;
      }
      if (c % 2) { odd.push(ab); }
    });
    odd = shuffle(odd, rnd);
    var oddGames = odd.map(function (ab) {
      var h = homes[ab[0]] < homes[ab[1]] || (homes[ab[0]] === homes[ab[1]] && rnd() < 0.5) ? 0 : 1;
      homes[ab[h]] += 1;
      return { home: ab[h], away: ab[1 - h] };
    });
    /* then swap any odd game whose swap evens things out */
    var target = {};
    ids.forEach(function (id) { target[id] = 0; });
    games.concat(oddGames).forEach(function (g) { target[g.home] += 0.5; target[g.away] += 0.5; });
    for (var pass = 0; pass < 20; pass += 1) {
      var moved = false;
      oddGames.forEach(function (g) {
        var before = Math.abs(homes[g.home] - target[g.home]) + Math.abs(homes[g.away] - target[g.away]);
        var after = Math.abs(homes[g.home] - 1 - target[g.home]) + Math.abs(homes[g.away] + 1 - target[g.away]);
        if (after < before) {
          homes[g.home] -= 1;
          homes[g.away] += 1;
          var h = g.home;
          g.home = g.away;
          g.away = h;
          moved = true;
        }
      });
      if (!moved) { break; }
    }
    return games.concat(oddGames);
  }

  /* opening night to the last day: each day takes its share of what's left
     (busier on Fridays and Wednesdays), teams furthest behind first */
  var DAY_WEIGHT = [0.85, 0.7, 1.1, 1.25, 0.7, 1.35, 1.05];   /* Sunday to Saturday */
  function dates(games, ids, n, rnd) {
    var days = [];
    for (var d = n.opening; d <= n.end; d = T.addDays(d, 1)) {
      var md = d.getUTCMonth() * 100 + d.getUTCDate();
      if (md === 1124) { continue; }   /* Christmas Eve */
      if (n.allStar) {
        var off = T.daysBetween(n.allStar, d);
        if (off >= -2 && off <= 1) { continue; }
      }
      days.push(d);
    }
    var left = shuffle(games, rnd);
    var remaining = {};
    ids.forEach(function (id) { remaining[id] = 0; });
    left.forEach(function (g) { remaining[g.home] += 1; remaining[g.away] += 1; });
    var last = {};
    var before = {};
    var out = [];
    var weightLeft = days.reduce(function (s, x) { return s + DAY_WEIGHT[x.getUTCDay()]; }, 0);
    days.forEach(function (day, di) {
      var w = DAY_WEIGHT[day.getUTCDay()];
      var target = di === days.length - 1 ? left.length : Math.round(left.length * w / weightLeft);
      weightLeft -= w;
      var daysLeft = days.length - di;
      /* behind schedule first; a team that played last night waits if it can */
      var urgency = function (id) { return remaining[id] / daysLeft - (last[id] === di - 1 ? 0.02 : 0); };
      var cands = left.map(function (g, i) { return { g: g, i: i, u: urgency(g.home) + urgency(g.away) + rnd() * 0.15 }; });
      cands.sort(function (a, b) { return b.u - a.u; });
      var busy = {};
      var taken = [];
      for (var k = 0; k < cands.length && taken.length < target; k += 1) {
        var g = cands[k].g;
        if (busy[g.home] || busy[g.away]) { continue; }
        /* no three nights in a row */
        var dayN = di;
        var three = function (id) { return last[id] === dayN - 1 && before[id] === dayN - 2; };
        if (three(g.home) || three(g.away)) { continue; }
        busy[g.home] = true;
        busy[g.away] = true;
        taken.push(cands[k].i);
      }
      taken.sort(function (a, b) { return b - a; }).forEach(function (i) {
        var g = left.splice(i, 1)[0];
        [g.home, g.away].forEach(function (id) {
          before[id] = last[id];
          last[id] = di;
          remaining[id] -= 1;
        });
        out.push({ date: iso(day), home: g.home, away: g.away });
      });
    });
    /* anything that didn't fit (rare): the latest day both teams are free
       and neither would play three nights running */
    function plays(id, ds) { return out.some(function (o) { return o.date === ds && (o.home === id || o.away === id); }); }
    function fits(id, di) {
      var on = function (k) { return k >= 0 && k < days.length && plays(id, iso(days[k])); };
      return !on(di) && !(on(di - 1) && on(di - 2)) && !(on(di - 1) && on(di + 1)) && !(on(di + 1) && on(di + 2));
    }
    left.forEach(function (g) {
      for (var di = days.length - 1; di >= 0; di -= 1) {
        if (fits(g.home, di) && fits(g.away, di)) { out.push({ date: iso(days[di]), home: g.home, away: g.away }); return; }
      }
      out.push({ date: iso(days[days.length - 1]), home: g.home, away: g.away });
    });
    out.sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : (a.home < b.home ? -1 : 1)); });
    return out;
  }

  /* --- two-week batches (js/timeline.js: weeks 1-2, 3-4, ...) -------------------------- */
  function batchesOf(year) {
    var out = [];
    T.weeks(year, 'nba').forEach(function (w) {
      var b = out[w.batch - 1];
      if (!b) { b = out[w.batch - 1] = { n: w.batch, start: iso(w.start), end: iso(w.end), postseason: w.postseason, weeks: [] }; }
      b.end = iso(w.end);
      b.weeks.push(w.n);
      b.postseason = b.postseason && w.postseason;
    });
    /* the playoffs can run a few days past the calendar's last week */
    var last = out[out.length - 1];
    last.end = addDays(last.end, 14);
    return out;
  }
  function batchOn(batches, date) {
    for (var i = 0; i < batches.length; i += 1) { if (date <= batches[i].end) { return batches[i].n; } }
    return batches.length;
  }

  /* --- one game ----------------------------------------------------------------------
     A game's dice: the season, the game and the take. Take 0 is the game as
     first played; a re-roll or a booster plays it again as take 1, 2, ... */
  function seedFor(year, id, take) { return 'g:' + year + ':' + id + ':' + (take || 0); }
  function byId(ctx) {
    if (!ctx.byId) {
      ctx.byId = {};
      ctx.teams.forEach(function (t) { ctx.byId[t.id] = t; });
    }
    return ctx.byId;
  }
  function playGame(meta, ctx, take, log) {
    var teams = byId(ctx);
    return G.play(teams[meta.home], teams[meta.away], {
      year: ctx.year, seed: seedFor(ctx.year, meta.id, take), log: !!log, playoff: !!meta.round
    });
  }

  /* --- boosters ------------------------------------------------------------------------
     Like EGE Football: a boosted game is played again until the boosted
     player has the night his booster asks for, which it gets
     economy.BOOST_ODDS of the time (80%); otherwise the game stands as
     first played. Holo 2.5x: a great to amazing game, gold 2.0x: slightly
     above average to great, silver 1.5x: regular to slightly above average
     (economy.boosters[kind].band, in grades of z). Nothing is promised. */
  var BOOST_TRIES = 120;
  function gradeIn(res, playerId, ovr, kind) {
    var line = lineOf(res, playerId);
    if (!line || line.sec <= 0) { return null; }
    var pay = X.gamePay({ phase: 'nba', ovr: ovr, minutes: line.sec / 60, box: line, playoff: false });
    var band = X.boosters[kind].band;
    return { z: pay.z, hit: pay.z >= band[0] && pay.z <= band[1], miss: pay.z < band[0] ? band[0] - pay.z : Math.max(0, pay.z - band[1]) };
  }
  function lineOf(res, playerId) {
    for (var s = 0; s < 2; s += 1) {
      for (var i = 0; i < res.box[s].length; i += 1) { if (res.box[s][i].id === playerId) { return res.box[s][i]; } }
    }
    return null;
  }
  function ovrOf(ctx, playerId) {
    var teams = ctx.teams;
    for (var i = 0; i < teams.length; i += 1) {
      for (var j = 0; j < teams[i].roster.length; j += 1) { if (teams[i].roster[j].id === playerId) { return teams[i].roster[j].ovr; } }
    }
    return 75;
  }
  /* boosts: { playerId: kind }. Returns { take, res, rolled, hit } */
  function boost(meta, ctx, boosts, baseTake) {
    var base = baseTake || 0;
    var first = playGame(meta, ctx, base);
    var ids = Object.keys(boosts || {});
    if (!ids.length) { return { take: base, res: first, rolled: false }; }
    var rnd = EGE.rng('boost:' + ctx.year + ':' + meta.id + ':' + base + ':' + ids.join(','));
    if (rnd() >= X.BOOST_ODDS) { return { take: base, res: first, rolled: true, hit: false }; }
    var best = null;
    for (var k = 0; k <= BOOST_TRIES; k += 1) {
      var take = k === 0 ? base : base + 1000 + k;
      var res = k === 0 ? first : playGame(meta, ctx, take);
      var miss = 0;
      var allHit = true;
      ids.forEach(function (pid) {
        var g = gradeIn(res, pid, ovrOf(ctx, pid), boosts[pid]);
        if (!g) { allHit = false; miss += 5; return; }
        if (!g.hit) { allHit = false; miss += g.miss; }
      });
      if (allHit) { return { take: take, res: res, rolled: true, hit: true }; }
      if (!best || miss < best.miss) { best = { take: take, res: res, miss: miss }; }
    }
    /* never found it: the closest night */
    return { take: best.take, res: best.res, rolled: true, hit: false };
  }

  /* --- a season's state -------------------------------------------------------------- */
  function create(year, ctx) {
    var ids = ctx.teams.map(function (t) { return t.id; }).sort();
    return {
      year: year,
      engine: G.VERSION,
      teams: ids,
      results: {},
      playoffs: null,
      stats: {},
      team: {},
      boosts: {},
      lives: {},
      published: 0,
      champion: null
    };
  }
  function regular(state) { return schedule(state.year, state.teams); }

  /* the meta of any game: the regular season's schedule or a playoff game */
  function gameMeta(state, id) {
    if (id.indexOf('-P') !== -1) {
      var po = state.playoffs;
      if (!po) { return null; }
      for (var i = 0; i < po.series.length; i += 1) {
        var se = po.series[i];
        for (var j = 0; j < se.games.length; j += 1) { if (se.games[j].id === id) { return se.games[j]; } }
      }
      return null;
    }
    var n = Number(id.split('-')[1]);
    var g = regular(state)[n - 1];
    return g && g.id === id ? g : null;
  }

  /* record one played game: the score, the take, and everyone's totals */
  var STAT_KEYS = ['sec', 'pts', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'oreb', 'dreb', 'ast', 'stl', 'blk', 'tov', 'pf', 'pm'];
  function record(state, meta, take, res, extra) {
    var r = { s: res.score.slice(), ot: res.periods.length - 4, t: take, e: EGE.game.NBA };
    if (extra) { Object.keys(extra).forEach(function (k) { r[k] = extra[k]; }); }
    state.results[meta.id] = r;
    tally(state, meta, res, 1);
    return r;
  }
  /* a game's lines into the season's totals (sign 1), or back out of them
     (-1: a LIVE nobody has watched yet) */
  function tally(state, meta, res, sign) {
    var part = meta.round ? 'po' : 'rs';
    state.team = state.team || {};
    res.box.forEach(function (side, s) {
      var team = s === 0 ? meta.home : meta.away;
      var tt = state.team[team] = state.team[team] || {};
      tt = tt[part] = tt[part] || { g: 0, poss: 0, pts: 0, oppPoss: 0, opp: 0 };
      tt.g += sign;
      tt.poss += sign * res.team[s].poss;
      tt.pts += sign * res.score[s];
      tt.oppPoss += sign * res.team[1 - s].poss;
      tt.opp += sign * res.score[1 - s];
      side.forEach(function (b) {
        if (b.sec <= 0) { return; }
        var all = state.stats[b.id] = state.stats[b.id] || {};
        var st = all[part] = all[part] || { team: team, g: 0, gs: 0 };
        st.team = team;
        st.g += sign;
        if (b.starter) { st.gs += sign; }
        STAT_KEYS.forEach(function (k) { st[k] = (st[k] || 0) + sign * b[k]; });
      });
    });
  }

  /* play every game up to `until` (an ISO date), the playoffs as they come.
     opts: { takes: { gameId: take } (re-rolls), take (the one every other
     game starts from: 0; the test league's runs each have their own),
     onGame(meta, result) } */
  function advance(state, ctx, until, opts) {
    opts = opts || {};
    var takes = opts.takes || {};
    var played = [];
    function playOne(meta) {
      var baseTake = takes[meta.id] || opts.take || 0;
      var b = boost(meta, ctx, state.boosts[meta.id], baseTake);
      var extra = {};
      if (state.boosts[meta.id]) { extra.boost = { rolled: b.rolled, hit: !!b.hit }; }
      if (state.lives[meta.id]) { extra.live = 1; }
      var r = record(state, meta, b.take, b.res, extra);
      played.push(meta.id);
      if (opts.onGame) { opts.onGame(meta, b.res, r); }
      return b.res;
    }
    regular(state).forEach(function (g) {
      if (g.date <= until && !state.results[g.id]) { playOne(g); }
    });
    var n = T.nba(state.year);
    var regularDone = regular(state).every(function (g) { return state.results[g.id]; });
    if (regularDone && iso(n.playoffs.start) <= until) {
      if (!state.playoffs) { state.playoffs = bracket(state, ctx); }
      playoffDays(state, ctx, until, playOne);
    }
    return played;
  }

  /* --- standings --------------------------------------------------------------------
     By winning percentage; ties: head-to-head among the tied teams, then
     division record (teams in one division), then conference record, then
     point differential. */
  function standings(state, ctx) {
    var rec = {};
    state.teams.forEach(function (id) { rec[id] = { id: id, w: 0, l: 0, home: [0, 0], road: [0, 0], div: [0, 0], conf: [0, 0], pf: 0, pa: 0, last: [], streak: '', vs: {} }; });
    var sched = regular(state);
    sched.forEach(function (g) {
      var r = state.results[g.id];
      if (!r) { return; }
      var hw = r.s[0] > r.s[1];
      var h = rec[g.home];
      var a = rec[g.away];
      var sameDiv = divisionOf(state.year, g.home) === divisionOf(state.year, g.away);
      var sameConf = confOf(state.year, g.home) === confOf(state.year, g.away);
      [[h, hw, r.s[0], r.s[1], g.away, 'home'], [a, !hw, r.s[1], r.s[0], g.home, 'road']].forEach(function (x) {
        var t = x[0];
        var won = x[1];
        t[won ? 'w' : 'l'] += 1;
        t[x[5]][won ? 0 : 1] += 1;
        if (sameDiv) { t.div[won ? 0 : 1] += 1; }
        if (sameConf) { t.conf[won ? 0 : 1] += 1; }
        t.pf += x[2];
        t.pa += x[3];
        t.vs[x[4]] = t.vs[x[4]] || [0, 0];
        t.vs[x[4]][won ? 0 : 1] += 1;
        t.last.push(won ? 'W' : 'L');
      });
    });
    var teams = byId(ctx);
    var out = {};
    ['East', 'West'].forEach(function (conf) {
      var list = state.teams.filter(function (id) { return confOf(state.year, id) === conf; }).map(function (id) {
        var r = rec[id];
        var t = teams[id] || {};
        r.conf_ = conf;
        r.division = divisionOf(state.year, id);
        r.abbr = t.abbr;
        r.full = t.full;
        r.city = t.city;
        r.gp = r.w + r.l;
        r.pct = r.gp ? r.w / r.gp : 0;
        var l10 = r.last.slice(-10);
        r.l10 = l10.filter(function (x) { return x === 'W'; }).length + '-' + l10.filter(function (x) { return x === 'L'; }).length;
        var k = r.last.length - 1;
        var run = 0;
        while (k >= 0 && r.last[k] === r.last[r.last.length - 1]) { run += 1; k -= 1; }
        r.streak = run ? r.last[r.last.length - 1] + run : '';
        return r;
      });
      out[conf] = rank(list, state);
      var lead = out[conf][0];
      out[conf].forEach(function (r, i) {
        r.rank = i + 1;
        r.gb = i === 0 ? 0 : ((lead.w - r.w) + (r.l - lead.l)) / 2;
      });
      /* division leaders */
      var seen = {};
      out[conf].forEach(function (r) { if (!seen[r.division]) { seen[r.division] = true; r.divLeader = true; } });
    });
    return out;
  }
  function pctOf(wl) { return wl[0] + wl[1] ? wl[0] / (wl[0] + wl[1]) : 0; }
  function rank(list, state) {
    var sorted = list.slice().sort(function (a, b) { return b.pct - a.pct || b.w - a.w; });
    /* break ties in groups */
    var out = [];
    var i = 0;
    while (i < sorted.length) {
      var j = i;
      while (j + 1 < sorted.length && sorted[j + 1].pct === sorted[i].pct && sorted[j + 1].w === sorted[i].w) { j += 1; }
      var group = sorted.slice(i, j + 1);
      if (group.length > 1) { group = breakTie(group, state); }
      out = out.concat(group);
      i = j + 1;
    }
    return out;
  }
  function breakTie(group, state) {
    var ids = group.map(function (r) { return r.id; });
    var sameDiv = group.every(function (r) { return r.division === group[0].division; });
    function h2h(r) {
      var w = 0;
      var l = 0;
      ids.forEach(function (o) { if (o !== r.id && r.vs[o]) { w += r.vs[o][0]; l += r.vs[o][1]; } });
      return w + l ? w / (w + l) : 0.5;
    }
    var rnd = EGE.rng('tie:' + state.year + ':' + ids.sort().join(','));
    var coin = {};
    group.forEach(function (r) { coin[r.id] = rnd(); });
    return group.slice().sort(function (a, b) {
      return h2h(b) - h2h(a) ||
        (sameDiv ? pctOf(b.div) - pctOf(a.div) : 0) ||
        pctOf(b.conf) - pctOf(a.conf) ||
        (b.pf - b.pa) - (a.pf - a.pa) ||
        coin[b.id] - coin[a.id];
    });
  }

  /* --- the playoffs -------------------------------------------------------------------
     Sixteen teams, eight a conference. Seeding by era: until 2003-04 the
     two division winners are the top two seeds; 2004-05 and 2005-06 the
     three division winners are the top three; 2006-07 to 2014-15 they're
     sure of the top four; from 2015-16 it's by record. First round best of
     five until 2002, then seven. Home court: 2-2-1 (best of five),
     2-2-1-1-1, and the Finals 2-3-2 until 2013. */
  function seedsFor(year, list) {
    var leaders = list.filter(function (r) { return r.divLeader; });
    var others = list.filter(function (r) { return !r.divLeader; });
    var top;
    if (year >= 2015) {
      top = list.slice(0, 8);
    } else if (year >= 2006) {
      var four = leaders.concat(others.slice(0, 1));
      four = list.filter(function (r) { return four.indexOf(r) !== -1; });
      top = four.concat(list.filter(function (r) { return four.indexOf(r) === -1; }).slice(0, 4));
    } else {
      top = leaders.concat(others.slice(0, 8 - leaders.length));
    }
    return top.slice(0, 8).map(function (r) { return r.id; });
  }
  var PAIRS = [[1, 8], [4, 5], [3, 6], [2, 7]];
  function bracket(state, ctx) {
    var st = standings(state, ctx);
    var seeds = { East: seedsFor(state.year, st.East), West: seedsFor(state.year, st.West) };
    var n = T.nba(state.year);
    var start = iso(n.playoffs.start);
    var series = [];
    ['East', 'West'].forEach(function (conf) {
      PAIRS.forEach(function (p, i) {
        series.push(newSeries(state, 1, conf, i + 1, seeds[conf][p[0] - 1], seeds[conf][p[1] - 1], p[0], p[1], start));
      });
    });
    var winPct = {};
    st.East.concat(st.West).forEach(function (r) { winPct[r.id] = r.pct + r.w / 1e4; });
    return { seeds: seeds, series: series, start: start, pct: winPct };
  }
  function bestOf(year, round) { return round === 1 ? T.nba(year).playoffs.firstRound : 7; }
  function pattern(year, round, best) {
    if (best === 5) { return [1, 1, 0, 0, 1]; }
    if (round === 4 && year <= 2013) { return [1, 1, 0, 0, 0, 1, 1]; }
    return [1, 1, 0, 0, 1, 0, 1];
  }
  function newSeries(state, round, conf, slot, hi, lo, hiSeed, loSeed, start) {
    return { id: 'R' + round + (conf ? conf.charAt(0) : 'F') + slot, round: round, conf: conf, slot: slot,
      hi: hi, lo: lo, hiSeed: hiSeed, loSeed: loSeed, best: bestOf(state.year, round), wins: [0, 0], games: [], start: start, end: null, winner: null };
  }
  var ROUND_NAMES = { 1: 'First round', 2: 'Conference semifinals', 3: 'Conference finals', 4: 'NBA Finals' };

  /* day by day: every live series plays every other day; a round starts two
     days after both series feeding it are over (the Finals, three) */
  function playoffDays(state, ctx, until, playOne) {
    var po = state.playoffs;
    var day = po.day || po.start;
    var guard = 0;
    while (day <= until && !state.champion && guard < 200) {
      guard += 1;
      /* start any series whose feeders are done */
      openRounds(state);
      po.series.forEach(function (se) {
        if (se.winner || se.start > day) { return; }
        var gn = se.games.length;
        var nextDay = gn === 0 ? se.start : addDays(se.games[gn - 1].date, 2);
        if (nextDay !== day) { return; }
        var homeHi = pattern(state.year, se.round, se.best)[gn];
        var meta = { id: state.year + '-P' + se.id + '-' + (gn + 1), date: day, home: homeHi ? se.hi : se.lo, away: homeHi ? se.lo : se.hi,
          round: se.round, series: se.id, game: gn + 1, batch: batchOn(batchesOf(state.year), day) };
        se.games.push(meta);
        var res = playOne(meta);
        var hiWon = (res.score[0] > res.score[1]) === (meta.home === se.hi);
        se.wins[hiWon ? 0 : 1] += 1;
        var need = Math.ceil(se.best / 2);
        if (se.wins[0] === need || se.wins[1] === need) {
          se.winner = se.wins[0] === need ? se.hi : se.lo;
          se.end = day;
          if (se.round === 4) { state.champion = se.winner; }
        }
      });
      day = addDays(day, 1);
      po.day = day;
    }
  }
  function openRounds(state) {
    var po = state.playoffs;
    function find(id) { return po.series.filter(function (s) { return s.id === id; })[0]; }
    function seedOf(se, id) { return id === se.hi ? se.hiSeed : se.loSeed; }
    /* conference semifinals: 1/8 v 4/5, 3/6 v 2/7; conference finals; Finals */
    var plan = [];
    ['East', 'West'].forEach(function (c) {
      var k = c.charAt(0);
      plan.push({ id: 'R2' + k + '1', round: 2, conf: c, slot: 1, from: ['R1' + k + '1', 'R1' + k + '2'] });
      plan.push({ id: 'R2' + k + '2', round: 2, conf: c, slot: 2, from: ['R1' + k + '3', 'R1' + k + '4'] });
      plan.push({ id: 'R3' + k + '1', round: 3, conf: c, slot: 1, from: ['R2' + k + '1', 'R2' + k + '2'] });
    });
    plan.push({ id: 'R4F1', round: 4, conf: null, slot: 1, from: ['R3E1', 'R3W1'] });
    plan.forEach(function (p) {
      if (find(p.id)) { return; }
      var a = find(p.from[0]);
      var b = find(p.from[1]);
      if (!a || !b || !a.winner || !b.winner) { return; }
      var ta = { id: a.winner, seed: seedOf(a, a.winner) };
      var tb = { id: b.winner, seed: seedOf(b, b.winner) };
      var hi = ta;
      var lo = tb;
      /* the better seed has home court; in the Finals, the better record */
      if (p.round === 4 ? po.pct[tb.id] > po.pct[ta.id] : (tb.seed < ta.seed || (tb.seed === ta.seed && po.pct[tb.id] > po.pct[ta.id]))) { hi = tb; lo = ta; }
      var start = addDays(a.end > b.end ? a.end : b.end, p.round === 4 ? 3 : 2);
      po.series.push(newSeries(state, p.round, p.conf, p.slot, hi.id, lo.id, hi.seed, lo.seed, start));
    });
  }

  /* --- the bracket, to draw (js/bracket.js) ----------------------------------------------
     All 15 series, whoever is in them so far:
       { id, round, conf, slot, best, teams: [top, bottom], winner, started }
       a team: { id, seed, wins } (wins: null before the series starts), or
       null while nobody has won that spot yet. In the first round the better
       seed is on top; after that, whoever came from the series above.
     seeds: { East: [ids, 1 to 8], West }; found(id, round, team ids): that
     series as played, { wins: { team id: games won }, winner }, or null. */
  function tree(year, seeds, found) {
    var out = [];
    var byKey = {};
    function add(id, round, conf, slot, teams) {
      var f = found(id, round, teams.map(function (t) { return t && t.id; }));
      var se = { id: id, round: round, conf: conf, slot: slot, best: bestOf(year, round), started: !!f, winner: f && f.winner || null,
        teams: teams.map(function (t) { return t && { id: t.id, seed: t.seed, wins: f ? f.wins[t.id] || 0 : null }; }) };
      byKey[id] = se;
      out.push(se);
    }
    function through(id) {
      var se = byKey[id];
      return se.winner ? se.teams.filter(function (t) { return t.id === se.winner; })[0] : null;
    }
    ['East', 'West'].forEach(function (conf) {
      var k = conf.charAt(0);
      PAIRS.forEach(function (p, i) {
        add('R1' + k + (i + 1), 1, conf, i + 1, p.map(function (seed) { return { id: seeds[conf][seed - 1], seed: seed }; }));
      });
      add('R2' + k + '1', 2, conf, 1, [through('R1' + k + '1'), through('R1' + k + '2')]);
      add('R2' + k + '2', 2, conf, 2, [through('R1' + k + '3'), through('R1' + k + '4')]);
      add('R3' + k + '1', 3, conf, 1, [through('R2' + k + '1'), through('R2' + k + '2')]);
    });
    add('R4F1', 4, null, 1, [through('R3E1'), through('R3W1')]);
    return { year: year, series: out, champion: byKey.R4F1.winner };
  }

  /* before the playoffs: who would meet if the season ended today, and how
     sure that is. rows: a conference's standings, best first, { id, w, l };
     of: games in the season. Each team in the first round also gets
       sure: 'open'  it could still miss the playoffs
             'in'    it's in, its seed can still change
             'set'   that's its seed
     Worked out from wins alone (no tiebreakers or who still plays whom), so
     it can be a game or two late, never early. */
  function picture(year, rows, of) {
    var seeds = {};
    var sure = {};
    var all = rows.East.concat(rows.West);
    var over = all.length > 0 && all.every(function (r) { return r.w + r.l >= of; });
    ['East', 'West'].forEach(function (conf) {
      var seen = {};
      var list = rows[conf].map(function (r) {
        var d = divisionOf(year, r.id);
        var t = { id: r.id, div: d, divLeader: !seen[d], w: r.w, max: r.w + Math.max(0, of - r.w - r.l) };
        seen[d] = true;
        return t;
      });
      var divs = Object.keys(seen);
      seeds[conf] = seedsFor(year, list);
      seeds[conf].forEach(function (id, i) {
        var t = list.filter(function (x) { return x.id === id; })[0];
        var range = over ? [i + 1, i + 1] : reach(year, t, list, divs);
        sure[id] = range[0] === range[1] ? 'set' : (range[1] <= 8 ? 'in' : 'open');
      });
    });
    var out = tree(year, seeds, function () { return null; });
    out.series.forEach(function (se) { se.teams.forEach(function (t) { if (t) { t.sure = sure[t.id]; } }); });
    out.preview = true;
    out.done = all.length ? Math.min(1, all.reduce(function (n, r) { return n + r.w + r.l; }, 0) / (of * all.length)) : 0;
    return out;
  }
  /* the best and the worst seed a team can still end up with */
  function reach(year, t, list, divs) {
    var others = list.filter(function (x) { return x !== t; });
    var above = others.filter(function (x) { return x.max >= t.w; });     /* could pass it */
    var gone = others.filter(function (x) { return x.w > t.max; });       /* out of its reach */
    function inDiv(set, d) { return set.some(function (x) { return x.div === d; }); }
    function count(set) { return divs.filter(function (d) { return d !== t.div && inDiv(set, d); }).length; }
    if (year >= 2015) { return [1 + gone.length, 1 + above.length]; }
    var top4 = year >= 2006;
    var best;
    if (!inDiv(gone, t.div)) { best = top4 ? Math.min(4, 1 + gone.length) : 1 + count(gone); }
    else { best = top4 ? 1 + gone.length : 1 + divs.length + gone.length - count(gone) - 1; }
    var worst;
    if (!inDiv(above, t.div)) { worst = top4 ? Math.min(4, 1 + above.length) : 1 + count(above); }
    else { worst = 1 + above.length + divs.length - 1 - count(above); }
    return [best, worst];
  }

  /* --- LIVES ---------------------------------------------------------------------------
     As soon as the schedule is out, each of the six gets five games a season
     to premiere LIVE: one in each fifth of his team's schedule, the biggest
     game in it (the best opponent, a weekend or a holiday night). Two of
     the six on one team share theirs. members: [{ id, team }] */
  function assignLives(state, ctx, members) {
    var sched = regular(state);
    var teams = byId(ctx);
    var strength = function (id) {
      var t = teams[id];
      if (!t) { return 75; }
      var top = t.roster.slice().sort(function (a, b) { return b.ovr - a.ovr; }).slice(0, 8);
      return top.reduce(function (s, p) { return s + p.ovr; }, 0) / top.length;
    };
    var out = {};
    (members || []).forEach(function (m) {
      if (!m.team) { return; }
      var mine = sched.filter(function (g) { return g.home === m.team || g.away === m.team; });
      var rnd = EGE.rng('lives:' + state.year + ':' + m.id);
      var lastPick = -99;
      for (var part = 0; part < 5; part += 1) {
        var from = Math.floor(mine.length * part / 5);
        var slice = mine.slice(from, Math.floor(mine.length * (part + 1) / 5));
        var best = null;
        var bestScore = -Infinity;
        var bestAt = -1;
        slice.forEach(function (g, k) {
          if (out[g.id] && out[g.id].members.indexOf(m.id) !== -1) { return; }
          /* at least eight of his team's games between two LIVES */
          if (from + k - lastPick < 8) { return; }
          var d = dayOf(g.date);
          var opp = g.home === m.team ? g.away : g.home;
          var md = d.getUTCMonth() * 100 + d.getUTCDate();
          var sc = strength(opp) + (d.getUTCDay() === 0 || d.getUTCDay() === 5 || d.getUTCDay() === 6 ? 2 : 0) +
            (md === 1125 || md === 1 ? 4 : 0) + (g.home === m.team ? 1 : 0) + rnd() * 2;
          if (sc > bestScore) { bestScore = sc; best = g; bestAt = from + k; }
        });
        if (best) {
          lastPick = bestAt;
          out[best.id] = out[best.id] || { members: [] };
          out[best.id].members.push(m.id);
        }
      }
    });
    Object.keys(out).forEach(function (id) { state.lives[id] = Object.assign(state.lives[id] || {}, out[id]); });
    return out;
  }

  EGE.season = {
    DIVISIONS: DIVISIONS,
    ROUND_NAMES: ROUND_NAMES,
    divisions: divisions,
    divisionOf: divisionOf,
    confOf: confOf,
    schedule: schedule,
    batches: batchesOf,
    seedFor: seedFor,
    playGame: playGame,
    boost: boost,
    create: create,
    tally: tally,
    advance: advance,
    standings: standings,
    gameMeta: gameMeta,
    regular: regular,
    bestOf: bestOf,
    tree: tree,
    picture: picture,
    assignLives: assignLives
  };
}());
