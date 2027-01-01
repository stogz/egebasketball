/* ==========================================================================
   EGE '99: DEMO careers, so the Player Dashboard has something to show
   Every number is made up: two years of high school, college and ten in the
   NBA for each of the six, played out a game at a time. The same every time.
   It's March 12, 2009 in it, so the last season is still going, with games to
   come. There are boosters to put on those: they're pretend ones, nothing is
   saved and they're back when the page is loaded again.

   It's temporary, and only js/pages/me-home.js and me-stats.js look at it. To
   be rid of it, delete this file and its line in index.html: Home and Stats go
   back to the games that were really played.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var T = EGE.timeline;
  var FIRST = 1995;
  var TODAY = '2009-03-12';
  var LIMIT = 5;            /* boosters a season, like the real ones (js/config.js) */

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
  var SMALL = ['Sprained ankle', 'Sore knee', 'Back spasms', 'Strained hamstring', 'Bruised hip', 'Sprained wrist'];
  var BIG = ['Broken hand', 'Broken foot', 'Sprained knee'];

  /* the hot streaks he had this season: how good, and at what */
  var STREAKS = { C: ['post', 'rebounding'], PF: ['rimprotect', 'rebounding'], SF: ['lockdown', 'finishing'], SG: ['three', 'finishing'], PG: ['playmaking', 'three'] };
  var pockets = {};         /* id -> { have: { gold: 1 }, on: { '2009-03-14': 'gold' } }: what he did with the pretend boosters */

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
    /* n dates from one day to another, never two on the same one */
    function dates(from, to, n) {
      var step = T.daysBetween(from, to) / (n - 1);
      var out = [];
      for (var i = 0; i < n; i += 1) { out.push(T.iso(T.addDays(from, i === n - 1 ? T.daysBetween(from, to) : Math.floor(i * step + rnd() * Math.min(1, step - 1))))); }
      return out;
    }
    /* what kept him out of each of n games (null: he played). A long one is
       one injury, a few games are a few small ones */
    function injuries(n, missed) {
      var out = [];
      while (out.length < n) { out.push(null); }
      while (missed > 0) {
        var long = missed >= 15;
        var size = long ? missed : Math.min(missed, 1 + Math.floor(rnd() * 4));
        var at = Math.floor(rnd() * (n - size + 1));
        if (out.slice(at, at + size).some(Boolean)) { continue; }
        var what = long ? BIG[Math.floor(rnd() * BIG.length)] : SMALL[Math.floor(rnd() * SMALL.length)];
        for (var i = at; i < at + size; i += 1) { out[i] = what; }
        missed -= size;
      }
      return out;
    }
    /* a game for the log, as EGE.data.getGameLog() has them */
    function logged(date, home, foe, g, po, out) {
      return { date: date, home: home, opp: foe.abbr, oppName: foe.full || foe.name, won: g.won, us: g.us, them: g.them, po: po, box: out ? null : g.box, out: out };
    }
    /* foes: who they play, in order. missed: how many he's out for */
    function regular(days, foes, missed, k, minutes, starts, team, score) {
      var hurt = injuries(days.length, missed);
      return days.map(function (day, i) {
        return logged(day, (i + Math.floor(i / foes.length)) % 2 === 0, foes[i % foes.length], play(k, minutes, rnd() < starts, team, score), false, hurt[i]);
      });
    }
    /* series after series until they lose one or win it all */
    function playoffs(year, mine, k, minutes, team) {
      var out = [];
      var day = T.nba(year).playoffs.start;
      var left = shuffled(EGE.franchises.forSeason(year).filter(function (t) { return t.id !== mine.id; }));
      for (var round = 1; round <= 4; round += 1) {
        var foe = left.filter(function (t) { return (t.conf === mine.conf) === (round < 4); })[0];
        var need = round === 1 && year < 2003 ? 3 : 4;
        var top = rnd() < .5;
        var won = 0;
        var lost = 0;
        left.splice(left.indexOf(foe), 1);
        while (won < need && lost < need) {
          var g = play(k, minutes, true, team, 92);
          out.push(logged(T.iso(day), [1, 1, 0, 0, 1, 0, 1][won + lost] === (top ? 1 : 0), foe, g, true, null));
          won += g.won ? 1 : 0;
          lost += g.won ? 0 : 1;
          day = T.addDays(day, 2);
        }
        if (lost === need) { break; }
      }
      return out;
    }
    function shuffled(list) {
      return list.map(function (x) { return [rnd(), x]; }).sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; });
    }
    function total(games) { return EGE.data.tally(games.map(function (g) { return g.box; })); }

    var year = FIRST;
    var seasons = [];
    function season(team, log) {
      var po = log.filter(function (g) { return g.po; });
      seasons.push({ year: year, season: T.seasonLabel(year), age: year - born, team: team.abbr, teamName: team.full || team.name, pos: c.pos,
        reg: total(log.filter(function (g) { return !g.po; })), po: po.length ? total(po) : null, log: log });
      year += 1;
    }

    HS.forEach(function (k) {
      var school = EGE.schools.highSchoolOf(id);
      var days = school.opponents.map(function (o, i) { return T.iso(T.addDays(T.highSchool(year).opening, 7 * i)); });
      season(school, regular(days, school.opponents.map(function (o) { return { abbr: EGE.schools.codeFor(o), name: o }; }), 0, k, 28, 1, 4, 60));
    });
    COLLEGE.slice(0, c.college[1]).forEach(function (k, i) {
      var school = EGE.schools.college[c.college[0]];
      var cal = T.college(year);
      var league = EGE.schools.conferenceOf(school.id);
      var others = shuffled(EGE.schools.colleges.filter(function (o) { return o.conf !== school.conf; })).slice(0, 12);
      season(school, regular(dates(cal.opening, cal.selection, 28 + Math.floor(rnd() * 6)), others.concat(shuffled(league), shuffled(league)), Math.floor(rnd() * 3), k, 29 + i * 2, i ? 1 : .7, 4, 73));
    });
    var n = 0;
    c.nba.forEach(function (stay) {
      for (var i = 0; i < stay[1]; i += 1) {
        var league = EGE.franchises.forSeason(year);
        var team = league.filter(function (t) { return t.id === stay[0]; })[0];
        var others = league.filter(function (t) { return t !== team; });
        var cal = T.nba(year);
        var k = NBA[n];
        var hurt = rnd() < .2 ? 15 + Math.floor(rnd() * 25) : 1 + Math.floor(rnd() * 8);
        var good = k * 6 - 3.5 + bell() * 2;
        var minutes = c.best.min * (.6 + .4 * k);
        var log = regular(dates(cal.opening, cal.end, cal.games), shuffled(others).concat(shuffled(others), shuffled(others)), hurt, k, minutes, n ? 1 : .55, good, 95);
        season(team, rnd() < .25 + good * .15 ? log.concat(playoffs(year, team, k * 1.03, minutes + 2, good / 2)) : log);
        n += 1;
      }
    });

    /* the last season stops today: what comes after isn't played yet */
    var end = seasons[seasons.length - 1];
    var whole = end.log.filter(function (g) { return !g.po; });
    end.log = whole.filter(function (g) { return g.date < TODAY; });
    end.reg = total(end.log);
    end.po = null;

    /* the calendar: this season, with the boosters he used and his hot streaks */
    var league = EGE.franchises.forSeason(end.year);
    var foes = {};
    league.forEach(function (f) {
      var gone = 62 + Math.floor(rnd() * 4);
      var won = Math.round(gone * Math.max(.2, Math.min(.8, .5 + bell() * .16)));
      foes[f.abbr] = { city: f.city, nick: f.name, logo: EGE.logos.src(f.name, end.year), record: [won, gone - won] };
    });
    var pocket = pockets[id] = pockets[id] || { have: { silver: 2, gold: 1, holo: 1 }, on: {} };
    var used = {};
    var fit = end.log.filter(function (g) { return g.box; });
    [[-6, undefined, 'gold'], [-26, -6, 'holo'], [0, 20, 'silver']].forEach(function (u) {      /* on his best game of a stretch */
      var best = fit.slice(u[0], u[1]).sort(function (a, b) { return b.box.pts - a.box.pts; })[0];
      used[best.date] = u[2];
    });
    var now = end.log.length;
    var runs = [{ skill: STREAKS[c.pos][0], tier: 'hot', from: now - 22, games: 6 }, { skill: STREAKS[c.pos][1], tier: 'flaming', from: now - 5, games: 8 }];
    function schedule() {
      return { today: TODAY, boosters: Object.assign({}, pocket.have), limit: LIMIT, games: whole.map(function (g, i) {
        var played = i < now;
        var lit = runs.filter(function (s) { return i >= s.from && i < s.from + s.games && !(played && !g.box); });
        return Object.assign({}, g, played ? {} : { won: null, us: null, them: null, box: null, out: null },
          { played: played, nick: foes[g.opp].nick, logo: foes[g.opp].logo, record: foes[g.opp].record, booster: used[g.date] || pocket.on[g.date] || null, streaks: lit.length ? lit : null, key: g.date });
      }) };
    }

    var t = end.reg;
    var each = function (key) { return t[key] / t.gp; };
    return {
      seasons: seasons,
      games: fit.slice(-3).map(function (g) {
        return { week: 24, opp: foes[g.opp].city, home: g.home, result: g.won ? 'W' : 'L', score: g.us + '–' + g.them, box: g.box };
      }),
      stats: { gp: t.gp, min: each('sec') / 60, pts: each('pts'), reb: each('reb'), ast: each('ast'), stl: each('stl'), blk: each('blk'), fg: t.fgm / t.fga * 100, tp: t.tpa ? t.tpm / t.tpa * 100 : null },
      schedule: schedule,
      place: function (date, kind) { pocket.have[kind] -= 1; pocket.on[date] = kind; return Promise.resolve(); },
      peel: function (date) { pocket.have[pocket.on[date]] += 1; delete pocket.on[date]; return Promise.resolve(); }
    };
  };
}());
