/* ==========================================================================
   EGE in the NBA: real league checks
     node tools/real-check.js

   Checks the real league (js/real-data.js from tools/build-real.js, run
   by js/real.js) against what really happened:
   - famous players of 1997-98 rate where a fan expects them;
   - team strength on paper ranks the teams like their real net rating;
   - first-round rookies average about a 73 (Sam's ladder);
   - the sim's drafts look like the real ones: front offices pick from
     scouting reports, so the real top picks still go early and no
     undrafted player goes in the top ten (no hindsight);
   - hidden potential and the real career steer progression: Dirk grows
     into a star, Nash peaks in his thirties, LeBron is still great at 33;
   - players retire when they really did (Jordan after 1997-98), and
     draft-and-stash picks stay abroad until they really came over;
   - the league keeps the real league's shape every season to 2018-19:
     full rosters, nobody on two teams, the same spread of overalls;
   - positions are the ones they really played, and lineups keep to them:
     Shaq is a center with no second position every season, and so is
     every other center like him;
   - the salaries on the team pages (EGE.economy.capSheet): what a season
     says next year pays is what next year pays;
   - the real 1996-97 season (js/season-1996.js): every team's points,
     starts and minutes add up, and the big names have their real numbers; the
     bracket's series are as long as its teams' playoffs were;
   - the team addresses (lal98, chh98 -> noh03 -> nop14): one for every team
     and season, and each leads back to its team;
   - the same league every time (seeded).
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var FILES = ['js/config.js', 'js/rng.js', 'js/timeline.js', 'js/attributes.js', 'js/franchises.js', 'js/identities.js',
  'js/lineup.js', 'js/economy.js', 'js/management.js', 'js/league.js', 'js/schools.js', 'js/draft.js',
  'js/real-data.js', 'js/real-arcs.js', 'js/real.js', 'js/season-1996.js', 'js/past.js', 'js/sim-model.js', 'js/game.js', 'js/season.js'];

function boot() {
  var sandbox = { window: {}, Math: Math, Date: Date, JSON: JSON, Promise: Promise, console: console };
  vm.createContext(sandbox);
  FILES.forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f });
  });
  return sandbox.window.EGE;
}

var results = [];
function check(label, pass, detail) { results.push({ label: label, pass: !!pass, detail: detail || '' }); }
function mean(xs) { return xs.reduce(function (s, v) { return s + v; }, 0) / xs.length; }
function everyone(teams) { return [].concat.apply([], teams.map(function (t) { return t.roster; })); }
function find(teams, id) { return everyone(teams).filter(function (p) { return p.id === id; })[0] || null; }
function spearman(xs, ys) {
  function rank(v) {
    var o = v.map(function (x, i) { return [x, i]; }).sort(function (a, b) { return a[0] - b[0]; });
    var r = [];
    o.forEach(function (p, k) { r[p[1]] = k; });
    return r;
  }
  var a = rank(xs);
  var b = rank(ys);
  var n = xs.length;
  var d2 = a.reduce(function (s, v, i) { return s + (v - b[i]) * (v - b[i]); }, 0);
  return 1 - 6 * d2 / (n * (n * n - 1));
}

var t0 = Date.now();
var E = boot();
var R = E.real;
var D = E.realData;

check('The real data loads (29 teams in 1997-98, 22 draft classes)', R.available && Object.keys(D.league).length === 29 && Object.keys(D.drafts).length === 22,
  Object.keys(D.league).length + ' teams, ' + Object.keys(D.drafts).length + ' classes, ' + Object.keys(D.players).length + ' players');

/* --- 1997-98 ------------------------------------------------------------------------- */
var s97 = R.season(1997, 0);
var EXPECT = [
  ['jordami01', 94, 98], ['malonka01', 94, 98], ['onealsh01', 93, 98], ['robinda01', 93, 98], ['paytoga01', 92, 97],
  ['stockjo01', 90, 96], ['duncati01', 88, 95], ['garneke01', 87, 94], ['hillgr01', 90, 96], ['iversal01', 87, 94],
  ['bryanko01', 80, 89], ['nashst01', 75, 84], ['mcgratr01', 72, 82], ['rodmade01', 76, 86], ['ewingpa01', 84, 91]
];
var off = [];
var seen = EXPECT.map(function (e) {
  var p = find(s97, e[0]);
  if (!p || p.ovr < e[1] || p.ovr > e[2]) { off.push((p ? p.name + ' ' + p.ovr : e[0] + ' missing') + ' (want ' + e[1] + '-' + e[2] + ')'); }
  return p ? p.name.split(' ').pop() + ' ' + p.ovr : e[0] + ' -';
});
check('Famous players of 1997-98 rate where a fan expects them', !off.length, off.length ? off.join('; ') : seen.join(', '));

var rho = spearman(s97.map(function (t) { return t.strength; }), s97.map(function (t) { return R.net[t.id]; }));
check('Team strength on paper ranks teams like their real 1997-98 net rating (Spearman at least 0.9)', rho >= 0.9, 'Spearman ' + rho.toFixed(3));

var firsts = [];
Object.keys(D.drafts).forEach(function (y) { D.drafts[y].forEach(function (row) { if (row[5] && row[5] <= 30) { firsts.push(row[2]); } }); });
var avgFirst = mean(firsts);
check('First-round rookies average about a 73 (Sam\'s ladder), 71-75', avgFirst >= 71 && avgFirst <= 75, avgFirst.toFixed(1) + ' over ' + firsts.length + ' first-rounders');

/* --- drafts ---------------------------------------------------------------------------- */
var udTop10 = [];
var realTop10Early = 0;
var realTop10 = 0;
var lastDraft = 2008;
for (var dy = 1998; dy <= lastDraft; dy += 1) {
  var dr = R.draft(dy);
  dr.forEach(function (pk) {
    if (pk.pick <= 10 && !pk.player.realPick) { udTop10.push(dy + ' ' + pk.player.name + ' No. ' + pk.pick); }
    if (pk.player.realPick && pk.player.realPick <= 10) {
      realTop10 += 1;
      if (pk.pick <= 15) { realTop10Early += 1; }
    }
  });
}
check('Real top-ten picks still go early: at least 80% of them in the top 15 (1998-' + lastDraft + ')', realTop10Early / realTop10 >= 0.8,
  realTop10Early + ' of ' + realTop10);
check('Nobody undrafted goes in a top ten (front offices draft from scouting, not hindsight)', !udTop10.length, udTop10.join(', ') || 'none');
var d98 = R.draft(1998);
var dirk = d98.filter(function (pk) { return pk.player.id === 'nowitdi01'; })[0];
check('Front offices never see potential: Dirk\'s scouted ceiling at the 1998 draft sits well under his real 96',
  dirk && dirk.player.ceiling <= 88 && dirk.player.potential >= 94,
  dirk ? 'No. ' + dirk.pick + ' ' + dirk.team.abbr + ': scouted ' + dirk.player.scout + ', ceiling ' + dirk.player.ceiling + ', hidden potential ' + dirk.player.potential : 'not drafted');

/* --- careers --------------------------------------------------------------------------- */
function at(id, year) { var p = find(R.season(year, 0), id); return p ? p.ovr : null; }
var careers = [
  ['Dirk grows into a star (at least 91 by 2002-03)', at('nowitdi01', 2002), function (v) { return v >= 91; }],
  ['Nash peaks in his thirties (at least 91 in 2005-06, age 32)', at('nashst01', 2005), function (v) { return v >= 91; }],
  ['LeBron is still great at 33 (at least 93 in 2017-18)', at('jamesle01', 2017), function (v) { return v >= 93; }],
  ['Kobe is a star at 21 (at least 90 in 1999-00)', at('bryanko01', 1999), function (v) { return v >= 90; }],
  ['Iverson fades after his prime (under 88 in 2009-10)', at('iversal01', 2009), function (v) { return v === null || v < 88; }]
];
careers.forEach(function (c) { check(c[0], c[1] !== null && c[2](c[1]), c[1] === null ? 'not in the league' : String(c[1])); });

function plays(id, year) { return !!find(R.season(year, 0), id); }
check('Players retire when they really did: Jordan after 1997-98, Stockton after 2002-03, Malone after 2003-04',
  !plays('jordami01', 1998) && plays('stockjo01', 2002) && !plays('stockjo01', 2003) && plays('malonka01', 2003) && !plays('malonka01', 2004),
  'Jordan 1998-99: ' + plays('jordami01', 1998) + '; Stockton 2002-03/2003-04: ' + plays('stockjo01', 2002) + '/' + plays('stockjo01', 2003) +
  '; Malone 2003-04/2004-05: ' + plays('malonka01', 2003) + '/' + plays('malonka01', 2004));

function stashed(id, year) {
  return R.season(year, 0).filter(function (t) { return (t.stash || []).some(function (p) { return p.id === id; }); })[0] || null;
}
var ak = stashed('kirilan01', 1999);
var mg = stashed('ginobma01', 2000);
check('Draft-and-stash picks stay abroad until they really came over (Kirilenko 2001-02, Ginobili 2002-03)',
  ak && !plays('kirilan01', 1999) && plays('kirilan01', 2001) && mg && !plays('ginobma01', 2001) && plays('ginobma01', 2002),
  'Kirilenko: rights with ' + (ak ? ak.abbr : 'nobody') + ' in 1999-00, plays 2001-02: ' + plays('kirilan01', 2001) +
  '; Ginobili: rights with ' + (mg ? mg.abbr : 'nobody') + ' in 2000-01, plays 2002-03: ' + plays('ginobma01', 2002));

/* --- the league's shape ---------------------------------------------------------------- */
var bad = [];
var shape = [];
for (var y = 1997; y <= 2018; y += 1) {
  var s = R.season(y, 0);
  var all = everyone(s);
  var ids = {};
  var dup = 0;
  all.forEach(function (p) { if (ids[p.id]) { dup += 1; } ids[p.id] = true; });
  var ovrs = all.map(function (p) { return p.ovr; }).sort(function (a, b) { return b - a; });
  var sizes = s.map(function (t) { return t.roster.length; });
  var teams = y >= 2004 ? 30 : 29;
  var problems = [];
  if (s.length !== teams) { problems.push(s.length + ' teams'); }
  if (dup) { problems.push(dup + ' on two teams'); }
  if (Math.min.apply(null, sizes) < 13 || Math.max.apply(null, sizes) > 15) { problems.push('rosters ' + Math.min.apply(null, sizes) + '-' + Math.max.apply(null, sizes)); }
  if (ovrs[29] < 86 || ovrs[29] > 91) { problems.push('30th best ' + ovrs[29]); }
  if (ovrs[299] < 67 || ovrs[299] > 75) { problems.push('300th ' + ovrs[299]); }
  if (ovrs[0] > 99) { problems.push('top ' + ovrs[0]); }
  if (problems.length) { bad.push(y + ': ' + problems.join(', ')); }
  if (y % 7 === 0 || y === 2018) { shape.push(y + ' best ' + ovrs[0] + ', 30th ' + ovrs[29] + ', 100th ' + ovrs[99] + ', 300th ' + ovrs[299]); }
}
check('Every season to 2018-19 keeps the real league\'s shape: 29/30 teams of 13-15, nobody on two teams, 30th best 86-91, 300th 67-75',
  !bad.length, bad.length ? bad.join('; ') : shape.join('; '));

var X = E.economy;
var kept = 0;
var offPay = [];
for (var cy = 1997; cy < 2018; cy += 1) {
  var after = {};
  R.season(cy + 1, 0).forEach(function (t) { t.roster.forEach(function (p) { after[p.id + t.id] = p; }); });
  R.season(cy, 0).forEach(function (t) {
    var sheet = X.capSheet(t.roster, cy);
    if (Math.abs(sheet.payroll - t.roster.reduce(function (s, p) { return s + p.contract.aav; }, 0)) > 0.001) { offPay.push(cy + ' ' + t.id + ' payroll'); }
    sheet.rows.forEach(function (r) {
      var q = after[r.p.id + t.id];
      if (!q || !r.pay[1]) { return; }
      kept += 1;
      if (q.contract.aav !== r.pay[1] || q.contract.years !== r.p.contract.years - 1) { offPay.push(cy + ' ' + r.p.name); }
    });
  });
}
check('Salaries roll forward: next season pays what the team page said it would', !offPay.length && kept > 3000, offPay.length ? offPay.slice(0, 5).join('; ') : kept + ' contracts, 1997-98 to 2018-19');
check('Salary floor: 75% of the cap, 85% in 2011-12 and 2012-13, 90% since',
  [[1997, 20.2], [2009, 43.3], [2011, 49.3], [2012, 49.3], [2013, 52.8], [2018, 91.7]].every(function (f) { return Math.abs(X.salaryFloor(f[0]) - f[1]) < 0.06; }),
  [1997, 2009, 2011, 2013, 2018].map(function (y) { return y + ' ' + X.fmtMillions(X.salaryFloor(y)); }).join(', '));


/* his second position in the real 1996-97 */
function second96(id) {
  return E.franchises.forSeason(1996).map(function (f) { return E.past.team(f.id).roster.filter(function (p) { return p.id === id; })[0]; }).filter(Boolean)[0].pos2;
}

/* --- positions and lineups --------------------------------------------------------------- */
var SPOT = E.attributes.positions;
var spots = { all: 0, his: 0, shaq: [], odd: [] };
for (var yp = 1997; yp <= 2018; yp += 1) {
  R.season(yp, 0).forEach(function (t) {
    t.roster.forEach(function (p) {
      if (SPOT.indexOf(p.pos) === -1 || p.pos2 === p.pos || (p.pos2 !== null && SPOT.indexOf(p.pos2) === -1)) { spots.odd.push(p.name + ' ' + p.pos + '/' + p.pos2); }
    });
    E.game.rotation(t.roster).slice(0, 5).forEach(function (p, i) {
      spots.all += 1;
      if (p.pos === SPOT[i] || p.pos2 === SPOT[i]) { spots.his += 1; }
      if (p.pos === 'C' && !p.pos2 && i !== 4) { spots.odd.push(p.name + ' starts at ' + SPOT[i] + ' in ' + yp); }
      if (p.id === 'onealsh01') { spots.shaq.push(yp + ' ' + p.pos + (p.pos2 || '')); }
    });
  });
}
check('Everyone starts at a position he really played (at least 90% of starters), and a center with no second position only at center',
  !spots.odd.length && spots.his / spots.all >= 0.9, Math.round(spots.his / spots.all * 1000) / 10 + '% of ' + spots.all + ' starters. ' + spots.odd.slice(0, 5).join(', '));
check('Shaq is always a center, with no second position', spots.shaq.length >= 10 && spots.shaq.every(function (x) { return x.slice(5) === 'C'; }) && !second96('onealsh01'),
  spots.shaq.length + ' seasons as a starter');

/* --- 1996-97, and the addresses -------------------------------------------------------- */
var F = E.franchises;
var P = E.past;
var offPast = [];
var st96 = P.standings();
st96.east.concat(st96.west).forEach(function (r) {
  var t = P.team(r.id);
  var s = P.stats(r.id);
  if (r.w + r.l !== 82 || !t || t.roster.length < 12 || t.five.length !== 5 || t.five.some(function (p) { return !p; })) { offPast.push(r.id + ' roster'); return; }
  var pts = 0;
  var starts = 0;
  t.roster.forEach(function (p) {
    ['rs', 'po'].forEach(function (k) {
      var x = s.players[p.id][k];
      if (x && (x.pts !== 2 * x.fgm + x.tpm + x.ftm || x.fgm > x.fga || x.tpm > x.tpa || x.ftm > x.fta || x.tpa > x.fga)) { offPast.push(p.name + ' ' + k); }
      if (x && x.gs > x.g) { offPast.push(p.name + ' started ' + x.gs + ' of ' + x.g); }
      if (x && k === 'rs') { pts += x.pts; starts += x.gs; }
    });
    if (!(p.ovr >= 50 && p.ovr <= 99) || !p.nbaId) { offPast.push(p.name); }
  });
  if (starts !== 410) { offPast.push(r.id + ' ' + starts + ' starts'); }
  /* the possessions its rating implies: every team played at 83 to 96 a game */
  var pace = pts / s.rating.off * 100 / 82;
  if (pace < 82 || pace > 97) { offPast.push(r.id + ' pace ' + pace.toFixed(1)); }
});
var mj = P.stats('chi').players.jordami01;
check('1996-97: 29 teams, everyone\'s points add up, Jordan scored 2,431 and 590', !offPast.length && st96.east.length === 15 && st96.west.length === 14 && mj.rs.pts === 2431 && mj.po.pts === 590,
  offPast.slice(0, 5).join(', '));
/* every series in the bracket against the games its teams' players played */
var br96 = P.bracket();
var offBracket = [];
var length = {};
br96.series.forEach(function (se) {
  if (!se.teams[0] || !se.teams[1] || !se.winner) { offBracket.push(se.id); return; }
  se.teams.forEach(function (t) { length[t.id] = (length[t.id] || 0) + se.teams[0].wins + se.teams[1].wins; });
});
E.franchises.forSeason(1996).forEach(function (f) {
  var list = P.stats(f.id).players;
  var most = Object.keys(list).reduce(function (n, id) { return Math.max(n, list[id].po ? list[id].po.g : 0); }, 0);
  if (most !== (length[f.id] || 0)) { offBracket.push(f.id + ' ' + most + ' games, ' + (length[f.id] || 0) + ' in the bracket'); }
});
var fin96 = br96.series[br96.series.length - 1];
check('1997 playoffs: 15 series as long as their teams\' playoffs, Bulls 4, Jazz 2', !offBracket.length && br96.champion === 'chi' && fin96.teams.map(function (t) { return t.id + t.wins; }).join() === 'chi4,uta2',
  offBracket.join(', '));
var offCode = [];
var seen = {};
for (var fy = 1996; fy <= 2019; fy += 1) {
  F.forSeason(fy).forEach(function (f) {
    var c = F.code(f.id, fy);
    var back = F.parse(c);
    if (seen[c] || !back || back.id !== f.id || back.year !== fy) { offCode.push(c); }
    seen[c] = 1;
  });
}
var SAME = [['lal98', 'lal', 1997], ['chi97', 'chi', 1996], ['chh98', 'nop', 1997], ['noh03', 'nop', 2002], ['nop14', 'nop', 2013], ['sea08', 'okc', 2007],
  ['okc09', 'okc', 2008], ['van98', 'mem', 1997], ['njn12', 'bkn', 2011], ['wsb97', 'was', 1996], ['cha98', 'nop', 1997], ['cha15', 'cha', 2014], ['lal', 'lal', null]];
SAME.forEach(function (x) { var q = F.parse(x[0]); if (!q || q.id !== x[1] || q.year !== x[2]) { offCode.push(x[0]); } });
check('Team addresses: one for each of ' + Object.keys(seen).length + ' team seasons, and they follow a franchise when it moves', !offCode.length && !F.parse('xyz98') && !F.parse('lakers'),
  offCode.join(', ') || 'chh98, noh03 and nop14 are one team; so are sea08 and okc09');

var again = boot().real;
var a = R.season(2005, 0).map(function (t) { return t.id + t.roster.map(function (p) { return p.id + p.ovr; }).join(''); }).join('|');
var b = again.season(2005, 0).map(function (t) { return t.id + t.roster.map(function (p) { return p.id + p.ovr; }).join(''); }).join('|');
check('The same league every time (seeded): 2005-06 identical on a second run', a === b);

var failed = results.filter(function (r) { return !r.pass; });
results.forEach(function (r) {
  console.log((r.pass ? '  ok   ' : '  FAIL ') + r.label);
  if (r.detail) { console.log('         ' + r.detail); }
});
console.log('\n' + (failed.length ? failed.length + ' off target.' : 'All on target.') + ' (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
process.exitCode = failed.length ? 1 : 0;
