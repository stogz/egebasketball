/* ==========================================================================
   EGE in the NBA: do the stars put up their real numbers?
     node tools/stats-check.js      (about 40 seconds)

   Plays six seasons of the league the sim is heading for (js/real.js), from
   1999-00 to 2016-17, everyone against everyone twice, and holds the leaders
   to the ones the real NBA had those years: the scoring champion, the best
   five in points, rebounds, assists and minutes, how many average 20. Players
   play by their real habits at that age (js/real-arcs.js) and by how long
   starters stayed on the floor then. Also that a lineup the admin sets is
   the one that starts.
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var FILES = ['js/config.js', 'js/rng.js', 'js/timeline.js', 'js/attributes.js', 'js/franchises.js', 'js/identities.js', 'js/lineup.js', 'js/economy.js',
  'js/management.js', 'js/league.js', 'js/schools.js', 'js/draft.js', 'js/real-data.js', 'js/real-arcs.js', 'js/real.js', 'js/sim-model.js', 'js/game.js'];
var sandbox = { window: {}, Math: Math, Date: Date, JSON: JSON };
vm.createContext(sandbox);
FILES.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f }); });
var EGE = sandbox.window.EGE;
var G = EGE.game;

/* the real seasons (FiveThirtyEight's data, players over 1,500 minutes):
   the best and the best five in points, rebounds and assists, the five who
   played most, how many scored 20 */
var REAL = {
  1999: [29.6, 27.1, 14.3, 12.6, 10, 9.2, 41, 20],
  2002: [31.4, 28.3, 16.2, 12.9, 8.9, 8.3, 41.8, 25],
  2005: [35.2, 31.1, 12.9, 12.1, 9.9, 8.9, 42, 25],
  2008: [30.8, 27.4, 13.7, 11.6, 11.6, 9.8, 39.5, 25],
  2012: [29.3, 27.2, 12.1, 11.7, 9.8, 8.6, 38.6, 11],
  2016: [31.1, 28.7, 14.3, 13.6, 10.8, 10, 37.3, 33]
};
var KEYS = ['pts1', 'pts5', 'reb1', 'reb5', 'ast1', 'ast5', 'min5', 'n20'];

var bad = 0;
function check(name, good, detail) {
  if (!good) { bad += 1; }
  console.log((good ? '  ok   ' : '  MISS ') + name + (detail === undefined ? '' : '  (' + detail + ')'));
}
function mean(xs) { return xs.reduce(function (s, x) { return s + x; }, 0) / xs.length; }

function season(year) {
  var teams = EGE.real.season(year, 0);
  var men = {};
  teams.forEach(function (h) {
    teams.forEach(function (a) {
      if (h === a) { return; }
      G.play(h, a, { year: year, seed: 'stats:' + year + h.id + a.id }).box.forEach(function (side) {
        side.forEach(function (b) {
          if (!b.sec) { return; }
          var m = men[b.id] = men[b.id] || { name: b.name, g: 0, sec: 0, pts: 0, reb: 0, ast: 0, hi: 0 };
          m.g += 1;
          m.sec += b.sec;
          m.pts += b.pts;
          m.reb += b.oreb + b.dreb;
          m.ast += b.ast;
          m.hi = Math.max(m.hi, b.pts);
        });
      });
    });
  });
  var list = Object.keys(men).map(function (id) { return men[id]; }).filter(function (m) { return m.g > 40 && m.sec / m.g > 900; });
  function top(key, n) {
    var v = list.map(function (m) { return (key === 'min' ? m.sec / 60 : m[key]) / m.g; }).sort(function (a, b) { return b - a; });
    return n === 1 ? v[0] : mean(v.slice(0, n));
  }
  var best = list.slice().sort(function (a, b) { return b.pts / b.g - a.pts / a.g; });
  return { name: best[0].name, second: best[1].name + ' ' + (best[1].pts / best[1].g).toFixed(1), hi: Math.max.apply(null, list.map(function (m) { return m.hi; })),
    row: [top('pts', 1), top('pts', 5), top('reb', 1), top('reb', 5), top('ast', 1), top('ast', 5), top('min', 5), list.filter(function (m) { return m.pts / m.g >= 20; }).length] };
}

var years = Object.keys(REAL).map(Number);
var sims = years.map(function (y) {
  var s = season(y);
  console.log('  ' + EGE.timeline.seasonLabel(y) + ': ' + s.name + ' ' + s.row[0].toFixed(1) + ', then ' + s.second + '; most in a game ' + s.hi);
  return s;
});
/* points, rebounds, assists and minutes: how far the average may be off */
var OFF = { pts1: 2, pts5: 1.5, reb1: 2, reb5: 1.5, ast1: 1.5, ast5: 1, min5: 1.8, n20: 7 };
var WHAT = { pts1: 'the scoring champion', pts5: 'the five best scorers', reb1: 'the best rebounder', reb5: 'the five best rebounders', ast1: 'the best passer', ast5: 'the five best passers',
  min5: 'the five who play most', n20: 'how many average 20' };
console.log('\nAgainst the real leaders');
KEYS.forEach(function (k, i) {
  var sim = mean(sims.map(function (s) { return s.row[i]; }));
  var real = mean(years.map(function (y) { return REAL[y][i]; }));
  check(WHAT[k], Math.abs(sim - real) <= OFF[k], sim.toFixed(1) + ', really ' + real.toFixed(1));
});
check('somebody averages 30 now and then', sims.some(function (s) { return s.row[0] >= 29.95; }) && sims.every(function (s) { return s.row[0] > 24 && s.row[0] < 38; }), sims.map(function (s) { return s.row[0].toFixed(1); }).join(' '));
check('and somebody scores 50', sims.filter(function (s) { return s.hi >= 50; }).length >= 2, sims.map(function (s) { return s.hi; }).join(' '));

console.log('\nStyles that change with age');
function habit(id, age, key) { return EGE.real.habitsAt(id, age)[key]; }
check('McGrady takes over the offense', habit('mcgratr01', 23, 'usg') > habit('mcgratr01', 18, 'usg') + 0.03);
check('Nash becomes the passer he was', habit('nashst01', 32, 'ast') > habit('nashst01', 23, 'ast') + 0.3);
check('Rodman rebounds like Rodman', habit('rodmade01', 36, 'drb') > 0.3 && habit('rodmade01', 36, 'usg') < 0);

var t = EGE.real.season(1997, 0)[0];
var five = G.rotation(t.roster).slice(3, 8).map(function (p) { return p.id; });
var r = G.play(Object.assign({}, t, { start: five }), EGE.real.season(1997, 0)[1], { year: 1997, seed: 'five' });
console.log('\nLineups');
check('the five the admin sets start', r.box[0].filter(function (b) { return b.starter; }).map(function (b) { return b.id; }).join() === five.join());
var gone = [five[0], 'nobody', five[2], five[3], five[4]];
check('somebody who left is replaced', G.rotation(t.roster, gone).slice(0, 5).every(function (p, i) { return p && (i === 1 || p.id === gone[i]); }) && G.rotation(t.roster, gone).length === t.roster.length);

console.log(bad ? '\n' + bad + ' missed.' : '\nAll good.');
process.exitCode = bad ? 1 : 0;
