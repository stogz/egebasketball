/* ==========================================================================
   EGE in the NBA: SAMPLE DATA
   Made-up numbers so the pages have something to show. Nothing here is a
   real sim result, except the six's hometowns and heights, which are their
   own picks. Teams, positions and jerseys stay TBD until the draft. When
   Neon is live, js/data.js reads the real tables for everything else.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};

  /* lean: the position the made-up ratings are shaped around (skills that
     position cares about come out higher). Not a real position: those stay
     TBD until the draft. born: the six graduate high school in 1997.
     color: his on the site, one of css/style.css section 1's.
     from and height (inches): what each of them asked for (Sam's form,
     2026-12-27); null is not decided yet, and shows as TBD. Height sets what
     each skill costs (js/economy.js, builds), and lean follows it. */
  var players = [
    { id: 'stogsdill', color: 'orange', born: 1979, first: 'Sam', last: 'Stogsdill', from: null, height: 84, base: 74, lean: 'C', trend: 3,
      stats: { gp: 38, min: 31.2, pts: 15.7, reb: 10.8, ast: 1.9, stl: 0.6, blk: 1.9, fg: 57.3, tp: 21.0, ts: 60.3 } },
    { id: 'stewart', color: 'red', born: 1979, first: 'Jaykeb', last: 'Stewart', from: 'Willits, CA', height: 73, base: 81, lean: 'PG', trend: 2,
      stats: { gp: 40, min: 34.0, pts: 24.9, reb: 6.3, ast: 3.8, stl: 1.6, blk: 0.7, fg: 48.8, tp: 36.2, ts: 57.9 } },
    { id: 'parr', color: 'cyan', born: 1979, first: 'Andrew', last: 'Parr', from: 'Wilmington, NC', height: 77, base: 78, lean: 'SG', trend: 1,
      stats: { gp: 39, min: 29.5, pts: 21.4, reb: 4.1, ast: 7.2, stl: 1.3, blk: 0.2, fg: 46.1, tp: 38.4, ts: 57.2 } },
    { id: 'clark', color: 'yellow', born: 1979, first: 'Cooper', last: 'Clark', from: 'Santa Monica, CA', height: 76, base: 76, lean: 'SG', trend: 0,
      stats: { gp: 40, min: 27.8, pts: 14.2, reb: 3.0, ast: 5.6, stl: 1.1, blk: 0.1, fg: 43.5, tp: 39.9, ts: 56.4 } },
    { id: 'hatch', color: 'purple', born: 1979, first: 'Paxon', last: 'Hatch', from: 'Seattle, WA', height: null, base: 72, lean: 'PF', trend: 2,
      stats: { gp: 36, min: 21.4, pts: 9.6, reb: 7.4, ast: 1.2, stl: 0.4, blk: 1.4, fg: 55.0, tp: 0, ts: 57.0 } },
    { id: 'vitel', color: 'pink', born: 1979, first: 'Isaac', last: 'Vitel', from: 'Bloomington, IL', height: 77, base: 79, lean: 'SF', trend: -1, injury: 'OUT 2 WKS · ANKLE',
      stats: { gp: 33, min: 30.1, pts: 18.3, reb: 5.5, ast: 2.7, stl: 1.4, blk: 0.5, fg: 47.0, tp: 35.1, ts: 55.8 } }
  ];

  /* standings: the sample league in js/league.js (1999-00 teams, made-up
     players), records after `games` games */
  var games = 40;

  /* this week's results for the six */
  var scores = [
    { player: 'stogsdill', result: 'W', score: '112–104', line: '24 PTS · 13 REB · 3 BLK' },
    { player: 'stewart', result: 'W', score: '118–99', line: '27 PTS · 8 REB' },
    { player: 'parr', result: 'L', score: '101–109', line: '21 PTS · 7 AST · 4 3PM' },
    { player: 'clark', result: 'W', score: '97–95', line: '12 PTS · 6 AST · GAME WINNER' },
    { player: 'hatch', result: 'L', score: '88–103', line: '8 PTS · 9 REB' },
    { player: 'vitel', result: '—', score: 'DNP', line: 'OUT · ANKLE' }
  ];

  var ticker = [
    'WEEK 12 IS OUT', 'STOGSDILL 24 PTS / 13 REB IN A WIN', 'STEWART HITS SILVER (81)',
    'VITEL OUT 2 WEEKS WITH AN ANKLE SPRAIN', 'CLARK GAME WINNER AT THE BUZZER', 'TRADE DEADLINE IN 3 WEEKS'
  ];

  var notifications = {
    league: [
      { id: 'n1', kind: 'league', icon: 'league', text: 'Week 12 is out. Five of the six played.', time: '2H' },
      { id: 'n2', kind: 'injury', icon: 'injury', text: 'Vitel is OUT 2 weeks with an ankle injury.', time: '2H' },
      { id: 'n3', kind: 'streak', icon: 'hot-streak', text: 'Stewart reached Silver (81 overall).', time: '1D' },
      { id: 'n4', kind: 'schedule', icon: 'schedule', text: 'Trade deadline is in 3 weeks.', time: '2D' }
    ],
    mine: [
      { id: 'm1', kind: 'xp', icon: 'xp', text: 'Week 12 paid you 26 XP and $78. Good game.', time: '2H' },
      { id: 'm4', kind: 'sponsor', icon: 'cash', text: 'Three sponsors want to sign you. See Sponsors on your Player Dashboard.', time: '5H' },
      { id: 'm2', kind: 'booster', icon: 'booster', text: 'Week 13 has an open booster slot.', time: '2H' },
      { id: 'm3', kind: 'streak', icon: 'hot-streak', text: 'You have scored 20+ in 4 straight.', time: '1D' }
    ]
  };

  /* weeks 1-16: opponents; weeks before the current one are played */
  var opponents = ['Utah', 'Miami', 'Denver', 'Chicago', 'Phoenix', 'Atlanta', 'Houston', 'Toronto',
    'Dallas', 'Orlando', 'Vancouver', 'Boston', 'Portland', 'New York', 'Sacramento', 'Detroit'];

  EGE.sample = {
    players: players,
    games: games,
    scores: scores,
    ticker: ticker,
    notifications: notifications,
    opponents: opponents,
    /* a mid-season rookie's wallet: XP buys ratings and boosters, cash buys cards */
    startXp: 600,
    startCash: 1500
  };
}());
