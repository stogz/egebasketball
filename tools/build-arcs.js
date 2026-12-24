/* ==========================================================================
   EGE in the NBA: how every real player really played, age by age
     node tools/build-arcs.js [data folder]      writes js/real-arcs.js

   js/real-data.js has each player's ratings the season he comes in. A
   career isn't one shape, though: Tracy McGrady came in as a defender off
   the bench and led the league in scoring five years later. This works out
   from the same real stats (tools/build-real.js), for each stretch of his
   career (about two seasons):

   habits   how he differs from what his ratings say (js/sim-model.js): his
            share of the offense, threes, free throws, shooting, passing,
            turnovers, rebounds, steals, blocks, and his minutes against
            what his place in the rotation would give him. A small sample is
            trusted less: a hot month from three isn't a habit.
   shape    his 45 ratings then (players who became at least a 74), so his
            skills grow into the ones he really had. How good he is overall
            still comes from js/real.js; only what he's good at moves.

   js/real.js reads it by age. Run it again after build-real.js or fit-sim.js.
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var args = process.argv.slice(2);
if (args[0]) { process.env.EGE_NBA_DATA = args[0]; }
var B = require('./build-real.js');
var OUT = path.join(__dirname, '..', 'js', 'real-arcs.js');

var sandbox = { window: { EGE: B.EGE }, Math: Math };
vm.createContext(sandbox);
['js/real-data.js', 'js/sim-model.js', 'js/game.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f });
});
var E = sandbox.window.EGE;
var D = E.realData;
var MODEL = E.simModel;
var G = E.game;

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

/* the habits, in order: what one step of the packed number is worth */
var STEPS = [['usg', 0.004], ['tpar', 0.08], ['ftr', 0.04], ['fg3', 0.002], ['fg2', 0.0025], ['ft', 0.005], ['ast', 0.08], ['tov', 0.03],
  ['orb', 0.05], ['drb', 0.03], ['stl', 0.04], ['blk', 0.08], ['min', 0.2]];
var STAT = { usg: 'USG%', ast: 'AST%', tov: 'TOV%', orb: 'ORB%', drb: 'DRB%', stl: 'STL%', blk: 'BLK%', tpar: '3PAr', ftr: 'FTAr' };
/* one character a number: 90 that need no escaping in JSON or HTML */
var CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%()*+,-./:;=?@[]^_`{|}~';
var MID = 44;
function digit(n) { return CHARS[clamp(Math.round(n), 0, CHARS.length - 1)]; }

/* --- minutes: against what his place in the rotation gets ------------------------------- */
(function () {
  Object.keys(B.seasons).map(Number).filter(function (y) { return y >= 1996; }).forEach(function (y) {
    var teams = {};
    B.seasons[y].forEach(function (a) { (teams[a.team] = teams[a.team] || []).push(a); });
    Object.keys(teams).forEach(function (t) {
      var roster = teams[t].sort(function (a, b) { return b.Min - a.Min; }).slice(0, 12).map(function (a) {
        var r = B.rated(a, a.ovr);
        var s = B.positionsOf(a.id).filter(function (q) { return q.year === y; })[0];
        return { a: a, ratings: r.ratings, ovr: r.ovr, pos: s.pos, pos2: s.pos2 };
      });
      var order = G.rotation(roster);
      var plan = G.usual(order, y);
      order.forEach(function (p, i) { p.a.minOver = p.a.mpg - plan[i]; });
    });
  });
}());

/* --- a stretch of seasons ----------------------------------------------------------------- */
function link(key, r, ovr) {
  var fit = MODEL.fits[key];
  return Object.keys(fit.w).reduce(function (s, k) { return s + fit.w[k] * ((k === 'ovr' ? ovr : r[k]) - 70); }, fit.a);
}
function attempts(a) {
  var ts = (a['TS%'] || 50) / 100;
  var fga = ((a['P/36'] || 0) / (2 * Math.max(ts, 0.3))) / (1 + 0.44 * (a.FTAr || 0) / 100) * a.Min / 36;
  var tpa = (a['3PAr'] || 0) / 100 * fga;
  return { fga2: fga - tpa, tpa: tpa, fta: (a.FTAr || 0) / 100 * fga };
}
function habitsOf(rows) {
  var min = rows.reduce(function (s, a) { return s + a.Min; }, 0);
  var out = {};
  var add = {};
  var n = { fg2: 0, fg3: 0, ft: 0 };
  rows.forEach(function (a) {
    var e = MODEL.era[clamp(a.year, 1997, 2018)];
    var r = B.rated(a, a.ovr);
    Object.keys(STAT).forEach(function (k) {
      if (a[STAT[k]] === null) { return; }
      var fit = MODEL.fits[k];
      var real = a[STAT[k]] / 100 / (fit.kind === 'ratio' ? e[fit.era] : 1);
      add[k] = (add[k] || 0) + a.Min * (real - link(k, r.ratings, r.ovr));
    });
    var at = attempts(a);
    [['fg2', '2P%', at.fga2], ['fg3', '3P%', at.tpa], ['ft', 'FT%', at.fta]].forEach(function (x) {
      if (a[x[1]] === null || !x[2]) { return; }
      n[x[0]] += x[2];
      add[x[0]] = (add[x[0]] || 0) + x[2] * (a[x[1]] / 100 - e[x[0]] - link(x[0], r.ratings, r.ovr));
    });
    add.min = (add.min || 0) + a.Min * a.minOver;
  });
  STEPS.forEach(function (s) {
    var k = s[0];
    if (k === 'fg2') { out[k] = (add[k] || 0) / (n.fg2 + 250); } else if (k === 'fg3') { out[k] = (add[k] || 0) / (n.fg3 + 350); } else if (k === 'ft') {
      out[k] = (add[k] || 0) / (n.ft + 150);
    } else { out[k] = (add[k] || 0) / (min + (k === 'min' ? 500 : 350)); }
  });
  return out;
}
function shapeOf(rows) {
  var min = rows.reduce(function (s, a) { return s + a.Min; }, 0);
  var sum = {};
  rows.forEach(function (a) { var r = B.rated(a, a.ovr).ratings; D.keys.forEach(function (k) { sum[k] = (sum[k] || 0) + r[k] * a.Min; }); });
  return D.keys.map(function (k) { return digit(sum[k] / min - 25); }).join('');
}

var potential = {};
Object.keys(D.league).forEach(function (t) { D.league[t].forEach(function (r) { potential[r[0]] = r[4]; }); });
D.free.forEach(function (r) { potential[r[0]] = r[4]; });
Object.keys(D.drafts).forEach(function (y) { D.drafts[y].forEach(function (r) { potential[r[0]] = r[4]; }); });

var arcs = {};
var count = { players: 0, stretches: 0, shapes: 0 };
Object.keys(D.players).forEach(function (id) {
  var rows = B.byPlayer[id].filter(function (a) { return a.year >= D.start && a.year <= 2018 && a.Min >= 150 && a['USG%'] !== null && a['P/36'] !== null; });
  if (!rows.length) { rows = B.byPlayer[id].filter(function (a) { return a.year < D.start && a.Min >= 150 && a['P/36'] !== null; }).slice(-2); }
  if (!rows.length) { return; }
  var groups = [];
  rows.forEach(function (a) {
    var g = groups[groups.length - 1];
    if (g && g.length < 2 && g[0].Min < 2600 && a.age - g[0].age <= 2) { g.push(a); } else { groups.push([a]); }
  });
  arcs[id] = groups.map(function (g, i) {
    var min = g.reduce(function (s, a) { return s + a.Min; }, 0);
    var age = g.reduce(function (s, a) { return s + a.age * a.Min; }, 0) / min;
    var h = habitsOf(g);
    var out = [Math.round(age * 10) / 10, STEPS.map(function (s) { return digit(MID + h[s[0]] / s[1]); }).join('')];
    count.stretches += 1;
    if (potential[id] >= 74 && (i % 2 === 0 || i === groups.length - 1)) {
      out.push(shapeOf(g.concat(groups[i + 1] && i % 2 === 0 ? groups[i + 1] : [])));
      count.shapes += 1;
    }
    return out;
  });
  count.players += 1;
});

var js = '/* ==========================================================================\n' +
  '   EGE in the NBA: how every real player played, age by age. GENERATED by\n' +
  '   tools/build-arcs.js; do not edit by hand, run it again.\n' +
  '   Stats: FiveThirtyEight NBA player advanced metrics (CC BY 4.0).\n' +
  '   arcs[id]: [[age, habits, shape (some stretches)], ...]\n' +
  '   habits: a character each, in the order of steps: [name, worth of one step],\n' +
  '           chars[mid] is what his ratings say. shape: his ratings - 25, a\n' +
  '           character each, in the order of EGE.realData.keys\n' +
  '   ========================================================================== */\n' +
  '(function () {\n  \'use strict\';\n  var EGE = window.EGE = window.EGE || {};\n  EGE.realArcs = ' +
  JSON.stringify({ chars: CHARS, mid: MID, steps: STEPS, arcs: arcs }) + ';\n}());\n';
fs.writeFileSync(OUT, js);
console.log('wrote js/real-arcs.js (' + Math.round(js.length / 1024) + ' KB): ' + JSON.stringify(count));
