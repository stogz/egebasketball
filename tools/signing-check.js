/* ==========================================================================
   EGE in the NBA: free agents, signings and depth charts, checked.

     node tools/signing-check.js

   Runs the site's own data layer (js/sim-data.js) in Node with a browser's
   storage faked, plays the first weeks of 1997-98 and signs people: who may
   sign, what a full roster means, that games already played stay exactly
   the same, that he's in the next two weeks, that his deal is there a year
   later, and that a signing taken back leaves no trace.
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var FILES = ['js/config.js', 'js/rng.js', 'js/timeline.js', 'js/attributes.js', 'js/franchises.js', 'js/identities.js', 'js/lineup.js', 'js/economy.js',
  'js/management.js', 'js/league.js', 'js/schools.js', 'js/draft.js', 'js/real-data.js', 'js/real-arcs.js', 'js/real.js', 'js/season-1996.js', 'js/past.js', 'js/sim-model.js',
  'js/game.js', 'js/season.js', 'js/office.js', 'js/highschool.js', 'js/streaks.js', 'js/camps.js', 'js/sample-data.js', 'js/data.js', 'js/sim-data.js'];

function boot(stored) {
  var box = stored || {};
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
  EGE.config.year = EGE.timeline.nbaFirst;
  return EGE;
}

var bad = 0;
function check(name, good, detail) {
  if (!good) { bad += 1; }
  console.log((good ? '  ok   ' : '  MISS ') + name + (detail === undefined ? '' : '  (' + detail + ')'));
}
function refused(p) { return p.then(function () { return null; }, function (e) { return e.message; }); }
function team(EGE, id, year, n) { return EGE.real.season(year, 0, n).filter(function (t) { return t.id === id; })[0]; }
function ids(roster) { return roster.map(function (p) { return p.id; }); }

async function main() {
  var EGE = boot();
  var data = EGE.data;
  var YEAR = EGE.timeline.nbaFirst;

  console.log('Free agents, a season at a time');
  var sizes = [];
  var twice = 0;
  var chart = { bad: 0, thin: 0, n: 0 };
  for (var y = YEAR; y <= 2018; y += 1) {
    var teams = EGE.real.season(y, 0);
    sizes.push(teams.free.length);
    var seen = {};
    teams.forEach(function (t) { t.roster.forEach(function (p) { seen[p.id] = (seen[p.id] || 0) + 1; }); });
    teams.free.forEach(function (p) { seen[p.id] = (seen[p.id] || 0) + 1; });
    twice += Object.keys(seen).filter(function (id) { return seen[id] > 1; }).length;
    teams.forEach(function (t) {
      var c = EGE.game.depth(t.roster);
      var all = c.reduce(function (a, l) { return a.concat(ids(l)); }, []);
      var starters = EGE.game.rotation(t.roster).slice(0, 5);
      var fits = c.every(function (l, k) {
        var slot = EGE.attributes.positions[k];
        return l[0] === starters[k] && l.slice(1).every(function (p, i) { return (p.pos === slot || p.pos2 === slot) && (!i || l[i].ovr >= p.ovr); });
      });
      chart.n += 1;
      if (!fits || all.length !== t.roster.length || all.slice().sort().join() !== ids(t.roster).sort().join()) { chart.bad += 1; }
      chart.thin += c.filter(function (l) { return l.length < 2; }).length;
    });
  }
  check('there are some every season', Math.min.apply(null, sizes) >= 8, sizes.join(' '));
  check('nobody is in two places', twice === 0);
  check('depth charts: everyone once, at a position he plays, best first', chart.bad === 0, chart.n + ' teams');
  check('hardly a position without a backup', chart.thin / chart.n < 0.4, (chart.thin / chart.n).toFixed(2) + ' a team');

  console.log('Who can sign');
  EGE.auth.admin = false;
  var free = await data.freeAgents(YEAR);
  var star = free[0];
  check('only the admin', /Admins only/.test(await refused(data.signPlayer('lal', star.p.id))));
  EGE.auth.admin = true;
  var full = EGE.real.season(YEAR, 0).filter(function (t) { return t.roster.length === EGE.real.maxRoster; });
  var some = EGE.real.season(YEAR, 0).filter(function (t) { return t.roster.length < EGE.real.maxRoster; })[0];
  check('a full roster has to release someone', /roster is full/.test(await refused(data.signPlayer(full[0].id, star.p.id))), full.length + ' of 29 are full');
  check('not somebody with a team', /already plays/.test(await refused(data.signPlayer(some.id, full[0].roster[0].id))));
  check('not another season', /Only this season/.test(data.signingClosed(YEAR + 1) || ''));
  check('nothing was saved', ids(team(EGE, some.id, YEAR).roster).join() === ids(some.roster).join());

  console.log('In the middle of a season');
  await data.simNext(YEAR); await data.simPublish();
  await data.simNext(YEAR); await data.simPublish();
  var store = JSON.parse(EGE.box['ege.sim.v1']);
  var played = Object.keys(store.seasons[YEAR].results);
  var games = played.slice(0, 12).concat(played.slice(-12));
  async function boxes(E) { return JSON.stringify(await Promise.all(games.map(function (id) { return E.data.getGame(id).then(function (g) { return [g.score, g.check, g.box]; }); }))); }
  var before = await boxes(EGE);
  await data.simNext(YEAR);     /* two weeks waiting: a signing drops them */
  var t = full[0].id;
  var out = full[0].roster.slice().sort(function (a, b) { return a.ovr - b.ovr; })[0];
  var was = JSON.stringify(team(EGE, t, YEAR).roster);
  var res = await data.signPlayer(t, star.p.id, out.id);
  check('two weeks waiting are dropped', res.dropped && !JSON.parse(EGE.box['ege.sim.v1']).preview);
  var now = team(EGE, t, YEAR);
  var him = now.roster.filter(function (p) { return p.id === star.p.id; })[0];
  check('he is there, on his deal, and the other one is free', him && him.contract.aav === star.aav && him.contract.years === star.years && ids(now.roster).indexOf(out.id) === -1 &&
    ids(EGE.real.free(YEAR)).indexOf(out.id) !== -1, star.p.name + ' for ' + out.name + ', ' + star.aav + ' x ' + star.years);
  check('games already played are the same', await boxes(EGE) === before && before.indexOf('false,[[') === -1);
  check('and for someone who opens the site now', await boxes(boot(Object.assign({}, EGE.box))) === before);
  var card = await data.playerCard(star.p.id, YEAR);
  check('his card can take it back', card.undo === true && card.team.id === t);
  check('not signed twice', /already plays/.test(await refused(data.signPlayer(some.id, star.p.id))));
  /* a chain: someone else signs the man who was released */
  await data.signPlayer(some.id, out.id);
  check('a signing others hang on stays', /Take that one back first/.test(await refused(data.undoSigning(star.p.id))));
  await data.undoSigning(out.id);
  await data.undoSigning(star.p.id);
  check('taken back without a trace', JSON.stringify(team(EGE, t, YEAR).roster) === was && EGE.real.free(YEAR).length === free.length);

  await data.signPlayer(t, star.p.id, out.id);
  await data.simNext(YEAR); await data.simPublish();
  card = await data.playerCard(star.p.id, YEAR);
  check('he plays in the next two weeks', card.recent.length > 0 && card.recent.some(function (g) { return g.box && g.box.sec > 0; }) && card.seasons.some(function (s) { return s.year === YEAR && s.rs.g > 0; }),
    card.recent.map(function (g) { return g.date + ': ' + (g.box ? g.box.pts : '-'); }).join(', '));
  check('games before him still the same', await boxes(EGE) === before);
  check('too late to take it back', card.undo === false && /Too late/.test(await refused(data.undoSigning(star.p.id))));
  var sim = await data.simTeam(t, YEAR);
  check('whoever was released keeps his row', sim.gone.some(function (g) { return g.p.id === out.id && !g.traded; }) || !sim.players[out.id]);
  await data.simUnpublish(YEAR);
  await data.undoSigning(star.p.id);
  check('two weeks taken back: the signing can be too', JSON.stringify(team(EGE, t, YEAR).roster) === was);

  console.log('A year later');
  var two = free.filter(function (a) { return a.years === 2 && a.p.ovr >= 74; })[0];
  await data.signPlayer(some.id, two.p.id);
  var next = team(EGE, some.id, YEAR + 1).roster.filter(function (p) { return p.id === two.p.id; })[0];
  check('a two-season deal has one left', next && next.contract.years === 1 && next.contract.aav === two.aav, two.p.name);
  await data.undoSigning(two.p.id);
  check('and gone again with it', ids(team(EGE, some.id, YEAR + 1).roster).join() === ids(team(boot(), some.id, YEAR + 1).roster).join());

  console.log('Changes to players, and lineups');
  function on(id, year, n) { return team(EGE, t, year || YEAR, n).roster.filter(function (p) { return p.id === id; })[0]; }
  function five(n) { var x = team(EGE, t, YEAR, n); return ids(EGE.game.rotation(x.roster, x.start).slice(0, 5)); }
  await data.simNext(YEAR); await data.simPublish();
  var played = await boxes(EGE);
  var man = team(EGE, t, YEAR).roster.slice().sort(function (a, b) { return b.ovr - a.ovr; })[3];
  var up = EGE.real.shiftTo(man.ratings, man.ovr + 6);
  var later = on(man.id, YEAR + 1).ovr;
  await data.editPlayer(man.id, { r: up, pos: 'C', pos2: 'PG', aav: 9.5, years: 5 });
  var now = on(man.id);
  check('overall, positions and contract change', now.ovr >= man.ovr + 5 && now.pos === 'C' && now.pos2 === 'PG' && now.contract.aav === 9.5 && now.contract.years === 5, man.name + ', ' + man.ovr + ' to ' + now.ovr);
  check('from the next two weeks on', on(man.id, YEAR, 1).ovr === man.ovr && await boxes(EGE) === played);
  var after = on(man.id, YEAR + 1);
  check('he takes it into the next season', after.ovr >= later + 3 && after.pos === 'C' && after.contract.years === 4, later + ' would have been, ' + after.ovr + ' now');
  var mine = five().slice().reverse();
  await data.setLineup(t, mine);
  check('the admin\'s five start, each at his spot', five().join() === mine.join() && five(1).join() !== mine.join());
  check('only five different players of theirs', /five different/.test(await refused(data.setLineup(t, [mine[0]].concat(mine.slice(0, 4))))) && /five different/.test(await refused(data.setLineup(t, mine.slice(0, 4)))));
  await data.simNext(YEAR); await data.simPublish();
  var lines = [];
  var games = (await data.listGames(YEAR)).games.filter(function (g) { return g.home.id === t || g.away.id === t; });
  for (var gi = 0; gi < games.length; gi += 1) {
    var full = await data.getGame(games[gi].id);
    lines.push(full.box[full.home.id === t ? 0 : 1].filter(function (b) { return b.starter; }).map(function (b) { return b.id; }).join());
  }
  check('and they do, every game', lines.length > 0 && lines.every(function (l) { return l === mine.join(); }), lines.length + ' games');
  check('a year later the coach picks again', !team(EGE, t, YEAR + 1).start);
  await data.setLineup(t, null);
  check('or as soon as the admin says so', five().join() !== mine.join());
  EGE.auth.admin = false;
  check('admins only', /Admins only/.test(await refused(data.editPlayer(man.id, { pos: 'PG' }))) && /Admins only/.test(await refused(data.setLineup(t, mine))) && (await data.playerCard(man.id, YEAR)).edit === false);
  EGE.auth.admin = true;

  console.log(bad ? bad + ' MISSED' : 'All on target.');
  process.exitCode = bad ? 1 : 0;
}

main().catch(function (e) { console.error(e); process.exitCode = 1; });
