/* ==========================================================================
   EGE in the NBA: ratings and overall
   45 attributes in 7 groups (Sam's 42 plus Free throw, Shot IQ and Post
   moves). Every attribute runs from 25 (the floor) to 99 (the max). The shop
   sells points in every group except Athletics, which only offseason
   training can raise.

   What a number means (Sam's scale):
     25-54 BAD             you're bad at it
     55-64 SHAKY           a noticeable weakness, but you can do it now and then
     65-74 CAPABLE         you have it, it just isn't a key skill
     75-84 KEY SKILL       you use it all the time in games
     85-94 SIGNATURE       you're known for it, league-wide
     95-99 BEST IN LEAGUE  the best in the league at it

   Overall
     Each position cares about different skills. Every attribute has an
     importance from 0 (doesn't count) to 3 (core skill) for PG, SG, SF, PF
     and C. A player's overall at a position is
       avg  = core skills 45% + relevant skills 38% + minor skills 17%
              (each the plain average of that importance level, so no
              position is easier to rate just because it has more core skills)
       best = average of the 6 best skills that matter there (importance 2-3)
       raw  = 45% avg + 55% best
       ovr  = raw + CURVE_SHIFT + CURVE_BEND * max(0, raw - CURVE_KNEE)^2
     "best" is why a specialist who is elite at a few things that matter
     still rates well. The bend makes the top of the scale steeper, because
     attributes stop at 99 and the gap between an All-Star and an MVP is only
     a few points per skill. `node tools/calibrate.js` checks the result
     against Sam's ladder: high-school varsity 50, D-I average 60, rookie
     average 73, quality starter 80, All-Star 90, MVP 96, and 99 only for a
     LeBron-2013 / Jordan-1996 / Shaq-2000 kind of season.
     With no position given, overall() uses the player's best position.

   Archetypes and composites
     Composites (spacing, rim pressure, perimeter D ...) roll several
     attributes into one 25-99 number. js/lineup.js uses them to make five
     players play as a unit, js/identities.js to judge system fit.
     Archetypes (Movement shooter, Rim protector ...) are what the team AI
     shops for.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};

  var MIN = 25;
  var MAX = 99;
  var POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C'];
  var POSITION_NAMES = { PG: 'Point guard', SG: 'Shooting guard', SF: 'Small forward', PF: 'Power forward', C: 'Center' };

  /* overall curve, tuned by tools/calibrate.js */
  var CURVE_SHIFT = -9.8;
  var CURVE_KNEE = 58;
  var CURVE_BEND = 0.011;
  var RAW_AVG = 0.45;         /* share of the weighted average; the rest is the best skills */
  var TOP_SKILLS = 6;
  /* inside the weighted average, each importance level carries a fixed share,
     so a position with more core skills isn't easier or harder to rate */
  var TIER_SHARE = { 3: 0.45, 2: 0.38, 1: 0.17 };

  /* [key, label, importance for PG SG SF PF C, what it measures] */
  var GROUPS = [
    { key: 'shooting', label: 'Shooting types', short: 'SHOT', items: [
      ['spot_up', 'Spot-up', [2, 3, 3, 2, 1], 'Catch-and-shoot jumpers from a standstill.'],
      ['transition', 'Transition', [2, 2, 1, 1, 0], 'Pull-up and trailer jumpers on the break.'],
      ['off_screen', 'Off-screen', [1, 3, 2, 1, 0], 'Shooting on the move, coming off screens and handoffs.'],
      ['pull_up', 'Pull-up', [3, 3, 2, 1, 0], 'Jumpers off the dribble.'],
      ['step_back', 'Step-back', [2, 2, 1, 0, 0], 'Creating space with a step-back and still hitting.'],
      ['iso', 'Isolation', [2, 2, 3, 1, 0], 'Scoring one-on-one when the play breaks down.']
    ] },
    { key: 'range', label: 'Shooting range', short: 'RANGE', items: [
      ['three', 'Three-point', [3, 3, 3, 1, 0], 'Accuracy from behind the arc.'],
      ['deep_mid', 'Deep mid-range', [2, 2, 3, 2, 1], 'Long twos, 16 feet to the line.'],
      ['close_mid', 'Close mid-range', [1, 2, 2, 3, 2], 'Short jumpers and turnarounds, 8 to 16 feet.'],
      ['post', 'Post shot', [0, 1, 1, 3, 3], 'Hooks and fadeaways with your back to the basket.'],
      ['free_throw', 'Free throw', [2, 2, 2, 2, 1], 'Making them at the line.']
    ] },
    { key: 'defense', label: 'Defense', short: 'DEF', items: [
      ['poa', 'Point of attack', [3, 3, 2, 1, 0], 'Staying in front of the ball handler.'],
      ['help', 'Off-ball help', [1, 1, 2, 3, 3], 'Rotations, help-side position and recovering.'],
      ['wing', 'Wing defense', [1, 2, 3, 2, 1], 'Guarding wings and forwards on the perimeter.'],
      ['rim', 'Rim protection', [0, 0, 1, 2, 3], 'Contesting and deterring shots at the rim.'],
      ['block', 'Shot blocking', [0, 0, 1, 2, 3], 'Actually getting a hand on it.'],
      ['steal', 'Passing-lane steal', [2, 2, 2, 1, 1], 'Jumping passing lanes for steals.'],
      ['deflect', 'Deflection', [2, 1, 1, 1, 1], 'Active hands: tips, pokes and loose balls.']
    ] },
    { key: 'iq', label: 'IQ', short: 'IQ', items: [
      ['vision', 'Pass vision', [3, 2, 1, 1, 1], 'Spotting the open man before the defense does.'],
      ['pass', 'Pass ability', [3, 2, 2, 1, 2], 'Putting the pass on target, on time.'],
      ['handle', 'Ball handle', [3, 2, 2, 1, 0], 'Dribbling under pressure and breaking down a defender.'],
      ['security', 'Ball security', [3, 2, 1, 1, 1], 'Not turning it over.'],
      ['navigation', 'Navigation', [1, 3, 2, 1, 1], 'Moving without the ball and finding open space.'],
      ['screen_iq', 'Screen IQ', [1, 1, 1, 2, 2], 'Setting, slipping and using screens well.'],
      ['floor_general', 'Floor general', [3, 1, 1, 1, 1], 'Running the offense and making teammates better.'],
      ['lob_pass', 'Lob passing', [2, 1, 0, 0, 0], 'Throwing the alley-oop.'],
      ['shot_iq', 'Shot IQ', [2, 2, 2, 2, 2], 'Taking good shots and passing up bad ones.']
    ] },
    { key: 'athletics', label: 'Athletics', short: 'ATH', trainingOnly: true, items: [
      ['strength', 'Strength', [0, 1, 2, 3, 3], 'Holding position and finishing through contact.'],
      ['vertical', 'Vertical', [1, 2, 2, 2, 2], 'How high you get.'],
      ['speed', 'Speed', [2, 2, 1, 1, 1], 'Top speed, end to end.'],
      ['first_step', 'First step', [2, 3, 2, 1, 0], 'Beating your man off the dribble.'],
      ['accel', 'Acceleration', [2, 2, 2, 1, 1], 'Getting to top speed.']
    ] },
    { key: 'rebounding', label: 'Rebounding', short: 'REB', items: [
      ['oreb', 'Offensive reb', [0, 0, 1, 3, 2], 'Crashing the offensive glass.'],
      ['dreb', 'Defensive reb', [1, 1, 2, 3, 3], 'Finishing the defensive possession.'],
      ['hustle', 'Hustle', [1, 1, 1, 2, 2], '50/50 balls, tip-outs and effort plays.']
    ] },
    { key: 'finishing', label: 'Finishing', short: 'FIN', items: [
      ['euro', 'Euro step', [1, 1, 1, 0, 0], 'Side-stepping the help on the way in.'],
      ['layup', 'Layup', [2, 2, 2, 2, 2], 'Plain finishing at the rim.'],
      ['hop_step', 'Hop step', [1, 1, 1, 1, 1], 'Gathering through traffic.'],
      ['reverse', 'Reverse layup', [1, 1, 1, 1, 1], 'Using the rim to shield the shot.'],
      ['floater', 'Floater', [2, 1, 0, 0, 0], 'Touch shots over the bigs.'],
      ['driving', 'Driving', [2, 3, 3, 1, 0], 'Attacking the basket off the bounce.'],
      ['drive_dunk', 'Driving dunk', [0, 1, 2, 2, 2], 'Dunking on the move.'],
      ['stand_dunk', 'Standing dunk', [0, 0, 0, 2, 2], 'Dunking in traffic from a standstill.'],
      ['lob_finish', 'Lob finishing', [0, 1, 1, 2, 2], 'Catching and finishing the alley-oop.'],
      ['post_moves', 'Post moves', [0, 0, 1, 3, 3], 'Drop steps, spins and up-and-unders on the block.']
    ] }
  ];

  var LIST = [];
  var BY_KEY = {};
  GROUPS.forEach(function (g) {
    g.items = g.items.map(function (row) {
      var item = { key: row[0], label: row[1], group: g.key, trainingOnly: Boolean(g.trainingOnly), weight: {}, about: row[3] };
      POSITIONS.forEach(function (pos, i) { item.weight[pos] = row[2][i]; });
      LIST.push(item);
      BY_KEY[item.key] = item;
      return item;
    });
  });

  /* --- what a single number means ---------------------------------------- */

  var BANDS = [
    { key: 'elite', min: 95, label: 'Best in league', blurb: 'The best in the league at it.' },
    { key: 'signature', min: 85, label: 'Signature', blurb: 'Known for it, at a league-wide level.' },
    { key: 'key', min: 75, label: 'Key skill', blurb: 'A key skill, used all the time in games.' },
    { key: 'capable', min: 65, label: 'Capable', blurb: 'Has it, but it isn\'t a key skill.' },
    { key: 'shaky', min: 55, label: 'Shaky', blurb: 'A noticeable weakness, but can do it now and then.' },
    { key: 'bad', min: MIN, label: 'Bad', blurb: 'Bad at it.' }
  ];

  function band(n) {
    for (var i = 0; i < BANDS.length; i += 1) { if (n >= BANDS[i].min) { return BANDS[i]; } }
    return BANDS[BANDS.length - 1];
  }

  /* --- what an overall means (Sam's development ladder) ------------------- */

  var LADDER = [
    { min: 99, label: 'Generational', blurb: 'Once in a generation. Maybe once or twice in the whole league over 20 years. Think 2012-13 LeBron, 1995-96 Jordan, 1999-00 Shaq.' },
    { min: 95, label: 'MVP caliber', blurb: 'MVP-level talent.' },
    { min: 93, label: 'All-NBA', blurb: 'All-NBA players run 90 to 95.' },
    { min: 90, label: 'All-Star', blurb: 'An All-Star is a 90.' },
    { min: 87, label: 'Fringe All-Star', blurb: 'High 80s: on the edge of the All-Star team.' },
    { min: 75, label: 'Quality starter', blurb: 'A quality NBA starter runs from the mid 70s to the mid 80s.' },
    { min: 65, label: 'Rotation player', blurb: 'NBA rookies come in from 65 to 80. The average rookie is a 73.' },
    { min: 56, label: 'College player', blurb: 'The average Division I player is a 60. College stars run 70 to 79; 80 is a generational prospect.' },
    { min: MIN, label: 'High school', blurb: 'A high-school varsity player is a 50.' }
  ];

  function level(ovr) {
    for (var i = 0; i < LADDER.length; i += 1) { if (ovr >= LADDER[i].min) { return LADDER[i]; } }
    return LADDER[LADDER.length - 1];
  }

  /* --- helpers ------------------------------------------------------------ */

  function clampRating(n) { return Math.max(MIN, Math.min(MAX, Math.round(n))); }
  function get(ratings, key) { var n = ratings[key]; return typeof n === 'number' ? n : MIN; }

  /* weights: { key: w }. A negative weight counts the attribute upside down
     (99 becomes 25), for "non-shooting" style archetypes. */
  function blend(ratings, weights) {
    var sum = 0;
    var total = 0;
    Object.keys(weights).forEach(function (k) {
      var w = weights[k];
      var v = get(ratings, k);
      if (w < 0) { v = MIN + MAX - v; w = -w; }
      sum += w * v;
      total += w;
    });
    return total ? sum / total : MIN;
  }

  /* --- overall ------------------------------------------------------------ */

  /* the two halves of the raw score: importance-weighted average, and the
     average of the best few skills that matter at this position */
  function rawParts(ratings, pos, topSkills, shares) {
    var tiers = { 1: [], 2: [], 3: [] };
    LIST.forEach(function (a) {
      var w = a.weight[pos];
      if (w) { tiers[w].push(get(ratings, a.key)); }
    });
    var mean = function (t) { return t.reduce(function (s, v) { return s + v; }, 0) / t.length; };
    shares = shares || TIER_SHARE;
    var avg = shares[3] * mean(tiers[3]) + shares[2] * mean(tiers[2]) + shares[1] * mean(tiers[1]);
    var key = tiers[3].concat(tiers[2]).sort(function (x, y) { return y - x; });
    return { avg: avg, best: mean(key.slice(0, topSkills || TOP_SKILLS)) };
  }

  function rawAt(ratings, pos) {
    var parts = rawParts(ratings, pos);
    return RAW_AVG * parts.avg + (1 - RAW_AVG) * parts.best;
  }

  function unrounded(raw) {
    var over = Math.max(0, raw - CURVE_KNEE);
    return raw + CURVE_SHIFT + CURVE_BEND * over * over;
  }
  function curve(raw) { return clampRating(unrounded(raw)); }

  function overallByPosition(ratings) {
    var out = {};
    POSITIONS.forEach(function (pos) { out[pos] = curve(rawAt(ratings, pos)); });
    return out;
  }

  function bestPosition(ratings) {
    var best = null;
    var bestRaw = -1;
    POSITIONS.forEach(function (pos) {
      var raw = rawAt(ratings, pos);
      if (raw > bestRaw) { bestRaw = raw; best = pos; }
    });
    return best;
  }

  /* a second one, for a player without a real career to go by: the best
     next-door position, if he's within two points of his overall there.
     null: only his own */
  function secondPosition(ratings, pos) {
    var own = POSITIONS.indexOf(pos || bestPosition(ratings));
    var at = [own - 1, own + 1].filter(function (i) { return POSITIONS[i]; }).map(function (i) { return { pos: POSITIONS[i], ovr: overall(ratings, POSITIONS[i]) }; })
      .sort(function (a, b) { return b.ovr - a.ovr; })[0];
    return overall(ratings, POSITIONS[own]) - at.ovr <= 2 ? at.pos : null;
  }

  /* overall(ratings) = best position; overall(ratings, 'C') = as a center */
  function overall(ratings, pos) {
    if (POSITIONS.indexOf(pos) === -1) { pos = bestPosition(ratings); }
    return curve(rawAt(ratings, pos));
  }
  /* the overall before it's rounded (and before the floor of 25): at one
     position, or at the best one */
  function exact(ratings, pos) { return unrounded(rawAt(ratings, pos || bestPosition(ratings))); }

  function groupAverage(ratings, groupKey) {
    var g = GROUPS.filter(function (x) { return x.key === groupKey; })[0];
    var sum = 0;
    g.items.forEach(function (a) { sum += get(ratings, a.key); });
    return Math.round(sum / g.items.length);
  }

  /* --- composites: one number for a whole skill area ---------------------- */

  var COMPOSITES = {
    spacing:       { label: 'Floor spacing', weights: { three: 3, spot_up: 3, off_screen: 1, deep_mid: 1 } },
    creation:      { label: 'Shot creation', weights: { iso: 3, pull_up: 2, handle: 2, first_step: 2, step_back: 1 } },
    playmaking:    { label: 'Playmaking', weights: { vision: 3, pass: 3, floor_general: 2, security: 1 } },
    rimPressure:   { label: 'Rim pressure', weights: { driving: 3, first_step: 2, layup: 2, drive_dunk: 1, euro: 1, accel: 1 } },
    interior:      { label: 'Interior scoring', weights: { post_moves: 3, post: 2, stand_dunk: 2, strength: 2, layup: 1 } },
    midrange:      { label: 'Mid-range', weights: { deep_mid: 2, close_mid: 2, pull_up: 1 } },
    perimeterD:    { label: 'Perimeter defense', weights: { poa: 3, wing: 3, speed: 1, accel: 1 } },
    interiorD:     { label: 'Interior defense', weights: { rim: 3, block: 2, help: 2, strength: 1 } },
    disruption:    { label: 'Turnover forcing', weights: { steal: 3, deflect: 3, poa: 1 } },
    rebounding:    { label: 'Rebounding', weights: { dreb: 3, oreb: 2, hustle: 2, vertical: 1, strength: 1 } },
    ballSecurity:  { label: 'Ball security', weights: { security: 3, handle: 1, shot_iq: 1 } },
    lobPass:       { label: 'Lob passing', weights: { lob_pass: 3, vision: 1, pass: 1 } },
    lobFinish:     { label: 'Lob finishing', weights: { lob_finish: 3, vertical: 2, stand_dunk: 1 } },
    transition:    { label: 'Transition', weights: { transition: 2, speed: 2, accel: 1, layup: 1 } },
    shotIq:        { label: 'Shot IQ', weights: { shot_iq: 1 } }
  };

  function composites(ratings) {
    var out = {};
    Object.keys(COMPOSITES).forEach(function (k) { out[k] = Math.round(blend(ratings, COMPOSITES[k].weights)); });
    return out;
  }

  /* --- archetypes: what the team AI shops for ----------------------------- */

  var ARCHETYPES = [
    { key: 'primary_creator', label: 'Primary shot creator', pos: ['PG', 'SG', 'SF'], weights: { iso: 3, pull_up: 3, step_back: 2, handle: 2, first_step: 2, shot_iq: 2, deep_mid: 1, three: 1, free_throw: 1 } },
    { key: 'scoring_guard', label: 'Ball-dominant scoring guard', pos: ['PG', 'SG'], weights: { iso: 3, handle: 3, pull_up: 2, driving: 2, first_step: 2, floater: 1, layup: 1 } },
    { key: 'floor_general', label: 'Floor general', pos: ['PG', 'SG', 'SF'], weights: { vision: 3, pass: 3, floor_general: 3, security: 2, handle: 2, screen_iq: 1, lob_pass: 1 } },
    { key: 'secondary_playmaker', label: 'Secondary playmaker', pos: ['PG', 'SG', 'SF', 'PF'], weights: { pass: 3, vision: 2, security: 2, shot_iq: 2, spot_up: 1, handle: 1, driving: 1 } },
    { key: 'movement_shooter', label: 'Movement shooter', pos: ['PG', 'SG', 'SF'], weights: { off_screen: 3, navigation: 3, three: 3, spot_up: 2, transition: 2, free_throw: 1, accel: 1 } },
    { key: 'spot_up_shooter', label: 'Spot-up shooter', pos: ['PG', 'SG', 'SF', 'PF'], weights: { spot_up: 3, three: 3, shot_iq: 2, free_throw: 1, transition: 1 } },
    { key: 'midrange_maker', label: 'Mid-range shot maker', pos: ['PG', 'SG', 'SF', 'PF'], weights: { deep_mid: 3, pull_up: 3, close_mid: 2, shot_iq: 2, step_back: 1 } },
    { key: 'slasher', label: 'Slasher', pos: ['PG', 'SG', 'SF'], weights: { driving: 3, first_step: 3, layup: 2, euro: 2, drive_dunk: 2, accel: 2, hop_step: 1, reverse: 1 } },
    { key: 'three_and_d', label: 'Versatile 3-and-D wing', pos: ['SG', 'SF', 'PF'], weights: { three: 3, wing: 3, spot_up: 2, poa: 2, help: 1, strength: 1, speed: 1 } },
    { key: 'perimeter_stopper', label: 'Perimeter stopper', pos: ['PG', 'SG', 'SF'], weights: { poa: 3, wing: 3, speed: 2, accel: 2, deflect: 1, steal: 1, strength: 1 } },
    { key: 'defensive_guard', label: 'Defensive guard', pos: ['PG', 'SG'], weights: { poa: 3, steal: 3, deflect: 3, speed: 2, hustle: 1, handle: 1 } },
    { key: 'stretch_def_center', label: 'Stretch defensive center', pos: ['PF', 'C'], weights: { three: 3, rim: 3, spot_up: 2, block: 2, help: 2, dreb: 1 } },
    { key: 'rim_protector', label: 'Rim protector', pos: ['PF', 'C'], weights: { rim: 3, block: 3, help: 2, vertical: 2, strength: 1, dreb: 1 } },
    { key: 'rim_runner', label: 'Lob-finishing rim runner', pos: ['PF', 'C'], weights: { lob_finish: 3, vertical: 3, stand_dunk: 2, screen_iq: 2, speed: 1, oreb: 1 } },
    { key: 'post_scorer', label: 'Post scorer', pos: ['SF', 'PF', 'C'], weights: { post_moves: 3, post: 3, strength: 2, hop_step: 1, close_mid: 1, free_throw: 1 } },
    { key: 'non_shooting_post', label: 'Non-shooting post scorer', pos: ['PF', 'C'], weights: { post_moves: 3, strength: 3, post: 2, stand_dunk: 2, oreb: 1, three: -2, spot_up: -1 } },
    { key: 'glass_cleaner', label: 'Glass cleaner', pos: ['SF', 'PF', 'C'], weights: { oreb: 3, dreb: 3, hustle: 2, strength: 2, vertical: 1 } },
    { key: 'interior_hub', label: 'Interior playmaking hub', pos: ['PF', 'C'], weights: { vision: 3, pass: 3, post_moves: 2, screen_iq: 2, strength: 1, security: 1 } }
  ];
  var ARCH_BY_KEY = {};
  ARCHETYPES.forEach(function (a) { ARCH_BY_KEY[a.key] = a; });

  /* archetypes that make sense at a position, best fit first:
     [{ key, label, score }] on the 25-99 scale. pos defaults to the
     player's best position; 'any' scores every archetype. */
  function archetypeScores(ratings, pos) {
    if (pos !== 'any' && POSITIONS.indexOf(pos) === -1) { pos = bestPosition(ratings); }
    return ARCHETYPES.filter(function (a) { return pos === 'any' || a.pos.indexOf(pos) !== -1; }).map(function (a) {
      return { key: a.key, label: a.label, score: Math.round(blend(ratings, a.weights)) };
    }).sort(function (x, y) { return y.score - x.score; });
  }

  function archetype(ratings, pos) { return archetypeScores(ratings, pos)[0]; }

  /* --- cards ------------------------------------------------------------------ */

  /* 0-74 basic · 75-79 bronze · 80-84 silver · 85-89 gold · 90-94 diamond · 95-98 pink · 99 galaxy */
  function tier(ovr) {
    if (ovr >= 99) { return 'galaxy'; }
    if (ovr >= 95) { return 'pink'; }
    if (ovr >= 90) { return 'diamond'; }
    if (ovr >= 85) { return 'gold'; }
    if (ovr >= 80) { return 'silver'; }
    if (ovr >= 75) { return 'bronze'; }
    return 'basic';
  }

  EGE.attributes = {
    min: MIN,
    max: MAX,
    positions: POSITIONS,
    positionNames: POSITION_NAMES,
    groups: GROUPS,
    list: LIST,
    byKey: BY_KEY,
    bands: BANDS,
    ladder: LADDER,
    compositeDefs: COMPOSITES,
    archetypeDefs: ARCHETYPES,
    archetypeByKey: ARCH_BY_KEY,
    curve: { shift: CURVE_SHIFT, knee: CURVE_KNEE, bend: CURVE_BEND, avgShare: RAW_AVG, topSkills: TOP_SKILLS },

    clamp: clampRating,
    band: band,
    level: level,
    blend: blend,
    raw: rawAt,
    rawParts: rawParts,
    overall: overall,
    exact: exact,
    overallByPosition: overallByPosition,
    bestPosition: bestPosition,
    secondPosition: secondPosition,
    groupAverage: groupAverage,
    composites: composites,
    archetypeScores: archetypeScores,
    archetype: archetype,
    tier: tier
  };
}());
