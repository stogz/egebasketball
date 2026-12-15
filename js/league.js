/* ==========================================================================
   EGE in the NBA: the SAMPLE league
   Made-up players for every franchise, so the front-office AI has rosters
   to think about before the real league exists. Names are invented and
   every number is seeded, so each visit shows the same league. When the
   Timeline section sets up the real league, rosters come from the
   database and this file is only used by tools/league-sim.js.

   EGE.league.sample(year)    every team that season: identity, roster,
                              strength, expected wins, mode, sample record
   EGE.league.makePlayer()    one player from a position, archetype, overall
   EGE.league.draftClass()    a seeded class of prospects
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var A = EGE.attributes;
  var X = EGE.economy;
  var F = EGE.franchises;
  var I = EGE.identities;
  var M = EGE.management;

  var FIRST = ['Aaron', 'Adam', 'Alex', 'Andre', 'Ben', 'Brandon', 'Brent', 'Brian', 'Calvin', 'Cameron', 'Carl', 'Casey',
    'Chad', 'Chris', 'Cliff', 'Corey', 'Craig', 'Curtis', 'Dale', 'Damon', 'Dan', 'Darius', 'Darnell', 'Darren', 'Dean',
    'Derek', 'Devin', 'Dominic', 'Doug', 'Drew', 'Dwayne', 'Eddie', 'Eric', 'Evan', 'Felix', 'Frank', 'Gary', 'Glen',
    'Grant', 'Greg', 'Hank', 'Isaiah', 'Ivan', 'Jalen', 'Jamal', 'Jason', 'Javier', 'Jeff', 'Jerome', 'Joel', 'Jose',
    'Julian', 'Justin', 'Keith', 'Kelvin', 'Kenny', 'Kevin', 'Kyle', 'Lamar', 'Lance', 'Leon', 'Luis', 'Malik', 'Marcus',
    'Mario', 'Mark', 'Marvin', 'Matt', 'Maurice', 'Miles', 'Nate', 'Neil', 'Nick', 'Omar', 'Owen', 'Pat', 'Quentin',
    'Ray', 'Reggie', 'Ricky', 'Rob', 'Rodney', 'Roland', 'Ron', 'Russell', 'Ryan', 'Scott', 'Sean', 'Seth', 'Shane',
    'Stan', 'Terrence', 'Terry', 'Theo', 'Tim', 'Todd', 'Tony', 'Travis', 'Trevor', 'Troy', 'Tyrone', 'Victor', 'Walt',
    'Wes', 'Xavier', 'Zach'];
  var LAST = ['Abbott', 'Ainsworth', 'Alvarez', 'Ashby', 'Atwater', 'Banner', 'Barlow', 'Beckett', 'Benton', 'Bixby',
    'Blanchard', 'Bolden', 'Bowers', 'Boyd', 'Bradford', 'Brannon', 'Briggs', 'Burnett', 'Calloway', 'Carver', 'Cassidy',
    'Chapman', 'Clement', 'Cobb', 'Conway', 'Crane', 'Crowley', 'Dalton', 'Darby', 'Dawson', 'Dempsey', 'Denton', 'Dorsey',
    'Doyle', 'Drake', 'Dunbar', 'Easton', 'Eckert', 'Emery', 'Farrell', 'Fenton', 'Fields', 'Finch', 'Fleming', 'Fowler',
    'Gaines', 'Garrison', 'Gentry', 'Goode', 'Graves', 'Greer', 'Hadley', 'Hale', 'Hammond', 'Harmon', 'Hartley',
    'Hayden', 'Hendricks', 'Hobbs', 'Holloway', 'Hopkins', 'Hutchins', 'Jarrett', 'Jenkins', 'Kendall', 'Kirby',
    'Knowles', 'Lacey', 'Lambert', 'Langley', 'Leland', 'Lowell', 'Lyons', 'Maddox', 'Marsh', 'Mayfield', 'McBride',
    'McCall', 'Merritt', 'Mosley', 'Newsome', 'Norwood', 'Oakes', 'Ogden', 'Osborne', 'Pace', 'Palmer', 'Pearce',
    'Pennington', 'Pike', 'Pruitt', 'Quinn', 'Ramsey', 'Rhodes', 'Ridley', 'Rollins', 'Royce', 'Rutledge', 'Sawyer',
    'Shelton', 'Shepherd', 'Simms', 'Slater', 'Snyder', 'Spears', 'Stafford', 'Stanton', 'Sutton', 'Tanner', 'Tate',
    'Tillman', 'Townsend', 'Underwood', 'Vance', 'Walsh', 'Warner', 'Watts', 'Weaver', 'Wheeler', 'Whitfield',
    'Whitlock', 'Wilder', 'Wolfe', 'Woodard', 'Wyatt', 'Yates', 'Yeager', 'York'];

  function pick(list, rnd) { return list[Math.floor(rnd() * list.length)]; }
  function gauss(rnd) { return Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd()); }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  /* shift every rating together until the overall (best position) is `ovr` */
  function shiftTo(r, ovr) {
    for (var guard = 0; guard < 60; guard += 1) {
      var o = A.overall(r);
      if (o === ovr) { return r; }
      var step = o < ovr ? 1 : -1;
      A.list.forEach(function (a) { r[a.key] = A.clamp(r[a.key] + step); });
    }
    return r;
  }

  /* share of a young player's growth room he'll actually use: most use
     about half, a few use all of it and more. Tuned with tools/league-sim.js
     so a draft class has about one future 90 and a 95 every few years. */
  function upside(rnd) { return 0.1 + 1.6 * Math.pow(rnd(), 2.6); }

  var nextId = 0;
  /* o: { pos, arch, ovr, age, ceiling, year, id, name } */
  function makePlayer(rnd, o) {
    var arch = o.arch || pick(A.archetypeDefs.filter(function (a) { return a.pos.indexOf(o.pos) !== -1; }), rnd).key;
    var base = M.prototype(arch, o.pos, o.ovr).ratings;
    var r = {};
    A.list.forEach(function (a) { r[a.key] = A.clamp(base[a.key] + Math.round(rnd() * 8 - 4)); });
    shiftTo(r, o.ovr);
    var age = o.age;
    var ceiling = typeof o.ceiling === 'number' ? o.ceiling
      : (age <= 25 ? Math.round(clamp(o.ovr + M.growthLeft(age) * upside(rnd), o.ovr, 99)) : o.ovr);
    nextId += 1;
    return {
      id: o.id || 'L' + nextId, name: o.name || pick(FIRST, rnd) + ' ' + pick(LAST, rnd),
      age: age, ratings: r, ovr: A.overall(r), pos: A.bestPosition(r), arch: arch, ceiling: ceiling,
      yearsInLeague: o.yearsInLeague || 0, contract: o.contract || null
    };
  }

  /* a contract for a player already in the league */
  function vetContract(p, year, rnd) {
    var worth = X.marketValue({ ovr: p.ovr, age: p.age, year: year, yearsInLeague: p.yearsInLeague });
    var max = X.maxContract(year, p.yearsInLeague);
    var aav = clamp(worth * (0.65 + rnd() * 0.7), X.vetMinimum(year), max);
    return { aav: Math.round(aav * 100) / 100, years: 1 + Math.floor(rnd() * 4) };
  }

  /* the best a player that age plausibly is today: a 19-year-old is at most
     a top rookie (74), +3 a year, anything goes from 25 */
  function maxAtAge(age) { return age >= 25 ? 99 : 74 + 3 * (age - 19); }

  /* overall by roster spot, best to 13th, on Sam's ladder: a team's star is
     an All-Star (high 80s to 90), starters mid-70s to mid-80s, then the
     bench down to the end of the roster */
  var SLOTS = [89, 83, 80, 78, 76, 74, 72, 70, 68, 66, 64, 62, 60];
  var POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C', 'PG', 'SG', 'SF', 'PF', 'C'];

  function roster(team, year, rnd) {
    var talent = Math.round(gauss(rnd) * 2.5);
    var star = rnd() < 0.1 ? 7 : (rnd() < 0.28 ? 4 : 0);
    var ageLean = Math.round(gauss(rnd) * 2);
    var spots = POSITIONS.concat([pick(['PG', 'SG'], rnd), pick(['SF', 'SG'], rnd), pick(['PF', 'C'], rnd)])
      .sort(function () { return rnd() - 0.5; });
    return SLOTS.map(function (ovr, i) {
      var target = clamp(Math.round(ovr + talent + (i === 0 ? star : 0) + gauss(rnd) * 1.5), 55, 95);
      var age = clamp(Math.round(27 + ageLean + gauss(rnd) * 3.6), 19, 37);
      /* nobody is a finished star at 19: push the age up until the overall fits it */
      while (target > maxAtAge(age)) { age += 1; }
      var yil = Math.max(0, age - 19 - Math.floor(rnd() * 3));
      var p = makePlayer(rnd, { pos: spots[i], ovr: target, age: age, yearsInLeague: yil });
      if (yil <= 3 && age <= 23) {
        var slot = clamp(Math.round(1 + (84 - p.ovr) * 2), 1, 45);
        p.contract = { aav: M.rookieScale(slot, year - yil), years: Math.max(1, 4 - yil), rookie: true };
      } else {
        p.contract = vetContract(p, year, rnd);
      }
      p.team = team.id;
      return p;
    });
  }

  /* prospects for one draft: the best around 75 and 19 years old, the rest
     older and lower, ceilings that vary a lot (that's the gamble) */
  function draftClass(year, rnd, count) {
    var out = [];
    for (var i = 0; i < (count || 60); i += 1) {
      var age = clamp(19 + Math.floor(rnd() * 4) + (i > 30 ? 1 : 0), 19, 23);
      var ovr = clamp(Math.round(75 - i * 0.22 - (age - 19) * 0.5 + gauss(rnd) * 2.2), 58, 80);
      var ceiling = Math.round(clamp(ovr + M.growthLeft(age) * upside(rnd), ovr + 2, 99));
      out.push(makePlayer(rnd, { pos: pick(A.positions, rnd), ovr: ovr, age: age, ceiling: ceiling, yearsInLeague: 0 }));
    }
    return out;
  }

  var cache = {};

  /* every team that season with a seeded roster, its strength, expected
     wins, mode (with the reason) and a sample record after `games` games */
  function sample(year, games) {
    var key = year + ':' + (games || 0);
    if (cache[key]) { return cache[key]; }
    var rnd = EGE.rng('sample-league:' + year);
    var teams = F.forSeason(year).map(function (t) {
      t.identity = I.identity(t.id, year);
      t.roster = roster(t, year, rnd);
      t.strength = M.strength(t.roster);
      return t;
    });
    var avg = teams.reduce(function (s, t) { return s + t.strength; }, 0) / teams.length;
    teams.forEach(function (t) {
      t.wins = M.expectedWins(t.strength, avg);
      t.modeWhy = M.modeFor(t, { wins: t.wins });
      t.mode = t.modeWhy.key;
      if (games) {
        var w = 0;
        for (var g = 0; g < games; g += 1) { if (rnd() < t.wins / 82) { w += 1; } }
        t.w = w;
        t.l = games - w;
      }
    });
    cache[key] = teams;
    return teams;
  }

  EGE.league = { sample: sample, makePlayer: makePlayer, draftClass: draftClass, vetContract: vetContract, shiftTo: shiftTo };
}());
