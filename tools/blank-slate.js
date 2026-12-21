/* ==========================================================================
   EGE in the NBA: how much XP the blank slate needs
   node tools/blank-slate.js

   Live, every player starts with all 45 ratings at 25 (js/data.js,
   freshSave). Sam asked for enough XP to buy up to about a 50 overall. This
   buys points one at a time, always the one that moves the overall most per
   XP (Athletics can't be bought: training only), and prints what reaching
   50 costs at each position. js/data.js's BLANK.xp should sit just above the
   most expensive of them.
   ========================================================================== */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var sandbox = { window: {}, Math: Math, JSON: JSON, Date: Date, console: console };
vm.createContext(sandbox);
['js/config.js', 'js/rng.js', 'js/timeline.js', 'js/attributes.js', 'js/economy.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f });
});
var A = sandbox.window.EGE.attributes;
var X = sandbox.window.EGE.economy;
var TARGET = Number(process.argv[2]) || 50;

var worst = 0;
A.positions.forEach(function (pos) {
  var r = {};
  A.list.forEach(function (a) { r[a.key] = A.min; });
  var spent = 0;
  while (A.overall(r, pos) < TARGET) {
    var base = A.raw(r, pos);
    var best = null;
    A.list.forEach(function (a) {
      if (a.trainingOnly) { return; }
      var c = X.pointCost(r[a.key]);
      r[a.key] += 1;
      var gain = A.raw(r, pos) - base;
      r[a.key] -= 1;
      if (!best || gain / c > best.score) { best = { key: a.key, score: gain / c, cost: c }; }
    });
    spent += best.cost;
    r[best.key] += 1;
  }
  worst = Math.max(worst, spent);
  console.log(pos + ': ' + spent + ' XP to reach ' + TARGET);
});
console.log('Most expensive: ' + worst + ' XP');
