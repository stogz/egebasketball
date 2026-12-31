/* ==========================================================================
   EGE '99: DEMO careers, so the Stats tab has something to show
   Every number is made up: two years of high school, college and ten in the
   NBA for each of the six, played out a game at a time. The same every time.

   It's temporary, and only js/pages/me-stats.js looks at it. To be rid of it,
   delete this file and its line in index.html: the tab goes back to the games
   that were really played.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var FIRST = 1995;

  /* at his best, a game: twos and threes tried and what goes in, free throws,
     and the rest. college (js/schools.js) and nba, his teams (js/franchises.js):
     how many years at each */
  var CAREERS = {
    stogsdill: { pos: 'C', college: ['missouri', 2], nba: [['gsw', 4], ['chi', 6]], best: { min: 37, fga2: 15.5, two: .57, fga3: .4, three: .24, fta: 7.1, ft: .72, reb: 12.6, ast: 2.7, stl: .8, blk: 2.7, tov: 2.4 } },
    stewart: { pos: 'PG', college: ['ucla', 2], nba: [['sac', 7], ['lal', 3]], best: { min: 39, fga2: 14.6, two: .51, fga3: 5.6, three: .38, fta: 7.4, ft: .85, reb: 5.2, ast: 8.4, stl: 1.9, blk: .4, tov: 3.2 } },
    parr: { pos: 'SG', college: ['wakeforest', 2], nba: [['tor', 5], ['orl', 5]], best: { min: 38, fga2: 14.2, two: .5, fga3: 6.2, three: .39, fta: 5.8, ft: .83, reb: 6.1, ast: 5.4, stl: 1.5, blk: .6, tov: 2.6 } },
    clark: { pos: 'SG', college: ['stanford', 3], nba: [['mil', 3], ['okc', 6]], best: { min: 36, fga2: 9.1, two: .49, fga3: 8.3, three: .42, fta: 3.6, ft: .9, reb: 3.6, ast: 4.8, stl: 1.3, blk: .2, tov: 1.9 } },
    hatch: { pos: 'PF', college: ['washington', 2], nba: [['por', 10]], best: { min: 36, fga2: 13.4, two: .54, fga3: .6, three: .29, fta: 5.6, ft: .74, reb: 11.4, ast: 2.4, stl: .9, blk: 2.1, tov: 2.1 } },
    vitel: { pos: 'SF', college: ['illinois', 2], nba: [['ind', 2], ['bos', 8]], best: { min: 38, fga2: 13.1, two: .51, fga3: 4.6, three: .37, fta: 5.9, ft: .81, reb: 7.2, ast: 4.1, stl: 1.7, blk: .7, tov: 2.5 } }
  };
  /* how much of that he does, season by season */
  var HS = [.8, 1];
  var COLLEGE = [.72, .88, .96];
  var NBA = [.62, .76, .88, .97, 1, 1, 1, .97, .92, .84];

  EGE.demoStats = function (id) {
    var c = CAREERS[id];
    var born = EGE.sample.players.filter(function (p) { return p.id === id; })[0].born;
    var rnd = EGE.rng('demo-stats:' + id);
    var bell = function () { return Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd()); };
    var about = function (mean) { var n = 0; for (var p = Math.exp(-mean), s = p, u = rnd(); u > s && n < 60; s += p) { n += 1; p *= mean / n; } return n; };
    var made = function (n, chance) { var in_ = 0; for (var i = 0; i < n; i += 1) { if (rnd() < chance) { in_ += 1; } } return in_; };

    /* one game. team: how many points better his team is */
    function play(k, minutes, starter, team, score) {
      var min = Math.max(8, Math.min(48, minutes + bell() * 4));
      var part = k * min / c.best.min;
      var hot = Math.max(.35, 1 + bell() * .22);
      var fga3 = about(c.best.fga3 * part * hot);
      var tpm = made(fga3, c.best.three);
      var fga2 = about(c.best.fga2 * part * hot);
      var fgm2 = made(fga2, c.best.two);
      var fta = about(c.best.fta * part * hot);
      var ftm = made(fta, c.best.ft);
      var reb = about(c.best.reb * part);
      var by = Math.round(team + bell() * 11) || (rnd() < .5 ? -2 : 2);
      var us = Math.round(score + bell() * 7 + by / 2);
      return { won: by > 0, us: us, them: us - by,
        box: { sec: Math.round(min * 60), starter: starter, pts: 2 * fgm2 + 3 * tpm + ftm, fgm: fgm2 + tpm, fga: fga2 + fga3, tpm: tpm, tpa: fga3, ftm: ftm, fta: fta,
          oreb: Math.round(reb * .25), dreb: reb - Math.round(reb * .25), ast: about(c.best.ast * part), stl: about(c.best.stl * part), blk: about(c.best.blk * part),
          tov: about(c.best.tov * part), pm: Math.round(by * .75 + bell() * 5) } };
    }
    function games(n, k, minutes, starts, team, score) {
      var out = [];
      for (var i = 0; i < n; i += 1) { out.push(play(k, minutes, rnd() < starts, team, score)); }
      return out;
    }
    function total(list) { return EGE.data.tally(list.map(function (g) { return g.box; })); }

    var year = FIRST;
    var seasons = [];
    var last;
    function season(team, regular, playoffs) {
      seasons.push({ year: year, season: EGE.timeline.seasonLabel(year), age: year - born, team: team.abbr, teamName: team.full || team.name, pos: c.pos, reg: total(regular), po: playoffs ? total(playoffs) : null });
      last = regular;
      year += 1;
    }

    HS.forEach(function (k) { season(EGE.schools.highSchoolOf(id), games(16, k, 28, 1, 4, 60)); });
    COLLEGE.slice(0, c.college[1]).forEach(function (k, i) { season(EGE.schools.college[c.college[0]], games(28 + Math.floor(rnd() * 8), k, 29 + i * 2, i ? 1 : .7, 4, 73)); });
    var n = 0;
    c.nba.forEach(function (stay) {
      for (var i = 0; i < stay[1]; i += 1) {
        var team = EGE.franchises.forSeason(year).filter(function (t) { return t.id === stay[0]; })[0];
        var k = NBA[n];
        var hurt = rnd() < .2 ? 15 + Math.floor(rnd() * 25) : Math.floor(rnd() * 9);
        var good = k * 6 - 3.5 + bell() * 2;
        var minutes = c.best.min * (.6 + .4 * k);
        season(team, games(82 - hurt, k, minutes, n ? 1 : .55, good, 95), rnd() < .25 + good * .15 ? games(4 + Math.floor(rnd() * 18), k * 1.03, minutes + 2, 1, good / 2, 92) : null);
        n += 1;
      }
    });

    /* the last week of the last season */
    var end = seasons[seasons.length - 1];
    var others = EGE.franchises.forSeason(end.year).filter(function (t) { return t.abbr !== end.team; });
    var t = end.reg;
    var each = function (key) { return t[key] / t.gp; };
    return {
      seasons: seasons,
      games: last.slice(-3).map(function (g, i) {
        return { week: 24, opp: others[Math.floor(rnd() * others.length)].city, home: i % 2 === 0, result: g.won ? 'W' : 'L', score: g.us + '–' + g.them, box: g.box };
      }),
      stats: { gp: t.gp, min: each('sec') / 60, pts: each('pts'), reb: each('reb'), ast: each('ast'), stl: each('stl'), blk: each('blk'), fg: t.fgm / t.fga * 100, tp: t.tpa ? t.tpm / t.tpa * 100 : null }
    };
  };
}());
