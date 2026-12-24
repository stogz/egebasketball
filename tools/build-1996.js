/* ==========================================================================
   EGE in the NBA: build the real 1996-97 season, the one before the sim
     node tools/build-1996.js [data folder]        writes js/season-1996.js

   Sources (the data folder, default /mnt/project-files/nba-data/):
     1996-97.csv         every player's 1996-97 with each team, regular
                         season (RS) and playoffs (PO): games, starts,
                         minutes, box-score totals, plus-minus. From
                         basketball-reference.com where `exact` is 1 (every
                         playoff line, the 154 top scorers' seasons). The
                         rest from landofbasketball.com's (Portland:
                         basketball-reference.com's) per-game figures times
                         games, with the shooting solved to fit the
                         percentages and FiveThirtyEight's rates: checked on
                         the 154, never more than 3 off over the season.
                         gs is basketball-reference.com's for everyone (every
                         team's add up to 410). pm is the
                         team's points per 100 possessions with him on court
                         times his possessions, empty where that's unknown.
     538-historical.csv, PlayerIndex.csv   the overalls and the nba.com ids,
                         by tools/build-real.js

   The records and the order of finish are in js/franchises.js (finish1996).
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var DIR = process.argv[2] || '/mnt/project-files/nba-data/';
var OUT = path.join(__dirname, '..', 'js', 'season-1996.js');
process.env.EGE_NBA_DATA = DIR;
var B = require('./build-real.js');

/* bbref team ids -> franchise ids */
var TEAM = { ATL: 'atl', BOS: 'bos', CHH: 'nop', CHI: 'chi', CLE: 'cle', DAL: 'dal', DEN: 'den', DET: 'det', GSW: 'gsw', HOU: 'hou',
  IND: 'ind', LAC: 'lac', LAL: 'lal', MIA: 'mia', MIL: 'mil', MIN: 'min', NJN: 'bkn', NYK: 'nyk', ORL: 'orl', PHI: 'phi', PHO: 'phx',
  POR: 'por', SAC: 'sac', SAS: 'sas', SEA: 'okc', TOR: 'tor', UTA: 'uta', VAN: 'mem', WSB: 'was' };

/* points scored and allowed per 100 possessions
   (basketball-reference.com/leagues/NBA_1997_ratings.html) */
var RATING = { chi: [114.28, 102.42], uta: [113.70, 104.10], okc: [111.13, 102.88], mia: [106.83, 100.60], det: [110.61, 104.52],
  atl: [108.52, 102.46], hou: [108.66, 103.94], por: [107.89, 103.37], lal: [108.24, 103.86], nyk: [104.45, 101.12], cle: [104.48, 102.41],
  nop: [110.91, 108.89], was: [106.66, 105.00], ind: [105.92, 104.84], phx: [109.50, 108.69], orl: [105.62, 106.09], mil: [106.09, 108.27],
  min: [105.52, 107.22], tor: [104.56, 108.07], lac: [105.13, 107.71], sac: [104.99, 108.75], bkn: [104.70, 109.69], gsw: [107.25, 112.30],
  phi: [104.72, 111.44], bos: [103.89, 111.47], den: [104.67, 111.29], dal: [101.27, 108.42], sas: [103.42, 112.30], mem: [100.48, 111.99] };

/* nba.com ids for the ones who retired before 1997-98 under a name the index spells another way */
var NBA_ID = { manniri01: 316 };

function parseCSV(text) {
  var lines = text.trim().split(/\r?\n/);
  var head = lines[0].split(',');
  return lines.slice(1).map(function (l) {
    var c = l.split(',');
    if (c.length !== head.length) { throw new Error('bad row: ' + l); }
    var o = {};
    head.forEach(function (h, i) { o[h] = c[i]; });
    return o;
  });
}
var rows = parseCSV(fs.readFileSync(path.join(DIR, '1996-97.csv'), 'utf8'));

/* names and headshots as on the rest of the site */
var box = { window: {} };
vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'real-data.js'), 'utf8'), box);
var KNOWN = box.window.EGE.realData.players;
var OVR = {};
B.seasons[1996].forEach(function (a) { OVR[a.id] = a.ovr; });

/* the other position he really played, if any (tools/build-real.js) */
function second(id, pos) {
  var s = B.positionsOf(id).filter(function (x) { return x.year === 1996; })[0];
  return s.pos2 !== pos ? s.pos2 : s.pos;
}

var KEYS = ['g', 'gs', 'pts', 'oreb', 'dreb', 'ast', 'stl', 'blk', 'tov', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'pm'];
var COL = { oreb: 'orb', dreb: 'drb' };
var POS = ['PG', 'SG', 'SF', 'PF', 'C'];
var teams = {};
var noShot = [];
rows.forEach(function (r) {
  var id = TEAM[r.team];
  var t = teams[id] = teams[id] || { rating: RATING[id], five: [], players: {} };
  var k = KNOWN[r.player_id];
  var pos = r.pos === 'C-F' ? 'C' : r.pos;
  if (POS.indexOf(pos) === -1 || !OVR[r.player_id]) { throw new Error('what is ' + JSON.stringify(r)); }
  var p = t.players[r.player_id] = t.players[r.player_id] || { id: r.player_id, name: k ? k[0] : r.name, pos: pos, age: +r.age, ovr: OVR[r.player_id],
    pos2: second(r.player_id, pos), nbaId: (k && k[12]) || NBA_ID[r.player_id] || (B.BIO[r.player_id] || {}).nbaId || 0, min: 0, gs: 0 };
  if (!p.nbaId && noShot.indexOf(p.name) === -1) { noShot.push(p.name); }
  p[r.type.toLowerCase()] = KEYS.map(function (key) { var v = r[COL[key] || key]; return v === '' ? null : +v; });
  if (r.type === 'RS') { p.min = +r.min; p.g = +r.g; p.gs = +r.gs; }
});
Object.keys(teams).forEach(function (id) {
  var starts = Object.keys(teams[id].players).reduce(function (n, pid) { return n + teams[id].players[pid].gs; }, 0);
  if (starts !== 410) { throw new Error(id + ': ' + starts + ' starts'); }
});

/* the starting five: whoever started most, with ten starts' head start for a
   position nobody fills yet */
function five(t) {
  var left = Object.keys(t.players).map(function (id) { return t.players[id]; });
  var out = [];
  function starts(p) {
    var n = p.gs;
    return n + (n && !out.some(function (o) { return o.pos === p.pos; }) ? 10 : 0) + (p.g ? p.min / p.g / 100 : 0);
  }
  while (out.length < 5) {
    left.sort(function (a, b) { return starts(b) - starts(a); });
    out.push(left.shift());
  }
  return out.sort(function (a, b) { return POS.indexOf(a.pos) - POS.indexOf(b.pos) || b.min - a.min; });
}

/* his 45 ratings that season (tools/build-real.js), two digits each, and who
   he is if js/real-data.js doesn't know him */
var ROW = {};
B.seasons[1996].forEach(function (a) { ROW[a.id] = a; });
function ratings(id) {
  var r = B.rated(ROW[id], ROW[id].ovr).ratings;
  return B.A.list.map(function (a) { return r[a.key]; }).join('');
}
var bios = {};
function known(id) {
  if (KNOWN[id]) { return; }
  var b = B.BIO[id] || {};
  bios[id] = [b.ht || null, b.wt || null, b.college || '', b.country || '', b.draftYear || 0, b.pick || 0];
}

var out = {};
Object.keys(teams).sort().forEach(function (id) {
  var t = teams[id];
  var start = five(t);
  console.log(id + ': ' + start.map(function (p) { return p.pos + ' ' + p.name + ' ' + p.gs; }).join(', '));
  out[id] = { rating: t.rating, five: start.map(function (p) { return p.id; }), players: Object.keys(t.players).map(function (pid) { return t.players[pid]; })
    .sort(function (a, b) { return b.min - a.min; })
    .map(function (p) { known(p.id); return [p.id, p.name, p.pos, p.age, p.ovr, p.nbaId, p.pos2, ratings(p.id), p.rs || null].concat(p.po ? [p.po] : []); }) };
});
if (Object.keys(out).length !== 29) { throw new Error(Object.keys(out).length + ' teams'); }

fs.writeFileSync(OUT, '/* ==========================================================================\n' +
  '   EGE in the NBA: the real 1996-97 season. GENERATED by tools/build-1996.js;\n' +
  '   do not edit by hand, run `node tools/build-1996.js` again.\n' +
  '   Stats: Basketball-Reference and Land of Basketball; overalls from\n' +
  '   FiveThirtyEight NBA player advanced metrics (CC BY 4.0).\n' +
  '   teams[id]: rating [scored, allowed per 100 possessions], five (PG to C),\n' +
  '   players [id, name, position, age, overall, nba.com id (0: not found),\n' +
  '            second position (null: none), 45 ratings (two digits each, in the order of js/attributes.js),\n' +
  '            regular season, playoffs], each season\'s totals in the order of keys (null: not known)\n' +
  '   bios[id]: [height in, weight lb, college, country, draft year, pick], for the ones not in js/real-data.js\n' +
  '   Used by js/past.js.\n' +
  '   ========================================================================== */\n' +
  '(function () {\n  \'use strict\';\n  var EGE = window.EGE = window.EGE || {};\n  EGE.season1996 = ' +
  JSON.stringify({ year: 1996, keys: KEYS, bios: bios, teams: out }).replace(/("[a-z]{3}":\{"rating")/g, '\n    $1') + ';\n}());\n');
console.log('no nba.com id: ' + (noShot.join(', ') || 'none'));
console.log('wrote js/season-1996.js (' + Math.round(fs.statSync(OUT).size / 1024) + ' KB, ' + rows.length + ' lines)');
