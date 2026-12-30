/* ==========================================================================
   EGE in the NBA: the real high-school class of 1997 (the six's own class).
   js/prospects.js puts them in order and ranks the six among them.

   Real players, real schools, checked against pages from or about the
   season (SOURCES). A player is under the state of the school he finished
   at: Odom ended up in Connecticut, McGrady at Mount Zion in Durham, N.C.
   Juniors on the 1997 teams (JaRon Rush, Korleone Young, Corey Maggette,
   Ronald Curry, Mike Miller, Jeff Boschee) are the class of 1998, so
   they're not here. The sources say G/F/C: the split into five positions
   is ours.

   A row: name, position, height in inches (null: not found), school, city,
   state, college he signed with ('': none found, or he went pro), honors:
     mcd     McDonald's All-American
     parade  Parade All-America, which team (1-4)
     usa     USA Today All-USA first team
     poy     how many national player of the year awards
     summit  Nike Hoop Summit, USA team
     si      place in Sports Illustrated's preseason top 25
     athlon  Athlon's preseason top 50
     state   how many state player of the year awards
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};

  var SOURCES = [
    'McDonald\'s All-American rosters, March 1997',
    'Parade All-America teams, 1997',
    'USA Today All-USA first team, 1997',
    'Nike Hoop Summit, USA roster, 1997',
    'National players of the year: Naismith, Gatorade, Parade, USA Today, Mr. Basketball USA',
    'Sports Illustrated, "High School Seniors to Watch", Nov. 15, 1996',
    'State awards: Gatorade 1996-97 and each state\'s Mr. Basketball',
    'College rosters, 1997-98 freshmen'
  ];

  var PLAYERS = [
    /* national honors */
    ['Tracy McGrady', 'SF', 80, 'Mount Zion Christian Academy', 'Durham', 'NC', '', { mcd: 1, parade: 1, usa: 1, poy: 2, si: 23 }],
    ['Lamar Odom', 'SF', 82, 'St. Thomas Aquinas', 'New Britain', 'CT', 'Rhode Island', { mcd: 1, parade: 1, usa: 1, poy: 1, si: 4 }],
    ['Shane Battier', 'SF', 80, 'Detroit Country Day', 'Beverly Hills', 'MI', 'Duke', { mcd: 1, parade: 1, poy: 1, summit: 1, si: 3, state: 2 }],
    ['Baron Davis', 'PG', 74, 'Crossroads', 'Santa Monica', 'CA', 'UCLA', { mcd: 1, parade: 1, usa: 1, poy: 1, summit: 1, si: 21, state: 1 }],
    ['Chris Burgess', 'C', 82, 'Woodbridge', 'Irvine', 'CA', 'Duke', { mcd: 1, parade: 1, usa: 1, summit: 1, si: 1 }],
    ['Elton Brand', 'PF', 81, 'Peekskill', 'Peekskill', 'NY', 'Duke', { mcd: 1, parade: 1, summit: 1, si: 12, state: 1 }],
    ['Dion Glover', 'SG', 77, 'Cedar Grove', 'Ellenwood', 'GA', 'Georgia Tech', { mcd: 1, parade: 1, summit: 1, si: 13, state: 2 }],
    ['Melvin Ely', 'C', 82, 'Thornton Township', 'Harvey', 'IL', 'Fresno State', { mcd: 1, parade: 1, si: 9 }],
    ['Anthony Perry', 'SG', 75, 'St. Anthony', 'Jersey City', 'NJ', 'Georgetown', { mcd: 1, parade: 2, summit: 1, si: 7 }],
    ['Ryan Humphrey', 'PF', 79, 'Booker T. Washington', 'Tulsa', 'OK', 'Oklahoma', { mcd: 1, parade: 2, summit: 1, si: 6 }],
    ['Luke Recker', 'SG', 78, 'DeKalb', 'Waterloo', 'IN', 'Indiana', { mcd: 1, parade: 2, summit: 1, si: 19, state: 2 }],
    ['Larry Hughes', 'SG', 77, 'Christian Brothers', 'St. Louis', 'MO', 'Saint Louis', { mcd: 1, parade: 2, summit: 1, state: 2 }],
    ['Ron Artest', 'SF', 78, 'La Salle Academy', 'New York', 'NY', 'St. John\'s', { mcd: 1, parade: 2, summit: 1 }],
    ['Mark Karcher', 'SF', 77, 'St. Frances Academy', 'Baltimore', 'MD', 'Temple', { mcd: 1, parade: 3, usa: 1, state: 1 }],
    ['Khalid El-Amin', 'PG', 70, 'North', 'Minneapolis', 'MN', 'Connecticut', { mcd: 1, parade: 3, si: 5, state: 1 }],
    ['Tony Harris', 'PG', 72, 'East', 'Memphis', 'TN', 'Tennessee', { mcd: 1, parade: 3, si: 10, state: 2 }],
    ['Eric Chenowith', 'C', 85, 'Villa Park', 'Villa Park', 'CA', 'Kansas', { mcd: 1, parade: 4, summit: 1, si: 16 }],
    ['Marcus Griffin', 'PF', 81, 'Manual', 'Peoria', 'IL', '', { mcd: 1, parade: 2 }],
    ['Britton Johnsen', 'PF', 82, 'Murray', 'Murray', 'UT', 'Utah', { mcd: 1, parade: 2, state: 1 }],
    ['Marcus Fizer', 'PF', 80, 'Arcadia', 'Arcadia', 'LA', 'Iowa State', { mcd: 1, parade: 3, state: 1 }],
    ['Brendan Haywood', 'C', 84, 'Dudley', 'Greensboro', 'NC', 'North Carolina', { mcd: 1, parade: 3, state: 1 }],
    ['Kenny Gregory', 'SG', 77, 'Independence', 'Columbus', 'OH', 'Kansas', { mcd: 1, parade: 4, si: 17, state: 1 }],
    ['Jason Collins', 'C', 82, 'Harvard-Westlake', 'North Hollywood', 'CA', 'Stanford', { mcd: 1, parade: 4 }],
    ['Jarron Collins', 'PF', 81, 'Harvard-Westlake', 'North Hollywood', 'CA', 'Stanford', { mcd: 1, parade: 4 }],
    ['Jumaine Jones', 'SF', 80, 'Mitchell-Baker', 'Camilla', 'GA', 'Georgia', { parade: 2, si: 25 }],
    ['Chris Owens', 'PF', 79, 'Duncanville', 'Duncanville', 'TX', '', { parade: 2, state: 1 }],
    ['William Avery', 'PG', 74, 'Oak Hill Academy', 'Mouth of Wilson', 'VA', 'Duke', { parade: 3, summit: 1 }],
    ['Kenny Brunner', 'PG', 71, 'Dominguez', 'Compton', 'CA', 'Georgetown', { parade: 3, si: 8 }],
    ['Chris Mihm', 'C', 85, 'Westlake', 'Austin', 'TX', 'Texas', { parade: 3 }],
    ['Max Owens', 'SG', 77, 'Mount Zion Christian Academy', 'Durham', 'NC', 'North Carolina', { parade: 3, si: 22 }],
    ['Estaban Weaver', 'SG', 76, 'Independence', 'Columbus', 'OH', '', { parade: 3, si: 11 }],
    ['Terence Morris', 'PF', 81, 'Governor Thomas Johnson', 'Frederick', 'MD', 'Maryland', { parade: 4, si: 20 }],
    ['Edmund Saunders', 'PF', 80, 'Holy Cross', 'Waterbury', 'CT', 'Connecticut', { parade: 4, si: 14, state: 1 }],
    ['Myron Anthony', 'PF', 79, 'Fletcher', 'Neptune Beach', 'FL', 'Kentucky', { parade: 4, state: 1 }],
    ['Charlie Bell', 'SG', 75, 'Southwestern Academy', 'Flint', 'MI', 'Michigan State', { parade: 4 }],
    ['Greedy Daniels', 'PG', 73, 'Cohen', 'New Orleans', 'LA', '', { parade: 4, state: 1 }],
    ['Ricky Davis', 'SG', 78, 'North', 'Davenport', 'IA', 'Iowa', { parade: 4 }],
    ['Schea Cotton', 'SF', 77, 'St. John Bosco', 'Bellflower', 'CA', 'UCLA', { si: 2 }],
    ['Cameron Stephens', 'PF', 79, 'South Side', 'Fort Wayne', 'IN', 'Purdue', { si: 15 }],
    ['Alvin Jones', 'C', 83, 'Kathleen', 'Lakeland', 'FL', 'Georgia Tech', { si: 18 }],
    ['Archie Miller', 'PG', 69, 'Blackhawk', 'Beaver Falls', 'PA', 'NC State', { si: 24 }],
    ['Michael Johnson', 'SG', 76, 'Ballard', 'Seattle', 'WA', 'Washington', { athlon: 1, state: 2 }],

    /* state awards and college signees: real players, estimated places */
    ['Sergio McClain', 'SF', 76, 'Manual', 'Peoria', 'IL', 'Illinois', { state: 2 }],
    ['Dan Dickau', 'PG', 72, 'Prairie', 'Brush Prairie', 'WA', 'Washington', { state: 1 }],
    ['Dean Oliver', 'PG', 71, 'Mason City', 'Mason City', 'IA', 'Iowa', { state: 2 }],
    ['Tang Hamilton', 'SF', null, 'Lanier', 'Jackson', 'MS', 'Mississippi State', { state: 2 }],
    ['Kirk Haston', 'PF', 82, 'Perry County', 'Linden', 'TN', 'Indiana', { state: 1 }],
    ['Mike Kelley', 'PG', null, 'Pius XI', 'Milwaukee', 'WI', 'Wisconsin', { state: 1 }],
    ['Jenis Grindstaff', 'SG', null, 'McDowell', 'Marion', 'NC', '', { state: 1 }],
    ['Maurice Evans', 'SG', 77, 'Wichita Collegiate', 'Wichita', 'KS', '', { state: 1 }],
    ['James Griffin', 'SG', null, 'Greenville', 'Greenville', 'SC', '', { state: 2 }],
    ['J.R. Van Hoose', 'C', null, 'Paintsville', 'Paintsville', 'KY', '', { state: 1 }],
    ['Mike Wilks', 'PG', 70, 'Rufus King', 'Milwaukee', 'WI', 'Rice', { state: 1 }],
    ['Dennis Nathan', 'PF', null, 'Gresham', 'Gresham', 'OR', '', { state: 1 }],
    ['Matt Davison', 'PG', null, 'Tecumseh', 'Tecumseh', 'NE', '', { state: 1 }],
    ['Rafael Cruz', 'PG', null, 'Wheeling Park', 'Wheeling', 'WV', '', { state: 1 }],
    ['Tony Orciari', 'SG', null, 'St. Johnsbury Academy', 'St. Johnsbury', 'VT', '', { state: 1 }],
    ['Robert Griffin', 'SG', null, 'St. Raphael Academy', 'Pawtucket', 'RI', '', { state: 1 }],
    ['Mike Mastropaolo', 'PG', null, 'Falmouth', 'Falmouth', 'ME', '', { state: 1 }],
    ['Jeff Monaco', 'SG', null, 'Chaparral', 'Scottsdale', 'AZ', '', { state: 1 }],

    /* blue bloods and the big conferences */
    ['Michael Bradley', 'C', 82, 'Burncoat', 'Worcester', 'MA', 'Kentucky'],
    ['Ryan Hogan', 'SG', 76, 'Deerfield', 'Deerfield', 'IL', 'Kentucky'],
    ['Saul Smith', 'PG', 74, 'Clarke Central', 'Athens', 'GA', 'Kentucky'],
    ['J.D. Simpson', 'SG', 76, 'St. Francis', 'Mountain View', 'CA', 'Duke'],
    ['Jeff Carey', 'C', 82, 'Camdenton', 'Camdenton', 'MO', 'Kansas'],
    ['Brian Bersticker', 'C', 83, 'Kempsville', 'Virginia Beach', 'VA', 'North Carolina'],
    ['Michael Brooker', 'SG', 78, 'Brentwood Academy', 'Sandersville', 'GA', 'North Carolina'],
    ['Orlando Melendez', 'SF', 79, 'McDowell', 'Marion', 'NC', 'North Carolina'],
    ['Earl Watson', 'PG', 73, 'Washington', 'Kansas City', 'KS', 'UCLA'],
    ['Travis Reed', 'PF', 79, 'A.B. Miller', 'Fontana', 'CA', 'UCLA'],
    ['Billy Knight', 'SG', 77, 'Westchester', 'Los Angeles', 'CA', 'UCLA'],
    ['Andre Hutson', 'PF', 80, 'Trotwood-Madison', 'Trotwood', 'OH', 'Michigan State'],
    ['Tom Geyer', 'PF', 80, 'Lawrence North', 'Indianapolis', 'IN', 'Indiana'],
    ['LaRon Cephas', 'PF', 79, 'Sanford School', 'Hockessin', 'DE', 'Maryland'],
    ['Michael Redd', 'SG', 78, 'West', 'Columbus', 'OH', 'Ohio State'],
    ['Kenyata Johnson', 'C', 83, 'Henry Ford', 'Detroit', 'MI', 'Ohio State'],
    ['Cory Bradford', 'SG', 74, 'Raleigh-Egypt', 'Memphis', 'TN', 'Illinois'],
    ['Awvee Storey', 'SF', 78, 'Proviso West', 'Hillside', 'IL', 'Illinois'],
    ['Rich Beyers', 'PF', 80, 'Shelbyville', 'Shelbyville', 'IL', 'Illinois'],
    ['Sean Lampley', 'SF', 79, 'St. Francis de Sales', 'Chicago', 'IL', 'California'],
    ['Jeff Trepagnier', 'SG', 76, 'Compton', 'Compton', 'CA', 'USC'],
    ['Brent Wright', 'PF', 79, 'Miami Senior', 'Miami', 'FL', 'Florida'],
    ['Major Parker', 'SF', 75, 'Cardinal Gibbons', 'Fort Lauderdale', 'FL', 'Florida'],
    ['Patrick O\'Connor', 'SF', 77, 'Bishop Kenny', 'Jacksonville', 'FL', 'Florida'],
    ['Antoine Broxsie', 'C', 82, 'Tampa Bay Tech', 'Tampa', 'FL', 'Minnesota'],
    ['Dusty Rychart', 'PF', 79, 'Grand Rapids', 'Grand Rapids', 'MN', 'Minnesota'],
    ['Kyle Sanden', 'C', 83, 'Lincoln', 'Thief River Falls', 'MN', 'Minnesota'],
    ['Kevin Nathaniel', 'SF', 77, 'Camarillo', 'Camarillo', 'CA', 'Minnesota'],
    ['Brian Wardle', 'SG', 77, 'Hinsdale Central', 'Hinsdale', 'IL', 'Marquette'],
    ['Greg Clausen', 'C', 83, 'Dixon', 'Dixon', 'IL', 'Marquette'],
    ['John Mueller', 'C', 83, 'Marquette', 'Milwaukee', 'WI', 'Marquette'],
    ['DeMarcus Minor', 'PG', 77, 'Lakeview Centennial', 'Garland', 'TX', 'Marquette'],
    ['Alex Spaulding', 'SG', 75, 'Williams', 'Burlington', 'NC', 'Oklahoma'],
    ['Isiah Victor', 'PF', 81, 'University Heights', 'Hopkinsville', 'KY', 'Tennessee'],
    ['Del Baker', 'SG', 76, 'Cleveland', 'Cleveland', 'TN', 'Tennessee'],
    ['Cornelius Williams', 'C', 83, 'Jacksonville', 'Jacksonville', 'AL', 'NC State'],
    ['Ron Kelley', 'C', 82, 'Rains', 'Emory', 'TX', 'NC State'],
    ['Rahim Lockhart', 'PF', 80, 'Piney Woods School', 'Piney Woods', 'MS', 'Ole Miss'],
    ['Jason Flanigan', 'PG', 73, 'Parkview', 'Little Rock', 'AR', 'Ole Miss'],
    ['John Engstrom', 'C', 84, 'Ridgecrest', 'Paragould', 'AR', 'Ole Miss'],
    ['Scott Pohlman', 'PG', 74, 'Roswell', 'Roswell', 'GA', 'Auburn'],
    ['Renaldo Bratton', 'PG', 72, 'Arcadia', 'Arcadia', 'LA', 'LSU'],
    ['Rodney Williams', 'SG', 75, 'Kinkaid', 'Houston', 'TX', 'Nebraska'],
    ['Cary Cochran', 'SG', 74, 'Tri-Center', 'Neola', 'IA', 'Nebraska'],
    ['Matt Baniak', 'PF', 81, 'De Smet', 'St. Louis', 'MO', 'Saint Louis'],
    ['Chris Heinrich', 'C', 83, 'Church Farm', 'Exton', 'PA', 'Saint Louis'],
    ['Ryan Sears', 'PG', 72, 'Ankeny', 'Ankeny', 'IA', 'Creighton'],
    ['Alan Huss', 'C', 81, 'North Kansas City', 'North Kansas City', 'MO', 'Creighton'],
    ['Mekeli Wesley', 'PF', 81, 'Provo', 'Provo', 'UT', 'BYU'],
    ['Bart Jepsen', 'PF', 81, 'Roswell', 'Roswell', 'NM', 'BYU'],
    ['Casey Calvary', 'PF', 80, 'Bellarmine Prep', 'Tacoma', 'WA', 'Gonzaga']
  ];

  EGE.class1997 = { sources: SOURCES, players: PLAYERS };
}());
