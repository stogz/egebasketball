/* ==========================================================================
   EGE in the NBA: the economy
   Every number about XP and cash lives here. Nothing else invents a price.

   TWO CURRENCIES (Sam's spec)
     XP    spent only on attributes: rating points and offseason training.
     Cash  spent only on the Cards page.

   WHERE THEY COME FROM
     1. Games. Every game a player finishes pays XP and cash. A better game
        pays more, a weak one still pays something.
     2. Sponsorship deals (pros only). A sponsor pays XP or cash each time
        the player hits its criterion, plus a signing bonus. Dynamic
        criteria (5+ threes in a game) can hit many times a season; static
        ones (make the All-Star team) once a year. 1 to 10 seasons.
     3. XP salary (NBA only). Paid every offseason for the length of the
        contract, set when it's signed: full if the contract matched the
        player's market value, much less after taking a discount, a bonus
        for a max deal and a cut for a veteran minimum.

   BALANCE: NO RICH-GET-RICHER LOOP
   In EGE Football a maxed-out player played better, so earned more XP,
   so pulled further away. Here every income source is measured against
   what the player is expected to do, not against the league:
     - A game is graded against what that overall should produce (the
       expected Game Score for those minutes). A 95 who scores 30 and a 72
       who scores 18 can be having the same night, and they're paid the same.
     - XP salary depends on how close the contract is to market value, not
       on how many dollars it is. A max deal adds a fixed bonus, that's all.
     - Sponsors size their criteria to the player: a great shooter is
       offered 7+ threes, a poor one 3+, for about the same expected payout.
       What pays is choosing deals well (and growing into them).
     - Points cost more the higher the rating, so the top is slow for all.
     - Height makes some skills cheaper and others dearer (builds, below),
       and the two sides even out: no height is the right answer.
   The one thing left that separates players is how well they spend.
   tools/economy-sim.js plays out whole careers to check it.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var A = EGE.attributes;

  function round5(n) { return Math.max(5, Math.round(n / 5) * 5); }

  /* how amounts read on the site: 1,250 XP · $1,250 · $30.0M */
  function commas(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function fmtXp(n) { return commas(n) + ' XP'; }
  function fmtCash(n) { return '$' + commas(n); }
  function fmtMillions(m) { return '$' + (Math.round(m * 10) / 10).toFixed(1) + 'M'; }

  /* --- the knobs -----------------------------------------------------------------
     Every number tools/economy-sim.js tunes. It plays out whole careers and
     checks them against Sam's development ladder; change one here, run it.
     (node tools/economy-sim.js --set xpUnit=6,salaryXp=500 tries values
     without editing this file.) */
  var TUNE = {
    xpUnit: 5,           /* rating point price scale */
    costPower: 1.5,      /* how much faster prices climb near 99 */
    trainingBase: 150,   /* first training session of an offseason */
    hsXp: 60, hsCash: 20,          /* a solid game's pay, per level */
    collegeXp: 75, collegeCash: 25,
    nbaXp: 20, nbaCash: 60,
    salaryXp: 500,       /* a full XP salary, every offseason */
    campXp: 100,         /* a summer camp, per point of its XP score (1-5) */
    dealEvXp: 130,       /* what one XP sponsor deal pays in a season, on average */
    dealEvCash: 350,
    agingStart: 28       /* first offseason Athletics slip */
  };

  /* --- rating points --------------------------------------------------------
     cost = xpUnit x (100 / (100 - rating)) ^ costPower, rounded to 5:
       50: 15 XP   60: 20   70: 30   75: 40   80: 55   85: 85   90: 160
       95: 445   98: 1,770
     Cheap at the bottom so high school and college move fast; a wall near
     99 so only a generational player gets there. That's the standard price;
     a player pays it times their height's factor for that skill (below). */
  function pointCost(rating, factor) {
    if (rating >= A.max) { return Infinity; }
    var standard = round5(TUNE.xpUnit * Math.pow(100 / (100 - rating), TUNE.costPower));
    return factor == null ? standard : Math.max(1, Math.round(standard * factor));
  }

  /* XP for `steps` points starting at `rating`, each priced where it lands */
  function costFor(rating, steps, factor) {
    var total = 0;
    for (var i = 0; i < steps; i += 1) {
      var c = pointCost(rating + i, factor);
      if (!isFinite(c)) { return Infinity; }
      total += c;
    }
    return total;
  }

  /* --- the next overall ------------------------------------------------------
     What n points in a rating add to the overall (at one position, or at the
     best, which they can change), and how far a player is from his next one:
     { ovr, next, progress 0 to 1, share, xp }. The xp buys the best point for
     its price, one after another, until the overall rounds up (EGE Football's
     shop does the same). A beginner's overall is held up at the floor of 25,
     so his first one is a long way: from where every rating is 25. `share` is
     how much of the way 1.0 of overall is. */
  function pointGain(ratings, key, n, pos) {
    var up = Object.assign({}, ratings);
    up[key] = Math.min(A.max, up[key] + n);
    return Math.max(0, A.exact(up, pos) - A.exact(ratings, pos));
  }
  function nextOverall(ratings, height) {
    var pos = A.bestPosition(ratings);
    var ovr = A.overall(ratings);
    if (ovr >= A.max) { return { ovr: ovr, next: null, progress: 1, xp: 0 }; }
    var now = Object.assign({}, ratings);
    var skills = A.list.filter(function (a) { return !a.trainingOnly && a.weight[pos]; });
    var xp = 0;
    for (var i = 0; i < 600 && A.overall(now) <= ovr; i += 1) {
      var best = null;
      skills.forEach(function (a) {
        var cost = pointCost(now[a.key], skillFactor(a.key, height));
        var worth = isFinite(cost) ? pointGain(now, a.key, 1, pos) / cost : 0;
        if (worth > 0 && (!best || worth > best.worth)) { best = { key: a.key, cost: cost, worth: worth }; }
      });
      if (!best) { xp = null; break; }
      now[best.key] += 1;
      xp += best.cost;
    }
    var from = ovr - 0.5;
    if (ovr === A.min) {
      var none = {};
      A.list.forEach(function (a) { none[a.key] = A.min; });
      from = Math.min(from, A.exact(none, pos));
    }
    var way = ovr + 0.5 - from;
    return { ovr: ovr, next: ovr + 1, progress: Math.max(0, Math.min(1, (A.exact(ratings, pos) - from) / way)), share: 1 / way, xp: xp };
  }

  /* --- builds: what height does to the price of a skill ---------------------------
     Sam (2026-12-27): builds have to be balanced. A guard picks up shooting
     more easily (not for free: every point is still bought), and has a much
     harder time with rebounding, hustle and interior defense. Over 6'8" the
     three is the hard one, while the mid-range stays easy enough.

     Each family of skills has a factor on the standard price at five
     heights; heights in between are read off the line between them, and
     past the ends it stays flat. A skill in no family costs the standard
     price at every height (passing, vision, shot IQ, layups ...), and so
     does everything until a player has picked a height. Athletics are
     trained, not bought, so height doesn't touch them.

     It's height, not a position label: a position is only what the ratings
     add up to (attributes.js), so it can't be switched for cheaper points.

     What each height saves on its own skills it pays back on the others it
     needs, so the same XP buys about the same overall at any height:
     tools/build-check.js measures that. Change a factor, run it. */
  var BUILD_HEIGHTS = [73, 77, 80, 82, 84];     /* 6'1", 6'5", 6'8", 6'10", 7'0" */
  var BUILDS = [
    { key: 'three', label: 'Three-point', skills: ['three'], factor: [0.88, 0.92, 1, 1.4, 1.8] },
    { key: 'shooting', label: 'Shooting off the catch and the dribble', skills: ['spot_up', 'transition', 'off_screen', 'pull_up', 'step_back'], factor: [0.9, 0.93, 1, 1.1, 1.25] },
    { key: 'midrange', label: 'Mid-range and free throws', skills: ['deep_mid', 'close_mid', 'free_throw'], factor: [0.92, 0.95, 1, 1, 1] },
    { key: 'ball', label: 'Ball handling and guarding the ball', skills: ['handle', 'security', 'poa', 'driving', 'floater'], factor: [1, 1, 1, 1.15, 1.35] },
    { key: 'wing', label: 'Guarding wings', skills: ['wing'], factor: [1.35, 1.15, 1, 1, 1.15] },
    { key: 'inside', label: 'Post game and dunks inside', skills: ['post', 'post_moves', 'stand_dunk'], factor: [1.4, 1.2, 1, 1, 1] },
    { key: 'glass', label: 'Rebounding and hustle', skills: ['oreb', 'dreb', 'hustle'], factor: [1.9, 1.6, 1, 0.9, 0.9] },
    { key: 'interior', label: 'Rim protection and shot blocking', skills: ['rim', 'block'], factor: [2.2, 1.8, 1.1, 0.9, 0.9] },
    { key: 'help', label: 'Off-ball help', skills: ['help'], factor: [1.4, 1.25, 1, 1, 1] }
  ];
  var BUILD_OF = {};
  BUILDS.forEach(function (b) { b.skills.forEach(function (k) { BUILD_OF[k] = b; }); });

  /* a build family's factor at a height (inches; null: not picked yet) */
  function buildFactor(b, height) {
    if (!height) { return 1; }
    var h = BUILD_HEIGHTS;
    if (height <= h[0]) { return b.factor[0]; }
    for (var i = 1; i < h.length; i += 1) {
      if (height <= h[i]) {
        return Math.round((b.factor[i - 1] + (b.factor[i] - b.factor[i - 1]) * (height - h[i - 1]) / (h[i] - h[i - 1])) * 100) / 100;
      }
    }
    return b.factor[h.length - 1];
  }
  /* what a skill's points cost at a height, against the standard price */
  function skillFactor(key, height) {
    var b = BUILD_OF[key];
    return b ? buildFactor(b, height) : 1;
  }

  /* --- offseason training (Athletics only) ------------------------------------
     +3 to one Athletics rating, priced by how many times you've trained this
     offseason: 150, 300, 600 ... then a d12 for the risk (js/data.js). */
  var TRAINING_GAIN = 3;
  function trainingCost(timesThisOffseason) { return TUNE.trainingBase * Math.pow(2, timesThisOffseason); }

  /* --- summer camps (js/camps.js) -------------------------------------------------
     The camp's XP score (Sam's 1-5) x campXp: 3 is 300 XP, 5 is 500, a
     third to a half of a high-school season's game pay (tools/economy-sim.js
     keeps a smart spender's overall entering college on Sam's ladder with
     it). The national showcases pay
     by performance too (z: how far above or below his level the week was),
     from x0.4 for a disaster to x1.6 for a dominant week. */
  function campXp(score, z) {
    var m = z == null ? 1 : Math.max(0.4, Math.min(1.6, 1 + 0.35 * z));
    return round5(TUNE.campXp * score * m);
  }

  /* --- boosters (the exception: bought with XP) ----------------------------------
     Stuck on an upcoming game from your schedule (#me), five a season. They
     don't promise anything, they heavily raise the odds of a good game
     (Website.md, Simulation): in the sim, `odds` of the time the game lands
     in the booster's `band` of grades (z, see gamePay below), otherwise it's
     an ordinary game. A boosted game also pays by its grade, so some XP
     comes back, but never as much as the booster cost: boosters are for
     big nights (LIVES, the playoffs, award races), not for farming XP.
     tools/economy-sim.js checks that. */
  var BOOSTERS = {
    holo:   { kind: 'holo', mult: '2.5x', name: 'Holo booster', price: 90, band: [1.1, 2.4],
      promise: 'A great to amazing game' },
    gold:   { kind: 'gold', mult: '2.0x', name: 'Gold booster', price: 45, band: [0.4, 1.4],
      promise: 'A slightly above average to great game' },
    silver: { kind: 'silver', mult: '1.5x', name: 'Silver booster', price: 20, band: [0, 0.8],
      promise: 'A regular to slightly above average game' }
  };
  var BOOST_ODDS = 0.8;

  /* --- card packs (cash) ---------------------------------------------------------
     An NBA season pays about $5,000 in cash (games and cash sponsors), high
     school and college much less. */
  var PACK_PRICES = { standard: 300, premium: 750 };

  /* --- game pay ---------------------------------------------------------------- */

  /* what a level of play pays per game, before the grade. Pre-NBA seasons are
     short, so each game is worth more; pros also have salary and sponsors. */
  var PHASES = {
    hs:      { label: 'High school', games: 25, get xp() { return TUNE.hsXp; }, get cash() { return TUNE.hsCash; } },
    college: { label: 'College', games: 32, get xp() { return TUNE.collegeXp; }, get cash() { return TUNE.collegeCash; } },
    nba:     { label: 'NBA', games: 82, get xp() { return TUNE.nbaXp; }, get cash() { return TUNE.nbaCash; } }
  };

  /* Hollinger's Game Score: one number for a box score line */
  function gameScore(b) {
    return (b.pts || 0) + 0.4 * (b.fgm || 0) - 0.7 * (b.fga || 0) - 0.4 * ((b.fta || 0) - (b.ftm || 0)) +
      0.7 * (b.oreb || 0) + 0.3 * (b.dreb || 0) + (b.stl || 0) + 0.7 * (b.ast || 0) + 0.7 * (b.blk || 0) -
      0.4 * (b.pf || 0) - (b.tov || 0);
  }

  /* what a player of this overall should put up over these minutes.
     NBA: measured on the game sim (js/game.js, tools/sim-check.js), which
     plays the real league to its real numbers: per 36 minutes, 73 (average
     rookie) 8.5, 80 11, 90 14, 99 17 (Shaq's real 1997-98 was about 21, a
     99 season). High school: measured on the engine's high-school games
     (js/highschool.js, tools/hs-check.js), 50 about 9, 60 about 13, against
     an average schedule: a tougher one grades you a little lower (and pays
     a little less), a small-school one a little higher. College: the
     sample's curve until those games are simulated too. */
  function expectedGameScore(ovr, minutes, phase) {
    var per36 = !phase || phase === 'nba' ? Math.max(2, 0.336 * (ovr - 47.8))
      : (phase === 'hs' ? Math.max(2, 8.7 + 0.42 * (ovr - 50)) : Math.max(2, 3 + 0.5 * (ovr - 55)));
    return per36 * (minutes || 0) / 36;
  }
  /* how much one night swings around that (the sim's: about 6 a 36 minutes) */
  function gameScoreSpread(minutes, phase) { return Math.max(2.5, (!phase || phase === 'nba' ? 6 : 7) * Math.sqrt((minutes || 0) / 36)); }

  /* grade bands on z = (game score - expected) / spread */
  var GRADES = [
    { key: 'monster', min: 1.8, label: 'Monster game', mult: 2.2 },
    { key: 'great', min: 1.1, label: 'Great game', mult: 1.7 },
    { key: 'good', min: 0.4, label: 'Good game', mult: 1.3 },
    { key: 'solid', min: -0.3, label: 'Solid', mult: 1 },
    { key: 'below', min: -1, label: 'Below par', mult: 0.8 },
    { key: 'rough', min: -Infinity, label: 'Rough night', mult: 0.5 }
  ];

  function gradeFor(z) {
    for (var i = 0; i < GRADES.length; i += 1) { if (z >= GRADES[i].min) { return GRADES[i]; } }
    return GRADES[GRADES.length - 1];
  }

  /* One game's pay. game = { phase, ovr, minutes, box, playoff }.
     A game not played (DNP, injured) pays nothing. Playing time scales
     the pay a little (0.6 at no minutes to 1 at 36), so a starter's night is
     worth more than garbage time, but a bench player who plays well above
     that level still out-earns a star who coasts. Playoff games pay 1.25x. */
  function gamePay(game) {
    var phase = PHASES[game.phase] || PHASES.nba;
    var minutes = game.minutes || 0;
    if (minutes <= 0) { return { xp: 0, cash: 0, z: 0, grade: null, gameScore: 0, expected: 0 }; }
    var gs = gameScore(game.box || {});
    var expected = expectedGameScore(game.ovr, minutes, game.phase);
    var z = (gs - expected) / gameScoreSpread(minutes, game.phase);
    var g = gradeFor(z);
    var time = 0.6 + 0.4 * Math.min(1, minutes / 36);
    var playoff = game.playoff ? 1.25 : 1;
    return {
      xp: Math.round(phase.xp * g.mult * time * playoff),
      cash: Math.round(phase.cash * g.mult * time * playoff),
      z: z, grade: g, gameScore: Math.round(gs * 10) / 10, expected: Math.round(expected * 10) / 10
    };
  }

  /* --- contracts and XP salary --------------------------------------------------
     The real NBA salary cap by season (first year of the season), so market
     values read like the real thing: "$30.0 million estimated worth". */
  var CAP = {
    1997: 26.9, 1998: 30.0, 1999: 34.0, 2000: 35.5, 2001: 42.5, 2002: 40.3, 2003: 43.8, 2004: 43.9,
    2005: 49.5, 2006: 53.1, 2007: 55.6, 2008: 58.7, 2009: 57.7, 2010: 58.0, 2011: 58.0, 2012: 58.0,
    2013: 58.7, 2014: 63.1, 2015: 70.0, 2016: 94.1, 2017: 99.1, 2018: 101.9, 2019: 109.1
  };
  function salaryCap(year) {
    if (CAP[year]) { return CAP[year]; }
    return year < 1997 ? CAP[1997] : CAP[2019] * Math.pow(1.04, year - 2019);
  }

  /* the salary floor, the least a team has to spend in a season: 75% of the
     cap (1995, 1999 and 2005 CBAs), 85% in the first two seasons of the 2011
     CBA, 90% since */
  function salaryFloor(year) { return salaryCap(year) * (year >= 2013 ? 0.9 : (year >= 2011 ? 0.85 : 0.75)); }

  /* a team's salaries this season and the five after it (contract: { aav,
     years left, this one included }), the best paid first:
     { years: [first year of each season], rows: [{ p, pay: [6] }], total: [6],
       caps: [6], payroll, cap, floor }; pay is 0 once his contract is up */
  function capSheet(roster, year) {
    var years = [0, 1, 2, 3, 4, 5].map(function (i) { return year + i; });
    var rows = roster.map(function (p) {
      var c = p.contract || { aav: 0, years: 0 };
      return { p: p, pay: years.map(function (y, i) { return i < c.years ? c.aav : 0; }) };
    }).sort(function (a, b) { return b.pay[0] - a.pay[0] || b.p.ovr - a.p.ovr; });
    var total = years.map(function (y, i) { return rows.reduce(function (s, r) { return s + r.pay[i]; }, 0); });
    return { years: years, rows: rows, total: total, caps: years.map(salaryCap), payroll: total[0], cap: salaryCap(year), floor: salaryFloor(year) };
  }

  /* max contract share of the cap by years in the league (1999 CBA) */
  function maxContract(year, yearsInLeague) {
    var share = yearsInLeague >= 10 ? 0.35 : (yearsInLeague >= 7 ? 0.3 : 0.25);
    return Math.round(salaryCap(year) * share * 10) / 10;
  }
  /* veteran minimum, roughly 2% of the cap */
  function vetMinimum(year) { return Math.round(salaryCap(year) * 0.02 * 100) / 100; }

  /* share of the cap a player is worth on the open market, by overall:
     65 a minimum deal, 73 ~3%, 80 ~12%, 85 ~20%, 90 ~28%, 94+ the max */
  var VALUE_CURVE = [[60, 0.02], [65, 0.02], [73, 0.035], [80, 0.12], [85, 0.2], [90, 0.28], [94, 0.35]];
  function valueShare(ovr) {
    if (ovr <= VALUE_CURVE[0][0]) { return VALUE_CURVE[0][1]; }
    for (var i = 1; i < VALUE_CURVE.length; i += 1) {
      var a = VALUE_CURVE[i - 1];
      var b = VALUE_CURVE[i];
      if (ovr <= b[0]) { return a[1] + (b[1] - a[1]) * (ovr - a[0]) / (b[0] - a[0]); }
    }
    return VALUE_CURVE[VALUE_CURVE.length - 1][1];
  }

  /* teams pay less for a player on the way down */
  function ageFactor(age) {
    if (age <= 29) { return 1; }
    return Math.max(0.45, 1 - 0.08 * (age - 29));
  }

  /* estimated market value, $ millions a season */
  function marketValue(p) {
    var cap = salaryCap(p.year);
    var v = cap * valueShare(p.ovr) * ageFactor(p.age || 25);
    var max = maxContract(p.year, p.yearsInLeague || 0);
    return Math.round(Math.max(vetMinimum(p.year), Math.min(max, v)) * 10) / 10;
  }

  /* XP salary, every offseason of the contract, fixed when it's signed.
       full rate x (contract / market value)^3, never below 20%
       (taking $23M when worth $30M is 0.77 -> 45% of full: "greatly reduced")
       + a little for being overpaid (up to +10%)
       + 20% of the full rate for a max contract, - 30% for a veteran minimum.
     Rookie-scale deals are paid at the full rate. */

  function salaryXP(c) {
    var r = c.rookieScale ? 1 : (c.market > 0 ? c.aav / c.market : 1);
    var rate = r >= 1 ? 1 + Math.min(0.1, (r - 1) * 0.5) : Math.max(0.2, Math.pow(r, 3));
    var bonus = (c.max ? 0.2 : 0) - (c.vetMin ? 0.3 : 0);
    return Math.max(0, Math.round(TUNE.salaryXp * (rate + bonus) / 5) * 5);
  }

  /* --- sponsorship deals ----------------------------------------------------------
     Made-up 90s brands. Each sponsor pays in XP or in cash. */
  var SPONSORS = [
    { id: 'skyline', name: 'Skyline Sneakers', pays: 'xp' },
    { id: 'bolt', name: 'Bolt Sports Drink', pays: 'cash' },
    { id: 'rimrocket', name: 'Rim Rocket Cereal', pays: 'cash' },
    { id: 'pagerplus', name: 'Pager Plus', pays: 'xp' },
    { id: 'glacier', name: 'Glacier Spring Water', pays: 'xp' },
    { id: 'bigslice', name: 'Big Slice Pizza', pays: 'cash' },
    { id: 'dialup', name: 'DialUp Online', pays: 'xp' },
    { id: 'velocity', name: 'Velocity Basketballs', pays: 'xp' },
    { id: 'neoncola', name: 'Neon Cola', pays: 'cash' },
    { id: 'hardcourt', name: 'Hard Court Trading Cards', pays: 'cash' },
    { id: 'fastlane', name: 'Fast Lane Motors', pays: 'cash' },
    { id: 'arcade', name: 'Arcade City', pays: 'xp' }
  ];

  /* league three-point attempts per team game, by season, over the 2010
     level: 1998 ~13, 2010 ~18, 2019 ~32. Sponsors ask for fewer threes in
     the 90s than in the 2010s. */
  var ERA_THREES = [[1997, 0.7], [2003, 0.8], [2008, 1], [2012, 1.1], [2015, 1.35], [2017, 1.6], [2019, 1.8]];
  function eraThrees(year) {
    if (!year || year <= ERA_THREES[0][0]) { return ERA_THREES[0][1]; }
    for (var i = 1; i < ERA_THREES.length; i += 1) {
      var a = ERA_THREES[i - 1];
      var b = ERA_THREES[i];
      if (year <= b[0]) { return a[1] + (b[1] - a[1]) * (year - a[0]) / (b[0] - a[0]); }
    }
    return ERA_THREES[ERA_THREES.length - 1][1];
  }

  /* A rough per-36-minute stat line from ratings, used only to price offers
     (the real sim decides what actually happens). */
  function statModel(r, year) {
    var c = A.composites(r);
    var ovr = A.overall(r);
    return {
      pts: Math.max(4, 0.55 * (ovr - 45) + (c.creation - 70) * 0.12),
      threes: Math.max(0.1, (c.spacing - 50) * 0.09 * eraThrees(year)),
      reb: Math.max(1.5, (c.rebounding - 40) * 0.25),
      ast: Math.max(0.8, (c.playmaking - 45) * 0.22),
      stl: Math.max(0.3, (c.disruption - 45) * 0.05),
      /* blocks climb fast at the top: 50 ~0.1, 75 ~1.4, 95 ~4 per 36 */
      blk: Math.max(0.05, 4 * Math.pow(Math.max(0, A.blend(r, { block: 2, rim: 1 }) - 45) / 50, 2)),
      ftm: Math.max(0.5, (c.rimPressure - 40) * 0.13 * (r.free_throw || 70) / 75)
    };
  }

  /* expected minutes in the NBA by overall: deep bench to star */
  function expectedMinutes(ovr) {
    if (ovr >= 85) { return 36; }
    if (ovr >= 80) { return 32; }
    if (ovr >= 75) { return 27; }
    if (ovr >= 70) { return 20; }
    return 12;
  }

  function poissonAtLeast(lambda, k) {
    var p = Math.exp(-lambda);
    var cdf = 0;
    for (var i = 0; i < k; i += 1) { cdf += p; p = p * lambda / (i + 1); }
    return Math.max(0, 1 - cdf);
  }
  function normalAtLeast(mean, sd, x) {
    var z = (x - 0.5 - mean) / sd;
    /* Abramowitz-Stegun erf */
    var t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
    var y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z / 2);
    var cdf = 0.5 * (1 + (z >= 0 ? y : -y));
    return 1 - cdf;
  }

  /* per-game criteria. `tiers` are the thresholds a sponsor can pick;
     prob(model, minutes, k) is the chance of hitting k in one game. */
  var DYNAMIC = [
    { key: 'threes', text: function (k) { return 'Hit ' + k + '+ threes in a game'; }, tiers: [2, 3, 4, 5, 6, 7, 8],
      prob: function (m, min, k) { return poissonAtLeast(m.threes * min / 36, k); }, stat: function (b) { return b.tpm || 0; } },
    { key: 'points', text: function (k) { return 'Score ' + k + '+ points'; }, tiers: [15, 20, 25, 30, 35, 40],
      prob: function (m, min, k) { return normalAtLeast(m.pts * min / 36, 7, k); }, stat: function (b) { return b.pts || 0; } },
    { key: 'rebounds', text: function (k) { return 'Grab ' + k + '+ rebounds'; }, tiers: [8, 10, 12, 15, 18],
      prob: function (m, min, k) { return poissonAtLeast(m.reb * min / 36, k); }, stat: function (b) { return (b.oreb || 0) + (b.dreb || 0); } },
    { key: 'assists', text: function (k) { return 'Dish ' + k + '+ assists'; }, tiers: [6, 8, 10, 12, 15],
      prob: function (m, min, k) { return poissonAtLeast(m.ast * min / 36, k); }, stat: function (b) { return b.ast || 0; } },
    { key: 'steals', text: function (k) { return 'Record ' + k + '+ steals'; }, tiers: [2, 3, 4, 5],
      prob: function (m, min, k) { return poissonAtLeast(m.stl * min / 36, k); }, stat: function (b) { return b.stl || 0; } },
    { key: 'blocks', text: function (k) { return 'Block ' + k + '+ shots'; }, tiers: [2, 3, 4, 5, 6],
      prob: function (m, min, k) { return poissonAtLeast(m.blk * min / 36, k); }, stat: function (b) { return b.blk || 0; } },
    { key: 'free_throws', text: function (k) { return 'Make ' + k + '+ free throws'; }, tiers: [6, 8, 10, 12],
      prob: function (m, min, k) { return poissonAtLeast(m.ftm * min / 36, k); }, stat: function (b) { return b.ftm || 0; } }
  ];

  /* once-a-season criteria, by overall (All-Star ~90, fringe high 80s) */
  function logistic(x, mid, width) { return 1 / (1 + Math.exp(-(x - mid) / width)); }
  var STATIC = [
    { key: 'games70', text: 'Play 70+ games', prob: function (o) { return 0.75; } },
    { key: 'starter', text: 'Start 50+ games', prob: function (o) { return logistic(o, 78, 2.5); } },
    { key: 'playoffs', text: 'Make the playoffs', prob: function () { return 0.5; } },
    { key: 'allstar', text: 'Make the All-Star team', prob: function (o) { return logistic(o, 88.5, 1.5); } },
    { key: 'allnba', text: 'Make an All-NBA team', prob: function (o) { return logistic(o, 92.5, 1.5); } },
    { key: 'mvp_top5', text: 'Finish top 5 in MVP voting', prob: function (o) { return logistic(o, 95, 1.3); } }
  ];

  /* what one deal is worth in a season, on average: about 7% of an NBA
     season's game XP (cash deals: of its game cash), whoever the player is */
  var MAX_DEALS = 3;
  var LENGTHS = [[1, 30], [2, 20], [3, 18], [4, 10], [5, 8], [6, 5], [7, 3], [8, 2], [9, 2], [10, 2]];

  function pick(list, rnd) { return list[Math.floor(rnd() * list.length)]; }
  function weighted(pairs, rnd) {
    var total = pairs.reduce(function (s, p) { return s + p[1]; }, 0);
    var roll = rnd() * total;
    for (var i = 0; i < pairs.length; i += 1) { roll -= pairs[i][1]; if (roll < 0) { return pairs[i][0]; } }
    return pairs[pairs.length - 1][0];
  }

  /* chance per game for one tier, for this player */
  function dynamicChance(crit, ratings, year, k) {
    var ovr = A.overall(ratings);
    return crit.prob(statModel(ratings, year), expectedMinutes(ovr), k);
  }

  /* small amounts to the nearest 1, bigger ones to the nearest 5 */
  function roundPay(n) { return n < 50 ? Math.max(1, Math.round(n)) : Math.round(n / 5) * 5; }

  /* p.ratings, p.year, p.exclude (criteria already signed), rnd; returns up
     to `count` offers sized to this player, no two on the same criterion */
  function sponsorOffers(p, rnd, count) {
    count = count || 3;
    var ovr = A.overall(p.ratings);
    var offers = [];
    var used = {};
    var usedCrit = {};
    (p.exclude || []).forEach(function (k) { usedCrit[k] = true; });
    var tries = 0;
    while (offers.length < count && tries < 60) {
      tries += 1;
      var sponsor = pick(SPONSORS, rnd);
      if (used[sponsor.id]) { continue; }
      var seasons = weighted(LENGTHS, rnd);
      var ev = sponsor.pays === 'xp' ? TUNE.dealEvXp : TUNE.dealEvCash;
      var offer = null;
      if (rnd() < 0.72) {
        /* dynamic: the tier closest to hitting 1 game in 6 for this player */
        var crit = pick(DYNAMIC, rnd);
        if (usedCrit[crit.key]) { continue; }
        var best = null;
        crit.tiers.forEach(function (k) {
          var pr = dynamicChance(crit, p.ratings, p.year, k);
          var fit = Math.abs(Math.log(Math.max(pr, 1e-6) / 0.17));
          if (pr >= 0.04 && pr <= 0.45 && (!best || fit < best.fit)) { best = { k: k, p: pr, fit: fit }; }
        });
        if (!best) { continue; }
        var hits = best.p * PHASES.nba.games * 0.85;
        offer = { type: 'dynamic', criterion: crit.key, threshold: best.k, text: crit.text(best.k),
          chance: best.p, perHit: roundPay(ev / hits), expectedHits: Math.round(hits * 10) / 10 };
      } else {
        var stat = pick(STATIC, rnd);
        if (usedCrit[stat.key]) { continue; }
        var ps = stat.prob(ovr);
        if (ps < 0.15 || ps > 0.9) { continue; }
        offer = { type: 'static', criterion: stat.key, text: stat.text, chance: ps, perHit: roundPay(ev / ps), expectedHits: Math.round(ps * 100) / 100 };
      }
      used[sponsor.id] = true;
      usedCrit[offer.criterion] = true;
      offer.sponsor = sponsor.name;
      offer.sponsorId = sponsor.id;
      offer.pays = sponsor.pays;
      offer.seasons = seasons;
      offer.bonus = round5(ev * 0.35);
      offer.expectedPerSeason = Math.round(offer.chance * (offer.type === 'dynamic' ? PHASES.nba.games * 0.85 : 1) * offer.perHit);
      offers.push(offer);
    }
    return offers;
  }

  /* did this game's box score hit a dynamic deal? */
  function dealHit(deal, box) {
    var crit = DYNAMIC.filter(function (c) { return c.key === deal.criterion; })[0];
    return Boolean(crit) && crit.stat(box || {}) >= deal.threshold;
  }

  /* --- aging -------------------------------------------------------------------
     Every offseason from agingStart (29), each Athletics rating slips: -1
     for two seasons, then -2 for two, then -3. Two seasons later the skills
     that lean on that athleticism (finishing, on-ball and rim defense,
     rebounding) follow the same steps, and two seasons after that every
     other skill does too. Shooting and IQ go last, so shooters age best,
     as they do in real life. Training and XP can push back, but near the
     top every point costs more than the last, so a career peaks around
     27-30 and fades in the 30s. */
  var AGING_SKILLS = ['driving', 'drive_dunk', 'stand_dunk', 'lob_finish', 'euro', 'layup', 'transition',
    'poa', 'wing', 'rim', 'block', 'steal', 'deflect', 'oreb', 'dreb', 'hustle'];
  function stepLoss(years) { return years < 0 ? 0 : Math.min(3, 1 + Math.floor(years / 2)); }
  function agingLoss(age) { return stepLoss(age - TUNE.agingStart); }
  function agingSkillLoss(age) { return stepLoss(age - TUNE.agingStart - 2); }
  function agingOtherLoss(age) { return stepLoss(age - TUNE.agingStart - 4); }

  /* what one offseason of aging takes off, { key: points } */
  function agingFor(age) {
    var out = {};
    A.list.forEach(function (a) {
      var n = a.trainingOnly ? agingLoss(age) : (AGING_SKILLS.indexOf(a.key) !== -1 ? agingSkillLoss(age) : agingOtherLoss(age));
      if (n) { out[a.key] = n; }
    });
    return out;
  }

  EGE.economy = {
    fmtXp: fmtXp,
    fmtCash: fmtCash,
    fmtMillions: fmtMillions,
    tune: TUNE,
    boosters: BOOSTERS,
    BOOST_ODDS: BOOST_ODDS,
    packPrices: PACK_PRICES,
    pointCost: pointCost,
    costFor: costFor,
    pointGain: pointGain,
    nextOverall: nextOverall,
    builds: BUILDS,
    buildFactor: buildFactor,
    skillFactor: skillFactor,
    TRAINING_GAIN: TRAINING_GAIN,
    trainingCost: trainingCost,
    campXp: campXp,
    phases: PHASES,
    grades: GRADES,
    gameScore: gameScore,
    expectedGameScore: expectedGameScore,
    gameScoreSpread: gameScoreSpread,
    gradeFor: gradeFor,
    gamePay: gamePay,
    salaryCap: salaryCap,
    salaryFloor: salaryFloor,
    capSheet: capSheet,
    maxContract: maxContract,
    vetMinimum: vetMinimum,
    marketValue: marketValue,
    salaryXP: salaryXP,
    sponsors: SPONSORS,
    dynamicCriteria: DYNAMIC,
    staticCriteria: STATIC,
    MAX_DEALS: MAX_DEALS,
    statModel: statModel,
    expectedMinutes: expectedMinutes,
    sponsorOffers: sponsorOffers,
    dealHit: dealHit,
    agingSkills: AGING_SKILLS,
    agingLoss: agingLoss,
    agingSkillLoss: agingSkillLoss,
    agingOtherLoss: agingOtherLoss,
    agingFor: agingFor
  };
}());
