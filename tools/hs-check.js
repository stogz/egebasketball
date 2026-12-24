/* ==========================================================================
   EGE in the NBA: high-school checks
     node tools/hs-check.js [--games N (default 1500)] [--fit]

   - the engine at high-school level (js/game.js, LEVELS.hs) against the
     1990s varsity game: points, shooting, threes, free throws, turnovers,
     steals, assists, rebounds, fouls and possessions a team, home teams,
     and the rules (8-minute quarters, 4-minute overtime, no shot clock,
     out on five fouls, the one-and-one);
   - the NBA plays exactly as before (published seasons replay from their
     seeds, so the high-school level must not move a single NBA game);
   - game grades (js/economy.js) for high school: centered, spread 1;
   - Rep (js/highschool.js): it rises with the overall and with the
     program, 100 stays rare, luck matters without deciding it, the senior
     year moves it, and college offers follow it.
   --fit prints the per-32 game score fit that REP.fit uses.
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');
var crypto = require('crypto');

var args = process.argv.slice(2);
function arg(name, def) { var i = args.indexOf(name); return i === -1 ? def : args[i + 1]; }
var N = Number(arg('--games', 1500));
var FIT = args.indexOf('--fit') !== -1;

var FILES = ['js/config.js', 'js/rng.js', 'js/timeline.js', 'js/attributes.js', 'js/franchises.js', 'js/identities.js',
  'js/lineup.js', 'js/economy.js', 'js/management.js', 'js/league.js', 'js/schools.js', 'js/draft.js',
  'js/real-data.js', 'js/real-arcs.js', 'js/real.js', 'js/sim-model.js', 'js/game.js', 'js/season.js', 'js/highschool.js'];
function boot() {
  var sandbox = { window: {}, Math: Math, Date: Date, JSON: JSON, Promise: Promise, console: console };
  vm.createContext(sandbox);
  FILES.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f }); });
  return sandbox.window.EGE;
}
var EGE = boot();
var G = EGE.game;
var H = EGE.hs;
var X = EGE.economy;
var started = Date.now();

var results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log('  ' + (ok ? 'ok  ' : 'MISS') + ' ' + name + (detail ? '\n         ' + detail : ''));
}
function between(v, lo, hi) { return v >= lo && v <= hi; }
function mean(a) { return a.reduce(function (s, x) { return s + x; }, 0) / a.length; }
function sd(a) { var m = mean(a); return Math.sqrt(mean(a.map(function (x) { return (x - m) * (x - m); }))); }
function r1(x) { return Math.round(x * 10) / 10; }
function r3(x) { return Math.round(x * 1000) / 1000; }

/* --- 1. the high-school game ------------------------------------------------------- */
console.log('\nHIGH-SCHOOL GAMES (' + N + ', average programs)');
var tot = {};
var homeWins = 0;
var ots = 0;
var maxPf = 0;
var oneAndOnes = 0;
var shotClock = 0;
var tipClock = null;
var otClock = null;
var margins = [];
for (var i = 0; i < N; i += 1) {
  var a = H.team('average', 'chk-a' + i);
  var b = H.team('average', 'chk-b' + i);
  var g = G.play(a, b, { year: 1995, level: 'hs', seed: 'chk' + i, log: i < 200 });
  g.team.forEach(function (t) { Object.keys(t).forEach(function (k) { tot[k] = (tot[k] || 0) + t[k]; }); });
  if (g.score[0] > g.score[1]) { homeWins += 1; }
  if (g.periods.length > 4) { ots += 1; }
  margins.push(g.score[0] - g.score[1]);
  g.box.forEach(function (side) { side.forEach(function (x) { maxPf = Math.max(maxPf, x.pf); }); });
  if (g.log) {
    g.log.forEach(function (e) {
      if (e[3] === 'ft' && e[8]) { oneAndOnes += 1; }
      if (e[3] === 'tov' && e[5] === 'shot clock') { shotClock += 1; }
      if (e[3] === 'tip') { tipClock = e[1]; }
      if (e[0] === 5 && otClock === null) { otClock = e[1]; }
    });
  }
}
var tg = N * 2;
var per = function (k) { return tot[k] / tg; };
check('Points a team: about 56 (50-60)', between(per('pts'), 50, 60), r1(per('pts')) + ' in ' + r1(per('poss')) + ' possessions');
check('Field goals: about 42% (40-45%)', between(tot.fgm / tot.fga, 0.40, 0.45), r3(tot.fgm / tot.fga));
check('Threes: about 31% (29-34%), 9-14 tries', between(tot.tpm / tot.tpa, 0.29, 0.34) && between(per('tpa'), 9, 14), r3(tot.tpm / tot.tpa) + ' on ' + r1(per('tpa')));
check('Free throws: about 64% (60-68%), 13-20 tries', between(tot.ftm / tot.fta, 0.60, 0.68) && between(per('fta'), 13, 20), r3(tot.ftm / tot.fta) + ' on ' + r1(per('fta')));
check('Turnovers 12-17, steals 5-9', between(per('tov'), 12, 17) && between(per('stl'), 5, 9), r1(per('tov')) + ' turnovers, ' + r1(per('stl')) + ' steals');
check('Assists 9-14, rebounds 26-34, fouls 12-18', between(per('ast'), 9, 14) && between(per('oreb') + per('dreb'), 26, 34) && between(per('pf'), 12, 18),
  r1(per('ast')) + ' assists, ' + r1(per('oreb') + per('dreb')) + ' rebounds, ' + r1(per('pf')) + ' fouls');
check('Possessions 55-65 a team in 32 minutes', between(per('poss'), 55, 65), r1(per('poss')));
check('Home teams win 55-66%', between(homeWins / N, 0.55, 0.66), r3(homeWins / N));
check('The rules: 8:00 quarters, 4:00 overtime, out on five fouls, no shot clock, the one-and-one',
  tipClock === 4800 && (otClock === null || otClock <= 2400) && maxPf <= 5 && shotClock === 0 && oneAndOnes > 0,
  'tip at ' + tipClock / 10 + 's, overtime starts at ' + (otClock === null ? '-' : otClock / 10 + 's') + ', most fouls ' + maxPf + ', shot-clock violations ' + shotClock + ', one-and-one free throws ' + oneAndOnes + ' in 200 games');
var again = G.play(H.team('big', 'same-a'), H.team('big', 'same-b'), { year: 1995, level: 'hs', seed: 'same', log: true });
var again2 = G.play(H.team('big', 'same-a'), H.team('big', 'same-b'), { year: 1995, level: 'hs', seed: 'same', log: true });
check('The same seed plays the same game', JSON.stringify(again) === JSON.stringify(again2), again.score.join('-'));

/* --- 2. the NBA didn't move --------------------------------------------------------- */
console.log('\nTHE NBA');
/* engine VERSION 2, the 1999-00 opening rosters, the first 60 games of the
   schedule. New on 2026-12-24 without a new VERSION: real players got their
   real positions, so other fives start. No NBA season was published yet, and
   a new VERSION would have changed the high-school games that were. And
   again that day: free agents nobody signs stay around for the next summer,
   so later rosters moved a little. And once more, on purpose: the NBA's own
   engine is number 2 now (G.NBA), with every player's real habits, star
   minutes and stronger rebounders and passers. High-school games go by
   G.VERSION and didn't change at all. */
var NBA_PRINT = '5cfe23af6f';
var S = EGE.season;
var ctx = { year: 1999, teams: EGE.real.season(1999, 0) };
var hash = crypto.createHash('sha1');
S.schedule(1999, ctx.teams.map(function (t) { return t.id; })).slice(0, 60).forEach(function (m) {
  var r = S.playGame(m, ctx, 0, true);
  hash.update(JSON.stringify([r.score, r.box, r.log]));
});
var print = hash.digest('hex').slice(0, 10);
check('NBA games play exactly as NBA engine ' + G.NBA + ' does (published seasons replay from their seeds; a change to the engine must bump G.NBA)', print === NBA_PRINT,
  'fingerprint ' + print + (print === NBA_PRINT ? '' : ' (expected ' + NBA_PRINT + ': if the engine changed on purpose, bump G.NBA)'));

/* --- 3. Rep ----------------------------------------------------------------------------- */
console.log('\nREP');
var rnd = EGE.rng('hs-check');
function junior(level, ovr, k, games) {
  var me = EGE.league.makePlayer(rnd, { pos: ['PG', 'SG', 'SF', 'PF', 'C'][k % 5], ovr: ovr, age: 16 });
  me.id = 'me';
  me.name = 'Me';
  var us = H.team(level, 'rep:' + level + ':' + ovr + ':' + k, { with: [me] });
  var season = H.playSeason(us, 'rep:' + level + ':' + ovr + ':s' + k, { games: games || 25 });
  var lines = H.repLines(season, us, 'me');
  return { me: me, us: us, lines: lines, base: H.rep.base(lines, level, me.ovr) };
}
var OVRS = [44, 48, 52, 56, 60, 64, 68, 72];
var table = {};
var fitRows = [];
var gaps = [];
H.programs.forEach(function (p) {
  table[p.key] = OVRS.map(function (o) {
    var reps = [];
    for (var k = 0; k < 5; k += 1) {
      var j = junior(p.key, o, k);
      reps.push(j.base.rep);
      gaps.push(Math.abs(j.base.rep - H.rep.expected(j.me.ovr, p.key)));
      var s = H.rep.season(j.lines);
      if (s && s.minutes / 25 > 10) { fitRows.push({ ovr: j.me.ovr, per32: s.per32, comp: s.comp, mates: s.mates }); }
    }
    return reps;
  });
  console.log('    ' + (p.label + '         ').slice(0, 20) + OVRS.map(function (o, i) { return o + ':' + Math.round(mean(table[p.key][i])); }).join('  '));
});
var rising = H.programs.every(function (p) {
  var m = table[p.key].map(mean);
  return m.every(function (v, i) { return i === 0 || v > m[i - 1]; });
});
check('A better junior (higher overall) has a higher Rep, at every program', rising);
var mid = [2, 3, 4];   /* 52, 56, 60 */
var order = mid.every(function (i) {
  var m = H.programs.map(function (p) { return mean(table[p.key][i]); });
  return m.every(function (v, k) { return k === 0 || v <= m[k - 1] + 4; }) && m[0] - m[m.length - 1] >= 8;
});
check('A bigger program means a higher Rep at the same overall (52-60: national power at least 8 above a small school, no step up of more than 4 going down)', order,
  mid.map(function (i) { return OVRS[i] + ': ' + H.programs.map(function (p) { return Math.round(mean(table[p.key][i])); }).join(' > '); }).join('; '));
check('An ordinary junior year lands near the expected Rep (#ratings/rep): average gap under 7', mean(gaps) < 7, 'average gap ' + r1(mean(gaps)));
var high = [];
H.programs.forEach(function (p) { table[p.key].forEach(function (reps, i) { if (OVRS[i] <= 64) { high = high.concat(reps.filter(function (r) { return r >= 95; })); } }); });
check('100 stays rare: nobody at 64 or under reaches 95', high.length === 0, high.length + ' seasons at 95+');
var luck = [];
for (var k = 0; k < 8; k += 1) {
  var me = EGE.league.makePlayer(EGE.rng('luck-player'), { pos: 'SF', ovr: 56, age: 16 });
  me.id = 'me';
  var us = H.team('state', 'luck-team', { with: [me] });
  var season = H.playSeason(us, 'luck:' + k, { games: 25 });
  luck.push(H.rep.base(H.repLines(season, us, 'me'), 'state', me.ovr).rep);
}
check('Luck matters but doesn\'t decide: the same junior over eight seasons varies by 2-8 (sd)', between(sd(luck), 2, 8),
  'a 56 at a state power: ' + luck.map(Math.round).join(', ') + ' (sd ' + r1(sd(luck)) + ')');

/* the senior year: a player who gets better climbs; one who stands still stays put */
function seniorRun(start, end, seed) {
  var j = junior('big', start, seed, 16);
  var rep = j.base.rep;
  var first = rep;
  var me = EGE.league.makePlayer(EGE.rng('senior:' + seed), { pos: 'SF', ovr: end, age: 17 });
  me.id = 'me';
  var us = H.team('big', 'senior-team:' + seed, { with: [me] });
  var season = H.playSeason(us, 'senior:' + seed + ':' + end, { games: 25 });
  H.repLines(season, us, 'me').forEach(function (l) { rep = H.rep.afterGame(rep, l, 'big', me.ovr); });
  return rep - first;
}
var grow = [0, 1, 2, 3].map(function (s) { return seniorRun(50, 58, s); });
var flat = [0, 1, 2, 3].map(function (s) { return seniorRun(54, 54, s + 10); });
check('The senior year moves it: 50 -> 58 gains 6+, standing still stays within 5', mean(grow) >= 6 && Math.abs(mean(flat)) <= 5,
  'getting better: ' + grow.map(function (x) { return (x >= 0 ? '+' : '') + r1(x); }).join(', ') + '; standing still: ' + flat.map(function (x) { return (x >= 0 ? '+' : '') + r1(x); }).join(', '));

/* offers */
var SCH = EGE.schools;
function offersAt(rep, st) { return SCH.offers({ rep: rep, ovr: 50, state: st || 'IL' }, EGE.rng('offers:' + rep + ':' + (st || 'IL')), 6); }
var top = [85, 90, 95].every(function (r) { return offersAt(r).some(function (o) { return o.prestige === 5; }); });
var noTop = [40, 50, 60].every(function (r) { return !offersAt(r).some(function (o) { return o.prestige >= 4; }); });
var someone = [30, 35, 40].every(function (r) { return ['IL', 'NC', 'CA', 'FL'].every(function (s) { return offersAt(r, s).length > 0; }); });
check('Offers follow Rep: 85+ hears from a blue blood, 60 and under from nobody above three stars, 30+ always has an offer', top && noTop && someone,
  [30, 50, 70, 90].map(function (r) { return r + ': ' + offersAt(r).map(function (o) { return o.prestige; }).join(''); }).join('  ') + ' (stars of each offer, from Illinois)');

/* --- 4. game grades ------------------------------------------------------------------ */
console.log('\nGAME GRADES (high school)');
var zs = [];
H.programs.forEach(function (p) {
  [44, 52, 60, 68].forEach(function (o, k) {
    var j = junior(p.key, o, k + 20, 12);
    j.lines.forEach(function (l) {
      var m = l.box.sec / 60;
      if (m < 6) { return; }
      zs.push(X.gamePay({ phase: 'hs', ovr: j.me.ovr, minutes: m, box: l.box }).z);
    });
  });
});
check('A night\'s grade is centered with a spread of about 1 (z: mean -0.15 to 0.15, sd 0.85-1.2)', between(mean(zs), -0.15, 0.15) && between(sd(zs), 0.85, 1.2),
  'mean ' + r3(mean(zs)) + ', sd ' + r3(sd(zs)) + ' over ' + zs.length + ' games');

if (FIT) {
  /* least squares: per32 ~ 1 + (ovr-50) + (comp-46) + (mates-46) */
  var n = 4;
  var M = [];
  for (var r = 0; r < n; r += 1) { M.push([0, 0, 0, 0, 0]); }
  fitRows.forEach(function (row) {
    var x = [1, row.ovr - 50, row.comp - 46, row.mates - 46];
    for (var p = 0; p < n; p += 1) { for (var q = 0; q < n; q += 1) { M[p][q] += x[p] * x[q]; } M[p][n] += x[p] * row.per32; }
  });
  for (var c = 0; c < n; c += 1) {
    var piv = M[c][c];
    for (var cc = c; cc <= n; cc += 1) { M[c][cc] /= piv; }
    for (var rr = 0; rr < n; rr += 1) { if (rr !== c) { var f = M[rr][c]; for (var c2 = c; c2 <= n; c2 += 1) { M[rr][c2] -= f * M[c][c2]; } } }
  }
  console.log('\nFIT per32 = a + b (ovr - 50) - c (competition - 46) - d (teammates - 46) over ' + fitRows.length + ' seasons:');
  console.log('  a ' + M[0][n].toFixed(2) + '  b ' + M[1][n].toFixed(3) + '  c ' + (-M[2][n]).toFixed(3) + '  d ' + (-M[3][n]).toFixed(3) + '   (REP.fit: ' + JSON.stringify(H.REP.fit) + ')');
}

var missed = results.filter(function (x) { return !x; }).length;
console.log('\n' + (missed ? missed + ' of ' + results.length + ' missed.' : 'All on target.') + ' (' + r1((Date.now() - started) / 1000) + ' s)');
process.exitCode = missed ? 1 : 0;
