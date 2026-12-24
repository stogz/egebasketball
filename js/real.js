/* ==========================================================================
   EGE in the NBA: the real league
   The 29 real rosters of 1997-98 and the real draft classes from 1998,
   rated from real stats by tools/build-real.js (the numbers live in
   js/real-data.js). From there the league moves on season by season:
   each June the real class is drafted by the sim's front offices, every
   player grows toward his potential or ages, players retire when they
   really did, draft-and-stash picks come over when they really did, and
   rosters are filled from the free agents.

   Hidden, never shown to front offices:
   potential  the best he really became (his top two seasons)
   career     his real prime (the ages he was near his potential), what he
              lost a year after it, and his last real season
   Together they drive his progression: he grows toward his potential
   until his prime starts, holds it through the prime, then declines the
   way he really did, with a point or two of luck each season.

   What front offices see:
   ceiling    for a prospect, what his real draft slot said about him;
              they learn a little more of the truth every season he plays
   scout      a prospect's overall as scouts saw it at the draft: mostly
              the average rookie at his real slot, a little of what he was

   EGE.real.season(year, games)  every team that season, like
                                 EGE.league.sample: roster, identity,
                                 strength, expected wins, mode, record
   EGE.real.draft(year)          that June's draft: picks and the lottery
   EGE.real.player(id)           a real player's bio
   EGE.real.setRecords(year, r)  a season the sim played: its real records
                                 (the lottery and later seasons follow them)
   EGE.real.free(year)           the free agents that season: on nobody's
                                 roster (1997-98 starts with the real ones)
   EGE.real.setMoves(year, m)    the admin's signings that season, in order:
                                 [{ id, team, out, aav, years, from }]
                                 out: who was released for him (or null);
                                 from: the first two weeks he's there for
   EGE.real.season(year, games, n)  the rosters as they were for two weeks n

   This is a stand-in for the Simulation section, which will play the
   games, run free agency and trades, and save each season instead.
   The six aren't in these drafts yet.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var D = EGE.realData;
  if (!D) { EGE.real = { available: false }; return; }

  var A = EGE.attributes;
  var X = EGE.economy;
  var F = EGE.franchises;
  var I = EGE.identities;
  var M = EGE.management;
  var L = EGE.league;
  var T = EGE.timeline;

  var START = D.start;
  var MAX_ROSTER = 15;
  var KEYS = D.keys;

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function gauss(rnd) { return Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd()); }

  function unpack(s) {
    var r = {};
    KEYS.forEach(function (k, i) { r[k] = Number(s.substr(i * 2, 2)); });
    return r;
  }

  /* --- how he really played, age by age (js/real-arcs.js) ----------------------------
     habits: what sets him apart from his ratings (EGE.game reads them).
     shape: his ratings at a stretch of his career, for the way they move. */
  var ARCS = EGE.realArcs || { arcs: {}, steps: [] };
  var CODE = {};
  (ARCS.chars || '').split('').forEach(function (c, i) { CODE[c] = i; });
  /* a value for his age, between the two stretches around it */
  function between(list, age, read) {
    var after = 0;
    while (after < list.length && list[after][0] < age) { after += 1; }
    if (after === 0) { return read(list[0]); }
    if (after === list.length) { return read(list[after - 1]); }
    var a = list[after - 1];
    var b = list[after];
    var k = (age - a[0]) / (b[0] - a[0]);
    var x = read(a);
    var y = read(b);
    return x.map(function (v, i) { return v + k * (y[i] - v); });
  }
  function habitsAt(id, age) {
    var list = ARCS.arcs[id];
    if (!list) { return null; }
    var v = between(list, age, function (s) { return ARCS.steps.map(function (st, i) { return (CODE[s[1][i]] - ARCS.mid) * st[1]; }); });
    var out = {};
    ARCS.steps.forEach(function (st, i) { out[st[0]] = Math.round(v[i] * 1e4) / 1e4; });
    return out;
  }
  /* no two seasons are the same: how far a season's habits stray from his
     usual ones */
  var FORM = { usg: 0.01, tpar: 0.05, ftr: 0.04, fg3: 0.01, fg2: 0.011, ft: 0.01, ast: 0.05, tov: 0.04, orb: 0.04, drb: 0.04, stl: 0.05, blk: 0.05, min: 0.8 };
  function newHabits(p, rnd) {
    var h = (p.real && habitsAt(p.id, p.age)) || {};
    Object.keys(FORM).forEach(function (k) { h[k] = Math.round(((h[k] || 0) + FORM[k] * clamp(gauss(rnd), -2.2, 2.2)) * 1e4) / 1e4; });
    return h;
  }
  /* his ratings at an age: the ones he came in with, then every stretch
     that has some */
  var first = null;
  function shapeAt(id, age) {
    if (!first) {
      first = {};
      Object.keys(D.league).forEach(function (t) { D.league[t].forEach(function (r) { first[r[0]] = r; }); });
      (D.free || []).forEach(function (r) { first[r[0]] = r; });
      Object.keys(D.drafts).forEach(function (y) { D.drafts[y].forEach(function (r) { first[r[0]] = r; }); });
    }
    var row = first[id];
    var list = (ARCS.arcs[id] || []).filter(function (s) { return s[2] && row && s[0] > row[1] + 0.4; });
    if (!list.length) { return null; }
    return between([[row[1], null, null]].concat(list), age, function (s) {
      return KEYS.map(function (k, i) { return s[2] ? CODE[s[2][i]] + 25 : Number(row[6].substr(i * 2, 2)); });
    });
  }
  /* a year older: his skills move the way they really did, on top of
     wherever they are now */
  function grown(p) {
    var a = shapeAt(p.id, p.age);
    if (!a) { return p.ratings; }
    var b = shapeAt(p.id, p.age + 1);
    var r = {};
    KEYS.forEach(function (k, i) { r[k] = clamp(p.ratings[k] + b[i] - a[i], A.min, A.max); });
    return r;
  }

  function bio(id) {
    var b = D.players[id];
    if (!b) { return null; }
    return { name: b[0], height: b[1], weight: b[2], college: b[3], country: b[4], draftYear: b[5], pick: b[6], firstSeason: b[7], nbaId: b[12] || 0 };
  }
  /* hidden, with potential: how his real career went (see progress) */
  function careerOf(id) {
    var b = D.players[id];
    return { primeStart: b[8], primeEnd: b[9], decline: b[10], lastAge: b[11] };
  }
  /* where he really played that season: his own position and his second one
     (null: none). "0:34 5:43": SF and PF from the first season on, PF and SF
     from the sixth. Before or after his real years, the nearest season. */
  function spotsOf(id, year) {
    var runs = D.players[id][13].split(' ').map(function (s) { return s.split(':'); });
    var now = runs.filter(function (r) { return Number(r[0]) <= year - START; }).pop() || runs[0];
    return { pos: A.positions[now[1][0] - 1], pos2: now[1][1] ? A.positions[now[1][1] - 1] : null };
  }
  function heightLabel(inches) { return inches ? Math.floor(inches / 12) + '-' + (inches % 12) : 'TBD'; }

  function make(row, team, year, rnd, draftRow) {
    var b = bio(row[0]);
    var r = unpack(row[6]);
    var p = {
      id: row[0], name: b.name, age: row[1], ratings: r, ovr: A.overall(r),
      ceiling: row[3], potential: row[4], career: careerOf(row[0]), real: true,
      nbaId: b.nbaId, height: heightLabel(b.height), weight: b.weight ? b.weight + ' lb' : 'TBD', college: b.college, country: b.country
    };
    Object.assign(p, spotsOf(p.id, year));
    p.arch = A.archetype(r).key;
    p.habits = habitsAt(p.id, p.age);
    if (draftRow) {
      p.yearsInLeague = 0;
      p.realPick = row[5];
      p.scout = row[7];
      p.arrives = row[8] || 0;
    } else if (!team) {
      /* a free agent: no deal until somebody signs him */
      p.yearsInLeague = row[5];
      p.contract = null;
      p.team = null;
    } else {
      p.yearsInLeague = row[5];
      /* first-round picks still on their rookie deal; everyone else a deal by worth */
      if (b.pick && b.pick <= 29 && b.draftYear && year - b.draftYear <= 3) {
        p.contract = { aav: M.rookieScale(b.pick, b.draftYear), years: Math.max(1, 3 - (year - b.draftYear)), rookie: true };
      } else {
        p.contract = L.vetContract(p, year, rnd);
      }
      p.team = team;
    }
    return p;
  }

  /* strength, expected wins, mode and a record after `games` games */
  function finish(teams, year, games, rnd) {
    teams.forEach(function (t) { t.strength = M.strength(t.roster); });
    var avg = teams.reduce(function (s, t) { return s + t.strength; }, 0) / teams.length;
    teams.forEach(function (t) {
      t.wins = M.expectedWins(t.strength, avg);
      t.modeWhy = M.modeFor(t, { wins: t.wins });
      t.mode = t.modeWhy.key;
      var w = 0;
      for (var g = 0; g < games; g += 1) { if (rnd() < t.wins / 82) { w += 1; } }
      t.w = w;
      t.l = games - w;
      /* a season the sim has played to the end: its real records */
      var rec = RECORDS[year] && RECORDS[year][t.id];
      if (rec && games >= T.nba(year).games) { t.w = rec[0]; t.l = rec[1]; }
    });
    return teams;
  }

  /* records from seasons the sim played (EGE.season), by year:
     { lal: [61, 21], ... }. Later seasons and drafts are worked out again. */
  var RECORDS = {};
  function setRecords(year, records) {
    if (JSON.stringify(RECORDS[year] || null) === JSON.stringify(records || null)) { return; }
    if (records) { RECORDS[year] = records; } else { delete RECORDS[year]; }
    forget(year);
  }
  /* something in that season changed: it and everything after it is worked out again */
  function forget(year) {
    Object.keys(states).forEach(function (y) { if (Number(y) >= year) { delete states[y]; } });
    Object.keys(bases).forEach(function (y) { if (Number(y) > year) { delete bases[y]; } });
    Object.keys(drafts).forEach(function (y) { if (Number(y) > year) { delete drafts[y]; } });
    views = {};
  }

  /* --- the admin's moves ------------------------------------------------------------------ */

  /* the admin changes a player (edit): { r: { key: rating }, pos, pos2 (null:
     none), aav, years }, whatever of it he touched. What he can become moves
     along with his overall, so a year later he isn't back where he was */
  function amend(p, set) {
    if (set.r) {
      var was = p.ovr;
      p.ratings = Object.assign({}, p.ratings);
      Object.keys(set.r).forEach(function (k) { if (KEYS.indexOf(k) !== -1) { p.ratings[k] = clamp(Math.round(set.r[k]), A.min, A.max); } });
      p.ovr = A.overall(p.ratings);
      p.arch = A.archetype(p.ratings).key;
      if (typeof p.potential === 'number') { p.potential = clamp(p.potential + p.ovr - was, A.min, A.max); }
      if (typeof p.ceiling === 'number') { p.ceiling = clamp(Math.max(p.ovr, p.ceiling + p.ovr - was), A.min, A.max); }
    }
    if (set.pos) { p.pos = set.pos; p.pos2 = set.pos2 || null; p.spot = true; }
    if (set.aav && p.contract) { p.contract = Object.assign({}, p.contract, { aav: set.aav, years: set.years || p.contract.years }); }
  }

  /* year -> [{ id, team, out, aav, years, from }] signings,
     [{ k: 'edit', id, set, from }] changes to a player and
     [{ k: 'lineup', team, five (ids, or null: the coach's own), from }] */
  var MOVES = {};
  function setMoves(year, moves) {
    if (JSON.stringify(MOVES[year] || []) === JSON.stringify(moves || [])) { return; }
    if (moves && moves.length) { MOVES[year] = JSON.parse(JSON.stringify(moves)); } else { delete MOVES[year]; }
    forget(year);
  }
  /* put a season's moves on its rosters, those from two weeks `n` or
     before (all of them without it). One that no longer fits (he's not a
     free agent any more, or the one to release is gone) is skipped.
     Gives back the ones that were */
  function applyMoves(teams, moves, n) {
    var skipped = [];
    (moves || []).forEach(function (m) {
      if (n && m.from > n) { return; }
      var t = teams.filter(function (x) { return x.id === m.team; })[0];
      if (m.k === 'edit') {
        var who = teams.concat([{ roster: teams.free }]).reduce(function (hit, x) { return hit || x.roster.filter(function (y) { return y.id === m.id; })[0]; }, null);
        if (who) { amend(who, m.set); } else { skipped.push(m); }
        return;
      }
      if (m.k === 'lineup') {
        if (!t) { skipped.push(m); return; }
        if (m.five) { t.start = m.five.slice(); } else { delete t.start; }
        return;
      }
      var p = teams.free.filter(function (x) { return x.id === m.id; })[0];
      var out = m.out && t ? t.roster.filter(function (x) { return x.id === m.out; })[0] : null;
      if (!t || !p || (m.out && !out) || t.roster.length - (out ? 1 : 0) >= MAX_ROSTER) { skipped.push(m); return; }
      if (out) {
        t.roster.splice(t.roster.indexOf(out), 1);
        out.team = null;
        out.contract = null;
        delete out.signed;
        teams.free.push(out);
      }
      teams.free.splice(teams.free.indexOf(p), 1);
      p.team = t.id;
      p.contract = { aav: m.aav, years: m.years };
      p.signed = { from: m.from };
      delete p.out;
      t.roster.push(p);
    });
    teams.free.sort(function (a, b) { return b.ovr - a.ovr || (a.id < b.id ? -1 : 1); });
    return skipped;
  }
  /* would these signings all go through? the first one that wouldn't, or null */
  function checkMoves(year, moves) { return applyMoves(copyTeams(base(year)), moves)[0] || null; }

  /* the opening rosters of 1997-98, and who had no team */
  function opening() {
    var rnd = EGE.rng('real-league:' + START);
    var teams = F.forSeason(START).map(function (f) {
      var t = Object.assign({}, f);
      t.identity = I.identity(t.id, START);
      t.roster = (D.league[t.id] || []).map(function (row) { return make(row, t.id, START, rnd); });
      return t;
    });
    teams.free = (D.free || []).map(function (row) { return make(row, null, START, rnd); });
    return teams;
  }

  /* a draft class as fresh prospects */
  function draftClass(year) {
    var rnd = EGE.rng('real-class:' + year);
    return (D.drafts[year] || []).map(function (row) { return make(row, null, year, rnd, true); });
  }

  /* --- one offseason ---------------------------------------------------------------- */

  /* all ratings up or down until the overall is `ovr`, or the nearest it
     can get (near the top one point on every rating can be two overall).
     A jump first, then steps: L.shiftTo's one point at a time is too slow
     for a whole league. */
  function bump(r, d) {
    var out = {};
    A.list.forEach(function (a) { out[a.key] = A.clamp(r[a.key] + d); });
    return out;
  }
  function shiftTo(r, ovr) {
    var best = bump(r, ovr - A.overall(r));
    var o = A.overall(best);
    for (var guard = 0; guard < 6 && o !== ovr; guard += 1) {
      var next = bump(best, o < ovr ? 1 : -1);
      var n = A.overall(next);
      if (Math.abs(n - ovr) > Math.abs(o - ovr) || (Math.abs(n - ovr) === Math.abs(o - ovr) && n > o)) { break; }
      best = next;
      o = n;
    }
    return best;
  }

  /* a year older, into the season `year`. His potential and his real career
     steer it: he grows toward his potential until his real prime starts
     (reaching it then), holds it through the prime, then loses what he
     really lost a year after it (the usual aging curve if his real career
     gives no sign).
     Luck moves each season a point or two, but never carries over far,
     since every season aims at the same path. */
  function progress(p, year, rnd) {
    var c = p.career || {};
    var age = p.age;
    var next = age + 1;
    var pot = p.potential;
    var target;
    if (c.primeStart && next < c.primeStart) {
      target = p.ovr + Math.max(0, pot - p.ovr) / (c.primeStart - age);
    } else if (!c.primeEnd || next <= c.primeEnd) {
      /* potential is his best two seasons: a typical prime season is a point under */
      target = c.primeEnd ? p.ovr + 0.7 * (pot - 1 - p.ovr) : M.project(Object.assign({}, p, { ceiling: pot }), 1);
    } else {
      var usual = Math.max(1, p.ovr - M.project(Object.assign({}, p, { ceiling: p.ovr }), 1));
      target = p.ovr - (typeof c.decline === 'number' ? c.decline : usual);
    }
    target = clamp(Math.round(target + clamp(gauss(rnd), -2.5, 2.5) * (age <= 23 ? 1.2 : 0.8)), A.min, A.max);
    var r = p.real ? grown(p) : p.ratings;
    p.age = next;
    p.yearsInLeague = (p.yearsInLeague || 0) + 1;
    if (r !== p.ratings || target !== p.ovr) {
      p.ratings = shiftTo(r, target);
      p.ovr = A.overall(p.ratings);
    }
    if (p.real) {
      /* the admin moved him: he plays there from now on */
      if (!p.spot) { Object.assign(p, spotsOf(p.id, year)); }
    } else if (p.pos2 === undefined) { p.pos = A.bestPosition(p.ratings); }
    p.habits = newHabits(p, rnd);
    /* front offices see a little more of the truth every season he plays */
    p.ceiling = p.age <= 27 ? Math.max(p.ovr, Math.round(p.ceiling + 0.35 * (pot - p.ceiling))) : p.ovr;
  }
  /* he retires when he really did (the six can't talk him out of it yet);
     players still going in 2019-20 by the usual age and level */
  function retires(p) {
    var c = p.career || {};
    if (typeof c.lastAge === 'number') { return p.age > c.lastAge; }
    return p.age >= 40 || (p.age >= 35 && p.ovr < 74) || (p.age >= 32 && p.ovr < 66);
  }

  /* from the season `year` (finished) to `year + 1`: the draft, growth and
     aging, retirements, expiring deals, full rosters */
  function advance(teams, year, draft, rnd) {
    var next = year + 1;
    var pool = [];
    var byId = {};
    teams.forEach(function (t) { byId[t.id] = t; delete t.start; t.roster.forEach(function (p) { delete p.signed; }); });
    /* the free agents nobody signed: a year older, and after three seasons
       without a team they stop looking */
    teams.free.forEach(function (p) {
      progress(p, next, rnd);
      p.out = (p.out || 0) + 1;
      if (!retires(p) && p.out < 3) { pool.push(p); }
    });
    /* the draft: first-rounders on the rookie scale, second-rounders on the minimum */
    function signRookie(p, pk, year) {
      p.contract = pk.round === 1 ? { aav: M.rookieScale(pk.pick, year), years: 3, rookie: true }
        : { aav: X.vetMinimum(year), years: 2 };
    }
    draft.forEach(function (pk) {
      var t = byId[pk.team.id];
      var p = pk.player;
      p.team = t.id;
      p.drafted = { year: draft.year, pick: pk.pick, round: pk.round };
      /* a draft-and-stash stays abroad, his rights held, until his real first season */
      if (p.arrives && p.arrives > next) { p.contract = null; t.stash = (t.stash || []).concat([p]); return; }
      signRookie(p, pk, next);
      t.roster.push(p);
    });
    teams.forEach(function (t) {
      /* rights held abroad: a year older; he comes over when he really did */
      var still = [];
      (t.stash || []).forEach(function (p) {
        if (p.drafted.year === draft.year) { still.push(p); return; }
        progress(p, next, rnd);
        if (retires(p)) { return; }
        if (p.arrives > next) { still.push(p); return; }
        signRookie(p, p.drafted, next);
        p.arrived = next;
        p.yearsInLeague = 0;
        t.roster.push(p);
      });
      t.stash = still;
    });
    teams.forEach(function (t) {
      var kept = [];
      t.roster.forEach(function (p) {
        /* just signed (drafted this June, or come over from abroad): his whole deal ahead */
        if ((p.drafted && p.drafted.year === draft.year) || p.arrived === next) { kept.push(p); return; }
        progress(p, next, rnd);
        if (retires(p)) { return; }
        p.contract.years -= 1;
        if (p.contract.years <= 0) {
          /* expiring: he stays if the team still has a place for him */
          var keep = p.ovr >= 72 || p.age <= 26;
          if (keep) { p.contract = L.vetContract(p, next, rnd); } else { p.team = null; p.contract = null; pool.push(p); return; }
        }
        kept.push(p);
      });
      t.roster = kept;
    });
    /* undrafted rookies join the free agents */
    (draft.undrafted || []).forEach(function (p) { pool.push(p); });
    /* the expansion team (Charlotte, 2004) starts from the free agents and
       one player off each roster's bottom */
    var nextTeams = F.forSeason(next);
    nextTeams.forEach(function (f) {
      if (byId[f.id]) { return; }
      var t = Object.assign({}, f, { roster: [], mode: 'rebuilding' });
      teams.forEach(function (o) {
        if (o.roster.length > 13) {
          o.roster.sort(function (a, b) { return b.ovr - a.ovr; });
          var p = o.roster.splice(9, 1)[0];
          p.team = t.id;
          t.roster.push(p);
        }
      });
      teams.push(t);
      byId[t.id] = t;
    });
    teams.forEach(function (t) {
      t.identity = I.identity(t.id, next);
      var f = nextTeams.filter(function (x) { return x.id === t.id; })[0];
      if (f) { Object.assign(t, { abbr: f.abbr, full: f.full, city: f.city, name: f.name, conf: f.conf }); }
    });
    /* too many: the lowest overalls go; too few: the best free agents for them */
    teams.forEach(function (t) {
      t.roster.sort(function (a, b) { return b.ovr - a.ovr; });
      while (t.roster.length > MAX_ROSTER) { var cut = t.roster.pop(); cut.team = null; cut.contract = null; pool.push(cut); }
    });
    pool.sort(function (a, b) { return b.ovr - a.ovr; });
    var needy = teams.filter(function (t) { return t.roster.length < 13; });
    while (needy.length && pool.length) {
      needy.sort(function (a, b) { return a.roster.length - b.roster.length || a.strength - b.strength; });
      var t2 = needy[0];
      var p2 = null;
      var best = -Infinity;
      pool.slice(0, 12).forEach(function (p) {
        var sc = M.evaluate(p, t2, 'fa', { year: next, quick: true }).score;
        if (sc > best) { best = sc; p2 = p; }
      });
      pool.splice(pool.indexOf(p2), 1);
      p2.team = t2.id;
      p2.contract = L.vetContract(p2, next, rnd);
      delete p2.out;
      t2.roster.push(p2);
      needy = teams.filter(function (x) { return x.roster.length < 13; });
    }
    teams.free = pool;
    return teams;
  }

  /* --- seasons ------------------------------------------------------------------------ */

  var bases = {};      /* year -> teams before the admin's signings */
  var states = {};     /* year -> teams after the regular season (full records) */
  var drafts = {};     /* draft year -> picks */

  function copyPlayer(p) {
    return Object.assign({}, p, { ratings: Object.assign({}, p.ratings), contract: p.contract ? Object.assign({}, p.contract) : null });
  }
  function copyTeams(teams) {
    var out = teams.map(function (t) {
      return Object.assign({}, t, { roster: t.roster.map(copyPlayer), stash: (t.stash || []).map(copyPlayer) });
    });
    out.free = teams.free.map(copyPlayer);
    return out;
  }

  /* the rosters a season starts with, before the admin signs anyone */
  function base(year) {
    if (bases[year]) { return bases[year]; }
    if (year <= START) {
      bases[year] = opening();
    } else {
      var before = state(year - 1);
      var picks = draftFor(year);
      bases[year] = advance(copyTeams(before), year - 1, picks, EGE.rng('real-offseason:' + year));
    }
    return bases[year];
  }

  /* the league at the end of season `year`, every game played */
  function state(year) {
    if (states[year]) { return states[year]; }
    var teams = copyTeams(base(year));
    applyMoves(teams, MOVES[year]);
    finish(teams, year, T.nba(year).games, EGE.rng('real-season:' + year));
    states[year] = teams;
    return teams;
  }

  /* the June draft after season `draftYear - 1`, by that season's records.
     Front offices pick from the scouting reports (p.scout, p.ceiling),
     never from what the prospect really turned out to be. */
  function draftFor(draftYear) {
    if (drafts[draftYear]) { return drafts[draftYear]; }
    var teams = state(draftYear - 1);
    var klass = draftClass(draftYear);
    var seen = klass.map(function (p) { return Object.assign({}, p, { ovr: p.scout }); });
    var res = EGE.draft.run(draftYear, teams, seen, [], EGE.rng('real-draft:' + draftYear));
    var taken = {};
    res.forEach(function (pk) {
      pk.player = klass[seen.indexOf(pk.player)];
      taken[pk.player.id] = true;
    });
    res.year = draftYear;
    res.undrafted = klass.filter(function (p) { return !taken[p.id]; });
    drafts[draftYear] = res;
    return res;
  }

  /* the league during season `year`, after `games` games (records by
     expected wins, like the sample league). n: with the rosters of two
     weeks n, before any later signing */
  var views = {};
  function season(year, games, n) {
    var some = (MOVES[year] || []).filter(function (m) { return !n || m.from <= n; }).length;
    var key = year + ':' + (games || 0) + ':' + some;
    if (views[key]) { return views[key]; }
    var teams = copyTeams(base(year));
    applyMoves(teams, MOVES[year], n);
    finish(teams, year, games || 0, EGE.rng('real-season:' + year));
    views[key] = teams;
    return teams;
  }

  EGE.real = {
    available: true,
    start: START,
    maxRoster: MAX_ROSTER,
    season: season,
    draft: draftFor,
    draftClass: draftClass,
    /* for a league of its own that starts from this one (js/office.js) */
    copy: copyTeams,
    finish: finish,
    retires: retires,
    shiftTo: shiftTo,
    habitsAt: habitsAt,
    amend: amend,
    player: bio,
    net: D.net,
    progress: progress,
    setRecords: setRecords,
    free: function (year) { return season(year, 0).free; },
    setMoves: setMoves,
    checkMoves: checkMoves
  };
}());
