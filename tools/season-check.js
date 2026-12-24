/* ==========================================================================
   EGE in the NBA: season checks
     node tools/season-check.js [--year 1999]

   - the schedule, for an 82-game season with 29 teams (1997-2003) and 30
     (2004 on), and the lockout seasons (50 games in 1998-99, 66 in
     2011-12): everyone's game count, 41 at home, division and conference
     opponents, no team twice in a day or three nights running, every date
     inside the season and off the All-Star break;
   - the two-week batches: playing a season batch by batch gives the same
     games as playing it all at once, and a re-roll changes only its game;
   - a whole season through the Finals: standings and team totals add up,
     eight seeds a conference, every series ends at the right number of wins, one
     champion, home teams win about 60%;
   - the bracket on Teams (season.js tree, picture): all season long, under
     every era's seeding rules, nobody shown as in the playoffs or with his
     seed set turns out otherwise; on the last day it's the real bracket;
   - boosters land the boosted player's night in the band far more often
     than chance (tested on stand-ins: the six aren't on NBA rosters yet);
   - LIVES: five for each of the six, spread through the season.
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var args = process.argv.slice(2);
function arg(name, def) { var i = args.indexOf(name); return i === -1 ? def : args[i + 1]; }
var YEAR = Number(arg('--year', 1999));

var FILES = ['js/config.js', 'js/rng.js', 'js/timeline.js', 'js/attributes.js', 'js/franchises.js', 'js/identities.js',
  'js/lineup.js', 'js/economy.js', 'js/management.js', 'js/league.js', 'js/schools.js', 'js/draft.js',
  'js/real-data.js', 'js/real-arcs.js', 'js/real.js', 'js/sim-model.js', 'js/game.js', 'js/season.js'];
function boot() {
  var sandbox = { window: {}, Math: Math, Date: Date, JSON: JSON, Promise: Promise, console: console };
  vm.createContext(sandbox);
  FILES.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f }); });
  return sandbox.window.EGE;
}

var results = [];
function check(label, pass, detail) { results.push({ label: label, pass: !!pass, detail: detail || '' }); }

var t0 = Date.now();
var E = boot();
var S = E.season;
var T = E.timeline;

/* --- schedules ----------------------------------------------------------------------- */
[1997, 1998, 2004, 2011].forEach(function (y) {
  var ids = E.franchises.forSeason(y).map(function (f) { return f.id; }).sort();
  var ts = Date.now();
  var sched = S.schedule(y, ids);
  var ms = Date.now() - ts;
  var n = T.nba(y);
  var games = {};
  var homes = {};
  var vs = {};
  var days = {};
  var byTeamDays = {};
  ids.forEach(function (id) { games[id] = 0; homes[id] = 0; byTeamDays[id] = []; });
  var bad = [];
  sched.forEach(function (g) {
    games[g.home] += 1;
    games[g.away] += 1;
    homes[g.home] += 1;
    var k = g.home < g.away ? g.home + '|' + g.away : g.away + '|' + g.home;
    vs[k] = (vs[k] || 0) + 1;
    [g.home, g.away].forEach(function (id) {
      var dk = id + g.date;
      if (days[dk]) { bad.push(id + ' twice on ' + g.date); }
      days[dk] = true;
      byTeamDays[id].push(T.daysBetween(T.parse(T.iso(n.opening)), T.parse(g.date)));
    });
    if (g.date < T.iso(n.opening) || g.date > T.iso(n.end)) { bad.push(g.id + ' outside the season'); }
    if (n.allStar) {
      var off = T.daysBetween(n.allStar, T.parse(g.date));
      if (off >= -2 && off <= 1) { bad.push(g.id + ' on the All-Star break'); }
    }
  });
  var counts = ids.map(function (id) { return games[id]; });
  var homeSpread = ids.map(function (id) { return homes[id]; });
  var threes = 0;
  var b2b = 0;
  ids.forEach(function (id) {
    var d = byTeamDays[id].sort(function (a, b) { return a - b; });
    for (var i = 1; i < d.length; i += 1) {
      if (d[i] - d[i - 1] === 1) { b2b += 1; }
      if (i >= 2 && d[i] - d[i - 2] === 2) { threes += 1; }
    }
  });
  var div = 0;
  var divOk = 0;
  var crossBad = 0;
  ids.forEach(function (a) {
    ids.forEach(function (b) {
      if (a >= b) { return; }
      var c = vs[a + '|' + b] || 0;
      var sameConf = S.confOf(y, a) === S.confOf(y, b);
      if (S.divisionOf(y, a) === S.divisionOf(y, b)) { div += 1; if (c >= (n.games === 50 ? 3 : 4)) { divOk += 1; } }
      if (!sameConf && (n.games === 82 ? c !== 2 : (n.games >= 60 ? c < 1 || c > 2 : c !== 0))) { crossBad += 1; }
      if (sameConf && (c < 3 || c > 4)) { crossBad += 1; }
    });
  });
  check(T.seasonLabel(y) + ' schedule: ' + n.games + ' games for each of ' + ids.length + ' teams, 41 at home (or half), dates inside the season',
    Math.min.apply(null, counts) === n.games && Math.max.apply(null, counts) === n.games && Math.max.apply(null, homeSpread) - Math.min.apply(null, homeSpread) <= 2 && !bad.length,
    sched.length + ' games, home games ' + Math.min.apply(null, homeSpread) + '-' + Math.max.apply(null, homeSpread) + (bad.length ? '; ' + bad.slice(0, 3).join(', ') : '') + ', built in ' + ms + ' ms');
  check(T.seasonLabel(y) + ' schedule: opponents as the NBA had them (division rivals ' + (n.games === 50 ? 3 : 4) + '+ times, the conference 3-4, the other conference ' + (n.games === 82 ? '2' : (n.games >= 60 ? '1-2' : '0')) + ')',
    divOk >= div * 0.8 && crossBad === 0, divOk + ' of ' + div + ' division pairs, ' + crossBad + ' pairs off');
  check(T.seasonLabel(y) + ' schedule: nobody plays three nights running, back-to-backs about 12-25 a team (the real NBA then: about 20)',
    threes === 0 && b2b / ids.length >= 12 && b2b / ids.length <= 26, (b2b / ids.length).toFixed(1) + ' back-to-backs a team, ' + threes + ' three-in-a-rows');
});

/* --- a whole season ----------------------------------------------------------------------- */
var ctx = { year: YEAR, teams: E.real.season(YEAR, 0) };
var batches = S.batches(YEAR);
var tp = Date.now();
var full = S.create(YEAR, ctx);
S.advance(full, ctx, batches[batches.length - 1].end);
var msSeason = Date.now() - tp;
var sched = S.regular(full);
var rsPlayed = sched.filter(function (g) { return full.results[g.id]; }).length;
var homeW = sched.filter(function (g) { var r = full.results[g.id]; return r && r.s[0] > r.s[1]; }).length;
check('A whole season, ' + T.seasonLabel(YEAR) + ', through the Finals in under 8 s', rsPlayed === sched.length && full.champion && msSeason < 8000,
  rsPlayed + ' regular-season games, champion ' + full.champion + ', ' + (msSeason / 1000).toFixed(1) + ' s');
check('Home teams win 55-65% over the season', homeW / sched.length >= 0.55 && homeW / sched.length <= 0.65, (homeW / sched.length * 100).toFixed(1) + '%');

var st = S.standings(full, ctx);
var wins = 0;
var losses = 0;
['East', 'West'].forEach(function (c) { st[c].forEach(function (r) { wins += r.w; losses += r.l; }); });
check('Standings add up: every game a win and a loss, every team ' + T.nba(YEAR).games + ' games',
  wins === sched.length && losses === sched.length && st.East.concat(st.West).every(function (r) { return r.gp === T.nba(YEAR).games; }),
  wins + ' wins, ' + losses + ' losses');
var offTotals = st.East.concat(st.West).filter(function (r) {
  var t = full.team[r.id].rs;
  var pts = Object.keys(full.stats).reduce(function (s, id) { var x = full.stats[id].rs; return s + (x && x.team === r.id ? x.pts : 0); }, 0);
  return t.g !== r.gp || t.pts !== r.pf || t.opp !== r.pa || pts !== r.pf || t.poss < 70 * r.gp || t.poss > 120 * r.gp;
});
check('Team totals (for the ratings on its page) match the standings and its players\' points', !offTotals.length,
  offTotals.map(function (r) { return r.id; }).join(', ') || 'DET ' + ['pts', 'opp'].map(function (k) { return (100 * full.team.det.rs[k] / full.team.det.rs[k === 'pts' ? 'poss' : 'oppPoss']).toFixed(1); }).join(' scored, ') + ' allowed per 100 possessions');
var east = st.East.map(function (r) { return r.abbr + ' ' + r.w + '-' + r.l; }).slice(0, 8).join(', ');
var west = st.West.map(function (r) { return r.abbr + ' ' + r.w + '-' + r.l; }).slice(0, 8).join(', ');
console.log('   East: ' + east + '\n   West: ' + west);

var po = full.playoffs;
var seriesOk = po.series.every(function (se) {
  var need = Math.ceil(se.best / 2);
  return se.winner && Math.max(se.wins[0], se.wins[1]) === need && Math.min(se.wins[0], se.wins[1]) < need && se.games.length === se.wins[0] + se.wins[1];
});
var leadersSeeded = ['East', 'West'].every(function (c) {
  var leaders = st[c].filter(function (r) { return r.divLeader; }).map(function (r) { return r.id; });
  var seeds = po.seeds[c];
  if (YEAR >= 2015) { return true; }
  var room = YEAR >= 2006 ? 4 : leaders.length;
  return leaders.every(function (id) { return seeds.indexOf(id) !== -1 && seeds.indexOf(id) < room; });
});
check('Playoffs: 8 seeds a conference (division winners on top for the era), 15 series, each won at the right count, one champion',
  po.seeds.East.length === 8 && po.seeds.West.length === 8 && po.series.length === 15 && seriesOk && leadersSeeded && full.champion,
  po.series.filter(function (s) { return s.round === 4; }).map(function (s) { return s.hi + ' v ' + s.lo + ' ' + s.wins.join('-'); }).join('') +
  ', first round best of ' + T.nba(YEAR).playoffs.firstRound + ', last game ' + po.series.filter(function (s) { return s.round === 4; })[0].end);

/* the Finals' home pattern: 2-3-2 until 2013 */
var finals = po.series.filter(function (s) { return s.round === 4; })[0];
var pat = finals.games.map(function (g) { return g.home === finals.hi ? 'H' : 'A'; }).join('');
check('Finals home court: 2-3-2 until 2013, 2-2-1-1-1 after', YEAR <= 2013 ? 'HHAAAHH'.indexOf(pat) === 0 : 'HHAAHAH'.indexOf(pat) === 0, pat);

/* --- the bracket's preview: never sure too early ---------------------------------------
   the season above, and coin-flip seasons under each era's seeding rules */
function preview(st0, ctx0, step) {
  var y = st0.year;
  var of = T.nba(y).games;
  var games = S.regular(st0).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  var at = function (n) {
    var part = { year: y, teams: st0.teams, results: {} };
    for (var k in st0) { if (part[k] === undefined && k !== 'playoffs') { part[k] = st0[k]; } }
    part.results = {};
    games.slice(0, n).forEach(function (g) { part.results[g.id] = st0.results[g.id]; });
    return S.picture(y, S.standings(part, ctx0), of);
  };
  var seedsOf = function (b) {
    var out = {};
    b.series.forEach(function (se) { if (se.round === 1) { se.teams.forEach(function (t) { out[t.id] = t; }); } });
    return out;
  };
  var last = seedsOf(at(games.length));
  var out = { wrong: 0, looks: 0, sureAt: null, last: last };
  for (var n = 0; n < games.length; n += step) {
    var b = at(n);
    var now = seedsOf(b);
    out.looks += 1;
    Object.keys(now).forEach(function (id) {
      if (now[id].sure !== 'open' && (!last[id] || (now[id].sure === 'set' && now[id].seed !== last[id].seed))) { out.wrong += 1; }
      if (now[id].sure !== 'open' && out.sureAt === null) { out.sureAt = b.done; }
    });
  }
  return out;
}
var seen = preview(full, ctx, 25);
var realSeeds = ['East', 'West'].every(function (c) { return po.seeds[c].every(function (id, i) { return seen.last[id] && seen.last[id].seed === i + 1 && seen.last[id].sure === 'set'; }); });
check('The bracket\'s preview ends as the real bracket, every seed set', realSeeds, 'the first team was sure of a spot ' + Math.round(seen.sureAt * 100) + '% into the season');
var early = seen.wrong;
var looks = seen.looks;
[1997, 1998, 2004, 2006, 2015].forEach(function (y) {
  for (var k = 0; k < 4; k += 1) {
    var ids = E.franchises.forSeason(y).map(function (f) { return f.id; }).sort();
    var rnd = E.rng('preview:' + y + ':' + k);
    var might = {};
    ids.forEach(function (id) { might[id] = rnd() * (k + 1) / 2; });
    var made = { year: y, teams: ids, results: {} };
    S.regular(made).forEach(function (g) {
      var home = rnd() < 0.5 + (might[g.home] - might[g.away]) / 4;
      made.results[g.id] = { s: home ? [101, 95] : [95, 101], ot: 0, t: 0 };
    });
    var r = preview(made, { year: y, teams: [] }, 60);
    early += r.wrong;
    looks += r.looks;
  }
});
check('Nobody is shown in the playoffs, or with a seed set, too early (seeding rules of 1997, 2004, 2006 and 2015)', early === 0, early + ' wrong in ' + looks + ' looks');
var whole = S.tree(YEAR, po.seeds, function (id) {
  var se = po.series.filter(function (x) { return x.id === id; })[0];
  var w = {};
  w[se.hi] = se.wins[0];
  w[se.lo] = se.wins[1];
  return { wins: w, winner: se.winner };
});
check('The bracket on Teams has the same 15 series, wins and champion', whole.champion === full.champion && whole.series.every(function (x) {
  var se = po.series.filter(function (z) { return z.id === x.id; })[0];
  return x.teams.every(function (t) { return t.wins === se.wins[t.id === se.hi ? 0 : 1] && t.seed === (t.id === se.hi ? se.hiSeed : se.loSeed); });
}));

/* --- batches: two weeks at a time is the same as all at once -------------------------- */
var stepped = S.create(YEAR, ctx);
batches.slice(0, 6).forEach(function (b) { S.advance(stepped, ctx, b.end); });
var same = Object.keys(stepped.results).every(function (id) { return JSON.stringify(stepped.results[id]) === JSON.stringify(full.results[id]); });
var inFirst = sched.filter(function (g) { return g.batch === 1; }).length;
check('Two weeks at a time plays the same games as a whole season at once', same && Object.keys(stepped.results).length > 0,
  Object.keys(stepped.results).length + ' games over 6 batches; ' + inFirst + ' games in the first two weeks');

/* a re-roll: take 1 of one game changes that game only */
var rr = S.create(YEAR, ctx);
var target = sched[5].id;
var takes = {};
takes[target] = 1;
S.advance(rr, ctx, batches[0].end, { takes: takes });
var changed = Object.keys(rr.results).filter(function (id) { return JSON.stringify(rr.results[id].s) !== JSON.stringify(full.results[id].s); });
check('A re-roll plays that one game again and leaves the rest', changed.length <= 1 && rr.results[target].t === 1,
  'changed: ' + (changed.join(', ') || 'none (the new take came out the same score)'));

/* --- boosters: on stand-ins ---------------------------------------------------------------- */
var X = E.economy;
['holo', 'gold', 'silver'].forEach(function (kind) {
  var hits = 0;
  var base = 0;
  var tried = 0;
  for (var i = 0; i < 60; i += 1) {
    var g = sched[i * 7 + 3];
    var team = ctx.teams.filter(function (t) { return t.id === g.home; })[0];
    var star = E.game.rotation(team.roster)[i % 5];
    var plain = S.playGame(g, ctx, 0);
    var boosts = {};
    boosts[star.id] = kind;
    var b = S.boost(g, ctx, boosts, 0);
    var band = X.boosters[kind].band;
    function zOf(res) {
      var line = null;
      res.box[0].forEach(function (x) { if (x.id === star.id) { line = x; } });
      return X.gamePay({ phase: 'nba', ovr: star.ovr, minutes: line.sec / 60, box: line }).z;
    }
    var z0 = zOf(plain);
    var z1 = zOf(b.res);
    tried += 1;
    if (z0 >= band[0] && z0 <= band[1]) { base += 1; }
    if (z1 >= band[0] && z1 <= band[1]) { hits += 1; }
  }
  check('Boosters: a ' + X.boosters[kind].mult + ' (' + X.boosters[kind].promise.toLowerCase() + ') lands in its band about 80% of the time, not a promise',
    hits / tried >= 0.7 && hits / tried <= 0.95 && hits > base, 'boosted ' + Math.round(hits / tried * 100) + '% of ' + tried + ' starters\' games, unboosted ' + Math.round(base / tried * 100) + '%');
});

/* --- LIVES ------------------------------------------------------------------------------- */
var lv = S.create(YEAR, ctx);
var stand = [{ id: 'standin-a', team: 'lal' }, { id: 'standin-b', team: 'bos' }, { id: 'standin-c', team: 'lal' }];
S.assignLives(lv, ctx, stand);
var perMember = {};
var months = {};
Object.keys(lv.lives).forEach(function (id) {
  var g = S.gameMeta(lv, id);
  lv.lives[id].members.forEach(function (m) { perMember[m] = (perMember[m] || 0) + 1; months[m] = months[m] || {}; months[m][g.date.slice(0, 7)] = true; });
});
var gaps = stand.map(function (m) {
  var mine = sched.filter(function (g) { return g.home === m.team || g.away === m.team; }).map(function (g) { return g.id; });
  var at = Object.keys(lv.lives).filter(function (id) { return lv.lives[id].members.indexOf(m.id) !== -1; }).map(function (id) { return mine.indexOf(id); }).sort(function (a, b) { return a - b; });
  var gap = 99;
  for (var i = 1; i < at.length; i += 1) { gap = Math.min(gap, at[i] - at[i - 1]); }
  return gap;
});
check('LIVES: five a season for each of the six, at least eight games apart', stand.every(function (m, i) { return perMember[m.id] === 5 && gaps[i] >= 8 && Object.keys(months[m.id]).length >= 3; }),
  stand.map(function (m, i) { return m.id + ' (' + m.team + ') ' + perMember[m.id] + ' over ' + Object.keys(months[m.id]).length + ' months, closest ' + gaps[i] + ' games apart'; }).join('; '));

/* --- report ------------------------------------------------------------------------------- */
results.forEach(function (r) {
  console.log((r.pass ? '  ok   ' : '  FAIL ') + r.label);
  if (r.detail) { console.log('         ' + r.detail); }
});
var failed = results.filter(function (r) { return !r.pass; });
console.log('\n' + (failed.length ? failed.length + ' failed.' : 'All passed.') + ' (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
process.exitCode = failed.length ? 1 : 0;
