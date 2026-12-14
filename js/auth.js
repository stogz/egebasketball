/* ==========================================================================
   EGE in the NBA: who is logged in
   The login works like EGE Football's: you pick yourself from the six, then
   type your password. The first time, you set one by typing it twice. There
   is no email and no reset link: an admin sets a new password.

   STUB: until Neon Auth is set up, this only pretends. Any password of 6+
   characters works, nothing is checked, and only a "has a password" flag is
   kept in this browser (never the password itself).

   LATER (Neon Auth, which is Better Auth): give each of the six a
   username-style login, call signIn / signUp from the Better Auth client, and
   keep the session cookie it returns. Postgres then knows who you are through
   auth.user_id() in row-level security.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var SESSION = 'ege.session';
  var HAS_PW = 'ege.hasPassword.';

  function get(key) { try { return window.localStorage.getItem(key); } catch (e) { return null; } }
  function set(key, v) { try { window.localStorage.setItem(key, v); } catch (e) { /* this visit only */ } }
  function del(key) { try { window.localStorage.removeItem(key); } catch (e) { /* nothing saved */ } }

  EGE.auth = {
    /* the logged-in player's id, or null */
    current: function () { return get(SESSION); },

    hasPassword: function (playerId) {
      return Promise.resolve(get(HAS_PW + playerId) === '1');
    },

    /* first visit: set a password by typing it twice */
    createPassword: function (playerId, pw, again) {
      if (!pw || pw.length < 6) { return Promise.reject(new Error('Use at least 6 characters.')); }
      if (pw !== again) { return Promise.reject(new Error('The two passwords don\'t match.')); }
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
}());
