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
     from, height (inches) and weight (pounds): what each of them asked for;
     null is not decided yet, and shows as TBD. Height is the one he has in
     the NBA. It sets what each skill costs from the start (js/economy.js,
     builds), and lean follows it. grows: how tall he is before that, in
     1995-96 and 1996-97 (high school) and 1997-98. Weight is only for show. */
  var players = [
    { id: 'stogsdill', color: 'orange', born: 1979, first: 'Sam', last: 'Stogsdill', from: 'Chicago, IL', height: 84, grows: [77, 80, 82], weight: null, base: 74, lean: 'C', trend: 3,
      stats: { gp: 38, min: 31.2, pts: 15.7, reb: 10.8, ast: 1.9, stl: 0.6, blk: 1.9, fg: 57.3, tp: 21.0, ts: 60.3 } },
    { id: 'stewart', color: 'red', born: 1979, first: 'Jaykeb', last: 'Stewart', from: 'Willits, CA', height: 73, grows: [70, 71, 72], weight: null, base: 81, lean: 'PG', trend: 2,
      stats: { gp: 40, min: 34.0, pts: 24.9, reb: 6.3, ast: 3.8, stl: 1.6, blk: 0.7, fg: 48.8, tp: 36.2, ts: 57.9 } },
    { id: 'parr', color: 'cyan', born: 1979, first: 'Andrew', last: 'Parr', from: 'Wilmington, NC', height: 80, grows: [76, 78, 79], weight: null, base: 78, lean: 'SG', trend: 1,
      stats: { gp: 39, min: 29.5, pts: 21.4, reb: 4.1, ast: 7.2, stl: 1.3, blk: 0.2, fg: 46.1, tp: 38.4, ts: 57.2 } },
    { id: 'clark', color: 'yellow', born: 1979, first: 'Cooper', last: 'Clark', from: 'Santa Monica, CA', height: 76, grows: [73, 74, 75], weight: null, base: 76, lean: 'SG', trend: 0,
      stats: { gp: 40, min: 27.8, pts: 14.2, reb: 3.0, ast: 5.6, stl: 1.1, blk: 0.1, fg: 43.5, tp: 39.9, ts: 56.4 } },
    { id: 'hatch', color: 'purple', born: 1979, first: 'Paxon', last: 'Hatch', from: 'Seattle, WA', height: 82, grows: [78, 80, 81], weight: null, base: 72, lean: 'PF', trend: 2,
      stats: { gp: 36, min: 21.4, pts: 9.6, reb: 7.4, ast: 1.2, stl: 0.4, blk: 1.4, fg: 55.0, tp: 0, ts: 57.0 } },
    { id: 'vitel', color: 'pink', born: 1979, first: 'Isaac', last: 'Vitel', from: 'Bloomington, IL', height: 77, grows: [74, 75, 76], weight: null, base: 79, lean: 'SF', trend: -1, injury: 'OUT 2 WKS · ANKLE',
      stats: { gp: 33, min: 30.1, pts: 18.3, reb: 5.5, ast: 2.7, stl: 1.4, blk: 0.5, fg: 47.0, tp: 35.1, ts: 55.8 } }
  ];

  /* standings: the sample league in js/league.js (1999-00 teams, made-up
     players), records after `games` games */
  var games = 40;

  /* this week's results for the six. box is what EGE.economy.gameScore()
     reads, to pick the performance of the week */
  var scores = [
    { player: 'stogsdill', result: 'W', score: '112–104', opp: 'vs Utah', line: '24 PTS · 13 REB · 3 BLK',
      box: { pts: 24, fgm: 10, fga: 15, ftm: 4, fta: 6, oreb: 4, dreb: 9, ast: 1, stl: 0, blk: 3, tov: 2, pf: 3 } },
    { player: 'stewart', result: 'W', score: '118–99', opp: 'vs Miami', line: '27 PTS · 8 REB · 4 AST',
      box: { pts: 27, fgm: 10, fga: 19, ftm: 4, fta: 5, oreb: 1, dreb: 7, ast: 4, stl: 1, blk: 0, tov: 4, pf: 2 } },
    { player: 'parr', result: 'L', score: '101–109', opp: '@ Chicago', line: '21 PTS · 7 AST · 4 3PM',
      box: { pts: 21, fgm: 8, fga: 18, ftm: 1, fta: 2, oreb: 0, dreb: 3, ast: 7, stl: 1, blk: 0, tov: 3, pf: 2 } },
    { player: 'clark', result: 'W', score: '97–95', opp: '@ Boston', line: '12 PTS · 6 AST · GAME WINNER',
      box: { pts: 12, fgm: 5, fga: 12, ftm: 0, fta: 0, oreb: 0, dreb: 2, ast: 6, stl: 1, blk: 0, tov: 1, pf: 1 } },
    { player: 'hatch', result: 'L', score: '88–103', opp: 'vs Orlando', line: '8 PTS · 9 REB',
      box: { pts: 8, fgm: 4, fga: 7, ftm: 0, fta: 0, oreb: 3, dreb: 6, ast: 1, stl: 0, blk: 1, tov: 1, pf: 4 } },
    { player: 'vitel', result: '—', score: 'DNP', opp: '@ Denver', line: 'OUT · ANKLE', box: null }
  ];

  /* the league's headlines, newest first */
  var news = [
    { icon: 'league', color: 'yellow', text: 'Clark hits the game winner in Boston.', time: '2 hours ago' },
    { icon: 'injury', color: 'red', text: 'Vitel is out 2 weeks with his ankle.', time: '2 hours ago' },
    { icon: 'hot-streak', color: 'orange', text: 'Stogsdill beats Utah with 24 and 13.', time: '3 hours ago' },
    { icon: 'training', color: 'pink', text: 'Stewart climbs to 81 overall.', time: '1 day ago' },
    { icon: 'schedule', color: 'cyan', text: 'The trade deadline is 3 weeks away.', time: '2 days ago' }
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
    news: news,
    ticker: ticker,
    notifications: notifications,
    opponents: opponents,
    /* a mid-season rookie's wallet: XP buys ratings and boosters, cash buys cards */
    startXp: 600,
    startCash: 1500
  };
}());
