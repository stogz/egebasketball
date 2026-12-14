/* ==========================================================================
   EGE in the NBA: SAMPLE DATA
   Made-up numbers so the pages have something to show. Nothing here is a
   real sim result. Teams, positions, heights and jerseys stay TBD until the
   draft. When Neon is live, js/data.js reads the real tables instead and
   this file can go.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};

  /* archetype: how each rating group leans from the player's base overall */
  var ARCH = {
    guard: { shooting: 6, range: 5, defense: -4, iq: 7, athletics: 2, rebounding: -9, finishing: 1 },
    wing:  { shooting: 3, range: 2, defense: 4, iq: -1, athletics: 3, rebounding: -2, finishing: 2 },
    big:   { shooting: -8, range: -6, defense: 6, iq: -4, athletics: 0, rebounding: 10, finishing: 4 }
  };

  var players = [
    { id: 'stogsdill', first: 'Sam', last: 'Stogsdill', base: 74, arch: 'guard', trend: 3,
      stats: { gp: 38, min: 31.2, pts: 21.4, reb: 4.1, ast: 7.2, stl: 1.3, blk: 0.2, fg: 46.1, tp: 38.4 } },
    { id: 'stewart', first: 'Jaykeb', last: 'Stewart', base: 81, arch: 'wing', trend: 2,
      stats: { gp: 40, min: 34.0, pts: 24.9, reb: 6.3, ast: 3.8, stl: 1.6, blk: 0.7, fg: 48.8, tp: 36.2 } },
    { id: 'parr', first: 'Andrew', last: 'Parr', base: 78, arch: 'big', trend: 1,
      stats: { gp: 39, min: 29.5, pts: 15.7, reb: 10.8, ast: 1.9, stl: 0.6, blk: 1.9, fg: 57.3, tp: 21.0 } },
    { id: 'clark', first: 'Cooper', last: 'Clark', base: 76, arch: 'guard', trend: 0,
      stats: { gp: 40, min: 27.8, pts: 14.2, reb: 3.0, ast: 5.6, stl: 1.1, blk: 0.1, fg: 43.5, tp: 39.9 } },
    { id: 'hatch', first: 'Paxon', last: 'Hatch', base: 72, arch: 'big', trend: 2,
      stats: { gp: 36, min: 21.4, pts: 9.6, reb: 7.4, ast: 1.2, stl: 0.4, blk: 1.4, fg: 55.0, tp: 0 } },
    { id: 'vitel', first: 'Isaac', last: 'Vitel', base: 79, arch: 'wing', trend: -1, injury: 'OUT 2 WKS · ANKLE',
      stats: { gp: 33, min: 30.1, pts: 18.3, reb: 5.5, ast: 2.7, stl: 1.4, blk: 0.5, fg: 47.0, tp: 35.1 } }
  ];

  /* standings after week 12 */
  var east = [
    ['Boston', 30, 10], ['New York', 28, 12], ['Cleveland', 27, 13], ['Milwaukee', 25, 15], ['Orlando', 23, 17],
    ['Philadelphia', 22, 18], ['Miami', 21, 19], ['Indiana', 20, 20], ['Atlanta', 19, 21], ['Chicago', 18, 22],
    ['Toronto', 16, 24], ['Detroit', 15, 25], ['Brooklyn', 13, 27], ['Charlotte', 11, 29], ['Washington', 8, 32]
  ];
  var west = [
    ['Oklahoma City', 31, 9], ['Denver', 28, 12], ['Minnesota', 26, 14], ['Dallas', 25, 15], ['Phoenix', 23, 17],
    ['LA Clippers', 22, 18], ['Sacramento', 21, 19], ['LA Lakers', 21, 19], ['Golden State', 20, 20], ['Houston', 19, 21],
    ['New Orleans', 17, 23], ['Memphis', 16, 24], ['Utah', 13, 27], ['San Antonio', 12, 28], ['Portland', 10, 30]
  ];

  /* this week's results for the six */
  var scores = [
    { player: 'stogsdill', result: 'W', score: '112–104', line: '31 PTS · 7 AST · 4 3PM' },
    { player: 'stewart', result: 'W', score: '118–99', line: '27 PTS · 8 REB' },
    { player: 'parr', result: 'L', score: '101–109', line: '14 PTS · 13 REB · 3 BLK' },
    { player: 'clark', result: 'W', score: '97–95', line: '12 PTS · 6 AST · GAME WINNER' },
    { player: 'hatch', result: 'L', score: '88–103', line: '8 PTS · 9 REB' },
    { player: 'vitel', result: '—', score: 'DNP', line: 'OUT · ANKLE' }
  ];

  var ticker = [
    'WEEK 12 IS OUT', 'STOGSDILL 31 PTS / 7 AST IN A WIN', 'STEWART HITS SILVER (81)',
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
      { id: 'm1', kind: 'credits', icon: 'credits', text: 'Week 12 paid you ¢18.', time: '2H' },
      { id: 'm2', kind: 'booster', icon: 'booster', text: 'Week 13 has an open booster slot.', time: '2H' },
      { id: 'm3', kind: 'streak', icon: 'hot-streak', text: 'You have scored 20+ in 4 straight.', time: '1D' }
    ]
  };

  /* weeks 1-16: opponents; weeks before the current one are played */
  var opponents = ['Utah', 'Miami', 'Denver', 'Chicago', 'Phoenix', 'Atlanta', 'Houston', 'Toronto',
    'Dallas', 'Orlando', 'Memphis', 'Boston', 'Portland', 'New York', 'Sacramento', 'Detroit'];

  EGE.sample = {
    archetypes: ARCH,
    players: players,
    east: east,
    west: west,
    scores: scores,
    ticker: ticker,
    notifications: notifications,
    opponents: opponents,
    startCredits: 140,
    startDiamonds: 6
  };
}());
