/* ==========================================================================
   EGE in the NBA: summer camp checks
     node tools/camp-check.js [--camps N (default 60 per camp)] [--fit]

   - the five camps (js/camps.js) are Sam's: his XP / Rep / Hot Streaks
     scores, Nike invite-only at 70 Rep, the summer of 1996 after the
     junior season, Nike and ABCD the same week;
   - grading on the engine: camp weeks played for players above and below
     each camp's field land on FIT (no camp and no talent level graded
     high or low), the grades come out about 10 / 20 / 40 / 20 / 10;
   - payouts: Five-Star and Regional pay the same every time; Nike and
     ABCD swing from -5 to +15 Rep and pay XP by performance; average Rep
     follows the Rep scores (5 > 4 > 3 > 2 > 1); the 5/5 XP camps pay the
     most XP; you leave with the camp's score of streaks, hotter for a
     better week; offers: Nike more than ABCD, Five-Star almost never,
     University exactly one (Duke or Kentucky for a dominant week, never a
     blue blood for an average one), Regional none; gains shrink near 100;
   - in the data layer: sign-up rules, paid once when it ends (a sample
     pick pays nothing), Rep and offers carry it into the senior year,
     points bought before signing up count.
   --fit prints a fresh FIT for js/camps.js from the weeks it plays.
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var args = process.argv.slice(2);
function arg(name, def) { var i = args.indexOf(name); return i === -1 ? def : args[i + 1]; }
var N = Number(arg('--camps', 60));
var FITTING = args.indexOf('--fit') !== -1;

var FILES = ['js/config.js', 'js/rng.js', 'js/timeline.js', 'js/attributes.js', 'js/franchises.js', 'js/identities.js',
  'js/lineup.js', 'js/economy.js', 'js/management.js', 'js/league.js', 'js/schools.js', 'js/draft.js',
  'js/real-data.js', 'js/real.js', 'js/sim-model.js', 'js/game.js', 'js/season.js', 'js/highschool.js', 'js/class-1997.js', 'js/prospects.js', 'js/streaks.js', 'js/camps.js',
  'js/sample-data.js', 'js/data.js'];
function boot(preview, store) {
  store = store || {};
  if (preview) { store['ege.timeline.preview'] = preview; }
  var localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; }
  };
  var sandbox = { window: { localStorage: localStorage }, Math: Math, Date: Date, JSON: JSON, Promise: Promise, console: console };
  vm.createContext(sandbox);
  FILES.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f }); });
  sandbox.window.EGE.auth = { current: function () { return 'stogsdill'; } };
  return { EGE: sandbox.window.EGE, store: store };
}

var results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log('  ' + (ok ? 'ok  ' : 'MISS') + ' ' + name + (detail ? '\n         ' + detail : ''));
}
function r1(x) { return Math.round(x * 10) / 10; }
function r2(x) { return Math.round(x * 100) / 100; }
function mean(a) { return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : NaN; }
function sd(a) { var m = mean(a); return Math.sqrt(mean(a.map(function (v) { return (v - m) * (v - m); }))); }

var started = Date.now();
var EGE = boot().EGE;
var C = EGE.camps;
var X = EGE.economy;
var T = EGE.timeline;
var ST = EGE.streaks;
var SCH = EGE.schools;
var LG = EGE.league;

/* --- 1. the camps ---------------------------------------------------------------------- */
console.log('\nTHE CAMPS (Website.md)');
var SPEC = { nike: [3, 5, 2], abcd: [3, 4, 3], fivestar: [5, 2, 3], university: [3, 3, 3], regional: [5, 1, 5] };
check('Five camps with Sam\'s XP / Rep / Hot Streaks scores',
  C.list.length === 5 && C.list.every(function (c) { var s = SPEC[c.key]; return s && c.score.xp === s[0] && c.score.rep === s[1] && c.score.streaks === s[2]; }),
  C.list.map(function (c) { return c.short + ' ' + c.score.xp + '/' + c.score.rep + '/' + c.score.streaks; }).join(', '));
var invites = C.list.filter(function (c) { return c.invite; });
check('Nike is the only invite-only camp: 70 Rep',
  invites.length === 1 && invites[0].key === 'nike' && !C.eligible(C.camp.nike, 69.9).ok && C.eligible(C.camp.nike, 70).ok && C.eligible(C.camp.abcd, 1).ok,
  C.eligible(C.camp.nike, 64).why);
var juniorEnd = T.highSchool(T.classOf - 2).state;
var seniorOpen = T.highSchool(T.classOf - 1).opening;
var datesOk = C.list.every(function (c) {
  var d = C.dates(c);
  return d.opens > juniorEnd && d.closes < d.start && d.start <= d.end && d.start.getUTCFullYear() === 1996 && d.start.getUTCMonth() >= 5 && d.end < seniorOpen;
});
check('All in the summer of 1996: sign-ups open after the junior season, the camps end before the senior season; Nike and ABCD the same week',
  datesOk && T.iso(C.dates(C.camp.nike).start) === T.iso(C.dates(C.camp.abcd).start),
  'sign-ups from ' + T.iso(C.dates(C.list[0]).opens) + '; ' + C.list.map(function (c) { return c.short + ' ' + T.fmt(C.dates(c).start, false); }).join(', '));

/* --- 2. grading, on the engine ------------------------------------------------------------ */
console.log('\nGRADING (' + N + ' weeks a camp, players from 10 below the field to 8 above)');
var weeks = [];
C.list.forEach(function (camp) {
  for (var i = 0; i < N; i += 1) {
    var rnd = EGE.rng('camp-check:' + camp.key + ':' + i);
    var pos = ['PG', 'SG', 'SF', 'PF', 'C'][i % 5];
    var p = LG.makePlayer(rnd, { pos: pos, ovr: Math.round(camp.field - 10 + rnd() * 18), age: 17, id: 'me' });
    var me = { id: 'me', name: 'Me', ratings: p.ratings, ovr: p.ovr, pos: pos };
    var games = C.play(camp, me, 'check' + i);
    var g = C.grade(games.map(function (x) { return x.box; }), me.ovr, camp);
    weeks.push({ camp: camp, ovr: me.ovr, rel: me.ovr - camp.field, z: g.z, grade: g.grade.key, per32: g.per32, minutes: g.minutes });
  }
});
if (FITTING) {
  /* per32 = at[camp] + b (overall - field): one slope, each camp its own
     level (weighted by minutes, since a longer week says more) */
  var byCamp = {};
  weeks.forEach(function (w) { (byCamp[w.camp.key] = byCamp[w.camp.key] || []).push(w); });
  var wmean = function (ws, f) { var t = 0; var n = 0; ws.forEach(function (w) { t += f(w) * w.minutes; n += w.minutes; }); return t / n; };
  var sxy = 0;
  var sxx = 0;
  Object.keys(byCamp).forEach(function (k) {
    var ws = byCamp[k];
    var mx = wmean(ws, function (w) { return w.rel; });
    var my = wmean(ws, function (w) { return w.per32; });
    ws.forEach(function (w) { sxy += w.minutes * (w.rel - mx) * (w.per32 - my); sxx += w.minutes * (w.rel - mx) * (w.rel - mx); });
  });
  var slope = sxy / sxx;
  var at = {};
  Object.keys(byCamp).forEach(function (k) {
    var ws = byCamp[k];
    at[k] = r1(wmean(ws, function (w) { return w.per32; }) - slope * wmean(ws, function (w) { return w.rel; }));
  });
  var res = weeks.map(function (w) { return (w.per32 - (at[w.camp.key] + slope * w.rel)) * Math.sqrt(w.minutes / 100); });
  console.log('  FIT: { b: ' + r2(slope) + ', sd: ' + r2(sd(res)) + ', ref: 100, at: { ' + Object.keys(at).map(function (k) { return k + ': ' + at[k]; }).join(', ') + ' } }');
}
var biasText = [];
var biasOk = true;
C.list.forEach(function (camp) {
  var zs = weeks.filter(function (w) { return w.camp === camp; }).map(function (w) { return w.z; });
  if (Math.abs(mean(zs)) > 0.3 || sd(zs) < 0.8 || sd(zs) > 1.25) { biasOk = false; }
  biasText.push(camp.short + ' ' + r2(mean(zs)) + ' (sd ' + r2(sd(zs)) + ')');
});
check('FIT still matches the engine: every camp\'s weeks centre on 0 with a spread of about 1', biasOk, biasText.join(', '));
var lowZ = weeks.filter(function (w) { return w.rel < -3; }).map(function (w) { return w.z; });
var highZ = weeks.filter(function (w) { return w.rel > 3; }).map(function (w) { return w.z; });
check('Fair to every level: players below the field and above it grade the same on average',
  Math.abs(mean(lowZ)) < 0.3 && Math.abs(mean(highZ)) < 0.3, 'below: ' + r2(mean(lowZ)) + ', above: ' + r2(mean(highZ)));
var share = {};
C.grades.forEach(function (g) { share[g.key] = weeks.filter(function (w) { return w.grade === g.key; }).length / weeks.length; });
check('Grades come out about 10 / 20 / 40 / 20 / 10 (dominant to rough)',
  share.dominant > 0.05 && share.dominant < 0.17 && share.rough > 0.05 && share.rough < 0.17 && share.solid > 0.28 && share.solid < 0.52,
  C.grades.map(function (g) { return g.label + ' ' + Math.round(share[g.key] * 100) + '%'; }).join(', '));

/* --- 3. payouts ------------------------------------------------------------------------------ */
console.log('\nPAYOUTS');
var flatOk = ['fivestar', 'regional'].every(function (k) {
  var c = C.camp[k];
  var lo = { xp: C.xpFor(c, -2.5), rep: C.repMove(c, -2.5), tiers: C.streaksFor(c, -2.5, EGE.rng('a'), 'PG').map(function (s) { return s.tier; }).join() };
  var hi = { xp: C.xpFor(c, 2.5), rep: C.repMove(c, 2.5), tiers: C.streaksFor(c, 2.5, EGE.rng('b'), 'C').map(function (s) { return s.tier; }).join() };
  return lo.xp === hi.xp && lo.rep === hi.rep && lo.tiers === hi.tiers;
});
check('Five-Star and Regional pay the same every time (XP, Rep, streak tiers), however he plays', flatOk,
  'Five-Star ' + X.fmtXp(C.xpFor(C.camp.fivestar, 0)) + ', Rep +' + C.repMove(C.camp.fivestar, 0) + ', ' + C.camp.fivestar.tiers.join(' ') +
  '; Regional ' + X.fmtXp(C.xpFor(C.camp.regional, 0)) + ', Rep +' + C.repMove(C.camp.regional, 0) + ', ' + C.camp.regional.tiers.join(' '));
var swing = ['nike', 'abcd'].map(function (k) { return [C.repMove(C.camp[k], -3), C.repMove(C.camp[k], 3)]; });
check('The national showcases risk Rep: a bad week loses up to 5, a great one gains up to 15',
  swing.every(function (s) { return s[0] === -5 && s[1] <= 15; }) && swing[0][1] === 15 && C.repMove(C.camp.university, -3) >= 0,
  'Nike ' + swing[0].join(' to ') + ', ABCD ' + swing[1].join(' to ') + ', University ' + C.repMove(C.camp.university, -3) + ' to ' + C.repMove(C.camp.university, 3));
/* averages over weeks graded the way the engine grades them (z about
   normal: the FIT check above holds the engine to that) */
var avgRep = {};
var avgXp = {};
C.list.forEach(function (c) {
  var r = 0;
  var x = 0;
  var wsum = 0;
  for (var z = -4; z <= 4; z += 0.01) {
    var wt = Math.exp(-z * z / 2);
    r += wt * C.repMove(c, z);
    x += wt * C.xpFor(c, z);
    wsum += wt;
  }
  avgRep[c.key] = r / wsum;
  avgXp[c.key] = x / wsum;
});
check('Average Rep follows the Rep scores: Nike 5 > ABCD 4 > University 3 > Five-Star 2 > Regional 1',
  avgRep.nike > avgRep.abcd && avgRep.abcd > avgRep.university && avgRep.university > avgRep.fivestar && avgRep.fivestar > avgRep.regional,
  C.list.map(function (c) { return c.short + ' ' + r1(avgRep[c.key]); }).join(', '));
check('The 5/5 XP camps (Five-Star, Regional) pay the most XP; Nike and ABCD pay by performance (a rough week under half a dominant one)',
  Math.min(avgXp.fivestar, avgXp.regional) > Math.max(avgXp.nike, avgXp.abcd, avgXp.university) &&
  C.xpFor(C.camp.nike, -1.6) * 2 < C.xpFor(C.camp.nike, 1.6) && C.xpFor(C.camp.university, -2) === C.xpFor(C.camp.university, 2),
  C.list.map(function (c) { return c.short + ' ' + Math.round(avgXp[c.key]); }).join(', ') + '; Nike rough ' + C.xpFor(C.camp.nike, -1.6) + ' vs dominant ' + C.xpFor(C.camp.nike, 1.6));
var countOk = true;
var hotter = {};
['nike', 'abcd', 'university'].forEach(function (k) {
  var c = C.camp[k];
  var blaz = { lo: 0, hi: 0 };
  for (var i = 0; i < 1500; i += 1) {
    var lo = C.streaksFor(c, -1.5, EGE.rng('s-lo:' + k + i), 'SF');
    var hi = C.streaksFor(c, 1.5, EGE.rng('s-hi:' + k + i), 'SF');
    if (lo.length !== c.score.streaks || hi.length !== c.score.streaks) { countOk = false; }
    blaz.lo += lo.filter(function (s) { return s.tier !== 'hot'; }).length;
    blaz.hi += hi.filter(function (s) { return s.tier !== 'hot'; }).length;
  }
  hotter[k] = blaz.hi > blaz.lo * 1.3;
  hotter[k + 'Text'] = c.short + ' ' + Math.round(100 * blaz.lo / 1500 / c.score.streaks) + '% -> ' + Math.round(100 * blaz.hi / 1500 / c.score.streaks) + '%';
});
check('You leave with the camp\'s score of streaks; a better week makes them hotter (flaming or blazing share, rough -> dominant)',
  countOk && hotter.nike && hotter.abcd && hotter.university, [hotter.nikeText, hotter.abcdText, hotter.universityText].join(', '));

/* offers, over simulated weeks: Rep 72 for Nike, 60 for the rest, from Illinois */
var offerRate = {};
var uniOk = true;
var uniText = {};
var blue = ['duke', 'kentucky', 'kansas', 'unc', 'ucla', 'arizona', 'uconn'];
C.list.forEach(function (c) {
  var ws = weeks.filter(function (w) { return w.camp === c; });
  var got = 0;
  ws.forEach(function (w, i) {
    var g = C.gradeFor(w.z);
    var rep = c.key === 'nike' ? 72 : 60;
    var list = C.offersFor(c, g, rep + C.repDelta(c, w.z, rep), 'IL', EGE.rng('o:' + c.key + i));
    if (list.length) { got += 1; }
    if (c.key === 'university') {
      if (!list.length || list.length > 2) { uniOk = false; }
      var first = list[0];
      if (g.key === 'dominant' && ['duke', 'kentucky'].indexOf(first.id) === -1) { uniOk = false; }
      if (['solid', 'quiet', 'rough'].indexOf(g.key) !== -1 && (blue.indexOf(first.id) !== -1 || first.prestige > 3 || list.length !== 1)) { uniOk = false; }
      uniText[g.key] = first.name;
    }
  });
  offerRate[c.key] = got / ws.length;
});
var domUni = C.offersFor(C.camp.university, C.grades[0], 50, 'CA', EGE.rng('dom'));
check('Offers: Nike most often, then ABCD; Five-Star almost never; Regional never',
  offerRate.nike > offerRate.abcd && offerRate.abcd > 0.1 && offerRate.fivestar < 0.1 && offerRate.regional === 0 &&
  C.offersFor(C.camp.nike, C.grades[0], 85, 'IL', EGE.rng('n3')).length === 3,
  'weeks with an offer: ' + C.list.map(function (c) { return c.short + ' ' + Math.round(offerRate[c.key] * 100) + '%'; }).join(', '));
check('University: always an offer. Dominant: Duke or Kentucky; average or worse: a decent Division I school, never a blue blood',
  uniOk && offerRate.university === 1 && ['duke', 'kentucky'].indexOf(domUni[0].id) !== -1,
  Object.keys(uniText).map(function (k) { return k + ': ' + uniText[k]; }).join(', ') + '; a dominant 50-Rep Californian: ' + domUni[0].name);
var near = [70, 85, 95].map(function (rep) { return C.repDelta(C.camp.nike, 3, rep); });
check('A gain shrinks near 100 (Nike\'s best week at 70, 85 and 95 Rep); a loss counts in full',
  near[0] === 15 && near[1] < near[0] && near[2] <= 5 && C.repDelta(C.camp.nike, 3, 99.5) <= 0.5 && C.repDelta(C.camp.nike, -3, 95) === -5,
  near.map(function (d, i) { return [70, 85, 95][i] + ': +' + d; }).join(', '));

/* --- 4. the data layer -------------------------------------------------------------------- */
console.log('\nIN THE DATA LAYER (sample, Stogsdill)');
(async function () {
  var j = boot('hs-junior');
  var early = '';
  try { await j.EGE.data.signUpCamp('stogsdill', 'abcd'); } catch (e) { early = e.message; }
  var s = boot('hs-summer');
  var D = s.EGE.data;
  var camps = await D.getCamps('stogsdill');
  var nike = '';
  try { await D.signUpCamp('stogsdill', 'nike'); } catch (e) { nike = e.message; }
  await D.signUpCamp('stogsdill', 'fivestar');
  await D.signUpCamp('stogsdill', 'abcd');
  var picked = JSON.parse(s.store['ege.demo.v2']).users.stogsdill.camp;
  check('Sign-ups: not before the junior season ends; Nike needs 70 Rep; switch freely while it\'s open',
    /junior season ends/.test(early) && /Invite only/.test(nike) && picked.key === 'abcd' && camps.mine.baseRep < 70,
    'junior: ' + early + ' Nike at ' + Math.round(camps.mine.baseRep) + ' Rep: ' + nike);

  var w0 = (await D.getWallet('stogsdill')).xp;
  var after = boot('hs-camp', JSON.parse(JSON.stringify(s.store)));
  var A2 = after.EGE.data;
  var locked = '';
  try { await A2.signUpCamp('stogsdill', 'regional'); } catch (e) { locked = e.message; }
  var w1 = (await A2.getWallet('stogsdill')).xp;
  var w2 = (await A2.getWallet('stogsdill')).xp;
  var mine = (await A2.getCamps('stogsdill')).mine;
  var st = await A2.getStreaks('stogsdill');
  check('Once it starts you\'re locked in; when it ends it pays its XP and streaks, once',
    /already at|already started/.test(locked) && w1 === w0 + mine.camp.xp && w2 === w1 && st.owned.length === C.camp.abcd.score.streaks && mine.paid,
    'XP ' + w0 + ' -> ' + w1 + ' (' + mine.camp.grade.label + ' week), ' + st.owned.length + ' streaks; then: ' + locked);

  var rep = await A2.getRep('stogsdill');
  var campRow = rep.history.filter(function (h) { return h.camp; })[0];
  var senior = boot('hs-senior', JSON.parse(JSON.stringify(after.store)));
  var car = await senior.EGE.data.getCareer('stogsdill');
  var kept = mine.camp.offers.every(function (o) { return car.offers.some(function (x) { return x.id === o.id && x.source; }); });
  /* his place in the state (tools/prospect-check.js) pays on top of both */
  check('Rep after the camp = after the junior year + the camp; its offers are still on the list in February',
    campRow && Math.abs((campRow.rep - campRow.state) - (rep.base.grade + mine.camp.delta)) < 0.15 && kept,
    'Rep ' + rep.base.grade + ' ' + (mine.camp.delta >= 0 ? '+' : '') + mine.camp.delta + ' = ' + r1(campRow.rep - campRow.state) + ', and ' + campRow.state + ' for his place in the state; camp offers: ' +
      (mine.camp.offers.map(function (o) { return o.name; }).join(', ') || 'none') + '; February list: ' + car.offers.map(function (o) { return o.name; }).join(', '));

  /* nobody picked: the sample's pick counts but pays nothing */
  var none = boot('hs-camp');
  var nw = (await none.EGE.data.getWallet('stogsdill')).xp;
  var nc = (await none.EGE.data.getCamps('stogsdill')).mine;
  var nst = await none.EGE.data.getStreaks('stogsdill');
  check('Without a pick the sample\'s camp counts for Rep and offers, and pays nothing',
    nc.camp && nc.camp.sample && nc.camp.grade && !nc.paid && nst.owned.length === 0 && nw === JSON.parse(none.store['ege.demo.v2']).users.stogsdill.xp,
    nc.camp.name + ' (sample): ' + nc.camp.grade.label + ', Rep ' + nc.camp.delta + ', paid nothing');

  /* points bought before signing up count at the camp */
  var buy = boot('hs-summer');
  var bu = JSON.parse(JSON.stringify(buy.store));
  var key = EGE.attributes.list.filter(function (a) { return !a.trainingOnly; }).map(function (a) { return a.key; });
  await buy.EGE.data.getWallet('stogsdill');
  var saved = JSON.parse(buy.store['ege.demo.v2'] || '{"users":{}}');
  saved.users.stogsdill.xp = 50000;
  buy.store['ege.demo.v2'] = JSON.stringify(saved);
  for (var k = 0; k < key.length; k += 1) { await buy.EGE.data.buyPlan('stogsdill', { points: { [key[k]]: 4 } }); }
  await buy.EGE.data.signUpCamp('stogsdill', 'regional');
  var plain = boot('hs-summer', bu);
  await plain.EGE.data.signUpCamp('stogsdill', 'regional');
  var rb = (await boot('hs-camp', buy.store).EGE.data.getCamps('stogsdill')).mine.camp;
  var rp = (await boot('hs-camp', plain.store).EGE.data.getCamps('stogsdill')).mine.camp;
  check('Points bought before signing up count at the camp (he plays as the better player)', rb.ovr > rp.ovr,
    'overall at camp ' + rp.ovr + ' -> ' + rb.ovr + ' with +4 everywhere');

  var pass = results.filter(Boolean).length;
  console.log('\n' + (pass === results.length ? 'All on target.' : (results.length - pass) + ' of ' + results.length + ' off target.') + ' (' + Math.round((Date.now() - started) / 1000) + ' s)');
  process.exitCode = pass === results.length ? 0 : 1;
}()).catch(function (e) { console.error(e); process.exitCode = 1; });
