/* ==========================================================================
   EGE '99: the pages, all blank
   The interface was cleared on 2026-12-29 to be built again from the start
   (README, "The interface"). Every address still works: it lights up its tab
   and shows an empty page.

   To build one, give it a script of its own in js/pages/ and take its line
   out of here:

     EGE.view('scores', { title: 'Scores', tab: 'league',
       mount: function (ctx, arg, signal) { ... } });

   and, if it wants one, a <template id="view-scores"> in index.html. ctx is
   EGE.shell.ctx, arg what comes after the page's name (#scores/3), and signal
   ends when the page is left.
   ========================================================================== */

(function () {
  'use strict';

  [
    /* name, title, tab, and whether it's your own (the login until you log in) */
    ['home', '', 'home'],

    ['cards', 'Cards', 'cards'],

    ['league', 'League', 'league'],
    ['scores', 'Scores', 'league'],
    ['game', 'Game', 'league'],               /* #game/1999-0004 */
    ['live', 'LIVE', 'league'],               /* #live/1999-0098 */
    ['teams', 'Standings', 'league'],         /* #teams/98 */
    ['team', 'Team', 'league'],               /* #team/lal98 */
    ['players', 'Players', 'league'],
    ['player', 'Player', 'league'],           /* #stogsdill, any player's id */
    ['rankings', 'Class of 1997', 'league'],
    ['timeline', 'Timeline', 'league'],
    ['admin', 'Admin', 'league'],
    ['sim', 'Sim', 'league'],
    ['office', 'League office', 'league'],

    ['me', 'Player Dashboard', 'me', true],         /* #me/schedule, #me/sponsors, #me/career */
    ['shop', 'Progression', 'me', true],
    ['camps', 'Summer camps', 'me', true],
    ['ratings', 'How it works', 'me']
  ].forEach(function (p) {
    window.EGE.view(p[0], { title: p[1], tab: p[2], own: !!p[3] });
  });
}());
