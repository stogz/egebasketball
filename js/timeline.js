/* ==========================================================================
   EGE in the NBA: the timeline (Website.md, Timeline)

   The sim starts in the six's junior year of high school, 1995-96. They
   all graduate in 1997 and play their first college season in 1997-98.
   From the 1998 draft on, each of them can leave for the NBA whenever he
   chooses: one-and-done in 1998, or any spring after that, and he's
   automatically in the draft after his fourth college season (2001). The
   NBA side of the sim (the 29 front offices, js/management.js) starts
   with the 1997-98 season and runs through the six's careers.

   This file is the calendar and the rules of each era, nothing else:
     seasons     1995-96 to 2018-19 with what the NBA looked like then
                 (teams, games, lottery, playoffs, rule changes, lockouts)
     calendar    the dates that matter each season at every level: high
                 school, college (signing days, March Madness), the NBA
                 (opening night, deadline, lottery, early-entry and
                 withdrawal deadlines, draft, free agency)
     weeks       each level's season in weeks, grouped in the two-week
                 batches the sim publishes (Simulation section)
     stage       where one of the six is in a season, from his choices
     now         where the site is: a real date once the league is live,
                 a preview date (picked on #timeline) until then

   Dates are the real ones where they matter (lockouts, drafts) and close
   to real everywhere else (opening night is the last week of October).
   Everything is UTC so the day never shifts with the viewer's time zone.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var CFG = EGE.config;

  var FIRST = 1995;          /* the six's junior year of high school */
  var NBA_FIRST = 1997;      /* the NBA side of the sim starts */
  var LAST = 2018;           /* 2018-19: the end of a 20-year career */
  var CLASS_OF = 1997;       /* high-school graduation */
  var FIRST_DRAFT = 1998;    /* one-and-done */
  var COLLEGE_YEARS = 4;

  /* --- dates ------------------------------------------------------------------ */
  var DAY = 86400000;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function date(y, m, d) { return new Date(Date.UTC(y, m - 1, d)); }
  function addDays(t, n) { return new Date(t.getTime() + n * DAY); }
  /* the first `weekday` (0 Sunday .. 6 Saturday) on or after a date */
  function onOrAfter(t, weekday) { return addDays(t, (weekday - t.getUTCDay() + 7) % 7); }
  function onOrBefore(t, weekday) { return addDays(t, -((t.getUTCDay() - weekday + 7) % 7)); }
  /* nth weekday of a month: n = 1, 2 ... or -1 for the last */
  function nth(y, m, weekday, n) {
    if (n > 0) { return addDays(onOrAfter(date(y, m, 1), weekday), 7 * (n - 1)); }
    return onOrBefore(addDays(date(y, m + 1, 1), -1), weekday);
  }
  function iso(t) { return t.toISOString().slice(0, 10); }
  function parse(s) { var p = s.split('-'); return date(+p[0], +p[1], +p[2]); }
  function fmt(t, withYear) {
    return MONTHS[t.getUTCMonth()] + ' ' + t.getUTCDate() + (withYear === false ? '' : ', ' + t.getUTCFullYear());
  }
  function daysBetween(a, b) { return Math.round((b.getTime() - a.getTime()) / DAY); }

  function seasonLabel(y) { return y + '–' + String(y + 1).slice(2); }

  /* --- the NBA by era ------------------------------------------------------------ */

  /* draft lottery odds of the 1, 2, 3... worst teams (chances in 1,000 at
     the first pick; the top three picks are drawn, everyone else goes by
     record). 13 lottery teams with 29 in the league, 14 from 2004. */
  var LOTTERY = {
    1995: [250, 199, 157, 120, 89, 64, 44, 29, 18, 11, 7, 6, 6],
    2004: [250, 199, 156, 119, 88, 63, 43, 28, 17, 11, 8, 7, 6, 5]
  };

  /* draft night, the real dates */
  var DRAFT = {
    1998: '1998-06-24', 1999: '1999-06-30', 2000: '2000-06-28', 2001: '2001-06-27', 2002: '2002-06-26',
    2003: '2003-06-26', 2004: '2004-06-24', 2005: '2005-06-28', 2006: '2006-06-28', 2007: '2007-06-28',
    2008: '2008-06-26', 2009: '2009-06-25', 2010: '2010-06-24', 2011: '2011-06-23', 2012: '2012-06-28',
    2013: '2013-06-27', 2014: '2014-06-26', 2015: '2015-06-25', 2016: '2016-06-23', 2017: '2017-06-22',
    2018: '2018-06-21', 2019: '2019-06-20'
  };

  /* opening night where it isn't the last Tuesday of October */
  var OPENING = { 1997: '1997-10-31', 1998: '1999-02-05', 1999: '1999-11-02', 2004: '2004-11-02', 2005: '2005-11-01',
    2011: '2011-12-25', 2017: '2017-10-17', 2018: '2018-10-16' };
  /* the two lockouts: a short season, its own dates */
  var LOCKOUT = {
    1998: { games: 50, end: '1999-05-05', deadline: '1999-03-11', allStar: null, camp: '1999-01-21', fa: '1999-01-21',
      note: 'Lockout: the owners locked the players out on July 1, 1998. The season started February 5 and was cut to 50 games, with no All-Star Game.' },
    2011: { games: 66, end: '2012-04-26', deadline: '2012-03-15', allStar: '2012-02-26', camp: '2011-12-09', fa: '2011-12-09',
      note: 'Lockout: the season started on Christmas Day and was cut to 66 games.' }
  };

  /* what changed, season by season: rules, labor, the league's shape.
     Franchise moves come from js/franchises.js. */
  var EVENTS = [
    [1995, 'era', 'The six start their junior year of high school. Kevin Garnett is the first player drafted straight from high school in 20 years (1995).'],
    [1997, 'era', 'The NBA side of the sim starts: 29 teams, 82 games, hand-checking legal, zone defense illegal. The league plays slow and physical, through the post.'],
    [1997, 'six', 'The six play their first college season.'],
    [1998, 'six', 'First draft the six can enter: one-and-done prospects can declare.'],
    [1998, 'labor', LOCKOUT[1998].note],
    [1999, 'labor', 'The new CBA (January 1999) brings maximum contracts by years in the league, the rookie scale and the mid-level exception.'],
    [2001, 'six', 'The six who are still in college are automatically in the 2001 draft after their fourth season.'],
    [2001, 'rule', 'Zone defense is legal: the illegal-defense rules go, defensive three seconds comes in, and the backcourt count drops from 10 seconds to 8.'],
    [2003, 'rule', 'First round of the playoffs goes from best-of-5 to best-of-7.'],
    [2004, 'rule', 'Hand-checking is called on the perimeter. Quick guards and pace start to take over.'],
    [2004, 'league', 'Charlotte joins as the 30th team; 14 teams in the lottery.'],
    [2005, 'labor', 'New CBA: from the 2006 draft, players must be 19 and a year out of high school (one-and-done).'],
    [2008, 'era', 'The three-point offenses start to ramp up toward 2010.'],
    [2011, 'labor', LOCKOUT[2011].note],
    [2016, 'league', 'The salary cap jumps from $70.0M to $94.1M on the new TV deal.']
  ];

  /* everything about the NBA in one season (y = the season's first year) */
  function nba(y) {
    var teams = y >= 2004 ? 30 : 29;
    var lock = LOCKOUT[y];
    var opening = OPENING[y] ? parse(OPENING[y]) : nth(y, 10, 2, -1);
    var games = lock ? lock.games : 82;
    var end = lock ? parse(lock.end) : addDays(opening, 170);
    var draftYear = y + 1;
    var draft = DRAFT[draftYear] ? parse(DRAFT[draftYear]) : nth(draftYear, 6, 4, -1);
    return {
      year: y,
      teams: teams,
      games: games,
      lockout: !!lock,
      opening: opening,
      allStar: lock ? (lock.allStar ? parse(lock.allStar) : null) : nth(y + 1, 2, 0, 2),
      tradeDeadline: lock ? parse(lock.deadline) : nth(y + 1, 2, 4, 3),
      end: end,
      playoffs: {
        start: addDays(end, 3),
        teams: 16,
        firstRound: y >= 2003 ? 7 : 5,
        finalsEnd: lock && y === 1998 ? date(1999, 6, 25) : nth(y + 1, 6, 0, 2)
      },
      lottery: {
        date: nth(draftYear, 5, 0, 3),
        teams: LOTTERY[y >= 2004 ? 2004 : 1995].length,
        odds: LOTTERY[y >= 2004 ? 2004 : 1995],
        drawn: 3
      },
      draft: {
        year: draftYear,
        date: draft,
        rounds: 2,
        picks: 2 * (draftYear >= 2004 ? 30 : 29),
        /* the early-entry deadline is 60 days out; a player can take his
           name back up to 10 days before (NBA), and the NCAA lets him
           return to school if he hasn't signed with an agent, once */
        earlyEntry: addDays(draft, -60),
        withdraw: addDays(draft, -10),
        ageRule: draftYear >= 2006
      },
      freeAgency: lock ? parse(lock.fa) : date(draftYear, 7, 1),
      camp: lock ? parse(lock.camp) : date(y, 10, 1),
      rules: {
        zone: y >= 2001,
        handCheck: y < 2004,
        backcourt: y >= 2001 ? 8 : 10
      }
    };
  }

  /* --- college and high school -------------------------------------------------- */

  /* one college season: Midnight Madness to the national championship */
  function college(y) {
    var title = onOrAfter(date(y + 1, 3, 29), 1);
    return {
      year: y,
      practice: date(y, 10, 15),
      opening: onOrAfter(date(y, 11, 14), 5),
      confPlay: onOrAfter(date(y + 1, 1, 2), 6),
      confTourney: addDays(title, -29),
      selection: addDays(title, -22),
      tourney: addDays(title, -19),
      finalFour: addDays(title, -2),
      title: title,
      games: 28,
      /* signing periods for next fall's recruits */
      earlySigning: nth(y, 11, 3, 2),
      lateSigning: nth(y + 1, 4, 3, 2),
      lateSigningEnd: date(y + 1, 5, 15)
    };
  }

  /* one high-school season (Illinois calendar: the IHSA finals mid-March) */
  function highSchool(y) {
    return {
      year: y,
      opening: onOrAfter(date(y, 11, 18), 5),
      holiday: date(y, 12, 26),
      regionals: nth(y + 1, 2, 1, -1),
      state: nth(y + 1, 3, 6, 3),
      games: 25
    };
  }

  /* --- the calendar: every date that matters in a season, in order --------------
     level 'hs', 'college', 'nba' or 'all'. Each: { date, key, level, label } */
  function calendar(y) {
    var out = [];
    function add(t, key, level, label) { if (t) { out.push({ date: t, key: key, level: level, label: label }); } }
    if (y <= CLASS_OF - 1) {
      var h = highSchool(y);
      add(h.opening, 'hs-open', 'hs', 'High-school season opens');
      add(h.holiday, 'hs-holiday', 'hs', 'Holiday tournaments');
      add(h.regionals, 'hs-regionals', 'hs', 'Regionals');
      add(h.state, 'hs-state', 'hs', 'State finals');
      if (y === CLASS_OF - 1) {
        var c0 = college(y);
        add(c0.earlySigning, 'signing-early', 'hs', 'Early signing period: commit to a college');
        add(c0.lateSigning, 'signing-late', 'hs', 'Late signing period opens');
        add(c0.lateSigningEnd, 'signing-end', 'hs', 'Last day to sign');
        add(date(CLASS_OF, 6, 1), 'graduation', 'hs', 'Graduation, class of ' + CLASS_OF);
      }
    }
    if (y >= CLASS_OF) {
      var c = college(y);
      add(c.practice, 'col-practice', 'college', 'Midnight Madness: practice starts');
      add(c.opening, 'col-open', 'college', 'College season opens');
      add(c.confPlay, 'col-conf', 'college', 'Conference play');
      add(c.confTourney, 'col-conf-tourney', 'college', 'Conference tournaments');
      add(c.selection, 'col-selection', 'college', 'Selection Sunday');
      add(c.tourney, 'col-tourney', 'college', 'NCAA tournament');
      add(c.finalFour, 'col-final-four', 'college', 'Final Four');
      add(c.title, 'col-title', 'college', 'National championship');
    }
    if (y >= NBA_FIRST) {
      var n = nba(y);
      add(n.camp, 'nba-camp', 'nba', 'Training camps open');
      add(n.opening, 'nba-open', 'nba', 'Opening night (' + n.games + ' games)');
      add(n.allStar, 'nba-allstar', 'nba', 'All-Star Game');
      add(n.tradeDeadline, 'nba-deadline', 'nba', 'Trade deadline');
      add(n.end, 'nba-end', 'nba', 'Regular season ends');
      add(n.playoffs.start, 'nba-playoffs', 'nba', 'Playoffs start (first round best-of-' + n.playoffs.firstRound + ')');
      if (n.draft.year >= FIRST_DRAFT) {
        add(n.draft.earlyEntry, 'nba-early-entry', 'nba', 'Early-entry deadline: declare for the ' + n.draft.year + ' draft');
        add(n.lottery.date, 'nba-lottery', 'nba', 'Draft lottery');
        add(n.draft.withdraw, 'nba-withdraw', 'nba', 'Last day to withdraw from the draft');
      }
      add(n.playoffs.finalsEnd, 'nba-finals', 'nba', 'NBA Finals end');
      add(n.draft.date, 'nba-draft', 'nba', n.draft.year + ' NBA Draft');
      add(n.freeAgency, 'nba-fa', 'nba', 'Free agency opens');
    }
    /* the summer camps after the junior year (js/camps.js) */
    if (EGE.camps) { EGE.camps.calendar(y).forEach(function (e) { out.push(e); }); }
    return out.sort(function (a, b) { return a.date - b.date; });
  }

  /* --- weeks and two-week batches -------------------------------------------------
     Monday-to-Sunday weeks from the week of opening night to the last day of
     the level's season (NBA: the Finals). The sim publishes two weeks at a
     time (Simulation section): batch n = weeks 2n-1 and 2n. */
  function span(y, level) {
    if (level === 'hs') { var h = highSchool(y); return { start: h.opening, end: h.state, regularEnd: h.regionals }; }
    if (level === 'college') { var c = college(y); return { start: c.opening, end: c.title, regularEnd: c.confTourney }; }
    var n = nba(y);
    return { start: n.opening, end: n.playoffs.finalsEnd, regularEnd: n.end };
  }
  function weeks(y, level) {
    var s = span(y, level);
    var out = [];
    var monday = onOrBefore(s.start, 1);
    for (var i = 0; monday <= s.end; i += 1) {
      var sunday = addDays(monday, 6);
      out.push({ n: i + 1, start: monday, end: sunday, batch: Math.floor(i / 2) + 1,
        postseason: monday > s.regularEnd });
      monday = addDays(monday, 7);
    }
    return out;
  }
  function weekOf(y, level, t) {
    var ws = weeks(y, level);
    for (var i = 0; i < ws.length; i += 1) { if (t <= ws[i].end) { return t >= ws[i].start ? ws[i] : null; } }
    return null;
  }

  /* --- the season a date falls in -------------------------------------------------
     A season runs from July 1 to June 30, so the draft closes it. */
  function seasonOf(t) { return t.getUTCMonth() >= 6 ? t.getUTCFullYear() : t.getUTCFullYear() - 1; }

  /* --- one of the six in one season ---------------------------------------------------
     career: { born, highSchool, college, declared: { 1999: true },
               drafted: { year, pick, team } | null, undrafted: year | null }
     Returns { level: 'hs' | 'college' | 'nba' | 'fa' | 'pre', label, year,
               classYear, seasonsInCollege, seasonsInNba } */
  var CLASS_YEARS = ['Freshman', 'Sophomore', 'Junior', 'Senior'];
  function stage(career, y) {
    if (y < FIRST) { return { level: 'pre', label: 'Before the sim', year: y }; }
    if (y < CLASS_OF) {
      var hsYear = y === CLASS_OF - 1 ? 'Senior' : 'Junior';
      return { level: 'hs', label: 'High school ' + hsYear.toLowerCase(), classYear: hsYear, year: y };
    }
    var left = leftCollege(career);
    if (left === null || y < left) {
      var n = y - CLASS_OF;
      if (n < COLLEGE_YEARS) {
        return { level: 'college', label: 'College ' + CLASS_YEARS[n].toLowerCase(), classYear: CLASS_YEARS[n], year: y, seasonsInCollege: n + 1 };
      }
    }
    var draftYear = left === null ? CLASS_OF + COLLEGE_YEARS : left;
    if (career.drafted && y >= career.drafted.year) {
      return { level: 'nba', label: 'NBA season ' + (y - career.drafted.year + 1), year: y, seasonsInNba: y - career.drafted.year + 1 };
    }
    return { level: 'fa', label: 'Free agent', year: y, draftYear: draftYear };
  }

  /* the draft he left college for: the first season he declared and didn't
     take it back, or after his fourth season */
  function leftCollege(career) {
    var years = Object.keys(career.declared || {}).map(Number).filter(function (yr) { return career.declared[yr] === true; })
      .sort(function (a, b) { return a - b; });
    if (years.length) { return years[0]; }
    return null;
  }

  /* can he enter this draft, and by when? */
  function eligibility(career, draftYear) {
    var n = nba(draftYear - 1).draft;
    var seasonsDone = draftYear - CLASS_OF;
    var left = leftCollege(career);
    /* the NCAA let a player take his name out once; after that, declaring is for good */
    var withdrew = (career.withdrew || []).length > 0 ||
      Object.keys(career.declared || {}).some(function (yr) { return career.declared[yr] === 'withdrew'; });
    var out = { year: draftYear, earlyEntry: n.earlyEntry, withdraw: n.withdraw, draft: n.date, seasonsDone: seasonsDone };
    if (draftYear < FIRST_DRAFT) { out.status = 'too-early'; out.text = 'Not eligible until the ' + FIRST_DRAFT + ' draft.'; return out; }
    if (left !== null && left < draftYear) { out.status = 'gone'; out.text = 'Already left college for the ' + left + ' draft.'; return out; }
    if (seasonsDone >= COLLEGE_YEARS) { out.status = 'automatic'; out.text = 'Automatically in the ' + draftYear + ' draft after four college seasons.'; return out; }
    if (career.declared && career.declared[draftYear] === true) {
      out.status = 'declared';
      out.canWithdraw = !withdrew;
      out.text = 'Declared for the ' + draftYear + ' draft' + (out.canWithdraw ? '. He can still withdraw and go back to school until ' + fmt(n.withdraw) + '.' : '.');
      return out;
    }
    out.status = 'early';
    out.canReturn = !withdrew;
    out.text = 'Can declare as an early entrant until ' + fmt(n.earlyEntry) + (withdrew ? '. He already took his name out once, so this time it\'s for good.' : '. He can take his name back once, by ' + fmt(n.withdraw) + '.');
    return out;
  }

  /* --- where the site is -------------------------------------------------------------
     Until the league is live, the site shows a PREVIEW date (default: week
     12 of the six's rookie season, 1999-00, the sample the pages were built
     on). #timeline lets you jump to another point to see the site then. */
  var PREVIEW_KEY = 'ege.timeline.preview';
  var PREVIEWS = [
    { key: 'hs-junior', label: 'Junior year of high school', date: '1996-01-15' },
    { key: 'hs-summer', label: 'Summer 1996: after the junior year', date: '1996-06-15' },
    { key: 'hs-camp', label: 'Summer 1996: after the camps', date: '1996-08-05' },
    { key: 'signing', label: 'Senior year: signing day', date: '1996-11-13' },
    { key: 'hs-senior', label: 'Senior year: February', date: '1997-02-24' },
    { key: 'college-fr', label: 'Freshman season in college', date: '1998-01-26' },
    { key: 'declare', label: 'One-and-done: the 1998 early-entry window', date: '1998-04-10' },
    { key: 'rookie', label: 'NBA rookie season, week 12', date: '2000-01-17' }
  ];
  var DEFAULT_PREVIEW = 'rookie';

  /* live: the admin sets the date for everyone (league_state 'settings',
     js/neon.js); that wins over this browser's own pick */
  var forced = null;
  var forcedDate = null;
  /* live: any day the admin picks (publishing a week moves it on) */
  function forceDate(iso) {
    var t = parse(iso);
    if (!t || isNaN(t.getTime())) { return false; }
    forcedDate = t;
    applyNow();
    return true;
  }
  function force(key) {
    if (!PREVIEWS.some(function (p) { return p.key === key; })) { return false; }
    forced = key;
    forcedDate = null;
    applyNow();
    return true;
  }
  function previewKey() {
    if (forced) { return forced; }
    var k = null;
    try { k = window.localStorage.getItem(PREVIEW_KEY); } catch (e) { /* private mode */ }
    return PREVIEWS.some(function (p) { return p.key === k; }) ? k : DEFAULT_PREVIEW;
  }
  function setPreview(key) {
    try { window.localStorage.setItem(PREVIEW_KEY, key); } catch (e) { /* private mode */ }
  }

  /* the level a date is "in" for the six as a group, for the header */
  function now() {
    if (forcedDate) {
      var fy = seasonOf(forcedDate);
      return { key: 'date:' + iso(forcedDate), label: 'The league\'s date', date: forcedDate, year: fy, season: seasonLabel(fy), live: true };
    }
    var key = previewKey();
    var p = PREVIEWS.filter(function (x) { return x.key === key; })[0];
    var t = parse(p.date);
    var y = seasonOf(t);
    return { key: key, label: p.label, date: t, year: y, season: seasonLabel(y) };
  }

  /* what's happening on a date at a level: the week of the season, or the
     offseason (with the next thing on the calendar) */
  function status(t, level) {
    var y = seasonOf(t);
    var w = weekOf(y, level, t);
    if (w) { return { inSeason: true, week: w.n, batch: w.batch, postseason: w.postseason, year: y }; }
    var next = calendar(y).concat(calendar(y + 1)).filter(function (e) { return e.date >= t && (e.level === level || level === 'all'); })[0];
    return { inSeason: false, week: 0, year: y, next: next || null };
  }

  /* put the preview date into the site's settings before any page reads them */
  function applyNow() {
    var n = now();
    CFG.year = n.year;
    CFG.season = n.season;
    CFG.date = n.date;
    CFG.preview = n.key;
  }

  EGE.timeline = {
    first: FIRST,
    nbaFirst: NBA_FIRST,
    last: LAST,
    classOf: CLASS_OF,
    firstDraft: FIRST_DRAFT,
    collegeYears: COLLEGE_YEARS,
    lottery: LOTTERY,
    events: EVENTS,
    previews: PREVIEWS,
    date: date,
    parse: parse,
    iso: iso,
    fmt: fmt,
    addDays: addDays,
    daysBetween: daysBetween,
    seasonLabel: seasonLabel,
    seasonOf: seasonOf,
    nba: nba,
    college: college,
    highSchool: highSchool,
    calendar: calendar,
    span: span,
    weeks: weeks,
    weekOf: weekOf,
    stage: stage,
    leftCollege: leftCollege,
    eligibility: eligibility,
    now: now,
    status: status,
    previewKey: previewKey,
    setPreview: setPreview,
    force: force,
    forceDate: forceDate,
    forced: function () { return forcedDate ? iso(forcedDate) : forced; }
  };

  applyNow();
  /* live: the admin's date, once the database has answered, and again
     whenever it moves (a week published here or anywhere else) */
  if (EGE.neon) {
    var fromSettings = function () {
      var st = EGE.neon.leagueState('settings') || {};
      if (st.date) { forceDate(st.date); } else { force(st.preview || DEFAULT_PREVIEW); }
    };
    EGE.neon.onBoot = EGE.neon.onBoot || [];
    EGE.neon.onBoot.unshift(fromSettings);
    EGE.neon.onChange(function () { if (EGE.neon.live) { fromSettings(); } });
  }
}());
