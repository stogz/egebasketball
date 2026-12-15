#!/usr/bin/env node
/* ==========================================================================
   EGE in the NBA: overall calibration
     node tools/calibrate.js         print the ladder check
     node tools/calibrate.js --fit   search for better curve constants

   It builds test players at each rung of Sam's ladder (high-school varsity
   50, D-I average 60 ... generational 99) at every position, plus a few
   hand-made reference seasons, and checks that js/attributes.js gives them
   the overall they should have. Exit code 1 if any check is off by more
   than its tolerance, so it doubles as a test.

   A test player is built from four numbers: his core skills (importance 3
   at his position), relevant skills (2), minor skills (1) and the rest (0),
   plus seeded noise of up to 5 either way; each
   rung is judged on the average of six of them. Those numbers follow Sam's scale: an All-Star
   is "known for" his core skills (90s) and has key skills (80s) around them.
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

function load(files) {
  var sandbox = { window: {}, Math: Math };
  vm.createContext(sandbox);
  files.forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f });
  });
  return sandbox.window.EGE;
}

var EGE = load(['js/rng.js', 'js/attributes.js']);
var A = EGE.attributes;

/* [label, core, relevant, minor, rest, target overall, tolerance] */
var RUNGS = [
  ['High-school varsity', 62, 52, 44, 36, 50, 2],
  ['D-I average', 72, 61, 52, 43, 60, 2],
  ['D-I star', 81, 70, 60, 49, 72, 2],
  ['Average NBA rookie', 82, 71, 61, 50, 73, 2],
  ['Quality starter', 87, 77, 66, 54, 80, 2],
  ['Fringe All-Star', 90, 81, 70, 58, 88, 2],
  ['All-Star', 92, 83, 72, 60, 90, 2],
  ['All-NBA', 93, 85, 75, 62, 93, 2],
  ['MVP caliber', 95, 87, 78, 64, 96, 2],
  ['Generational', 97, 90, 82, 68, 99, 1]
];

function build(pos, core, relevant, minor, rest, seed) {
  var rnd = EGE.rng(seed);
  var r = {};
  A.list.forEach(function (a) {
    var w = a.weight[pos];
    var base = w === 3 ? core : (w === 2 ? relevant : (w === 1 ? minor : rest));
    r[a.key] = A.clamp(base + Math.round(rnd() * 10 - 5));
  });
  return r;
}

/* hand-made reference seasons: name, position, target, tolerance, ratings */
function ref(name, pos, target, tol, base, over) {
  var r = {};
  A.list.forEach(function (a) { r[a.key] = base; });
  Object.keys(over).forEach(function (k) {
    if (!(k in A.byKey)) { throw new Error('unknown attribute ' + k + ' in ' + name); }
    r[k] = over[k];
  });
  return { name: name, pos: pos, target: target, tol: tol, ratings: r };
}

var REFS = [
  ref('LeBron-2013 type', 'SF', 99, 2, 80, {
    driving: 98, drive_dunk: 98, layup: 95, first_step: 95, strength: 96, speed: 93, accel: 92, vertical: 90,
    vision: 96, pass: 95, floor_general: 93, handle: 88, security: 84, lob_pass: 92, transition: 94,
    spot_up: 88, three: 86, pull_up: 86, step_back: 72, iso: 94, deep_mid: 86, close_mid: 90, post: 88,
    post_moves: 88, free_throw: 76, poa: 90, wing: 95, help: 93, rim: 74, block: 74, steal: 88, deflect: 88,
    dreb: 84, oreb: 66, hustle: 90, euro: 82, hop_step: 86, reverse: 86, floater: 70, stand_dunk: 84,
    lob_finish: 94, navigation: 84, screen_iq: 82, shot_iq: 96, off_screen: 74 }),
  ref('Jordan-1996 type', 'SG', 99, 2, 80, {
    pull_up: 99, iso: 99, deep_mid: 99, close_mid: 97, post: 95, step_back: 92, spot_up: 90, three: 80,
    off_screen: 90, transition: 92, free_throw: 86, poa: 96, wing: 95, steal: 94, deflect: 94, help: 86,
    first_step: 96, speed: 92, accel: 93, vertical: 94, strength: 82, driving: 96, layup: 97, reverse: 95,
    hop_step: 90, drive_dunk: 96, euro: 80, floater: 82, handle: 90, security: 88, pass: 84, vision: 82,
    shot_iq: 97, navigation: 90, post_moves: 92, dreb: 75, hustle: 90, block: 62, rim: 60 }),
  ref('Shaq-2000 type', 'C', 99, 2, 62, {
    post_moves: 99, stand_dunk: 99, strength: 99, post: 95, oreb: 96, dreb: 92, rim: 94, block: 90, help: 88,
    lob_finish: 97, layup: 95, close_mid: 76, screen_iq: 90, hustle: 88, vertical: 84, drive_dunk: 92,
    vision: 80, pass: 80, shot_iq: 92, free_throw: 45, deep_mid: 50, three: 30, spot_up: 40, security: 76,
    hop_step: 80, reverse: 82, accel: 72 }),
  ref('Bowen-type 3-and-D wing', 'SF', 75, 3, 50, {
    three: 90, spot_up: 89, wing: 96, poa: 93, help: 86, steal: 76, deflect: 82, strength: 74, speed: 76,
    accel: 76, hustle: 88, dreb: 62, shot_iq: 80, navigation: 74, free_throw: 58, layup: 62, iso: 40,
    pull_up: 48, handle: 55, pass: 58, vision: 55 }),
  ref('Rodman-type rebounder', 'PF', 78, 3, 45, {
    dreb: 99, oreb: 99, hustle: 99, help: 92, wing: 88, poa: 80, rim: 80, block: 66, strength: 86, vertical: 85,
    deflect: 84, steal: 70, screen_iq: 82, pass: 70, vision: 70, layup: 70, lob_finish: 72, post: 40,
    post_moves: 42, free_throw: 50, three: 35, spot_up: 38 })
];

/* importance shares to try when fitting: [minor, relevant, core] */
var TIERS = [[0.17, 0.38, 0.45], [0.12, 0.38, 0.5], [0.1, 0.4, 0.5], [0.1, 0.35, 0.55]].map(function (t) {
  return { 1: t[0], 2: t[1], 3: t[2] };
});

/* every test case with its raw score at each position, worked out once */
var CASES = [];
var SAMPLES = 6;        /* test players per rung and position; the check uses their average */
RUNGS.forEach(function (g) {
  A.positions.forEach(function (pos) {
    for (var i = 0; i < SAMPLES; i += 1) {
      var r = build(pos, g[1], g[2], g[3], g[4], g[0] + pos + i);
      CASES.push({ name: g[0], pos: pos, target: g[5], tol: g[6], ratings: r, only: pos, weight: 1 / SAMPLES, group: g[0] + pos });
    }
  });
});
REFS.forEach(function (x) {
  CASES.push({ name: x.name, pos: x.pos, target: x.target, tol: x.tol, ratings: x.ratings, only: null, weight: 4 });
});
CASES.forEach(function (c) {
  var where = c.only ? [c.only] : A.positions;
  c.raws = where.map(function (pos) { return A.raw(c.ratings, pos); });
  c.parts = {};
  TIERS.forEach(function (t, ti) {
    [6, 8].forEach(function (n) {
      c.parts[ti + ':' + n] = where.map(function (pos) { return A.rawParts(c.ratings, pos, n, t); });
    });
  });
});

/* test players are judged at their own position, reference seasons at their best */
function check(curveFn, share, key) {
  var rows = [];
  var err = 0;
  var groups = {};
  CASES.forEach(function (c) {
    var raws = share ? c.parts[key].map(function (p) { return share * p.avg + (1 - share) * p.best; }) : c.raws;
    var ovr = Math.max.apply(null, raws.map(curveFn));
    err += c.weight * Math.pow(ovr - c.target, 2);
    var id = c.group || c.name;
    if (!groups[id]) {
      groups[id] = { name: c.name, pos: c.pos, target: c.target, tol: c.tol, sum: 0, n: 0 };
      rows.push(groups[id]);
    }
    groups[id].sum += ovr;
    groups[id].n += 1;
  });
  rows.forEach(function (x) { x.ovr = Math.round(x.sum / x.n); });
  return { rows: rows, err: err };
}

if (process.argv.indexOf('--fit') !== -1) {
  var best = null;
  var shares = process.env.SHARE ? [Number(process.env.SHARE)] : [0.45, 0.5, 0.55];
  var tops = process.env.TOP ? [Number(process.env.TOP)] : [6, 8];
  shares.forEach(function (share) {
    TIERS.forEach(function (tier, ti) {
      tops.forEach(function (top) {
        for (var shift = -10; shift <= 2.001; shift += 0.2) {
          for (var knee = 55; knee <= 78; knee += 1) {
            for (var bend = 0; bend <= 0.03001; bend += 0.001) {
              /* no 99 cap while fitting, so overshooting a 99 still counts as a miss */
              var res = check(function (raw) {
                var o = Math.max(0, raw - knee);
                return Math.round(raw + shift + bend * o * o);
              }, share, ti + ':' + top);
              if (!best || res.err < best.err) { best = { err: res.err, share: share, tiers: tier, top: top, shift: shift, knee: knee, bend: bend }; }
            }
          }
        }
      });
    });
  });
  console.log('best: avg share %s  tiers %j  top skills %s  shift %s  knee %s  bend %s  (squared error %s)',
    best.share, best.tiers, best.top, best.shift.toFixed(1), best.knee, best.bend.toFixed(4), best.err.toFixed(0));
  process.exit(0);
}

var result = check(function (raw) {
  var o = Math.max(0, raw - A.curve.knee);
  return A.clamp(raw + A.curve.shift + A.curve.bend * o * o);
});
var bad = 0;
var last = '';
console.log('curve: shift %s, knee %s, bend %s\n', A.curve.shift, A.curve.knee, A.curve.bend);
console.log('%s %s %s %s  %s', 'TEST PLAYER'.padEnd(26), 'POS'.padEnd(3), 'WANT', 'GOT', '');
result.rows.forEach(function (x) {
  var off = Math.abs(x.ovr - x.target) > x.tol;
  if (off) { bad += 1; }
  console.log('%s %s %s %s  %s', (x.name === last ? '' : x.name).padEnd(26), x.pos.padEnd(3), String(x.target).padStart(4),
    String(x.ovr).padStart(3), off ? '<-- off by ' + (x.ovr - x.target) : A.level(x.ovr).label);
  last = x.name;
});
console.log(bad ? '\n' + bad + ' off target' : '\nall on target');
process.exit(bad ? 1 : 0);
