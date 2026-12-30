/* ==========================================================================
   EGE '99: the Player Dashboard (#me, and #me/schedule, #me/sponsors ...)
   Yours alone: js/router.js shows the login here until you log in. Only the
   button to log out so far; the rest is still to be built.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;

  EGE.view('me', {
    title: 'Player Dashboard', tab: 'me', own: true,
    mount: function () {
      document.querySelector('[data-logout]').addEventListener('click', function (e) { EGE.shell.logOut(e.currentTarget); });
    }
  });
}());
