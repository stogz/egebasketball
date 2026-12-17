/* ==========================================================================
   EGE in the NBA: summer training camps (summer 1996)
   Website.md: High School Training Camps.

   After the junior year each of the six picks ONE of five camps. Each
   pays XP, Rep and hot streaks, and some hand out college offers. Sam's
   scores out of 5:

                       XP  REP  STREAKS  OFFERS
     Nike All-American  3   5      2     a few, if he plays well (invite only: 70 Rep)
     Adidas ABCD        3   4      3     a slightly lower chance than Nike
     Five-Star          5   2      3     almost none
     University         3   3      3     one solid Division I offer, guaranteed
     Regional Skills    5   1      5     none

   HOW A CAMP IS PLAYED. Camp games are high-school games (js/game.js,
   LEVELS.camp: the camp coaches play all ten about the same minutes) on
   made-up camp teams drawn from the camp's field. The Nike field is the
   best in the country, a regional camp's is local. The dates and places
   are the real 1996 ones where they're known (Nike in Indianapolis and
   ABCD in Hackensack the same week in early July, Five-Star in the
   Poconos); University and Regional are generic.

   PERFORMANCE is graded against what his overall should do against that
   field (FIT, measured on the engine by tools/camp-check.js --fit): z is
   how many standard deviations above or below his own level the week
   was. A grade means the same thing at every camp and for every player,
   so a 52 can have a dominant week at ABCD and a 65 a rough one at Nike.

   PAYOUTS (Five-Star and Regional pay the same whatever happens; Sam:
   "the same payout every time no matter how poorly or well you perform")
   - XP: the camp's XP score x economy.js campXp. Nike and ABCD also pay
     by performance (x0.4 for a disaster up to x1.6).
   - Rep: on average the camp's Rep score (Nike +5 ... Regional +1). The
     two national showcases swing with performance from -5 to +15 (ABCD's
     swing is a little narrower: lower stakes), University from 0 to +8.
     A gain shrinks the nearer Rep is to 100 (100 is earned on the court).
   - Hot streaks: as many as the camp's score, in skills his position
     uses (js/streaks.js). A better week at Nike, ABCD or University makes
     them hotter; Five-Star and Regional hand out the same tiers every time.
   - Offers: see OFFERS below. They are real offers: they stay on his list
     through the senior year whatever his Rep does next.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var A = EGE.attributes;
  var G = EGE.game;
  var LG = EGE.league;
  var X = EGE.economy;
  var ST = EGE.streaks;
  var SCH = EGE.schools;
  var T = EGE.timeline;
  var H = EGE.hs;

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function gauss(rnd) { return Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd()); }
  function r1(x) { return Math.round(x * 10) / 10; }

  /* --- the five camps ------------------------------------------------------------------
     field: the average overall of the campers (the high-school ladder:
     about 59 is a 70-Rep recruit, 50 a varsity starter); games: camp games;
     score: Sam's XP, Rep and streak scores; rep: the Rep move (mean, how
     far a standard deviation of performance swings it, floor, ceiling;
     spread 0 = flat); tiers: a flat camp's streak tiers */
  var CAMPS = [
    { key: 'nike', name: 'Nike All-American Camp', short: 'Nike', kind: 'National showcase',
      where: 'Indianapolis, Ind.', venue: 'IUPUI\'s National Institute for Fitness and Sport',
      start: '1996-07-07', end: '1996-07-11', invite: 70, field: 62, games: 8,
      score: { xp: 3, rep: 5, streaks: 2 }, rep: { mean: 5, spread: 5, lo: -5, hi: 15 }, xpVaries: true,
      blurb: 'The national showcase: the best high-school players in the country, by invitation only, in front of every college coach that matters. A big week makes your recruitment; a bad one costs you.',
      offersText: 'A few offers if you play well' },
    { key: 'abcd', name: 'Adidas ABCD Camp', short: 'ABCD', kind: 'National showcase',
      where: 'Hackensack, N.J.', venue: 'Fairleigh Dickinson\'s Rothman Center',
      start: '1996-07-07', end: '1996-07-11', invite: 0, field: 58, games: 8,
      score: { xp: 3, rep: 4, streaks: 3 }, rep: { mean: 4, spread: 4.5, lo: -5, hi: 15 }, xpVaries: true,
      blurb: 'The other national showcase, the same week as Nike: a deep field and plenty of coaches, with slightly lower stakes.',
      offersText: 'An offer or two for a standout week' },
    { key: 'fivestar', name: 'Five-Star Basketball Camp', short: 'Five-Star', kind: 'Development',
      where: 'Honesdale, Pa.', venue: 'the Poconos',
      start: '1996-07-14', end: '1996-07-20', invite: 0, field: 53, games: 6,
      score: { xp: 5, rep: 2, streaks: 3 }, rep: { mean: 2, spread: 0, lo: 2, hi: 2 }, xpVaries: false,
      tiers: ['flaming', 'hot', 'hot'],
      blurb: 'A player-development powerhouse: teaching stations all morning, games all night. For the prospect who would rather get better for his senior season than risk his reputation.',
      offersText: 'Almost never an offer' },
    { key: 'university', name: 'University Basketball Camp', short: 'University', kind: 'College showcase',
      where: 'A Division I campus', venue: 'run by the coaching staff',
      start: '1996-07-21', end: '1996-07-24', invite: 0, field: 50, games: 4,
      score: { xp: 3, rep: 3, streaks: 3 }, rep: { mean: 3, spread: 2, lo: 0, hi: 8 }, xpVaries: false,
      blurb: 'Run to show talent to colleges. Not great for XP or Rep, but it guarantees a solid Division I scholarship offer, and an amazing week gets you a call from Duke or Kentucky.',
      offersText: 'One Division I offer, guaranteed' },
    { key: 'regional', name: 'Regional Skills Camp', short: 'Regional', kind: 'Skills',
      where: 'Near home', venue: 'a regional skills clinic',
      start: '1996-07-22', end: '1996-07-26', invite: 0, field: 46, games: 4,
      score: { xp: 5, rep: 1, streaks: 5 }, rep: { mean: 1, spread: 0, lo: 1, hi: 1 }, xpVaries: false,
      tiers: ['blazing', 'flaming', 'flaming', 'hot', 'hot'],
      blurb: 'Gets you ready for an amazing senior season if you\'re falling behind: lots of reps and lots of hot streaks to use in it. Nobody recruits here.',
      offersText: 'No offers' }
  ];
  var CAMP = {};
  CAMPS.forEach(function (c) { CAMP[c.key] = c; });

  /* --- grading a week -------------------------------------------------------------------
     FIT: the game score per 32 minutes a camper should put up: at[camp]
     for a player right at the camp's field, b more for every point of
     overall above it (less below); and how far a week strays from that:
     sd at `ref` minutes, shrinking with the square root of the minutes
     played. Measured on the engine (node tools/camp-check.js --fit). */
  var FIT = { b: 0.34, sd: 3.12, ref: 100, at: { nike: 7.1, abcd: 7.3, fivestar: 7, university: 7.1, regional: 6.7 } };

  /* the grades, by z: Dominant is about the top 10% of weeks, Rough the bottom 10% */
  var GRADES = [
    { key: 'dominant', min: 1.25, label: 'Dominant', note: 'One of the stories of the camp.' },
    { key: 'standout', min: 0.5, label: 'Standout', note: 'Coaches were writing your name down.' },
    { key: 'solid', min: -0.5, label: 'Solid', note: 'Played to your level.' },
    { key: 'quiet', min: -1.25, label: 'Quiet', note: 'Got lost in the crowd.' },
    { key: 'rough', min: -Infinity, label: 'Rough', note: 'A week to forget.' }
  ];
  function gradeFor(z) {
    for (var i = 0; i < GRADES.length; i += 1) { if (z >= GRADES[i].min) { return GRADES[i]; } }
    return GRADES[GRADES.length - 1];
  }

  function expected(ovr, camp) { return FIT.at[camp.key] + FIT.b * (ovr - camp.field); }

  /* a week's lines -> { per32, minutes, z, grade, averages } */
  function grade(lines, ovr, camp) {
    var gs = 0;
    var min = 0;
    var sum = { pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0 };
    lines.forEach(function (b) {
      gs += X.gameScore(b);
      min += (b.sec || 0) / 60;
      Object.keys(sum).forEach(function (k) { sum[k] += k === 'reb' ? (b.oreb || 0) + (b.dreb || 0) : (b[k] || 0); });
    });
    var n = lines.length || 1;
    var per32 = min > 0 ? 32 * gs / min : 0;
    var sd = FIT.sd * Math.sqrt(FIT.ref / Math.max(min, 10));
    var z = min > 0 ? (per32 - expected(ovr, camp)) / sd : -2;
    return {
      per32: r1(per32), minutes: Math.round(min), z: Math.round(z * 100) / 100, grade: gradeFor(z),
      avg: { min: r1(min / n), pts: r1(sum.pts / n), reb: r1(sum.reb / n), ast: r1(sum.ast / n), stl: r1(sum.stl / n), blk: r1(sum.blk / n),
        fg: sum.fga ? r1(100 * sum.fgm / sum.fga) : 0, tp: sum.tpa ? r1(100 * sum.tpm / sum.tpa) : 0 }
    };
  }

  /* --- sign-ups -------------------------------------------------------------------------
     From the day after the junior year's state finals to the day before
     the camp starts; then it's on, then it's over. */
  function dates(camp) {
    var junior = T.classOf - 2;
    return {
      opens: T.addDays(T.highSchool(junior).state, 1),
      closes: T.addDays(T.parse(camp.start), -1),
      start: T.parse(camp.start), end: T.parse(camp.end)
    };
  }
  /* 'early' (the junior year isn't over), 'open', 'on' (signed up, it's on) or 'done' */
  function status(camp, date) {
    var d = dates(camp);
    if (date < d.opens) { return 'early'; }
    if (date < d.start) { return 'open'; }
    if (date <= d.end) { return 'on'; }
    return 'done';
  }
  /* the window for all of them: the first sign-up day to the last camp's end */
  function season() {
    var first = dates(CAMPS[0]);
    var last = CAMPS.reduce(function (m, c) { return dates(c).end > m ? dates(c).end : m; }, first.end);
    return { opens: first.opens, firstStart: CAMPS.reduce(function (m, c) { return dates(c).start < m ? dates(c).start : m; }, first.start), lastEnd: last };
  }
  /* the dates that go on the calendar (js/timeline.js) */
  function calendar(y) {
    var out = [];
    if (y === T.classOf - 2) {
      out.push({ date: dates(CAMPS[0]).opens, key: 'camp-signup', level: 'hs', label: 'Summer camp sign-ups open' });
    }
    if (y === T.classOf - 1) {
      var seen = {};
      CAMPS.forEach(function (c) {
        var d = dates(c);
        var k = T.iso(d.start);
        if (seen[k]) { seen[k].label += ' and ' + c.short; return; }
        seen[k] = { date: d.start, key: 'camp-' + c.key, level: 'hs', label: 'Camp: ' + c.short };
        out.push(seen[k]);
      });
    }
    return out;
  }

  /* can he go? Nike is invite-only */
  function eligible(camp, rep) {
    if (camp.invite && (rep == null || rep < camp.invite)) {
      return { ok: false, why: 'Invite only: ' + camp.invite + ' Rep after the junior year' + (rep == null ? '' : ' (you have ' + Math.round(rep) + ')') + '.' };
    }
    return { ok: true };
  }

  /* --- playing it -------------------------------------------------------------------------
     A camp team: ten campers from the field, the best about 5 above its
     average and the tenth 4 below. `me` takes the spot nearest his overall. */
  var SPOTS = [5, 4, 3, 2, 1, 0, -1, -2, -3, -4];
  var POS = ['PG', 'SG', 'SF', 'PF', 'C', 'PG', 'SG', 'SF', 'PF', 'C'];
  var HEIGHT = { PG: 73, SG: 75, SF: 77, PF: 79, C: 81 };
  function team(camp, seed, me) {
    var rnd = EGE.rng('camp-team:' + seed);
    var roster = SPOTS.map(function (d, i) {
      var ovr = Math.round(clamp(camp.field + d + gauss(rnd) * 2, 30, 85));
      var p = LG.makePlayer(rnd, { pos: POS[i], ovr: ovr, age: 17, id: 'camp:' + seed + ':' + i });
      p.height = HEIGHT[POS[i]] + Math.round(gauss(rnd) * 1.5);
      return p;
    });
    if (me) {
      var best = 0;
      roster.forEach(function (p, i) { if (Math.abs(p.ovr - me.ovr) < Math.abs(roster[best].ovr - me.ovr)) { best = i; } });
      roster[best] = Object.assign({ us: true, height: 77 }, me);
    }
    return { id: 'camp:' + seed, abbr: 'CMP', name: camp.short + ' camp team', roster: roster, identity: H.style(rnd), level: 'camp', strength: H.strength(roster) };
  }

  /* his week: camp.games games, a new team and a new opponent each time
     (camps reshuffle). me: { id, name, ratings, ovr, pos }. */
  function play(camp, me, seed) {
    var games = [];
    for (var g = 0; g < camp.games; g += 1) {
      var s = seed + ':' + camp.key + ':' + g;
      var us = team(camp, s + ':us', me);
      var them = team(camp, s + ':them', null);
      var home = g % 2 === 0;
      var res = G.play(home ? us : them, home ? them : us, { year: 1996, level: 'camp', seed: 'camp:' + s });
      var side = home ? 0 : 1;
      var box = res.box[side].filter(function (b) { return b.id === me.id; })[0];
      games.push({ n: g + 1, us: res.score[side], them: res.score[1 - side], won: res.score[side] > res.score[1 - side],
        opp: r1(them.strength), box: box });
    }
    return games;
  }

  /* --- what it pays ---------------------------------------------------------------------- */

  /* the Rep move before Rep's own ceiling: z -> mean + spread x z, kept in the camp's range */
  function repMove(camp, z) {
    var r = camp.rep;
    return r.spread ? clamp(r.mean + r.spread * z, r.lo, r.hi) : r.mean;
  }
  /* a gain shrinks above 70 Rep (a 95 can't gain 15) and stops at 100; a
     loss counts in full */
  function repDelta(camp, z, rep) {
    var m = repMove(camp, z);
    if (m > 0) { m = Math.min(m * clamp((100 - rep) / 30, 0.4, 1), Math.max(0, 100 - rep)); }
    return Math.round(m * 10) / 10;
  }

  function xpFor(camp, z) { return X.campXp(camp.score.xp, camp.xpVaries ? z : null); }

  /* the streaks: a flat camp's set, or the camp's score of them with
     tiers that get hotter with a better week */
  function streaksFor(camp, z, rnd, pos) {
    if (camp.tiers) {
      var seen = {};
      return camp.tiers.map(function (tier) {
        var skill = ST.drawSkill(rnd, pos);
        for (var k = 0; seen[skill] && k < 30; k += 1) { skill = ST.drawSkill(rnd, pos); }
        seen[skill] = true;
        return { skill: skill, tier: tier };
      });
    }
    var heat = clamp(camp.score.streaks + 1.5 * z, 1, 5);
    var out = ST.haul(heat, rnd, pos);
    /* haul hands out `heat` of them: the count is the camp's score */
    while (out.length > camp.score.streaks) { out.pop(); }
    var guard = 0;
    while (out.length < camp.score.streaks && guard < 40) {
      guard += 1;
      var extra = ST.haul(heat, rnd, pos)[0];
      if (extra && !out.some(function (s) { return s.skill === extra.skill && s.tier === extra.tier; })) { out.push(extra); }
    }
    return out;
  }

  /* --- offers -----------------------------------------------------------------------------
     Nike: 3 for a dominant week, 2 standout, 1 solid. ABCD (a slightly
     lower chance): 2 dominant, 1 standout. Five-Star: a dominant week
     gets one about a third of the time. University: one, always; a
     dominant week brings Duke or Kentucky, a standout one a top program,
     anything else a decent Division I school (prestige 2-3, never a
     Kentucky, Kansas or Duke), and a standout-or-better week one more.
     Regional: none. Programs judge him on his Rep after the camp, and
     reach: how much higher than that the ones that watched him will go. */
  var OFFERS = {
    nike: { dominant: 3, standout: 2, solid: 1, reach: 6 },
    abcd: { dominant: 2, standout: 1, reach: 4 },
    fivestar: { dominant: 1, chance: 0.35, reach: 2 },
    university: { reach: 3 },
    regional: {}
  };
  function pickFrom(list, rnd) { return list[Math.floor(rnd() * list.length)]; }
  function offersFor(camp, g, rep, state, rnd) {
    var o = OFFERS[camp.key] || {};
    var region = SCH.region[state];
    var out = [];
    function add(college, interest) {
      if (!college || out.some(function (x) { return x.id === college.id; })) { return; }
      out.push({ id: college.id, name: college.name, conf: college.conf, prestige: college.prestige, interest: interest, source: camp.short + ' camp' });
    }
    /* n more from the programs that watched him, the biggest first */
    function fromRep(n, reach) {
      var target = out.length + n;
      SCH.offers({ rep: clamp(rep + reach, 1, 100), state: state }, rnd, 12)
        .sort(function (a, b) { return b.prestige - a.prestige || b.interest - a.interest; })
        .forEach(function (c) { if (out.length < target) { add(SCH.college[c.id], Math.max(c.interest, 70)); } });
    }
    if (camp.key === 'university') {
      var pool;
      if (g.key === 'dominant') {
        pool = [SCH.college.duke, SCH.college.kentucky];
      } else if (g.key === 'standout') {
        pool = SCH.colleges.filter(function (c) { return c.prestige === 4; });
      } else {
        pool = SCH.colleges.filter(function (c) { return c.prestige === 2 || c.prestige === 3; });
      }
      var near = pool.filter(function (c) { return c.region === region; });
      add(pickFrom(g.key === 'dominant' || !near.length ? pool : near, rnd), g.key === 'dominant' ? 95 : 80);
      if (g.key === 'dominant' || g.key === 'standout') { fromRep(1, o.reach); }
      return out;
    }
    var n = o[g.key] || 0;
    if (o.chance != null && rnd() >= o.chance) { n = 0; }
    fromRep(n, o.reach || 0);
    return out;
  }

  /* --- the whole result ----------------------------------------------------------------------
     me: { id, name, ratings, ovr, pos }, rep: his Rep going in, state: his
     home state (who recruits him). Deterministic from the seed. */
  function attend(campKey, me, rep, homeState, seed) {
    var camp = CAMP[campKey];
    var games = play(camp, me, seed);
    var g = grade(games.map(function (x) { return x.box; }), me.ovr, camp);
    var rnd = EGE.rng('camp-pay:' + seed + ':' + camp.key);
    var after = clamp(rep + repDelta(camp, g.z, rep), 1, 100);
    return {
      camp: camp.key, ovr: me.ovr, games: games, per32: g.per32, minutes: g.minutes, z: g.z, grade: g.grade, avg: g.avg,
      move: r1(repMove(camp, g.z)), xp: xpFor(camp, g.z),
      streaks: streaksFor(camp, g.z, rnd, me.pos),
      offers: offersFor(camp, g.grade, after, homeState, rnd)
    };
  }

  /* what a camp pays on average, for the help page and the picker:
     { xp: [low, typical, high], rep: [...], streaks, offers } */
  function outlook(camp) {
    return {
      xp: camp.xpVaries ? [xpFor(camp, -2), xpFor(camp, 0), xpFor(camp, 2)] : [xpFor(camp, 0)],
      rep: camp.rep.spread ? [camp.rep.lo, camp.rep.mean, camp.rep.hi] : [camp.rep.mean],
      streaks: camp.score.streaks, tiers: camp.tiers || null
    };
  }

  EGE.camps = {
    list: CAMPS,
    camp: CAMP,
    FIT: FIT,
    grades: GRADES,
    gradeFor: gradeFor,
    expected: expected,
    grade: grade,
    dates: dates,
    status: status,
    season: season,
    calendar: calendar,
    eligible: eligible,
    team: team,
    play: play,
    repMove: repMove,
    repDelta: repDelta,
    xpFor: xpFor,
    streaksFor: streaksFor,
    offers: OFFERS,
    offersFor: offersFor,
    attend: attend,
    outlook: outlook
  };
}());
