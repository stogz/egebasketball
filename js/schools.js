/* ==========================================================================
   EGE in the NBA: schools. The six's high schools, the college programs
   of 1996-97 that can recruit them, and how offers come in.

   HIGH SCHOOLS are the six's own picks: Paxon at Rainier Beach in Seattle,
   Isaac at Bloomington, Cooper at Santa Monica (Samohi), Jaykeb at Willits,
   Sam at Morgan Park in Chicago, and Andrew at Mount Zion in Durham, N.C.,
   with Tracy McGrady (who really came for his senior year, 1996-97).
   `undecided` (no city or state, opponents TBD) is for one who hasn't
   picked, so nothing on the site guesses; nobody is on it now.
   Each school's opponents are its league and its neighbors, the league
   first; they're names on a schedule, not the real 1995-97 one. Mount Zion
   played all over the country: first schools it met or shared a tournament
   with around then, then others of its kind.

   COLLEGES: Division I programs with their 1996-97 conference and a
   prestige from 1 to 5 (5: the blue bloods of the 90s, Kentucky, Duke,
   North Carolina, Kansas, UCLA, Arizona, UConn). Prestige decides who can
   recruit whom: a 5 goes after top-25 recruits only, a 2 takes who it can
   get, mostly from its own region.

   RECRUITING (senior year, 1996-97): offers come from Rep (js/highschool.js:
   what recruiters think of you, from your junior year on), and move with it
   through the senior year. Commit in the early signing period (Nov 13-20,
   1996) or the late one (Apr 9 - May 15, 1997).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};

  var HIGH_SCHOOLS = {
    rainierbeach: { id: 'rainierbeach', name: 'Rainier Beach High School', short: 'Rainier Beach', mascot: 'Vikings',
      city: 'Seattle', state: 'WA', league: 'Metro League', region: 'west',
      opponents: ['Garfield', 'O\'Dea', 'Franklin', 'Seattle Prep', 'Blanchet', 'Chief Sealth', 'Cleveland', 'Ballard',
        'Roosevelt', 'Nathan Hale', 'Ingraham', 'West Seattle', 'Eastside Catholic', 'Lakeside', 'Renton', 'Sammamish'] },
    bloomington: { id: 'bloomington', name: 'Bloomington High School', short: 'Bloomington', mascot: 'Purple Raiders',
      city: 'Bloomington', state: 'IL', league: 'Big Twelve Conference', region: 'midwest',
      opponents: ['Normal Community', 'Peoria Richwoods', 'Champaign Central', 'Champaign Centennial', 'Danville', 'Urbana',
        'Decatur Eisenhower', 'Decatur MacArthur', 'Peoria Manual', 'Peoria Central', 'Normal West', 'Pekin', 'Springfield Southeast',
        'Moline', 'Galesburg', 'Quincy'] },
    santamonica: { id: 'santamonica', name: 'Santa Monica High School', short: 'Santa Monica', mascot: 'Vikings',
      city: 'Santa Monica', state: 'CA', league: 'Ocean League', region: 'west',
      opponents: ['Beverly Hills', 'Inglewood', 'Morningside', 'Hawthorne', 'Culver City', 'Leuzinger', 'Venice', 'Palisades',
        'Westchester', 'University', 'Crossroads', 'St. Monica', 'Redondo Union', 'Mira Costa', 'Torrance', 'El Segundo'] },
    mountzion: { id: 'mountzion', name: 'Mount Zion Christian Academy', short: 'Mount Zion', mascot: 'Mighty Warriors',
      city: 'Durham', state: 'NC', league: 'Independent', region: 'southeast',
      opponents: ['Atlantic Shores Christian', 'Oak Hill Academy', 'Harvard-Westlake', 'Dominguez', 'Southern Lab', 'St. John\'s Prospect Hall', 'Laurinburg Institute', 'Fork Union',
        'Hargrave Military', 'St. Frances Academy', 'Dudley', 'St. Anthony', 'La Salle Academy', 'Cedar Grove', 'Maine Central Institute', 'Victory Christian'] },
    morganpark: { id: 'morganpark', name: 'Morgan Park High School', short: 'Morgan Park', mascot: 'Mustangs',
      city: 'Chicago', state: 'IL', league: 'Chicago Public League', region: 'midwest',
      opponents: ['Simeon', 'Carver', 'Bogan', 'Harlan', 'Chicago Vocational', 'Julian', 'Corliss', 'Fenger',
        'Hirsch', 'South Shore', 'Kenwood', 'Dunbar', 'King', 'Westinghouse', 'Whitney Young', 'Farragut'] },
    willits: { id: 'willits', name: 'Willits High School', short: 'Willits', mascot: 'Wolverines',
      city: 'Willits', state: 'CA', league: 'North Central League I', region: 'west',
      opponents: ['Fort Bragg', 'Ukiah', 'Kelseyville', 'Clear Lake', 'Lower Lake', 'Middletown', 'Cloverdale', 'St. Helena',
        'Mendocino', 'Laytonville', 'Point Arena', 'Anderson Valley', 'Potter Valley', 'Round Valley', 'Healdsburg', 'Calistoga'] },
    undecided: { id: 'undecided', undecided: true, name: 'High school undecided', short: 'Undecided', mascot: '',
      city: '', state: '', league: 'TBD', region: null,
      opponents: ['TBD', 'TBD', 'TBD', 'TBD', 'TBD', 'TBD', 'TBD', 'TBD', 'TBD', 'TBD', 'TBD', 'TBD', 'TBD', 'TBD', 'TBD', 'TBD'] }
  };

  /* which school each of the six goes to */
  var SIX_SCHOOLS = { stogsdill: 'morganpark', hatch: 'rainierbeach', vitel: 'bloomington', parr: 'mountzion', clark: 'santamonica', stewart: 'willits' };

  /* region by state, for who recruits where */
  var REGION = {
    IL: 'midwest', IN: 'midwest', OH: 'midwest', MI: 'midwest', WI: 'midwest', MN: 'midwest', IA: 'midwest', MO: 'midwest',
    KS: 'plains', NE: 'plains', OK: 'plains', TX: 'plains', CO: 'plains',
    KY: 'southeast', TN: 'southeast', NC: 'southeast', SC: 'southeast', GA: 'southeast', FL: 'southeast', AL: 'southeast',
    MS: 'southeast', LA: 'southeast', AR: 'southeast', VA: 'southeast', MD: 'east', DC: 'east', WV: 'east',
    NY: 'east', PA: 'east', NJ: 'east', CT: 'east', MA: 'east', RI: 'east',
    CA: 'west', AZ: 'west', OR: 'west', WA: 'west', UT: 'west', NM: 'west', NV: 'west', HI: 'west', WY: 'west'
  };

  /* id, name, conference (1996-97), state, prestige */
  var LIST = [
    ['duke', 'Duke', 'ACC', 'NC', 5], ['unc', 'North Carolina', 'ACC', 'NC', 5], ['maryland', 'Maryland', 'ACC', 'MD', 4],
    ['wakeforest', 'Wake Forest', 'ACC', 'NC', 4], ['clemson', 'Clemson', 'ACC', 'SC', 3], ['gatech', 'Georgia Tech', 'ACC', 'GA', 3],
    ['virginia', 'Virginia', 'ACC', 'VA', 3], ['ncstate', 'NC State', 'ACC', 'NC', 2], ['fsu', 'Florida State', 'ACC', 'FL', 2],
    ['uconn', 'Connecticut', 'Big East', 'CT', 5], ['syracuse', 'Syracuse', 'Big East', 'NY', 4], ['georgetown', 'Georgetown', 'Big East', 'DC', 4],
    ['villanova', 'Villanova', 'Big East', 'PA', 3], ['stjohns', 'St. John\'s', 'Big East', 'NY', 3], ['bc', 'Boston College', 'Big East', 'MA', 3],
    ['providence', 'Providence', 'Big East', 'RI', 2], ['setonhall', 'Seton Hall', 'Big East', 'NJ', 2], ['miami', 'Miami', 'Big East', 'FL', 2],
    ['pitt', 'Pittsburgh', 'Big East', 'PA', 2], ['wvu', 'West Virginia', 'Big East', 'WV', 2], ['notredame', 'Notre Dame', 'Big East', 'IN', 2],
    ['msu', 'Michigan State', 'Big Ten', 'MI', 4], ['michigan', 'Michigan', 'Big Ten', 'MI', 4], ['indiana', 'Indiana', 'Big Ten', 'IN', 4],
    ['purdue', 'Purdue', 'Big Ten', 'IN', 3], ['illinois', 'Illinois', 'Big Ten', 'IL', 3], ['iowa', 'Iowa', 'Big Ten', 'IA', 3],
    ['minnesota', 'Minnesota', 'Big Ten', 'MN', 3], ['ohiostate', 'Ohio State', 'Big Ten', 'OH', 3], ['wisconsin', 'Wisconsin', 'Big Ten', 'WI', 2],
    ['pennstate', 'Penn State', 'Big Ten', 'PA', 2], ['northwestern', 'Northwestern', 'Big Ten', 'IL', 1],
    ['kansas', 'Kansas', 'Big 12', 'KS', 5], ['okstate', 'Oklahoma State', 'Big 12', 'OK', 3], ['oklahoma', 'Oklahoma', 'Big 12', 'OK', 3],
    ['texas', 'Texas', 'Big 12', 'TX', 3], ['missouri', 'Missouri', 'Big 12', 'MO', 3], ['iowastate', 'Iowa State', 'Big 12', 'IA', 3],
    ['texastech', 'Texas Tech', 'Big 12', 'TX', 2], ['colorado', 'Colorado', 'Big 12', 'CO', 2], ['nebraska', 'Nebraska', 'Big 12', 'NE', 2],
    ['kstate', 'Kansas State', 'Big 12', 'KS', 2], ['baylor', 'Baylor', 'Big 12', 'TX', 1], ['tamu', 'Texas A&M', 'Big 12', 'TX', 1],
    ['kentucky', 'Kentucky', 'SEC', 'KY', 5], ['arkansas', 'Arkansas', 'SEC', 'AR', 4], ['southcarolina', 'South Carolina', 'SEC', 'SC', 3],
    ['msstate', 'Mississippi State', 'SEC', 'MS', 3], ['georgia', 'Georgia', 'SEC', 'GA', 3], ['florida', 'Florida', 'SEC', 'FL', 3],
    ['tennessee', 'Tennessee', 'SEC', 'TN', 2], ['alabama', 'Alabama', 'SEC', 'AL', 2], ['lsu', 'LSU', 'SEC', 'LA', 2],
    ['auburn', 'Auburn', 'SEC', 'AL', 2], ['olemiss', 'Ole Miss', 'SEC', 'MS', 2], ['vanderbilt', 'Vanderbilt', 'SEC', 'TN', 2],
    ['arizona', 'Arizona', 'Pac-10', 'AZ', 5], ['ucla', 'UCLA', 'Pac-10', 'CA', 5], ['stanford', 'Stanford', 'Pac-10', 'CA', 4],
    ['cal', 'California', 'Pac-10', 'CA', 3], ['usc', 'USC', 'Pac-10', 'CA', 2], ['washington', 'Washington', 'Pac-10', 'WA', 2],
    ['oregon', 'Oregon', 'Pac-10', 'OR', 2], ['asu', 'Arizona State', 'Pac-10', 'AZ', 2], ['wsu', 'Washington State', 'Pac-10', 'WA', 1],
    ['cincinnati', 'Cincinnati', 'Conference USA', 'OH', 4], ['louisville', 'Louisville', 'Conference USA', 'KY', 4],
    ['memphis', 'Memphis', 'Conference USA', 'TN', 3], ['marquette', 'Marquette', 'Conference USA', 'WI', 3],
    ['uab', 'UAB', 'Conference USA', 'AL', 2], ['slu', 'Saint Louis', 'Conference USA', 'MO', 2], ['depaul', 'DePaul', 'Conference USA', 'IL', 2],
    ['charlotte', 'Charlotte', 'Conference USA', 'NC', 2], ['tulane', 'Tulane', 'Conference USA', 'LA', 2], ['houston', 'Houston', 'Conference USA', 'TX', 2],
    ['umass', 'Massachusetts', 'Atlantic 10', 'MA', 4], ['temple', 'Temple', 'Atlantic 10', 'PA', 4], ['xavier', 'Xavier', 'Atlantic 10', 'OH', 3],
    ['uri', 'Rhode Island', 'Atlantic 10', 'RI', 3], ['gw', 'George Washington', 'Atlantic 10', 'DC', 2], ['stjoes', 'St. Joseph\'s', 'Atlantic 10', 'PA', 2],
    ['dayton', 'Dayton', 'Atlantic 10', 'OH', 2],
    ['utah', 'Utah', 'WAC', 'UT', 4], ['newmexico', 'New Mexico', 'WAC', 'NM', 3], ['unlv', 'UNLV', 'WAC', 'NV', 3], ['tulsa', 'Tulsa', 'WAC', 'OK', 3],
    ['fresnostate', 'Fresno State', 'WAC', 'CA', 2], ['tcu', 'TCU', 'WAC', 'TX', 2], ['utep', 'UTEP', 'WAC', 'TX', 2], ['sdsu', 'San Diego State', 'WAC', 'CA', 1],
    ['illinoisstate', 'Illinois State', 'Missouri Valley', 'IL', 2], ['bradley', 'Bradley', 'Missouri Valley', 'IL', 2],
    ['smsu', 'Southwest Missouri State', 'Missouri Valley', 'MO', 2], ['creighton', 'Creighton', 'Missouri Valley', 'NE', 2],
    ['siu', 'Southern Illinois', 'Missouri Valley', 'IL', 1], ['evansville', 'Evansville', 'Missouri Valley', 'IN', 1],
    ['ballstate', 'Ball State', 'Mid-American', 'IN', 1], ['miamioh', 'Miami (OH)', 'Mid-American', 'OH', 1],
    ['gonzaga', 'Gonzaga', 'West Coast', 'WA', 1], ['princeton', 'Princeton', 'Ivy League', 'NJ', 1],
    ['charleston', 'College of Charleston', 'Southern', 'SC', 1], ['valpo', 'Valparaiso', 'Mid-Continent', 'IN', 1]
  ];

  /* three letters each for the Stats tab's tables, like the NBA's teams have
     (js/franchises.js). No two the same, and none of them an NBA team's */
  var CODES = 'duke DUK unc UNC maryland UMD wakeforest WFU clemson CLM gatech GAT virginia UVA ncstate NCS fsu FSU ' +
    'uconn CON syracuse SYR georgetown GTN villanova VIL stjohns SJU bc BOC providence PRV setonhall SHU miami UMI pitt PIT wvu WVU notredame NDU ' +
    'msu MSU michigan MIC indiana IUB purdue PUR illinois ILL iowa IOW minnesota UMN ohiostate OSU wisconsin WIS pennstate PSU northwestern NWU ' +
    'kansas KAN okstate OKS oklahoma OKL texas TEX missouri MIZ iowastate ISU texastech TTU colorado COL nebraska NEB kstate KSU baylor BAY tamu TAM ' +
    'kentucky UKY arkansas ARK southcarolina SCA msstate MSS georgia UGA florida FLA tennessee TEN alabama ALA lsu LSU auburn AUB olemiss OLE vanderbilt VDB ' +
    'arizona ARI ucla UCL stanford STA cal CAL usc USC washington WSH oregon ORE asu ASU wsu WSU ' +
    'cincinnati CIN louisville LOU memphis UOM marquette MAR uab UAB slu SLU depaul DEP charlotte CLT tulane TUL houston UHO ' +
    'umass UMA temple TEM xavier XAV uri URI gw GWU stjoes JOE dayton DAY utah UTE newmexico UNM unlv UNL tulsa TLS fresnostate FRE tcu TCU utep UTP sdsu SDS ' +
    'illinoisstate ILS bradley BRA smsu SMS creighton CRE siu SIU evansville EVA ballstate BSU miamioh MOH gonzaga GON princeton PRI charleston CHS valpo VAL ' +
    'rainierbeach RBH bloomington BLO santamonica SMH mountzion MZA morganpark MPH willits WIL undecided TBD';
  function codeOf(id) { var at = CODES.split(' '); return at[at.indexOf(id) + 1]; }
  Object.keys(HIGH_SCHOOLS).forEach(function (id) { HIGH_SCHOOLS[id].abbr = codeOf(id); });
  /* and for the high schools they play, out of the name: Simeon SIM, Fort
     Bragg FBR, Oak Hill Academy OHA. Only told apart within one schedule */
  var ALIKE = { 'Champaign Central': 'CCL', 'Champaign Centennial': 'CCN' };
  function codeFor(name) {
    var w = name.toUpperCase().replace(/[^A-Z -]/g, '').split(/[ -]+/);
    return ALIKE[name] || (w.length === 1 ? w[0].slice(0, 3) : w.length === 2 ? w[0].charAt(0) + w[1].slice(0, 2) : w[0].charAt(0) + w[1].charAt(0) + w[2].charAt(0));
  }

  var COLLEGES = LIST.map(function (r) {
    return { id: r[0], name: r[1], abbr: codeOf(r[0]), conf: r[2], state: r[3], prestige: r[4], region: REGION[r[3]] };
  });
  var COLLEGE = {};
  COLLEGES.forEach(function (c) { COLLEGE[c.id] = c; });

  function conferenceOf(id) {
    var c = COLLEGE[id];
    return c ? COLLEGES.filter(function (o) { return o.conf === c.conf && o.id !== id; }) : [];
  }

  /* the lowest Rep a program at each prestige offers: the blue bloods go
     after top-50 recruits (80), a 1 takes a low-major prospect (30). A
     program reaches a little lower in its own region and its own state.
     (MIN_OVR: the same by overall, for a recruit with no Rep.) */
  var MIN_REP = { 5: 80, 4: 68, 3: 55, 2: 42, 1: 30 };
  var MIN_OVR = { 5: 58, 4: 55, 3: 52, 2: 49, 1: 46 };

  /* scholarship offers for a recruit: { rep (or ovr), state } -> programs,
     the best first, each with how hard it's pushing (interest 0-100) */
  function offers(recruit, rnd, count) {
    var region = REGION[recruit.state];
    var byRep = recruit.rep != null;
    var pool = COLLEGES.map(function (c) {
      var local = c.region === region;
      var line = byRep ? MIN_REP[c.prestige] - (local ? 4 : 0) - (c.state === recruit.state ? 2 : 0)
        : MIN_OVR[c.prestige] - (local ? 2 : 0) - (c.state === recruit.state ? 1 : 0);
      /* in overall points: three of Rep are about one */
      var reach = byRep ? (recruit.rep - line) / 3 : recruit.ovr - line;
      if (reach < 0) { return null; }
      /* a program a recruit is far too good for still calls, with less hope */
      var interest = Math.round(Math.max(20, Math.min(100, 55 + 10 * Math.min(reach, 4) - 4 * Math.max(0, reach - 6) +
        (local ? 15 : 0) + rnd() * 20 - 10)));
      /* who makes his list: bigger programs and nearby ones, and programs
         near his level (one far beneath him rarely gets a look) */
      return { college: c, interest: interest, odds: (local ? 2 : 1) * (1 + c.prestige) * Math.exp(-Math.max(0, reach - 4) / 3) * (0.5 + rnd()) };
    }).filter(Boolean);
    pool.sort(function (a, b) { return b.odds - a.odds; });
    return pool.slice(0, count || 6).sort(function (a, b) {
      return b.college.prestige - a.college.prestige || b.interest - a.interest;
    }).map(function (o) { return { id: o.college.id, name: o.college.name, conf: o.college.conf, prestige: o.college.prestige, interest: o.interest }; });
  }

  EGE.schools = {
    highSchools: HIGH_SCHOOLS,
    sixSchools: SIX_SCHOOLS,
    highSchoolOf: function (playerId) { return HIGH_SCHOOLS[SIX_SCHOOLS[playerId]] || null; },
    /* what a widget calls it: "Willits High", "Mount Zion Academy" */
    called: function (s) { return s.undecided ? 'High school TBD' : s.short + (/Academy$/.test(s.name) ? ' Academy' : ' High'); },
    colleges: COLLEGES,
    college: COLLEGE,
    codeFor: codeFor,
    conferenceOf: conferenceOf,
    region: REGION,
    minOvr: MIN_OVR,
    minRep: MIN_REP,
    offers: offers
  };
}());
