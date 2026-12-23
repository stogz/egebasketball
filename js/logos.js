/* ==========================================================================
   EGE in the NBA: team logos by season

   Files are img/logos/<nickname><year>.svg, where the year is the first
   season the team wore it (2003 = 2003-04). A team shows its newest logo
   that isn't from the future, so logos change by themselves as the seasons
   go by, and so do moves and renames (js/franchises.js): Vancouver's
   Grizzlies, then Memphis's.

   The files are Sam's picks: one per look, the version with the least text,
   because they're shown as small icons. All SVG, no background, cropped to
   the artwork. To add one, drop the file in img/logos and add its year here.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};

  var YEARS = {
    '76ers': [1997, 2009, 2015],
    bobcats: [2004, 2013],
    bucks: [1993, 2006, 2015],
    bulls: [1966],
    cavaliers: [1994, 2003, 2010, 2017],
    celtics: [1996],
    clippers: [1984, 2010, 2015],
    grizzlies: [1995, 2001, 2004, 2018],
    hawks: [1995, 2007, 2015, 2020],
    heat: [1988, 1999],
    hornets: [1988, 2002, 2014],       /* Charlotte, New Orleans, Charlotte again */
    jazz: [1996, 2004, 2010],
    kings: [1994, 2016],
    knicks: [1995, 2011],
    lakers: [1999],
    magic: [1989, 2000],
    mavericks: [1980, 2001],
    nets: [1997, 2012],
    nuggets: [1993, 2003, 2018],
    pacers: [1990, 2005],
    pelicans: [2013],
    pistons: [1996, 2001, 2005, 2017],
    raptors: [1995, 2008, 2015],
    rockets: [1995, 2003, 2019],
    spurs: [1989],
    suns: [1992, 2000, 2013],
    supersonics: [1995, 2001],
    thunder: [2008],
    timberwolves: [1996, 2017],
    trailblazers: [1991, 2002, 2017],
    warriors: [1997, 2010, 2019],
    wizards: [1997, 2011, 2015]
  };

  /* 'Trail Blazers', 2003 -> 'img/logos/trailblazers2002.svg', or null
     for a team with no file.
     Before a team's oldest file (the Lakers of 1997) it shows that one. */
  function src(nickname, year) {
    var key = nickname.toLowerCase().replace(/[^a-z0-9]/g, '');
    var years = YEARS[key];
    if (!years) { return null; }
    var pick = years.filter(function (y) { return y <= year; }).pop() || years[0];
    return 'img/logos/' + key + pick + '.svg';
  }

  EGE.logos = { years: YEARS, src: src };
}());
