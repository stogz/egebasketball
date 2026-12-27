/* ==========================================================================
   EGE in the NBA: high school (the six's junior and senior years, 1995-97)
   Website.md: Rep (Reputation), and the high-school side of the sim.

   PROGRAM LEVELS. The six picked their schools (js/schools.js), but they
   all play at the same level for now (SAMPLE_PROGRAM in js/data.js), so
   nobody's Rep gains or loses from a school's size. A program is a level
   of competition, from a national power down to a small school: how good
   the team around you is, how good the teams you play are, and how many
   scouts come to watch.

   GAMES are played by the game engine at high-school level (js/game.js,
   LEVELS.hs: 8-minute quarters, no shot clock, out on five fouls, the
   one-and-one). team() makes a program's roster of made-up players around
   the level; playSeason() plays a generic season against the level's
   competition (opponents made up too: it is not anybody's schedule; it is
   what tools/hs-check.js and the demo use until there are real ones).

   REP (1-100) is what college recruiters think of you. 100 is a
   once-in-a-lifetime prospect (think LeBron James), 70 gets you invited to
   the Nike All-American Camp. Only you see your own.
   - Your base Rep comes from your junior year: how well you played (game
     score per 32 minutes), read against how good the competition was and
     who you played next to, so 20 a night against a small-school schedule
     doesn't count like 20 against national powers. That makes a
     "demonstrated level" (the overall your junior year says you are),
     which maps onto the recruiting ladder (REP.curve). Bigger programs get
     you seen more (REP.exposure), and winning helps a little.
   - After that, every game moves it a little toward what that game showed
     (big games, against better teams, count more), and choices move it
     (training camps: the next section).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var A = EGE.attributes;
  var G = EGE.game;
  var I = EGE.identities;
  var X = EGE.economy;
  var LG = EGE.league;

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function gauss(rnd) { return Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd()); }

  /* --- program levels ---------------------------------------------------------------
     team: the roster's average overall (top eight); opp: the average team it
     plays; spread: how much its opponents vary; exposure: Rep for being seen;
     trust: how much recruiters believe its numbers (a small school's star
     runs up stats no adjustment fully explains) */
  var PROGRAMS = [
    { key: 'national', label: 'National power', team: 57, opp: 54, spread: 4, exposure: 8, trust: 1,
      blurb: 'Plays a national schedule with top-100 recruits on the roster, in front of every scout in the country.' },
    { key: 'state', label: 'State power', team: 53, opp: 50, spread: 4, exposure: 4, trust: 1,
      blurb: 'One of the best programs in its state: deep, well coached, in the state tournament every March.' },
    { key: 'big', label: 'Big-school program', team: 49, opp: 48, spread: 4, exposure: 0, trust: 1,
      blurb: 'A solid team in a big-school conference. College coaches come to the big games.' },
    { key: 'average', label: 'Average program', team: 46, opp: 46, spread: 4, exposure: -4, trust: 0.8,
      blurb: 'An ordinary varsity team. You have to go find the scouts.' },
    { key: 'small', label: 'Small school', team: 42, opp: 42, spread: 4, exposure: -8, trust: 0.5,
      blurb: 'A small school with a small schedule. Big numbers, but few people see them.' }
  ];
  var PROGRAM = {};
  PROGRAMS.forEach(function (p) { PROGRAM[p.key] = p; });

  /* a roster spot's overall against the team's average: the best player
     about 9 above it, the twelfth man about 15 below */
  var SPOTS = [9, 5, 3, 1, -1, -3, -5, -7, -9, -11, -13, -15];
  var POS = ['PG', 'SG', 'SF', 'PF', 'C', 'PG', 'SF', 'C', 'SG', 'PF', 'SF', 'C'];

  /* a made-up style for a made-up team (the categories of js/identities.js, 1997's odds) */
  function styleFor(rnd) {
    var out = {};
    I.categories.forEach(function (cat) {
      var w = cat.options.map(function (o) { return I.eraWeight(o, 1997); });
      var total = w.reduce(function (s, v) { return s + v; }, 0);
      var x = rnd() * total;
      var pick = cat.options[cat.options.length - 1];
      for (var i = 0; i < w.length; i += 1) { x -= w[i]; if (x <= 0) { pick = cat.options[i]; break; } }
      out[cat.key] = pick;
    });
    return out;
  }

  /* a program's team. opts: { mean (overall instead of the level's), with:
     [players to put on it, { id, name, ratings, ovr, pos }], id, name } */
  function team(level, seed, opts) {
    opts = opts || {};
    var prog = PROGRAM[level] || PROGRAM.average;
    var rnd = EGE.rng('hs-team:' + seed);
    var mean = opts.mean != null ? opts.mean : prog.team;
    var roster = SPOTS.map(function (d, i) {
      var ovr = Math.round(clamp(mean + d + gauss(rnd) * 2.5, 28, 80));
      var p = LG.makePlayer(rnd, { pos: POS[i], ovr: ovr, age: 15 + Math.floor(rnd() * 4) });
      p.id = 'hs:' + seed + ':' + i;
      p.height = { PG: 73, SG: 75, SF: 77, PF: 79, C: 81 }[POS[i]] + Math.round(gauss(rnd) * 1.5);
      return p;
    });
    /* our players take the spots nearest their own overall */
    (opts.with || []).forEach(function (me) {
      var best = 0;
      roster.forEach(function (p, i) { if (!p.us && Math.abs(p.ovr - me.ovr) < Math.abs(roster[best].ovr - me.ovr)) { best = i; } });
      if (roster[best].us) { best = roster.findIndex(function (p) { return !p.us; }); }
      roster[best] = Object.assign({ us: true, height: 77 }, me);
    });
    return {
      id: opts.id || 'hs:' + seed, abbr: opts.abbr || 'HS', name: opts.name || 'High school',
      roster: roster, identity: styleFor(rnd), level: prog.key,
      strength: strength(roster)
    };
  }

  /* how good a team is: its top eight's average overall */
  function strength(roster) {
    var top = roster.map(function (p) { return p.ovr; }).sort(function (a, b) { return b - a; }).slice(0, 8);
    return top.reduce(function (s, v) { return s + v; }, 0) / top.length;
  }

  /* --- a generic season --------------------------------------------------------------
     n games against made-up opponents of the level's competition (a few
     cupcakes, a few tough nights), half at home. Returns every game with
     the score, the opponent's strength and each of our players' lines.
     Not a real schedule. */
  function playSeason(us, seed, opts) {
    opts = opts || {};
    var n = opts.games || 25;
    var means = oppMeans(us, seed, n);
    var games = [];
    for (var g = 0; g < n; g += 1) { games.push(playGame(us, seed, g, means[g], opts)); }
    return games;
  }
  /* the season's opponents, as how good each one is (a few cupcakes, a few tough nights) */
  function oppMeans(us, seed, n) {
    var prog = PROGRAM[us.level] || PROGRAM.average;
    var rnd = EGE.rng('hs-season:' + seed);
    var out = [];
    for (var g = 0; g < n; g += 1) { out.push(prog.opp + gauss(rnd) * prog.spread); }
    return out;
  }
  /* game g (from 0) of the season: the same opponent and the same seed
     every time, so a game can be played again on its own (a hot streak
     replays the games it covers with the boosted ratings) */
  function playGame(us, seed, g, oppMean, opts) {
    opts = opts || {};
    var prog = PROGRAM[us.level] || PROGRAM.average;
    if (oppMean == null) { oppMean = oppMeans(us, seed, g + 1)[g]; }
    var opp = team(prog.key, seed + ':opp' + g, { mean: oppMean, abbr: 'OPP' });
    var home = g % 2 === 0;
    var res = G.play(home ? us : opp, home ? opp : us, { year: opts.year || 1995, level: 'hs', seed: 'hs:' + seed + ':' + g, log: !!opts.log });
    var side = home ? 0 : 1;
    return {
      n: g + 1, home: home, opp: opp.strength, oppTeam: opp,
      us: res.score[side], them: res.score[1 - side], won: res.score[side] > res.score[1 - side],
      lines: res.box[side], team: res.team[side], res: res
    };
  }
  /* two given teams: two of the six's schools meeting each other. Returns
     the engine's result (score, box and team by side, home first) */
  function playMatch(home, away, seed, opts) {
    opts = opts || {};
    return G.play(home, away, { year: opts.year || 1995, level: 'hs', seed: 'hs:' + seed, log: !!opts.log });
  }
  /* the team with one player on a hot streak: { rating: plus } (the engine
     adds it on top of the high-school ratings, js/game.js heat()) */
  function withStreak(us, playerId, boosts) {
    return Object.assign({}, us, { roster: us.roster.map(function (p) {
      return p.id === playerId ? Object.assign({}, p, { streak: boosts }) : p;
    }) });
  }

  /* --- Rep ------------------------------------------------------------------------------
     Every number in REP; tools/hs-check.js checks what they make. */
  var REP = {
    /* what a game score per 32 minutes says about a player: per32 =
       a + b (overall - 50) - c (competition - 46) - d (teammates - 46),
       measured on the engine (tools/hs-check.js --fit) */
    fit: { a: 8.07, b: 0.44, c: 0.52, d: 0.09 },
    numbers: 0.5,           /* how much the numbers count; the rest is the scouts' eye (his overall) */
    reliable: 400,          /* minutes for a season's numbers to count in full */
    /* demonstrated level (an overall) -> Rep, on the recruiting ladder */
    curve: [[35, 3], [40, 8], [45, 20], [50, 38], [53, 50], [56, 61], [59, 70], [62, 78], [65, 85], [68, 91], [71, 95], [74, 98], [77, 100]],
    win: 4,                 /* Rep for a perfect record, minus as much for a winless one */
    game: 0.04,             /* how far one game moves Rep toward what it showed */
    gameCap: 2,             /* the most one game can move it */
    bigGame: 1.5            /* a game against a team better than yours counts this much more */
  };

  function onCurve(d) {
    var c = REP.curve;
    if (d <= c[0][0]) { return c[0][1]; }
    for (var i = 1; i < c.length; i += 1) {
      if (d <= c[i][0]) { return c[i - 1][1] + (c[i][1] - c[i - 1][1]) * (d - c[i - 1][0]) / (c[i][0] - c[i - 1][0]); }
    }
    return c[c.length - 1][1];
  }

  /* a bonus counts less the nearer Rep is to 100 (100 has to be earned on
     the court); a penalty counts in full */
  function lift(play, bonus) { return bonus > 0 ? bonus * clamp((100 - play) / 50, 0, 1) : bonus; }

  /* the overall that a game score per 32 minutes says a player is */
  function demonstrated(per32, comp, mates) {
    var f = REP.fit;
    return 50 + (per32 - f.a + f.c * (comp - 46) + f.d * (mates - 46)) / f.b;
  }

  /* a line's game score per 32 against whom: lines [{ box, opp, mates }] */
  function season(lines) {
    var gs = 0;
    var min = 0;
    var comp = 0;
    var mates = 0;
    lines.forEach(function (l) {
      var m = (l.box.sec || 0) / 60;
      if (m <= 0) { return; }
      gs += X.gameScore(l.box);
      min += m;
      comp += l.opp * m;
      mates += l.mates * m;
    });
    if (min <= 0) { return null; }
    return { per32: 32 * gs / min, minutes: min, comp: comp / min, mates: mates / min };
  }

  /* the base Rep after the junior year.
     lines: the player's games [{ box, opp (their strength), mates (ours without him), won }]
     level: the program. Returns { rep, demonstrated, per32, comp, parts } */
  function base(lines, level, ovr) {
    var prog = PROGRAM[level] || PROGRAM.average;
    var s = season(lines);
    if (!s) { return { rep: Math.round(clamp(onCurve(ovr) + prog.exposure, 1, 100)), demonstrated: ovr, per32: 0, comp: prog.opp, parts: {} }; }
    /* the numbers, read against the competition, and the scouts' eye; a
       bench player is judged mostly by the eye */
    var w = REP.numbers * prog.trust * Math.min(1, s.minutes / REP.reliable);
    var d = w * demonstrated(s.per32, s.comp, s.mates) + (1 - w) * ovr;
    var played = lines.filter(function (l) { return (l.box.sec || 0) > 0; });
    var winPct = played.length ? played.filter(function (l) { return l.won; }).length / played.length : 0.5;
    var play = onCurve(d);
    var parts = { play: play, exposure: lift(play, prog.exposure), winning: lift(play, REP.win * (winPct - 0.5) * 2) };
    var rep = clamp(parts.play + parts.exposure + parts.winning, 1, 100);
    return { rep: Math.round(rep * 10) / 10, demonstrated: Math.round(d * 10) / 10, per32: Math.round(s.per32 * 10) / 10,
      comp: Math.round(s.comp * 10) / 10, minutes: Math.round(s.minutes), winPct: winPct, parts: parts };
  }

  /* one game's pull on Rep: toward what the game showed */
  function afterGame(rep, line, level, ovr) {
    var prog = PROGRAM[level] || PROGRAM.average;
    var m = (line.box.sec || 0) / 60;
    if (m < 4) { return rep; }
    var per32 = 32 * X.gameScore(line.box) / m;
    var wn = REP.numbers * prog.trust;
    var play = onCurve(wn * demonstrated(per32, line.opp, line.mates) + (1 - wn) * ovr);
    var shown = play + lift(play, prog.exposure);
    var weight = REP.game * Math.min(1, m / 24) * (line.opp > line.us ? REP.bigGame : 1);
    var move = clamp((shown - rep) * weight, -REP.gameCap, REP.gameCap);
    return clamp(Math.round((rep + move) * 10) / 10, 1, 100);
  }

  /* Rep after an ordinary junior year: numbers right at his overall, a .500 team */
  function expected(ovr, level) {
    var prog = PROGRAM[level] || PROGRAM.average;
    var play = onCurve(ovr);
    return clamp(play + lift(play, prog.exposure), 1, 100);
  }

  /* a choice (a camp, an award) */
  function adjust(rep, delta) { return clamp(Math.round((rep + delta) * 10) / 10, 1, 100); }

  /* where a Rep sits on the recruiting ladder */
  var TIERS = [
    { min: 95, label: 'Generational prospect', note: 'The kind of name that comes along once in a lifetime.' },
    { min: 88, label: 'Top-10 national recruit', note: 'Every program in the country wants you.' },
    { min: 80, label: 'Top-50 national recruit', note: 'The blue bloods are calling.' },
    { min: 70, label: 'Top-150 national recruit', note: 'A national name. The Nike All-American Camp will invite you.' },
    { min: 60, label: 'High-major prospect', note: 'Big-conference programs are watching.' },
    { min: 48, label: 'Mid-major prospect', note: 'Division I programs are interested.' },
    { min: 36, label: 'Low-major prospect', note: 'Smaller Division I programs know your name.' },
    { min: 24, label: 'Small-college prospect', note: 'Division II and NAIA coaches have noticed.' },
    { min: 0, label: 'Varsity player', note: 'Recruiters don\'t know you yet.' }
  ];
  function tier(rep) {
    for (var i = 0; i < TIERS.length; i += 1) { if (rep >= TIERS[i].min) { return TIERS[i]; } }
    return TIERS[TIERS.length - 1];
  }

  /* one player's games as Rep reads them: [{ box, opp, mates, us, won }] */
  function repLines(games, us, playerId) {
    var mates = strength(us.roster.filter(function (p) { return p.id !== playerId; }));
    return games.map(function (g) {
      var box = g.lines.find(function (b) { return b.id === playerId; });
      return box ? { box: box, opp: g.opp, mates: mates, us: us.strength, won: g.won } : null;
    }).filter(Boolean);
  }

  EGE.hs = {
    programs: PROGRAMS,
    program: PROGRAM,
    team: team,
    style: styleFor,
    strength: strength,
    playSeason: playSeason,
    playGame: playGame,
    playMatch: playMatch,
    withStreak: withStreak,
    REP: REP,
    rep: { base: base, afterGame: afterGame, adjust: adjust, expected: expected, tier: tier, tiers: TIERS, onCurve: onCurve, demonstrated: demonstrated, season: season },
    repLines: repLines,
    NIKE_REP: 70
  };
}());
