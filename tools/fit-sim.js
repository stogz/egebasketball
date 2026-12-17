/* ==========================================================================
   EGE in the NBA: fit the game sim to the real NBA
     node tools/fit-sim.js [data folder]      writes js/sim-model.js

   The game engine (js/game.js) turns a player's 45 ratings into what he
   does on the floor: how much of the offense runs through him, how often
   he shoots threes and gets to the line, how well he shoots, passes,
   rebounds, steals and blocks. Those links are fitted here on the real
   NBA, 1997-98 to 2003-04 (the early 2000s Sam asked for): every season of
   500+ minutes, rated exactly as tools/build-real.js rates it, against what
   that player really did that season (FiveThirtyEight's advanced metrics,
   CC BY 4.0).

   Each link is a weighted least-squares fit (by minutes) of one real rate
   on a handful of ratings that should drive it, every weight kept on the
   side it should be (buying a better three never lowers your 3P%). Rates
   are fitted against that season's league average, so the same player
   shoots more threes in 2016 than in 1998: js/sim-model.js also keeps the
   real league averages of every season 1997-98 to 2018-19.
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');

var args = process.argv.slice(2);
if (args[0]) { process.env.EGE_NBA_DATA = args[0]; }
var B = require('./build-real.js');
var A = B.A;
var OUT = path.join(__dirname, '..', 'js', 'sim-model.js');

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

/* --- the real league by season ------------------------------------------------------------
   538's per-36 numbers are per 36 minutes at 100 possessions a game, so
   league sums come out per 100 possessions. Pace is Basketball-Reference's
   league pace (possessions per 48 minutes), which 538 doesn't carry. */
var PACE = {
  1997: 90.3, 1998: 88.9, 1999: 93.1, 2000: 91.3, 2001: 90.7, 2002: 91.0, 2003: 90.1, 2004: 90.9, 2005: 90.5,
  2006: 91.9, 2007: 92.4, 2008: 91.7, 2009: 92.7, 2010: 92.1, 2011: 91.3, 2012: 92.0, 2013: 93.9, 2014: 93.9,
  2015: 95.8, 2016: 96.4, 2017: 97.3, 2018: 100.0
};
function leagueOf(year) {
  var rows = B.seasons[year];
  var t = { min: 0, pts: 0, fga: 0, fta: 0, tpa: 0, tpm: 0, ftm: 0, fga2: 0, fgm2: 0, ast: 0, tov: 0, reb: 0 };
  var pct = { 'ORB%': 0, 'DRB%': 0, 'STL%': 0, 'BLK%': 0, 'AST%': 0, 'TOV%': 0, 'USG%': 0 };
  var pw = 0;
  rows.forEach(function (a) {
    var m = a.Min || 0;
    if (!m) { return; }
    var p = (a['P/36'] || 0) * m / 36;
    var ts = (a['TS%'] || 0) / 100;
    var ftr = (a.FTAr || 0) / 100;
    var par = (a['3PAr'] || 0) / 100;
    var f = ts > 0 ? p / (2 * ts * (1 + 0.44 * ftr)) : 0;
    t.min += m; t.pts += p; t.fga += f; t.fta += ftr * f; t.tpa += par * f;
    t.tpm += par * f * (a['3P%'] || 0) / 100; t.ftm += ftr * f * (a['FT%'] || 0) / 100;
    t.fga2 += (1 - par) * f; t.fgm2 += (1 - par) * f * (a['2P%'] || 0) / 100;
    t.ast += (a['A/36'] || 0) * m / 36; t.tov += (a['TO/36'] || 0) * m / 36; t.reb += (a['R/36'] || 0) * m / 36;
    if (m >= 300) {
      Object.keys(pct).forEach(function (k) { pct[k] += (a[k] || 0) * m; });
      pw += m;
    }
  });
  var g = t.min / 240;
  var r3 = function (x) { return Math.round(x * 1000) / 1000; };
  var r1 = function (x) { return Math.round(x * 10) / 10; };
  return {
    pace: PACE[year], pts: r1(t.pts / g), fga: r1(t.fga / g), tpar: r3(t.tpa / t.fga), fg3: r3(t.tpm / t.tpa),
    fg2: r3(t.fgm2 / t.fga2), ftr: r3(t.fta / t.fga), ft: r3(t.ftm / t.fta), ast: r1(t.ast / g), tov: r1(t.tov / g), reb: r1(t.reb / g),
    orb: r3(pct['ORB%'] / pw / 100), drb: r3(pct['DRB%'] / pw / 100), stl: r3(pct['STL%'] / pw / 100), blk: r3(pct['BLK%'] / pw / 100),
    astp: r3(pct['AST%'] / pw / 100), tovp: r3(pct['TOV%'] / pw / 100)
  };
}
var ERA = {};
for (var y = 1997; y <= 2018; y += 1) { ERA[y] = leagueOf(y); }

/* --- the links: which ratings drive which real rate ----------------------------------------
   sign: +1 the rate goes up with the rating, -1 down. `kind`: how the rate
   moves with the era: 'ratio' (against the season's league average) or
   'diff' (a percentage, points above or below the league's), 'raw' (as is). */
var LINKS = {
  usg:  { stat: 'USG%', scale: 0.01, kind: 'raw', feats: { ovr: 1, iso: 1, pull_up: 1, step_back: 1, post_moves: 1, driving: 1, first_step: 1, handle: 1 } },
  tpar: { stat: '3PAr', scale: 0.01, kind: 'ratio', era: 'tpar', feats: { three: 1, spot_up: 1, off_screen: 1, navigation: 1, post: -1, stand_dunk: -1, oreb: -1 } },
  ftr:  { stat: 'FTAr', scale: 0.01, kind: 'ratio', era: 'ftr', feats: { driving: 1, first_step: 1, strength: 1, post_moves: 1, drive_dunk: 1, three: -1 } },
  fg3:  { stat: 'f3', scale: 1, kind: 'diff', era: 'fg3', feats: { three: 1, spot_up: 1, shot_iq: 1 } },
  fg2:  { stat: '2P%', scale: 0.01, kind: 'diff', era: 'fg2', feats: { layup: 1, close_mid: 1, stand_dunk: 1, post_moves: 1, shot_iq: 1, drive_dunk: 1 } },
  ft:   { stat: 'ftp', scale: 1, kind: 'diff', era: 'ft', feats: { free_throw: 1 } },
  ast:  { stat: 'AST%', scale: 0.01, kind: 'ratio', era: 'astp', feats: { vision: 1, pass: 1, floor_general: 1, lob_pass: 1, handle: 1 } },
  tov:  { stat: 'TOV%', scale: 0.01, kind: 'ratio', era: 'tovp', feats: { security: -1, handle: -1, vision: 1, post_moves: 1 } },
  orb:  { stat: 'ORB%', scale: 0.01, kind: 'ratio', era: 'orb', feats: { oreb: 1, vertical: 1, strength: 1, hustle: 1, three: -1 } },
  drb:  { stat: 'DRB%', scale: 0.01, kind: 'ratio', era: 'drb', feats: { dreb: 1, strength: 1, vertical: 1, hustle: 1 } },
  stl:  { stat: 'STL%', scale: 0.01, kind: 'ratio', era: 'stl', feats: { steal: 1, deflect: 1, poa: 1, speed: 1 } },
  blk:  { stat: 'BLK%', scale: 0.01, kind: 'ratio', era: 'blk', feats: { block: 1, rim: 1, vertical: 1, help: 1 } }
};

/* the player-seasons to fit on: 1997-98 to 2003-04, 500+ minutes */
var SAMPLE = [];
for (var yr = 1997; yr <= 2003; yr += 1) {
  B.seasons[yr].forEach(function (a) {
    if (a.Min < 500 || !a.ovr) { return; }
    var rr = B.rated(a, a.ovr);
    var r = Object.assign({ ovr: rr.ovr }, rr.ratings);
    /* shooting percentages regressed by attempts, as the ratings are */
    var ts = (a['TS%'] || 50) / 100;
    var fga = ((a['P/36'] || 0) / (2 * Math.max(ts, 0.3))) / (1 + 0.44 * (a.FTAr || 0) / 100) * a.Min / 36;
    var tpa = (a['3PAr'] || 0) / 100 * fga;
    var fta = (a.FTAr || 0) / 100 * fga;
    var lg = ERA[yr];
    a.f3 = ((a['3P%'] || 0) / 100 * tpa + lg.fg3 * 60) / (tpa + 60);
    a.ftp = ((a['FT%'] || 0) / 100 * fta + lg.ft * 40) / (fta + 40);
    SAMPLE.push({ a: a, r: r, y: yr, w: a.Min, tpa: tpa });
  });
}

/* weighted least squares with every weight held to its sign (a few rounds
   of dropping a feature that comes out on the wrong side) */
function solve(X, yv, w) {
  var k = X[0].length;
  var XtX = [];
  var Xty = [];
  for (var i = 0; i < k; i += 1) { XtX.push(new Array(k).fill(0)); Xty.push(0); }
  X.forEach(function (row, n) {
    for (var i2 = 0; i2 < k; i2 += 1) {
      Xty[i2] += w[n] * row[i2] * yv[n];
      for (var j = 0; j < k; j += 1) { XtX[i2][j] += w[n] * row[i2] * row[j]; }
    }
  });
  for (var d = 1; d < k; d += 1) { XtX[d][d] += 1e-6 * XtX[0][0]; }
  /* Gaussian elimination */
  var M2 = XtX.map(function (row, i3) { return row.concat([Xty[i3]]); });
  for (var c = 0; c < k; c += 1) {
    var piv = c;
    for (var r2 = c + 1; r2 < k; r2 += 1) { if (Math.abs(M2[r2][c]) > Math.abs(M2[piv][c])) { piv = r2; } }
    var tmp = M2[c]; M2[c] = M2[piv]; M2[piv] = tmp;
    for (var r3 = 0; r3 < k; r3 += 1) {
      if (r3 === c) { continue; }
      var f = M2[r3][c] / M2[c][c];
      for (var c2 = c; c2 <= k; c2 += 1) { M2[r3][c2] -= f * M2[c][c2]; }
    }
  }
  return M2.map(function (row, i4) { return row[k] / row[i4]; });
}

function target(s, link) {
  var v = link.stat === 'f3' || link.stat === 'ftp' ? s.a[link.stat] : (s.a[link.stat] || 0) * link.scale;
  if (link.kind === 'ratio') { return v / ERA[s.y][link.era]; }
  if (link.kind === 'diff') { return v - ERA[s.y][link.era]; }
  return v;
}
function weightOf(s, link) {
  /* a three-point percentage means little on a handful of threes */
  if (link.stat === 'f3') { return s.tpa; }
  return s.w;
}

var FITS = {};
var REPORT = [];
Object.keys(LINKS).forEach(function (key) {
  var link = LINKS[key];
  var feats = Object.keys(link.feats);
  for (var round = 0; round < 8; round += 1) {
    var X = SAMPLE.map(function (s) { return [1].concat(feats.map(function (f) { return (s.r[f] - 70) / 10; })); });
    var yv = SAMPLE.map(function (s) { return target(s, link); });
    var w = SAMPLE.map(function (s) { return weightOf(s, link); });
    var beta = solve(X, yv, w);
    var wrong = feats.filter(function (f, i) { return beta[i + 1] * link.feats[f] < 0; });
    if (!wrong.length || round === 7) {
      var fit = { a: beta[0], w: {} };
      feats.forEach(function (f, i) { fit.w[f] = Math.round(beta[i + 1] / 10 * 1e6) / 1e6; });
      fit.a = Math.round(fit.a * 1e5) / 1e5;
      fit.kind = link.kind;
      if (link.era) { fit.era = link.era; }
      FITS[key] = fit;
      /* how well it fits: correlation, weighted */
      var pred = X.map(function (row) { return row.reduce(function (s2, v, i) { return s2 + v * beta[i]; }, 0); });
      var sw = 0, mx = 0, my = 0;
      w.forEach(function (wi, n) { sw += wi; mx += wi * pred[n]; my += wi * yv[n]; });
      mx /= sw; my /= sw;
      var sxy = 0, sxx = 0, syy = 0;
      w.forEach(function (wi, n) { sxy += wi * (pred[n] - mx) * (yv[n] - my); sxx += wi * (pred[n] - mx) * (pred[n] - mx); syy += wi * (yv[n] - my) * (yv[n] - my); });
      REPORT.push(key + ' r=' + (sxy / Math.sqrt(sxx * syy)).toFixed(2) + ' (' + feats.join(' ') + ')');
      break;
    }
    /* drop the most wrong-signed feature and fit again */
    var worst = wrong.sort(function (x, z) { return Math.abs(beta[feats.indexOf(z) + 1]) - Math.abs(beta[feats.indexOf(x) + 1]); })[0];
    feats = feats.filter(function (f) { return f !== worst; });
  }
});

console.log(SAMPLE.length + ' player-seasons, 1997-98 to 2003-04');
REPORT.forEach(function (l) { console.log('  ' + l); });
console.log('1997-98 league per 100: ' + JSON.stringify(ERA[1997]));
console.log('2018-19 league per 100: ' + JSON.stringify(ERA[2018]));

var js = '/* ==========================================================================\n' +
  '   EGE in the NBA: the game sim\'s model. GENERATED by tools/fit-sim.js; do\n' +
  '   not edit by hand, run `node tools/fit-sim.js` again.\n' +
  '   era[year]: the real league that season, per 100 possessions (pts, fga,\n' +
  '              ast, tov, reb), shares and percentages (tpar = 3PA/FGA, ftr =\n' +
  '              FTA/FGA, fg2, fg3, ft, orb/drb/stl/blk/astp/tovp rates) and\n' +
  '              pace. From FiveThirtyEight (CC BY 4.0) and Basketball-Reference.\n' +
  '   fits[key]: { a, w: { rating: weight }, kind, era }: the rate is\n' +
  '              a + sum(w * (rating - 70)), against the league average\n' +
  '              (kind ratio: times it, diff: plus it, raw: as is).\n' +
  '   ========================================================================== */\n' +
  '(function () {\n  \'use strict\';\n  var EGE = window.EGE = window.EGE || {};\n  EGE.simModel = ' +
  JSON.stringify({ era: ERA, fits: FITS }) + ';\n}());\n';
fs.writeFileSync(OUT, js);
console.log('wrote ' + path.relative(path.join(__dirname, '..'), OUT) + ' (' + Math.round(js.length / 1024) + ' KB)');
