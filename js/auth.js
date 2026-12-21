/* ==========================================================================
   EGE in the NBA: who is logged in
   The login works like EGE Football's: you pick yourself from the six, then
   type your password. The first time, you set one by typing it twice. There
   is no email and no reset link: an admin sets a new password.

   LIVE (js/neon.js): Neon Auth (Better Auth). Each of the six is a Neon
   Auth user with a made-up email, <id>@ege-nba.invalid, that nobody sees.
   Setting a password signs you up and claims your player (the
   claim_player function in neon/schema.sql); after that only that password
   gets in. Postgres knows who you are from the JWT (auth.uid()).

   SAMPLE MODE (no Neon, or ?demo): this only pretends. Any password of 6+
   characters works, nothing is checked, and only a "has a password" flag is
   kept in this browser (never the password itself).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var SESSION = 'ege.session';
  var HAS_PW = 'ege.hasPassword.';

  function get(key) { try { return window.localStorage.getItem(key); } catch (e) { return null; } }
  function set(key, v) { try { window.localStorage.setItem(key, v); } catch (e) { /* this visit only */ } }
  function del(key) { try { window.localStorage.removeItem(key); } catch (e) { /* nothing saved */ } }

  var N = EGE.neon;
  function live() { return !!(N && N.live); }
  function check(pw, again) {
    /* Neon Auth wants 8 or more */
    var min = live() ? 8 : 6;
    if (!pw || pw.length < min) { return 'Use at least ' + min + ' characters.'; }
    if (again !== undefined && pw !== again) { return 'The two passwords don\'t match.'; }
    return null;
  }

  var live_ = {
    current: function () { return N.me; },
    isAdmin: function () { return N.admin; },
    hasPassword: function (playerId) { return Promise.resolve(!!(N.players[playerId] && N.players[playerId].claimed)); },
    createPassword: function (playerId, pw, again) {
      var bad = check(pw, again);
      if (bad) { return Promise.reject(new Error(bad)); }
      return N.signUp(playerId, pw);
    },
    signIn: function (playerId, pw) {
      if (!pw) { return Promise.reject(new Error('Type your password.')); }
      return N.signIn(playerId, pw);
    },
    signOut: function () { return N.signOut(); }
  };

  var sample = {
    /* the logged-in player's id, or null */
    current: function () { return get(SESSION); },
    /* sample mode: everyone can try the admin pages */
    isAdmin: function () { return true; },

    hasPassword: function (playerId) {
      return Promise.resolve(get(HAS_PW + playerId) === '1');
    },

    /* first visit: set a password by typing it twice */
    createPassword: function (playerId, pw, again) {
      var bad = check(pw, again);
      if (bad) { return Promise.reject(new Error(bad)); }
      set(HAS_PW + playerId, '1');
      set(SESSION, playerId);
      return Promise.resolve(playerId);
    },

    signIn: function (playerId, pw) {
      if (!pw) { return Promise.reject(new Error('Type your password.')); }
      set(SESSION, playerId);
      return Promise.resolve(playerId);
    },

    signOut: function () {
      del(SESSION);
      return Promise.resolve(true);
    }
  };

  /* every call goes to whichever is in use right now (js/neon.js decides at
     boot, before the first page is drawn) */
  EGE.auth = {};
  Object.keys(sample).forEach(function (k) {
    EGE.auth[k] = function () { var impl = live() ? live_ : sample; return impl[k].apply(impl, arguments); };
  });
}());
