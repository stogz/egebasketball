#!/usr/bin/env node
/* ==========================================================================
   EGE in the NBA: economy check
     node tools/economy-sim.js              careers by spending style + checks
     node tools/economy-sim.js --runs 200   more careers per style (default 60)
     node tools/economy-sim.js --set xpUnit=8,costPower=1.3
                                            try other knobs (TUNE in js/economy.js)
     node tools/economy-sim.js --nfl        also replay them under EGE Football
                                            rules (pay by raw output) to show
                                            the snowball this economy avoids
     node tools/economy-sim.js --heights    the same careers at four heights
                                            instead: does height decide who
                                            ends up best? (it shouldn't)

   Plays out whole careers with the real prices from js/economy.js: high-
   school junior in 1995-96, senior in 1996-97, college from 1997-98, the
   draft once the player is a D-I star (70) or after four college seasons,
   then the NBA until 37. Every game pays by grade (and the summer camp
   after the junior year pays its XP), NBA players sign
   contracts that pay XP salary and take sponsor deals, Athletics age from
   30, every player is as tall as his position (that sets what each skill
   costs), and the XP gets spent between every block of games by one of five
   spending styles:

     smart    each point where it moves the overall most per XP
     core     the lowest CORE skill at the position, every time
     even     the lowest CORE or RELEVANT skill
     spread   the lowest of all 45 (Athletics through training)
     fan      ten favourite skills picked at the start, whether they count
              or not, lowest first (most real people)

   Performance luck is the same for everyone. The checks at the bottom are
   Sam's ladder (Website.md, Player development) and the balance rule: the
   best spender should end up the best player, and a better player should
   not earn much more XP than a worse one. Exit code 1 if a check fails.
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

var EGE = load(['js/rng.js', 'js/attributes.js', 'js/economy.js']);
var A = EGE.attributes;
var X = EGE.economy;

var args = process.argv.slice(2);
function arg(name, fallback) {
  var i = args.indexOf(name);
  return i === -1 ? fallback : Number(args[i + 1]);
}
var RUNS = arg('--runs', args.indexOf('--heights') === -1 ? 60 : 24);
var NFL = args.indexOf('--nfl') !== -1;
var SET = args.indexOf('--set');
if (SET !== -1) {
  args[SET + 1].split(',').forEach(function (pair) {
    var kv = pair.split('=');
    if (!(kv[0] in X.tune)) { throw new Error('unknown knob ' + kv[0] + '; see TUNE in js/economy.js'); }
    X.tune[kv[0]] = Number(kv[1]);
  });
  console.log('trying ' + JSON.stringify(X.tune));
}

var BUYABLE = A.list.filter(function (a) { return !a.trainingOnly; });
var ATHLETICS = A.list.filter(function (a) { return a.trainingOnly; });

/* --- the overall without rounding, so one point always shows up ---------- */
var C = A.curve;
function curveC(raw) { var over = Math.max(0, raw - C.knee); return raw + C.shift + C.bend * over * over; }
function ovrAt(r, pos) { return curveC(A.raw(r, pos)); }
function bestPos(r) {
  var best = null;
  A.positions.forEach(function (pos) {
    var v = ovrAt(r, pos);
    if (!best || v > best.v) { best = { pos: pos, v: v }; }
  });
  return best;
}
function ovr(r) { return A.overall(r); }

/* --- normal draws ---------------------------------------------------------- */
function gauss(rnd) {
  var u = Math.max(1e-9, rnd());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
}

/* --- a high-school junior: Sam's varsity rung (overall 50) ------------------ */
var TALL = { PG: 73, SG: 76, SF: 79, PF: 81, C: 84 };
function newPlayer(seed, spot) {
  var rnd = EGE.rng('player:' + seed);
  var pos = A.positions[Math.floor(rnd() * 5)];
  if (spot) { pos = spot.pos; }
  var r = {};
  A.list.forEach(function (a) {
    var w = a.weight[pos];
    var base = w === 3 ? 62 : (w === 2 ? 52 : (w === 1 ? 44 : 36));
    r[a.key] = A.clamp(base + Math.round(rnd() * 10 - 5));
  });
  /* talent: some start at 48, some at 53 */
  var target = 48 + rnd() * 5;
  for (var guard = 0; guard < 40 && Math.abs(bestPos(r).v - target) > 0.6; guard += 1) {
    var step = bestPos(r).v > target ? -1 : 1;
    A.list.forEach(function (a) { r[a.key] = A.clamp(r[a.key] + step); });
  }
  var fav = BUYABLE.slice().sort(function () { return rnd() - 0.5; }).slice(0, 10).map(function (a) { return a.key; });
  return { ratings: r, fav: fav, rnd: rnd, height: spot ? spot.height : TALL[pos] };
}

/* --- spending ---------------------------------------------------------------- */
function bump(r, key, n) { var c = Object.assign({}, r); c[key] = A.clamp(c[key] + n); return c; }

/* training: +3, then a d12 (1 = lose it, 2-3 = -1 somewhere random) */
function train(p, key) {
  p.xp -= X.trainingCost(p.trainedThisOffseason);
  p.trainedThisOffseason += 1;
  p.spent.training += X.trainingCost(p.trainedThisOffseason - 1);
  var roll = 1 + Math.floor(p.rnd() * 12);
  if (roll === 1) { return; }
  p.ratings[key] = A.clamp(p.ratings[key] + X.TRAINING_GAIN);
  if (roll <= 3) {
    var hit = A.list[Math.floor(p.rnd() * A.list.length)].key;
    p.ratings[hit] = A.clamp(p.ratings[hit] - 1);
  }
}

function price(p, key, n) { return X.costFor(p.ratings[key], n, X.skillFactor(key, p.height)); }
function buy(p, key, n) {
  var cost = price(p, key, n);
  p.xp -= cost;
  p.spent.points += cost;
  p.ratings[key] = A.clamp(p.ratings[key] + n);
}

var STYLES = {
  smart: function (p, offseason) {
    for (var guard = 0; guard < 400; guard += 1) {
      var pos = bestPos(p.ratings).pos;
      var base = ovrAt(p.ratings, pos);
      var best = null;
      BUYABLE.forEach(function (a) {
        if (!a.weight[pos]) { return; }
        for (var n = 1; n <= 3; n += 1) {
          var cost = price(p, a.key, n);
          if (!isFinite(cost) || cost > p.xp) { break; }
          var gain = ovrAt(bump(p.ratings, a.key, n), pos) - base;
          if (gain > 0 && (!best || gain / cost > best.rate)) { best = { key: a.key, n: n, rate: gain / cost }; }
        }
      });
      if (offseason) {
        var tc = X.trainingCost(p.trainedThisOffseason);
        if (tc <= p.xp) {
          ATHLETICS.forEach(function (a) {
            if (!a.weight[pos]) { return; }
            var gain = (11 / 12) * (ovrAt(bump(p.ratings, a.key, X.TRAINING_GAIN), pos) - base) - 0.03;
            if (gain > 0 && (!best || gain / tc > best.rate)) { best = { key: a.key, train: true, rate: gain / tc }; }
          });
        }
      }
      if (!best) { return; }
      if (best.train) { train(p, best.key); } else { buy(p, best.key, best.n); }
    }
  },
  core: function (p, offseason) { lowestFirst(p, offseason, function (a, pos) { return a.weight[pos] === 3; }); },
  even: function (p, offseason) { lowestFirst(p, offseason, function (a, pos) { return a.weight[pos] >= 2; }); },
  spread: function (p, offseason) { lowestFirst(p, offseason, function () { return true; }); },
  fan: function (p, offseason) { lowestFirst(p, offseason, function (a) { return p.fav.indexOf(a.key) !== -1; }); }
};

/* the simple styles: once an offseason, train the weakest Athletics rating
   that counts; then raise the lowest skill in the style's list, one point
   at a time, while the XP lasts */
function lowestFirst(p, offseason, inList) {
  var pos = bestPos(p.ratings).pos;
  if (offseason && p.trainedThisOffseason === 0 && X.trainingCost(0) <= p.xp) {
    var ath = ATHLETICS.filter(function (a) { return a.weight[pos] > 0; })
      .sort(function (a, b) { return p.ratings[a.key] - p.ratings[b.key]; })[0];
    if (ath) { train(p, ath.key); }
  }
  var list = BUYABLE.filter(function (a) { return inList(a, pos); });
  for (var guard = 0; guard < 400; guard += 1) {
    var low = list.filter(function (a) { return p.ratings[a.key] < A.max; })
      .sort(function (a, b) { return p.ratings[a.key] - p.ratings[b.key]; })[0];
    if (!low) { return; }
    var cost = price(p, low.key, 1);
    if (cost > p.xp) { return; }
    buy(p, low.key, 1);
  }
}

/* --- one season ------------------------------------------------------------- */
function minutesFor(phase, o) {
  if (phase === 'hs') { return 30; }
  if (phase === 'college') { return Math.max(20, Math.min(34, 22 + (o - 55) * 0.6)); }
  return Math.max(8, Math.min(38, 10 + (o - 65) * 1.3));
}

function playGames(p, phase, games, style, opts) {
  var earned = 0;
  var o = ovr(p.ratings);
  for (var g = 0; g < games; g += 1) {
    if (g > 0 && g % 8 === 0) { STYLES[style](p, false); o = ovr(p.ratings); }
    var minutes = minutesFor(phase, o);
    var z = gauss(p.rnd);
    /* EGE Football: a better player has better games, graded on one scale */
    if (opts.nfl) { z += (o - 73) / 6; }
    var grade = X.gradeFor(z);
    var time = 0.6 + 0.4 * Math.min(1, minutes / 36);
    var pay = Math.round(X.phases[phase].xp * grade.mult * time * (opts.playoff ? 1.25 : 1));
    p.xp += pay;
    earned += pay;
    /* dynamic sponsor criteria: chance per game from the current ratings */
    p.deals.forEach(function (d) {
      if (d.type !== 'dynamic') { return; }
      if (p.rnd() < d.chanceNow) { p.xp += d.perHit; p.income.sponsor += d.perHit; }
    });
  }
  return earned;
}

function sponsorSeason(p, year, style) {
  /* fill open slots each offseason. The smart spender only takes deals that
     pay XP; everyone else signs whatever comes first. */
  var open = X.MAX_DEALS - p.deals.length;
  if (open > 0) {
    var offers = X.sponsorOffers({ ratings: p.ratings, year: year, exclude: p.deals.map(function (d) { return d.criterion; }) }, p.rnd, 3);
    if (style === 'smart') {
      offers = offers.filter(function (o) { return o.pays === 'xp'; })
        .sort(function (a, b) { return b.expectedPerSeason - a.expectedPerSeason || b.seasons - a.seasons; });
    }
    offers.slice(0, open).forEach(function (o) {
      p.deals.push(Object.assign({ left: o.seasons }, o));
      if (o.pays === 'xp') { p.xp += o.bonus; p.income.sponsor += o.bonus; }
    });
  }
  /* only XP deals matter for development; cash deals are tracked as zero */
  p.deals.forEach(function (d) {
    if (d.pays !== 'xp') { d.perHitXp = 0; }
    var crit = X.dynamicCriteria.filter(function (c) { return c.key === d.criterion; })[0];
    d.chanceNow = crit ? crit.prob(X.statModel(p.ratings, year), X.expectedMinutes(ovr(p.ratings)), d.threshold) : 0;
    if (d.pays !== 'xp') { d.chanceNow = 0; }
  });
}

function staticDeals(p) {
  var o = ovr(p.ratings);
  p.deals.forEach(function (d) {
    if (d.type !== 'static' || d.pays !== 'xp') { return; }
    var crit = X.staticCriteria.filter(function (c) { return c.key === d.criterion; })[0];
    if (p.rnd() < crit.prob(o)) { p.xp += d.perHit; p.income.sponsor += d.perHit; }
  });
  p.deals.forEach(function (d) { d.left -= 1; });
  p.deals = p.deals.filter(function (d) { return d.left > 0; });
}

function signContract(p, year, age, style) {
  var o = ovr(p.ratings);
  var yrs = p.yearsInLeague;
  var market = X.marketValue({ ovr: o, age: age, year: year, yearsInLeague: yrs });
  var max = X.maxContract(year, yrs);
  var c = { market: market, years: age < 30 ? 3 + Math.floor(p.rnd() * 3) : 1 + Math.floor(p.rnd() * 3) };
  if (market >= max - 0.05) { c.aav = max; c.max = true; }
  else if (o < 70) { c.aav = X.vetMinimum(year); c.vetMin = true; }
  else if (style === 'smart') { c.aav = market; }
  else { c.aav = Math.round(market * (0.85 + p.rnd() * 0.2) * 10) / 10; }
  c.xp = X.salaryXP(c);
  p.contract = c;
}

function career(seed, style, opts) {
  var base = newPlayer(seed, opts.spot);
  var p = { ratings: base.ratings, height: base.height, fav: base.fav, rnd: EGE.rng('career:' + seed), xp: 0, deals: [], contract: null,
    yearsInLeague: 0, trainedThisOffseason: 0,
    income: { games: 0, salary: 0, sponsor: 0 }, spent: { points: 0, training: 0 } };
  var trail = [];
  var nbaSeasons = [];
  var phase = 'hs';
  var collegeYears = 0;
  for (var year = 1995, age = 16; age <= 37 && year <= 2018; year += 1, age += 1) {
    if (year === 1997) { phase = 'college'; }
    /* offseason */
    p.trainedThisOffseason = 0;
    var aging = X.agingFor(age);
    Object.keys(aging).forEach(function (k) { p.ratings[k] = A.clamp(p.ratings[k] - aging[k]); });
    var seasonXp = 0;
    var before = { games: p.income.games, salary: p.income.salary, sponsor: p.income.sponsor };
    if (phase === 'nba') {
      if (!p.contract || p.contract.left <= 0) {
        if (p.yearsInLeague === 0) { p.contract = { rookieScale: true, years: 4, xp: X.salaryXP({ rookieScale: true }) }; }
        else { signContract(p, year, age, style); }
        p.contract.left = p.contract.years;
      }
      p.xp += p.contract.xp;
      p.income.salary += p.contract.xp;
      p.contract.left -= 1;
      sponsorSeason(p, year, style);
    }
    STYLES[style](p, true);
    var o0 = ovr(p.ratings);
    var games = X.phases[phase].games;
    p.income.games += playGames(p, phase, games, style, opts);
    if (phase === 'nba' && p.rnd() < 0.5) { p.income.games += playGames(p, phase, 6 + Math.floor(p.rnd() * 11), style, { nfl: opts.nfl, playoff: true }); }
    if (phase === 'nba') { staticDeals(p); }
    /* the summer camp after the junior year (js/camps.js): one of the five
       at random, its XP score 3 or 5, the showcases paid by the week */
    if (year === 1995) {
      var camp = [[3, true], [3, true], [5, false], [3, false], [5, false]][Math.floor(p.rnd() * 5)];
      var campXp = X.campXp(camp[0], camp[1] ? gauss(p.rnd) : null);
      p.xp += campXp;
      p.income.games += campXp;
    }
    STYLES[style](p, false);
    seasonXp = (p.income.games - before.games) + (p.income.salary - before.salary) + (p.income.sponsor - before.sponsor);
    var o = ovr(p.ratings);
    trail.push({ year: year, age: age, phase: phase, ovr: o });
    if (phase === 'nba') {
      nbaSeasons.push({ age: age, ovr: o0, xp: seasonXp, games: p.income.games - before.games,
        salary: p.income.salary - before.salary, sponsor: p.income.sponsor - before.sponsor });
      p.yearsInLeague += 1;
    }
    if (phase === 'college') {
      collegeYears += 1;
      if (o >= 70 || collegeYears >= 4) { phase = 'nba'; trail[trail.length - 1].declared = true; }
    }
  }
  return { trail: trail, nba: nbaSeasons, income: p.income, spent: p.spent };
}

/* --- run and report ------------------------------------------------------------- */
function mean(a) { return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : NaN; }
function fmt(n, d) { return isFinite(n) ? n.toFixed(d === undefined ? 1 : d) : '  -'; }
function pad(s, n) { s = String(s); while (s.length < n) { s = ' ' + s; } return s; }

function runAll(opts) {
  var out = {};
  Object.keys(STYLES).forEach(function (style) {
    var careers = [];
    for (var i = 0; i < RUNS; i += 1) { careers.push(career(i, style, opts)); }
    out[style] = careers;
  });
  return out;
}

function at(c, test) { var t = c.trail.filter(test)[0]; return t ? t.ovr : NaN; }
function summarize(careers) {
  var s = {};
  s.hsJr = mean(careers.map(function (c) { return at(c, function (t) { return t.age === 16; }); }));
  s.hsSr = mean(careers.map(function (c) { return at(c, function (t) { return t.age === 17; }); }));
  s.col1 = mean(careers.map(function (c) { return at(c, function (t) { return t.age === 18; }); }));
  s.entry = mean(careers.map(function (c) { return at(c, function (t) { return t.declared; }); }));
  s.entryAge = mean(careers.map(function (c) { var t = c.trail.filter(function (x) { return x.declared; })[0]; return t ? t.age + 1 : NaN; }));
  [23, 25, 27, 29, 31, 33, 35].forEach(function (age) {
    s['a' + age] = mean(careers.map(function (c) { return at(c, function (t) { return t.age === age; }); }));
  });
  var peaks = careers.map(function (c) { return Math.max.apply(null, c.trail.map(function (t) { return t.ovr; })); });
  s.peak = mean(peaks);
  s.peakMax = Math.max.apply(null, peaks);
  s.peakAge = mean(careers.map(function (c) {
    var m = Math.max.apply(null, c.trail.map(function (t) { return t.ovr; }));
    return c.trail.filter(function (t) { return t.ovr === m; })[0].age;
  }));
  s.p90 = peaks.filter(function (v) { return v >= 90; }).length / peaks.length;
  s.p95 = peaks.filter(function (v) { return v >= 95; }).length / peaks.length;
  s.p99 = peaks.filter(function (v) { return v >= 99; }).length / peaks.length;
  var seasons = [].concat.apply([], careers.map(function (c) { return c.nba; }));
  s.nbaXp = mean(seasons.map(function (x) { return x.xp; }));
  s.nbaGames = mean(seasons.map(function (x) { return x.games; }));
  s.nbaSalary = mean(seasons.map(function (x) { return x.salary; }));
  s.nbaSponsor = mean(seasons.map(function (x) { return x.sponsor; }));
  s.seasons = seasons;
  return s;
}

/* XP a season by overall, all styles together: does a better player earn more? */
function incomeByOvr(all) {
  var seasons = [];
  Object.keys(all).forEach(function (k) { seasons = seasons.concat(all[k].seasons); });
  var bands = [[60, 70], [70, 75], [75, 80], [80, 85], [85, 90], [90, 100]];
  return bands.map(function (b) {
    var s = seasons.filter(function (x) { return x.ovr >= b[0] && x.ovr < b[1]; });
    return { band: b[0] + '-' + (b[1] - 1), n: s.length, xp: mean(s.map(function (x) { return x.xp; })),
      games: mean(s.map(function (x) { return x.games; })), salary: mean(s.map(function (x) { return x.salary; })),
      sponsor: mean(s.map(function (x) { return x.sponsor; })) };
  });
}

function report(title, all) {
  var sums = {};
  Object.keys(all).forEach(function (k) { sums[k] = summarize(all[k]); });
  console.log('\n' + title + ' (' + RUNS + ' careers per style, same luck for each style)\n');
  console.log('overall at the end of each season');
  console.log('style    HS jr HS sr  Col1 Entry (age)   23    25    27    29    31    33    35 | peak (age)  best  90+  95+  99');
  Object.keys(sums).forEach(function (k) {
    var s = sums[k];
    console.log(pad(k, 6) + '  ' + [s.hsJr, s.hsSr, s.col1, s.entry].map(function (v) { return pad(fmt(v), 5); }).join(' ') +
      ' (' + fmt(s.entryAge) + ') ' + [s.a23, s.a25, s.a27, s.a29, s.a31, s.a33, s.a35].map(function (v) { return pad(fmt(v), 5); }).join(' ') +
      ' | ' + pad(fmt(s.peak), 4) + ' (' + fmt(s.peakAge) + ') ' + pad(s.peakMax, 4) + ' ' +
      [s.p90, s.p95, s.p99].map(function (v) { return pad(Math.round(v * 100) + '%', 4); }).join(' '));
  });
  console.log('\nNBA XP a season: total (games / salary / sponsors)');
  Object.keys(sums).forEach(function (k) {
    var s = sums[k];
    console.log(pad(k, 6) + '  ' + pad(fmt(s.nbaXp, 0), 5) + '  (' + fmt(s.nbaGames, 0) + ' / ' + fmt(s.nbaSalary, 0) + ' / ' + fmt(s.nbaSponsor, 0) + ')');
  });
  var rows = incomeByOvr(sums);
  console.log('\nNBA XP a season by overall at the start of the season, all styles');
  rows.forEach(function (r) {
    if (!r.n) { return; }
    console.log(pad(r.band, 6) + '  ' + pad(fmt(r.xp, 0), 5) + '  (' + fmt(r.games, 0) + ' / ' + fmt(r.salary, 0) + ' / ' + fmt(r.sponsor, 0) + ')  n=' + r.n);
  });
  return { sums: sums, rows: rows };
}

/* --- height: the same luck, the same spending, four builds ------------------------- */
if (args.indexOf('--heights') !== -1) {
  var missed = 0;
  var spots = [{ pos: 'PG', height: 73 }, { pos: 'SG', height: 77 }, { pos: 'SF', height: 80 }, { pos: 'C', height: 84 }];
  ['smart', 'core'].forEach(function (style) {
    console.log('\n' + style + ' spenders, ' + RUNS + ' careers a build        entering college   NBA entry   peak');
    var rows = spots.map(function (s) {
      var list = [];
      for (var i = 0; i < RUNS; i += 1) { list.push(career(i, style, { spot: s })); }
      var m = summarize(list);
      console.log(pad(Math.floor(s.height / 12) + '-' + s.height % 12 + ' ' + s.pos, 10) + pad(fmt(m.hsSr), 44) + pad(fmt(m.entry), 12) + pad(fmt(m.peak), 9));
      return m;
    });
    /* (with one price for every height the first gap is 3.4 for core
       spenders: a small forward's core skills are the quickest to raise) */
    [['hsSr', 'entering college', 3.5], ['peak', 'peak', 4]].forEach(function (k) {
      var v = rows.map(function (m) { return m[k[0]]; });
      var gap = Math.max.apply(null, v) - Math.min.apply(null, v);
      if (gap > k[2]) { missed += 1; }
      console.log((gap > k[2] ? '  MISS ' : '  ok   ') + style + ', ' + k[1] + ': best build over worst ' + fmt(gap) + ' overall (want ' + k[2] + ' or less)');
    });
  });
  console.log('\n' + (missed ? missed + ' check(s) missed' : 'all on target'));
  process.exit(missed ? 1 : 0);
}

var main = report('THIS ECONOMY', runAll({ nfl: false }));

var checks = [];
function check(label, value, lo, hi) {
  var okay = value >= lo && value <= hi;
  checks.push(okay);
  console.log((okay ? '  ok   ' : '  MISS ') + label + ': ' + fmt(value) + ' (want ' + lo + '–' + hi + ')');
}
var S = main.sums;
console.log('\nChecks (Website.md: development ladder and balance)');
check('smart, entering college (HS varsity 50 -> top recruit)', S.smart.hsSr, 57, 64);
check('smart, after college year 1 (D-I star 70-80)', S.smart.col1, 64, 72);
check('core, after college year 1 (D-I average 60+)', S.core.col1, 60, 70);
check('smart, NBA entry (average rookie 73)', S.smart.entry, 70, 77);
check('fan, NBA entry (low-end rookie 65)', S.fan.entry, 62, 72);
check('smart, peak (All-Star 90, All-NBA 90-95)', S.smart.peak, 88, 94);
check('core, peak (quality starter to fringe All-Star)', S.core.peak, 82, 90);
check('fan, peak', S.fan.peak, 74, 85);
check('smart peak minus core peak', S.smart.peak - S.core.peak, 2, 12);
check('smart peak minus fan peak', S.smart.peak - S.fan.peak, 6, 20);
check('99 overall, share of smart careers', S.smart.p99 * 100, 0, 3);
check('smart, peak age', S.smart.peakAge, 26, 31);
check('smart at 35, down from the peak', S.smart.peak - S.smart.a35, 2, 12);
var lo = main.rows.filter(function (r) { return r.band === '70-74'; })[0];
var hi = main.rows.filter(function (r) { return r.band === '85-89'; })[0];
check('XP a season, an 85-89 player over a 70-74 player', hi.xp / lo.xp, 0.9, 1.4);

/* boosters: XP back from one boosted game, by level, against the price */
function boosterReturn(kind, phase, runs) {
  var rnd = EGE.rng('booster:' + kind);
  var b = X.boosters[kind];
  var plain = 0;
  var boosted = 0;
  for (var i = 0; i < runs; i += 1) {
    plain += X.gradeFor(gauss(rnd)).mult;
    var z = rnd() < X.BOOST_ODDS ? b.band[0] + rnd() * (b.band[1] - b.band[0]) : gauss(rnd);
    boosted += X.gradeFor(z).mult;
  }
  var time = 0.6 + 0.4 * Math.min(1, (phase === 'nba' ? 30 : 32) / 36);
  return (boosted - plain) / runs * X.phases[phase].xp * time;
}
console.log('\nBoosters: XP a boosted game pays back, by level (price in brackets)');
Object.keys(X.boosters).forEach(function (k) {
  var b = X.boosters[k];
  var back = ['hs', 'college', 'nba'].map(function (ph) { return boosterReturn(k, ph, 20000); });
  console.log(pad(b.name, 15) + ' (' + b.price + ' XP)  HS ' + fmt(back[0], 0) + '  college ' + fmt(back[1], 0) + '  NBA ' + fmt(back[2], 0));
  check(b.name + ': best payback as a share of its price, under 1', Math.max.apply(null, back) / b.price, 0, 0.95);
});

if (NFL) {
  var nfl = report('EGE FOOTBALL RULES (game pay graded on one league scale)', runAll({ nfl: true }));
  var nlo = nfl.rows.filter(function (r) { return r.band === '70-74'; })[0];
  var nhi = nfl.rows.filter(function (r) { return r.band === '85-89'; })[0];
  console.log('\nUnder football rules an 85-89 player earns ' + fmt(nhi.xp / nlo.xp, 2) + 'x what a 70-74 player does (this economy: ' + fmt(hi.xp / lo.xp, 2) + 'x).');
}

var failed = checks.filter(function (c) { return !c; }).length;
console.log('\n' + (failed ? failed + ' check(s) missed' : 'all on target'));
process.exitCode = failed ? 1 : 0;
