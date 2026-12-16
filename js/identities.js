/* ==========================================================================
   EGE in the NBA: team identities
   Sam's spec: a team's structure is five philosophies. Offense, playmaking,
   tempo, defense, and spacing/lineup. Identities drive the team's
   tendencies in the sim and what kind of players its front office targets.

   ERA. The league starts in 1997-98, so the AI prefers that era's schemes:
   almost nobody runs a high-volume three-point offense at first, and
   shooting offenses only ramp up as the league gets toward 2010. Each option
   has an era curve: points of [season, weight] joined by straight lines.
   Real rule changes are built in: zone defense is illegal until 2001-02,
   and hand-checking goes away in 2004-05 (physical defense drops off).

   PICKING. Each season every team keeps most of last season's identity
   (coaches and rosters carry over) and redraws the rest, weighted by
   era x front-office theme (4x for the theme's favourite options, which
   also stick around longer) x how well
   the option goes with what the team already runs (five-out goes with
   high-volume threes, not with interior dominance).

   SEEDED. The picks here come from a fixed seed so every visit shows the
   same league. Once the league is live, each season's identities are saved
   in the database when the season is created and never re-rolled.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var A = EGE.attributes;
  var F = EGE.franchises;

  var LEAGUE_SEED = 'ege-nba-league-1';
  var FLAT = [[1997, 1]];

  /* option: [key, label, era curve, what it wants in a player (composites), tendencies] */
  var CATEGORIES = [
    { key: 'offense', label: 'Offensive philosophy', short: 'OFFENSE', options: [
      ['three_volume', 'High-volume three-point shooting', [[1997, 0.02], [2004, 0.05], [2009, 0.35], [2013, 1], [2020, 1.6]],
        { spacing: 3, shotIq: 1 }, { three: 1.35, mid: 0.75 }],
      ['analytics', 'Analytical efficiency (rim, threes, free throws)', [[1997, 0], [2006, 0.02], [2010, 0.3], [2014, 1], [2020, 1.4]],
        { spacing: 2, rimPressure: 2, shotIq: 1 }, { three: 1.25, rim: 1.15, mid: 0.55 }],
      ['rim_pressure', 'Rim pressure', FLAT, { rimPressure: 3, transition: 1 }, { rim: 1.2, mid: 0.9 }],
      ['midrange', 'Mid-range shot-making', [[1997, 1.4], [2008, 1.1], [2015, 0.4], [2020, 0.25]],
        { midrange: 3, creation: 1 }, { mid: 1.3, three: 0.85 }],
      ['interior', 'Interior dominance', [[1997, 1.7], [2005, 1.3], [2012, 0.6], [2020, 0.3]],
        { interior: 3, rebounding: 1 }, { post: 1.6, rim: 1.1, three: 0.85 }],
      ['three_level', 'Three-level scoring', FLAT, { spacing: 1, midrange: 1, rimPressure: 1, creation: 1 }, {}],
      ['second_chance', 'Second-chance scoring', [[1997, 1], [2012, 0.7], [2020, 0.5]], { rebounding: 3 }, { crash: 1.4 }],
      ['mismatch', 'Mismatch exploitation', [[1997, 0.8]], { creation: 1, interior: 1, midrange: 1 }, { post: 1.15, iso: 1.15 }]
    ] },
    { key: 'playmaking', label: 'Playmaking philosophy', short: 'PLAYMAKING', options: [
      ['heliocentric', 'Heliocentric creation', [[1997, 0.8], [2020, 1.1]], { spacing: 2, creation: 1 }, { iso: 1.2, pnr: 1.2 }],
      ['dual_star', 'Dual-star creation', [[1997, 0.8]], { creation: 2, playmaking: 1 }, { iso: 1.1 }],
      ['distributed', 'Distributed playmaking', [[1997, 0.6], [2012, 0.9], [2020, 1.1]], { playmaking: 2, shotIq: 1 }, { iso: 0.8 }],
      ['motion', 'Motion offense', [[1997, 0.9]], { playmaking: 2, shotIq: 1, spacing: 1 }, { pnr: 0.8, iso: 0.7 }],
      ['isolation', 'Isolation-heavy', [[1997, 1.5], [2008, 1.1], [2015, 0.5], [2020, 0.4]], { creation: 3 }, { iso: 1.6, pnr: 0.8 }],
      ['pnr', 'Pick-and-roll-centric', [[1997, 0.8], [2004, 1.1], [2010, 1.5]], { playmaking: 1, creation: 1, lobFinish: 1, spacing: 1 }, { pnr: 1.6 }],
      ['interior_hub', 'Interior playmaking hub', [[1997, 1.2], [2010, 0.8], [2020, 0.6]], { interior: 1, playmaking: 1, spacing: 1 }, { post: 1.3 }],
      ['drive_kick', 'Drive-and-kick', [[1997, 0.5], [2006, 0.9], [2012, 1.3]], { rimPressure: 2, spacing: 2 }, { three: 1.1, rim: 1.1, mid: 0.85 }],
      ['set_play', 'Set-play execution', [[1997, 1.3], [2010, 0.9], [2020, 0.7]], { shotIq: 2, ballSecurity: 1, midrange: 1 }, { transition: 0.85 }],
      ['read_react', 'Read-and-react', [[1997, 0.3], [2010, 0.6], [2015, 1], [2020, 1.1]], { playmaking: 2, shotIq: 2 }, { transition: 1.1 }]
    ] },
    { key: 'tempo', label: 'Tempo', short: 'TEMPO', options: [
      ['very_slow', 'Very slow (methodical, possession-oriented)', [[1997, 1], [2005, 0.6], [2012, 0.3], [2020, 0.15]],
        { ballSecurity: 2, interior: 1 }, { pace: -5, transition: 0.7 }],
      ['slow', 'Slow (deliberate half-court execution)', [[1997, 1.6], [2005, 1.2], [2012, 0.8], [2020, 0.5]],
        { ballSecurity: 1, shotIq: 1 }, { pace: -2.5, transition: 0.85 }],
      ['balanced', 'Balanced (picks its spots in transition)', FLAT, {}, {}],
      ['fast', 'Fast (early offense, lots of transition)', [[1997, 0.4], [2004, 0.6], [2010, 1], [2020, 1.4]],
        { transition: 3 }, { pace: 3, transition: 1.25 }],
      ['quick', 'Quick (run and gun)', [[1997, 0.08], [2004, 0.2], [2010, 0.4], [2020, 0.6]],
        { transition: 3, spacing: 1 }, { pace: 6, transition: 1.5 }]
    ] },
    { key: 'defense', label: 'Defensive philosophy', short: 'DEFENSE', options: [
      ['switch', 'Switch-heavy', [[1997, 0.08], [2010, 0.3], [2015, 1.2], [2020, 1.5]], { perimeterD: 2, interiorD: 1 }, { switches: 2.5 }],
      ['rim_protection', 'Rim-protection focused', [[1997, 1.2]], { interiorD: 3 }, { packPaint: 1.2 }],
      ['perimeter_lockdown', 'Perimeter lockdown', FLAT, { perimeterD: 3 }, { packPaint: 0.85 }],
      ['turnovers', 'Aggressive turnover generation', [[1997, 0.8]], { disruption: 3 }, { gambles: 1.5 }],
      ['physical', 'Physical containment', [[1997, 1.7], [2003, 1.6], [2004, 0.8], [2012, 0.5], [2020, 0.4]],
        { perimeterD: 1, interiorD: 1, rebounding: 1 }, { fouls: 1.2 }],
      ['help_recover', 'Help-and-recover', FLAT, { interiorD: 1, perimeterD: 1, disruption: 1 }, { packPaint: 1.1 }],
      ['paint', 'Paint protection', [[1997, 1.4], [2010, 1], [2020, 0.7]], { interiorD: 2, rebounding: 1 }, { packPaint: 1.35 }],
      ['three_suppress', 'Three-point suppression', [[1997, 0.1], [2008, 0.4], [2014, 1], [2020, 1.2]], { perimeterD: 3 }, { packPaint: 0.8 }],
      ['zone', 'Zone-oriented', [[1997, 0], [2000, 0], [2001, 0.35]], { interiorD: 1, disruption: 1 }, { zone: 1 }],
      ['matchup', 'Matchup-adaptive', [[1997, 0.6], [2020, 1]], { perimeterD: 1, interiorD: 1 }, { switches: 1.3 }]
    ] },
    { key: 'spacing', label: 'Spacing and lineup philosophy', short: 'SPACING', options: [
      ['five_out', 'Five-out', [[1997, 0], [2008, 0.02], [2013, 0.4], [2016, 1], [2020, 1.4]], { spacing: 3 }, { three: 1.15, post: 0.6 }],
      ['four_out', 'Four-out, one-in', [[1997, 0.25], [2004, 0.7], [2010, 1.3]], { spacing: 2 }, { three: 1.08 }],
      ['two_big', 'Traditional two-big', [[1997, 2.2], [2005, 1.6], [2012, 0.8], [2020, 0.3]],
        { interior: 1, rebounding: 1, interiorD: 1 }, { post: 1.2, crash: 1.2, three: 0.85 }],
      ['small_ball', 'Small-ball', [[1997, 0.1], [2005, 0.4], [2012, 0.8], [2020, 1.1]],
        { spacing: 1, perimeterD: 1, transition: 1 }, { pace: 1, three: 1.1, crash: 0.8 }],
      ['positionless', 'Positionless', [[1997, 0.05], [2010, 0.2], [2016, 0.8], [2020, 1]],
        { perimeterD: 1, playmaking: 1, spacing: 1 }, { switches: 1.4 }],
      ['vertical', 'Vertical spacing', [[1997, 0.5], [2010, 0.9], [2020, 1]], { lobFinish: 2, interiorD: 1 }, { rim: 1.1 }],
      ['inside_out', 'Inside-out', [[1997, 1.8], [2008, 1.2], [2015, 0.6], [2020, 0.5]], { interior: 2, spacing: 1 }, { post: 1.3 }],
      ['adaptive', 'Personnel-adaptive', FLAT, {}, {}]
    ] }
  ];

  /* how well two options go together: multiplies the later pick's weight */
  var GOES_WITH = {
    three_volume: { five_out: 2.5, four_out: 2, drive_kick: 1.8, two_big: 0.4, inside_out: 0.5, interior_hub: 0.6 },
    analytics: { five_out: 2, four_out: 2, drive_kick: 1.6, pnr: 1.4, isolation: 0.6 },
    interior: { two_big: 2, inside_out: 2, interior_hub: 1.6, five_out: 0.1, small_ball: 0.4, slow: 1.4 },
    rim_pressure: { drive_kick: 1.5, vertical: 1.4, fast: 1.3 },
    midrange: { isolation: 1.4, set_play: 1.3, five_out: 0.5 },
    second_chance: { two_big: 1.8, physical: 1.4, small_ball: 0.4 },
    mismatch: { positionless: 1.6, isolation: 1.3 },
    heliocentric: { four_out: 1.3, five_out: 1.3 },
    pnr: { vertical: 1.6, four_out: 1.3 },
    interior_hub: { inside_out: 1.6, two_big: 1.4 },
    motion: { distributed: 1.4 },
    very_slow: { two_big: 1.5, inside_out: 1.4, turnovers: 0.6 },
    slow: { two_big: 1.2 },
    fast: { small_ball: 1.5, turnovers: 1.3 },
    quick: { small_ball: 2, four_out: 1.3, two_big: 0.5 },
    switch: { positionless: 2, small_ball: 1.5, two_big: 0.5 },
    rim_protection: { two_big: 1.4, vertical: 1.4 },
    turnovers: { small_ball: 1.3 }
  };

  var OPTION = {};
  CATEGORIES.forEach(function (cat) {
    cat.options = cat.options.map(function (o) {
      var opt = { key: o[0], label: o[1], era: o[2], wants: o[3], tendencies: o[4], category: cat.key };
      OPTION[opt.key] = opt;
      return opt;
    });
  });

  /* era weight of an option in a season */
  function eraWeight(opt, year) {
    var pts = opt.era;
    if (year <= pts[0][0]) { return pts[0][1]; }
    for (var i = 1; i < pts.length; i += 1) {
      if (year <= pts[i][0]) {
        var a = pts[i - 1];
        var b = pts[i];
        return a[1] + (b[1] - a[1]) * (year - a[0]) / (b[0] - a[0]);
      }
    }
    return pts[pts.length - 1][1];
  }

  function fit(optKey, chosen) {
    var m = 1;
    chosen.forEach(function (c) {
      if (GOES_WITH[c] && GOES_WITH[c][optKey]) { m *= GOES_WITH[c][optKey]; }
      if (GOES_WITH[optKey] && GOES_WITH[optKey][c]) { m *= GOES_WITH[optKey][c]; }
    });
    return m;
  }

  function weightsFor(cat, year, theme, chosen) {
    return cat.options.map(function (o) {
      var w = eraWeight(o, year);
      if (theme.boosts.indexOf(o.key) !== -1) { w *= THEME_PULL; }
      return w * fit(o.key, chosen);
    });
  }

  function draw(options, weights, rnd) {
    var total = weights.reduce(function (s, w) { return s + w; }, 0);
    var roll = rnd() * total;
    for (var i = 0; i < options.length; i += 1) {
      roll -= weights[i];
      if (roll < 0 && weights[i] > 0) { return options[i]; }
    }
    return options[weights.indexOf(Math.max.apply(null, weights))];
  }

  /* KEEP: chance a philosophy carries over to next season, scaled down when
     the league is moving away from it. A front office holds on to its
     theme's favourites longer. */
  var KEEP = 0.72;
  var KEEP_THEME = 0.88;
  var THEME_PULL = 4;
  var cache = {};

  /* { offense: option, playmaking, tempo, defense, spacing } for one franchise */
  function identity(franchiseId, year) {
    var f = F.byId[franchiseId];
    if (!f || year < f.since) { return null; }
    var key = franchiseId + ':' + year;
    if (cache[key]) { return cache[key]; }
    var prev = year > f.since ? identity(franchiseId, year - 1) : null;
    var rnd = EGE.rng(LEAGUE_SEED + ':' + key);
    var chosen = [];
    var out = {};
    CATEGORIES.forEach(function (cat) {
      var pick = null;
      if (prev) {
        var old = prev[cat.key];
        var now = eraWeight(old, year);
        var before = eraWeight(old, year - 1);
        var base = f.theme.boosts.indexOf(old.key) !== -1 ? KEEP_THEME : KEEP;
        var keep = before > 0 ? base * Math.min(1, now / before) : 0;
        if (rnd() < keep) { pick = old; }
      }
      if (!pick) { pick = draw(cat.options, weightsFor(cat, year, f.theme, chosen), rnd); }
      out[cat.key] = pick;
      chosen.push(pick.key);
    });
    /* the season, for whatever reads the era off an identity (not a category) */
    Object.defineProperty(out, 'year', { value: year, enumerable: false });
    cache[key] = out;
    return out;
  }

  /* every franchise playing that season, with its name and identity */
  function league(year) {
    return F.forSeason(year).map(function (t) {
      t.identity = identity(t.id, year);
      return t;
    });
  }

  /* --- tendencies: what the sim does with an identity ------------------------
     Era baselines are rough league averages: possessions per 48, share of
     shots from three / at the rim / mid-range, and how often a possession is
     a post-up, isolation, pick-and-roll or transition chance. */
  var ERA = {
    pace: [[1997, 90.3], [2004, 90.9], [2008, 92.4], [2012, 91.3], [2016, 96.4], [2020, 100.3]],
    three: [[1997, 0.16], [2004, 0.19], [2008, 0.22], [2012, 0.24], [2016, 0.32], [2020, 0.38]],
    rim: [[1997, 0.3], [2020, 0.34]],
    post: [[1997, 0.14], [2008, 0.1], [2020, 0.05]],
    iso: [[1997, 0.12], [2008, 0.1], [2020, 0.07]],
    pnr: [[1997, 0.12], [2008, 0.18], [2020, 0.25]],
    transition: [[1997, 0.12], [2020, 0.15]],
    switches: [[1997, 0.05], [2012, 0.12], [2020, 0.35]]
  };
  function era(curve, year) { return eraWeight({ era: curve }, year); }

  function tendencies(id, year) {
    var t = {
      pace: era(ERA.pace, year),
      three: era(ERA.three, year),
      rim: era(ERA.rim, year),
      post: era(ERA.post, year),
      iso: era(ERA.iso, year),
      pnr: era(ERA.pnr, year),
      transition: era(ERA.transition, year),
      switches: era(ERA.switches, year),
      crash: 1, packPaint: 1, gambles: 1, fouls: 1, zone: 0
    };
    t.mid = 1 - t.three - t.rim;
    CATEGORIES.forEach(function (cat) {
      var mods = id[cat.key].tendencies;
      Object.keys(mods).forEach(function (k) {
        if (k === 'pace') { t.pace += mods.pace; } else if (k === 'zone') { t.zone = 0.3; } else { t[k] *= mods[k]; }
      });
    });
    /* the shot mix still has to add up to every shot */
    var shots = t.three + t.rim + t.mid;
    t.three /= shots;
    t.rim /= shots;
    t.mid /= shots;
    t.switches = Math.min(t.switches, 0.8);
    return t;
  }

  /* --- system fit: how well a player suits an identity (25-99) -------------- */
  function systemFit(ratings, id) {
    var c = A.composites(ratings);
    var parts = [];
    CATEGORIES.forEach(function (cat) {
      var wants = id[cat.key].wants;
      if (Object.keys(wants).length) { parts.push(A.blend(c, wants)); }
    });
    if (!parts.length) { return A.overall(ratings); }
    return Math.round(parts.reduce(function (s, v) { return s + v; }, 0) / parts.length);
  }

  EGE.identities = {
    categories: CATEGORIES,
    option: OPTION,
    eraWeight: eraWeight,
    identity: identity,
    league: league,
    tendencies: tendencies,
    /* the league-wide baseline for a season: I.era('three', 1997) = 0.16 */
    era: function (key, year) { return era(ERA[key], year); },
    systemFit: systemFit,
    seasons: { first: 1997, last: 2019 }
  };
}());
