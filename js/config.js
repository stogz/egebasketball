/* ==========================================================================
   EGE in the NBA: site settings
   The database is Neon (project summer-frost-55284735). Until the tables and
   the Data API are set up, js/data.js runs on the sample data in
   js/sample-data.js and keeps your changes in this browser only.

   To switch to Neon later, fill these in and swap the stubs in js/data.js
   and js/auth.js for real calls. Never put a database password here: this
   file is public. The Data API URL and the Neon Auth URL are safe to share.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};

  EGE.config = {
    /* https://<endpoint>.apirest.<region>.aws.neon.tech/neondb/rest/v1 */
    neonDataApiUrl: '',
    /* the Neon Auth (Better Auth) URL from the Neon console */
    neonAuthUrl: '',

    /* where the site is on the timeline. js/timeline.js sets these at load
       from the preview date (#timeline): year is the season's first year
       (1995 = 1995-96, the six's junior year of high school) and sets the
       salary cap and market values (js/economy.js); date is the day. */
    season: '1999–00',
    year: 1999,
    date: null,
    preview: null,
    boosterLimit: 5          /* stickers a player can place in one season */
  };

  /* true while there is no Neon URL: the data layer uses sample data */
  EGE.config.demo = !EGE.config.neonDataApiUrl;
}());
