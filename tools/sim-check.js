/* ==========================================================================
   EGE in the NBA: game sim checks
     node tools/sim-check.js [--seasons N (default 5)] [--year 1997] [--players]

   Plays the real 1997-98 league (the league the sim starts from) through
   whole seasons, everyone against everyone three times, and holds the
   engine (js/game.js) up to what really happened that season:
   - the league per 100 possessions: points, field goal and three-point
     percentages, the share of threes, free throws, rebounds, assists,
     turnovers, steals and blocks, and the pace;
   - every player against his own real 1997-98 numbers (FiveThirtyEight,
     per 36 minutes at 100 possessions): points, assists, rebounds,
     turnovers, threes, free throws, shooting;
   - teams: the sim's point margin per 100 possessions against the real
     net rating, and how the minutes are spread;
   - the same seed plays the same game, event for event.
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var args = process.argv.slice(2);
function arg(name, def) { var i = args.indexOf(name); return i === -1 ? def : args[i + 1]; }
var SEASONS = Number(arg('--seasons', 5));
var YEAR = Number(arg('--year', 1997));
var SHOW_PLAYERS = args.indexOf('--players') !== -1;

var FILES = ['js/config.js', 'js/rng.js', 'js/timeline.js', 'js/attributes.js', 'js/franchises.js', 'js/identities.js',
  'js/lineup.js', 'js/economy.js', 'js/management.js', 'js/league.js', 'js/schools.js', 'js/draft.js',
  'js/real-data.js', 'js/real-arcs.js', 'js/real.js', 'js/sim-model.js', 'js/game.js'];
function boot() {
  var sandbox = { window: {}, Math: Math, Date: Date, JSON: JSON, Promise: Promise, console: console };
  vm.createContext(sandbox);
  FILES.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f }); });
  return sandbox.window.EGE;
}

var results = [];
function check(label, pass, detail) { results.push({ label: label, pass: !!pass, detail: detail || '' }); }
function corr(xs, ys, ws) {
  ws = ws || xs.map(function () { return 1; });
  var sw = 0, mx = 0, my = 0;
  ws.forEach(function (w, i) { sw += w; mx += w * xs[i]; my += w * ys[i]; });
  mx /= sw; my /= sw;
  var sxy = 0, sxx = 0, syy = 0;
  ws.forEach(function (w, i) { sxy += w * (xs[i] - mx) * (ys[i] - my); sxx += w * (xs[i] - mx) * (xs[i] - mx); syy += w * (ys[i] - my) * (ys[i] - my); });
  return sxy / Math.sqrt(sxx * syy);
}

var t0 = Date.now();
var E = boot();
var G = E.game;
var MODEL = E.simModel;
var teams = E.real.season(YEAR, 0);

/* --- play ----------------------------------------------------------------------- */
var games = 0;
var minutesPlayed = 0;
var L = { poss: 0, pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0 };
var P = {};
var T = {};
var homeWins = 0;
var margins = [];
var ots = 0;
var tg0 = Date.now();
for (var s = 0; s < SEASONS; s += 1) {
  for (var i = 0; i < teams.length; i += 1) {
    for (var j = 0; j < teams.length; j += 1) {
      if (i === j) { continue; }
      for (var k = 0; k < (s % 2 === 0 ? 2 : 1); k += 1) {
        if (k === 1 && (i + j) % 2) { continue; }
        var h = teams[i];
        var a = teams[j];
        var g = G.play(h, a, { year: YEAR, seed: 'check:' + s + ':' + h.id + ':' + a.id + ':' + k });
        games += 1;
        var periods = g.periods.length;
        ots += periods - 4;
        minutesPlayed += 48 + 5 * (periods - 4);
        if (g.score[0] > g.score[1]) { homeWins += 1; }
        margins.push(g.score[0] - g.score[1]);
        [h, a].forEach(function (team, side) {
          var tt = g.team[side];
          var opp = g.team[1 - side];
          Object.keys(L).forEach(function (key) { if (key !== 'poss') { L[key] += tt[key]; } });
          L.poss += tt.poss;
          var rec = T[team.id] = T[team.id] || { pts: 0, opp: 0, poss: 0, oppPoss: 0, games: 0, min: 0 };
          rec.pts += tt.pts; rec.opp += opp.pts; rec.poss += tt.poss; rec.oppPoss += opp.poss; rec.games += 1; rec.min += 48 + 5 * (periods - 4);
          g.box[side].forEach(function (b) {
            var pl = P[b.id] = P[b.id] || { id: b.id, name: b.name, team: team.id, games: 0, played: 0, sec: 0, pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0,
              ftm: 0, fta: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0, teamPoss: 0, teamPlays: 0, teamMin: 0 };
            pl.games += 1;
            if (b.sec > 0) { pl.played += 1; }
            ['sec', 'pts', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'oreb', 'dreb', 'ast', 'stl', 'blk', 'tov', 'pf'].forEach(function (key) { pl[key] += b[key]; });
            var share = b.sec / ((48 + 5 * (periods - 4)) * 60);
            pl.teamPoss += (tt.poss + opp.poss) / 2 * share;
            /* usage counts plays (shots, trips to the line, turnovers), as Basketball-Reference does */
            pl.teamPlays += (tt.fga + 0.44 * tt.fta + tt.tov) * share;
          });
        });
      }
    }
  }
}
var msPerGame = (Date.now() - tg0) / games;

/* --- the league ------------------------------------------------------------------ */
var real = MODEL.era[YEAR];
var per = function (x) { return x / L.poss * 100; };
var pace = L.poss / (games * 2) * 48 / (minutesPlayed / games);
var lg = {
  pace: pace, pts: per(L.pts), fga: per(L.fga), fgPct: L.fgm / L.fga, tpar: L.tpa / L.fga, fg3: L.tpm / L.tpa,
  fg2: (L.fgm - L.tpm) / (L.fga - L.tpa), ftr: L.fta / L.fga, ft: L.ftm / L.fta, ast: per(L.ast), tov: per(L.tov),
  reb: per(L.oreb + L.dreb), orbPct: L.oreb / (L.oreb + L.dreb), stl: per(L.stl), blk: per(L.blk), pf: per(L.pf)
};
var realFg = (real.fg2 * (1 - real.tpar) + real.fg3 * real.tpar);
function within(sim, target, tol) { return Math.abs(sim - target) <= tol; }
var lines = [
  ['Pace (possessions a team per 48)', lg.pace, real.pace, 1.5, 1],
  ['Points per 100 possessions', lg.pts, real.pts, 2, 1],
  ['Field goal %', lg.fgPct, realFg, 0.008, 3],
  ['Two-point %', lg.fg2, real.fg2, 0.008, 3],
  ['Three-point %', lg.fg3, real.fg3, 0.01, 3],
  ['Share of shots from three', lg.tpar, real.tpar, 0.015, 3],
  ['Free throws per shot (FTA/FGA)', lg.ftr, real.ftr, 0.03, 3],
  ['Free throw %', lg.ft, real.ft, 0.012, 3],
  ['Assists per 100', lg.ast, real.ast, 1.5, 1],
  ['Turnovers per 100', lg.tov, real.tov, 1.2, 1],
  ['Rebounds per 100', lg.reb, real.reb, 2, 1]
];
lines.forEach(function (l) {
  check('League: ' + l[0] + ' within ' + l[3] + ' of the real ' + YEAR + '-' + String(YEAR + 1).slice(2), within(l[1], l[2], l[3]),
    'sim ' + l[1].toFixed(l[4]) + ', real ' + l[2].toFixed(l[4]));
});
console.log('   other: offensive rebound share ' + lg.orbPct.toFixed(3) + ', steals ' + lg.stl.toFixed(1) + ', blocks ' + lg.blk.toFixed(1) + ' (real steals+blocks ' + ((real.stl + real.blk) * 5 * 100).toFixed(1) + '), fouls ' + lg.pf.toFixed(1) + ' per 100');

/* --- players against their real season ---------------------------------------------- */
var B = require('./build-real.js');
var realRows = {};
B.seasons[YEAR].forEach(function (r) { realRows[r.id] = r; });
var comp = { pts: [[], [], []], ast: [[], [], []], reb: [[], [], []], tov: [[], [], []], tpar: [[], [], []], ftr: [[], [], []], ts: [[], [], []], usg: [[], [], []], ft: [[], [], []], sb: [[], [], []] };
var table = [];
Object.keys(P).forEach(function (id) {
  var pl = P[id];
  var r = realRows[id];
  var min = pl.sec / 60;
  if (!r || min < 600 * SEASONS || r.Min < 900) { return; }
  var norm = 100 / (pl.teamPoss / (min / 48) || 90);
  var p36 = function (x) { return x / min * 36 * norm; };
  var sim = {
    pts: p36(pl.pts), ast: p36(pl.ast), reb: p36(pl.oreb + pl.dreb), tov: p36(pl.tov), sb: p36(pl.stl + pl.blk),
    tpar: pl.fga ? pl.tpa / pl.fga : 0, ftr: pl.fga ? pl.fta / pl.fga : 0, ts: pl.pts / (2 * (pl.fga + 0.44 * pl.fta)),
    ft: pl.fta ? pl.ftm / pl.fta : 0,
    usg: (pl.fga + 0.44 * pl.fta + pl.tov) / pl.teamPlays
  };
  var rl = {
    pts: r['P/36'], ast: r['A/36'], reb: r['R/36'], tov: r['TO/36'], sb: r['SB/36'], tpar: (r['3PAr'] || 0) / 100, ftr: (r.FTAr || 0) / 100,
    ts: (r['TS%'] || 0) / 100, ft: (r['FT%'] || 0) / 100, usg: (r['USG%'] || 0) / 100
  };
  /* free throw percentage is weighed by free throws (a few attempts say little) */
  Object.keys(comp).forEach(function (key) { comp[key][0].push(sim[key]); comp[key][1].push(rl[key]); comp[key][2].push(key === 'ft' ? pl.fta / SEASONS : r.Min); });
  table.push({ name: pl.name, team: pl.team, mpg: min / pl.played, sim: sim, real: rl, realMpg: r.MPG || r.Min / r.G });
});
var TARGET = { pts: 0.75, ast: 0.85, reb: 0.85, tov: 0.6, tpar: 0.8, ftr: 0.55, ts: 0.5, usg: 0.75, ft: 0.85, sb: 0.75 };
var NAMES = { pts: 'points', ast: 'assists', reb: 'rebounds', tov: 'turnovers', tpar: 'share of shots from three', ftr: 'free throws per shot',
  ts: 'true shooting', usg: 'usage', ft: 'free throw %', sb: 'steals + blocks' };
Object.keys(comp).forEach(function (key) {
  var c = corr(comp[key][0], comp[key][1], comp[key][2]);
  var ms = comp[key][0].reduce(function (s, v, i) { return s + v * comp[key][2][i]; }, 0) / comp[key][2].reduce(function (s, v) { return s + v; }, 0);
  var mr = comp[key][1].reduce(function (s, v, i) { return s + v * comp[key][2][i]; }, 0) / comp[key][2].reduce(function (s, v) { return s + v; }, 0);
  check('Players: ' + NAMES[key] + ' follow their real ' + YEAR + '-' + String(YEAR + 1).slice(2) + ' (correlation at least ' + TARGET[key] + ')', c >= TARGET[key],
    'r ' + c.toFixed(2) + ' over ' + comp[key][0].length + ' players; sim average ' + ms.toFixed(key === 'tpar' || key === 'ftr' || key === 'ts' || key === 'usg' || key === 'ft' ? 3 : 1) +
    ', real ' + mr.toFixed(key === 'tpar' || key === 'ftr' || key === 'ts' || key === 'usg' || key === 'ft' ? 3 : 1));
});

/* minutes: real 1997-98 had about 25 players at 38+ a game and the top at 40-ish */
var mpgs = table.map(function (x) { return x.mpg; }).sort(function (a, b) { return b - a; });
var c38 = mpgs.filter(function (m) { return m >= 38; }).length;
check('Minutes: the busiest players play 39-43 a game, 10-40 players at 38+', mpgs[0] >= 39 && mpgs[0] <= 43.5 && c38 >= 10 && c38 <= 40,
  'top ' + mpgs[0].toFixed(1) + ', at 38+: ' + c38 + ', minutes vs real r ' + corr(table.map(function (x) { return x.mpg; }), table.map(function (x) { return x.realMpg; })).toFixed(2));

/* teams: margin per 100 against the real net rating */
var ids = Object.keys(T);
var simNet = ids.map(function (id) { return (T[id].pts - T[id].opp) / ((T[id].poss + T[id].oppPoss) / 2) * 100; });
var realNet = ids.map(function (id) { return E.real.net[id]; });
var rNet = corr(simNet, realNet);
check('Teams: the sim\'s margin per 100 follows the real net rating (r at least 0.8)', rNet >= 0.8, 'r ' + rNet.toFixed(2));
var sdNet = Math.sqrt(simNet.reduce(function (s2, v) { return s2 + v * v; }, 0) / simNet.length);
var sdReal = Math.sqrt(realNet.reduce(function (s2, v) { return s2 + v * v; }, 0) / realNet.length);
check('Teams: the spread between good and bad teams is real (sd of margin per 100 within 30% of the real)', Math.abs(sdNet / sdReal - 1) <= 0.3,
  'sim sd ' + sdNet.toFixed(1) + ', real ' + sdReal.toFixed(1));
var hw = homeWins / games;
check('Home teams win about 60% (the 1997-98 NBA: 59.5%)', hw >= 0.55 && hw <= 0.65, (hw * 100).toFixed(1) + '%');
check('Overtime in about 6% of games', ots / games >= 0.025 && ots / games <= 0.09, (ots / games * 100).toFixed(1) + ' overtimes per 100 games');

/* the same dice, the same game */
var g1 = G.play(teams[0], teams[1], { year: YEAR, seed: 'same', log: true });
var g2 = G.play(teams[0], teams[1], { year: YEAR, seed: 'same', log: true });
var g3 = G.play(teams[0], teams[1], { year: YEAR, seed: 'same' });
check('The same seed plays the same game, with or without the play-by-play', JSON.stringify(g1.log) === JSON.stringify(g2.log) && g1.score.join() === g3.score.join(),
  g1.log.length + ' events, ' + g1.score.join('-'));
var rp = G.replay(g1.log, g1.box.map(function (side) { return side.map(function (b) { return b.name; }); }));
var last = rp[rp.length - 1].score;
check('The play-by-play adds up to the box score', last[0] === g1.score[0] && last[1] === g1.score[1], last.join('-') + ' vs ' + g1.score.join('-'));
check('Fast enough: under 5 ms a game', msPerGame < 5, msPerGame.toFixed(2) + ' ms a game, ' + games + ' games');

if (SHOW_PLAYERS) {
  table.sort(function (x, z) { return z.sim.pts - x.sim.pts; }).slice(0, 40).forEach(function (x) {
    console.log((x.name + ' ' + x.team).padEnd(28) + ' mpg ' + x.mpg.toFixed(1) + '/' + Number(x.realMpg).toFixed(1) +
      '  pts ' + x.sim.pts.toFixed(1) + '/' + x.real.pts.toFixed(1) + '  ast ' + x.sim.ast.toFixed(1) + '/' + x.real.ast.toFixed(1) +
      '  reb ' + x.sim.reb.toFixed(1) + '/' + x.real.reb.toFixed(1) + '  3par ' + x.sim.tpar.toFixed(2) + '/' + x.real.tpar.toFixed(2) +
      '  ts ' + x.sim.ts.toFixed(3) + '/' + x.real.ts.toFixed(3) + '  usg ' + x.sim.usg.toFixed(3) + '/' + x.real.usg.toFixed(3));
  });
  rp.slice(0, 30).forEach(function (x) { console.log(x.label + ' ' + x.clock + ' ' + x.score.join('-') + ' ' + x.text); });
}

results.forEach(function (r) {
  console.log((r.pass ? '  ok   ' : '  FAIL ') + r.label);
  if (r.detail) { console.log('         ' + r.detail); }
});
var failed = results.filter(function (r) { return !r.pass; });
console.log('\n' + (failed.length ? failed.length + ' off target.' : 'All on target.') + ' (' + games + ' games, ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
process.exitCode = failed.length ? 1 : 0;
