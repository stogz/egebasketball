/* ==========================================================================
   EGE in the NBA: team logos by season

   Files are img/logos/<nickname><year>.svg, where the year is the first
   season the team wore it (2003 = 2003-04). A team shows its newest logo
   that isn't from the future, so logos change by themselves as the seasons
   go by, and so do moves and renames (js/franchises.js): Vancouver's
   Grizzlies, then Memphis's.

   Main logos only (Sam: no alternates, no text logos). To add one, drop the
   file in img/logos and add its year here.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};

  var YEARS = {
    '76ers': [1997, 2009, 2015],
    bucks: [1993, 2006, 2015],
    bulls: [1966],
    cavaliers: [1994, 2003, 2010, 2017],
    celtics: [1996],
    clippers: [1984],
    grizzlies: [1995, 2001, 2004],
    hawks: [1995, 2007, 2015, 2020],
    heat: [1988, 1999],
    hornets: [1988, 2002, 2008, 2014],       /* Charlotte, New Orleans twice, Charlotte again */
    jazz: [1996, 2004, 2010, 2016],
    kings: [1994, 2016],
    knicks: [1995, 2011],
    lakers: [1999],
    magic: [2000, 2010],
    mavericks: [1993],
    nets: [1997, 2012],
    nuggets: [1993, 2003, 2008, 2018],
    pacers: [1990, 2005, 2017],
    pelicans: [2013],
    pistons: [1996, 2001, 2005, 2017],
    raptors: [1995],
    rockets: [1995, 2003, 2019],
    spurs: [1989, 2002, 2017],
    supersonics: [1995, 2001],
    thunder: [2008],
    timberwolves: [1996, 2008, 2017],
    trailblazers: [1991, 2002, 2003, 2004, 2017],
    warriors: [1997, 2010, 2019],
    wizards: [1997, 2015]
  };

  /* a redesign we have no main logo for: from this season on the team shows
     its letters instead of a logo it no longer wore. The Suns and the
     Bobcats have no main logo at all yet. */
  var RETIRED = { mavericks: 2001 };

  /* 'Trail Blazers', 2003 -> 'img/logos/trailblazers2003.svg', or null.
     Before a team's oldest file (the Lakers and Magic of 1997) it shows that one. */
  function src(nickname, year) {
    var key = nickname.toLowerCase().replace(/[^a-z0-9]/g, '');
    var years = YEARS[key];
    if (!years || year >= RETIRED[key]) { return null; }
    var pick = years.filter(function (y) { return y <= year; }).pop() || years[0];
    return 'img/logos/' + key + pick + '.svg';
  }

  EGE.logos = { years: YEARS, src: src };
}());
