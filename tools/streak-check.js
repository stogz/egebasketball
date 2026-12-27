/* ==========================================================================
   EGE in the NBA: hot streak checks
     node tools/streak-check.js [--games N (default 300)] [--measure]

   - the tiers and skills (js/streaks.js) are what the page says they are:
     Hot is the spec's example (+5 for six games), each tier bigger and
     longer than the last, no rating in two skills, no Athletics, no Pass
     vision, and camps hand out skills a position uses;
   - in the game engine (high-school games, the same seeds with and
     without the streak): every skill's number moves the right way, and
     the average game grade goes up hot < flaming < blazing; MEASURED (what
     the help page shows) still matches the engine;
   - in the data layer: the summer camp hands them out when it ends (here
     the Regional Skills Camp: one blazing, two flaming, two hot); a lit
     streak replays exactly the games it covers, ends with the season, two
     burn at most, never two of the same skill, high school only for now,
     and the overall doesn't move.
   --measure prints a fresh MEASURED table for js/streaks.js.
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var args = process.argv.slice(2);
function arg(name, def) { var i = args.indexOf(name); return i === -1 ? def : args[i + 1]; }
var M = Number(arg('--games', 300));
var MEASURE = args.indexOf('--measure') !== -1;

var FILES = ['js/config.js', 'js/rng.js', 'js/timeline.js', 'js/attributes.js', 'js/franchises.js', 'js/identities.js',
  'js/lineup.js', 'js/economy.js', 'js/management.js', 'js/league.js', 'js/schools.js', 'js/draft.js',
  'js/real-data.js', 'js/real.js', 'js/sim-model.js', 'js/game.js', 'js/season.js', 'js/highschool.js', 'js/class-1997.js', 'js/prospects.js', 'js/streaks.js', 'js/camps.js',
  'js/sample-data.js', 'js/data.js'];
function boot(preview, store) {
  store = store || {};
  if (preview) { store['ege.timeline.preview'] = preview; }
  var localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; }
  };
  var sandbox = { window: { localStorage: localStorage }, Math: Math, Date: Date, JSON: JSON, Promise: Promise, console: console };
  vm.createContext(sandbox);
  FILES.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f }); });
  return { EGE: sandbox.window.EGE, store: store };
}

var results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log('  ' + (ok ? 'ok  ' : 'MISS') + ' ' + name + (detail ? '\n         ' + detail : ''));
}
function r1(x) { return Math.round(x * 10) / 10; }
function r2(x) { return Math.round(x * 100) / 100; }
function r3(x) { return Math.round(x * 1000) / 1000; }

var started = Date.now();
var EGE = boot().EGE;
var A = EGE.attributes;
var ST = EGE.streaks;
var G = EGE.game;
var H = EGE.hs;
var X = EGE.economy;
var POS = A.positions;

/* --- 1. tiers and skills ---------------------------------------------------------- */
console.log('\nTIERS AND SKILLS');
var T = ST.tiers;
check('Hot is the spec\'s example: +5 for six games', T.hot.plus === 5 && T.hot.games === 6, 'hot +' + T.hot.plus + ' x ' + T.hot.games);
check('Each tier is bigger and lasts longer than the one before',
  T.hot.plus < T.flaming.plus && T.flaming.plus < T.blazing.plus && T.hot.games <= T.flaming.games && T.flaming.games <= T.blazing.games,
  ST.order.map(function (k) { return k + ' +' + T[k].plus + ' x ' + T[k].games; }).join(', '));
var owner = {};
var problems = [];
ST.skills.forEach(function (s) {
  s.attrs.forEach(function (a) {
    if (!A.byKey[a]) { problems.push(a + ' is not a rating'); return; }
    if (owner[a]) { problems.push(a + ' is in ' + owner[a] + ' and ' + s.key); }
    owner[a] = s.key;
    if (A.byKey[a].trainingOnly) { problems.push(a + ' is an Athletics rating (training only)'); }
    if (a === 'vision') { problems.push('vision raises turnovers in the sim'); }
  });
  if (!ST.watch[s.watch]) { problems.push(s.key + ' watches nothing'); }
});
check('Every skill is real ratings, none in two skills, no Athletics, no Pass vision', !problems.length, problems.join('; ') || ST.skills.length + ' skills, ' + Object.keys(owner).length + ' ratings');

var drawOk = true;
var drawText = [];
POS.forEach(function (pos) {
  var w = ST.weights(pos);
  var total = Object.keys(w).reduce(function (s, k) { return s + w[k]; }, 0);
  var count = {};
  var rnd = EGE.rng('streak-draw:' + pos);
  var n = 20000;
  for (var i = 0; i < n; i += 1) { var k = ST.drawSkill(rnd, pos); count[k] = (count[k] || 0) + 1; }
  var usable = Object.keys(w).filter(function (k) { return w[k] > 0; });
  Object.keys(w).forEach(function (k) {
    var want = w[k] / total;
    var got = (count[k] || 0) / n;
    if (Math.abs(want - got) > 0.015 || (w[k] === 0 && count[k])) { drawOk = false; }
  });
  if (usable.length < 5) { drawOk = false; }
  drawText.push(pos + ': ' + usable.length + ' skills, top ' + usable.sort(function (a, b) { return w[b] - w[a]; }).slice(0, 2).join('/'));
});
check('Camps hand out skills a position uses (5+ per position, by importance)', drawOk, drawText.join('; '));

var haulOk = true;
var blazShare = [];
for (var score = 1; score <= 5; score += 1) {
  var rnd = EGE.rng('haul:' + score);
  var tiers = { hot: 0, flaming: 0, blazing: 0 };
  var total = 0;
  for (var i = 0; i < 3000; i += 1) {
    var h = ST.haul(score, rnd, POS[i % 5]);
    if (h.length !== score) { haulOk = false; }
    var keys = h.map(function (s) { return s.skill + s.tier; });
    if (keys.some(function (k, j) { return keys.indexOf(k) !== j; })) { haulOk = false; }
    h.forEach(function (s) { tiers[s.tier] += 1; total += 1; });
  }
  blazShare.push(tiers.blazing / total);
}
check('A camp\'s Hot Streaks score is how many you leave with, and a better score means more big ones',
  haulOk && blazShare.every(function (v, i) { return i === 0 || v > blazShare[i - 1]; }),
  'blazing share by score 1-5: ' + blazShare.map(function (v) { return Math.round(v * 100) + '%'; }).join(' '));

var r99 = {};
A.list.forEach(function (a) { r99[a.key] = 97; });
var applied = ST.apply(r99, ST.boosts([{ skill: 'three', tier: 'blazing' }, { skill: 'freethrow', tier: 'hot' }]));
var touched = Object.keys(applied).filter(function (k) { return applied[k] !== r99[k]; });
check('On the page a boost never shows past 99, and it touches only its skill\'s ratings',
  touched.every(function (k) { return applied[k] === 99 && (owner[k] === 'three' || owner[k] === 'freethrow'); }) && touched.length === 4,
  touched.join(', '));

/* --- 2. in the game engine ----------------------------------------------------------- */
console.log('\nIN THE GAME (' + M + ' high-school games per position and tier, paired seeds)');
var subjects = {};
POS.forEach(function (pos) {
  var p = EGE.league.makePlayer(EGE.rng('streak-subject:' + pos), { pos: pos, ovr: 57, age: 17 });
  p.id = 'me:' + pos;
  p.name = 'Me ' + pos;
  p.pos = pos;
  var games = [];
  for (var g = 0; g < M; g += 1) { games.push({ us: H.team('big', 'sc-us' + g, { with: [p] }), opp: H.team('big', 'sc-op' + g) }); }
  subjects[pos] = { p: p, games: games };
});
function run(pos, boosts) {
  var sub = subjects[pos];
  var s = { n: 0, z: 0, pts: 0, tpm: 0, tpa: 0, fgm: 0, fga: 0, ftm: 0, fta: 0, reb: 0, ast: 0, tov: 0, margin: 0 };
  for (var g = 0; g < M; g += 1) {
    var us = boosts ? H.withStreak(sub.games[g].us, sub.p.id, boosts) : sub.games[g].us;
    var res = G.play(us, sub.games[g].opp, { year: 1996, level: 'hs', seed: 'sc' + g });
    var b = res.box[0].filter(function (x) { return x.id === sub.p.id; })[0];
    var min = b.sec / 60;
    if (min < 1) { continue; }
    s.n += 1;
    s.z += X.gamePay({ phase: 'hs', ovr: sub.p.ovr, minutes: min, box: b }).z;
    ['pts', 'tpm', 'tpa', 'fgm', 'fga', 'ftm', 'fta', 'ast', 'tov'].forEach(function (k) { s[k] += b[k]; });
    s.reb += b.oreb + b.dreb;
    s.margin += res.score[0] - res.score[1];
  }
  return s;
}
function stat(s, key) {
  if (key === 'tp') { return 100 * s.tpm / Math.max(1, s.tpa); }
  if (key === 'fg') { return 100 * s.fgm / Math.max(1, s.fga); }
  if (key === 'ft') { return 100 * s.ftm / Math.max(1, s.fta); }
  return s[key] / s.n;
}
var base = {};
POS.forEach(function (pos) { base[pos] = run(pos, null); });
var measured = {};
ST.skills.forEach(function (sk) {
  var w = ST.weights;
  measured[sk.key] = {};
  ST.order.forEach(function (tier) {
    var tot = 0;
    var z = 0;
    var st = 0;
    POS.forEach(function (pos) {
      var weight = w(pos)[sk.key];
      if (!weight) { return; }
      var s = run(pos, ST.boosts([{ skill: sk.key, tier: tier }]));
      z += weight * (s.z / s.n - base[pos].z / base[pos].n);
      st += weight * (stat(s, sk.watch) - stat(base[pos], sk.watch));
      tot += weight;
    });
    measured[sk.key][tier] = { z: r3(z / tot), stat: r2(st / tot) };
  });
});
var dirOk = [];
ST.skills.forEach(function (sk) {
  var sign = sk.watch === 'tov' ? -1 : 1;
  var m = measured[sk.key];
  var ok = sign * m.blazing.stat > 0 && sign * m.flaming.stat > 0 && sign * (m.blazing.stat - m.hot.stat) > -0.05;
  dirOk.push(ok);
  console.log('         ' + (ok ? '' : '!! ') + sk.key + ' (' + ST.watch[sk.watch].label + '): ' + ST.order.map(function (t) {
    return t + ' ' + (m[t].stat > 0 ? '+' : '') + m[t].stat + ' (grade ' + (m[t].z > 0 ? '+' : '') + m[t].z + ')';
  }).join(', '));
});
check('Every skill\'s number moves the right way while it burns', dirOk.every(Boolean));
var avg = {};
ST.order.forEach(function (t) {
  avg[t] = ST.skills.reduce(function (s, sk) { return s + measured[sk.key][t].z; }, 0) / ST.skills.length;
});
check('The average game grade goes up, hot < flaming < blazing', avg.hot > 0 && avg.flaming > avg.hot && avg.blazing > avg.flaming,
  ST.order.map(function (t) { return t + ' +' + r3(avg[t]) + ' a game, +' + r2(avg[t] * T[t].games) + ' over the streak'; }).join('; '));

var table = ST.measured;
var drift = [];
if (table) {
  ST.skills.forEach(function (sk) {
    ST.order.forEach(function (t) {
      var was = table[sk.key] && table[sk.key][t];
      var now = measured[sk.key][t];
      if (!was) { drift.push(sk.key + ' ' + t + ' missing'); return; }
      /* paired games still leave some noise: 1.5 points of a percentage, 0.6 of a margin, 0.3 of a count */
      var floor = ST.watch[sk.watch].pct ? 1.5 : (sk.watch === 'margin' ? 0.6 : 0.3);
      if (Math.abs(was.stat - now.stat) > Math.max(floor, 0.5 * Math.abs(was.stat))) { drift.push(sk.key + ' ' + t + ' ' + was.stat + ' -> ' + now.stat); }
    });
  });
}
check('MEASURED in js/streaks.js (the help page) still matches the engine', table && !drift.length,
  !table ? 'no MEASURED table: run with --measure and paste it' : (drift.join('; ') || 'within noise'));
if (MEASURE) {
  var out = {};
  ST.skills.forEach(function (sk) {
    out[sk.key] = {};
    ST.order.forEach(function (t) { out[sk.key][t] = { stat: r1(measured[sk.key][t].stat), z: r2(measured[sk.key][t].z) }; });
  });
  console.log('\n  var MEASURED = ' + JSON.stringify(out).replace(/\},"/g, '},\n    "').replace(/^\{/, '{\n    ').replace(/\}\}$/, '}\n  }') + ';\n');
}

/* --- 3. in the data layer ------------------------------------------------------------ */
console.log('\nIN THE DATA LAYER (sample, Stogsdill at the Regional Skills Camp)');
(async function () {
  /* a save where Stogsdill signed up for Regional in the summer of 1996 */
  var summer = boot('hs-summer');
  summer.EGE.auth = { current: function () { return 'stogsdill'; } };
  var before = await summer.EGE.data.getStreaks('stogsdill');
  await summer.EGE.data.signUpCamp('stogsdill', 'regional');
  function camped() { return JSON.parse(JSON.stringify(summer.store)); }

  var a = boot('signing', camped());
  var D = a.EGE.data;
  var st = await D.getStreaks('stogsdill');
  var plainPlayer = await D.getPlayer('stogsdill');
  var tiersOf = function (list) { return ST.order.map(function (t) { return list.filter(function (s) { return s.tier === t; }).length; }).join('/'); };
  check('None before the camps; the camp hands them out when it ends (Regional: 2 hot, 2 flaming, 1 blazing)',
    before.owned.length === 0 && st.owned.length === 5 && tiersOf(st.owned) === '2/2/1' && st.owned.every(function (s) { return /Regional/.test(s.source); }),
    'before: ' + before.owned.length + '; after: ' + st.owned.map(function (s) { return s.label; }).join(', '));
  var blazing = st.owned.filter(function (s) { return s.tier === 'blazing'; })[0];
  var flaming = st.owned.filter(function (s) { return s.tier === 'flaming'; })[0];
  var hot = st.owned.filter(function (s) { return s.tier === 'hot'; })[0];
  var l1 = await D.lightStreak('stogsdill', blazing.id);
  var l2 = await D.lightStreak('stogsdill', flaming.id);
  var third = '';
  try { await D.lightStreak('stogsdill', hot.id); } catch (e) { third = e.message; }
  check('Lit before the senior year, a streak starts with the opener; a third can\'t burn with two',
    l1.from === 1 && l1.year === 1996 && l2.from === 1 && /Two streaks/.test(third), 'blazing from game ' + l1.from + ' of ' + l1.season + '; third: ' + third);

  var withS = boot('hs-senior', a.store);
  var noS = boot('hs-senior', camped());
  var p1 = await withS.EGE.data.getPlayer('stogsdill');
  var p0 = await noS.EGE.data.getPlayer('stogsdill');
  var covered = p1.schedule.map(function (g) { return !!(g.streaks && g.streaks.length); });
  var changed = p1.schedule.map(function (g, i) { return g.played && (g.score !== p0.schedule[i].score || g.pts !== p0.schedule[i].pts); });
  var outside = p1.schedule.every(function (g, i) { return covered[i] || !g.played || (g.score === p0.schedule[i].score && g.pts === p0.schedule[i].pts); });
  /* (a game can come out the same with it: a free-throw streak on a night he
     missed none) */
  check('It replays exactly the games it covers (the rest stay as they were)',
    covered.slice(0, T.blazing.games).every(Boolean) && !covered[T.blazing.games] && outside && changed.filter(Boolean).length >= T.blazing.games / 2,
    'covered ' + covered.map(function (c) { return c ? 'x' : '.'; }).join('') + ', changed ' + changed.map(function (c) { return c ? 'x' : '.'; }).join(''));
  check('The overall doesn\'t move', p1.ovr === p0.ovr && plainPlayer.ovr === (await boot('signing').EGE.data.getPlayer('stogsdill')).ovr, 'overall ' + p0.ovr + ' -> ' + p1.ovr);

  /* lit late: cut off at the end of the season */
  var late = boot('hs-senior', camped());
  var lst = await late.EGE.data.getStreaks('stogsdill');
  var b2 = lst.owned.filter(function (s) { return s.tier === 'blazing'; })[0];
  var lateLit = await late.EGE.data.lightStreak('stogsdill', b2.id);
  var after = boot('college-fr', late.store);
  var ast = await after.EGE.data.getStreaks('stogsdill');
  var done = ast.lit.filter(function (l) { return l.id === b2.id; })[0];
  check('A streak ends with the season (lit with ' + lst.next.left + ' games left, the rest are lost)',
    lateLit.cut && done && done.status === 'done' && done.played === lst.next.left && done.lost === T.blazing.games - lst.next.left,
    done ? 'played ' + done.played + ', lost ' + done.lost : 'not found');
  var col = '';
  try { await after.EGE.data.lightStreak('stogsdill', ast.owned[0].id); } catch (e) { col = e.message; }
  check('In college and the NBA they wait (high-school games only, for now)', !ast.canLight && /high-school/.test(col), ast.why);

  var same = boot('signing', camped());
  var sst = await same.EGE.data.getStreaks('stogsdill');
  await same.EGE.data.lightStreak('stogsdill', sst.owned[0].id);
  /* a second streak of the same skill: give him one and try */
  var saved = JSON.parse(same.store['ege.demo.v2']);
  saved.users.stogsdill.streaks.push({ id: 'twin', skill: sst.owned[0].skill, tier: 'blazing', source: 'Test' });
  same.store['ege.demo.v2'] = JSON.stringify(saved);
  var twin = '';
  try { await same.EGE.data.lightStreak('stogsdill', 'twin'); } catch (e) { twin = e.message; }
  check('Never two of the same skill at once', /still burning/.test(twin), twin);

  var hsA = JSON.parse(withS.store['ege.hs.v1'] || '{}');
  check('The replayed games are kept with the season (played once)', Object.keys(hsA).some(function (k) { return k.indexOf('|g1|') !== -1; }),
    Object.keys(hsA).filter(function (k) { return k.indexOf('|g') !== -1; }).length + ' replayed games stored');

  var pass = results.filter(Boolean).length;
  console.log('\n' + (pass === results.length ? 'All on target.' : (results.length - pass) + ' of ' + results.length + ' off target.') + ' (' + Math.round((Date.now() - started) / 1000) + ' s)');
  process.exitCode = pass === results.length ? 0 : 1;
}()).catch(function (e) { console.error(e); process.exitCode = 1; });
