/* ==========================================================================
   EGE in the NBA: the league office and its test league, checked.

     node tools/office-check.js [seasons]

   Starts a test league in Node (storage faked, admin faked), plays a whole
   season on the engine and takes it through the offseason the way an admin
   would: trades that wait for his yes, a draft made by hand and by the
   front offices, re-signings, free agency, cuts, the next season. Then six
   more years (or as many as you ask for) with the games left out. All along
   the real league has to stay exactly as it was.
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var FILES = ['js/config.js', 'js/rng.js', 'js/timeline.js', 'js/attributes.js', 'js/franchises.js', 'js/identities.js', 'js/lineup.js', 'js/economy.js',
  'js/management.js', 'js/league.js', 'js/schools.js', 'js/draft.js', 'js/real-data.js', 'js/real-arcs.js', 'js/real.js', 'js/season-1996.js', 'js/past.js', 'js/sim-model.js',
  'js/game.js', 'js/season.js', 'js/office.js', 'js/test-league.js', 'js/highschool.js', 'js/streaks.js', 'js/camps.js', 'js/sample-data.js', 'js/data.js', 'js/sim-data.js'];
var YEARS = Number(process.argv[2]) || 6;

function boot() {
  var box = {};
  var storage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(box, k) ? box[k] : null; },
    setItem: function (k, v) { box[k] = String(v); },
    removeItem: function (k) { delete box[k]; }
  };
  var sandbox = { Math: Math, Date: Date, JSON: JSON, Promise: Promise, console: console, URLSearchParams: URLSearchParams, setTimeout: setTimeout, clearTimeout: clearTimeout,
    localStorage: storage, sessionStorage: storage, location: { search: '?demo', hash: '' }, addEventListener: function () {} };
  sandbox.window = sandbox;
  sandbox.document = { addEventListener: function () {}, visibilityState: 'visible' };
  vm.createContext(sandbox);
  FILES.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f }); });
  var EGE = sandbox.EGE;
  EGE.auth = { admin: true, isAdmin: function () { return EGE.auth.admin; } };
  EGE.box = box;
  return EGE;
}

var bad = 0;
function check(name, good, detail) {
  if (!good) { bad += 1; }
  console.log((good ? '  ok   ' : '  MISS ') + name + (detail === undefined ? '' : '  (' + detail + ')'));
}
function refused(p) { return p.then(function () { return null; }, function (e) { return e.message; }); }
function count(list, fn) { return list.filter(fn).length; }
function has(t, id) { return t.roster.some(function (p) { return p.id === id; }); }
/* everything there is to know about a league's rosters, in one line */
function print(teams) { return JSON.stringify(teams.map(function (t) { return [t.id, t.roster.map(function (p) { return [p.id, p.ovr, p.contract]; })]; })); }

async function main() {
  var EGE = boot();
  var TL = EGE.testLeague;
  var O = EGE.office;
  var X = EGE.economy;
  var act = TL.act;
  function lg() { return TL.league(); }
  function team(id) { return TL.teams().filter(function (t) { return t.id === id; })[0]; }

  /* what's wrong with the rosters right now: nobody twice, everyone signed and on the right team */
  function wrong() {
    var seen = {};
    var out = [];
    TL.teams().forEach(function (t) {
      t.roster.forEach(function (p) {
        if (seen[p.id]) { out.push(p.id + ' twice'); }
        seen[p.id] = true;
        if (p.team !== t.id || !p.contract || !(p.contract.years > 0) || !(p.contract.aav > 0)) { out.push(p.id + ' on ' + t.id); }
      });
    });
    TL.teams().free.forEach(function (p) { if (seen[p.id]) { out.push(p.id + ' signed and free'); } if (p.team) { out.push(p.id + ' free with a team'); } });
    return out;
  }
  function sizes() { var s = TL.teams().map(function (t) { return t.roster.length; }); return Math.min.apply(null, s) + ' to ' + Math.max.apply(null, s); }

  console.log('Who gets in');
  EGE.config.year = 1995;
  var real = print(EGE.real.season(1997, 0));
  EGE.auth.admin = false;
  check('a player can\'t start one', await refused(TL.start('check')) === 'Admins only.' && !TL.any());
  EGE.auth.admin = true;
  await TL.start('check');
  check('an admin can, on 1997-98\'s real rosters', TL.on() && lg().year === 1997 && lg().phase === 'season');
  EGE.auth.admin = false;
  check('a player sees nothing of it and can\'t touch it', !TL.on() && await refused(act('propose', 6)) === 'Admins only.' && await refused(TL.play('next')) === 'Admins only.' && await refused(TL.reset()) === 'Admins only.');
  EGE.auth.admin = true;

  console.log('\nTrades');
  await act('propose', 6);
  var before = print(TL.teams());
  var offers = lg().offers.slice();
  check('the front offices agree on some, and they wait', offers.length >= 3 && print(TL.teams()) === before, offers.length + ' waiting');
  check('both sides want each one, and it keeps to the rules', offers.every(function (o) { var j = O.judge(lg(), o); return j.a.says === 'yes' && j.b.says === 'yes' && !j.broken.length && !j.stop; }));
  check('nobody off limits is in one', offers.every(function (o) {
    return o.give.every(function (id) { return !O.offLimits(team(o.a).roster.filter(function (p) { return p.id === id; })[0], team(o.a)); }) &&
      o.get.every(function (id) { return !O.offLimits(team(o.b).roster.filter(function (p) { return p.id === id; })[0], team(o.b)); });
  }));
  var o = offers[0];
  await act('refuse', o.id);
  check('turned down, it\'s gone and nobody moved', lg().offers.length === offers.length - 1 && print(TL.teams()) === before);
  o = offers[1];
  await act('trade', o);
  check('approved, they change teams with their deals', o.give.every(function (id) { return has(team(o.b), id); }) && o.get.every(function (id) { return has(team(o.a), id); }) && !wrong().length && !lg().offers.some(function (x) { return x.id === o.id; }));
  function star(id) { return team(id).roster.filter(function (p) { return O.offLimits(p, team(id)); })[0]; }
  var kobe = team('lal').roster.filter(function (p) { return p.name === 'Kobe Bryant'; })[0];
  check('Kobe, Jordan, Shaq and Duncan are off limits', kobe && O.offLimits(kobe, team('lal')) && ['chi', 'lal', 'sas'].every(star));
  var j = O.judge(lg(), { a: 'bos', b: 'chi', give: [team('bos').roster.slice(-1)[0].id], get: [star('chi').id], gp: ['1998-1-bos'], tp: [] });
  check('the trade machine says so', j.b.says === 'no' && /off limits/.test(j.b.why), j.b.why);
  var big = O.judge(lg(), { a: 'bos', b: 'chi', give: [], get: team('chi').roster.slice(0, 4).map(function (p) { return p.id; }), gp: [], tp: [] });
  check('and stops one that breaks a roster', /players/.test(big.stop || ''), big.stop);
  await act('trade', { a: 'bos', b: 'den', give: [], get: [], gp: ['1998-1-bos'], tp: ['1998-2-den'] });
  check('picks change hands', O.picksOf(lg(), 'den').some(function (k) { return O.pickKey(k) === '1998-1-bos'; }) && O.picksOf(lg(), 'bos').some(function (k) { return O.pickKey(k) === '1998-2-den'; }));

  console.log('\nA season');
  var opening = print(O.season(lg(), 1));
  await TL.play('deadline');
  check('it stops right before the deadline', !O.tradesClosed(lg()) && O.lastCall(lg()), O.when(lg()));
  var held = lg().offers.slice();
  /* every 40th game of a season, played again from its dice: the same score? */
  async function replays(year) {
    var ids = Object.keys(TL.sim().seasons[year].results).filter(function (id, i) { return i % 40 === 0; });
    var same = 0;
    for (var i = 0; i < ids.length; i += 1) { if ((await EGE.data.getGame(ids[i])).check) { same += 1; } }
    return same === ids.length ? ids.length : 0;
  }
  for (var h = 0; h < held.length; h += 1) { if (lg().offers.some(function (x) { return x.id === held[h].id; })) { await act('trade', held[h]); } }
  var same = await replays(1997);
  check('games already played keep the rosters that played them', print(O.season(lg(), 1)) === opening && same, same + ' played again');
  await TL.play('playoffs');
  check('no trades after it', O.tradesClosed(lg()) === 'The trade deadline has passed.' && /deadline/.test(await refused(act('trade', { a: 'bos', b: 'den', give: [team('bos').roster[5].id], get: [team('den').roster[5].id], gp: [], tp: [] })) || ''));
  await TL.play('end');
  var row = lg().history[0];
  var won = TL.teams().reduce(function (s, t) { return s + t.w; }, 0);
  check('82 games each, a champion and a scoring leader', won === 29 * 41 && row.champ && row.top, row.champ + ' beat ' + row.other + ' 4-' + (row.games - 4) + ', ' + row.top.name + ' ' + row.top.ppg);

  console.log('\nThe draft, by hand');
  await act('openDraft');
  await act('takeOver');
  var c = O.clock(lg());
  check('the lottery sets the order', lg().draft.slots.length === 58 && lg().draft.lottery.length === 13, 'No. 1 went to ' + lg().draft.lottery[0].t + ', seeded ' + lg().draft.lottery[0].seed);
  var tips = O.advice(lg(), 4);
  check('the front office on the clock has four suggestions, each with a reason', tips.length === 4 && tips.every(function (x) { return x.player && x.why; }), tips.map(function (x) { return x.player.name; }).join(', '));
  await act('pick', tips[2].player.id);
  check('anyone can be picked, once', lg().draft.picks[0].by === 'you' && await refused(act('pick', tips[2].player.id)) === 'He\'s already gone.');
  await act('unpick');
  check('and taken back', !lg().draft.picks.length && O.clock(lg()).n === c.n);
  await act('pick');
  check('"Let them pick" takes their first choice', lg().draft.picks[0].id === tips[0].player.id && lg().draft.picks[0].by === 'ai');
  for (var i = 0; i < 12; i += 1) { var first = O.advice(lg(), 1)[0]; await act('pick', first.player.id); }
  await act('pickOn', 'chi');
  check('skips to the team you want', !O.clock(lg()) || O.clock(lg()).t === 'chi', O.clock(lg()) ? 'pick ' + O.clock(lg()).n : 'Chicago has no pick');
  await act('pickOn', null);
  var board = O.prospects(1998).board;
  check('58 picks, nobody twice', lg().draft.picks.length === 58 && new Set(lg().draft.picks.map(function (x) { return x.id; })).size === 58);
  check('the best of the class go early', count(board.slice(0, 10), function (b) { return lg().draft.picks.slice(0, 16).some(function (x) { return x.id === b.player.id; }); }) >= 8);
  check('it says nothing about what the scouts can\'t know', !Object.keys(tips[0]).some(function (k) { return k === 'potential' || k === 'career'; }));

  console.log('\nThe summer');
  var old = {};
  TL.teams().forEach(function (t) { t.roster.forEach(function (p) { old[p.id] = p.age; }); });
  await act('july');
  check('everyone\'s a year older, the rookies are here', TL.teams().every(function (t) { return t.roster.every(function (p) { return !old[p.id] || p.age === old[p.id] + 1; }); }) && has(team(lg().lastDraft.picks[0].t), lg().lastDraft.picks[0].id));
  var ex = lg().expiring;
  check('deals run out, most teams\' calls make sense', ex.length > 60 && count(ex, function (x) { return x.keep; }) > ex.length * 0.3 && count(ex, function (x) { return !x.keep; }) > ex.length * 0.2, count(ex, function (x) { return x.keep; }) + ' of ' + ex.length + ' stay');
  var goes = ex.filter(function (x) { return x.keep; })[0];
  var stays = ex.filter(function (x) { return !x.keep; })[0];
  await act('decide', goes.id, false);
  await act('decide', stays.id, true);
  await act('settle');
  check('your own calls count', !has(team(goes.t), goes.id) && has(team(stays.t), stays.id));
  var free = TL.teams().free.slice().sort(function (a, b) { return b.ask - a.ask; });
  var bids = O.bids(lg(), TL.teams(), free[0]);
  check('the best free agent hears offers', bids.length > 0, free[0].name + ': ' + bids.map(function (b) { return b.team.abbr + ' ' + X.fmtMillions(b.aav); }).join(', '));
  await act('sign', { id: free[1].id, team: 'bos' });
  check('you can sign one yourself', has(team('bos'), free[1].id), free[1].name);
  var days = 0;
  while (!lg().fa.done) { await act('day'); days += 1; }
  check('free agency ends on its own', days <= 10, days + ' days');
  await act('toCamp');
  var cuts = O.cutList(lg());
  if (cuts.length) {
    var t0 = cuts[0].team;
    var pickMe = t0.roster.filter(function (p) { return cuts[0].picks.indexOf(p) === -1; })[0];
    await act('setCut', t0.id, 0, pickMe.id);
    await act('open');
    check('camp waives who you say', !has(team(t0.id), pickMe.id), pickMe.name);
  } else { await act('open'); }
  var most = 0;
  TL.teams().forEach(function (t) { most = Math.max(most, O.payroll(t) / X.salaryCap(1998)); });
  check('opening night: 13 to 15 each, everyone signed', !wrong().length && TL.teams().every(function (t) { return t.roster.length >= 13 && t.roster.length <= 15; }), sizes() + ', top payroll ' + most.toFixed(2) + ' of the cap');

  console.log('\nDoing it over');
  await TL.play('next');
  var now = print(TL.teams());
  await TL.redo('season');
  check('redo the season: back to opening night', lg().phase === 'season' && lg().year === 1998 && lg().stretch === 0 && !TL.sim().seasons[1998]);
  await TL.redo('summer');
  same = await replays(1997);
  check('redo the offseason: back to the end of the last season', same && lg().year === 1997 && lg().over && lg().phase === 'season' && lg().history.length === 1 && Boolean(TL.sim().seasons[1997]));
  await act('openDraft');
  await act('pickOn', null);
  await act('july');
  await act('settle');
  await act('days');
  await act('toCamp');
  await act('open');
  check('and it goes another way', print(TL.teams()) !== now && !wrong().length);

  console.log('\n' + YEARS + ' more years (made-up records)');
  var start = Date.now();
  var asked = lg().next;
  var stats = { offers: 0, cap: [], size: true, wrong: [], stars: [] };
  for (var y = 0; y < YEARS; y += 1) {
    var games = EGE.timeline.nba(lg().year).games;
    var rnd = EGE.rng('check:' + lg().year);
    for (var b = 1; b <= 12; b += 1) {
      O.played(lg(), b);
      while (lg().offers.length) {
        stats.offers += 1;
        if (stats.offers % 3) { await act('trade', lg().offers[0]); } else { await act('refuse', lg().offers[0].id); }
      }
    }
    var rec = {};
    TL.teams().forEach(function (t) { var w = 0; for (var g = 0; g < games; g += 1) { if (rnd() < t.wins / 82) { w += 1; } } rec[t.id] = [w, games - w]; });
    O.finished(lg(), rec, { y: lg().year, champ: 'chi' });
    await act('openDraft');
    await act('pickOn', null);
    await act('july');
    await act('settle');
    await act('days');
    await act('toCamp');
    await act('open');
    stats.wrong = stats.wrong.concat(wrong());
    stats.size = stats.size && TL.teams().every(function (t) { return t.roster.length >= 13 && t.roster.length <= 15; });
    stats.cap.push(TL.teams().reduce(function (s, t) { return s + O.payroll(t); }, 0) / TL.teams().length / X.salaryCap(lg().year));
    stats.stars.push(TL.teams().reduce(function (s, t) { return s + count(t.roster, function (p) { return p.ovr >= 90; }); }, 0));
  }
  check('rosters stay right', !stats.wrong.length && stats.size, stats.wrong.slice(0, 3).join(', ') || 'every year');
  check('payrolls stay around the cap', stats.cap.every(function (x) { return x > 0.8 && x < 1.25; }), stats.cap.map(function (x) { return x.toFixed(2); }).join(' '));
  check('there\'s always a handful of stars', stats.stars.every(function (n) { return n >= 6 && n <= 45; }), stats.stars.join(' ') + ' players at 90+');
  check('trades keep coming', lg().next - asked >= 6 * YEARS, lg().next - asked + ' offers, ' + stats.offers + ' of them in the season');
  check('quick enough', (Date.now() - start) / YEARS < 6000, ((Date.now() - start) / YEARS / 1000).toFixed(1) + 's a year');

  console.log('\nThe admin\'s tools');
  await TL.reset('tools');
  function all() { return TL.teams().reduce(function (l, t) { return l.concat(t.roster); }, []); }
  function him(id) { return all().filter(function (p) { return p.id === id; })[0]; }
  /* a player his team would move, to anyone: every trade it finds is one both front offices take */
  var asks = all().filter(function (p) { var t = TL.teams().filter(function (x) { return x.id === p.team; })[0]; return p.ovr >= 80 && p.contract.years > 0 && !O.offLimits(p, t); });
  var shops = asks.filter(function (p, i) { return i % 6 === 0; }).map(function (p) { return O.shop(lg(), { id: p.id }); });
  var fair = function (x) { return x.fair && x.j.a.says === 'yes' && x.j.b.says === 'yes' && !x.j.broken.length && !x.j.stop; };
  check('a player to move finds a taker', count(shops, function (s) { return s.deals.length > 0; }) >= 0.8 * shops.length && shops.every(function (s) { return s.deals.every(fair); }),
    count(shops, function (s) { return s.deals.length; }) + ' of ' + shops.length + ', ' + (shops.reduce(function (s, x) { return s + x.deals.length; }, 0) / shops.length).toFixed(1) + ' trades each');
  var star = all().filter(function (p) { return p.ovr >= 95; })[0];
  var hot = O.shop(lg(), { id: star.id });
  check('a star\'s team still says no', hot.star && hot.deals.length > 0 && hot.deals.every(function (x) { return !x.fair && x.j.b.says === 'no'; }), star.name);
  var gaps = TL.teams().map(function (t) { return O.gap(lg(), { team: t.id }); });
  check('a hole gets filled with somebody better', count(gaps, function (g) { return g.deals.length > 0; }) >= 0.8 * gaps.length && gaps.every(function (g) {
    return g.deals.every(function (x) { var p = him(x.d.get[0]); return fair(x) && (p.pos === g.pos || p.pos2 === g.pos) && (!g.now.length || p.ovr > g.now[0].ovr); });
  }), count(gaps, function (g) { return g.deals.length; }) + ' of ' + gaps.length + ' teams');
  var plan = gaps.filter(function (g) { return g.deals.length; })[0].deals[0].d;
  await act('trade', plan);
  check('and the trade goes through', him(plan.get[0]).team === plan.a);
  var kid = all().filter(function (p) { return p.age <= 23 && p.ovr <= 78; })[0];
  await act('edit', { id: kid.id, set: { r: EGE.real.shiftTo(kid.ratings, 88), pos: 'SF', pos2: null } });
  check('a player is changed', him(kid.id).ovr >= 87 && him(kid.id).pos === 'SF' && him(kid.id).pos2 === null && lg().log.slice(-1)[0].k === 'edit', lg().log.slice(-1)[0].x);
  check('nothing to change', /Nothing changed/.test(await refused(act('edit', { id: kid.id, set: { pos: 'SF', pos2: null } }))));
  var rec2 = {};
  TL.teams().forEach(function (t) { rec2[t.id] = [41, 41]; });
  O.finished(lg(), rec2, { y: lg().year, champ: 'chi' });
  await act('openDraft'); await act('pickOn', null); await act('july');
  check('and stays that way over the summer', him(kid.id) && him(kid.id).ovr >= 85 && him(kid.id).pos === 'SF', him(kid.id) && him(kid.id).ovr + ' at ' + him(kid.id).age);

  console.log('\nThe real league');
  await TL.reset('again');
  check('start over: 1997-98 again, nothing left', lg().year === 1997 && lg().phase === 'season' && !lg().log.length && !Object.keys(TL.sim().seasons).length && print(TL.teams()) === real);
  await TL.stop();
  check('left it: off, but still there', !TL.on() && TL.any());
  check('the real rosters never moved', print(EGE.real.season(1997, 0)) === real);
  check('nothing written outside of it', Object.keys(EGE.box).filter(function (k) { return k !== 'ege.test.on'; }).length === 0, Object.keys(EGE.box).join(', ') || 'nothing');

  console.log(bad ? '\n' + bad + ' missed.' : '\nAll good.');
  process.exit(bad ? 1 : 0);
}

main().catch(function (e) { console.error(e); process.exit(1); });
