/* ==========================================================================
   EGE in the NBA: one game, possession by possession
   Simulation section (Website.md): a realistic early-2000s NBA game.

   EGE.game.play(home, away, opts) -> {
     score: [home, away], periods: [[h, a], ...] (quarters, then overtimes),
     box: [homeLines, awayLines]   one line per player who dressed:
       { id, name, pos, starter, sec, pts, fgm, fga, tpm, tpa, ftm, fta,
         oreb, dreb, ast, stl, blk, tov, pf, pm }
     team: [homeTotals, awayTotals] (the same, plus poss, fbPts, paintPts)
     log: [ events ]   only with opts.log (play-by-play), see below
   }
   home / away: { id, abbr, roster: [players with ratings, ovr, pos],
                  identity (js/identities.js) }
   A team's `start` (five ids, point guard to center) is a lineup the admin
   set: they start there. A real player's `habits` (js/real-arcs.js) are what
   sets him apart from his ratings: his share of the shots, his minutes...
   opts: { year, seed (string: the game's dice), log, playoff, neutral }

   The same seed, rosters and year always give the same game, event for
   event: play-by-play never has to be stored, a game can be played again
   from its seed (EGE.game.VERSION says which engine played it).

   HOW A POSSESSION GOES
   Who does what comes from each player's ratings through links fitted on
   the real NBA, 1997-98 to 2003-04 (tools/fit-sim.js -> js/sim-model.js):
   his share of the offense (usage), how often he shoots threes and draws
   fouls, how well he shoots from two, three and the line, passes, turns
   it over, rebounds, steals and blocks. Rates move with the era: the same
   shooter takes more threes in 2016 than in 1998.
     1. The ball goes to someone, by usage: the stars take the most shots.
        The team's identity tilts it (post-ups, isolation, pick-and-roll).
     2. He turns it over (more against a disruptive defense; a steal if a
        defender takes it), gets fouled, or shoots: a three, a mid-range
        jumper, something in the paint or at the rim, by his own mix, his
        team's shot profile and the era.
     3. The shot goes in by his skill for it, against the five guarding
        him: perimeter defense for jumpers, rim protection inside. His
        teammates matter (js/lineup.js): shooters around him open the
        paint, a great passer next to him gets him cleaner looks, a lob
        thrower and a lob finisher make alley-oops.
     4. A miss is rebounded by whoever crashes best (offensive rebounding
        against defensive rebounding, player by player); a block is a miss.
        A make may be assisted, by the passers on the floor.
   Possessions take time by the teams' pace; fast breaks after steals and
   long rebounds. Coaches play their rotation (starters about 34-38
   minutes, a ten-man rotation), sit players in foul trouble, close games
   with their best five and empty the bench in blowouts. Late in close
   games the trailing team fouls and the leader runs the clock. Home teams
   play a little better (about 3 points). Overtime is five minutes.

   PLAY-BY-PLAY (opts.log): each event is an array
     [period, clock (tenths of a second left), side (0 home, 1 away), type, ...]
     'tip'   winner side
     'shot'  player, zone ('rim','paint','mid','three','heave'), made (1/0),
             style, feet, assister (or -1), blocker (or -1), fouled (1/0:
             made, an and-one; missed, free throws and no shot taken)
     'ft'    player, made, n, of
     'reb'   player (-1: a team rebound), offensive (1/0)
     'tov'   player, kind ('bad pass','lost ball','travel','offensive foul',
             'shot clock'), stealer (or -1)
     'foul'  fouler, kind ('shooting','personal','offensive','intentional')
     'sub'   in, out, fouled out (1, only when he did)
     'end'   (end of a period)
   Players are indexes into that side's box score. Scores are not kept per
   event: EGE.game.replay() walks the log and adds them up. describe()
   turns an event into words.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var A = EGE.attributes;
  var MODEL = EGE.simModel;
  var I = EGE.identities;

  /* 2: a player who fouls out leaves the floor at once (in version 1 he
     could stay on until the next substitution) */
  var VERSION = 2;
  /* the NBA's own changes since (VERSION also seeds the high-school games,
     which are published): 2 plays by real habits and the era's minutes. Each
     NBA result says which one played it (js/season.js) */
  var NBA = 2;

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function mean(xs) { return xs.reduce(function (s, v) { return s + v; }, 0) / xs.length; }

  /* --- tuning: every number the engine plays with ---------------------------
     Set with tools/sim-check.js against the real 1997-98 league (the
     league the sim starts from): points, shooting, threes, free throws,
     rebounds, assists, turnovers, steals and blocks per 100 possessions,
     pace, and every player's real per-36 numbers. */
  var TUNE = {
    usagePower: 1.25,        /* >1: the stars take more than their linear share */
    andOne: 0.24,            /* share of shooting fouls on made shots */
    threeFoul: 0.12,         /* a three is fouled this much as often as a two */
    shootingFts: 0.81,       /* share of free throws that come from shooting fouls (the rest: the bonus) */
    bonusFoulRate: 0.045,    /* non-shooting fouls a possession */
    offFoulShare: 0.11,      /* share of turnovers that are offensive fouls */
    stealCap: 0.8,
    blockOfMiss: 1.0,
    fg2Shift: -0.018,
    /* (the busiest scorers finish best, so the league's two-point rate needs a nudge down) */
    fg3Shift: 0.008,         /* high school: threes are taken against a set defense, late and tired: a nudge back up */
    zone: {                  /* base make rates by zone, 2000s, and their share of 2PA (era 1997) */
      rim: { make: 0.585, share: 0.36 },
      paint: { make: 0.41, share: 0.17 },
      mid: { make: 0.385, share: 0.47 }
    },
    assisted: { rim: 0.62, paint: 0.4, mid: 0.52, three: 0.86 },
    astScale: 1.2,
    defense: { perim: 0.016, interior: 0.016, disrupt: 0.027 },
    defRef: { perim: 74, interior: 80.5, disrupt: 73 },
    home: 0.02,              /* make-rate edge at home (half for the home team, half against the visitors) */
    lead: 0.0016,            /* make-rate change a point of lead: teams ahead let up, teams behind press */
    teamReb: 0.12,           /* misses that go out of bounds or die: a team rebound, nobody's */
    fatigue: 0.06,           /* make-rate loss at empty legs */
    possSeconds: 16.0,       /* average half-court trip before the shot, scaled by pace */
    transition: 0.16,        /* chance of a fast break after a steal or a long rebound (scaled by tendency) */
    putback: 0.42,           /* share of offensive rebounds that go straight back up */
    ftOreb: 0.42,            /* offensive rebounding on a missed free throw, against a field goal */
    /* the NBA's minutes a game by place, the starters best first, then the
       bench: around 2000 the best man played more than 40, and coaches have
       rested their starters more every year since */
    minutes: { then: [39.5, 37, 34.5, 31, 28, 24, 19.5, 14.5, 8.5, 3.5], now: [34.5, 33, 31.5, 29.5, 27.5, 24.5, 21.5, 18, 12.5, 7.5] },
    minutesHabit: 1.15,       /* how much of a real player's own minutes counts */
    minutesLost: 0.8,       /* minutes over 30 his coach plans for but foul trouble and blowouts take */
    passers: 1.85,           /* the NBA: assists for what the four around the shooter create */
    keen: 1.18,              /* the NBA: >1: the best rebounders and passers take more than their linear share */
    busy: 0.14,              /* the NBA: tired legs and late shots cost the busiest scorers; this gives it back */
    subGap: 150,             /* seconds ahead of or behind his minutes before a coach subs */
    shotClock: 0.006,        /* shot clock violations a trip */
    heave: 0.1,              /* a heave at the buzzer when there's under 2.5 seconds to go */
    spacingRef: 76.5,        /* the average lineup around a player: spacing, best passer */
    passerRef: 84.5
  };

  /* how often a shot is fouled, by where it's from (a three: TUNE.threeFoul) */
  var FOUL_AT = { rim: 1.35, paint: 1.1, mid: 0.55, three: TUNE.threeFoul };

  /* --- the level: the NBA, or high school --------------------------------------------
     High school in the mid-90s, by the NFHS rules of the time: 8-minute
     quarters, 4-minute overtimes, no shot clock (Illinois, North Carolina,
     California and Florida had none then), out on the fifth foul, and team
     fouls counted by the half: the seventh gives a one-and-one, the tenth
     two shots.
     A high schooler's ratings sit on the same 25-99 ladder as an NBA
     player's, far below them (a varsity player is about a 50), so the
     engine plays them lifted by `shift` against the high-school game's own
     averages (`era`): a good varsity player stands out from the rest of the
     floor the way a good NBA player does from his. Those averages are
     estimates from typical 1990s varsity box scores (no national numbers
     exist): about 56 points a team, 42% from the field, 32% from three,
     a 64% free-throw line, 15 turnovers. tools/hs-check.js holds the
     engine to them. Every null here means "the NBA's, from TUNE". */
  var LEVELS = {
    nba: {
      key: 'nba', quarter: 720, ot: 300, shotClock: 24, foulOut: 6, trouble: [2, 3, 4, 5], late: 360, halfFouls: false,
      shift: 0, era: null, home: null, trip: 1, maxTrip: 22.5, hold: 24, stall: [16, 6], hack: 1, fouls: 1, assist: 1,
      starters: null, bench: null,
      /* an assist comes as often as the four around him really create one */
      passers: true, keen: true
    },
    hs: {
      key: 'hs', quarter: 480, ot: 240, shotClock: 0, foulOut: 5, trouble: [2, 2, 3, 4], late: 240, halfFouls: true,
      shift: 26,
      era: { pace: 90, pts: 93, fga: 82, tpar: 0.22, fg3: 0.30, fg2: 0.455, ftr: 0.36, ft: 0.66, ast: 18, tov: 23, reb: 50,
        orb: 0.068, drb: 0.132, stl: 0.031, blk: 0.016, astp: 0.11, tovp: 0.25 },
      home: 0.035, trip: 1, maxTrip: 60, hold: 35, stall: [30, 30], hack: 1.5, fouls: 1.3, assist: 0.85,
      starters: [30, 28, 26, 25, 23], bench: [12, 8, 5, 2, 1]
    }
  };
  /* a summer camp game (js/camps.js): high-school rules, but camp coaches
     play all ten about the same minutes, so everyone gets seen */
  LEVELS.camp = Object.assign({}, LEVELS.hs, { key: 'camp', starters: [17, 17, 16, 16, 16], bench: [16, 16, 16, 15, 15] });
  function lift(t, d) {
    return Object.assign({}, t, {
      roster: t.roster.map(function (p) {
        var r = {};
        Object.keys(p.ratings).forEach(function (k) { r[k] = clamp(p.ratings[k] + d, 25, 99); });
        return Object.assign({}, p, { ratings: r, ovr: p.ovr + d });
      })
    });
  }

  /* a hot streak (js/streaks.js) rides on top of the level's ratings: a
     player's streak { rating: plus } is added after the high-school shift
     and past its cap, so a streak on a skill that's already near the top
     still shows. A team with no streak is passed through untouched. */
  function heat(t) {
    if (!t.roster.some(function (p) { return p.streak; })) { return t; }
    return Object.assign({}, t, {
      roster: t.roster.map(function (p) {
        if (!p.streak) { return p; }
        var r = Object.assign({}, p.ratings);
        Object.keys(p.streak).forEach(function (k) { if (r[k] != null) { r[k] += p.streak[k]; } });
        return Object.assign({}, p, { ratings: r });
      })
    });
  }

  /* --- the era ------------------------------------------------------------- */
  function era(year) {
    var y = clamp(year || 1999, 1997, 2018);
    return MODEL.era[y];
  }

  /* --- a player as the engine sees him -------------------------------------- */
  function link(key, p) {
    var fit = MODEL.fits[key];
    var v = fit.a;
    var r = p.ratings;
    Object.keys(fit.w).forEach(function (k) { v += fit.w[k] * ((k === 'ovr' ? p.ovr : r[k]) - 70); });
    return v;
  }
  /* what he's really like beyond his ratings (js/real-arcs.js): a real
     player's habits, by key; nobody else has any */
  function habit(key, p) { return p.habits ? p.habits[key] || 0 : 0; }
  function onScale(key, p, e) {
    var fit = MODEL.fits[key];
    var v = link(key, p) + habit(key, p);
    if (fit.kind === 'ratio') { return Math.max(0.03, v) * e[fit.era]; }
    if (fit.kind === 'diff') { return v + e[fit.era]; }
    return v;
  }
  var BIG = { C: 1.5, PF: 1.3, SF: 1.0, SG: 0.88, PG: 0.8 };
  function profile(p, year, eraIn, L) {
    var e = eraIn || era(year);
    var r = p.ratings;
    var c = A.composites(r);
    var pos = p.pos || A.bestPosition(r);
    /* where his twos come from: at the rim, in the paint, or mid-range */
    var rimSkill = (2 * r.layup + 2 * r.drive_dunk + 2 * r.stand_dunk + r.driving + r.lob_finish + r.first_step + r.vertical) / 10;
    var paintSkill = (2 * r.post_moves + 2 * r.post + r.floater + r.hop_step + r.close_mid + r.strength) / 8;
    var midSkill = (2 * r.deep_mid + 2 * r.close_mid + r.pull_up + r.step_back + r.shot_iq) / 7;
    var eraRim = (e.tpar < 0.5 ? 1 + 1.4 * (e.tpar - 0.16) : 1.3);
    var w = {
      rim: TUNE.zone.rim.share * eraRim * Math.exp((rimSkill - 65) / 14),
      paint: TUNE.zone.paint.share * Math.exp((paintSkill - 65) / 14),
      mid: TUNE.zone.mid.share * Math.exp((midSkill - 65) / 14) * (1 - 1.2 * (e.tpar - 0.16))
    };
    var tw = w.rim + w.paint + w.mid;
    var mix = { rim: w.rim / tw, paint: w.paint / tw, mid: w.mid / tw };
    var usg = clamp(link('usg', p) + habit('usg', p), 0.08, p.habits ? 0.42 : 0.38);
    var fg2 = clamp(onScale('fg2', p, e) + TUNE.fg2Shift + (L && L.keen ? TUNE.busy * (usg - 0.21) : 0), 0.33, 0.66);
    /* each zone's rate: the league's for that zone, moved so his mix comes
       out at his own two-point percentage, tilted toward what he's good at */
    var base = mix.rim * TUNE.zone.rim.make + mix.paint * TUNE.zone.paint.make + mix.mid * TUNE.zone.mid.make;
    var tilt = { rim: (rimSkill - 65) * 0.002, paint: (paintSkill - 65) * 0.002, mid: (midSkill - 65) * 0.002 };
    var tiltMean = mix.rim * tilt.rim + mix.paint * tilt.paint + mix.mid * tilt.mid;
    var shift = fg2 - base;
    var make = {
      rim: clamp(TUNE.zone.rim.make + shift + tilt.rim - tiltMean, 0.35, 0.82),
      paint: clamp(TUNE.zone.paint.make + shift + tilt.paint - tiltMean, 0.2, 0.62),
      mid: clamp(TUNE.zone.mid.make + shift + tilt.mid - tiltMean, 0.2, 0.55)
    };
    return {
      p: p, id: p.id, name: p.name, pos: pos, ovr: p.ovr, c: c,
      usg: usg,
      tpar: clamp(onScale('tpar', p, e), 0, 0.8),
      ftr: clamp(onScale('ftr', p, e), 0.05, 0.9),
      fg3: clamp(onScale('fg3', p, e) + (L && L.keen ? 0 : TUNE.fg3Shift), 0.12, 0.48),
      ft: clamp(onScale('ft', p, e), 0.35, 0.95),
      ast: clamp(onScale('ast', p, e), 0.02, 0.6),
      tov: clamp(onScale('tov', p, e), 0.04, 0.25),
      orb: clamp(onScale('orb', p, e), 0.005, 0.2),
      drb: clamp(onScale('drb', p, e), 0.04, 0.36),
      stl: clamp(onScale('stl', p, e), 0.004, 0.04),
      blk: clamp(onScale('blk', p, e), 0.001, 0.1),
      fg2: fg2, mix: mix, make: make,
      foul: (BIG[pos] || 1) * (1 + (65 - (c.perimeterD + c.interiorD) / 2) / 120),
      dunk: clamp(((r.drive_dunk + r.stand_dunk) / 2 + r.vertical - 120) / 60, 0.05, 0.9),
      group: pos === 'PG' || pos === 'SG' ? 'G' : (pos === 'SF' ? 'W' : 'B'),
      stamina: clamp(0.8 + (r.speed + r.hustle - 120) / 200, 0.65, 1.1)
    };
  }

  /* --- the rotation --------------------------------------------------------------
     Starters: the five, and who plays where, that give the most overall at
     their spots, out of his nine best, a little against playing a man out
     of his own position (a shooting guard can run the point; a center
     rarely plays the two). A real player's positions are known (pos, and
     pos2 or null, js/real.js): he starts at one of them unless his team
     has nobody for the spot, and a center without a second one (Shaq) only
     ever plays center. The bench follows by overall.
     start: the five the admin wants, point guard to center. Anyone in it who
     isn't on the team any more is replaced by the best man for his spot. */
  var SLOTS = ['PG', 'SG', 'SF', 'PF', 'C'];
  var PERMS = (function () {
    var out = [];
    (function go(rest, acc) {
      if (!rest.length) { out.push(acc); return; }
      rest.forEach(function (x, i) { go(rest.slice(0, i).concat(rest.slice(i + 1)), acc.concat([x])); });
    }([0, 1, 2, 3, 4], []));
    return out;
  }());
  function atSpots(p) {
    var own = SLOTS.indexOf(p.pos || A.bestPosition(p.ratings));
    var other = SLOTS.indexOf(p.pos2);
    return SLOTS.map(function (slot, k) {
      var off = Math.abs(own - k);
      if (p.pos2 !== undefined && off) {
        off = k === other ? 0.6 : (own === 4 && other < 0 ? 40 : 1.5 + (other < 0 ? off : Math.min(off, Math.abs(other - k))));
      }
      return A.overall(p.ratings, slot) - 2.5 * off;
    });
  }
  function rotation(roster, start) {
    var pool = roster.slice().sort(function (a, b) { return b.ovr - a.ovr; });
    var top = pool.slice(0, Math.min(9, pool.length));
    if (top.length < 5) { return pool; }
    if (start) {
      var set = start.map(function (id) { return pool.filter(function (p) { return p.id === id; })[0] || null; });
      if (set.some(Boolean)) {
        set.forEach(function (p, k) {
          if (p) { return; }
          set[k] = top.filter(function (x) { return set.indexOf(x) === -1; }).sort(function (a, b) { return atSpots(b)[k] - atSpots(a)[k]; })[0];
        });
        return set.concat(pool.filter(function (p) { return set.indexOf(p) === -1; }));
      }
    }
    var at = top.map(atSpots);
    var best = -Infinity;
    var pickSet = null;
    var n = top.length;
    for (var a = 0; a < n; a += 1) {
      for (var b = a + 1; b < n; b += 1) {
        for (var c = b + 1; c < n; c += 1) {
          for (var d = c + 1; d < n; d += 1) {
            for (var e = d + 1; e < n; e += 1) {
              var five = [a, b, c, d, e];
              for (var q = 0; q < PERMS.length; q += 1) {
                var perm = PERMS[q];
                var sc = at[five[0]][perm[0]] + at[five[1]][perm[1]] + at[five[2]][perm[2]] + at[five[3]][perm[3]] + at[five[4]][perm[4]];
                if (sc > best) { best = sc; pickSet = { five: five, perm: perm }; }
              }
            }
          }
        }
      }
    }
    /* starters in slot order, point guard first */
    var starters = [];
    for (var k = 0; k < 5; k += 1) { starters.push(top[pickSet.five[pickSet.perm.indexOf(k)]]); }
    var bench = pool.filter(function (p) { return starters.indexOf(p) === -1; });
    return starters.concat(bench);
  }

  /* the depth chart: [five lists of players], PG to C, the starters first
     (five: who starts, if it's known; otherwise the rotation's). Everyone
     else, best first, is at his own position, unless his second one has
     fewer people */
  function depth(roster, five) {
    var starters = five || rotation(roster).slice(0, 5);
    var chart = SLOTS.map(function (s, k) { return starters[k] ? [starters[k]] : []; });
    roster.filter(function (p) { return starters.indexOf(p) === -1; }).sort(function (a, b) { return b.ovr - a.ovr; }).forEach(function (p) {
      var own = SLOTS.indexOf(p.pos || A.bestPosition(p.ratings));
      var other = SLOTS.indexOf(p.pos2);
      chart[other !== -1 && chart[other].length < chart[own].length ? other : own].push(p);
    });
    /* still two short of the other one: the best man who plays both moves over */
    for (var from = 0; from < chart.length; from += 1) {
      for (var i = 1; i < chart[from].length; i += 1) {
        var p = chart[from][i];
        var to = SLOTS.indexOf(p.pos2 && SLOTS[from] === p.pos ? p.pos2 : p.pos);
        if (chart[from].length - chart[to].length >= 2) {
          chart[from].splice(i, 1);
          chart[to].push(p);
          chart[to] = chart[to].slice(0, 1).concat(chart[to].slice(1).sort(function (a, b) { return b.ovr - a.ovr; }));
          from = -1;     /* look at all of them again */
          break;
        }
      }
    }
    return chart;
  }

  /* the NBA's minutes a game for a rotation in a season (TUNE.minutes) */
  function resting(year) { return clamp(((year || 1999) - 2006) / 12, 0, 1); }
  function usual(order, year) {
    var k = resting(year);
    var at = TUNE.minutes.then.map(function (m, i) { return m + k * (TUNE.minutes.now[i] - m); });
    var out = order.map(function (p, i) { return i < 5 ? 0 : at[i] || 0; });
    [0, 1, 2, 3, 4].sort(function (a, b) { return order[b].ovr - order[a].ovr || a - b; }).forEach(function (i, n) { out[i] = at[n]; });
    return out;
  }
  /* and tonight's (seconds): a real player as much more or less as his
     coaches really played him, a star without a real career two more;
     what that takes comes from the others, least from who plays the most */
  function nbaMinutes(order, year, rnd, playoff) {
    var most = 44.5 - 8 * resting(year);
    var plan = usual(order, year).map(function (m, i) {
      if (!m) { return 0; }
      var p = order[i];
      var own = TUNE.minutesHabit * habit('min', p) + (!p.real && i < 5 && p.ovr >= 92 ? 2 : 0);
      return clamp(m + own + (playoff ? (i < 5 ? 2.5 : -2.5) : 0) + (rnd() - 0.5) * 3, 0, most);
    });
    for (var round = 0; round < 3; round += 1) {
      var over = plan.reduce(function (s, m) { return s + m; }, 0) - 240;
      var w = plan.map(function (m) { return m * (47 - m); });
      var all = w.reduce(function (s, x) { return s + x; }, 0);
      plan = plan.map(function (m, i) { return clamp(m - over * w[i] / all, 0, most + 1); });
    }
    /* foul trouble and lopsided games cost the busiest men minutes the plan can't see */
    return plan.map(function (m) { return 60 * (m + Math.max(0, m - 30) * TUNE.minutesLost); });
  }

  /* minutes for each spot in the rotation (seconds): the best starter the
     most, stars a bit more, starters more in the playoffs */
  function minutesPlan(order, rnd, playoff, L, year) {
    L = L || LEVELS.nba;
    if (!L.starters) { return nbaMinutes(order, year, rnd, playoff); }
    var starters = L.starters || TUNE.starters;
    var benchMin = L.bench || TUNE.bench;
    var q = L.quarter / 720;
    var rank = [0, 1, 2, 3, 4].sort(function (a, b) { return order[b].ovr - order[a].ovr || a - b; });
    var plan = order.map(function (p, i) { return i < 5 ? 0 : (benchMin[i - 5] || 0) * 60; });
    rank.forEach(function (i, k) { plan[i] = starters[k] * 60; });
    order.forEach(function (p, i) {
      if (i < 5 && p.ovr >= 92) { plan[i] += 120 * q; plan[8] = Math.max(0, (plan[8] || 0) - 120 * q); }
      if (playoff && i < 5) { plan[i] += 150 * q; plan[7 + (i % 3)] = Math.max(0, (plan[7 + (i % 3)] || 0) - 150 * q); }
    });
    return plan.map(function (s, i) { return i < 10 ? Math.max(0, s + (rnd() - 0.5) * 180 * q) : s; });
  }

  /* --- one game -------------------------------------------------------------------- */
  function play(home, away, opts) {
    opts = opts || {};
    var year = opts.year || 1999;
    var L = LEVELS[opts.level] || LEVELS.nba;
    var e = L.era || era(year);
    var Q = L.quarter;
    var OT = L.ot;
    var qs = Q / 720;
    var homeEdgeAll = L.home == null ? TUNE.home : L.home;
    var rnd = EGE.rng('game:' + VERSION + ':' + (L.shift ? L.key + ':' : '') + (opts.seed || home.id + away.id + year));
    var log = opts.log ? [] : null;
    if (L.shift) { home = lift(home, L.shift); away = lift(away, L.shift); }
    home = heat(home);
    away = heat(away);

    var sides = [home, away].map(function (t, s) {
      var order = rotation(t.roster, t.start);
      var profs = order.map(function (p) { return profile(p, year, e, L); });
      var tend = I.tendencies(t.identity, year);
      /* the style leans on his habits, it doesn't replace them */
      var threeTilt = L.era ? 0.7 + 0.3 * tend.three / I.era('three', year)
        : 0.7 + 0.3 * tend.three / Math.max(0.05, e.tpar);
      /* the team's style moves where his twos come from (a post-up team posts
         him up more), not how good a scorer he is: his rates are shifted so
         the new mix still comes out at his own two-point percentage */
      var zt = { rim: 0.6 + 0.4 * tend.rim / 0.3, paint: 0.75 + 0.25 * tend.post / 0.14, mid: 0.6 + 0.4 * tend.mid / 0.54 };
      profs.forEach(function (pr) {
        var w = { rim: pr.mix.rim * zt.rim, paint: pr.mix.paint * zt.paint, mid: pr.mix.mid * zt.mid };
        var tw = w.rim + w.paint + w.mid;
        var got = (w.rim * pr.make.rim + w.paint * pr.make.paint + w.mid * pr.make.mid) / tw;
        var d = pr.fg2 - got;
        pr.zw = w;
        /* how often he's fouled shooting, from his free-throw rate: a
           jump shooter has to be fouled more on the shots he does take
           at the rim to get to the line as often as he really did */
        var s3 = clamp(pr.tpar * threeTilt, 0, 0.95);
        var a1 = TUNE.andOne;
        var K = s3 * FOUL_AT.three * (a1 + (1 - a1) * 3);
        var Q = s3 * FOUL_AT.three * (1 - a1);
        ['rim', 'paint', 'mid'].forEach(function (z) {
          var sz = (1 - s3) * w[z] / tw;
          K += sz * FOUL_AT[z] * (a1 + (1 - a1) * 2);
          Q += sz * FOUL_AT[z] * (1 - a1);
        });
        var want = pr.ftr * TUNE.shootingFts;
        pr.pfBase = want / (K + want * Q);
        pr.make = { rim: clamp(pr.make.rim + d, 0.3, 0.85), paint: clamp(pr.make.paint + d, 0.18, 0.65), mid: clamp(pr.make.mid + d, 0.18, 0.58) };
      });
      return {
        t: t, s: s, order: order, pr: profs, plan: minutesPlan(order, rnd, opts.playoff, L, year),
        tend: tend,
        threeTilt: threeTilt,
        pace: tend.pace,
        on: [0, 1, 2, 3, 4],
        sec: profs.map(function () { return 0; }),
        energy: profs.map(function () { return 1; }),
        fouls: profs.map(function () { return 0; }),
        box: profs.map(function (pr, i) {
          return { id: pr.id, name: pr.name, pos: pr.pos, starter: i < 5, sec: 0, pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0,
            oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0, pm: 0 };
        }),
        teamFouls: 0, pts: 0, poss: 0, fbPts: 0, paintPts: 0
      };
    });
    var periods = [];
    var period = 0;
    var clock = 0;
    var score = [0, 0];
    var ctxCache = {};

    function ev() { if (log) { log.push([period, Math.round(clock * 10)].concat(Array.prototype.slice.call(arguments))); } }

    /* the five on the floor as a unit: defense, and each player's context */
    function context(side) {
      var key = side.s + ':' + side.on.join(',');
      if (ctxCache[key]) { return ctxCache[key]; }
      var five = side.on.map(function (i) { return side.pr[i]; });
      var col = function (k) { return five.map(function (x) { return x.c[k]; }); };
      var perim = col('perimeterD');
      var inter = col('interiorD');
      var unit = {
        perim: 0.8 * mean(perim) + 0.2 * Math.min.apply(null, perim),
        interior: 0.6 * Math.max.apply(null, inter) + 0.4 * mean(inter),
        disrupt: mean(col('disruption')),
        orb: five.reduce(function (s, x) { return s + x.orb; }, 0),
        drb: five.reduce(function (s, x) { return s + x.drb; }, 0),
        stl: five.reduce(function (s, x) { return s + x.stl; }, 0),
        blk: five.reduce(function (s, x) { return s + x.blk; }, 0),
        transition: mean(col('transition'))
      };
      var players = five.map(function (me) {
        var others = five.filter(function (x) { return x !== me; });
        var spacingAround = mean(others.map(function (x) { return x.c.spacing; }));
        var reliance = clamp((Math.max(me.c.rimPressure, me.c.interior) - me.c.spacing) / 30, 0, 1);
        var bestPasser = Math.max.apply(null, others.map(function (x) { return x.c.playmaking; }));
        var bestLob = Math.max.apply(null, others.map(function (x) { return x.c.lobPass; }));
        return {
          paint: 1 + clamp((spacingAround - TUNE.spacingRef) / 400 * (0.5 + reliance), -0.06, 0.05),
          open: 1 + clamp((bestPasser - TUNE.passerRef) / 450 * (1 + Math.max(0, 75 - me.c.shotIq) / 40), -0.04, 0.06),
          lob: clamp((bestLob - 60) / 35, 0, 1) * clamp((me.c.lobFinish - 60) / 35, 0, 1)
        };
      });
      ctxCache[key] = { unit: unit, players: players };
      return ctxCache[key];
    }

    function pick(weights) {
      var total = 0;
      for (var i = 0; i < weights.length; i += 1) { total += weights[i]; }
      var x = rnd() * total;
      for (var j = 0; j < weights.length; j += 1) { x -= weights[j]; if (x <= 0) { return j; } }
      return weights.length - 1;
    }

    /* --- the clock and the rotation --------------------------------------- */
    function run(seconds) {
      seconds = Math.min(seconds, clock);
      clock -= seconds;
      sides.forEach(function (sd) {
        sd.on.forEach(function (i) {
          sd.sec[i] += seconds;
          sd.box[i].sec += seconds;
          sd.energy[i] = Math.max(0, sd.energy[i] - seconds / (900 * sd.pr[i].stamina));
        });
        sd.pr.forEach(function (x, i) {
          if (sd.on.indexOf(i) === -1) { sd.energy[i] = Math.min(1, sd.energy[i] + seconds / 300); }
        });
      });
    }
    function elapsed() {
      var full = period <= 4 ? (period - 1) * Q : 4 * Q + (period - 5) * OT;
      return full + ((period <= 4 ? Q : OT) - clock);
    }
    function foulLimit(sd, i) {
      var f = sd.fouls[i];
      if (f >= L.foulOut) { return true; }
      if (period >= 4 && clock < L.late) { return false; }
      var t = L.trouble;
      return (period === 1 && f >= t[0]) || (period === 2 && f >= t[1]) || (period === 3 && f >= t[2]) || (period === 4 && f >= t[3]);
    }
    function closing() { return period >= 4 && clock <= 240 * qs && Math.abs(score[0] - score[1]) <= 10; }
    function garbage() {
      var m = Math.abs(score[0] - score[1]);
      return period >= 4 && ((m >= 20 && clock <= 300 * qs) || (m >= 26 && clock <= 600 * qs) || (m >= 32 && clock <= 720 * qs));
    }
    function substitute(sd, quarterStart) {
      var n = sd.pr.length;
      var eligible = function (i) { return sd.fouls[i] < L.foulOut; };
      var want;
      if (garbage()) {
        /* the deep bench finishes it */
        want = [];
        for (var gi = n - 1; gi >= 0 && want.length < 5; gi -= 1) { if (eligible(gi) && sd.order[gi]) { want.push(gi); } }
        want = want.slice(0, 5);
      } else if (closing() || (quarterStart && (period === 1 || period === 3))) {
        /* the best five he has who aren't in foul trouble */
        want = [];
        for (var ci = 0; ci < n && want.length < 5; ci += 1) { if (eligible(ci) && !(quarterStart && foulLimit(sd, ci))) { want.push(ci); } }
      }
      if (want) {
        for (var k = 0; k < want.length && k < 5; k += 1) {
          if (sd.on.indexOf(want[k]) === -1) {
            var outIdx = sd.on.filter(function (i) { return want.indexOf(i) === -1; })[0];
            if (outIdx === undefined) { break; }
            sd.on[sd.on.indexOf(outIdx)] = want[k];
            ev(sd.s, 'sub', want[k], outIdx);
          }
        }
        return;
      }
      /* playing time: whoever is furthest ahead of his minutes comes out
         for whoever is furthest behind, guard for guard, big for big */
      var t = elapsed();
      var total = 4 * Q;
      for (var round = 0; round < 2; round += 1) {
        var outBest = -1;
        var outScore = TUNE.subGap;
        sd.on.forEach(function (i) {
          var ahead = sd.sec[i] - sd.plan[i] * t / total + Math.max(0, 0.45 - sd.energy[i]) * 600;
          if (foulLimit(sd, i)) { ahead += 1000; }
          if (ahead > outScore) { outScore = ahead; outBest = i; }
        });
        if (outBest === -1) { return; }
        var inBest = -1;
        var inScore = -Infinity;
        for (var j = 0; j < n; j += 1) {
          if (sd.on.indexOf(j) !== -1 || !eligible(j) || foulLimit(sd, j) || sd.plan[j] <= 0) { continue; }
          var behind = sd.plan[j] * t / total - sd.sec[j] + sd.energy[j] * 100;
          if (sd.pr[j].group !== sd.pr[outBest].group) { behind -= sd.pr[j].group === 'W' || sd.pr[outBest].group === 'W' ? 120 : 400; }
          if (behind > inScore) { inScore = behind; inBest = j; }
        }
        if (inBest === -1 || (inScore < -200 && !foulLimit(sd, outBest))) { return; }
        sd.on[sd.on.indexOf(outBest)] = inBest;
        ev(sd.s, 'sub', inBest, outBest);
      }
    }

    /* --- scoring and the box ------------------------------------------------ */
    function points(off, i, n) {
      off.box[i].pts += n;
      off.pts += n;
      score[off.s] += n;
      var def = sides[1 - off.s];
      off.on.forEach(function (j) { off.box[j].pm += n; });
      def.on.forEach(function (j) { def.box[j].pm -= n; });
    }
    /* oneAndOne (high school): the second only if the first goes in */
    function freeThrows(off, i, n, andOne, oneAndOne) {
      var pr = off.pr[i];
      var made = 0;
      var last = false;
      for (var k = 1; k <= n; k += 1) {
        if (oneAndOne && k === 2 && !last) { break; }
        var hit = rnd() < pr.ft * (1 - 0.015 * (1 - off.energy[i]));
        off.box[i].fta += 1;
        if (hit) { off.box[i].ftm += 1; made += 1; points(off, i, 1); }
        if (oneAndOne) { ev(off.s, 'ft', i, hit ? 1 : 0, k, n, 1); } else { ev(off.s, 'ft', i, hit ? 1 : 0, k, n); }
        last = hit;
      }
      return { made: made, lastMade: last, andOne: andOne };
    }
    function foulOn(def, kind) {
      var weights = def.on.map(function (j) { return def.pr[j].foul * (def.fouls[j] >= L.foulOut - 1 ? 0.5 : 1); });
      var j = def.on[pick(weights)];
      def.fouls[j] += 1;
      def.box[j].pf += 1;
      def.teamFouls += 1;
      ev(def.s, 'foul', j, kind);
      if (def.fouls[j] >= L.foulOut) { foulOut(def, j); }
      return j;
    }
    /* out on his last foul: the coach sends in whoever is furthest behind
       his minutes, a guard for a guard, a big for a big if he can */
    function foulOut(sd, j) {
      var at = sd.on.indexOf(j);
      if (at === -1) { return; }
      var best = -1;
      var bestScore = -Infinity;
      for (var k = 0; k < sd.pr.length; k += 1) {
        if (sd.on.indexOf(k) !== -1 || sd.fouls[k] >= L.foulOut) { continue; }
        var sc = sd.plan[k] - sd.sec[k] + (sd.pr[k].group === sd.pr[j].group ? 600 : 0) + sd.energy[k] * 100;
        if (sc > bestScore) { bestScore = sc; best = k; }
      }
      if (best === -1) { return; }
      sd.on[at] = best;
      ev(sd.s, 'sub', best, j, 1);
    }
    function keen(x) { return L.keen ? Math.pow(x, TUNE.keen) : x; }
    function rebound(off, def, ftMiss) {
      var octx = context(off).unit;
      var dctx = context(def).unit;
      var pOff = octx.orb / (octx.orb + dctx.drb) * (ftMiss ? TUNE.ftOreb : 1);
      var team = rnd() < TUNE.teamReb;
      if (team) {
        var keep = rnd() < pOff;
        ev(keep ? off.s : def.s, 'reb', -1, keep ? 1 : 0);
        return { offense: keep, who: -1 };
      }
      if (rnd() < pOff) {
        var i = off.on[pick(off.on.map(function (k) { return keen(off.pr[k].orb); }))];
        off.box[i].oreb += 1;
        ev(off.s, 'reb', i, 1);
        return { offense: true, who: i };
      }
      var j = def.on[pick(def.on.map(function (k) { return keen(def.pr[k].drb); }))];
      def.box[j].dreb += 1;
      ev(def.s, 'reb', j, 0);
      return { offense: false, who: j };
    }

    /* --- one trip down the floor ----------------------------------------------
       returns 'made' | 'dreb' | 'steal' | 'tov' | 'ft' (possession changes),
       'oreb' (the offense keeps it) */
    function attempt(off, def, kind) {
      var octx = context(off);
      var dctx = context(def);
      var du = dctx.unit;
      var homeEdge = opts.neutral ? 0 : (off.s === 0 ? homeEdgeAll : -homeEdgeAll) / 2;
      var tend = off.tend;
      var late = kind === 'late';
      var heave = kind === 'heave';
      /* who: by usage, the stars more than their share */
      var weights = off.on.map(function (i) {
        var pr = off.pr[i];
        var w = Math.pow(pr.usg, TUNE.usagePower);
        if (tend.post > 0.15 && pr.group === 'B') { w *= 1 + (tend.post - 0.14) * clamp((pr.c.interior - 60) / 30, 0, 1); }
        if (tend.iso > 0.12 && pr.c.creation > 70) { w *= 1 + (tend.iso - 0.12) * clamp((pr.c.creation - 70) / 20, 0, 1); }
        if (late && pr.ovr >= 85) { w *= 1.6; }
        return w * (0.85 + 0.15 * off.energy[i]);
      });
      var slot = pick(weights);
      var i = off.on[slot];
      var pr = off.pr[i];
      var me = octx.players[slot];
      var b = off.box[i];

      /* a turnover? */
      var pTov = pr.tov * (1 + TUNE.defense.disrupt * (du.disrupt - TUNE.defRef.disrupt)) * (kind === 'break' ? 0.8 : 1);
      if (!heave && rnd() < pTov) {
        b.tov += 1;
        var stealChance = clamp(du.stl / Math.max(0.05, e.tovp), 0.2, TUNE.stealCap);
        if (rnd() < TUNE.offFoulShare) {
          off.fouls[i] += 1;
          b.pf += 1;
          ev(off.s, 'tov', i, 'offensive foul', -1);
          if (off.fouls[i] >= L.foulOut) { foulOut(off, i); }
          return 'tov';
        }
        if (rnd() < stealChance) {
          var st = def.on[pick(def.on.map(function (k) { return def.pr[k].stl; }))];
          def.box[st].stl += 1;
          ev(off.s, 'tov', i, rnd() < 0.55 ? 'bad pass' : 'lost ball', st);
          return 'steal';
        }
        ev(off.s, 'tov', i, ['bad pass', 'lost ball', 'travel', 'out of bounds'][Math.floor(rnd() * 4)], -1);
        return 'tov';
      }

      /* the shot: a three, or a two from the rim, the paint or mid-range */
      var zone;
      if (heave) {
        zone = 'heave';
      } else {
        var p3 = pr.tpar * off.threeTilt;
        if (kind === 'break') { p3 *= 0.55; }
        if (kind === 'three') { p3 = Math.max(p3, 0.85); }
        if (kind === 'putback') { p3 = 0; }
        if (rnd() < clamp(p3, 0, 0.95)) {
          zone = 'three';
        } else if (kind === 'putback') {
          zone = 'rim';
        } else {
          var zw = pr.zw;
          zone = ['rim', 'paint', 'mid'][pick([zw.rim * (kind === 'break' ? 3 : 1) * me.paint, zw.paint, zw.mid])];
        }
      }

      /* how likely it goes in */
      var p;
      if (zone === 'heave') {
        p = 0.04;
      } else if (zone === 'three') {
        p = pr.fg3 * me.open * (1 - TUNE.defense.perim * (du.perim - TUNE.defRef.perim));
      } else if (zone === 'mid') {
        p = pr.make.mid * me.open * (1 - TUNE.defense.perim * 0.8 * (du.perim - TUNE.defRef.perim));
      } else {
        p = pr.make[zone] * (zone === 'rim' ? me.paint : 1) * (1 - TUNE.defense.interior * (du.interior - TUNE.defRef.interior));
        if (kind === 'break') { p = Math.max(p, pr.make.rim) + 0.06; }
        if (kind === 'putback') { p = pr.make.rim - 0.03; }
      }
      p += homeEdge - TUNE.fatigue * Math.max(0, 0.6 - off.energy[i]) - TUNE.lead * clamp(score[off.s] - score[def.s], -25, 25);
      if (late) { p -= 0.03; }
      p = clamp(p, 0.01, 0.92);

      /* fouled on the shot? */
      var pf = pr.pfBase * FOUL_AT[zone === 'heave' ? 'three' : zone];
      pf *= 1 + (opts.neutral ? 0 : (off.s === 0 ? 0.04 : -0.04));
      var fouled = zone !== 'heave' && rnd() < pf;
      /* an and-one is likelier the better the look; the rest of the time a
         clean shot goes in at the rate that leaves his percentage (which
         counts and-ones but not fouled misses) where it should be */
      var a1 = clamp(TUNE.andOne * p / 0.46, 0.05, 0.6);
      var clean = (p * (1 - pf + pf * a1) - pf * a1) / Math.max(0.05, 1 - pf);
      var made = fouled ? rnd() < a1 : rnd() < clamp(clean, 0.01, 0.95);
      if (opts.trace) { opts.trace(off.s, i, zone, p, made, kind, fouled, pf); }

      /* who passed it, who blocked it */
      var ast = -1;
      var blk = -1;
      if (made) {
        var mates = off.on.filter(function (k) { return k !== i; });
        /* the NBA: as often as these four really set each other up */
        var given = L.passers ? TUNE.passers * mates.reduce(function (s, k) { return s + off.pr[k].ast; }, 0) : TUNE.astScale * L.assist;
        var aShare = (TUNE.assisted[zone] || 0) * given * (kind === 'break' ? 1.15 : 1) * (kind === 'putback' ? 0.15 : 1) *
          (1 - clamp((pr.c.creation - 65) / 120, -0.2, 0.3));
        if (rnd() < aShare) {
          ast = mates[pick(mates.map(function (k) { return keen(off.pr[k].ast); }))];
          off.box[ast].ast += 1;
        }
      } else if (fouled) {
        /* fouled on the way up: no block */
      } else if (zone !== 'three' && zone !== 'heave') {
        var pBlk = du.blk * (zone === 'rim' ? 1.55 : (zone === 'paint' ? 1.3 : 0.4)) * TUNE.blockOfMiss / Math.max(0.15, 1 - p);
        if (rnd() < clamp(pBlk, 0, 0.6)) {
          blk = def.on[pick(def.on.map(function (k) { return def.pr[k].blk; }))];
          def.box[blk].blk += 1;
        }
      } else if (zone === 'three' && rnd() < du.blk * 0.08) {
        blk = def.on[pick(def.on.map(function (k) { return def.pr[k].blk; }))];
        def.box[blk].blk += 1;
      }

      var counts = !fouled || made;
      var threeTry = zone === 'three' || zone === 'heave';
      if (counts) {
        b.fga += 1;
        if (threeTry) { b.tpa += 1; }
      }
      ev(off.s, 'shot', i, zone, made ? 1 : 0, style(pr, zone, kind, me, ast, rnd), feet(zone, rnd), ast, blk, fouled ? 1 : 0);
      if (fouled) { foulOn(def, 'shooting'); }
      if (made) {
        b.fgm += 1;
        var n = threeTry ? 3 : 2;
        if (threeTry) { b.tpm += 1; }
        points(off, i, n);
        if (kind === 'break') { off.fbPts += n; }
        if (zone === 'rim' || zone === 'paint') { off.paintPts += n; }
        if (fouled) {
          var r1 = freeThrows(off, i, 1, true);
          if (!r1.lastMade) { return rebound(off, def, true).offense ? 'oreb' : 'dreb'; }
        }
        return 'made';
      }
      if (fouled) {
        var r2 = freeThrows(off, i, threeTry ? 3 : 2, false);
        if (r2.lastMade) { return 'ft'; }
        return rebound(off, def, true).offense ? 'oreb' : 'dreb';
      }
      return rebound(off, def, false).offense ? 'oreb' : 'dreb';
    }

    /* free throws for a foul away from the shot: 2, 1 (high school's
       one-and-one) or 0 (not in the bonus yet: the ball out of bounds) */
    function bonusShots(def) {
      if (L.halfFouls) { return def.teamFouls >= 10 ? 2 : (def.teamFouls >= 7 ? 1 : 0); }
      return def.teamFouls > 4 || (clock < 120 && def.teamFouls > 1) ? 2 : 0;
    }

    /* intentional foul late: the trailing team fouls whoever catches it */
    function hack(off, def) {
      var i = rnd() < 0.7 ? off.on[pick(off.on.map(function (k) { return Math.pow(off.pr[k].ft, 4); }))]
        : off.on[pick(off.on.map(function (k) { return Math.pow(1 - off.pr[k].ft, 2); }))];
      foulOn(def, 'intentional');
      /* the NBA's late fouls always come in the bonus; high school's may not */
      var shots = L.halfFouls ? bonusShots(def) : 2;
      if (!shots) { return 'side'; }
      var r = freeThrows(off, i, 2, false, shots === 1);
      if (r.lastMade) { return 'ft'; }
      return rebound(off, def, true).offense ? 'oreb' : 'dreb';
    }

    /* --- a period ---------------------------------------------------------------- */
    function playPeriod(first) {
      period += 1;
      clock = period <= 4 ? Q : OT;
      /* team fouls: by the quarter (NBA), by the half (high school; overtime counts as the second half) */
      if (!L.halfFouls || period === 1 || period === 3) { sides.forEach(function (sd) { sd.teamFouls = 0; }); }
      sides.forEach(function (sd) { substitute(sd, true); });
      var poss = first;
      var kind = 'set';
      var pace = (sides[0].pace + sides[1].pace) / 2;
      var trip = TUNE.possSeconds * 90.3 / pace * L.trip;
      while (clock > 0) {
        var off = sides[poss];
        var def = sides[1 - poss];
        var lead = score[off.s] - score[def.s];
        var lateGame = period >= 4 && clock <= 120;
        /* the trailing team fouls to stop the clock */
        if (lateGame && lead >= 3 && lead <= 10 && clock <= (50 + 6 * (lead - 3)) * L.hack) {
          run(1 + rnd() * 3);
          var hr = hack(off, def);
          if (hr === 'oreb' || hr === 'side') { kind = 'set'; continue; }
          poss = 1 - poss;
          kind = 'set';
          off.poss += 1;
          continue;
        }
        /* how long the trip takes */
        var secs;
        var thisKind = kind;
        if (kind === 'break') {
          secs = 3 + rnd() * 5;
        } else if (kind === 'putback') {
          secs = 1 + rnd() * 2.5;
        } else if (kind === 'reset') {
          secs = 4 + rnd() * 10;
          thisKind = 'set';
        } else {
          secs = Math.min(L.maxTrip, trip * (0.45 + rnd() * 1.1));
          /* ahead late: run clock (with no shot clock, hold it) */
          if (lateGame && lead > 0) { secs = L.stall[0] + rnd() * L.stall[1]; }
          if (L.shotClock && rnd() < TUNE.shotClock) { secs = L.shotClock; }
        }
        if (lateGame && lead < 0 && lead >= -3 && clock < 30) { thisKind = lead === -3 ? 'three' : 'late'; }
        /* the end of a period: hold for the last shot, or heave it */
        if (clock <= L.hold && secs >= clock - 1) {
          if (clock < 2.5) {
            if (rnd() > TUNE.heave) { run(clock); break; }
            thisKind = 'heave';
            secs = clock;
          } else { secs = Math.max(0, clock - 1 - rnd() * 2.5); thisKind = thisKind === 'three' ? 'three' : 'late'; }
        }
        if (L.shotClock && secs >= L.shotClock && thisKind === 'set') {
          run(L.shotClock);
          var sc = off.on[pick(off.on.map(function (k) { return off.pr[k].usg; }))];
          off.box[sc].tov += 1;
          ev(off.s, 'tov', sc, 'shot clock', -1);
          poss = 1 - poss;
          kind = 'set';
          off.poss += 1;
          continue;
        }
        run(secs);
        /* a reach-in or a hold away from the shot: free throws in the bonus */
        if (thisKind === 'set' && rnd() < TUNE.bonusFoulRate * L.fouls) {
          foulOn(def, 'personal');
          var bs = bonusShots(def);
          if (bs) {
            var fi = off.on[pick(off.on.map(function (k) { return off.pr[k].usg; }))];
            var br = freeThrows(off, fi, 2, false, bs === 1);
            if (br.lastMade) { poss = 1 - poss; kind = 'set'; off.poss += 1; continue; }
            var rb = rebound(off, def, true);
            if (rb.offense) { kind = 'reset'; continue; }
            poss = 1 - poss; kind = rnd() < 0.05 ? 'break' : 'set'; off.poss += 1;
            substitute(off, false); substitute(def, false);
            continue;
          }
          /* side out: the trip goes on */
          substitute(off, false); substitute(def, false);
          run(3 + rnd() * 5);
          if (clock <= 0) { break; }
        }
        var res = attempt(off, def, thisKind);
        if (res === 'oreb') {
          kind = rnd() < TUNE.putback ? 'putback' : 'reset';
          continue;
        }
        off.poss += 1;
        poss = 1 - poss;
        var trans = TUNE.transition * (def.tend.transition / 0.12) * clamp(context(def).unit.transition / 65, 0.7, 1.3);
        if (res === 'steal') { kind = rnd() < trans * 2.6 ? 'break' : 'set'; } else if (res === 'dreb') { kind = rnd() < trans ? 'break' : 'set'; } else { kind = 'set'; }
        if (res !== 'dreb' && res !== 'steal') {
          substitute(sides[0], false);
          substitute(sides[1], false);
        }
      }
      ev(0, 'end');
      periods.push([sides[0].pts - periods.reduce(function (s, x) { return s + x[0]; }, 0),
        sides[1].pts - periods.reduce(function (s, x) { return s + x[1]; }, 0)]);
    }

    /* the opening tip, then the quarters (the loser of the tip starts the
       second and third), then overtime until somebody wins */
    /* the jump ball: the centers' reach and spring */
    var jumper = function (sd) { var c = sd.pr[4].p.ratings; return c.vertical + (sd.pr[4].p.height || 80) / 2; };
    var tip = rnd() < clamp(0.5 + (jumper(sides[0]) - jumper(sides[1])) / 120, 0.25, 0.75) ? 0 : 1;
    period = 0;
    clock = Q;
    ev(tip, 'tip');
    playPeriod(tip);
    playPeriod(1 - tip);
    playPeriod(1 - tip);
    playPeriod(tip);
    var ot = 0;
    while (score[0] === score[1] && ot < 8) { playPeriod((tip + ot) % 2); ot += 1; }

    return {
      version: VERSION,
      score: score.slice(),
      periods: periods,
      box: sides.map(function (sd) { return sd.box; }),
      team: sides.map(function (sd) {
        var t = { poss: sd.poss, fbPts: sd.fbPts, paintPts: sd.paintPts };
        ['pts', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'oreb', 'dreb', 'ast', 'stl', 'blk', 'tov', 'pf'].forEach(function (k) {
          t[k] = sd.box.reduce(function (s, b) { return s + b[k]; }, 0);
        });
        return t;
      }),
      log: log
    };
  }

  /* --- words --------------------------------------------------------------------- */
  function style(pr, zone, kind, me, ast, rnd) {
    if (zone === 'heave') { return 'heave'; }
    if (zone === 'three') { return kind === 'break' ? 'transition three' : (rnd() < 0.18 && pr.c.creation > 70 ? 'step-back three' : (rnd() < 0.3 ? 'corner three' : 'three')); }
    if (zone === 'mid') { return ['jumper', 'pull-up jumper', 'fadeaway', 'turnaround jumper'][Math.floor(rnd() * (pr.group === 'B' ? 4 : 3))]; }
    if (zone === 'paint') { return pr.group === 'B' ? ['hook shot', 'post fadeaway', 'turnaround', 'drop step'][Math.floor(rnd() * 4)] : ['floater', 'runner', 'short jumper'][Math.floor(rnd() * 3)]; }
    if (kind === 'putback') { return rnd() < pr.dunk ? 'putback dunk' : 'tip-in'; }
    if (ast !== -1 && rnd() < me.lob * 0.5) { return 'alley-oop'; }
    if (rnd() < pr.dunk * (kind === 'break' ? 1.4 : 0.8)) { return 'dunk'; }
    return ['layup', 'driving layup', 'reverse layup', 'finger roll'][Math.floor(rnd() * 4)];
  }
  function feet(zone, rnd) {
    if (zone === 'rim') { return 1 + Math.floor(rnd() * 3); }
    if (zone === 'paint') { return 4 + Math.floor(rnd() * 7); }
    if (zone === 'mid') { return 11 + Math.floor(rnd() * 12); }
    if (zone === 'three') { return 23 + Math.floor(rnd() * 4); }
    return 35 + Math.floor(rnd() * 40);
  }

  function clockLabel(tenths) {
    var s = tenths / 10;
    if (s < 60) { return s.toFixed(1); }
    var m = Math.floor(s / 60);
    var r = Math.floor(s - m * 60);
    return m + ':' + (r < 10 ? '0' : '') + r;
  }
  function periodLabel(n) { return n <= 4 ? 'Q' + n : (n === 5 ? 'OT' : 'OT' + (n - 4)); }

  /* one event in words. names: [[home names], [away names]] (by box index) */
  function describe(evt, names) {
    var side = evt[2];
    var type = evt[3];
    var who = function (s, i) { return i === -1 || i === undefined ? '' : (names[s][i] || '?'); };
    if (type === 'tip') { return who(side, 0) ? 'Tip-off.' : 'Tip-off.'; }
    if (type === 'end') { return 'End of ' + periodLabel(evt[0]) + '.'; }
    if (type === 'sub') {
      if (evt[6]) { return who(side, evt[5]) + ' has fouled out. ' + who(side, evt[4]) + ' checks in.'; }
      return who(side, evt[4]) + ' checks in for ' + who(side, evt[5]) + '.';
    }
    if (type === 'reb') { return evt[4] === -1 ? 'Team rebound.' : (evt[5] ? 'Offensive' : 'Defensive') + ' rebound, ' + who(side, evt[4]) + '.'; }
    if (type === 'ft') {
      if (evt[8]) { return who(side, evt[4]) + (evt[5] ? ' makes' : ' misses') + (evt[6] === 1 ? ' the front end of the one-and-one.' : ' the second of the one-and-one.'); }
      return who(side, evt[4]) + (evt[5] ? ' makes' : ' misses') + ' free throw ' + evt[6] + ' of ' + evt[7] + '.';
    }
    if (type === 'foul') {
      var k = evt[5];
      return (k === 'shooting' ? 'Shooting foul' : (k === 'intentional' ? 'Intentional foul' : 'Foul')) + ' on ' + who(side, evt[4]) + '.';
    }
    if (type === 'tov') {
      var st = evt[6];
      if (evt[5] === 'offensive foul') { return 'Offensive foul on ' + who(side, evt[4]) + '. Turnover.'; }
      if (evt[5] === 'shot clock') { return 'Shot clock violation.'; }
      if (st !== -1) { return who(1 - side, st) + ' steals it from ' + who(side, evt[4]) + (evt[5] === 'bad pass' ? ' (bad pass).' : '.'); }
      return who(side, evt[4]) + ': ' + evt[5] + '. Turnover.';
    }
    if (type === 'shot') {
      var made = evt[6];
      var styleName = evt[7];
      var ft = evt[8];
      var a = evt[9];
      var b = evt[10];
      var shooter = who(side, evt[4]);
      var dist = evt[5] === 'rim' ? '' : ' ' + ft + '-footer';
      var what = styleName === 'three' || styleName === 'corner three' || styleName === 'step-back three' || styleName === 'transition three'
        ? styleName.replace('three', '3') + ' (' + ft + ' ft)' : styleName + (dist && evt[5] !== 'paint' ? '' : '');
      if (made) {
        return shooter + ' ' + (styleName === 'dunk' || styleName === 'putback dunk' || styleName === 'alley-oop' ? 'throws down the ' + styleName : 'hits the ' + what) +
          (a !== -1 ? ' (' + who(side, a) + ' assists)' : '') + (evt[11] ? ' and draws the foul!' : '.');
      }
      if (b !== -1) { return who(1 - side, b) + ' blocks ' + shooter + '\'s ' + styleName + '!'; }
      if (evt[11]) { return shooter + ' is fouled on the ' + what + '.'; }
      return shooter + ' misses the ' + what + '.';
    }
    return '';
  }

  /* the log with the score after every event and the clock in words */
  function replay(log, names) {
    var score = [0, 0];
    return log.map(function (evt) {
      var side = evt[2];
      var type = evt[3];
      if (type === 'shot' && evt[6]) { score[side] += evt[5] === 'three' || evt[5] === 'heave' ? 3 : 2; }
      if (type === 'ft' && evt[5]) { score[side] += 1; }
      return { period: evt[0], label: periodLabel(evt[0]), clock: clockLabel(evt[1]), tenths: evt[1], side: side, type: type,
        text: describe(evt, names), score: score.slice(), raw: evt };
    });
  }

  EGE.game = {
    VERSION: VERSION,
    NBA: NBA,
    TUNE: TUNE,
    LEVELS: LEVELS,
    play: play,
    profile: profile,
    rotation: rotation,
    usual: usual,
    depth: depth,
    describe: describe,
    replay: replay,
    clockLabel: clockLabel,
    periodLabel: periodLabel
  };
}());
