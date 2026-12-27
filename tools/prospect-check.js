/* ==========================================================================
   EGE in the NBA: class ranking checks
     node tools/prospect-check.js [--list] (prints the class in order)

   - the real class of 1997 (js/class-1997.js): the site's class year, real
     states, no class of 1998 juniors, nobody twice, everyone with a national
     honor ahead of everyone without one;
   - places (js/prospects.js): grades fall and stars never rise down the list;
     a higher grade never ranks lower, in the nation, the state or the
     position, and a state rank is never worse than the national one;
   - the state bonus: the most for No. 1, less below, nothing past the
     state's depth, deeper in a bigger state, less near 100, none without a
     school, and it doesn't feed back into the rank;
   - who to beat: the next players up, each really ahead, and getting the
     Rep it says passes him;
   - in the data layer: Rep = the grade + the bonus, at every step; the
     places are public and nobody else's Rep or grade is; it works at every
     date and with a high school still undecided, and live from the blank slate.
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var FILES = ['js/config.js', 'js/rng.js', 'js/timeline.js', 'js/attributes.js', 'js/franchises.js', 'js/identities.js',
  'js/lineup.js', 'js/economy.js', 'js/management.js', 'js/league.js', 'js/schools.js', 'js/draft.js',
  'js/real-data.js', 'js/real.js', 'js/sim-model.js', 'js/game.js', 'js/season.js', 'js/highschool.js', 'js/class-1997.js', 'js/prospects.js', 'js/streaks.js', 'js/camps.js',
  'js/sample-data.js', 'js/data.js'];
/* the seasons played once are kept between boots (ege.hs.v1), so every
   date after the first is quick */
var played = {};
function boot(preview, who, tweak, neon) {
  var store = { 'ege.timeline.preview': preview || 'rookie' };
  if (played.hs) { store['ege.hs.v1'] = played.hs; }
  var localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); if (k === 'ege.hs.v1') { played.hs = String(v); } },
    removeItem: function (k) { delete store[k]; }
  };
  var sandbox = { window: { localStorage: localStorage, EGE: neon ? { neon: neon } : undefined }, Math: Math, Date: Date, JSON: JSON, Promise: Promise, console: console };
  vm.createContext(sandbox);
  FILES.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f }); });
  var EGE = sandbox.window.EGE;
  EGE.auth = { current: function () { return who === undefined ? 'stewart' : who; }, isAdmin: function () { return true; } };
  if (tweak) { tweak(EGE); }
  return EGE;
}

var results = [];
function check(name, ok, detail) {
  results.push(!!ok);
  console.log('  ' + (ok ? 'ok  ' : 'MISS') + ' ' + name + (detail ? '\n         ' + detail : ''));
}
var started = Date.now();
var EGE = boot();
var P = EGE.prospects;
var L = P.list;

/* --- 1. the class ------------------------------------------------------------------------- */
console.log('\nTHE CLASS OF 1997');
if (process.argv.indexOf('--list') !== -1) {
  L.forEach(function (p) { console.log('  ' + (p.exact ? 'No. ' : 'about ') + p.place + '  ' + p.name + ' (' + p.pos + ', ' + p.school + ', ' + p.state + ')  ' + p.stars + '★  ' + P.honorText(p)); });
}
var names = {};
L.forEach(function (p) { names[p.name] = (names[p.name] || 0) + 1; });
var JUNIORS = ['JaRon Rush', 'Korleone Young', 'Corey Maggette', 'Ronald Curry', 'Mike Miller', 'Jeff Boschee'];
check('It\'s the six\'s class: they finish high school in the spring of the class year', P.classOf === 1997 && EGE.timeline.classOf === P.classOf, 'class of ' + EGE.timeline.classOf);
check('Real states and positions, a school for everyone, nobody twice, no juniors (class of 1998)',
  L.every(function (p) { return P.states[p.state] && EGE.attributes.positions.indexOf(p.pos) !== -1 && p.school && p.city && (p.height === null || (p.height >= 66 && p.height <= 88)); }) &&
  Object.keys(names).length === L.length && !JUNIORS.some(function (n) { return names[n]; }),
  L.length + ' players from ' + Object.keys(L.reduce(function (o, p) { o[p.state] = 1; return o; }, {})).length + ' states');
check('A McDonald\'s All-American is ahead of everyone without a national honor; places and grades run down the list',
  L.every(function (p, i) { return !i || (p.place > L[i - 1].place && p.grade < L[i - 1].grade && p.stars <= L[i - 1].stars && !(p.national && !L[i - 1].national)); }) &&
  L.slice(0, P.ranked).every(function (p, i) { return p.place === i + 1; }),
  P.ranked + ' ranked by national honors; the top five: ' + L.slice(0, 5).map(function (p) { return p.name; }).join(', '));

/* --- 2. where a grade ranks --------------------------------------------------------------- */
console.log('\nWHERE A GRADE RANKS');
var STATES = ['CA', 'IL', 'NC', 'WA', 'WY'];
var bad = [];
STATES.forEach(function (st) {
  var last = null;
  for (var g = 99; g >= 0; g -= 0.5) {
    var s = P.standings([{ id: 'me', grade: g, state: st, pos: 'SG' }]).me;
    if (last && (s.nation.rank < last.nation.rank || s.inState.rank < last.inState.rank || s.position.rank < last.position.rank || s.stars > last.stars)) { bad.push(st + ' ' + g); }
    if (s.inState.rank > s.nation.rank || s.position.rank > s.nation.rank) { bad.push(st + ' ' + g + ' state or position past the nation'); }
    last = s;
  }
});
check('A higher grade never ranks lower, and nobody is lower in his state or at his position than in the nation', !bad.length, bad.slice(0, 3).join(', ') || 'every half point, 0 to 99, in ' + STATES.join(', '));
var at = function (g, st) { return P.standings([{ id: 'me', grade: g, state: st, pos: 'SG' }]).me; };
check('Rep\'s ladder still reads right: 70 (the Nike invitation) is about No. 150, 80 about No. 50, 88 about No. 10',
  Math.abs(at(70, 'CA').nation.rank - 150) <= 5 && Math.abs(at(80, 'CA').nation.rank - 50) <= 3 && Math.abs(at(88, 'CA').nation.rank - 10) <= 1,
  [88, 80, 70, 60, 50, 30].map(function (g) { return g + ': ' + at(g, 'CA').nation.text; }).join(', '));

/* --- 3. the state bonus -------------------------------------------------------------------- */
console.log('\nTHE STATE BONUS');
check('The most for No. 1, less for each place below, nothing past the state\'s depth; a bigger state pays deeper',
  Object.keys(P.states).every(function (st) {
    var d = P.depthOf(st);
    for (var i = 1; i <= d; i += 1) { if (!(P.bonusFor(i, st) > P.bonusFor(i + 1, st))) { return false; } }
    return P.bonusFor(1, st) === P.BONUS.top && P.bonusFor(d + 1, st) === 0;
  }) && P.depthOf('CA') > P.depthOf('IL') && P.depthOf('IL') > P.depthOf('WA') && P.depthOf('WA') > P.depthOf('WY'),
  STATES.map(function (st) { return st + ' ' + P.depthOf(st) + ' deep'; }).join(', '));
check('It counts less near 100, and there\'s none (and no state rank) without a school',
  P.payFor(50, 1, 'WA') === P.BONUS.top && P.payFor(75, 1, 'WA') < P.BONUS.top && P.payFor(97, 1, 'WA') < 1 && at(80, '').bonus === 0 && at(80, '').inState === null && at(80, '').nation.rank > 1,
  'No. 1 in Washington at 50, 75, 90 and 97: ' + [50, 75, 90, 97].map(function (g) { return '+' + P.payFor(g, 1, 'WA'); }).join(', '));

/* --- 4. who to beat ------------------------------------------------------------------------- */
var six = [{ id: 'a', name: 'A', grade: 78, state: 'CA', pos: 'PG' }, { id: 'b', name: 'B', grade: 79, state: 'CA', pos: 'SG' }, { id: 'c', name: 'C', grade: 60, state: 'WA', pos: 'C' }];
var t = P.targets(six, 'a', 3);
var passes = ['nation', 'state', 'position'].every(function (k) {
  return t[k].length && t[k].every(function (o) {
    var before = P.board(six).filter(function (x) { return x.id === o.id; })[0];
    var me2 = Object.assign({}, six[0], { grade: Math.round((six[0].grade + o.gap + 0.05) * 100) / 100 });
    var brd = P.board([me2, six[1], six[2]]);
    return before.grade >= 78 && brd.findIndex(function (x) { return x.id === 'a'; }) < brd.findIndex(function (x) { return x.id === o.id; });
  });
});
check('Who to beat: the nearest ahead first, and the Rep it asks for passes him; one of the six can be the one to beat',
  passes && t.nation[0].gap <= t.nation[1].gap && t.state.every(function (o) { return o.state === 'CA'; }) && t.position.every(function (o) { return o.pos === 'PG'; }) && t.state.some(function (o) { return o.id === 'b'; }),
  'at 78 in California: ' + t.state.map(function (o) { return o.name + ' +' + o.gap; }).join(', '));

var need = P.toBonus(six, 'c');
var lifted = function (by) { return P.standings([six[0], six[1], Object.assign({}, six[2], { grade: Math.round((six[2].grade + by) * 10) / 10 })]).c; };
check('How far off the state bonus he is: that much more pays, a tenth less doesn\'t', need > 0 && lifted(need).bonus > 0 && lifted(need - 0.1).bonus === 0,
  '60 in Washington: ' + lifted(0).inState.text + ', +' + need + ' to get into the top ' + lifted(0).depth);

/* --- 5. the data layer ------------------------------------------------------------------------ */
console.log('\nIN THE DATA LAYER');
(async function () {
  var ids = EGE.sample.players.map(function (p) { return p.id; });
  var lines = [];
  var sums = true;
  var agree = true;
  var secret = true;
  var steady = true;
  for (var d of ['hs-junior', 'hs-summer', 'hs-camp', 'signing', 'hs-senior']) {
    var E = boot(d);
    var rep = await E.data.getRep('stewart');
    var rk = await E.data.getRankings('stewart');
    var c = await E.data.getCareer('stewart');
    sums = sums && Math.abs(rep.exact - (rep.standing.grade + rep.standing.bonus)) < 0.11 && rep.history.every(function (h) { return h.rep >= 0 && h.rep <= 100 && h.state >= 0; }) &&
      Math.abs(rep.history[rep.history.length - 1].rep - rep.exact) < 0.01;
    /* his rank is his grade's: the bonus isn't in it */
    steady = steady && rk.mine.standing.nation.rank === rep.standing.nation.rank && rk.mine.standing.grade === rep.standing.grade;
    agree = agree && rk.six.length === 6 && rk.six.filter(function (o) { return o.id === 'stewart'; })[0].standing.nation.text === c.classRank.nation.text &&
      rk.board.filter(function (o) { return o.six; }).length === 6;
    var others = JSON.stringify([rk.six, rk.board.filter(function (o) { return o.six; }), rk.mine.targets.nation.concat(rk.mine.targets.position, rk.mine.targets.state || []).filter(function (o) { return o.six; }), c.classRank]);
    secret = secret && !/"(grade|bonus|gap|rep)"/.test(others);
    var guest = await boot(d, null).data.getRankings(null);
    var other = await boot(d, 'parr').data.getRankings('stewart');
    secret = secret && guest.mine === null && other.mine === null && guest.six.length === 6;
    lines.push(d + ': ' + rep.rep + ' Rep (' + rep.standing.grade + ' + ' + rep.standing.bonus + '), ' + rep.standing.nation.text + ', ' + (rep.standing.inState ? rep.standing.inState.text + ' in ' + rep.standing.state : 'no state'));
  }
  check('At every high-school date, Rep = the grade + the state bonus, the last step of its history', sums && steady, lines.join('\n         '));
  check('The rankings, the player card and the class list agree', agree);
  check('Anyone sees the places; nobody sees someone else\'s Rep, grade or gap', secret);

  /* the state bonus reaches everything Rep does: the same player in a small state */
  var mean = function (E2) { return Promise.all(ids.map(function (id) { E2.auth.current = function () { return id; }; return E2.data.getRep(id); })); };
  var reps = await mean(boot('hs-senior'));
  check('It works for all six', reps.every(function (r) { return r && r.standing && r.rep >= 1 && r.rep <= 100; }),
    reps.map(function (r, i) { return ids[i] + ' ' + r.rep + ' (' + r.standing.nation.text + ', state +' + r.standing.bonus + ')'; }).join(', '));

  /* a high school still undecided */
  var un = boot('hs-senior', 'stewart', function (E3) {
    var real = E3.schools.highSchoolOf;
    E3.schools.highSchoolOf = function (id) { var h = real(id); return id === 'stewart' ? Object.assign({}, h, { state: '', city: '', undecided: true }) : h; };
  });
  var ur = await un.data.getRankings('stewart');
  var urep = await un.data.getRep('stewart');
  check('A high school still undecided: a national and a position rank, no state rank, no bonus, and the same grade as with one',
    urep.standing.grade === reps[ids.indexOf('stewart')].standing.grade &&
    ur.mine.standing.inState === null && ur.mine.targets.state === null && urep.standing.bonus === 0 && ur.mine.standing.nation.rank > 0 &&
    ur.board.filter(function (o) { return o.id === 'stewart'; })[0].school === 'High school undecided', ur.mine.standing.nation.text + ', ' + ur.mine.standing.position.text + ' at ' + ur.mine.standing.pos);

  /* live: everyone starts at all 25s, and the admin has published 16 junior
     games and one senior one; Clark has the numbers */
  var box = function (pts) { return { sec: 1700, starter: true, pts: pts, fgm: pts / 2, fga: pts, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 1, dreb: 4, ast: 4, stl: 2, blk: 0, tov: 2, pf: 2 }; };
  var weeks = function (n) {
    var games = {};
    ids.forEach(function (id) {
      games[id] = [];
      for (var i = 1; i <= n; i += 1) { games[id].push({ n: i, home: true, us: 60, them: 50, won: true, opp: 48, box: box(id === 'clark' ? 30 : 4) }); }
    });
    return { weeks: n, games: games };
  };
  var league = { settings: { date: '1996-12-20' }, 'hs:1995': weeks(16), 'hs:1996': weeks(1) };
  var liveE = function (league2) {
    return boot(null, 'clark', function (E4) { E4.timeline.forceDate(league2.settings.date); }, {
      live: true, me: 'clark', admin: false, players: {}, onChange: function () {}, saveIds: function () { return []; }, saveState: function () { return null; },
      savePlayer: function () {}, leagueState: function (k) { return league2[k] || null; } });
  };
  var lv = liveE(league);
  var lr = await lv.data.getRep('clark');
  var lk = await lv.data.getRankings('clark');
  var fresh = await liveE({ settings: { date: '1995-11-10' } }).data.getRankings('clark');
  check('Live: all 25s and no games is outside the rankings; what the admin publishes moves you up them',
    fresh.six.length === 6 && fresh.six.every(function (o) { return /^Outside/.test(o.standing.nation.text); }) && lr.history.length >= 2 && lk.six[0].id === 'clark' &&
    lk.mine.standing.nation.rank < 5000, 'before a game: ' + fresh.mine.standing.nation.text + '; 30 a night: ' + lr.rep + ' Rep, ' + lk.mine.standing.nation.text + ', the others ' + lk.six[1].standing.nation.text.toLowerCase());

  /* after high school: final */
  var fin = await boot('college-fr').data.getRankings('stewart');
  check('After high school the class is final and stays up', fin.status === 'final' && fin.six.length === 6 && fin.mine.final);

  var pass = results.filter(Boolean).length;
  console.log('\n' + (pass === results.length ? 'All on target.' : (results.length - pass) + ' of ' + results.length + ' off target.') + ' (' + Math.round((Date.now() - started) / 1000) + ' s)');
  process.exitCode = pass === results.length ? 0 : 1;
}()).catch(function (e) { console.error(e); process.exitCode = 1; });
