/* ==========================================================================
   EGE in the NBA: schools. The six's high schools, the college programs
   of 1996-97 that can recruit them, and how offers come in.

   HIGH SCHOOLS are the same ones as in EGE Football: Sam at Normal
   Community, Paxon and Isaac teammates at Bloomington (both in the Big
   Twelve Conference in central Illinois), Andrew at Wake Forest (called
   Wake Forest-Rolesville in the 1990s), Cooper at Carlsbad, Jaykeb at Naples.
   Opponents are only for the sample schedules until the sim plays real ones.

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
    normal: { id: 'normal', name: 'Normal Community High School', short: 'Normal Community', mascot: 'Ironmen',
      city: 'Normal', state: 'IL', league: 'Big Twelve Conference', region: 'midwest',
      opponents: ['Bloomington', 'Peoria Richwoods', 'Champaign Central', 'Champaign Centennial', 'Danville', 'Urbana',
        'Decatur Eisenhower', 'Decatur MacArthur', 'Peoria Manual', 'Peoria Central', 'Normal West', 'Pekin', 'Springfield Lanphier',
        'Rockford Boylan', 'Galesburg', 'Quincy'] },
    bloomington: { id: 'bloomington', name: 'Bloomington High School', short: 'Bloomington', mascot: 'Purple Raiders',
      city: 'Bloomington', state: 'IL', league: 'Big Twelve Conference', region: 'midwest',
      opponents: ['Normal Community', 'Peoria Richwoods', 'Champaign Central', 'Champaign Centennial', 'Danville', 'Urbana',
        'Decatur Eisenhower', 'Decatur MacArthur', 'Peoria Manual', 'Peoria Central', 'Normal West', 'Pekin', 'Springfield Southeast',
        'Moline', 'Galesburg', 'Quincy'] },
    wakeforest: { id: 'wakeforest', name: 'Wake Forest-Rolesville High School', short: 'Wake Forest-Rolesville', mascot: 'Cougars',
      city: 'Wake Forest', state: 'NC', league: 'NCHSAA 4A', region: 'southeast',
      opponents: ['Millbrook', 'Sanderson', 'Broughton', 'Enloe', 'Leesville Road', 'Garner', 'Athens Drive', 'Cary', 'Apex',
        'Northern Durham', 'Franklinton', 'Louisburg', 'Southern Vance', 'Northern Vance', 'Wakefield', 'Durham Hillside'] },
    carlsbad: { id: 'carlsbad', name: 'Carlsbad High School', short: 'Carlsbad', mascot: 'Lancers',
      city: 'Carlsbad', state: 'CA', league: 'Avocado League', region: 'west',
      opponents: ['Oceanside', 'El Camino', 'Fallbrook', 'San Dieguito', 'Torrey Pines', 'Vista', 'Rancho Buena Vista',
        'Escondido', 'Orange Glen', 'San Pasqual', 'La Costa Canyon', 'Mission Hills', 'Poway', 'Mt. Carmel', 'Rancho Bernardo', 'Westview'] },
    naples: { id: 'naples', name: 'Naples High School', short: 'Naples', mascot: 'Golden Eagles',
      city: 'Naples', state: 'FL', league: 'FHSAA', region: 'southeast',
      opponents: ['Lely', 'Barron Collier', 'Immokalee', 'Fort Myers', 'Cape Coral', 'Cypress Lake', 'North Fort Myers',
        'Riverdale', 'Lehigh', 'Estero', 'Dunbar', 'Port Charlotte', 'Charlotte', 'LaBelle', 'Clewiston', 'Mariner'] }
  };

  /* which school each of the six went to */
  var SIX_SCHOOLS = { stogsdill: 'normal', hatch: 'bloomington', vitel: 'bloomington', parr: 'wakeforest', clark: 'carlsbad', stewart: 'naples' };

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

  var COLLEGES = LIST.map(function (r) {
    return { id: r[0], name: r[1], conf: r[2], state: r[3], prestige: r[4], region: REGION[r[3]] };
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
    colleges: COLLEGES,
    college: COLLEGE,
    conferenceOf: conferenceOf,
    region: REGION,
    minOvr: MIN_OVR,
    minRep: MIN_REP,
    offers: offers
  };
}());
