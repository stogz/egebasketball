/* ==========================================================================
   EGE in the NBA: the 29 (then 30) franchises and their front offices
   Years are the season's first year: 1997 means 1997-98, the six's senior
   year of high school is 1996-97 and their first college season is 1997-98.

   Moves and renames from 1996 on (1996-97, the season before the sim, can be
   looked back at: js/season-1996.js):
     Washington Bullets -> Wizards (1997)
     Vancouver Grizzlies -> Memphis (2001)    Charlotte Hornets -> New Orleans (2002)
     Charlotte Bobcats join (2004)            New Orleans moves to the West (2004)
     Seattle SuperSonics -> Oklahoma City Thunder (2008)
     New Jersey Nets -> Brooklyn (2012)       Hornets -> Pelicans (2013)
     Bobcats -> Charlotte Hornets (2014)

   Every front office has one theme that never changes (Sam: the Spurs have
   always valued defense, the Pistons are gritty and hustle-first, the
   Warriors always value shooting). `boosts` are identity options the front
   office reaches for four times as often as a normal team; see
   js/identities.js. Coaches and identities change; the theme doesn't.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};

  /* id, [[from year, city, name, abbr], ...], [[from year, conference], ...], first year, theme */
  var LIST = [
    ['atl', [[1997, 'Atlanta', 'Hawks', 'ATL']], [[1997, 'East']], 1997,
      ['Athletic wings', 'Long, bouncy wings who attack the rim.', ['rim_pressure', 'isolation', 'vertical']]],
    ['bos', [[1997, 'Boston', 'Celtics', 'BOS']], [[1997, 'East']], 1997,
      ['Banner defense', 'Team defense and unselfish ball movement, the old Celtic way.', ['help_recover', 'distributed', 'matchup']]],
    ['nop', [[1997, 'Charlotte', 'Hornets', 'CHH'], [2002, 'New Orleans', 'Hornets', 'NOH'], [2013, 'New Orleans', 'Pelicans', 'NOP']],
      [[1997, 'East'], [2004, 'West']], 1997,
      ['Point-guard driven', 'Hands the keys to a lead guard and runs everything through the point.', ['pnr', 'heliocentric', 'drive_kick']]],
    ['chi', [[1997, 'Chicago', 'Bulls', 'CHI']], [[1997, 'East']], 1997,
      ['Triangle roots', 'Reads, cuts and passing from the Triangle days, plus tough perimeter D.', ['motion', 'read_react', 'perimeter_lockdown']]],
    ['cle', [[1997, 'Cleveland', 'Cavaliers', 'CLE']], [[1997, 'East']], 1997,
      ['Defensive grind', 'Slows the game down and makes every basket a fight.', ['slow', 'paint', 'two_big']]],
    ['dal', [[1997, 'Dallas', 'Mavericks', 'DAL']], [[1997, 'West']], 1997,
      ['Offensive innovators', 'First to try new ideas on offense, especially stretch bigs.', ['mismatch', 'three_level', 'four_out']]],
    ['den', [[1997, 'Denver', 'Nuggets', 'DEN']], [[1997, 'West']], 1997,
      ['Altitude pace', 'Runs visitors out of the building a mile up.', ['fast', 'quick', 'rim_pressure']]],
    ['det', [[1997, 'Detroit', 'Pistons', 'DET']], [[1997, 'East']], 1997,
      ['Gritty hustle', 'Physical, scrappy, wins the 50/50 balls.', ['physical', 'second_chance', 'help_recover']]],
    ['gsw', [[1997, 'Golden State', 'Warriors', 'GSW']], [[1997, 'West']], 1997,
      ['Shooters first', 'Has always valued three-point shooting over everything.', ['three_volume', 'three_level', 'five_out', 'fast']]],
    ['hou', [[1997, 'Houston', 'Rockets', 'HOU']], [[1997, 'West']], 1997,
      ['Inside-out, then by the numbers', 'Built on great bigs, and first in line for analytics once they arrive.', ['analytics', 'interior', 'inside_out']]],
    ['ind', [[1997, 'Indiana', 'Pacers', 'IND']], [[1997, 'East']], 1997,
      ['Shot-making and size', 'Runs shooters off screens around a big front line.', ['set_play', 'midrange', 'two_big']]],
    ['lac', [[1997, 'Los Angeles', 'Clippers', 'LAC']], [[1997, 'West']], 1997,
      ['Patient rebuilders', 'Builds through the draft and lives with the growing pains.', ['adaptive', 'read_react', 'balanced']]],
    ['lal', [[1997, 'Los Angeles', 'Lakers', 'LAL']], [[1997, 'West']], 1997,
      ['Star power', 'Chases superstars and lets them run the show.', ['heliocentric', 'dual_star', 'interior']]],
    ['mia', [[1997, 'Miami', 'Heat', 'MIA']], [[1997, 'East']], 1997,
      ['Culture and conditioning', 'The best-conditioned team in the league, and the most physical.', ['physical', 'perimeter_lockdown', 'set_play']]],
    ['mil', [[1997, 'Milwaukee', 'Bucks', 'MIL']], [[1997, 'East']], 1997,
      ['Scorers\' showcase', 'Built around big-time shot makers.', ['three_level', 'isolation', 'midrange']]],
    ['min', [[1997, 'Minnesota', 'Timberwolves', 'MIN']], [[1997, 'West']], 1997,
      ['Versatile forwards', 'Builds around long, skilled forwards who do everything.', ['positionless', 'mismatch', 'interior_hub']]],
    ['bkn', [[1997, 'New Jersey', 'Nets', 'NJN'], [2012, 'Brooklyn', 'Nets', 'BKN']], [[1997, 'East']], 1997,
      ['Push the pace', 'Gets stops and runs.', ['fast', 'turnovers', 'drive_kick']]],
    ['nyk', [[1997, 'New York', 'Knicks', 'NYK']], [[1997, 'East']], 1997,
      ['Bruising physicality', 'Two bigs, hard fouls, low scores.', ['physical', 'two_big', 'slow']]],
    ['orl', [[1997, 'Orlando', 'Magic', 'ORL']], [[1997, 'East']], 1997,
      ['Build around the big', 'Finds a franchise center and surrounds the post with shooters.', ['inside_out', 'interior', 'rim_protection']]],
    ['phi', [[1997, 'Philadelphia', '76ers', 'PHI']], [[1997, 'East']], 1997,
      ['Fearless scorers', 'Gives the ball to a fearless scorer and gets out of the way.', ['isolation', 'heliocentric', 'turnovers']]],
    ['phx', [[1997, 'Phoenix', 'Suns', 'PHX']], [[1997, 'West']], 1997,
      ['Run and gun', 'Seven seconds or less, before anyone called it that.', ['quick', 'fast', 'pnr', 'drive_kick']]],
    ['por', [[1997, 'Portland', 'Trail Blazers', 'POR']], [[1997, 'West']], 1997,
      ['Length and depth', 'Deep benches of long, interchangeable players.', ['matchup', 'adaptive', 'distributed']]],
    ['sac', [[1997, 'Sacramento', 'Kings', 'SAC']], [[1997, 'West']], 1997,
      ['Passing big men', 'Princeton-style cutting with bigs who pass like guards.', ['interior_hub', 'motion', 'three_level']]],
    ['sas', [[1997, 'San Antonio', 'Spurs', 'SAS']], [[1997, 'West']], 1997,
      ['Defense above all', 'Has always valued defense over everything.', ['rim_protection', 'help_recover', 'paint', 'distributed']]],
    ['okc', [[1997, 'Seattle', 'SuperSonics', 'SEA'], [2008, 'Oklahoma City', 'Thunder', 'OKC']], [[1997, 'West']], 1997,
      ['Pressure defense', 'Pressures the ball for 94 feet and runs off turnovers.', ['turnovers', 'fast', 'vertical']]],
    ['tor', [[1997, 'Toronto', 'Raptors', 'TOR']], [[1997, 'East']], 1997,
      ['Athletic upside', 'Bets on athletes with high ceilings.', ['rim_pressure', 'vertical', 'isolation']]],
    ['uta', [[1997, 'Utah', 'Jazz', 'UTA']], [[1997, 'West']], 1997,
      ['System basketball', 'Pick-and-roll, set plays and screens that hurt.', ['pnr', 'set_play', 'physical']]],
    ['mem', [[1997, 'Vancouver', 'Grizzlies', 'VAN'], [2001, 'Memphis', 'Grizzlies', 'MEM']], [[1997, 'West']], 1997,
      ['Grit and grind', 'Slow, physical and built through the post.', ['physical', 'interior', 'slow']]],
    ['was', [[1996, 'Washington', 'Bullets', 'WSB'], [1997, 'Washington', 'Wizards', 'WAS']], [[1997, 'East']], 1997,
      ['Big-guard creators', 'Builds around guards who create their own shot.', ['pnr', 'isolation', 'balanced']]],
    ['cha', [[2004, 'Charlotte', 'Bobcats', 'CHA'], [2014, 'Charlotte', 'Hornets', 'CHA']], [[2004, 'East']], 2004,
      ['Expansion builders', 'Starts from scratch and stays flexible.', ['adaptive', 'balanced', 'read_react']]]
  ];

  /* how 1996-97, the last season before the sim, really ended: each
     conference in its final order (ties by the NBA's tiebreakers) */
  var FINISH_1996 = {
    East: [['chi', 69, 13], ['mia', 61, 21], ['nyk', 57, 25], ['atl', 56, 26], ['det', 54, 28], ['nop', 54, 28], ['orl', 45, 37], ['was', 44, 38],
      ['cle', 42, 40], ['ind', 39, 43], ['mil', 33, 49], ['tor', 30, 52], ['bkn', 26, 56], ['phi', 22, 60], ['bos', 15, 67]],
    West: [['uta', 64, 18], ['okc', 57, 25], ['hou', 57, 25], ['lal', 56, 26], ['por', 49, 33], ['min', 40, 42], ['phx', 40, 42], ['lac', 36, 46],
      ['sac', 34, 48], ['gsw', 30, 52], ['dal', 24, 58], ['den', 21, 61], ['sas', 20, 62], ['mem', 14, 68]]
  };

  function at(list, year) {
    var pick = list[0];
    list.forEach(function (row) { if (year >= row[0]) { pick = row; } });
    return pick;
  }

  var ALL = LIST.map(function (row) {
    return { id: row[0], names: row[1], confs: row[2], since: row[3],
      theme: { label: row[4][0], blurb: row[4][1], boosts: row[4][2] } };
  });
  var BY_ID = {};
  ALL.forEach(function (f) { BY_ID[f.id] = f; });

  /* the franchises that play in a season, with that season's name */
  function plays(f, year) { return year >= f.since || (year === 1996 && f.since === 1997); }
  function forSeason(year) {
    return ALL.filter(function (f) { return plays(f, year); }).map(function (f) {
      var n = at(f.names, year);
      return { id: f.id, city: n[1], name: n[2], abbr: n[3], full: n[1] + ' ' + n[2], conf: at(f.confs, year)[1], theme: f.theme };
    });
  }

  /* a team in a season, for its address: 'lal98' is the 1997-98 Lakers, by
     the letters it went by then, so one franchise goes sea08, okc09 */
  function code(id, year) {
    return at(BY_ID[id].names, year)[3].toLowerCase() + ('0' + (year + 1) % 100).slice(-2);
  }
  /* 'lal98' -> { id: 'lal', year: 1997 }; 'lal' -> { id: 'lal', year: null };
     null if there's no such team. Another era's letters work too (sea10 is
     the 2009-10 Thunder), and so do a city's (cha98: the Charlotte Hornets) */
  function parse(text) {
    var m = /^([a-z]{3})(\d\d)?$/.exec(String(text).toLowerCase());
    if (!m) { return null; }
    var year = m[2] ? (Number(m[2]) >= 90 ? 1900 : 2000) + Number(m[2]) - 1 : null;
    var there = ALL.filter(function (f) { return year === null || plays(f, year); });
    var tests = [
      function (f) { return year !== null && at(f.names, year)[3].toLowerCase() === m[1]; },
      function (f) { return f.id === m[1]; },
      function (f) { return f.names.some(function (n) { return n[3].toLowerCase() === m[1]; }); },
      function (f) { return year !== null && at(f.names, year)[1].slice(0, 3).toLowerCase() === m[1]; }
    ];
    for (var i = 0; i < tests.length; i += 1) {
      var hit = there.filter(tests[i])[0];
      if (hit) { return { id: hit.id, year: year }; }
    }
    return null;
  }

  EGE.franchises = { all: ALL, byId: BY_ID, forSeason: forSeason, plays: plays, code: code, parse: parse, firstSeason: 1997, finish1996: FINISH_1996 };
}());
