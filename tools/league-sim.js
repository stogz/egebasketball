#!/usr/bin/env node
/* ==========================================================================
   EGE in the NBA: front-office check
     node tools/league-sim.js                 20 seasons from 1997-98, checks
     node tools/league-sim.js --seasons 12    fewer seasons
     node tools/league-sim.js --seed 7        another league
     node tools/league-sim.js --runs 3        several leagues, checks on all
     node tools/league-sim.js --log           print every trade and big signing
     TRADE_DEBUG=1 node tools/league-sim.js --log
                                              ...with both teams' scores per player

   Lets the 30 AI front offices run the league on their own with the real
   rules in js/management.js, starting from the sample league in
   js/league.js (made-up players). Every season: records from team strength
   plus luck, then an offseason where players age and develop, retire,
   contracts run out, every team picks its mode (Website.md: rebuilding,
   developing, playoff hopeful, contending, declining), and then the draft,
   re-signings, free agency and trades happen, each decided by the team's
   own weights (mode x venue). Charlotte joins through an expansion draft in
   2004.

   Kept simple on purpose: no lottery (worst record picks first), a soft
   cap with the mid-level exception and minimum deals, the 1999 rule that
   salaries in a trade match within 125% (+$100K) unless the team has room,
   and no luxury tax. Games are not played here: that's the Simulation
   section.

   The checks at the bottom are what Sam's spec asks of the front offices:
   every mode shows up and lasts, rebuilders draft for upside and collect
   picks, contenders trade for proven players, declining teams sign short
   deals, the league doesn't freeze into one dynasty, rebuilding works, the
   talent level holds, and Sam's example roster wants what Sam said it
   should. Exit code 1 if a check fails.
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

var EGE = load(['js/rng.js', 'js/attributes.js', 'js/economy.js', 'js/franchises.js', 'js/identities.js',
  'js/lineup.js', 'js/management.js', 'js/league.js']);
var A = EGE.attributes;
var X = EGE.economy;
var F = EGE.franchises;
var I = EGE.identities;
var M = EGE.management;
var L = EGE.league;

var args = process.argv.slice(2);
function arg(name, fallback) {
  var i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
}
var SEASONS = Number(arg('--seasons', 20));
var RUNS = Number(arg('--runs', 1));
var SEED = String(arg('--seed', '1'));
var LOG = args.indexOf('--log') !== -1;
var START = 1997;

/* the knobs of this tool (not of the AI itself) */
var SIM = {
  luck: 4.5,          /* wins: spread around the expected wins */
  growthNoise: 1.8,   /* overall change each offseason, young players */
  vetNoise: 1.2,      /* and everyone else */
  rosterMin: 13,
  rosterMax: 15,
  resignLine: 30,     /* a team keeps its own free agent at this score or better */
  faLine: 26,         /* and bids on someone else's at this score or better */
  mleShare: 0.066,    /* mid-level exception, share of the cap */
  tradesPerTeam: 2,
  targetsPerTeam: 3
};

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
function mean(xs) { return xs.length ? xs.reduce(function (s, v) { return s + v; }, 0) / xs.length : NaN; }
function round1(n) { return Math.round(n * 10) / 10; }
function pad(s, n) { s = String(s); while (s.length < n) { s += ' '; } return s; }
function lpad(s, n) { s = String(s); while (s.length < n) { s = ' ' + s; } return s; }

function run(seed) {
  var rnd = EGE.rng('league-sim:' + seed);
  function gauss() { return Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd()); }
  function shuffle(xs) {
    for (var i = xs.length - 1; i > 0; i -= 1) {
      var j = Math.floor(rnd() * (i + 1));
      var t = xs[i]; xs[i] = xs[j]; xs[j] = t;
    }
    return xs;
  }

  var END = START + SEASONS - 1;
  var teams = L.sample(START).map(function (t) {
    var copy = Object.assign({}, t);
    /* fresh copies: the sample league is cached and every run starts from it */
    copy.roster = t.roster.map(function (p) {
      return Object.assign({}, p, { ratings: Object.assign({}, p.ratings), contract: Object.assign({}, p.contract), c: null });
    });
    copy.hist = [];
    copy.modes = [t.mode];
    return copy;
  });
  var byId = {};
  teams.forEach(function (t) { byId[t.id] = t; });

  /* draft picks: { year, round, orig, owner } for the next two drafts */
  var picks = [];
  function addPicks(year) {
    teams.forEach(function (t) {
      [1, 2].forEach(function (round) { picks.push({ year: year, round: round, orig: t.id, owner: t.id }); });
    });
  }
  addPicks(START + 1);
  addPicks(START + 2);

  var stats = {
    seasons: [], draft: [], trades: [], signings: [], spells: [], rebuild: [], talent: []
  };
  var fails = { value: 0, salary: 0, roster: 0, dT: 0, dO: 0 };
  stats.fails = fails;

  function payroll(t) { return t.roster.reduce(function (s, p) { return s + (p.contract ? p.contract.aav : 0); }, 0); }
  function teamFor(p) { return byId[p.team]; }

  /* --- one season's record ---------------------------------------------------------- */
  function playSeason(year) {
    teams.forEach(function (t) {
      var f = F.forSeason(year).filter(function (x) { return x.id === t.id; })[0];
      t.abbr = f.abbr;
      t.full = f.full;
      t.identity = I.identity(t.id, year);
      t.strength = M.strength(t.roster);
    });
    var avg = mean(teams.map(function (t) { return t.strength; }));
    var raw = teams.map(function (t) { return M.expectedWins(t.strength, avg) + gauss() * SIM.luck; });
    var shift = 41 - mean(raw);
    teams.forEach(function (t, i) {
      t.wins = clamp(Math.round(raw[i] + shift), 9, 73);
      t.hist.push({ year: year, wins: t.wins, mode: t.mode, strength: t.strength });
    });
    var all = [];
    teams.forEach(function (t) { all = all.concat(t.roster); });
    var best = teams.slice().sort(function (a, b) { return b.wins - a.wins; })[0];
    var counts = {};
    teams.forEach(function (t) { counts[t.mode] = (counts[t.mode] || 0) + 1; });
    var season = {
      year: year, counts: counts, best: best.abbr + ' ' + best.wins + '-' + (82 - best.wins), bestId: best.id,
      avg: avg, stars90: all.filter(function (p) { return p.ovr >= 90; }).length,
      stars95: all.filter(function (p) { return p.ovr >= 95; }).length,
      top: Math.max.apply(null, all.map(function (p) { return p.ovr; })),
      trades: 0, signings: 0
    };
    stats.seasons.push(season);
    return season;
  }

  /* --- offseason: aging, retirements, contracts ------------------------------------- */
  function develop(p) {
    var target = M.project(p, 1) + gauss() * (p.age <= 23 ? SIM.growthNoise : SIM.vetNoise);
    p.age += 1;
    p.yearsInLeague = (p.yearsInLeague || 0) + 1;
    if (p.age <= 25) { p.ceiling = clamp(Math.round(p.ceiling + gauss()), 40, 99); }
    target = clamp(Math.round(target), A.min, A.max);
    if (target !== p.ovr) {
      p.ratings = L.shiftTo(Object.assign({}, p.ratings), target);
      p.ovr = A.overall(p.ratings);
      p.pos = A.bestPosition(p.ratings);
    }
    if (p.ceiling < p.ovr) { p.ceiling = p.ovr; }
  }
  function retires(p) {
    return p.age >= 38 || (p.age >= 34 && p.ovr < 72) || (p.age >= 31 && p.ovr < 64);
  }

  /* --- expansion (Charlotte, 2004) -------------------------------------------------- */
  function expansion(year) {
    F.forSeason(year).forEach(function (f) {
      if (byId[f.id]) { return; }
      var t = { id: f.id, abbr: f.abbr, full: f.full, conf: f.conf, theme: f.theme, roster: [], hist: [], modes: [],
        mode: 'rebuilding', identity: I.identity(f.id, year) };
      teams.push(t);
      byId[t.id] = t;
      /* every team protects its top eight by its own weights, the new team
         takes the best of the rest it likes, one per team at most */
      var pool = [];
      teams.forEach(function (o) {
        if (o === t) { return; }
        var exposed = o.roster.slice().sort(function (a, b) {
          return M.evaluate(b, o, 'trade', { year: year, quick: true }).score - M.evaluate(a, o, 'trade', { year: year, quick: true }).score;
        }).slice(8);
        var bestOf = exposed.sort(function (a, b) {
          return M.evaluate(b, t, 'trade', { year: year, quick: true }).score - M.evaluate(a, t, 'trade', { year: year, quick: true }).score;
        })[0];
        if (bestOf) { pool.push({ p: bestOf, from: o }); }
      });
      pool.sort(function (a, b) {
        return M.evaluate(b.p, t, 'trade', { year: year, quick: true }).score - M.evaluate(a.p, t, 'trade', { year: year, quick: true }).score;
      }).slice(0, 12).forEach(function (row) {
        row.from.roster.splice(row.from.roster.indexOf(row.p), 1);
        row.p.team = t.id;
        t.roster.push(row.p);
      });
      [1, 2].forEach(function (round) { picks.push({ year: year, round: round, orig: t.id, owner: t.id }); });
      [1, 2].forEach(function (round) { picks.push({ year: year + 1, round: round, orig: t.id, owner: t.id }); });
      if (LOG) { console.log('  ' + year + ' expansion: ' + t.full + ' takes ' + t.roster.length + ' players'); }
    });
  }

  /* --- draft -------------------------------------------------------------------------- */
  function draft(year, order, season) {
    var klass = L.draftClass(year, rnd, 60);
    var consensus = M.consensusBoard(klass, year);
    var taken = {};
    [1, 2].forEach(function (round) {
      order.forEach(function (orig, i) {
        var slot = i + 1;
        var overall = (round - 1) * order.length + slot;
        var pk = picks.filter(function (k) { return k.year === year && k.round === round && k.orig === orig.id; })[0];
        var owner = pk ? byId[pk.owner] : orig;
        var left = consensus.filter(function (row) { return !taken[row.player.id]; });
        if (!left.length) { return; }
        /* a first pass on everyone without roster needs, then the full look at the best eight */
        var shortlist = left.map(function (row) {
          return { row: row, s: M.evaluate(row.player, owner, 'draft', { year: year, quick: true, draftValue: M.draftValue(overall, row.rank) }).score };
        }).sort(function (a, b) { return b.s - a.s; }).slice(0, 8).map(function (x) {
          var e = M.evaluate(x.row.player, owner, 'draft', { year: year, draftValue: M.draftValue(overall, x.row.rank) });
          return { row: x.row, eval: e };
        }).sort(function (a, b) { return b.eval.score - a.eval.score; });
        var choice = shortlist[0];
        var p = choice.row.player;
        taken[p.id] = true;
        stats.draft.push({ year: year, mode: owner.mode, overall: overall, rank: choice.row.rank,
          upside: p.ceiling - p.ovr, bpaUpside: left[0].player.ceiling - left[0].player.ovr, age: p.age });
        if (round === 2 && owner.roster.length >= SIM.rosterMax) { return; }
        p.contract = round === 1 ? { aav: M.rookieScale(overall, year), years: 4, rookie: true }
          : { aav: M.rookieScale(overall, year), years: 2 };
        p.team = owner.id;
        p.drafted = { year: year, pick: overall, by: owner.id };
        owner.roster.push(p);
      });
    });
    picks = picks.filter(function (k) { return k.year !== year; });
  }

  /* --- free agency -------------------------------------------------------------------- */
  function ask(p, year) {
    return Math.round(X.marketValue({ ovr: p.ovr, age: p.age, year: year, yearsInLeague: p.yearsInLeague }) * (0.95 + rnd() * 0.17) * 100) / 100;
  }
  function resign(year, pool) {
    teams.forEach(function (t) {
      t.roster.filter(function (p) { return p.contract.years <= 0; }).forEach(function (p) {
        var aav = ask(p, year);
        var years = M.preferredYears(t.mode, p.age);
        var e = M.evaluate(p, t, 'fa', { year: year, contract: { aav: aav, years: years } });
        var line = SIM.resignLine - (p.contract.rookie ? 5 : 0);
        if (e.score >= line) {
          p.contract = { aav: aav, years: years };
          stats.signings.push({ year: year, mode: t.mode, age: p.age, years: years, own: true, ovr: p.ovr });
        } else {
          t.roster.splice(t.roster.indexOf(p), 1);
          p.team = null;
          p.ask = aav;
          p.from = t.id;
          pool.push(p);
        }
      });
    });
  }

  function freeAgency(year, pool, season) {
    var cap = X.salaryCap(year);
    var mle = cap * SIM.mleShare;
    var min = X.vetMinimum(year);
    teams.forEach(function (t) { t.usedMle = false; });
    pool.sort(function (a, b) { return b.ask - a.ask; }).forEach(function (p) {
      var offers = [];
      teams.forEach(function (t) {
        if (t.roster.length >= SIM.rosterMax) { return; }
        var room = cap - payroll(t);
        var budget = Math.max(room, t.usedMle ? 0 : mle, min);
        var aav = Math.min(p.ask, budget);
        if (aav < 0.7 * p.ask) { return; }
        var via = room >= aav ? 'room' : (aav <= min + 0.01 ? 'min' : 'mle');
        offers.push({ team: t, aav: Math.max(min, Math.round(aav * 100) / 100), via: via, years: M.preferredYears(t.mode, p.age) });
      });
      if (!offers.length) { return; }
      offers.forEach(function (o) {
        o.quick = M.evaluate(p, o.team, 'fa', { year: year, quick: true, contract: { aav: o.aav, years: o.years } }).score;
      });
      offers = offers.sort(function (a, b) { return b.quick - a.quick; }).slice(0, 6).filter(function (o) {
        o.score = M.evaluate(p, o.team, 'fa', { year: year, contract: { aav: o.aav, years: o.years } }).score;
        var needBodies = o.team.roster.length < SIM.rosterMin && o.via === 'min';
        return o.score >= SIM.faLine || needBodies;
      });
      if (!offers.length) { return; }
      /* the player takes the money, with a small discount for a winner */
      offers.sort(function (a, b) {
        return b.aav * (1 + 0.004 * (b.team.wins - 41)) - a.aav * (1 + 0.004 * (a.team.wins - 41));
      });
      var o = offers[0];
      if (o.via === 'mle') { o.team.usedMle = true; }
      p.contract = { aav: o.aav, years: o.years };
      p.team = o.team.id;
      o.team.roster.push(p);
      p.signed = true;
      season.signings += 1;
      stats.signings.push({ year: year, mode: o.team.mode, age: p.age, years: o.years, own: false, ovr: p.ovr });
      if (LOG && p.ovr >= 82) {
        console.log('  ' + year + ' FA: ' + o.team.abbr + ' (' + o.team.mode + ') sign ' + p.name + ' ' + p.ovr + ', ' + p.age +
          ', ' + o.years + 'y $' + o.aav.toFixed(1) + 'M via ' + o.via);
      }
    });
  }

  /* --- trades ------------------------------------------------------------------------- */
  function slotGuess(team) {
    var rank = teams.slice().sort(function (a, b) { return a.strength - b.strength; }).indexOf(team);
    return clamp(rank + 1, 1, 30);
  }
  function teamPicks(t, year) {
    return picks.filter(function (k) { return k.owner === t.id && k.round === 1 && k.year > year - 1; });
  }
  function pickSlot(k, year) {
    var s = slotGuess(byId[k.orig]);
    return k.year > year ? Math.round((s + 15) / 2) : s;
  }

  function trades(year, season) {
    var cap = X.salaryCap(year);
    teams.forEach(function (t) { t.tradesThisYear = 0; t.strength = M.strength(t.roster); });
    var cacheV = {};
    function v(p, t) {
      var key = t.id + ':' + p.id + ':' + t.version;
      if (!(key in cacheV)) { cacheV[key] = M.tradeValue(p, t, year); }
      return cacheV[key];
    }
    teams.forEach(function (t) { t.version = 0; });
    function salaryOk(t, inS, outS) {
      return inS <= 1.25 * outS + 0.1 || payroll(t) - outS + inS <= cap;
    }

    shuffle(teams.slice()).forEach(function (T) {
      if (T.tradesThisYear >= SIM.tradesPerTeam) { return; }
      var targets = M.tradeTargets(T, teams, year, {
        count: SIM.targetsPerTeam,
        skip: function (p, O) { return O.tradesThisYear >= SIM.tradesPerTeam || (p.drafted && p.drafted.year === year) || p.moved === year; }
      }).map(function (x) { return { p: x.player, O: x.team, vT: M.tradeWorth(x.eval.score) }; });

      for (var ti = 0; ti < targets.length; ti += 1) {
        if (T.tradesThisYear >= SIM.tradesPerTeam) { return; }
        var P = targets[ti].p;
        var O = targets[ti].O;
        if (O.tradesThisYear >= SIM.tradesPerTeam || P.team !== O.id) { continue; }
        var costO = v(P, O);
        /* what T could send: whatever O likes more than T does */
        var assets = T.roster.map(function (x) {
          return { player: x, toO: v(x, O), toT: v(x, T), aav: x.contract.aav };
        }).concat(teamPicks(T, year).map(function (k) {
          var slot = pickSlot(k, year);
          return { pick: k, toO: M.pickValue(slot, O, year), toT: M.pickValue(slot, T, year), aav: 0 };
        })).filter(function (a) { return a.toT < targets[ti].vT; })
          .sort(function (a, b) { return (b.toO - b.toT) - (a.toO - a.toT); });
        var give = [];
        var sum = 0;
        var outS = 0;
        var nPlayers = 0;
        var nPicks = 0;
        for (var ai = 0; ai < assets.length && (sum < costO * 1.05 || !salaryOk(T, P.contract.aav, outS)); ai += 1) {
          var a = assets[ai];
          if (a.player && nPlayers >= 3) { continue; }
          if (a.pick && nPicks >= 2) { continue; }
          if (sum >= costO * 1.05 && !a.player) { continue; }
          give.push(a);
          sum += a.toO;
          outS += a.aav;
          if (a.player) { nPlayers += 1; } else { nPicks += 1; }
        }
        if (sum < costO * 1.05) { fails.value += 1; continue; }
        if (!salaryOk(T, P.contract.aav, outS) || !salaryOk(O, outS, P.contract.aav)) { fails.salary += 1; continue; }
        var gives = { players: give.filter(function (a) { return a.player; }).map(function (a) { return a.player; }),
          picks: give.filter(function (a) { return a.pick; }).map(function (a) { return { slot: pickSlot(a.pick, year), pick: a.pick }; }) };
        var gets = { players: [P], picks: [] };
        /* over 15 is fine for now: the end of the bench gets waived after */
        if (O.roster.length + gives.players.length - 1 > SIM.rosterMax + 2 || T.roster.length - gives.players.length + 1 < 10) {
          fails.roster += 1;
          continue;
        }
        var dT = M.tradeDelta(T, gives, gets, year);
        var dO = M.tradeDelta(O, gets, gives, year);
        if (dT <= 0) { fails.dT += 1; continue; }
        if (dO <= 0) { fails.dO += 1; continue; }
        /* make the trade */
        O.roster.splice(O.roster.indexOf(P), 1);
        P.team = T.id;
        P.moved = year;
        T.roster.push(P);
        gives.players.forEach(function (x) {
          T.roster.splice(T.roster.indexOf(x), 1);
          x.team = O.id;
          x.moved = year;
          O.roster.push(x);
        });
        gives.picks.forEach(function (k) { k.pick.owner = O.id; });
        T.tradesThisYear += 1;
        O.tradesThisYear += 1;
        T.version += 1;
        O.version += 1;
        season.trades += 1;
        var snap = function (x) { return { age: x.age, ovr: x.ovr }; };
        stats.trades.push({ year: year, gets: { mode: T.mode, players: [snap(P)], picks: 0 },
          gives: { mode: O.mode, players: gives.players.map(snap), picks: gives.picks.length } });
        if (process.env.TRADE_DEBUG) {
          var fmt = function (p, t) {
            var e = M.evaluate(p, t, 'trade', { year: year });
            return p.name + ' ' + p.ovr + '/' + p.age + ' $' + p.contract.aav + 'x' + p.contract.years + ' to ' + t.abbr + ' ' + e.score.toFixed(1) + ' ' +
              JSON.stringify(Object.keys(e.parts).reduce(function (o, k) { o[k] = Math.round(e.parts[k]); return o; }, {}));
          };
          console.log('    dT ' + dT.toFixed(1) + ' dO ' + dO.toFixed(1));
          console.log('    ' + fmt(P, T) + '\n    ' + fmt(P, O));
          gives.players.forEach(function (x) { console.log('    ' + fmt(x, T) + '\n    ' + fmt(x, O)); });
        }
        if (LOG) {
          console.log('  ' + year + ' trade: ' + T.abbr + ' (' + T.mode + ') get ' + P.name + ' ' + P.ovr + ', ' + P.age +
            ' from ' + O.abbr + ' (' + O.mode + ') for ' + gives.players.map(function (x) { return x.name + ' ' + x.ovr + ', ' + x.age; })
            .concat(gives.picks.map(function (k) { return k.pick.year + ' 1st (' + byId[k.pick.orig].abbr + ')'; })).join(' + '));
        }
      }
    });
  }

  /* --- fill and trim rosters ---------------------------------------------------------- */
  function fill(year, pool) {
    var min = X.vetMinimum(year);
    teams.forEach(function (t) {
      while (t.roster.length > SIM.rosterMax) {
        var worst = t.roster.slice().sort(function (a, b) {
          return M.evaluate(a, t, 'trade', { year: year, quick: true }).score - M.evaluate(b, t, 'trade', { year: year, quick: true }).score;
        })[0];
        t.roster.splice(t.roster.indexOf(worst), 1);
        worst.team = null;
      }
      while (t.roster.length < SIM.rosterMin) {
        var left = pool.filter(function (p) { return !p.team; });
        var p = left.sort(function (a, b) {
          return M.evaluate(b, t, 'fa', { year: year, quick: true, contract: { aav: min, years: 1 } }).score -
            M.evaluate(a, t, 'fa', { year: year, quick: true, contract: { aav: min, years: 1 } }).score;
        })[0];
        if (!p) {
          p = L.makePlayer(rnd, { pos: A.positions[Math.floor(rnd() * 5)], ovr: 60 + Math.floor(rnd() * 5),
            age: 24 + Math.floor(rnd() * 8), yearsInLeague: 3 });
        }
        p.contract = { aav: min, years: 1 };
        p.team = t.id;
        t.roster.push(p);
      }
    });
  }

  /* --- the seasons ---------------------------------------------------------------------- */
  for (var year = START; year <= END; year += 1) {
    var season = playSeason(year);
    stats.talent.push(mean(teams.map(function (t) { return t.strength; })));
    if (year === END) { break; }
    var next = year + 1;
    var order = teams.slice().sort(function (a, b) { return a.wins - b.wins || rnd() - 0.5; });

    teams.forEach(function (t) {
      t.roster.forEach(develop);
      t.roster = t.roster.filter(function (p) {
        if (retires(p)) { p.team = null; return false; }
        return true;
      });
      t.roster.forEach(function (p) { p.contract.years -= 1; });
    });
    var before = teams.length;
    expansion(next);
    /* a new team picks fourth in its first draft */
    teams.slice(before).forEach(function (t) { order.splice(3, 0, t); });

    /* modes: what this roster (own free agents included) would win next season */
    teams.forEach(function (t) {
      t.identity = I.identity(t.id, next);
      t.strength = M.strength(t.roster);
    });
    var avg = mean(teams.map(function (t) { return t.strength; }));
    teams.forEach(function (t) {
      var why = M.modeFor(t, { wins: M.expectedWins(t.strength, avg) });
      t.mode = why.key;
      t.modeWhy = why;
      t.modes.push(t.mode);
    });

    draft(next, order, season);
    var pool = [];
    resign(next, pool);
    freeAgency(next, pool, season);
    trades(next, season);
    fill(next, pool);
    if (!picks.some(function (k) { return k.year === next + 2; })) { addPicks(next + 2); }
  }

  /* spells: how many seasons in a row a team stays in a mode */
  teams.forEach(function (t) {
    var run = 1;
    for (var i = 1; i <= t.modes.length; i += 1) {
      if (i < t.modes.length && t.modes[i] === t.modes[i - 1]) { run += 1; } else {
        if (i < t.modes.length) { stats.spells.push(run); }
        run = 1;
      }
    }
    t.hist.forEach(function (h, i) {
      var later = t.hist[i + 4];
      if (h.mode === 'rebuilding' && later) { stats.rebuild.push(later.wins - h.wins); }
    });
  });
  stats.teams = teams;
  return stats;
}

/* --- report ----------------------------------------------------------------------------- */
var MODE_KEYS = M.modes.map(function (m) { return m.key; });
var results = [];
var t0 = Date.now();
for (var r = 0; r < RUNS; r += 1) {
  var seed = RUNS === 1 ? SEED : SEED + '-' + r;
  var s = run(seed);
  results.push(s);
  console.log('\nLeague ' + seed + ': ' + START + '-' + String(START + 1).slice(2) + ' to ' + (START + SEASONS - 1) + '-' +
    String(START + SEASONS).slice(2));
  console.log(pad('season', 9) + MODE_KEYS.map(function (k) { return lpad(k.slice(0, 5), 6); }).join('') +
    lpad('trades', 8) + lpad('FA', 5) + lpad('str', 6) + lpad('90+', 5) + lpad('95+', 5) + lpad('best', 5) + '  best record');
  s.seasons.forEach(function (x) {
    console.log(pad(x.year + '-' + String(x.year + 1).slice(2), 9) +
      MODE_KEYS.map(function (k) { return lpad(x.counts[k] || 0, 6); }).join('') +
      lpad(x.year === START + SEASONS - 1 ? '' : x.trades, 8) + lpad(x.year === START + SEASONS - 1 ? '' : x.signings, 5) +
      lpad(x.avg.toFixed(1), 6) + lpad(x.stars90, 5) + lpad(x.stars95, 5) + lpad(x.top, 5) + '  ' + x.best);
  });
}
var ms = Date.now() - t0;
if (process.env.TRADE_DEBUG) { results.forEach(function (s) { console.log('trade attempts that failed: ' + JSON.stringify(s.fails)); }); }

/* --- checks ------------------------------------------------------------------------------ */
function all(key) { return [].concat.apply([], results.map(function (s) { return s[key]; })); }
var seasons = all('seasons');
var checks = [];
function check(label, ok, detail) { checks.push({ label: label, ok: ok, detail: detail }); }

var share = {};
MODE_KEYS.forEach(function (k) {
  share[k] = mean(seasons.map(function (x) { return (x.counts[k] || 0) / Object.keys(x.counts).reduce(function (s, m) { return s + x.counts[m]; }, 0); }));
});
check('Every mode shows up (each 5%+ of teams, none over 45%)',
  MODE_KEYS.every(function (k) { return share[k] >= 0.05 && share[k] <= 0.45; }),
  MODE_KEYS.map(function (k) { return k + ' ' + Math.round(share[k] * 100) + '%'; }).join(', '));

var spell = mean(all('spells'));
check('Modes last (average spell 2+ seasons)', spell >= 2, round1(spell) + ' seasons');

var draftRows = all('draft');
function draftBy(mode) {
  var rows = draftRows.filter(function (d) { return d.mode === mode && d.overall <= 30; });
  return { n: rows.length, upside: mean(rows.map(function (d) { return d.upside - d.bpaUpside; })) };
}
var dr = draftBy('rebuilding');
var dc = draftBy('contending');
check('Rebuilders draft more upside than contenders (vs the consensus pick)', dr.upside > dc.upside,
  'rebuilding ' + round1(dr.upside) + ' (' + dr.n + ' picks), contending ' + round1(dc.upside) + ' (' + dc.n + ')');

var tradeRows = all('trades');
var perSeason = mean(seasons.filter(function (x) { return x.year < START + SEASONS - 1; }).map(function (x) { return x.trades; }));
check('Trades happen (2-25 a season)', perSeason >= 2 && perSeason <= 25, round1(perSeason) + ' a season');

function acquired(mode) {
  var ps = [];
  var pk = 0;
  tradeRows.forEach(function (t) {
    if (t.gets.mode === mode) { ps = ps.concat(t.gets.players); pk += t.gets.picks; }
    if (t.gives.mode === mode) { ps = ps.concat(t.gives.players); pk += t.gives.picks; }
  });
  return { n: ps.length, age: mean(ps.map(function (p) { return p.age; })), ovr: mean(ps.map(function (p) { return p.ovr; })), picks: pk };
}
var aqC = acquired('contending');
var aqR = acquired('rebuilding');
check('Contenders trade for older, better players than rebuilders do',
  aqC.ovr > aqR.ovr && aqC.age > aqR.age,
  'contending get ' + round1(aqC.ovr) + ' ovr, ' + round1(aqC.age) + ' yrs (' + aqC.n + '); rebuilding get ' +
  round1(aqR.ovr) + ' ovr, ' + round1(aqR.age) + ' yrs (' + aqR.n + ')');
var picksTo = {};
var picksFrom = {};
tradeRows.forEach(function (t) {
  picksTo[t.gives.mode] = (picksTo[t.gives.mode] || 0) + t.gives.picks;
  picksFrom[t.gets.mode] = (picksFrom[t.gets.mode] || 0) + t.gives.picks;
});
var netReb = (picksTo.rebuilding || 0) - (picksFrom.rebuilding || 0);
var netCon = (picksTo.contending || 0) - (picksFrom.contending || 0);
check('Draft picks flow to rebuilders, away from contenders', netReb > 0 && netCon <= 0,
  'net firsts: rebuilding ' + (netReb >= 0 ? '+' : '') + netReb + ', contending ' + (netCon >= 0 ? '+' : '') + netCon);

var sign = all('signings').filter(function (x) { return !x.own; });
function yrs(mode) { return mean(sign.filter(function (x) { return x.mode === mode; }).map(function (x) { return x.years; })); }
check('Declining teams sign shorter free-agent deals than developing teams', yrs('declining') < yrs('developing'),
  'declining ' + round1(yrs('declining')) + ' years, developing ' + round1(yrs('developing')) + ', contending ' + round1(yrs('contending')));

var bestTeams = {};
seasons.forEach(function (x) { bestTeams[x.bestId] = (bestTeams[x.bestId] || 0) + 1; });
var distinct = Object.keys(bestTeams).length / results.length;
check('No single dynasty (5+ different teams with the best record)', distinct >= 5,
  round1(distinct) + ' teams, most ' + Math.max.apply(null, Object.keys(bestTeams).map(function (k) { return bestTeams[k]; })) + ' times');

var reb = mean(all('rebuild'));
check('Rebuilding works (+5 wins four seasons later, on average)', reb >= 5, (reb >= 0 ? '+' : '') + round1(reb) + ' wins');

var talent = results.map(function (s) { return s.talent[s.talent.length - 1] - s.talent[0]; });
var stars = mean(seasons.map(function (x) { return x.stars90; }));
var drift = mean(talent);
check('Talent holds (rotation strength within 2.5 of the start; 8-30 players at 90+)',
  Math.abs(drift) <= 2.5 && stars >= 8 && stars <= 30,
  'drift ' + (drift >= 0 ? '+' : '') + round1(drift) + ', ' + round1(stars) + ' players at 90+ a season');

var ex = M.example();
var exNeeds = M.needs(ex.team);
var rank = {};
exNeeds.forEach(function (n, i) { rank[n.key] = i + 1; });
var samKeys = Object.keys(ex.sam);
check('Sam\'s example: stretch defensive center first, non-shooting post last of Sam\'s six, 3-and-D top 3',
  rank.stretch_def_center === 1 && rank.three_and_d <= 3 &&
  samKeys.every(function (k) { return k === 'non_shooting_post' || rank[k] < rank.non_shooting_post; }),
  samKeys.map(function (k) {
    var n = exNeeds.filter(function (x) { return x.key === k; })[0];
    return A.archetypeByKey[k].label + ' ' + n.score + ' (Sam ' + ex.sam[k] + ')';
  }).join(', '));

console.log('\nChecks (' + results.length + ' league' + (results.length > 1 ? 's' : '') + ', ' + SEASONS + ' seasons, ' +
  (ms / 1000).toFixed(1) + 's)');
var failed = 0;
checks.forEach(function (c) {
  if (!c.ok) { failed += 1; }
  console.log((c.ok ? '  ok   ' : '  FAIL ') + c.label + '\n         ' + c.detail);
});
console.log(failed ? '\n' + failed + ' check(s) failed.' : '\nAll on target.');
process.exit(failed ? 1 : 0);
