/* ==========================================================================
   EGE '99: who is logged in
   You pick yourself from the six, then type your password. The first time,
   you save one by typing it twice, and an email with a link goes to you: the
   password works once that link is opened, so nobody can set one for you.

   LIVE (js/neon.js): Neon Auth, behind the login server in
   neon/functions/login. The six's emails are in the database where the site
   can't read them.

   SAMPLE MODE (no Neon, or ?demo): this only pretends. Any password of 8+
   characters works at once, nothing is checked or emailed, and only a "has a
   password" flag is kept in this browser (never the password itself).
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
    if (!pw || pw.length < 8) { return 'Use at least 8 characters.'; }      /* what Neon Auth wants */
    if (again !== undefined && pw !== again) { return 'The two passwords don\'t match.'; }
    return null;
  }

  var live_ = {
    current: function () { return N.me; },
    isAdmin: function () { return N.admin; },
    state: function (playerId) { return N.loginState(playerId); },
    createPassword: function (playerId, pw, again) {
      var bad = check(pw, again);
      if (bad) { return Promise.reject(new Error(bad)); }
      return N.setPassword(playerId, pw);
    },
    openLink: function (playerId, key) { return N.openLink(playerId, key); },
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

    /* 'new' (no password), 'sent' (the emailed link isn't opened yet) or 'ready' */
    state: function (playerId) { return get(HAS_PW + playerId) === '1' ? 'ready' : 'new'; },

    /* first visit: save a password by typing it twice. Live, an email goes
       out and it answers { mail }; here it works straight away */
    createPassword: function (playerId, pw, again) {
      var bad = check(pw, again);
      if (bad) { return Promise.reject(new Error(bad)); }
      set(HAS_PW + playerId, '1');
      return Promise.resolve({});
    },
    /* the link in that email, opened: js/pages/login.js has the key from it */
    openLink: function () { return Promise.reject(new Error('The database can\'t be reached right now. Open the link again in a few minutes.')); },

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
  /* someone logged in on this browser before, as far as it knows: for the
     bell, which is there before the database has answered */
  EGE.auth.kept = function () { return N && N.wanted ? N.hasSession() : !!get(SESSION); };
}());
