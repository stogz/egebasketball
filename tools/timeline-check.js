/* ==========================================================================
   EGE in the NBA: timeline checks
     node tools/timeline-check.js

   Checks js/timeline.js, js/draft.js and the career layer in js/data.js
   against the spec (Website.md, Timeline) and the real calendar:
   - every season 1995-96 to 2018-19 has a sane calendar: drafts in June,
     early entry 60 days out, withdrawal 10 days out, the 1998 and 2011
     lockouts, 29 teams until Charlotte in 2004;
   - the six graduate in 1997, play college in 1997-98, and can first be
     drafted in 1998 (one-and-done), each on his own road;
   - the front offices fit the era: almost no high-volume three-point
     offenses at the start, ramping up toward 2010, and post scorers worth
     more in 1997 than in 2016;
   - the lottery draws with the era's odds;
   - the site at each preview date reads the right phase.
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var FILES = ['js/config.js', 'js/rng.js', 'js/timeline.js', 'js/attributes.js', 'js/franchises.js', 'js/identities.js',
  'js/lineup.js', 'js/economy.js', 'js/management.js', 'js/league.js', 'js/schools.js', 'js/draft.js',
  'js/real-data.js', 'js/real.js', 'js/sim-model.js', 'js/game.js', 'js/highschool.js', 'js/class-1997.js', 'js/prospects.js', 'js/streaks.js', 'js/camps.js', 'js/sample-data.js', 'js/data.js'];

/* a fresh copy of the site's scripts, at a preview date, with saved data */
function boot(preview, saved) {
  var store = {};
  if (preview) { store['ege.timeline.preview'] = preview; }
  if (saved) { store['ege.demo.v2'] = JSON.stringify(saved); }
  var localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; }
  };
  var sandbox = { window: { localStorage: localStorage }, Math: Math, Date: Date, JSON: JSON, Promise: Promise, console: console };
  vm.createContext(sandbox);
  FILES.forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f });
  });
  return { EGE: sandbox.window.EGE, store: store };
}

var results = [];
function check(label, pass, detail) {
  results.push({ label: label, pass: !!pass, detail: detail || '' });
}
function mean(xs) { return xs.reduce(function (s, v) { return s + v; }, 0) / xs.length; }
function iso(t) { return t ? t.toISOString().slice(0, 10) : '—'; }

(async function () {
  var t0 = Date.now();
  var E = boot('rookie').EGE;
  var T = E.timeline;
  var I = E.identities;
  var M = E.management;

  /* --- calendar ------------------------------------------------------------------- */
  var bad = [];
  for (var y = T.first; y <= T.last; y += 1) {
    var c = T.college(y);
    var h = T.highSchool(y);
    if (c.title.getUTCDay() !== 1 || c.finalFour >= c.title || c.selection >= c.tourney) { bad.push(y + ' college'); }
    if (h.state.getUTCMonth() !== 2 || h.opening.getUTCMonth() !== 10) { bad.push(y + ' high school'); }
    if (y < T.nbaFirst) { continue; }
    var n = T.nba(y);
    var d = n.draft;
    if (d.date.getUTCMonth() !== 5) { bad.push(y + ' draft ' + iso(d.date)); }
    if (T.daysBetween(d.earlyEntry, d.date) !== 60 || T.daysBetween(d.withdraw, d.date) !== 10) { bad.push(y + ' deadlines'); }
    if (!(n.lottery.date < d.date && n.playoffs.start > n.end && n.end > n.opening && n.tradeDeadline < n.end)) { bad.push(y + ' order'); }
    if (n.teams !== (y >= 2004 ? 30 : 29) || n.lottery.teams !== (y >= 2004 ? 14 : 13)) { bad.push(y + ' teams'); }
    var games = y === 1998 ? 50 : (y === 2011 ? 66 : 82);
    if (n.games !== games) { bad.push(y + ' games ' + n.games); }
    var month = n.opening.getUTCMonth();
    if (y === 1998 ? month !== 1 : (y === 2011 ? month !== 11 : (month !== 9 && month !== 10))) { bad.push(y + ' opening ' + iso(n.opening)); }
    if (d.ageRule !== (d.year >= 2006)) { bad.push(y + ' age rule'); }
  }
  check('Every season\'s calendar is sane, 1995-96 to 2018-19 (drafts in June, deadlines, lockouts, 29 then 30 teams)', !bad.length,
    bad.length ? bad.join(', ') : '1998 draft ' + iso(T.nba(1997).draft.date) + ', declare by ' + iso(T.nba(1997).draft.earlyEntry) +
      ', withdraw by ' + iso(T.nba(1997).draft.withdraw) + '; 1998-99 opens ' + iso(T.nba(1998).opening) + ' (50 games); 2011-12 opens ' + iso(T.nba(2011).opening) + ' (66)');

  /* --- the six's road ------------------------------------------------------------- */
  var none = { declared: {} };
  var oneAndDone = { declared: { 1998: true }, drafted: { year: 1998 } };
  var back = { declared: { 1998: 'withdrew' }, withdrew: [1998] };
  var road = [
    T.stage(none, 1995).classYear === 'Junior', T.stage(none, 1996).classYear === 'Senior',
    T.stage(none, 1997).level === 'college' && T.stage(none, 1997).classYear === 'Freshman',
    T.eligibility(none, 1997).status === 'too-early', T.eligibility(none, 1998).status === 'early',
    T.eligibility(none, 2001).status === 'automatic',
    T.stage(oneAndDone, 1998).level === 'nba', T.eligibility(oneAndDone, 1999).status === 'gone',
    T.eligibility(back, 1999).status === 'early' && T.eligibility(back, 1999).canReturn === false,
    T.stage(back, 1998).classYear === 'Sophomore'
  ];
  check('The road: juniors in 1995-96, class of 1997, college in 1997-98, one-and-done from 1998, automatic after four seasons, one withdrawal',
    road.every(Boolean), road.map(function (x, i) { return x ? '' : '#' + (i + 1); }).filter(Boolean).join(' ') || '10 of 10 rules');

  /* --- era: three-point offenses and two-big lineups -------------------------------- */
  var three = {};
  var twoBig = {};
  for (var s = I.seasons.first; s <= 2018; s += 1) {
    three[s] = 0;
    twoBig[s] = 0;
    I.league(s).forEach(function (t) {
      if (t.identity.offense.key === 'three_volume') { three[s] += 1; }
      if (t.identity.spacing.key === 'two_big') { twoBig[s] += 1; }
    });
  }
  function range(a, b, m) { var xs = []; for (var k = a; k <= b; k += 1) { xs.push(m[k]); } return xs; }
  var early = range(1997, 2003, three);
  var mid = range(2004, 2008, three);
  var late = range(2012, 2016, three);
  check('Almost no high-volume three-point offenses at the start (at most 1 a season, 1997-98 to 2003-04)', Math.max.apply(null, early) <= 1,
    early.join(' '));
  check('Three-point offenses ramp up slowly toward 2010 (at most 2 a season to 2008-09, then more each stretch)',
    Math.max.apply(null, mid) <= 2 && mean(early) < mean(range(2008, 2011, three)) && mean(range(2008, 2011, three)) < mean(late),
    'avg ' + mean(early).toFixed(1) + ' (97-03), ' + mean(mid).toFixed(1) + ' (04-08), ' + mean(range(2008, 2011, three)).toFixed(1) +
      ' (08-11), ' + mean(late).toFixed(1) + ' (12-16)');
  check('Two-big lineups fade (1997-2001 average at least twice 2014-2018)', mean(range(1997, 2001, twoBig)) >= 2 * mean(range(2014, 2018, twoBig)),
    mean(range(1997, 2001, twoBig)).toFixed(1) + ' then ' + mean(range(2014, 2018, twoBig)).toFixed(1));

  /* --- era: what front offices need --------------------------------------------------- */
  function avgNeeds(year) {
    var league = E.league.sample(year, 0);
    var out = {};
    league.forEach(function (t) { M.needs(t).forEach(function (x) { out[x.key] = (out[x.key] || 0) + x.score / league.length; }); });
    return out;
  }
  var n97 = avgNeeds(1997);
  var n16 = avgNeeds(2016);
  var shifts = {
    non_shooting_post: n16.non_shooting_post - n97.non_shooting_post,
    post_scorer: n16.post_scorer - n97.post_scorer,
    spot_up_shooter: n16.spot_up_shooter - n97.spot_up_shooter,
    three_and_d: n16.three_and_d - n97.three_and_d,
    stretch_def_center: n16.stretch_def_center - n97.stretch_def_center
  };
  check('Front offices want the era\'s players: post scorers worth more in 1997-98, shooters and stretch bigs in 2016-17',
    shifts.non_shooting_post <= -10 && shifts.post_scorer < 0 && shifts.spot_up_shooter >= 5 && shifts.three_and_d >= 5 && shifts.stretch_def_center > 0,
    Object.keys(shifts).map(function (k) { return k + ' ' + Math.round(n97[k]) + '→' + Math.round(n16[k]); }).join(', '));

  /* --- the lottery ----------------------------------------------------------------------- */
  var teams = E.league.sample(1998, 50);
  var wins = {};
  var N = 20000;
  for (var i = 0; i < N; i += 1) {
    var o = E.draft.order(teams, 1999, E.rng('lotto:' + i));
    wins[o.lottery[0].seed] = (wins[o.lottery[0].seed] || 0) + 1;
  }
  var p1 = wins[1] / N;
  var p13 = (wins[13] || 0) / N;
  check('The lottery draws with the era\'s odds (1999: worst team 25.0%, 13th 0.6%)', Math.abs(p1 - 0.25) < 0.015 && Math.abs(p13 - 0.006) < 0.004,
    'worst ' + (p1 * 100).toFixed(1) + '%, 13th ' + (p13 * 100).toFixed(1) + '% over ' + N + ' draws');
  var ord = E.draft.order(teams, 1999, E.rng('order-check'));
  var after = ord.order.slice(13);
  var sorted = after.every(function (t, k) { return k === 0 || after[k - 1].w <= t.w; });
  check('Picks after the lottery go by record; 29 teams, 13 in the lottery', ord.order.length === 29 && ord.lottery.length === 13 && sorted,
    ord.order.length + ' teams, ' + ord.lottery.length + ' in the lottery, rest in order: ' + sorted);

  /* --- the site at each preview date ------------------------------------------------------ */
  var expect = { 'hs-junior': 'HS JUNIOR SEASON', signing: 'SENIOR YEAR', 'college-fr': 'FRESHMAN SEASON', declare: 'DRAFT DECISIONS', rookie: 'ROOKIE SEASON' };
  var got = [];
  for (var key in expect) {
    var b = boot(key).EGE;
    var se = await b.data.season();
    got.push(key + ': ' + se.phase + (se.phase === expect[key] ? '' : ' (WANTED ' + expect[key] + ')'));
  }
  check('Each preview date reads the right phase', got.every(function (g) { return g.indexOf('WANTED') === -1; }), got.join('; '));

  /* --- a one-and-done in the 1998 draft ------------------------------------------------------ */
  var dec = boot('declare');
  await dec.EGE.data.declareForDraft('stewart', 1998);
  var saved = JSON.parse(dec.store['ege.demo.v2']);
  var rook = boot('rookie', saved).EGE;
  var cs = await rook.data.getCareer('stewart');
  var others = await rook.data.getCareer('parr');
  check('A player who declares in 1998 is drafted in 1998, the others on their own roads', cs.drafted && cs.drafted.year === 1998 && others.drafted && others.drafted.year === 1999,
    'Stewart: ' + (cs.drafted ? cs.drafted.year + ' No. ' + cs.drafted.pick + ' ' + cs.drafted.team.abbr : 'not drafted') +
      '; Parr: ' + (others.drafted ? others.drafted.year + ' No. ' + others.drafted.pick + ' ' + others.drafted.team.abbr : 'not drafted'));

  /* --- report ----------------------------------------------------------------------------------- */
  console.log('Timeline checks (' + ((Date.now() - t0) / 1000).toFixed(1) + 's)');
  results.forEach(function (r) {
    console.log('  ' + (r.pass ? 'ok  ' : 'MISS') + ' ' + r.label + '\n         ' + r.detail);
  });
  var miss = results.filter(function (r) { return !r.pass; }).length;
  console.log('\n' + (miss ? miss + ' off target.' : 'All on target.'));
  process.exitCode = miss ? 1 : 0;
}());
