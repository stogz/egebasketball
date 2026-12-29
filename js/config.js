/* ==========================================================================
   EGE in the NBA: site settings
   The database is Neon (project summer-frost-55284735, branch production).
   The tables and the functions that guard every write are in
   neon/schema.sql; js/neon.js talks to them. The URLs are public on
   purpose (every visitor's browser calls them); never put a database
   password or connection string here.
   Add ?demo to the address to use sample data in this browser instead
   (?live switches back).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};

  EGE.config = {
    /* https://<endpoint>.apirest.<region>.aws.neon.tech/neondb/rest/v1 */
    neonDataApiUrl: 'https://ep-dawn-field-bdqby087.apirest.c-8.us-east-2.aws.neon.tech/neondb/rest/v1',
    /* the Neon Auth (Better Auth) URL from the Neon console */
    neonAuthUrl: 'https://ep-dawn-field-bdqby087.neonauth.c-8.us-east-2.aws.neon.tech/neondb/auth',
    /* the login server (neon/functions/login), from the Neon console's Functions page */
    neonLoginUrl: 'https://br-hidden-breeze-bdcvyury-login.compute.c-8.us-east-2.aws.neon.tech/',

    /* where the site is on the timeline. js/timeline.js sets these at load
       from the preview date (#timeline): year is the season's first year
       (1995 = 1995-96, the six's junior year of high school) and sets the
       salary cap and market values (js/economy.js); date is the day. */
    season: '1999–00',
    year: 1999,
    date: null,
    preview: null,
    boosterLimit: 5,         /* stickers a player can place in one season */
    /* the six who have a picture at img/headshots/<id>.png (3:4, e.g.
       600x800); everyone else gets the dashed slot */
    headshots: []
  };

  /* sample data in this browser (js/neon.js sets it at load and again once
     it knows whether the database answered) */
  EGE.config.demo = !EGE.config.neonDataApiUrl;
}());
