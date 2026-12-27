/* ==========================================================================
   EGE in the NBA: the admin's high-school weeks
     node tools/week-check.js [--plays N (default 120)]

   - one game a school: teammates are in the same game with the same score,
     and when two of the six's schools meet it's one game seen from both
     sides; a re-roll of one of them plays that whole game again. The six
     picked six different schools, so this part moves Hatch to Vitel's
     Bloomington and Stogsdill to a made-up Normal Community entry that
     opens against it;
   - a booster stuck on a high-school game counts when the admin plays the
     week (data.admin.playWeek): the game says which booster it carried,
     lands at least in the booster's band (economy.boosters[kind].band) far
     more often than a game without one, never comes out worse than the
     game would have been, and the bigger booster lifts the night more;
   - games without a booster play exactly as before;
   - a booster put on or taken off after the week was played gets that game
     played again at publish, and only that game;
   - five a season counts this season's boosters only, played weeks keep
     theirs, and a peeled booster goes back in the bag.
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var args = process.argv.slice(2);
function arg(name, def) { var i = args.indexOf(name); return i === -1 ? def : args[i + 1]; }
var PLAYS = Number(arg('--plays', 120));

var FILES = ['js/config.js', 'js/rng.js', 'js/timeline.js', 'js/attributes.js', 'js/franchises.js', 'js/identities.js',
  'js/lineup.js', 'js/economy.js', 'js/management.js', 'js/league.js', 'js/schools.js', 'js/draft.js',
  'js/real-data.js', 'js/real.js', 'js/sim-model.js', 'js/game.js', 'js/season.js', 'js/highschool.js', 'js/class-1997.js', 'js/prospects.js', 'js/streaks.js', 'js/camps.js',
  'js/sample-data.js', 'js/data.js'];
function boot(preview) {
  var store = { 'ege.timeline.preview': preview };
  var localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; }
  };
  var sandbox = { window: { localStorage: localStorage }, Math: Math, Date: Date, JSON: JSON, Promise: Promise, console: console };
  vm.createContext(sandbox);
  FILES.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f }); });
  var EGE = sandbox.window.EGE;
  EGE.auth = { isAdmin: function () { return true; }, current: function () { return 'stogsdill'; } };
  EGE.discord = { post: function () { return Promise.resolve({ sent: true }); } };
  return { EGE: EGE, store: store };
}

var results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log('  ' + (ok ? 'ok  ' : 'MISS') + ' ' + name + (detail ? '\n         ' + detail : ''));
}
function pct(x) { return Math.round(x * 100) + '%'; }
function r2(x) { return Math.round(x * 100) / 100; }

/* the data layer answers with promises that settle at once in sample mode */
function now(p) {
  var out;
  var err;
  p.then(function (v) { out = v; }, function (e) { err = e; });
  return new Promise(function (resolve, reject) { setTimeout(function () { if (err) { reject(err); } else { resolve(out); } }, 0); });
}

(async function main() {
  var started = Date.now();
  var b = boot('hs-junior');
  var EGE = b.EGE;
  var data = EGE.data;
  var X = EGE.economy;
  var ws = await now(data.admin.weekStatus());
  var wk = ws.game;
  console.log('\nHIGH-SCHOOL WEEK ' + wk + ' (' + ws.dateLabel + ')');

  console.log('\nONE GAME A SCHOOL');
  var b1 = boot('hs-junior');
  b1.EGE.timeline.forceDate('1995-11-20');
  var own = await now(b1.EGE.data.admin.playWeek());
  check('The six as they are: six schools, six games', own.preview.lines.length === 6 &&
    own.preview.lines.map(function (l) { return l.school; }).filter(function (s, i, all) { return all.indexOf(s) === i; }).length === 6,
    own.preview.lines.map(function (l) { return l.school + ' ' + l.us + '-' + l.them + ' ' + l.opp; }).join(', '));
  await now(b1.EGE.data.admin.discardWeek());
  b1.EGE.schools.highSchools.normal = Object.assign({}, b1.EGE.schools.highSchools.undecided, { id: 'normal', undecided: false,
    name: 'Normal Community High School', short: 'Normal Community', city: 'Normal', state: 'IL', opponents: ['Bloomington', 'Danville'] });
  Object.assign(b1.EGE.schools.sixSchools, { stogsdill: 'normal', hatch: 'bloomington' });
  /* week 1: Normal Community (Stogsdill) hosts Bloomington (Hatch, Vitel) */
  var w1 = await now(b1.EGE.data.admin.playWeek());
  var L = {};
  w1.preview.lines.forEach(function (l) { L[l.id] = l; });
  check('Week 1 is the one the admin plays', w1.preview && w1.preview.n === 1, 'week ' + (w1.preview && w1.preview.n));
  check('Hatch and Vitel play the same game for Bloomington', L.hatch.us === L.vitel.us && L.hatch.them === L.vitel.them && L.hatch.won === L.vitel.won && L.hatch.home === L.vitel.home,
    'Hatch ' + L.hatch.us + '-' + L.hatch.them + ', Vitel ' + L.vitel.us + '-' + L.vitel.them);
  check('Normal Community vs Bloomington is one game, seen from both sides',
    L.stogsdill.us === L.hatch.them && L.stogsdill.them === L.hatch.us && L.stogsdill.home !== L.hatch.home && L.stogsdill.won !== L.hatch.won,
    'Stogsdill ' + (L.stogsdill.home ? 'vs ' : '@ ') + L.stogsdill.opp + ' ' + L.stogsdill.us + '-' + L.stogsdill.them + ', Hatch ' + (L.hatch.home ? 'vs ' : '@ ') + L.hatch.opp + ' ' + L.hatch.us + '-' + L.hatch.them);
  var again = await now(b1.EGE.data.admin.playWeek({ id: 'vitel' }));
  var A2 = {};
  again.preview.lines.forEach(function (l) { A2[l.id] = l; });
  check('Playing Vitel\'s game again plays the whole game again, and only it',
    A2.hatch.us === A2.vitel.us && A2.stogsdill.us === A2.vitel.them && JSON.stringify(A2.parr.box) === JSON.stringify(L.parr.box) && JSON.stringify(A2.clark.box) === JSON.stringify(L.clark.box) &&
    JSON.stringify(A2.stewart.box) === JSON.stringify(L.stewart.box));

  /* plain week first: the six's games with no booster anywhere (the sample
     save starts with a gold one on Stogsdill's week 9: back in the bag) */
  var sched = await now(data.getPlayer('stogsdill'));
  if (sched.schedule.filter(function (g) { return g.week === wk; })[0].booster) { await now(data.peelBooster('stogsdill', wk)); }
  var plain = await now(data.admin.playWeek());
  var plainLines = plain.preview.lines;
  check('Without boosters, no game carries one', plainLines.every(function (l) { return !l.booster; }));

  /* the bag: sample saves start with a holo, a gold and two silvers */
  await now(data.placeBooster('stogsdill', wk, 'holo'));
  var inv = await now(data.getInventory('stogsdill'));
  check('Putting one on takes it out of the bag', (inv.boosters.holo || 0) === 0, JSON.stringify(inv.boosters));
  var played = await now(data.admin.playWeek());
  var mine = played.preview.lines.filter(function (l) { return l.id === 'stogsdill'; })[0];
  check('The admin\'s week plays his game with the booster on it', mine && mine.booster === 'holo', mine && ('booster ' + mine.booster));

  /* how often each booster gets the night it asks for, against no booster.
     A re-roll plays every game again with a fresh seed. */
  var z = {};
  function zOf(l) {
    var min = l.box.sec / 60;
    if (min <= 0) { return null; }
    return X.gamePay({ phase: 'hs', ovr: l.ovr, minutes: min, box: l.box }).z;
  }
  async function sample(kind) {
    var out = { n: 0, hit: 0, zs: [], dnp: 0 };
    for (var i = 0; i < PLAYS; i += 1) {
      var r = await now(data.admin.playWeek({ reroll: true }));
      var l = r.preview.lines.filter(function (x) { return x.id === 'stogsdill'; })[0];
      var v = zOf(l);
      out.n += 1;
      if (v == null) { out.dnp += 1; continue; }
      out.zs.push(v);
      if (!kind || v >= X.boosters[kind].band[0]) { out.hit += 1; }
    }
    out.mean = out.zs.reduce(function (s, x) { return s + x; }, 0) / Math.max(1, out.zs.length);
    return out;
  }
  async function swap(kind) {
    var u = await now(data.getInventory('stogsdill'));
    var placed = await now(data.getPlayer('stogsdill'));
    var on = placed.schedule.filter(function (g) { return g.week === wk; })[0].booster;
    if (on) { await now(data.peelBooster('stogsdill', wk)); }
    if (kind) {
      if (!(u.boosters[kind] || (on === kind))) { await now(data.admin.update('stogsdill', { boosters: { [kind]: 1 } })); }
      await now(data.placeBooster('stogsdill', wk, kind));
    }
  }
  var none;
  await swap(null);
  none = await sample(null);
  var floors = {};
  Object.keys(X.boosters).forEach(function (k) { floors[k] = none.zs.filter(function (v) { return v >= X.boosters[k].band[0]; }).length / Math.max(1, none.zs.length); });
  console.log('         no booster: mean z ' + r2(none.mean) + ', DNP ' + none.dnp + ' of ' + none.n);
  var by = {};
  for (var k of ['silver', 'gold', 'holo']) {
    await swap(k);
    by[k] = await sample(k);
    console.log('         ' + k + ': at least its band ' + pct(by[k].hit / by[k].n) + ' (no booster: ' + pct(floors[k]) + '), mean z ' + r2(by[k].mean));
  }
  /* measured on the nights that miss, so it holds for a player who often
     gets there on his own */
  ['silver', 'gold', 'holo'].forEach(function (k2) {
    check(X.boosters[k2].name + ' gets its night at least 75% of the time, and misses it less than half as often as without',
      by[k2].hit / by[k2].n >= 0.75 && 1 - by[k2].hit / by[k2].n < (1 - floors[k2]) / 2,
      pct(by[k2].hit / by[k2].n) + ' vs ' + pct(floors[k2]));
  });
  check('Bigger boosters lift the night more (silver < gold < holo)', by.silver.mean < by.gold.mean && by.gold.mean < by.holo.mean,
    'mean z ' + r2(by.silver.mean) + ' < ' + r2(by.gold.mean) + ' < ' + r2(by.holo.mean));
  check('A booster never makes the night worse than no booster (mean z)', by.silver.mean >= none.mean, r2(by.silver.mean) + ' >= ' + r2(none.mean));

  /* a booster put on after the week was played */
  console.log('\nPUBLISHING');
  await swap(null);
  var pv = await now(data.admin.playWeek());
  var before = {};
  pv.preview.lines.forEach(function (l) { before[l.id] = JSON.stringify(l.box); });
  await now(data.admin.update('stogsdill', { boosters: { gold: 1 } }));
  await now(data.placeBooster('stogsdill', wk, 'gold'));
  var pub = await now(data.admin.publishWeek());
  check('A booster put on after the week was played gets that game played again', pub.replayed && pub.replayed.length === 1 && /Stogsdill/.test(pub.replayed[0]),
    JSON.stringify(pub.replayed));
  var kept = (JSON.parse(b.store['ege.week.v1'] || '{}')['hs:' + ws.year] || { games: {} }).games;
  var same = Object.keys(before).filter(function (id) { return id !== 'stogsdill'; })
    .every(function (id) { return kept[id] && JSON.stringify(kept[id][wk - 1].box) === before[id]; });
  check('...and only that game: the other five are the games the admin looked over', same);
  var post = (pub.post || []).join('\n');
  check('The Discord post says which booster', /Stogsdill[^\n]*2\.0x booster/.test(post), (post.split('\n').filter(function (l) { return /Stogsdill/.test(l); })[0] || '').slice(0, 160));

  /* the season's five, and played weeks */
  console.log('\nTHE BAG');
  var b2 = boot('hs-junior');
  var d2 = b2.EGE.data;
  var ws2 = await now(d2.admin.weekStatus());
  await now(d2.admin.update('parr', { boosters: { silver: 9 } }));
  var st = JSON.parse(b2.store['ege.demo.v2']);
  st.users.parr.placed = { '1994:3': 'gold', '1994:4': 'gold', '1994:5': 'gold', '1994:6': 'gold', '1994:7': 'gold' };
  b2.store['ege.demo.v2'] = JSON.stringify(st);
  var put = 0;
  for (var w = ws2.game; w < ws2.game + 6; w += 1) {
    try { await now(d2.placeBooster('parr', w, 'silver')); put += 1; } catch (e) { /* the limit */ }
  }
  check('Five a season, last season\'s don\'t count', put === b2.EGE.config.boosterLimit, put + ' placed');
  var early = null;
  try { await now(d2.placeBooster('parr', ws2.game - 1, 'silver')); } catch (e) { early = e.message; }
  check('A played week can\'t take one', !!early, early);
  var inv2 = await now(d2.getInventory('parr'));
  await now(d2.peelBooster('parr', ws2.game));
  var inv3 = await now(d2.getInventory('parr'));
  check('A peeled booster goes back in the bag', inv3.boosters.silver === inv2.boosters.silver + 1, inv2.boosters.silver + ' -> ' + inv3.boosters.silver);

  var bad = results.filter(function (x) { return !x; }).length;
  console.log('\n' + (results.length - bad) + ' of ' + results.length + ' checks passed (' + Math.round((Date.now() - started) / 1000) + 's).');
  process.exitCode = bad ? 1 : 0;
}()).catch(function (e) { console.error(e); process.exitCode = 1; });
