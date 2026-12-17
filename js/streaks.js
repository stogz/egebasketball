/* ==========================================================================
   EGE in the NBA: hot streaks
   Website.md: a momentary skill boost that lasts a set number of games;
   then the ratings go back to normal. "You can acquire them and use them
   at any time." Three forms: hot, flaming and blazing (blue fire).

   A STREAK is one skill (SKILLS) at one tier (TIERS). You light it and,
   from your next game, every rating of that skill goes up by the tier's
   boost for the tier's number of games. The spec's example (+5 three-point
   for six games) is a Hot three-point streak.
   - A skill is the one to four ratings that make it (a three-point streak
     raises Three-point, Spot-up and Off-screen together), because one
     rating on its own barely moves a game: a player is 45 ratings
     (tools/streak-check.js measures what each streak does).
   - In a game the boost rides on top of the level's ratings (js/game.js
     heat()): high-school games shift every rating up to the era and cap
     them at 99, and a streak on a skill that's already near the cap would
     otherwise be lost.
   - Two can burn at once, never two of the same skill. A streak ends with
     the season: the games it hasn't reached by then are lost.
   - The overall doesn't move. A streak is a hot run, not a better player,
     and games are graded against the overall, so a streak pays off in game
     grades (XP) and in the numbers Rep reads.
   - Athletics stay out (they only go up through training), and so does
     Pass vision (in the sim, more vision means more risky passes, so
     a vision streak would hurt). So do the mid-range ratings: in the sim
     they decide where a player's twos come from, not how many go in, so
     a mid-range streak would change nothing.
   - Where they come from: the high-school training camps (the next part),
     by each camp's Hot Streaks score out of five: haul().
   Every number is here; the pages and the data layer only read them.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var A = EGE.attributes;

  /* plus: added to each rating of the skill; games: how long it burns */
  var TIERS = {
    hot:     { key: 'hot', label: 'Hot', plus: 5, games: 6, blurb: 'A good run. The spec\'s example: +5 for six games.' },
    flaming: { key: 'flaming', label: 'Flaming', plus: 8, games: 8, blurb: 'Locked in: a bigger boost, for longer.' },
    blazing: { key: 'blazing', label: 'Blazing', plus: 12, games: 10, blurb: 'Blue fire: the biggest boost, for the longest.' }
  };
  var TIER_ORDER = ['hot', 'flaming', 'blazing'];

  /* watch: the box-score number to watch while it burns (tools/streak-check.js
     measures it: tp/fg/ft are percentage points, the rest per game) */
  var SKILLS = [
    { key: 'three', label: 'Three-point shooting', short: '3PT', attrs: ['three', 'spot_up', 'off_screen'], watch: 'tp' },
    { key: 'finishing', label: 'Finishing at the rim', short: 'RIM', attrs: ['layup', 'driving', 'drive_dunk', 'floater'], watch: 'fg' },
    { key: 'post', label: 'Post scoring', short: 'POST', attrs: ['post_moves', 'post', 'stand_dunk'], watch: 'pts' },
    { key: 'freethrow', label: 'Free throws', short: 'FT', attrs: ['free_throw'], watch: 'ft' },
    { key: 'playmaking', label: 'Playmaking', short: 'PASS', attrs: ['pass', 'floor_general', 'lob_pass'], watch: 'ast' },
    { key: 'handles', label: 'Ball handling', short: 'HANDLE', attrs: ['handle', 'security'], watch: 'tov' },
    { key: 'rebounding', label: 'Rebounding', short: 'REB', attrs: ['oreb', 'dreb', 'hustle'], watch: 'reb' },
    { key: 'rimprotect', label: 'Rim protection', short: 'BLOCK', attrs: ['block', 'rim', 'help'], watch: 'margin' },
    { key: 'lockdown', label: 'Lockdown defense', short: 'LOCK', attrs: ['poa', 'wing', 'steal', 'deflect'], watch: 'margin' }
  ];
  var WATCH = {
    tp: { label: '3P%', unit: ' pts', pct: true }, fg: { label: 'FG%', unit: ' pts', pct: true }, ft: { label: 'FT%', unit: ' pts', pct: true },
    pts: { label: 'Points', unit: ' a game' }, ast: { label: 'Assists', unit: ' a game' }, tov: { label: 'Turnovers', unit: ' a game' },
    reb: { label: 'Rebounds', unit: ' a game' }, margin: { label: 'Team\'s margin', unit: ' a game' }
  };
  /* what each streak did in the sim (tools/streak-check.js --measure, 500
     high-school games per position and tier, a good senior at overall 57
     at the positions that get the skill): stat is the change in its watch
     number, z the change in the game grade (1 = a whole grade band) */
  var MEASURED = {
    three: { hot: { stat: 1.8, z: 0.02 }, flaming: { stat: 3.1, z: 0.03 }, blazing: { stat: 4.9, z: 0.04 } },
    finishing: { hot: { stat: 1.7, z: 0.09 }, flaming: { stat: 2.4, z: 0.11 }, blazing: { stat: 4.1, z: 0.19 } },
    post: { hot: { stat: 0.6, z: 0.06 }, flaming: { stat: 1.1, z: 0.1 }, blazing: { stat: 1.7, z: 0.16 } },
    freethrow: { hot: { stat: 4.2, z: 0.04 }, flaming: { stat: 6.4, z: 0.07 }, blazing: { stat: 9.4, z: 0.1 } },
    playmaking: { hot: { stat: 0.3, z: 0.05 }, flaming: { stat: 0.4, z: 0.05 }, blazing: { stat: 0.5, z: 0.06 } },
    handles: { hot: { stat: -0.4, z: 0.14 }, flaming: { stat: -0.6, z: 0.22 }, blazing: { stat: -0.9, z: 0.34 } },
    rebounding: { hot: { stat: 0.4, z: 0.04 }, flaming: { stat: 0.6, z: 0.08 }, blazing: { stat: 1, z: 0.1 } },
    rimprotect: { hot: { stat: 0.5, z: 0.04 }, flaming: { stat: 0.8, z: 0.05 }, blazing: { stat: 1, z: 0.04 } },
    lockdown: { hot: { stat: 0.2, z: 0.02 }, flaming: { stat: 0.4, z: 0.01 }, blazing: { stat: 0.7, z: 0.04 } }
  };

  var SKILL = {};
  SKILLS.forEach(function (s) { SKILL[s.key] = s; });

  var MAX_LIT = 2;            /* burning at once */

  /* where streaks come from: a camp's Hot Streaks score (1-5) is how many
     you leave with; better camps for streaks also hand out more of the
     big ones */
  var HAUL = { blazing: [0.07, 0.03], flaming: [0.25, 0.03] }; /* odds: base + per point of score */

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  /* the boosts of some streaks: { rating: plus } */
  function boosts(list) {
    var out = {};
    (list || []).forEach(function (s) {
      var t = TIERS[s.tier];
      var sk = SKILL[s.skill];
      if (!t || !sk) { return; }
      sk.attrs.forEach(function (a) { out[a] = Math.max(out[a] || 0, t.plus); });
    });
    return out;
  }
  /* ratings with boosts on top, as the page shows them (never past 99; in
     a game the engine adds the boost on top of the level's ratings, past
     the cap: js/game.js heat()) */
  function apply(ratings, b) {
    var r = Object.assign({}, ratings);
    Object.keys(b || {}).forEach(function (k) { if (r[k] != null) { r[k] = clamp(r[k] + b[k], 25, 99); } });
    return r;
  }

  /* a lit streak: { skill, tier, year, level, from (game number), games } */
  function covers(lit, year, level, n) {
    return lit.year === year && lit.level === level && n >= lit.from && n < lit.from + lit.games;
  }
  function burningAt(litList, year, level, n) {
    return (litList || []).filter(function (l) { return covers(l, year, level, n); });
  }

  /* how much each skill is worth to a position: the average importance of
     its ratings there (js/attributes.js), squared, so camps hand you what
     your position uses; under 1 it never comes up */
  function weights(pos) {
    var out = {};
    SKILLS.forEach(function (s) {
      var m = s.attrs.reduce(function (sum, a) { return sum + A.byKey[a].weight[pos]; }, 0) / s.attrs.length;
      out[s.key] = m < 1 ? 0 : m * m;
    });
    return out;
  }
  function drawSkill(rnd, pos) {
    var w = weights(pos || 'SF');
    var keys = Object.keys(w);
    var total = keys.reduce(function (s, k) { return s + w[k]; }, 0);
    var x = rnd() * total;
    for (var i = 0; i < keys.length; i += 1) { x -= w[keys[i]]; if (x < 0 && w[keys[i]] > 0) { return keys[i]; } }
    return 'freethrow';
  }
  function tierOdds(score) {
    var s = clamp(score, 1, 5);
    var blazing = HAUL.blazing[0] + HAUL.blazing[1] * s;
    var flaming = HAUL.flaming[0] + HAUL.flaming[1] * s;
    return { hot: 1 - blazing - flaming, flaming: flaming, blazing: blazing };
  }
  function drawTier(rnd, score) {
    var o = tierOdds(score);
    var x = rnd();
    return x < o.blazing ? 'blazing' : (x < o.blazing + o.flaming ? 'flaming' : 'hot');
  }
  /* a camp's streaks: score (1-5) of them, never two the same */
  function haul(score, rnd, pos) {
    var n = clamp(Math.round(score), 0, 5);
    var out = [];
    var seen = {};
    for (var tries = 0; out.length < n && tries < 60; tries += 1) {
      var s = { skill: drawSkill(rnd, pos), tier: drawTier(rnd, score) };
      if (seen[s.skill + s.tier]) { continue; }
      seen[s.skill + s.tier] = true;
      out.push(s);
    }
    return out;
  }

  function label(s) { return TIERS[s.tier].label + ' ' + SKILL[s.skill].label.toLowerCase(); }
  function ratingNames(skill) {
    var names = SKILL[skill].attrs.map(function (a) { return A.byKey[a].label; });
    return names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
  }
  /* "+5 to Three-point, Spot-up and Off-screen for 6 games" */
  function text(s) {
    var t = TIERS[s.tier];
    return '+' + t.plus + ' to ' + ratingNames(s.skill) + ' for ' + t.games + ' games';
  }

  EGE.streaks = {
    tiers: TIERS,
    order: TIER_ORDER,
    skills: SKILLS,
    skill: SKILL,
    watch: WATCH,
    measured: MEASURED,
    MAX_LIT: MAX_LIT,
    boosts: boosts,
    apply: apply,
    covers: covers,
    burningAt: burningAt,
    weights: weights,
    drawSkill: drawSkill,
    tierOdds: tierOdds,
    haul: haul,
    label: label,
    text: text,
    ratingNames: ratingNames
  };
}());
