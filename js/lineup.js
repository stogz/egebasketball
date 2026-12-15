/* ==========================================================================
   EGE in the NBA: five players as a unit
   Sam's rule: teams act as units and their attributes play off each other.
   This file turns five players' ratings into
     - a unit profile (how the five play together), and
     - each player's context: what his teammates do for him or to him.
   The sim reads these as small multipliers on top of each player's own
   ratings. The numbers are starting points; the sim section tunes them.

   The four effects in Sam's spec:
     SPACING       Four poor floor spacers choke the paint. A player who
                   lives inside loses paint access; good shooters around
                   him open it up.
     PLAYMAKING    A dominant playmaker gets his shooters better looks, and
                   helps a low shot-IQ shooter the most.
     PERIMETER D   A group of poor perimeter defenders gives up more good
                   threes to a shooting team (see matchup()).
     LOBS          A lob-throwing guard plus a lob-finishing big unlocks
                   alley-oops.

   EGE.lineup.analyze([{ id, name, ratings }, ... five ]) -> {
     unit:    { spacing, creation, playmaking, rimPressure, interior, midrange,
                perimeterD, interiorD, disruption, rebounding, ballSecurity,
                transition, lobConnection },              all on the 25-99 scale
     players: [{ id, name, paintAccess, openLook, lobRate, spacingAround,
                 bestPasser, interiorReliance }],          multipliers are 1 = no effect
     notes:   [ 'plain-English lines for the biggest effects' ]
   }
   EGE.lineup.matchup(offense, defense) -> multipliers on shot quality by zone,
   turnovers and offensive rebounds when one unit has the ball against the other.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var A = EGE.attributes;

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function mean(xs) { return xs.reduce(function (s, v) { return s + v; }, 0) / xs.length; }
  function desc(xs) { return xs.slice().sort(function (a, b) { return b - a; }); }

  /* the offense runs through its best one or two players */
  function topHeavy(xs) {
    var s = desc(xs);
    var w = [0.5, 0.3, 0.2];
    var total = 0;
    var sum = 0;
    for (var i = 0; i < Math.min(3, s.length); i += 1) { sum += w[i] * s[i]; total += w[i]; }
    return sum / total;
  }

  /* a defense is only as good as its weak link on the perimeter */
  function weakLink(xs) { return 0.8 * mean(xs) + 0.2 * Math.min.apply(null, xs); }

  /* one anchor protects the rim for everyone */
  function anchor(xs) { return 0.6 * Math.max.apply(null, xs) + 0.4 * mean(xs); }

  function pct(n) { return (n > 0 ? '+' : '') + Math.round(n * 100) + '%'; }

  function analyze(five) {
    var rows = five.map(function (p) {
      return { id: p.id, name: p.name || p.id, c: A.composites(p.ratings) };
    });
    var col = function (k) { return rows.map(function (r) { return r.c[k]; }); };

    /* lob connection: the best lob thrower to the best finisher who isn't him */
    var lobConnection = A.min;
    rows.forEach(function (thrower) {
      rows.forEach(function (finisher) {
        if (thrower === finisher) { return; }
        lobConnection = Math.max(lobConnection, Math.sqrt(thrower.c.lobPass * finisher.c.lobFinish));
      });
    });

    var unit = {
      spacing: mean(col('spacing')),
      creation: topHeavy(col('creation')),
      playmaking: topHeavy(col('playmaking')),
      rimPressure: topHeavy(col('rimPressure')),
      interior: topHeavy(col('interior')),
      midrange: topHeavy(col('midrange')),
      perimeterD: weakLink(col('perimeterD')),
      interiorD: anchor(col('interiorD')),
      disruption: mean(col('disruption')),
      rebounding: mean(col('rebounding')),
      ballSecurity: mean(col('ballSecurity')),
      transition: mean(col('transition')),
      lobConnection: lobConnection
    };
    Object.keys(unit).forEach(function (k) { unit[k] = Math.round(unit[k]); });

    var notes = [];
    var players = rows.map(function (me) {
      var others = rows.filter(function (r) { return r !== me; });
      var c = me.c;

      /* SPACING: how much this player lives inside, and how open the paint is */
      var spacingAround = mean(others.map(function (r) { return r.c.spacing; }));
      var interiorReliance = clamp((Math.max(c.rimPressure, c.interior) - c.spacing) / 30, 0, 1);
      var paintAccess = 1 + clamp((spacingAround - 65) / 200 * (0.5 + interiorReliance), -0.15, 0.12);

      /* PLAYMAKING: the best passer next to him, more help for low shot IQ */
      var bestPasser = Math.max.apply(null, others.map(function (r) { return r.c.playmaking; }));
      var needsHelp = 1 + Math.max(0, 75 - c.shotIq) / 40;
      var openLook = 1 + clamp((bestPasser - 70) / 200 * needsHelp, -0.08, 0.15);

      /* LOBS: the best lob thrower next to him times his own lob finishing */
      var bestLob = Math.max.apply(null, others.map(function (r) { return r.c.lobPass; }));
      var lobRate = clamp((bestLob - 60) / 35, 0, 1) * clamp((c.lobFinish - 60) / 35, 0, 1);

      var livesInside = interiorReliance >= 0.6 && Math.max(c.rimPressure, c.interior) >= 75;
      if (paintAccess <= 0.95 && livesInside) {
        notes.push(me.name + ' loses paint access (' + pct(paintAccess - 1) + '): the other four space the floor at ' + Math.round(spacingAround) + '.');
      } else if (paintAccess >= 1.05) {
        notes.push(me.name + ' gets an open paint (' + pct(paintAccess - 1) + ') from shooters spacing at ' + Math.round(spacingAround) + '.');
      }
      if (openLook >= 1.08 && c.spacing >= 65) {
        notes.push(me.name + ' gets cleaner looks (' + pct(openLook - 1) + ') from a ' + Math.round(bestPasser) + ' playmaker.');
      }
      if (lobRate >= 0.35) {
        notes.push(me.name + ' has a lob connection (' + Math.round(lobRate * 100) + '% of full).');
      }

      return { id: me.id, name: me.name, composites: c, paintAccess: paintAccess, openLook: openLook, lobRate: lobRate,
        spacingAround: Math.round(spacingAround), bestPasser: Math.round(bestPasser), interiorReliance: interiorReliance };
    });

    if (unit.perimeterD < 60) { notes.push('Weak perimeter defense (' + unit.perimeterD + '): good shooting teams will get clean threes.'); }
    if (unit.interiorD < 60) { notes.push('No rim protection (' + unit.interiorD + '): drives and post-ups get easier.'); }
    if (unit.spacing < 55) { notes.push('Cramped floor (spacing ' + unit.spacing + '): defenses can pack the paint.'); }

    return { unit: unit, players: players, notes: notes };
  }

  /* offense vs defense, both from analyze(). 1 = even. */
  function matchup(off, def) {
    var o = off.unit;
    var d = def.unit;
    return {
      three: 1 + clamp((o.spacing - d.perimeterD) / 200, -0.12, 0.12),
      mid: 1 + clamp((o.midrange - (d.perimeterD + d.interiorD) / 2) / 250, -0.1, 0.1),
      rim: 1 + clamp(((o.rimPressure + o.interior) / 2 - d.interiorD) / 200, -0.12, 0.12),
      turnovers: 1 + clamp((d.disruption - o.ballSecurity) / 150, -0.2, 0.2),
      offRebounds: 1 + clamp((o.rebounding - d.rebounding) / 150, -0.2, 0.2),
      lobs: 1 + clamp((o.lobConnection - d.interiorD) / 200, -0.15, 0.15)
    };
  }

  EGE.lineup = { analyze: analyze, matchup: matchup };
}());
