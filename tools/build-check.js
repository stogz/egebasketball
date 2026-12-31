#!/usr/bin/env node
/* ==========================================================================
   EGE in the NBA: are the builds balanced?
     node tools/build-check.js

   js/economy.js (BUILDS) prices skills by height. This checks
     1. Sam's rules (2026-12-27): guards pay less for shooting and much more
        for rebounding, hustle and interior defense; over 6'8" the three
        costs more and the mid-range doesn't;
     2. balance: the same XP, spent well, buys about the same overall at
        every height. Spent well: always the point that moves the overall
        the most per XP, at whichever position works out best. From the
        blank slate (all 25s) for high school, and from a balanced college
        or pro player for the levels after it (Athletics are trained, so
        they're set to the level);
     3. shape: the money goes furthest on the perimeter for a small player
        and inside for a tall one;
     4. the six (js/sample-data.js, js/schools.js) as they asked to be, and
        that the shop charges each of them the price for their own height.
   Exit code 1 if a check fails.
   ========================================================================== */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var sandbox = { window: {}, Math: Math };
vm.createContext(sandbox);
['js/rng.js', 'js/attributes.js', 'js/economy.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f });
});
var A = sandbox.window.EGE.attributes;
var X = sandbox.window.EGE.economy;

/* --try '{"three":[0.85,0.9,1,1.4,1.8]}' tries other factors without editing the file */
var TRY = process.argv.indexOf('--try');
if (TRY !== -1) {
  var t = JSON.parse(process.argv[TRY + 1]);
  X.builds.forEach(function (b) { if (t[b.key]) { b.factor = t[b.key]; } });
}

var HEIGHTS = [71, 73, 75, 76, 77, 78, 80, 81, 82, 84, 86];
function ft(h) { return Math.floor(h / 12) + '\'' + (h % 12) + '"'; }
var C = A.curve;

/* XP to take `start` to `target` at a position: { spent, r }. The
   standout-skill half of the overall only moves once a skill is in the best
   six, so single points can look worthless; steps of 1, 4 and 10 are tried.
   The raw score is kept as sums here (A.raw on every try takes minutes);
   the end is checked against A.raw. */
var SHARE = { 3: 0.45, 2: 0.38, 1: 0.17 };
/* what it costs to get from 25 to each rating at a factor */
var LADDERS = {};
function ladder(f) {
  if (!LADDERS[f]) {
    var t = {};
    t[A.min] = 0;
    for (var v = A.min; v < A.max; v += 1) { t[v + 1] = t[v] + X.pointCost(v, f); }
    LADDERS[f] = t;
  }
  return LADDERS[f];
}
function climb(start, target, pos, height) {
  var skills = A.list.filter(function (a) { return a.weight[pos]; }).map(function (a) {
    return { key: a.key, w: a.weight[pos], v: start[a.key], buy: !a.trainingOnly, cost: ladder(X.skillFactor(a.key, height)) };
  });
  var count = { 1: 0, 2: 0, 3: 0 };
  skills.forEach(function (k) { count[k.w] += 1; });
  var avg = skills.reduce(function (s, k) { return s + SHARE[k.w] * k.v / count[k.w]; }, 0);
  var key = skills.filter(function (k) { return k.w >= 2; });
  /* the best six with skill k at v (k null: as they are) */
  function best6(k, v) {
    var top = [0, 0, 0, 0, 0, 0];
    for (var i = 0; i < key.length; i += 1) {
      var x = key[i] === k ? v : key[i].v;
      for (var j = 0; j < 6; j += 1) { if (x > top[j]) { top.splice(j, 0, x); top.pop(); break; } }
    }
    return (top[0] + top[1] + top[2] + top[3] + top[4] + top[5]) / 6;
  }
  function curved(raw) { var over = Math.max(0, raw - C.knee); return raw + C.shift + C.bend * over * over; }
  var raw = C.avgShare * avg + (1 - C.avgShare) * best6(null, 0);
  var spent = 0;
  while (curved(raw) < target) {
    var now = curved(raw);
    var best = null;
    skills.forEach(function (k) {
      if (!k.buy) { return; }
      [1, 4, 10].forEach(function (n) {
        if (k.v + n > A.max) { return; }
        var cost = k.cost[k.v + n] - k.cost[k.v];
        var to = C.avgShare * (avg + SHARE[k.w] * n / count[k.w]) + (1 - C.avgShare) * (k.w >= 2 ? best6(k, k.v + n) : best6(null, 0));
        var rate = (curved(to) - now) / cost;
        if (!best || rate > best.rate) { best = { k: k, n: n, cost: cost, rate: rate, raw: to }; }
      });
    });
    if (!best) { return { spent: Infinity, r: start }; }
    spent += best.cost;
    best.k.v += best.n;
    avg += SHARE[best.k.w] * best.n / count[best.k.w];
    raw = best.raw;
  }
  var r = Object.assign({}, start);
  skills.forEach(function (k) { r[k.key] = k.v; });
  if (Math.abs(A.raw(r, pos) - raw) > 1e-6) { throw new Error('climb() and A.raw disagree at ' + pos); }
  return { spent: spent, r: r };
}
/* the cheapest position at a height */
function cheapest(start, target, height) {
  var out = null;
  var by = {};
  A.positions.forEach(function (pos) {
    var c = climb(start, target, pos, height);
    by[pos] = c.spent;
    if (!out || c.spent < out.spent) { out = { pos: pos, spent: c.spent, r: c.r }; }
  });
  out.by = by;
  return out;
}
function flat(skill, athletic) {
  var r = {};
  A.list.forEach(function (a) { r[a.key] = a.trainingOnly ? athletic : skill; });
  return r;
}

var failed = 0;
function check(name, ok, detail) {
  if (!ok) { failed += 1; }
  console.log((ok ? '  ok    ' : '  FAIL  ') + name + (detail ? '  (' + detail + ')' : ''));
}
function pad(s, n) { s = String(s); while (s.length < n) { s = ' ' + s; } return s; }

/* --- the price factors ---------------------------------------------------------- */
console.log('\nPRICE FACTORS\n' + pad('', 42) + HEIGHTS.map(function (h) { return pad(ft(h), 7); }).join(''));
X.builds.forEach(function (b) {
  console.log(b.label + pad('', 42 - b.label.length) + HEIGHTS.map(function (h) { return pad('x' + X.buildFactor(b, h).toFixed(2), 7); }).join(''));
});

/* --- what a level costs at each height -------------------------------------------- */
var LEVELS = [
  { name: 'Blank slate to a 50 (high school)', start: flat(25, 25), target: 50 },
  { name: 'Blank slate to a 60 (college)', start: flat(25, 25), target: 60 },
  { name: 'All 50s to a 73 (rookie)', start: flat(50, 65), target: 73 },
  { name: 'All 55s to an 85 (star)', start: flat(55, 75), target: 85 },
  { name: 'All 60s to a 92 (All-NBA)', start: flat(60, 80), target: 92 }
];
console.log('\nXP TO GET THERE, SPENT WELL, AT THE BEST POSITION\n' + pad('', 42) + HEIGHTS.map(function (h) { return pad(ft(h), 9); }).join(''));
var spreads = LEVELS.map(function (l) {
  var row = HEIGHTS.map(function (h) { return cheapest(l.start, l.target, h); });
  console.log(l.name + pad('', 42 - l.name.length) + row.map(function (c) { return pad(c.spent + ' ' + c.pos, 9); }).join(''));
  var v = row.map(function (c) { return c.spent; });
  var mean = v.reduce(function (s, x) { return s + x; }, 0) / v.length;
  return { name: l.name, max: Math.max.apply(null, v), spread: (Math.max.apply(null, v) - Math.min.apply(null, v)) / mean, row: row };
});
if (process.argv.indexOf('-v') !== -1) {
  LEVELS.forEach(function (l, i) {
    HEIGHTS.forEach(function (h, j) { console.log(l.name + ' ' + ft(h) + ' ' + JSON.stringify(spreads[i].row[j].by)); });
  });
}

/* --- checks -------------------------------------------------------------------------- */
console.log('\nSAM\'S RULES');
var f = X.skillFactor;
var guards = [71, 73, 75, 76, 77];
var bigs = [82, 84, 86];
var SHOOT = ['three', 'spot_up', 'off_screen', 'pull_up', 'step_back', 'transition', 'deep_mid', 'close_mid', 'free_throw'];
var DIRTY = ['oreb', 'dreb', 'hustle', 'rim', 'block'];
check('Guards (up to 6\'5") pay less for every shooting skill', guards.every(function (h) { return SHOOT.every(function (k) { return f(k, h) < 1; }); }));
check('...but never less than 80% of the standard price', guards.every(function (h) { return SHOOT.every(function (k) { return f(k, h) >= 0.8; }); }));
check('Guards pay at least half again for rebounding, hustle, rim protection and blocks', guards.every(function (h) { return DIRTY.every(function (k) { return f(k, h) >= 1.5; }); }));
check('The three costs more over 6\'8", and more the taller he is', f('three', 80) === 1 && f('three', 81) > 1 && f('three', 82) > f('three', 81) && f('three', 84) > f('three', 82), [80, 81, 82, 84].map(function (h) { return ft(h) + ' x' + f('three', h); }).join(', '));
check('The mid-range doesn\'t', bigs.every(function (h) { return f('deep_mid', h) <= 1 && f('close_mid', h) <= 1; }));
check('Bigs pay less inside than anyone', bigs.every(function (h) { return DIRTY.every(function (k) { return f(k, h) < 1; }); }));
check('No height yet: the standard price for everything', A.list.every(function (a) { return f(a.key, null) === 1 && X.pointCost(60, f(a.key, null)) === X.pointCost(60); }));
check('Nothing is free: a point always costs something', HEIGHTS.every(function (h) { return A.list.every(function (a) { return X.pointCost(25, f(a.key, h)) >= 5; }); }));

console.log('\nBALANCE');
spreads.forEach(function (s) { check(s.name + ' costs about the same at every height (within 10%)', s.spread <= 0.1, Math.round(s.spread * 1000) / 10 + '% from cheapest to dearest'); });
check('The 5,000 XP every player starts with reaches a 50 at any height', spreads[0].max <= 5000, 'dearest ' + spreads[0].max + ' XP');

console.log('\nSHAPE');
var small = spreads.map(function (s) { return s.row[1].pos; });
var tall = spreads.map(function (s) { return s.row[9].pos; });
check('A 6\'1" is worth most on the perimeter', small.every(function (p) { return p === 'PG' || p === 'SG' || p === 'SF'; }), small.join(' '));
check('A 7\'0" is worth most as a big', tall.every(function (p) { return p === 'C' || p === 'PF'; }), tall.join(' '));

/* --- the six ---------------------------------------------------------------------------- */
console.log('\nTHE SIX');
function boot(preview) {
  var store = { 'ege.timeline.preview': preview };
  var box = { window: { localStorage: {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; }
  } }, Math: Math, Date: Date, JSON: JSON, Promise: Promise, console: console };
  vm.createContext(box);
  ['js/config.js', 'js/rng.js', 'js/timeline.js', 'js/attributes.js', 'js/franchises.js', 'js/identities.js',
    'js/lineup.js', 'js/economy.js', 'js/management.js', 'js/league.js', 'js/schools.js', 'js/class-1997.js', 'js/draft.js',
    'js/real-data.js', 'js/real.js', 'js/sim-model.js', 'js/game.js', 'js/season.js', 'js/highschool.js', 'js/prospects.js', 'js/streaks.js', 'js/camps.js',
    'js/sample-data.js', 'js/data.js'].forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), box, { filename: f }); });
  return { EGE: box.window.EGE, store: store };
}
(async function () {
  var b = boot('hs-junior');
  var D = b.EGE.data;
  var SCH = b.EGE.schools;
  var want = { stogsdill: [84, 'Chicago, IL', 'IL'], stewart: [73, 'Willits, CA', 'CA'], parr: [80, 'Wilmington, NC', 'NC'], clark: [76, 'Santa Monica, CA', 'CA'],
    hatch: [82, 'Seattle, WA', 'WA'], vitel: [77, 'Bloomington, IL', 'IL'] };
  var list = await D.listPlayers();
  list.forEach(function (p) {
    var s = SCH.highSchoolOf(p.id);
    var w = want[p.id];
    check(p.name + ': ' + ft(p.nbaInches) + ' in the NBA, from ' + p.from + ', ' + s.name, p.nbaInches === w[0] && p.from === w[1] && s.state === w[2] && s.opponents.length === 16);
  });
  /* taller every season until the NBA, and never out of nowhere */
  var years = { 'hs-junior': 0, 'hs-senior': 1, 'college-fr': 2, 'rookie': 3 };
  var grown = {};
  for (var when of Object.keys(years)) {
    (await boot(when).EGE.data.listPlayers()).forEach(function (p) { (grown[p.id] = grown[p.id] || []).push(p.inches); });
  }
  list.forEach(function (p) {
    var g = grown[p.id];
    check(p.name + ' grows: ' + g.map(ft).join(', '), g[3] === p.nbaInches && g.every(function (x, i) { return !i || (x > g[i - 1] && x - g[i - 1] <= 3); }));
  });
  check('Everyone has picked a school', !list.some(function (p) { return SCH.highSchoolOf(p.id).undecided; }));
  check('Andrew goes to school with Tracy McGrady', b.EGE.class1997.players.some(function (r) { return r[0] === 'Tracy McGrady' && r[3] === SCH.highSchoolOf('parr').name; }));
  /* the same point for each of them */
  var wrong = [];
  for (var i = 0; i < list.length; i += 1) {
    for (var key of ['three', 'dreb', 'vision']) {
      var p = await D.getPlayer(list[i].id);
      var due = X.costFor(p.ratings[key], 1, X.skillFactor(key, p.nbaInches));
      var got = await D.buyPlan(p.id, { points: { [key]: 1 } });
      if (got.cost !== due) { wrong.push(p.last + ' ' + key + ' ' + got.cost + ', due ' + due); }
    }
  }
  check('The shop charges each of them the price for their own NBA height', !wrong.length, wrong.join('; '));
  var three = list.map(function (p) { return p.last + ' ' + X.pointCost(70, X.skillFactor('three', p.nbaInches)); });
  var reb = list.map(function (p) { return p.last + ' ' + X.pointCost(70, X.skillFactor('dreb', p.nbaInches)); });
  console.log('        a three-point point at 70: ' + three.join(', ') + '\n        a defensive-rebounding point at 70: ' + reb.join(', '));

  console.log('\n' + (failed ? failed + ' check(s) failed.' : 'All on target.'));
  process.exitCode = failed ? 1 : 0;
}()).catch(function (e) { console.error(e); process.exitCode = 1; });
