/* ==========================================================================
   EGE in the NBA: the class of 1997, the six's own high-school class, and
   where each of them ranks in it: in the nation, in his state and at his
   position (#rankings).

   THE REAL PLAYERS are js/class-1997.js. 247Sports has a page for 1997 but
   nobody on it, the RSCI consensus starts with 1998, and the Hoop Scoop's
   final top 100 is for subscribers, so the order here is put together from
   what was handed out that season (SCORE below): the McDonald's game, the
   Parade teams, USA Today's first team, the national players of the year,
   the Nike Hoop Summit and Sports Illustrated's preseason top 25. That
   ranks everyone with a national honor. The players after them are real
   too, but their places are estimates, from state player of the year
   awards and how big a program signed them, spread out down to No. 400
   (there were others in between). Star ratings are estimates for everybody:
   nobody gave them out in 1997 (STARS below).

   GRADES. Everyone has a scouting grade on the same 1-100 scale as Rep. A
   real player's comes from his place (CURVE: No. 10 is 88, No. 50 is 80,
   No. 150 is 70). One of the six's is his Rep before the state bonus. The
   higher grade ranks higher, so passing a player means getting your grade
   above his.

   PAST THE LIST a rank is an estimate ("about No. 640"): the curve says how
   many players in the country are ahead of a grade, and a state's share of
   them is its share of the population in 1996. Positions split evenly.

   THE STATE BONUS: near the top of your state is worth extra Rep, up to
   BONUS.top for No. 1. How far down it pays depends on the size of the
   state (15 deep in California, 5 in Washington). Like every bonus it
   counts less the nearer you are to 100. It isn't part of the grade, so it
   can't push you up the ranking that pays it.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var SCH = EGE.schools;
  var REP = EGE.hs.rep;

  /* what a class of 1997 honor is worth when the list is put in order */
  var SCORE = {
    mcd: 20,                          /* McDonald's All-American */
    parade: { 1: 40, 2: 30, 3: 22, 4: 15 },
    usa: 15,                          /* USA Today All-USA first team */
    poy: 15,                          /* each national player of the year award */
    summit: 8,                        /* Nike Hoop Summit, USA team */
    si: 0.6,                          /* Sports Illustrated's preseason top 25: this times (26 - place) */
    athlon: 14,                       /* Athlon's preseason top 50 */
    state: 4,                         /* each state award; only for players without a national honor */
    program: 1.5                      /* times the prestige (1-5) of who signed him; the same */
  };
  /* the players without a national honor are spread out down to here */
  var LAST_PLACE = 400;

  var STARS = [[25, 5], [100, 4], [300, 3], [1000, 2], [2500, 1]];

  /* place in the class -> grade; about 135,000 seniors played in 1996-97 */
  var CURVE = [[1, 97], [3, 94], [5, 92], [10, 88], [25, 84], [50, 80], [100, 74], [150, 70], [300, 62], [500, 56],
    [1000, 47], [2000, 37], [4000, 27], [8000, 19], [20000, 11], [60000, 4], [135000, 1]];

  var BONUS = { top: 8, base: 3, perShare: 100 };

  /* 1996 population, in thousands (Census Bureau estimates) */
  var PEOPLE = {
    CA: 31878, TX: 19128, NY: 18185, FL: 14400, PA: 12056, IL: 11847, OH: 11173, MI: 9594, NJ: 7988, GA: 7353, NC: 7323,
    VA: 6675, MA: 6092, IN: 5841, WA: 5533, MO: 5359, TN: 5320, WI: 5160, MD: 5072, MN: 4658, AZ: 4428, LA: 4351, AL: 4273,
    KY: 3884, CO: 3823, SC: 3699, OK: 3301, CT: 3274, OR: 3204, IA: 2852, MS: 2716, KS: 2572, AR: 2510, UT: 2000, WV: 1826,
    NM: 1713, NE: 1652, NV: 1603, ME: 1243, ID: 1189, HI: 1184, NH: 1162, RI: 990, MT: 879, SD: 732, DE: 725, ND: 644,
    AK: 607, VT: 589, DC: 543, WY: 481
  };
  var STATE = {
    AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware',
    DC: 'Washington, D.C.', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
    KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
    MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
    NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
    PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
    VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming'
  };
  var ALL_PEOPLE = Object.keys(PEOPLE).reduce(function (s, k) { return s + PEOPLE[k]; }, 0);
  function share(st) { return (PEOPLE[st] || 0) / ALL_PEOPLE; }

  function r1(x) { return Math.round(x * 10) / 10; }

  /* --- places and grades ------------------------------------------------------------- */
  function gradeAt(place) {
    var c = CURVE;
    if (place <= 1) { return c[0][1]; }
    for (var i = 1; i < c.length; i += 1) {
      if (place <= c[i][0]) {
        var t = Math.log(place / c[i - 1][0]) / Math.log(c[i][0] / c[i - 1][0]);
        return c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t;
      }
    }
    return c[c.length - 1][1];
  }
  /* the other way: the place in the class a grade is worth (not a whole number) */
  function placeAt(grade) {
    var c = CURVE;
    if (grade >= c[0][1]) { return 1; }
    for (var i = 1; i < c.length; i += 1) {
      if (grade >= c[i][1]) {
        var t = (c[i - 1][1] - grade) / (c[i - 1][1] - c[i][1]);
        return c[i - 1][0] * Math.pow(c[i][0] / c[i - 1][0], t);
      }
    }
    return c[c.length - 1][0];
  }
  function starsAt(rank) {
    for (var i = 0; i < STARS.length; i += 1) { if (rank <= STARS[i][0]) { return STARS[i][1]; } }
    return 0;
  }

  /* --- the real players, in order ------------------------------------------------------- */
  var PRESTIGE = {};
  SCH.colleges.forEach(function (c) { PRESTIGE[c.name] = c.prestige; });

  function isNational(h) { return !!(h.mcd || h.parade || h.usa || h.poy || h.summit || h.si || h.athlon); }
  function scoreOf(p) {
    var h = p.honors;
    var s = (h.mcd ? SCORE.mcd : 0) + (h.parade ? SCORE.parade[h.parade] : 0) + (h.usa ? SCORE.usa : 0) + (h.poy || 0) * SCORE.poy +
      (h.summit ? SCORE.summit : 0) + (h.si ? SCORE.si * (26 - h.si) : 0) + (h.athlon ? SCORE.athlon : 0);
    /* the All-Americans are placed by their national honors alone */
    if (!h.mcd && !h.parade) { s += (h.state || 0) * SCORE.state + (p.college ? PRESTIGE[p.college] || 1 : 0) * SCORE.program; }
    return s;
  }
  var LIST = EGE.class1997.players.map(function (r) {
    var p = { id: 'c97:' + r[0].toLowerCase().replace(/[^a-z]+/g, '-'), name: r[0], pos: r[1], height: r[2], school: r[3], city: r[4], state: r[5],
      college: r[6], honors: r[7] || {}, real: true };
    p.national = isNational(p.honors);
    p.score = scoreOf(p);
    return p;
  });
  LIST.sort(function (a, b) { return (b.national - a.national) || b.score - a.score || (a.name < b.name ? -1 : 1); });
  var RANKED = LIST.filter(function (p) { return p.national; }).length;
  LIST.forEach(function (p, i) {
    p.exact = i < RANKED;
    p.place = p.exact ? i + 1 : Math.round((RANKED + 1) * Math.pow(LAST_PLACE / (RANKED + 1), (i - RANKED) / Math.max(1, LIST.length - RANKED - 1)));
    p.grade = Math.round(gradeAt(p.place) * 100) / 100;
    p.stars = starsAt(p.place);
  });

  var TEAM = { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th' };
  /* what he won that season, in a line */
  function honorText(p) {
    var h = p.honors || {};
    var out = [];
    if (h.poy) { out.push('National POY' + (h.poy > 1 ? ' x' + h.poy : '')); }
    if (h.mcd) { out.push('McDonald\'s'); }
    if (h.parade) { out.push('Parade ' + TEAM[h.parade]); }
    if (h.usa) { out.push('USA Today 1st'); }
    if (h.summit) { out.push('Hoop Summit'); }
    if (h.state) { out.push('State POY'); }
    if (h.si) { out.push('SI preseason No. ' + h.si); }
    if (h.athlon) { out.push('Athlon preseason top 50'); }
    return out.join(', ');
  }

  /* --- where the six stand -----------------------------------------------------------------
     six: [{ id, name, grade, state ('' while his school is undecided), pos,
     school }]. Returns { id: standing }, a standing being
       nation, state, position: { rank, exact, text }, state null without one
       stars, bonus (the Rep his place in the state pays),
       depth (how far down the state pays) */
  function ahead(list, me) { return list.filter(function (o) { return o.id !== me.id && (o.grade > me.grade || (o.grade === me.grade && !o.real && o.id < me.id)); }); }

  function round(n) { var step = n < 100 ? 1 : (n < 500 ? 5 : (n < 1000 ? 10 : 50)); return Math.round(n / step) * step; }
  function rankText(rank, exact, cap) {
    if (rank > cap) { return 'Outside the top ' + cap.toLocaleString('en-US'); }
    return exact ? 'No. ' + rank : 'About No. ' + round(rank).toLocaleString('en-US');
  }

  function depthOf(st) { return Math.round(BONUS.base + BONUS.perShare * share(st)); }
  /* the Rep a place in a state pays */
  function bonusFor(rank, st) {
    var d = depthOf(st);
    return PEOPLE[st] && rank <= d ? BONUS.top * (1 - (rank - 1) / d) : 0;
  }

  /* ... and what's left of it at a grade: less, the nearer to 100 */
  function payFor(grade, rank, st) { return r1(REP.lift(grade, bonusFor(rank, st))); }

  function standings(six) {
    var out = {};
    six.forEach(function (me) {
      var real = ahead(LIST, me);
      var us = ahead(six, me);
      /* the players in the country who are ahead of him and not on the list */
      var realAhead = Math.max(real.length, Math.ceil(placeAt(me.grade) - 1e-6) - 1);
      var missing = realAhead - real.length;
      var exact = realAhead < RANKED + 1;
      var rankOf = function (test, part, cap) {
        var rank = 1 + real.filter(test).length + us.filter(test).length + Math.floor(missing * part);
        return { rank: rank, exact: exact, text: rankText(rank, exact, cap) };
      };
      var st = PEOPLE[me.state] ? me.state : '';
      var s = {
        id: me.id, grade: me.grade, state: st, stateName: STATE[st] || '', pos: me.pos,
        nation: rankOf(function () { return true; }, 1, 5000),
        inState: st ? rankOf(function (o) { return o.state === st; }, share(st), 500) : null,
        position: rankOf(function (o) { return o.pos === me.pos; }, 0.2, 1000)
      };
      s.stars = starsAt(s.nation.rank);
      s.depth = st ? depthOf(st) : 0;
      s.bonus = st ? payFor(me.grade, s.inState.rank, st) : 0;
      out[me.id] = s;
    });
    return out;
  }

  /* the next players he'd have to pass, the nearest first: { nation, state,
     position }, each [{ name, school, state, pos, rank, grade, gap (how
     much more grade it takes), six }] */
  function targets(six, id, n) {
    var me = six.filter(function (o) { return o.id === id; })[0];
    var all = board(six);
    function next(test) {
      return all.filter(function (o) { return o.id !== id && test(o); }).filter(function (o) { return ahead([o], me).length; })
        .sort(function (a, b) { return a.grade - b.grade; }).slice(0, n || 3)
        .map(function (o) { return Object.assign({}, o, { gap: r1(Math.max(0.1, o.grade - me.grade)) }); });
    }
    return {
      nation: next(function () { return true; }),
      state: me.state ? next(function (o) { return o.state === me.state; }) : null,
      position: next(function (o) { return o.pos === me.pos; })
    };
  }

  /* how much more grade gets him into the places his state pays for (0: he
     is, or he has no state) */
  function toBonus(six, id) {
    var me = six.filter(function (o) { return o.id === id; })[0];
    if (!PEOPLE[me.state]) { return 0; }
    for (var g = me.grade; g < 100; g = r1(g + 0.1)) {
      var st = standings(six.map(function (o) { return o.id === id ? Object.assign({}, o, { grade: g }) : o; }))[id];
      if (st.inState.rank <= st.depth) { return r1(g - me.grade); }
    }
    return 0;
  }

  /* the whole list with the six in it, the best first. A real player drops
     a place for each of the six ahead of him. */
  function board(six) {
    var st = standings(six);
    return LIST.map(function (p) {
      var rank = p.place + ahead(six, p).length;
      return Object.assign({}, p, { rank: rank, text: p.exact ? 'No. ' + rank : 'About No. ' + round(rank) });
    }).concat(six.map(function (o) {
      var s = st[o.id];
      return Object.assign({}, o, { six: true, rank: s.nation.rank, text: s.nation.text, exact: s.nation.exact, stars: s.stars });
    })).sort(function (a, b) { return b.grade - a.grade || a.rank - b.rank; });
  }

  EGE.prospects = {
    classOf: 1997,
    list: LIST,
    ranked: RANKED,
    sources: EGE.class1997.sources,
    BONUS: BONUS,
    states: STATE,
    share: share,
    depthOf: depthOf,
    bonusFor: bonusFor,
    payFor: payFor,
    honorText: honorText,
    gradeAt: gradeAt,
    placeAt: placeAt,
    starsAt: starsAt,
    standings: standings,
    targets: targets,
    toBonus: toBonus,
    board: board
  };
}());
