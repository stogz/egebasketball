/* ==========================================================================
   EGE in the NBA: build the real league from real stats
     node tools/build-real.js [data folder]        writes js/real-data.js
     node tools/build-real.js [data folder] --report   prints checks only

   Sources (the data folder, default /mnt/project-files/nba-data/):
     538-historical.csv  FiveThirtyEight's player advanced metrics, every
                         regular season 1977-2020 (RAPTOR, usage, shooting,
                         rebounding, assist, steal and block rates ...),
                         github.com/fivethirtyeight/nba-player-advanced-metrics
                         (CC BY 4.0). Built from Basketball-Reference stats.
     PlayerIndex.csv     NBA.com's player index: height, weight, college,
                         country, draft year, round and pick, first season,
                         and his nba.com id (for his headshot).

   What it makes, in js/real-data.js:
   - every real player's 45 ratings for 1997-98 (the league the sim starts
     with: the 29 real rosters), and for every draft class 1998-2019 the
     real draftees (and that year's undrafted rookies) as prospects;
   - an overall for every player-season from a value score (RAPTOR per
     minute, regressed by minutes, plus playing time and box-score
     production, smoothed with the seasons either side), mapped
     onto Sam's ladder by rank: the league's best is a 97, an All-Star a
     90, a rotation player in the 70s, the end of the bench around 60;
     99 only for a generational season (1995-96 Jordan, 1999-00 Shaq,
     2012-13 LeBron);
   - the shape of the ratings from the player's stat profile against his
     position (a shooter's three-point ratings, a rebounder's glass ...),
     then shifted together until the overall lands on that value;
   - potential: the best he really became (his top two seasons), and his
     career: his real prime, what he lost a year after it, his last real
     season. Hidden; together they drive his progression in the sim;
   - the positions he really played, season by season: his own, and a
     second one if he had one (Shaq never did: always a center);
   - what front offices see: for a prospect, a scouting report (an overall
     mostly from the average rookie at his real slot) and a ceiling from
     his real draft slot (scouts didn't know Dirk would be Dirk), so the
     sim's drafts don't run on hindsight;
   - draft-and-stash picks keep the season they really came over;
   - the free agents of 1997-98: who really was in the league around then
     (up to two seasons before) and on none of the 29 rosters.
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var args = process.argv.slice(2);
/* required by another tool: the folder comes from EGE_NBA_DATA (or the default) */
var DIR = (require.main === module ? args.filter(function (a) { return a.indexOf('--') !== 0; })[0] : process.env.EGE_NBA_DATA) ||
  '/mnt/project-files/nba-data/';
var REPORT = args.indexOf('--report') !== -1;
var OUT = path.join(__dirname, '..', 'js', 'real-data.js');

function load(files) {
  var sandbox = { window: {}, Math: Math };
  vm.createContext(sandbox);
  files.forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f });
  });
  return sandbox.window.EGE;
}
var EGE = load(['js/rng.js', 'js/attributes.js', 'js/economy.js', 'js/franchises.js', 'js/identities.js',
  'js/lineup.js', 'js/management.js', 'js/league.js']);
var A = EGE.attributes;
var M = EGE.management;
var L = EGE.league;
var F = EGE.franchises;

/* --- reading ------------------------------------------------------------------ */

function parseCSV(text) {
  var rows = [];
  var row = [];
  var f = '';
  var q = false;
  for (var i = 0; i < text.length; i += 1) {
    var c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i += 1; } else { q = false; } } else { f += c; }
    } else if (c === '"') { q = true; } else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') {
      row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = '';
    } else { f += c; }
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  var head = rows.shift().map(function (h) { return h.replace(/^\uFEFF/, ''); });
  return rows.filter(function (r) { return r.length === head.length; }).map(function (r) {
    var o = {};
    head.forEach(function (h, k) { o[h] = r[k]; });
    return o;
  });
}
function num(v) { return v === 'NULL' || v === '' || v == null ? null : Number(v); }
function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
function mean(xs) { return xs.length ? xs.reduce(function (s, v) { return s + v; }, 0) / xs.length : 0; }
function sd(xs) { var m = mean(xs); return Math.sqrt(mean(xs.map(function (x) { return (x - m) * (x - m); }))) || 1; }
function norm(name) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '')
    .replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/\s+/g, ' ').trim();
}

var stats = parseCSV(fs.readFileSync(path.join(DIR, '538-historical.csv'), 'utf8')).filter(function (r) { return r.type === 'RS'; });
var index = parseCSV(fs.readFileSync(path.join(DIR, 'PlayerIndex.csv'), 'utf8'));

/* bbref team ids (538) -> franchise ids (js/franchises.js) */
var TEAM = { ATL: 'atl', BOS: 'bos', CHH: 'nop', NOH: 'nop', NOK: 'nop', NOP: 'nop', CHA: 'cha', CHO: 'cha', CHI: 'chi',
  CLE: 'cle', DAL: 'dal', DEN: 'den', DET: 'det', GSW: 'gsw', HOU: 'hou', IND: 'ind', LAC: 'lac', LAL: 'lal', MIA: 'mia',
  MIL: 'mil', MIN: 'min', NJN: 'bkn', BRK: 'bkn', NYK: 'nyk', ORL: 'orl', PHI: 'phi', PHO: 'phx', POR: 'por', SAC: 'sac',
  SAS: 'sas', SEA: 'okc', OKC: 'okc', TOR: 'tor', UTA: 'uta', VAN: 'mem', MEM: 'mem', WAS: 'was' };

/* --- player-seasons ---------------------------------------------------------------
   One row per player per season (a traded player's rows combined, rates
   weighted by minutes). year = the season's first year (538's year_id - 1). */
var RATES = ['P/36', 'TS%', 'A/36', 'R/36', 'TO/36', 'SB/36', 'USG%', 'AST%', 'TOV%', 'ORB%', 'DRB%', 'TRB%', 'STL%', 'BLK%',
  '2P%', '3P%', 'FT%', '3PAr', 'FTAr', 'Raptor+/-', 'Raptor O', 'Raptor D'];
var seasons = {};
var byPlayer = {};
(function () {
  var agg = {};
  stats.forEach(function (r) {
    var k = r.player_id + ':' + r.year_id;
    var m = num(r.Min) || 0;
    var a = agg[k];
    if (!a) {
      a = agg[k] = { id: r.player_id, name: r.name_common, year: +r.year_id - 1, age: +r.age, Min: 0, G: 0, s: {}, w: {},
        team: null, teamMin: -1, pos: r.pos, tmRtg: null };
    }
    a.Min += m;
    a.G += num(r.G) || 0;
    RATES.forEach(function (f) {
      var v = num(r[f]);
      if (v === null) { return; }
      a.s[f] = (a.s[f] || 0) + v * Math.max(m, 1);
      a.w[f] = (a.w[f] || 0) + Math.max(m, 1);
    });
    if (m > a.teamMin) { a.teamMin = m; a.team = r.team_id; a.pos = r.pos === 'C-F' ? 'C' : r.pos; a.tmRtg = num(r.tmRtg); }
  });
  Object.keys(agg).forEach(function (k) {
    var a = agg[k];
    RATES.forEach(function (f) { a[f] = a.w[f] ? a.s[f] / a.w[f] : null; });
    delete a.s; delete a.w;
    a.mpg = a.G ? a.Min / a.G : 0;
    (seasons[a.year] = seasons[a.year] || []).push(a);
    (byPlayer[a.id] = byPlayer[a.id] || []).push(a);
  });
  Object.keys(byPlayer).forEach(function (id) { byPlayer[id].sort(function (x, y) { return x.year - y.year; }); });
}());

/* --- the NBA.com index, matched by name and years ----------------------------------- */
var indexByName = {};
index.forEach(function (r) {
  var n = norm(r.PLAYER_FIRST_NAME + ' ' + r.PLAYER_LAST_NAME);
  (indexByName[n] = indexByName[n] || []).push(r);
});
function bio(id) {
  var rows = byPlayer[id];
  var cands = indexByName[norm(rows[0].name)] || [];
  var first = rows[0].year;
  var best = null;
  cands.forEach(function (r) {
    var from = +r.FROM_YEAR;
    var d = Math.abs(from - first);
    if (!best || d < best.d) { best = { d: d, r: r }; }
  });
  if (!best || best.d > 3) { return null; }
  var r = best.r;
  var ht = /^(\d+)-(\d+)$/.exec(r.HEIGHT || '');
  return {
    ht: ht ? +ht[1] * 12 + +ht[2] : null, wt: num(r.WEIGHT), college: r.COLLEGE && r.COLLEGE !== 'None' ? r.COLLEGE : '',
    country: r.COUNTRY || '', draftYear: num(r.DRAFT_YEAR), round: num(r.DRAFT_ROUND), pick: num(r.DRAFT_NUMBER), from: num(r.FROM_YEAR),
    nbaId: num(r.PERSON_ID), listed: r.POSITION || ''
  };
}
var BIO = {};
Object.keys(byPlayer).forEach(function (id) { BIO[id] = bio(id); });

/* the positions he really played: his own each season (the seasons either
   side count too, so one odd listing doesn't move him), and the other
   one he played most, seasons nearby first, if it was a real share of his
   minutes. Without one, NBA.com's listing decides (a "G-F" shooting guard
   is a small forward too). null: he only ever played his own. */
var SPOTS = ['PG', 'SG', 'SF', 'PF', 'C'];
var LISTED = { 'C-F': 'C', 'F-C': 'PF', F: 'SF', G: 'SG' };
var playedAt = {};     /* id -> year -> position -> minutes */
stats.forEach(function (r) {
  var y = +r.year_id - 1;
  var pos = LISTED[r.pos] || r.pos;
  var a = playedAt[r.player_id] = playedAt[r.player_id] || {};
  a[y] = a[y] || {};
  a[y][pos] = (a[y][pos] || 0) + Math.max(num(r.Min) || 0, 1);
});
var ALSO = { 'G-F': { PG: 'SG', SG: 'SF', SF: 'SG', PF: 'SF' }, 'F-C': { SF: 'PF', PF: 'C', C: 'PF' } };
ALSO['F-G'] = ALSO['G-F'];
ALSO['C-F'] = ALSO['F-C'];
function positionsOf(id) {
  var years = playedAt[id];
  function minutes(year, weight) {
    var sum = { all: 0 };
    Object.keys(years).forEach(function (y) {
      var w = weight(Math.abs(y - year));
      SPOTS.forEach(function (q) { var m = (years[y][q] || 0) * w; sum[q] = (sum[q] || 0) + m; sum.all += m; });
    });
    return sum;
  }
  function most(sum, not) { return SPOTS.filter(function (q) { return q !== not; }).sort(function (a, b) { return sum[b] - sum[a]; })[0]; }
  return Object.keys(years).map(Number).sort(function (a, b) { return a - b; }).map(function (year) {
    var own = most(minutes(year, function (d) { return d === 0 ? 1 : (d === 1 ? 0.6 : 0); }));
    var career = minutes(year, function (d) { return Math.pow(0.85, d); });
    var other = most(career, own);
    if (career[other] < 0.08 * career.all) { other = (ALSO[(BIO[id] || {}).listed] || {})[own] || null; }
    return { year: year, pos: own, pos2: other };
  });
}
/* for js/real-data.js, from the sim's first season on: "0:34 5:43" is a
   small forward and power forward from 1997-98, the other way around from
   2002-03 (one digit: no second position) */
function packPositions(id) {
  var list = positionsOf(id);
  var out = [];
  list.forEach(function (s, i) {
    var next = list[i + 1];
    if (next && next.year <= START) { return; }
    var spots = String(SPOTS.indexOf(s.pos) + 1) + (s.pos2 ? SPOTS.indexOf(s.pos2) + 1 : '');
    if (!out.length || out[out.length - 1].spots !== spots) { out.push({ from: Math.max(0, s.year - START), spots: spots }); }
  });
  return out.map(function (s) { return s.from + ':' + s.spots; }).join(' ');
}

/* typical size by position, for the few without an index match */
var SIZE = { PG: [74, 185], SG: [77, 200], SF: [79, 215], PF: [81, 235], C: [83, 250] };

/* --- value and overall ----------------------------------------------------------------
   value = RAPTOR per 100 possessions, regressed toward a bench player by
   minutes, plus a bit for playing time and for box-score production:
   scoring volume and efficiency, assists and rebounds (RAPTOR alone
   undersells the high-usage scorers who carried teams and the triple-
   double point guards). Ranked within the season and mapped onto the
   ladder. */
var K = 800;
function value(a) {
  var rap = ((a['Raptor+/-'] || 0) * a.Min + -3 * K) / (a.Min + K);
  var box = ((a['P/36'] || 0) - 16) / 4 + ((a['TS%'] || 50) - 53) / 6 +
    0.5 * ((a['A/36'] || 0) - 3.5) / 2.5 + 0.4 * ((a['R/36'] || 0) - 7) / 3;
  return rap + 0.12 * (a.mpg - 24) + box * a.Min / (a.Min + K);
}
/* rank (scaled to a 29-team league) -> overall */
/* the bottom is set so a first-round rookie averages about a 73 (Sam's
   ladder) and the 13th man on a roster is a mid-60s rotation player */
var RANK_CURVE = [[1, 97], [2, 96], [4, 95], [8, 93], [15, 91], [25, 89.5], [40, 87.5], [60, 85], [90, 82],
  [130, 80], [175, 77.5], [220, 75.5], [270, 73.5], [320, 71], [370, 68], [420, 65], [520, 60]];
function fromRank(r) {
  if (r <= 1) { return RANK_CURVE[0][1]; }
  for (var i = 1; i < RANK_CURVE.length; i += 1) {
    var a = RANK_CURVE[i - 1];
    var b = RANK_CURVE[i];
    if (r <= b[0]) { return a[1] + (b[1] - a[1]) * (r - a[0]) / (b[0] - a[0]); }
  }
  return 55;
}
/* 99 is once in a generation: Sam's three (the ladder in js/attributes.js).
   Any other season far clear of the league is a 98. */
var GENERATIONAL = { 'jordami01:1995': 1, 'onealsh01:1999': 1, 'jamesle01:2012': 1 };
var NINETY_NINE = [];
/* one season is noisy (an injury, a hot year on a bad team), so a
   season's value leans on the seasons either side of it too: the next
   and the last count half as much per minute, the current season counts
   less the fewer minutes he played, and the neighbours are moved by how
   much players his age typically change in a year (measured below). */
Object.keys(byPlayer).forEach(function (id) { byPlayer[id].forEach(function (a) { a.raw = value(a); }); });
var AGING = (function () {
  var d = {};
  Object.keys(byPlayer).forEach(function (id) {
    var rows = byPlayer[id];
    for (var i = 1; i < rows.length; i += 1) {
      var a = rows[i - 1];
      var b = rows[i];
      if (b.year !== a.year + 1 || a.Min < 1000 || b.Min < 1000) { continue; }
      var w = Math.min(a.Min, b.Min);
      var k = clamp(a.age, 19, 37);
      d[k] = d[k] || { s: 0, w: 0 };
      d[k].s += (b.raw - a.raw) * w;
      d[k].w += w;
    }
  });
  var out = {};
  for (var age = 19; age <= 37; age += 1) { out[age] = d[age] && d[age].w ? d[age].s / d[age].w : 0; }
  return out;
}());
function ageStep(age) { return AGING[clamp(age, 19, 37)]; }
Object.keys(byPlayer).forEach(function (id) {
  var rows = byPlayer[id];
  rows.forEach(function (a, i) {
    var s = a.raw * a.Min;
    var w = a.Min;
    var prev = rows[i - 1];
    var next = rows[i + 1];
    var room = clamp(1 - a.Min / 3000, 0.4, 1);
    if (prev && prev.year === a.year - 1) {
      var wp = 0.5 * prev.Min * room;
      s += (prev.raw + ageStep(prev.age)) * wp;
      w += wp;
    }
    if (next && next.year === a.year + 1) {
      var wn = 0.5 * next.Min * room;
      s += (next.raw - ageStep(a.age)) * wn;
      w += wn;
    }
    a.smooth = w ? s / w : a.raw;
  });
});
Object.keys(seasons).forEach(function (y) {
  var list = seasons[y];
  var teams = {};
  list.forEach(function (a) { teams[a.team] = 1; });
  var scale = 29 / Object.keys(teams).length;
  list.forEach(function (a) { a.value = a.smooth; });
  list.sort(function (x, z) { return z.value - x.value; });
  list.forEach(function (a, i) { a.rank = i + 1; a.ovr = Math.round(fromRank((i + 1) * scale)); });
  /* once in a generation: far clear of the league, or a season like no other */
  var top = list[0];
  var gap = top.value - list[1].value;
  if (gap >= 1.5 || top.value >= 12) { top.ovr = 98; }
  list.forEach(function (a) {
    if (GENERATIONAL[a.id + ':' + a.year]) { a.ovr = 99; NINETY_NINE.push(a.name + ' ' + a.year + '-' + String(a.year + 1).slice(2) + ' (rank ' + a.rank + ')'); }
  });
});

/* potential: the best he became, his top two seasons with real minutes
   (rounded down, so a 99 takes two generational seasons) */
function potentialOf(id) {
  var rows = byPlayer[id].filter(function (a) { return a.Min >= 1000 && a.age <= 34; });
  if (!rows.length) { rows = byPlayer[id].filter(function (a) { return a.Min >= 300; }); }
  if (!rows.length) { rows = byPlayer[id]; }
  var o = rows.map(function (a) { return a.ovr; }).sort(function (x, z) { return z - x; });
  return o.length > 1 ? Math.floor((o[0] + o[1]) / 2) : o[0];
}

/* how his career really went, as three hidden traits that steer his
   progression in the sim along with his potential:
   prime      the ages he was within 2 of his potential (seasons of 500+
              minutes): he grows toward his potential until the prime
              starts and holds it through the prime
   decline    points a year he really lost after it (null: no seasons after
              his prime, the usual aging curve applies)
   lastAge    his age in his last real season (null: still playing in
              2019-20); past it he retires unless he's still a star */
var LAST_YEAR = Math.max.apply(null, Object.keys(seasons).map(Number));
function careerOf(id) {
  var rows = byPlayer[id];
  var pot = potentialOf(id);
  var real = rows.filter(function (a) { return a.Min >= 500; });
  if (!real.length) { real = rows; }
  var prime = real.filter(function (a) { return a.ovr >= pot - 2; });
  if (!prime.length) { prime = [real.slice().sort(function (x, z) { return z.ovr - x.ovr; })[0]]; }
  var ps = prime[0].age;
  var pe = prime[prime.length - 1].age;
  var after = real.filter(function (a) { return a.age > pe; });
  var decline = null;
  if (after.length) {
    var sxy = 0;
    var sxx = 0;
    after.forEach(function (a) { var dx = a.age - pe; sxy += dx * (a.ovr - pot); sxx += dx * dx; });
    decline = Math.round(clamp(-sxy / sxx, 0.5, 6) * 10) / 10;
  }
  /* a comeback after two or more seasons away (Jordan's Wizards years)
     isn't followed: he retires where the first long break started */
  var last = rows[0];
  for (var i = 1; i < rows.length; i += 1) {
    /* (a free agent of 1997-98 who really came back keeps going) */
    if (rows[i].year - last.year > 2 && !(last.year < START && rows[i].year > START)) { break; }
    last = rows[i];
  }
  return { primeStart: ps, primeEnd: pe, decline: decline, lastAge: last.year >= LAST_YEAR ? null : last.age };
}

/* --- the shape of the ratings ------------------------------------------------------------
   z-scores against the player's position that season (minutes-regressed),
   combined per rating, on top of the position's typical shape. */
var FEATURES = { P: 'P/36', TS: 'TS%', U: 'USG%', A: 'AST%', TO: 'TOV%', ORB: 'ORB%', DRB: 'DRB%', STL: 'STL%', BLK: 'BLK%',
  F2: '2P%', F3: 'f3', FT: 'ft', PA3: '3PAr', FTR: 'FTAr', RO: 'Raptor O', RD: 'Raptor D', H: 'ht', W: 'wt' };
var RECIPE = {
  spot_up: { F3: 0.6, PA3: 0.3, FT: 0.2 },
  transition: { F3: 0.5, FT: 0.3, PA3: 0.2, STL: 0.1 },
  off_screen: { F3: 0.5, FT: 0.35, PA3: 0.25, U: 0.1 },
  pull_up: { U: 0.35, F3: 0.3, FT: 0.25, TS: 0.2 },
  step_back: { U: 0.4, F3: 0.3, FT: 0.2, A: 0.1 },
  iso: { U: 0.55, TS: 0.25, FTR: 0.2, P: 0.15 },
  three: { F3: 0.75, PA3: 0.35 },
  deep_mid: { FT: 0.35, U: 0.3, F2: 0.25, PA3: -0.15 },
  close_mid: { F2: 0.4, FT: 0.3, U: 0.25 },
  post: { U: 0.35, F2: 0.3, H: 0.3, PA3: -0.3, P: 0.15 },
  free_throw: { FT: 1 },
  poa: { STL: 0.4, RD: 0.45, H: -0.2 },
  help: { RD: 0.5, BLK: 0.3, DRB: 0.2 },
  wing: { RD: 0.5, STL: 0.3, BLK: 0.1 },
  rim: { BLK: 0.65, RD: 0.35, H: 0.2 },
  block: { BLK: 0.9, H: 0.1 },
  steal: { STL: 0.95 },
  deflect: { STL: 0.7, RD: 0.3 },
  vision: { A: 0.85, RO: 0.15 },
  pass: { A: 0.75, TO: -0.2, RO: 0.15 },
  handle: { A: 0.5, U: 0.35, TO: -0.3 },
  security: { TO: -0.9, U: 0.2 },
  navigation: { PA3: 0.5, F3: 0.4, TS: 0.2, U: -0.2 },
  screen_iq: { TS: 0.4, ORB: 0.3, RO: 0.3, U: -0.2 },
  floor_general: { A: 0.8, RO: 0.3, TO: -0.2 },
  lob_pass: { A: 0.85 },
  shot_iq: { TS: 0.7, RO: 0.3 },
  strength: { W: 0.6, ORB: 0.3, FTR: 0.2 },
  vertical: { BLK: 0.45, ORB: 0.35, FTR: 0.2, W: -0.2 },
  speed: { STL: 0.4, W: -0.4, FTR: 0.2, A: 0.2 },
  first_step: { FTR: 0.4, U: 0.35, STL: 0.2, W: -0.25 },
  accel: { STL: 0.4, FTR: 0.3, W: -0.3 },
  oreb: { ORB: 1 },
  dreb: { DRB: 1 },
  hustle: { ORB: 0.4, STL: 0.3, BLK: 0.2, DRB: 0.2 },
  euro: { FTR: 0.4, U: 0.3, F2: 0.2, W: -0.2 },
  layup: { F2: 0.5, FTR: 0.35, TS: 0.15 },
  hop_step: { FTR: 0.35, F2: 0.35, U: 0.2 },
  reverse: { F2: 0.4, FTR: 0.3, U: 0.2 },
  floater: { F2: 0.35, U: 0.3, A: 0.3, H: -0.3 },
  driving: { FTR: 0.5, U: 0.4, F2: 0.2, PA3: -0.2 },
  drive_dunk: { FTR: 0.35, F2: 0.3, BLK: 0.3, ORB: 0.2 },
  stand_dunk: { F2: 0.4, ORB: 0.35, H: 0.3, BLK: 0.2 },
  lob_finish: { F2: 0.45, BLK: 0.3, ORB: 0.25, U: -0.25 },
  post_moves: { U: 0.4, F2: 0.35, FTR: 0.3, H: 0.25, PA3: -0.3 }
};
var SPREAD = 9;

/* fill in what the shape needs: size, and three- and free-throw shooting
   regressed by attempts (a 2-for-3 season isn't a 67% shooter) */
function prepare(a) {
  var b = BIO[a.id] || {};
  var size = SIZE[a.pos] || SIZE.SF;
  a.ht = b.ht || size[0];
  a.wt = b.wt || size[1];
  var ts = (a['TS%'] || 50) / 100;
  var fga36 = ((a['P/36'] || 0) / (2 * Math.max(ts, 0.3))) / (1 + 0.44 * (a.FTAr || 0) / 100);
  var fga = fga36 * a.Min / 36;
  var tpa = (a['3PAr'] || 0) / 100 * fga;
  var fta = (a.FTAr || 0) / 100 * fga;
  a.f3 = ((a['3P%'] || 0) / 100 * tpa + 0.3 * 75) / (tpa + 75);
  a.ft = ((a['FT%'] || 0) / 100 * fta + 0.72 * 40) / (fta + 40);
}
var NORMS = {};
function normsFor(year) {
  if (NORMS[year]) { return NORMS[year]; }
  var out = {};
  var pool = seasons[year].filter(function (a) { return a.Min >= 500; });
  pool.forEach(prepare);
  ['PG', 'SG', 'SF', 'PF', 'C'].forEach(function (pos) {
    var ps = pool.filter(function (a) { return a.pos === pos; });
    out[pos] = {};
    Object.keys(FEATURES).forEach(function (k) {
      var xs = ps.map(function (a) { return a[FEATURES[k]] || 0; });
      out[pos][k] = { m: mean(xs), s: sd(xs) };
    });
  });
  NORMS[year] = out;
  return out;
}
function shape(a) {
  prepare(a);
  var nm = normsFor(a.year)[a.pos] || normsFor(a.year).SF;
  /* trust the season by its minutes: a 200-minute season says little */
  var trust = a.Min / (a.Min + 600);
  var z = {};
  Object.keys(FEATURES).forEach(function (k) {
    var v = a[FEATURES[k]];
    var t = k === 'H' || k === 'W' ? 1 : trust;
    z[k] = v == null ? 0 : clamp(t * (v - nm[k].m) / nm[k].s, -3, 3);
  });
  var base = M.prototype(null, a.pos, 70).ratings;
  var r = {};
  A.list.forEach(function (attr) {
    var rec = RECIPE[attr.key];
    var s = 0;
    Object.keys(rec).forEach(function (k) { s += rec[k] * z[k]; });
    r[attr.key] = A.clamp(base[attr.key] + SPREAD * s);
  });
  return r;
}
/* his listed position unless the ratings say he's clearly something else */
function rated(a, ovr) {
  var r = L.shiftTo(shape(a), ovr);
  var best = A.bestPosition(r);
  var listed = ['PG', 'SG', 'SF', 'PF', 'C'].indexOf(a.pos) !== -1 ? a.pos : best;
  var pos = A.overall(r, listed) >= A.overall(r, best) - 2 ? listed : best;
  return { ratings: r, ovr: A.overall(r), pos: pos };
}

/* --- what a draft slot said about a prospect ------------------------------------------------
   The average real potential of the players taken at each slot, 1998-2012,
   smoothed: front offices see that, never the player's own future. */
var SLOT = (function () {
  var bySlot = {};
  Object.keys(byPlayer).forEach(function (id) {
    var b = BIO[id];
    if (!b || !b.draftYear || b.draftYear < 1998 || b.draftYear > 2012 || !b.pick) { return; }
    (bySlot[b.pick] = bySlot[b.pick] || []).push(potentialOf(id));
  });
  var raw = [];
  for (var p = 1; p <= 60; p += 1) { raw[p] = bySlot[p] ? mean(bySlot[p]) : null; }
  /* smooth with a log curve fitted by least squares: potential ~ a + b ln(pick) */
  var xs = [];
  var ys = [];
  for (p = 1; p <= 60; p += 1) { if (raw[p] != null) { xs.push(Math.log(p)); ys.push(raw[p]); } }
  var mx = mean(xs);
  var my = mean(ys);
  var bb = xs.reduce(function (s, x, i) { return s + (x - mx) * (ys[i] - my); }, 0) / xs.reduce(function (s, x) { return s + (x - mx) * (x - mx); }, 0);
  var aa = my - bb * mx;
  return { a: aa, b: bb, raw: raw, at: function (pick) { return aa + bb * Math.log(clamp(pick || 70, 1, 90)); } };
}());

/* --- the 1997-98 league -------------------------------------------------------------------- */
var START = 1997;
function yearsIn(id, year) {
  var b = BIO[id];
  var first = b && b.from ? b.from : byPlayer[id][0].year;
  return Math.max(0, year - first);
}
var league = {};
seasons[START].forEach(function (a) {
  var t = TEAM[a.team];
  if (!t) { return; }
  (league[t] = league[t] || []).push(a);
});
var LEAGUE = {};
Object.keys(league).forEach(function (t) {
  /* the 15 who played the most for the team */
  LEAGUE[t] = league[t].sort(function (x, z) { return z.Min - x.Min; }).slice(0, 15).map(function (a) { return ready(a, a.age); });
});
/* a player-season as the sim starts with him, `age` years old */
function ready(a, age) {
  var rr = rated(a, a.ovr);
  var pot = Math.max(rr.ovr, potentialOf(a.id));
  if (age > 27) { pot = rr.ovr; }
  /* front offices see most of a young player's future, not all of it */
  var seen = age <= 26 ? Math.round(0.5 * pot + 0.5 * (rr.ovr + 0.5 * M.growthLeft(age))) : rr.ovr;
  return { id: a.id, name: a.name, age: age, ovr: rr.ovr, pos: rr.pos, ratings: rr.ratings, potential: pot,
    ceiling: Math.max(rr.ovr, seen), yil: yearsIn(a.id, START), min: Math.round(a.Min), real: a };
}

/* the free agents of 1997-98: he played that season but not enough for his
   team's fifteen, or in one of the two before it and either came back later
   or was still 35 or younger. As he was the last time he played */
var FREE = [];
(function () {
  var taken = {};
  Object.keys(LEAGUE).forEach(function (t) { LEAGUE[t].forEach(function (p) { taken[p.id] = true; }); });
  Object.keys(byPlayer).forEach(function (id) {
    var rows = byPlayer[id];
    var last = rows.filter(function (a) { return a.year <= START; }).pop();
    if (taken[id] || !last || last.year < START - 2) { return; }
    var age = last.age + START - last.year;
    var back = rows[rows.length - 1].year > START;
    if (last.year === START || back || (last.year === START - 1 && age <= 35)) { FREE.push(ready(last, age)); }
  });
  FREE.sort(function (x, z) { return z.ovr - x.ovr || (x.id < z.id ? -1 : 1); });
}());

/* --- draft classes 1998-2019 ------------------------------------------------------------------
   Front offices never see a prospect's real rookie season before they
   pick him. They see a scouting report: his overall mostly as his real
   draft slot said (the average rookie taken there), a little of what he
   really was, and a ceiling from the slot too. So the sim's drafts look
   like the real ones, with the sim's own front offices still deciding,
   and nobody drafts with hindsight. */
function fitLog(pairs) {
  var xs = pairs.map(function (q) { return Math.log(q[0]); });
  var ys = pairs.map(function (q) { return q[1]; });
  var mx = mean(xs);
  var my = mean(ys);
  var bb = xs.reduce(function (s, x, i) { return s + (x - mx) * (ys[i] - my); }, 0) / xs.reduce(function (s, x) { return s + (x - mx) * (x - mx); }, 0);
  var aa = my - bb * mx;
  return { a: aa, b: bb, at: function (pick) { return aa + bb * Math.log(clamp(pick || 70, 1, 90)); } };
}
var SCOUT_TRUTH = 0.35;
var DRAFTS = {};
for (var dy = 1998; dy <= 2019; dy += 1) {
  var klass = [];
  Object.keys(byPlayer).forEach(function (id) {
    var b = BIO[id];
    var rows = byPlayer[id];
    var debut = rows[0];
    var drafted = b && b.draftYear === dy;
    /* undrafted rookies: no draft year, first season right after this draft */
    var undrafted = (!b || !b.draftYear) && debut.year === dy;
    if (!drafted && !undrafted) { return; }
    if (debut.year < dy) { return; }
    /* the first season with real minutes in his first two shows what he was */
    var shapeRow = rows.slice(0, 2).filter(function (a) { return a.Min >= 300; })[0] || debut;
    /* a pick who arrived later (a draft-and-stash, mostly from Europe)
       stays abroad until his real first season; at the draft he's what he
       was then, a few points a year younger */
    var delay = Math.max(0, debut.year - dy);
    var age = debut.age - delay;
    var ovr = clamp(debut.ovr - (age <= 21 ? 3.5 : 2.5) * delay, 55, 90);
    var rr = rated(shapeRow, ovr);
    var pot = Math.max(rr.ovr, potentialOf(id));
    var pick = drafted ? b.pick : null;
    klass.push({ id: id, name: debut.name, age: age, ovr: rr.ovr, pos: rr.pos, ratings: rr.ratings, potential: pot,
      pick: pick, debutMin: shapeRow.Min, arrives: delay ? debut.year : 0 });
  });
  klass.sort(function (x, z) { return (x.pick || 99) - (z.pick || 99) || z.ovr - x.ovr; });
  /* every real pick, and the undrafted rookies who really played (up to 12) */
  var picks = klass.filter(function (p) { return p.pick; });
  var undrafted = klass.filter(function (p) { return !p.pick && p.debutMin >= 300; }).slice(0, 12);
  DRAFTS[dy] = picks.concat(undrafted);
}
/* the average rookie at each slot */
var SLOT_OVR = (function () {
  var bySlot = {};
  for (var y = 1998; y <= 2012; y += 1) {
    DRAFTS[y].forEach(function (p) { if (p.pick) { (bySlot[p.pick] = bySlot[p.pick] || []).push(p.ovr); } });
  }
  var pairs = [];
  Object.keys(bySlot).forEach(function (k) { pairs.push([+k, mean(bySlot[k])]); });
  return fitLog(pairs);
}());
Object.keys(DRAFTS).forEach(function (y) {
  DRAFTS[y].forEach(function (p) {
    var slot = p.pick || 75;
    p.scout = Math.round(clamp(SCOUT_TRUTH * p.ovr + (1 - SCOUT_TRUTH) * SLOT_OVR.at(slot), 50, 90));
    p.ceiling = Math.round(clamp(SLOT.at(slot) + (20 - p.age) * 0.8, p.scout, 97));
  });
});

/* required by another tool (tools/fit-sim.js): hand over the rated
   seasons and stop here */
if (require.main !== module) {
  module.exports = { seasons: seasons, byPlayer: byPlayer, positionsOf: positionsOf, rated: rated, BIO: BIO, A: A, M: M, EGE: EGE };
  return;
}

/* --- report ------------------------------------------------------------------------------------ */
function line(p) { return p.name + ' ' + p.ovr + (p.potential > p.ovr ? '→' + p.potential : '') + ' ' + p.pos + ' ' + p.age; }
var all97 = [];
Object.keys(LEAGUE).forEach(function (t) { LEAGUE[t].forEach(function (p) { all97.push(p); }); });
all97.sort(function (x, z) { return z.ovr - x.ovr; });
console.log('1997-98: ' + all97.length + ' players on ' + Object.keys(LEAGUE).length + ' teams');
console.log('  free agents: ' + FREE.length + ', best ' + FREE.slice(0, 12).map(line).join(' | '));
console.log('  top 20: ' + all97.slice(0, 20).map(line).join(' | '));
['Kobe Bryant', 'Tim Duncan', 'Kevin Garnett', 'Tracy McGrady', 'Jermaine O\'Neal', 'Dennis Rodman', 'Dikembe Mutombo', 'Allen Iverson', 'Ray Allen', 'Steve Nash', 'Ben Wallace'].forEach(function (n) {
  var p = all97.filter(function (x) { return x.name === n; })[0];
  if (p) { console.log('  ' + line(p) + ' · sees ' + p.ceiling + ' · ' + Object.keys(p.ratings).filter(function (k) { return p.ratings[k] >= 85; }).join(',')); }
});
console.log('  99s: ' + NINETY_NINE.join(', '));
var nineEight = [];
Object.keys(seasons).forEach(function (y) { if (+y >= 1997) { seasons[y].forEach(function (a) { if (a.ovr === 98) { nineEight.push(a.name + ' ' + y); } }); } });
console.log('  98s since 1997: ' + nineEight.join(', '));
/* team strength against the real 1997-98 net rating */
function spearman(xs, ys) {
  function rank(v) { var o = v.map(function (x, i) { return [x, i]; }).sort(function (a, b) { return a[0] - b[0]; }); var r = []; o.forEach(function (p, k) { r[p[1]] = k; }); return r; }
  var ra = rank(xs);
  var rb = rank(ys);
  var n = xs.length;
  var d2 = ra.reduce(function (s, r, i) { return s + (r - rb[i]) * (r - rb[i]); }, 0);
  return 1 - 6 * d2 / (n * (n * n - 1));
}
var teamRows = Object.keys(LEAGUE).map(function (t) {
  var real = LEAGUE[t][0].real.tmRtg;
  return { t: t, s: M.strength(LEAGUE[t]), real: real };
}).sort(function (x, z) { return z.s - x.s; });
console.log('  strength vs real net rating: spearman ' + spearman(teamRows.map(function (r) { return r.s; }), teamRows.map(function (r) { return r.real; })).toFixed(3));
console.log('  strongest: ' + teamRows.slice(0, 6).map(function (r) { return r.t + ' ' + r.s.toFixed(1) + ' (' + r.real + ')'; }).join(', '));
console.log('  weakest: ' + teamRows.slice(-5).map(function (r) { return r.t + ' ' + r.s.toFixed(1) + ' (' + r.real + ')'; }).join(', '));
console.log('draft slot curve: No. 1 ' + SLOT.at(1).toFixed(1) + ', No. 5 ' + SLOT.at(5).toFixed(1) + ', No. 10 ' + SLOT.at(10).toFixed(1) +
  ', No. 20 ' + SLOT.at(20).toFixed(1) + ', No. 30 ' + SLOT.at(30).toFixed(1) + ', No. 45 ' + SLOT.at(45).toFixed(1) + ', undrafted ' + SLOT.at(75).toFixed(1));
console.log('rookie slot curve (scouting): No. 1 ' + SLOT_OVR.at(1).toFixed(1) + ', No. 5 ' + SLOT_OVR.at(5).toFixed(1) + ', No. 10 ' + SLOT_OVR.at(10).toFixed(1) + ', No. 30 ' + SLOT_OVR.at(30).toFixed(1) + ', No. 45 ' + SLOT_OVR.at(45).toFixed(1) + ', undrafted ' + SLOT_OVR.at(75).toFixed(1));
var rookies = [];
Object.keys(DRAFTS).forEach(function (y) { DRAFTS[y].forEach(function (p) { if (p.pick && p.pick <= 30) { rookies.push(p.ovr); } }); });
console.log('first-round rookies: average ' + mean(rookies).toFixed(1) + ' (Sam\'s ladder: 73), range ' + Math.min.apply(null, rookies) + '-' + Math.max.apply(null, rookies));
[1998, 2003, 2009].forEach(function (y) {
  console.log(y + ' class (' + DRAFTS[y].length + '): ' + DRAFTS[y].slice(0, 10).map(function (p) { return (p.pick || 'UD') + ' ' + p.name + ' ' + p.ovr + ' (scouted ' + p.scout + '/' + p.ceiling + ')→' + p.potential; }).join(' | '));
  var steals = DRAFTS[y].slice().sort(function (a, b) { return b.potential - a.potential; }).slice(0, 4);
  console.log('   best potential: ' + steals.map(function (p) { return p.name + ' (' + (p.pick || 'UD') + ') ' + p.potential; }).join(', '));
});

console.log('careers (prime, decline/yr, last age): ' + ['jordami01', 'bryanko01', 'nowitdi01', 'nashst01', 'jamesle01', 'duncati01', 'garneke01', 'iversal01', 'onealsh01', 'roybr01', 'malonka01', 'stockjo01'].map(function (id) {
  var c = careerOf(id);
  return byPlayer[id][0].name + ' ' + potentialOf(id) + ' ' + c.primeStart + '-' + c.primeEnd + ' ' + c.decline + ' ' + c.lastAge;
}).join(' | '));

if (REPORT) { process.exit(0); }

/* --- write js/real-data.js ------------------------------------------------------------------------
   Ratings are packed as two digits each, in A.list order. */
var KEYS = A.list.map(function (a) { return a.key; });
function pack(r) { return KEYS.map(function (k) { return String(r[k]); }).join(''); }
var players = {};
/* the data has each player's latest name: the name he came into the league with */
/* the few the index has under another name (Ike Austin, Flip Murray, Enes
   Freedom ...): their nba.com ids, for the headshots only */
var NBA_ID = { smithst01: 120, austiis01: 1134, schayda01: 7, weathcl01: 221, llamaho01: 1024, jonesch03: 1869, medvest01: 2098,
  murraro01: 2436, sweetmi01: 2552, walkebi01: 201611, jetereu01: 200817, kanteen01: 202683, tayloje03: 203106 };
var NAME_THEN = { artesro01: 'Ron Artest', pendeje02: 'Jeff Pendergraph' };
function person(id) {
  if (players[id]) { return; }
  var b = BIO[id] || {};
  var first = byPlayer[id][0];
  var c = careerOf(id);
  players[id] = [NAME_THEN[id] || first.name, b.ht || null, b.wt || null, b.college || '', b.country || '', b.draftYear || 0, b.pick || 0, first.year,
    c.primeStart, c.primeEnd, c.decline, c.lastAge, NBA_ID[id] || b.nbaId || 0, packPositions(id)];
}
var leagueOut = {};
Object.keys(LEAGUE).sort().forEach(function (t) {
  leagueOut[t] = LEAGUE[t].map(function (p) {
    person(p.id);
    return [p.id, p.age, p.ovr, p.ceiling, p.potential, p.yil, pack(p.ratings)];
  });
});
var freeOut = FREE.map(function (p) {
  person(p.id);
  return [p.id, p.age, p.ovr, p.ceiling, p.potential, p.yil, pack(p.ratings)];
});
var draftsOut = {};
Object.keys(DRAFTS).forEach(function (y) {
  draftsOut[y] = DRAFTS[y].map(function (p) {
    person(p.id);
    return [p.id, p.age, p.ovr, p.ceiling, p.potential, p.pick || 0, pack(p.ratings), p.scout, p.arrives];
  });
});
var net = {};
Object.keys(LEAGUE).forEach(function (t) { net[t] = LEAGUE[t][0].real.tmRtg; });

var js = '/* ==========================================================================\n' +
  '   EGE in the NBA: the real league. GENERATED by tools/build-real.js; do not\n' +
  '   edit by hand, run `node tools/build-real.js` again.\n' +
  '   Stats: FiveThirtyEight NBA player advanced metrics (CC BY 4.0), built from\n' +
  '   Basketball-Reference; heights, colleges and drafts: NBA.com player index.\n' +
  '   league[team]: [id, age, ovr, ceiling, potential, yearsInLeague, ratings]\n' +
  '   free:         the free agents of that first season, the same way\n' +
  '   drafts[year]: [id, age, ovr, ceiling, potential, real pick (0 undrafted), ratings, scouted ovr,\n' +
  '                  first season if he stayed abroad first (0: came right away)]\n' +
  '   players[id]:  [name, height in, weight lb, college, country, draft year, pick, first season,\n' +
  '                  prime start age, prime end age, decline a year after it, last real age,\n' +
  '                  nba.com id (0: not found), positions by season (packPositions there)]\n' +
  '   ratings: two digits per rating, in the order of keys\n' +
  '   ========================================================================== */\n' +
  '(function () {\n  \'use strict\';\n  var EGE = window.EGE = window.EGE || {};\n  EGE.realData = ' +
  JSON.stringify({ start: START, keys: KEYS, net: net, league: leagueOut, free: freeOut, drafts: draftsOut, players: players }) + ';\n}());\n';
fs.writeFileSync(OUT, js);
console.log('wrote ' + path.relative(path.join(__dirname, '..'), OUT) + ' (' + Math.round(js.length / 1024) + ' KB, ' + Object.keys(players).length + ' players)');
