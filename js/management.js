/* ==========================================================================
   EGE in the NBA: the front-office AI (Website.md, Management AI)

   MODES. Every team is in one of five modes, picked each offseason from how
   good it is, how old its core is and whether it has a young star:
     rebuilding   ethically tanking, trading for draft capital
     developing   found its future star, building around youth
     hopeful      playoff hopeful: wants help now and roster balance, still
                  prefers long-term assets
     contending   win now: proven players who fit
     declining    the core is running out of time: short contracts, one
                  more run while getting ready to rebuild

   FIVE THINGS A FRONT OFFICE WEIGHS in any player, each scored 0-100:
     ca         current ability (the overall, on a curve: stars are worth
                far more than starters)
     potential  where the player is headed over the next few seasons
     systemFit  how the player's strengths match the team's identity
                (style only: a great player can be a poor fit)
     needs      how much the player fills a hole in this roster
     value      the contract and the cost: what he's worth next to what
                he's paid, for how long (asset / acquisition value)

   Sam's weights come in two sets, one by mode (ca, team fit, potential,
   asset value) and one by venue (draft, trade, free agency). A player's
   score multiplies the two: weight = mode weight x venue weight, scaled to
   add up to 1. Team fit's mode weight applies to both system fit and
   roster needs. So a rebuilding team at the draft is 57% potential, and a
   contender in a trade is 39% current ability and 52% fit. Fit counts in
   proportion to talent (see fitCounted), so it decides between players of
   the same level but never makes an 82 worth more than a 93.

   NEEDS. A team knows which archetypes its system is missing: for each of
   the 18 archetypes it drops a typical player of that archetype into its
   rotation (at the spot he'd take) and measures how much better the unit
   matches what its identity asks for, against a plain player of the same
   overall. So it's about what the archetype adds, not about talent.

   This file decides; it never changes a roster. The sim (and for now
   tools/league-sim.js) carries out the draft, trades and signings, and
   tools/league-sim.js checks that 20 seasons of these decisions look like
   a real league.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var A = EGE.attributes;
  var I = EGE.identities;
  var X = EGE.economy;

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function mean(xs) { return xs.length ? xs.reduce(function (s, v) { return s + v; }, 0) / xs.length : 0; }
  function sigmoid(x) { return 1 / (1 + Math.exp(-x)); }

  /* --- modes (Sam's weights) ----------------------------------------------- */
  var MODES = [
    { key: 'rebuilding', label: 'Rebuilding', blurb: 'Tanking, ethically, and trading for draft capital.',
      weights: { ca: 0.15, tf: 0.15, p: 0.45, av: 0.25 }, years: { young: 4, prime: 2, old: 1 } },
    { key: 'developing', label: 'Developing', blurb: 'Found its future star and is building around youth.',
      weights: { ca: 0.25, tf: 0.25, p: 0.35, av: 0.15 }, years: { young: 5, prime: 3, old: 1 } },
    { key: 'hopeful', label: 'Playoff hopeful', blurb: 'Wants help now and a balanced roster, but still prefers long-term assets.',
      weights: { ca: 0.35, tf: 0.30, p: 0.20, av: 0.15 }, years: { young: 4, prime: 3, old: 2 } },
    { key: 'contending', label: 'Contending', blurb: 'Win now. Proven players who fit come first.',
      weights: { ca: 0.40, tf: 0.40, p: 0.05, av: 0.15 }, years: { young: 3, prime: 3, old: 2 } },
    { key: 'declining', label: 'Declining', blurb: 'The core is running out of time: short contracts, one more run while getting ready to rebuild.',
      weights: { ca: 0.20, tf: 0.15, p: 0.30, av: 0.35 }, years: { young: 3, prime: 2, old: 1 } }
  ];
  var MODE = {};
  MODES.forEach(function (m) { MODE[m.key] = m; });

  /* --- venues (Sam's weights) ---------------------------------------------- */
  var VENUES = [
    { key: 'draft', label: 'Drafting', weights: { ca: 0.15, potential: 0.35, systemFit: 0.15, needs: 0.15, value: 0.20 } },
    { key: 'trade', label: 'Trading', weights: { ca: 0.30, potential: 0.15, systemFit: 0.20, needs: 0.20, value: 0.15 } },
    { key: 'fa', label: 'Free agency', weights: { ca: 0.30, potential: 0.10, systemFit: 0.20, needs: 0.20, value: 0.20 } }
  ];
  var VENUE = {};
  VENUES.forEach(function (v) { VENUE[v.key] = v; });

  var FACTORS = [
    { key: 'ca', label: 'Current ability', mode: 'ca' },
    { key: 'potential', label: 'Potential', mode: 'p' },
    { key: 'systemFit', label: 'System fit', mode: 'tf' },
    { key: 'needs', label: 'Roster needs', mode: 'tf' },
    { key: 'value', label: 'Asset value', mode: 'av' }
  ];

  /* mode x venue, scaled to add up to 1 */
  function weights(modeKey, venueKey) {
    var m = MODE[modeKey].weights;
    var v = VENUE[venueKey].weights;
    var out = {};
    var total = 0;
    FACTORS.forEach(function (f) { out[f.key] = m[f.mode] * v[f.key]; total += out[f.key]; });
    FACTORS.forEach(function (f) { out[f.key] /= total; });
    return out;
  }

  /* --- current ability: the overall on a curve -------------------------------
     55: 0 · 70: 23 · 75: 35 · 80: 49 · 85: 65 · 90: 83 · 95+: 100 */
  function abilityScore(ovr) { return 100 * Math.pow(clamp((ovr - 55) / 40, 0, 1), 1.5); }

  /* --- potential: where a player is headed ----------------------------------
     League players carry a hidden ceiling. Without one (the six: their
     growth is up to how they spend XP), teams assume a typical path for the
     age. Growth closes part of the gap to the ceiling each season, fast at
     19, gone by 28; from 30 the overall slips, a point a year at first and
     faster after 33 (like the Currency section's aging). */
  var GROWTH_LEFT = { 18: 17, 19: 15, 20: 13, 21: 11, 22: 9, 23: 7, 24: 5, 25: 3.5, 26: 2, 27: 1 };
  function growthLeft(age) { return age < 18 ? 18 : (GROWTH_LEFT[age] || 0); }
  function growthRate(age) {
    if (age <= 20) { return 0.35; }
    if (age <= 22) { return 0.3; }
    if (age <= 24) { return 0.25; }
    if (age <= 26) { return 0.18; }
    return age === 27 ? 0.08 : 0;
  }
  function decline(age) { return age < 30 ? 0 : (age >= 36 ? 5.5 : [1, 1.5, 2, 3, 3.5, 4.5][age - 30]); }
  function ceilingOf(p) { return typeof p.ceiling === 'number' ? p.ceiling : p.ovr + growthLeft(p.age); }

  /* expected overall `years` seasons from now (no luck) */
  function project(p, years) {
    var o = p.ovr;
    var c = ceilingOf(p);
    for (var i = 0; i < years; i += 1) {
      var age = p.age + i;
      o += Math.max(0, c - o) * growthRate(age) - decline(age + 1);
    }
    return clamp(o, A.min, A.max);
  }

  /* the next six seasons: the best of them counts most, the next four too */
  function outlook(p) {
    var path = [];
    for (var y = 1; y <= 6; y += 1) { path.push(project(p, y)); }
    var peak = Math.max.apply(null, path);
    var soon = mean(path.slice(0, 4));
    return { path: path, peak: peak, soon: soon, score: 0.6 * abilityScore(peak) + 0.4 * abilityScore(soon) };
  }

  /* --- composites, cached on the player ------------------------------------- */
  function comp(p) {
    if (!p.c || p.cFor !== p.ratings) { p.c = A.composites(p.ratings); p.cFor = p.ratings; }
    return p.c;
  }

  /* --- system fit: style match, not talent ----------------------------------
     How far the composites this identity wants sit above or below the
     player's own average composite. A shooter fits a three-point team even
     as a 70; a post scorer doesn't, even as a 90. */
  function systemFit(p, identity) {
    var c = comp(p);
    var keys = Object.keys(c);
    var base = mean(keys.map(function (k) { return c[k]; }));
    var parts = [];
    I.categories.forEach(function (cat) {
      var wants = identity[cat.key].wants;
      if (Object.keys(wants).length) { parts.push(A.blend(c, wants) - base); }
    });
    return parts.length ? clamp(50 + 2.5 * mean(parts), 0, 100) : 50;
  }

  /* --- roster needs ------------------------------------------------------------ */

  /* every team needs defense, rebounding, creation and playmaking whatever
     it runs; the identity adds what it wants on top. Defense is half the
     game, so the defensive side is scaled up to 80% of the offensive side
     (the identity's categories are mostly offense). */
  var BASE_DEMAND = { spacing: 1, creation: 1.5, playmaking: 1.5, rimPressure: 0.5, perimeterD: 1.5, interiorD: 2,
    disruption: 0.5, rebounding: 1.5, ballSecurity: 0.5, shotIq: 0.5 };
  var DEFENSE = ['perimeterD', 'interiorD', 'disruption', 'rebounding'];
  var DEFENSE_SHARE = 0.8;
  /* past the level the identity asks for, more of a skill counts a fifth */
  var PAST_TARGET = 0.2;
  var MINUTES = [34, 34, 32, 30, 28, 22, 18, 14];

  /* the era moves the baseline under every identity: spacing counts more as
     the league takes more of its shots from three, post scoring counts less
     as the post-up fades (league shares from js/identities.js). In 1997-98
     spacing counts about three-quarters of its 2008 weight and a post
     scorer is still worth having; by 2016 spacing counts half again as
     much and the post is a third of what it was. */
  var POST_DEMAND = 1;
  function eraBase(year) {
    var d = Object.assign({}, BASE_DEMAND);
    if (!year) { return d; }
    d.spacing = BASE_DEMAND.spacing * I.era('three', year) / I.era('three', 2008);
    d.interior = POST_DEMAND * I.era('post', year) / I.era('post', 1997);
    return d;
  }

  function demand(identity) {
    var d = eraBase(identity.year);
    I.categories.forEach(function (cat) {
      var w = identity[cat.key].wants;
      Object.keys(w).forEach(function (k) { d[k] = (d[k] || 0) + w[k]; });
    });
    var off = 0;
    var def = 0;
    Object.keys(d).forEach(function (k) { if (DEFENSE.indexOf(k) !== -1) { def += d[k]; } else { off += d[k]; } });
    var scale = DEFENSE_SHARE * off / def;
    DEFENSE.forEach(function (k) { if (d[k]) { d[k] *= scale; } });
    return d;
  }
  function targetLevel(dem) { return 62 + 4 * Math.min(dem, 6); }

  function byOvr(a, b) { return b.ovr - a.ovr; }
  function rotation(roster) { return roster.slice().sort(byOvr).slice(0, 8); }

  function topThree(xs) {
    var s = xs.slice().sort(function (a, b) { return b - a; });
    return 0.5 * s[0] + 0.3 * (s[1] || s[0]) + 0.2 * (s[2] || s[1] || s[0]);
  }

  /* the rotation as one unit, the way js/lineup.js reads five players:
     spacing and most things by minutes, creation by the top three, perimeter
     D dragged down by the weakest starter, interior D led by one anchor */
  function unit(rot) {
    var w = MINUTES.slice(0, rot.length);
    var tw = w.reduce(function (s, v) { return s + v; }, 0);
    var cs = rot.map(comp);
    function wm(k) { return cs.reduce(function (s, c, i) { return s + w[i] * c[k]; }, 0) / tw; }
    function col(k) { return cs.map(function (c) { return c[k]; }); }
    var u = {};
    ['spacing', 'disruption', 'rebounding', 'ballSecurity', 'transition', 'shotIq'].forEach(function (k) { u[k] = wm(k); });
    ['creation', 'playmaking', 'rimPressure', 'interior', 'midrange', 'lobPass', 'lobFinish'].forEach(function (k) { u[k] = topThree(col(k)); });
    u.perimeterD = 0.8 * wm('perimeterD') + 0.2 * Math.min.apply(null, cs.slice(0, 5).map(function (c) { return c.perimeterD; }));
    u.interiorD = 0.6 * Math.max.apply(null, col('interiorD')) + 0.4 * wm('interiorD');
    return u;
  }

  function unitScore(rot, dem) {
    var u = unit(rot);
    var total = 0;
    var weight = 0;
    Object.keys(dem).forEach(function (k) {
      if (typeof u[k] !== 'number') { return; }
      var t = targetLevel(dem[k]);
      total += dem[k] * (Math.min(u[k], t) + PAST_TARGET * Math.max(0, u[k] - t));
      weight += dem[k];
    });
    return total / weight;
  }

  /* a typical player of an archetype (or a plain one: arch null) at a
     position and overall, for measuring what the archetype adds */
  var protoCache = {};
  function prototype(archKey, pos, ovr) {
    var key = (archKey || 'plain') + ':' + pos + ':' + ovr;
    if (protoCache[key]) { return protoCache[key]; }
    var r = {};
    A.list.forEach(function (a) {
      var w = a.weight[pos];
      r[a.key] = w === 3 ? 75 : (w === 2 ? 66 : (w === 1 ? 58 : 48));
    });
    var arch = archKey ? A.archetypeByKey[archKey] : null;
    if (arch) {
      Object.keys(arch.weights).forEach(function (k) {
        var w = arch.weights[k];
        r[k] = A.clamp(r[k] + (w > 0 ? 6 * w : 8 * w));
      });
    }
    for (var guard = 0; guard < 50; guard += 1) {
      var o = A.overall(r, pos);
      if (o === ovr) { break; }
      var step = o < ovr ? 1 : -1;
      A.list.forEach(function (a) { r[a.key] = A.clamp(r[a.key] + step); });
    }
    var p = { id: key, pos: pos, ovr: ovr, ratings: r, arch: archKey };
    protoCache[key] = p;
    return p;
  }

  /* what a player (or archetype prototype) adds to a rotation over a plain
     player of the same overall at the same spot. Returns the best spot. */
  function addsTo(rot, dem, makeCandidate, positions) {
    var best = null;
    rot.forEach(function (cur, j) {
      var pos = cur.pos || A.bestPosition(cur.ratings);
      if (positions.indexOf(pos) === -1) { return; }
      var cand = makeCandidate(pos);
      var plain = prototype(null, pos, cand.ovr);
      var withCand = rot.slice();
      var withPlain = rot.slice();
      withCand[j] = cand;
      withPlain[j] = plain;
      var gain = unitScore(withCand.sort(byOvr), dem) - unitScore(withPlain.sort(byOvr), dem);
      if (!best || gain > best.gain) { best = { gain: gain, replaces: cur }; }
    });
    return best || { gain: -2, replaces: null };
  }

  /* raw gain (weighted rating points) to a 0-100 need */
  function needScore(gain) { return 100 * sigmoid(2.4 * gain + 0.3); }

  /* team = { roster, identity }. Every archetype, most needed first:
     [{ key, label, score (0-100), gain, replaces }] */
  function needs(team) {
    var rot = rotation(team.roster);
    var dem = demand(team.identity);
    var quality = Math.round(mean(rot.map(function (p) { return p.ovr; })));
    return A.archetypeDefs.map(function (a) {
      var best = addsTo(rot, dem, function (pos) { return prototype(a.key, pos, quality); }, a.pos);
      return { key: a.key, label: a.label, score: Math.round(needScore(best.gain)), gain: best.gain, replaces: best.replaces };
    }).sort(function (x, y) { return y.gain - x.gain; });
  }

  /* how much this player fills this roster's holes, 0-100 (talent aside) */
  function needFit(p, team) {
    var rot = rotation(team.roster.filter(function (q) { return q.id !== p.id; }));
    if (!rot.length) { return 50; }
    var dem = demand(team.identity);
    var pos = p.pos || A.bestPosition(p.ratings);
    var positions = [pos];
    A.positions.forEach(function (q) { if (q !== pos && A.overall(p.ratings, q) >= p.ovr - 2) { positions.push(q); } });
    var best = addsTo(rot, dem, function () { return p; }, positions);
    return needScore(best.gain);
  }

  /* --- contracts and asset value ------------------------------------------------- */

  /* rookie scale by pick (1999 CBA, as a share of the cap): #1 ~8.8%,
     #10 ~4.2%, #29 ~2%; second-rounders get about the minimum */
  function rookieScale(pick, year) {
    var cap = X.salaryCap(year);
    if (pick > 30) { return Math.round(X.vetMinimum(year) * 0.75 * 100) / 100; }
    var share = 0.088 * (1 - 0.78 * Math.log(pick) / Math.log(30));
    return Math.round(cap * share * 100) / 100;
  }

  /* what the contract is worth to the team: projected market worth minus
     salary, each season left, as a share of the cap, plus team control of
     a young player after a rookie deal. 50 = paid exactly what he's worth. */
  function assetValue(p, year, contract) {
    var c = contract || p.contract || { aav: 0, years: 1 };
    var surplus = 0;
    for (var i = 0; i < Math.max(1, c.years); i += 1) {
      var o = i === 0 ? p.ovr : project(p, i);
      var worth = X.marketValue({ ovr: Math.round(o), age: p.age + i, year: year + i, yearsInLeague: (p.yearsInLeague || 0) + i });
      surplus += (worth - c.aav) / X.salaryCap(year + i);
    }
    if (c.rookie && p.age <= 25) { surplus += 0.15 * abilityScore(outlook(p).peak) / 100; }
    return clamp(50 + 120 * surplus, 0, 100);
  }

  /* --- one player through one team's eyes --------------------------------------
     opts: { year, mode (default the team's), contract (what it would cost),
             draftValue (0-100, for the draft: how far he's fallen),
             quick (skip roster needs, count them as 50: for a first pass
             over a long list) } */
  function evaluate(p, team, venueKey, opts) {
    opts = opts || {};
    var modeKey = opts.mode || team.mode || 'hopeful';
    var w = weights(modeKey, venueKey);
    var parts = {
      ca: abilityScore(p.ovr),
      potential: outlook(p).score,
      systemFit: systemFit(p, team.identity),
      needs: opts.quick ? 50 : needFit(p, team),
      value: typeof opts.draftValue === 'number' ? opts.draftValue : assetValue(p, opts.year, opts.contract)
    };
    var counted = fitCounted(parts, w);
    var score = 0;
    FACTORS.forEach(function (f) { score += w[f.key] * counted[f.key]; });
    return { score: score, parts: parts, counted: counted, weights: w, mode: modeKey, venue: venueKey };
  }

  /* fit counts in proportion to talent: a perfect fit who can't play
     doesn't help. System fit and roster needs (each 0-100, 50 = neutral)
     are counted as the player's talent (current ability and potential,
     mixed by this team's own weights) times 0.5 (the worst fit) to 1.5 (a
     perfect one). So a contender still won't swap a 93 for an 82 who fits
     better, but between two players of the same level, fit decides. */
  function fitCounted(parts, w) {
    var talent = (w.ca * parts.ca + w.potential * parts.potential) / (w.ca + w.potential);
    return { ca: parts.ca, potential: parts.potential, value: parts.value, talent: talent,
      systemFit: talent * (0.5 + parts.systemFit / 100), needs: talent * (0.5 + parts.needs / 100) };
  }

  /* --- team strength and mode ----------------------------------------------------- */

  /* minutes-weighted overall of the top eight */
  function strength(roster) {
    var rot = rotation(roster);
    var tw = 0;
    var sum = 0;
    rot.forEach(function (p, i) { sum += MINUTES[i] * p.ovr; tw += MINUTES[i]; });
    return tw ? sum / tw : 0;
  }
  /* expected wins from strength next to the league average: about 3.5 wins
     per point of strength */
  function expectedWins(str, leagueAvg) { return clamp(41 + 3.5 * (str - leagueAvg), 10, 70); }

  /* minutes-weighted age of the three best players */
  function coreAge(roster) {
    var top = roster.slice().sort(byOvr).slice(0, 3);
    return mean(top.map(function (p) { return p.age; }));
  }
  function rotationAge(roster) {
    var rot = rotation(roster);
    var tw = 0;
    var sum = 0;
    rot.forEach(function (p, i) { sum += MINUTES[i] * p.age; tw += MINUTES[i]; });
    return tw ? sum / tw : 27;
  }
  /* a future star: 24 or younger, headed for 86+ */
  function youngStar(roster) {
    return roster.filter(function (p) { return p.age <= 24 && outlook(p).peak >= 86; })
      .sort(function (a, b) { return outlook(b).peak - outlook(a).peak; })[0] || null;
  }

  /* MODE RULES, in order (wins = expected wins this season):
       declining   core age 30.5+ and 36+ wins: still good, getting old
       contending  49+ wins
       developing  a future star, under 46 wins, a young rotation (25.5 or less)
       hopeful     37+ wins
       developing  a future star
       rebuilding  everyone else
     A team stays in last season's mode while it's within 3 wins of the line,
     so modes don't flip every year. */
  var LINES = { contending: 49, hopeful: 37, declining: 36, developingMax: 46, oldCore: 30.5, youngRotation: 25.5, sticky: 3 };

  function modeFor(team, ctx) {
    var wins = ctx.wins;
    var age = coreAge(team.roster);
    var young = rotationAge(team.roster);
    var star = youngStar(team.roster);
    var prev = team.mode;
    var s = LINES.sticky;
    function hold(key, cond) { return prev === key && cond; }
    var why = { wins: Math.round(wins), coreAge: Math.round(age * 10) / 10, rotationAge: Math.round(young * 10) / 10, star: star };
    var key;
    if ((age >= LINES.oldCore && wins >= LINES.declining) || hold('declining', age >= LINES.oldCore - 1 && wins >= LINES.declining - s)) {
      key = 'declining';
    } else if (wins >= LINES.contending || hold('contending', wins >= LINES.contending - s)) {
      key = 'contending';
    } else if (star && ((wins < LINES.developingMax && young <= LINES.youngRotation) || hold('developing', wins < LINES.developingMax + s))) {
      key = 'developing';
    } else if (wins >= LINES.hopeful || hold('hopeful', wins >= LINES.hopeful - s)) {
      key = 'hopeful';
    } else if (star) {
      key = 'developing';
    } else {
      key = 'rebuilding';
    }
    why.key = key;
    why.text = modeReason(key, why);
    return why;
  }

  function modeReason(key, w) {
    var wins = 'About ' + w.wins + ' wins on paper';
    if (key === 'declining') { return 'Still about ' + w.wins + ' wins on paper, but the top three average ' + w.coreAge + ' years old.'; }
    if (key === 'contending') {
      return wins + (w.coreAge < 25 ? ' with a young core (' : ', and the top three are in their prime (') + w.coreAge + ' on average).';
    }
    if (key === 'developing') {
      return wins + ', built around ' + (w.star ? w.star.name + ' (' + w.star.age + ', headed for ' + Math.round(outlook(w.star).peak) + ')' : 'a young star') + '.';
    }
    if (key === 'hopeful') { return wins + ': in the playoff picture, not a favorite.'; }
    return wins + ' and no young star to build around.';
  }

  /* contract length a team offers by mode and the player's age */
  function preferredYears(modeKey, age) {
    var y = MODE[modeKey].years;
    return age <= 26 ? y.young : (age <= 30 ? y.prime : y.old);
  }

  /* --- draft ------------------------------------------------------------------------
     consensus: the league's board (a neutral hopeful team at the draft, no
     fit). draftValue: a prospect still there well past his consensus spot is
     a bargain (100), one taken well before it is a reach (0). */
  function consensusBoard(prospects, year) {
    return prospects.map(function (p) {
      var w = weights('hopeful', 'draft');
      var s = neutralScore(p, w, assetValue(p, year, { aav: rookieScale(15, year), years: 4, rookie: true }));
      return { player: p, score: s };
    }).sort(function (a, b) { return b.score - a.score; }).map(function (row, i) {
      row.rank = i + 1;
      return row;
    });
  }

  /* a score with fit and needs at neutral (50): for boards and picks */
  function neutralScore(p, w, value) {
    var parts = { ca: abilityScore(p.ovr), potential: outlook(p).score, systemFit: 50, needs: 50, value: value };
    var counted = fitCounted(parts, w);
    var s = 0;
    FACTORS.forEach(function (f) { s += w[f.key] * counted[f.key]; });
    return s;
  }

  function draftValue(pick, rank) { return clamp(50 + 6 * (pick - rank), 0, 100); }

  /* the team's board at its pick: [{ player, rank, eval }] best first */
  function draftBoard(team, consensus, pick, year) {
    return consensus.map(function (row) {
      var e = evaluate(row.player, team, 'draft', { year: year, draftValue: draftValue(pick, row.rank) });
      return { player: row.player, rank: row.rank, eval: e };
    }).sort(function (a, b) { return b.eval.score - a.eval.score; });
  }

  /* --- trades -------------------------------------------------------------------------
     A player's trade value to a team: his trade score above a replacement
     level (20, about a 65), on a curve, so one star is worth more than two
     starters. */
  var REPLACEMENT = 20;
  function tradeWorth(score) { return Math.pow(Math.max(0, score - REPLACEMENT), 1.6) / 10; }
  function tradeValue(p, team, year, mode) {
    return tradeWorth(evaluate(p, team, 'trade', { year: year, mode: mode }).score);
  }

  /* a future first-round pick as an asset: a typical prospect for that slot
     (from js/league.js), valued at the draft by this team */
  function pickValue(slot, team, year, mode) {
    var p = { id: 'pick', age: 20, ovr: Math.round(72 - 0.3 * slot), ceiling: Math.round(90 - 0.55 * slot), yearsInLeague: 0,
      ratings: null };
    var w = weights(mode || team.mode || 'hopeful', 'draft');
    var s = neutralScore(p, w, assetValue(p, year, { aav: rookieScale(slot, year), years: 4, rookie: true }));
    /* a pick is a year away and could land anywhere: count it at 75% */
    return 0.75 * Math.pow(Math.max(0, s - REPLACEMENT), 1.6) / 10;
  }

  /* gives/gets: { players: [], picks: [{ slot }] }. Positive = the team
     comes out ahead by its own weights. */
  function tradeDelta(team, gives, gets, year) {
    var after = { roster: team.roster.filter(function (p) { return gives.players.indexOf(p) === -1; }), identity: team.identity, mode: team.mode };
    function sum(side, t) {
      return side.players.reduce(function (s, p) { return s + tradeValue(p, t, year); }, 0) +
        (side.picks || []).reduce(function (s, k) { return s + pickValue(k.slot, team, year); }, 0);
    }
    return sum(gets, after) - sum(gives, team);
  }

  /* who a team should go after in a trade: players who'd make its rotation
     (better than its 6th man, by its own weights) and whom it values more
     than their own team does, because the two are in different modes or
     he fills a hole here. That gap is what makes a trade work for both.
     opts: { count (5), skip(player, owner) }
     [{ player, team (owner), eval (to this team), theirs (owner's score),
        gain (trade value here minus there) }] best first */
  function tradeTargets(team, league, year, opts) {
    opts = opts || {};
    var quick = function (p, t) { return evaluate(p, t, 'trade', { year: year, quick: true }).score; };
    var own = team.roster.map(function (p) { return quick(p, team); }).sort(function (a, b) { return b - a; });
    var line = own[5] || 0;
    var pool = [];
    league.forEach(function (other) {
      if (other.id === team.id) { return; }
      other.roster.forEach(function (p) {
        if (opts.skip && opts.skip(p, other)) { return; }
        var mine = quick(p, team);
        if (mine < line) { return; }
        pool.push({ player: p, team: other, gap: mine - quick(p, other) });
      });
    });
    return pool.sort(function (a, b) { return b.gap - a.gap; }).slice(0, 8).map(function (x) {
      x.eval = evaluate(x.player, team, 'trade', { year: year });
      x.theirs = evaluate(x.player, x.team, 'trade', { year: year }).score;
      x.gain = tradeWorth(x.eval.score) - tradeWorth(x.theirs);
      return x;
    }).filter(function (x) { return x.gain > 0; })
      .sort(function (a, b) { return b.gain - a.gain; }).slice(0, opts.count || 5);
  }

  /* --- Sam's example (Website.md) ---------------------------------------------------
     A contender that runs high-volume threes, heliocentric, slow, switch-
     heavy and five-out, with an elite primary creator, a strong perimeter
     defender and a secondary playmaker, but weak interior defense and
     little defensive versatility. Sam's ranking of what it should go after
     is in `sam`; needs(example().team) is what the engine says. */
  function example() {
    function player(id, name, arch, pos, ovr, change) {
      var r = Object.assign({}, prototype(arch, pos, ovr).ratings);
      Object.keys(change || {}).forEach(function (k) { r[k] = A.clamp(r[k] + change[k]); });
      return { id: 'ex-' + id, name: name, age: 27, ratings: r, ovr: A.overall(r), pos: A.bestPosition(r), arch: arch };
    }
    var soft = { rim: -12, block: -12, help: -10, poa: -10, wing: -10 };
    var roster = [
      player('creator', 'Elite primary creator', 'primary_creator', 'SG', 90, { poa: -8, wing: -8 }),
      player('stopper', 'Perimeter stopper', 'perimeter_stopper', 'SF', 82),
      player('second', 'Secondary playmaker', 'secondary_playmaker', 'PG', 80, { poa: -6 }),
      player('four', 'Stretch four, no defense', 'spot_up_shooter', 'PF', 75, soft),
      player('five', 'Post center, no defense', 'post_scorer', 'C', 75, soft),
      player('b1', 'Bench scorer', 'scoring_guard', 'PG', 72, soft),
      player('b2', 'Bench midrange', 'midrange_maker', 'SF', 71, soft),
      player('b3', 'Backup big', 'glass_cleaner', 'C', 70, { rim: -8, block: -8 })
    ];
    var identity = { offense: I.option.three_volume, playmaking: I.option.heliocentric, tempo: I.option.slow,
      defense: I.option.switch, spacing: I.option.five_out };
    return {
      team: { id: 'example', roster: roster, identity: identity, mode: 'contending' },
      sam: { stretch_def_center: 96, three_and_d: 91, defensive_guard: 78, movement_shooter: 65, scoring_guard: 38,
        non_shooting_post: 25 }
    };
  }

  EGE.management = {
    modes: MODES,
    mode: MODE,
    venues: VENUES,
    venue: VENUE,
    factors: FACTORS,
    weights: weights,
    abilityScore: abilityScore,
    growthLeft: growthLeft,
    ceilingOf: ceilingOf,
    project: project,
    outlook: outlook,
    systemFit: systemFit,
    demand: demand,
    targetLevel: targetLevel,
    rotation: rotation,
    unit: unit,
    needs: needs,
    needFit: needFit,
    needScore: needScore,
    prototype: prototype,
    rookieScale: rookieScale,
    assetValue: assetValue,
    evaluate: evaluate,
    fitCounted: fitCounted,
    strength: strength,
    expectedWins: expectedWins,
    coreAge: coreAge,
    rotationAge: rotationAge,
    youngStar: youngStar,
    lines: LINES,
    modeFor: modeFor,
    preferredYears: preferredYears,
    consensusBoard: consensusBoard,
    draftValue: draftValue,
    draftBoard: draftBoard,
    tradeWorth: tradeWorth,
    tradeValue: tradeValue,
    pickValue: pickValue,
    tradeDelta: tradeDelta,
    tradeTargets: tradeTargets,
    example: example
  };
}());
