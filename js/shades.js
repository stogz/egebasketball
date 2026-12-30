/* ==========================================================================
   EGE '99: "Shades of...", the player a build resembles
   Compares what a player is good and bad AT, not how good he is: a
   high-school kid with a 40 who puts everything into threes is a shooter,
   like a 90 is. So each rating is measured against what's normal for a
   player that good, and two players are alike when they stand out in the
   same skills. Height counts too: the same skills at 6-1 and at 7-0 aren't
   the same player.

     var find = EGE.shades(players);     players: data.listNba()
     find(ratings, inches)               the closest three, best first:
        [{ name, about, nbaId, alike (0 to 1), both: ['Three-point', ...] }]
                                         none if the build has no shape yet

   Who's in it: the NBA's own players from 80 overall up (names you'd know),
   and the all-time greats in js/legends.js, each in his best season.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var A = EGE.attributes;
  var KEYS = A.list.map(function (a) { return a.key; });
  var FROM = 80;             /* the lowest overall in it */
  var INCH = 0.04;           /* what an inch of difference takes off */
  var FAME = 0.006;          /* what a point of overall adds: of two alike, the better player */

  function mean(list) { return list.reduce(function (s, n) { return s + n; }, 0) / list.length; }
  function inches(label) { var m = /^(\d)-(\d+)$/.exec(label || ''); return m ? m[1] * 12 + Number(m[2]) : null; }

  EGE.shades = function (players) {
    /* the usual player, and how far players tend to be from him at each skill */
    var usual = KEYS.map(function (k) { return mean(players.map(function (p) { return p.ratings[k]; })); });
    var level = mean(usual);
    function shape(ratings) {
      var up = (mean(KEYS.map(function (k) { return ratings[k]; })) - A.min) / (level - A.min);
      return KEYS.map(function (k, i) { return ratings[k] - (A.min + (usual[i] - A.min) * up); });
    }
    var shapes = players.map(function (p) { return shape(p.ratings); });
    var spread = KEYS.map(function (k, i) { return Math.sqrt(mean(shapes.map(function (s) { return s[i] * s[i]; }))) || 1; });
    function standout(ratings) { return shape(ratings).map(function (n, i) { return n / spread[i]; }); }
    function size(v) { return Math.sqrt(v.reduce(function (s, n) { return s + n * n; }, 0)); }

    var pool = players.filter(function (p) { return p.ovr >= FROM; }).map(function (p) {
      return { id: p.id, name: p.name, about: p.pos + ', ' + p.team, nbaId: p.nbaId, height: inches(p.height), ovr: p.ovr, ratings: p.ratings };
    }).concat(EGE.legends.map(function (l) {
      var r = {};
      KEYS.forEach(function (k, i) { r[k] = Number(l[6].substr(i * 2, 2)); });
      return { id: l[0], name: l[1], about: l[5] + ', all-time great, ' + EGE.timeline.seasonLabel(l[2]), nbaId: l[4], height: l[3], ovr: A.overall(r), ratings: r };
    }));
    pool.forEach(function (p) { p.v = standout(p.ratings); p.size = size(p.v); });

    return function (ratings, height) {
      var v = standout(ratings);
      var long = size(v);
      if (long < 0.01) { return []; }
      var seen = {};
      return pool.map(function (p) {
        var alike = v.reduce(function (s, n, i) { return s + n * p.v[i]; }, 0) / (long * p.size);
        var off = height && p.height ? Math.abs(height - p.height) * INCH : 0;
        return { p: p, alike: alike, score: alike - off + (p.ovr - FROM) * FAME };
      }).sort(function (a, b) { return b.score - a.score; }).filter(function (m) {
        /* a great who's still playing is in it twice */
        if (seen[m.p.id]) { return false; }
        seen[m.p.id] = true;
        return true;
      }).slice(0, 3).map(function (m) {
        var both = KEYS.map(function (k, i) { return { label: A.byKey[k].label, n: v[i] > 0 && m.p.v[i] > 0 ? v[i] * m.p.v[i] : 0 }; })
          .filter(function (x) { return x.n > 0; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 3);
        return { name: m.p.name, about: m.p.about, nbaId: m.p.nbaId, alike: Math.max(0, m.alike), both: both.map(function (x) { return x.label; }) };
      });
    };
  };
}());
