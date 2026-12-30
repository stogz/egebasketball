/* ==========================================================================
   EGE '99: the login
   What your own pages (#me, #shop, #camps) show until you log in. Pick
   yourself; then it's your password, or two boxes to save one if you have
   none yet. Saving one sends you an email, and the password works once its
   link is opened. That link comes back here as ?player=<id>&key=<key>.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var auth = EGE.auth;
  var ORDER = ['parr', 'clark', 'hatch', 'stewart', 'stogsdill', 'vitel'];
  var CHECK_EVERY = 5000;      /* waiting for the link to be opened, maybe on a phone */

  /* back from the email: keep the key, and take it out of the address */
  var link = null;
  (function () {
    var q = new URLSearchParams(location.search);
    if (!q.get('key') || ORDER.indexOf(q.get('player')) === -1) { return; }
    link = { player: q.get('player'), key: q.get('key') };
    history.replaceState(null, '', location.pathname + '#me');
  }());

  function mount(ctx, arg, signal) {
    var form = document.getElementById('login');
    var $ = function (name) { return form.querySelector('[data-' + name + ']'); };
    var who = $('who'), pw = $('pw'), again = $('again'), go = $('go');
    var names = {};
    var state = null;          /* the picked player's: 'new', 'sent' or 'ready' */
    var sent = null;           /* { mail } once an email went out from here */

    function first(id) { return (names[id] || '').split(' ')[0]; }
    function say(text, trouble) { $('say').textContent = text; $('error').textContent = trouble || ''; }
    function busy(on) { go.disabled = who.disabled = on; form.setAttribute('aria-busy', on); }

    /* what to show for whoever is picked */
    function show(text) {
      var id = who.value;
      state = id ? auth.state(id) : null;
      var fresh = state === 'new' || state === 'sent';
      var waiting = !!(sent && state === 'sent');
      $('pw-row').hidden = !id || waiting;
      $('again-row').hidden = !fresh || waiting;
      go.hidden = !id || waiting;
      $('pw-label').textContent = fresh ? 'New password' : 'Password';
      go.textContent = fresh ? 'Save password' : 'Log in';
      pw.autocomplete = fresh ? 'new-password' : 'current-password';
      say(text || (!id ? '' :
        waiting ? 'We sent you an email, ' + first(id) + ', to make sure it\'s you. Open the link in it and your password works.' +
          (sent.mail === 'reset' ? ' It comes from auth@mail.myneon.app and is worded as a password reset. Look in spam too.' : ' Look in spam too.') :
        state === 'ready' ? 'Welcome back, ' + first(id) + '.' :
        state === 'sent' ? 'Open the link we emailed you, ' + first(id) + ', and your password works. No email? Save a password again for a new one.' :
        'First time here, ' + first(id) + '. Pick a password of 8 or more characters.'));
    }
    function clear() {
      pw.value = again.value = '';
      form.querySelectorAll('[data-eye]').forEach(function (b) { eye(b, false); });
    }
    function eye(btn, on) {
      btn.setAttribute('aria-pressed', on);
      btn.setAttribute('aria-label', on ? 'Hide password' : 'Show password');
      btn.previousElementSibling.type = on ? 'text' : 'password';
    }

    form.querySelectorAll('[data-eye]').forEach(function (btn) {
      btn.innerHTML = EGE.icon('show-password');
      btn.addEventListener('click', function () { eye(btn, btn.getAttribute('aria-pressed') !== 'true'); });
    });
    who.addEventListener('change', function () { sent = null; clear(); show(); });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var id = who.value;
      if (!id || go.disabled) { return; }
      $('error').textContent = '';
      busy(true);
      (state === 'ready' ? auth.signIn(id, pw.value).then(function () {
        return EGE.shell.refresh().then(function () { if (!signal.aborted) { EGE.router.go(); } });
      }) : auth.createPassword(id, pw.value, again.value).then(function (r) {
        if (signal.aborted) { return; }
        busy(false);
        sent = r;
        clear();
        show(auth.state(id) === 'ready' ? 'Password saved, ' + first(id) + '. Log in with it.' : '');
      })).catch(function (err) {
        if (signal.aborted) { return; }
        busy(false);
        if (auth.state(id) !== state) { clear(); show(); }       /* someone got there first */
        $('error').textContent = err.message;
      });
    });

    /* waiting on the link: look now and then whether it's been opened */
    function look() {
      if (state !== 'sent' || go.disabled || document.visibilityState !== 'visible') { return; }
      EGE.neon.sync(true).then(function () {
        var id = who.value;
        if (signal.aborted || !id || auth.state(id) !== 'ready') { return; }
        sent = null;
        clear();
        show(confirmed(id));
      });
    }
    function confirmed(id) { return 'Thanks, ' + first(id) + ', that\'s you. Log in with your new password.'; }
    var timer = setInterval(look, CHECK_EVERY);
    signal.addEventListener('abort', function () { clearInterval(timer); });

    EGE.data.listPlayers().then(function (players) {
      if (signal.aborted) { return; }
      players.forEach(function (p) { names[p.id] = p.name; });
      ORDER.forEach(function (id) { who.add(new Option(names[id] || id, id)); });
      var back = link;
      link = null;
      if (!back) {
        show();
        $('error').textContent = EGE.shell.takeNotice() || (EGE.neon && EGE.neon.error ? 'The database couldn\'t be reached, so this is sample data.' : '');
        return;
      }
      who.value = back.player;
      busy(true);
      say('One moment, ' + first(back.player) + '.');
      auth.openLink(back.player, back.key).then(function () {
        return confirmed(back.player);
      }, function (err) { return err; }).then(function (r) {
        if (signal.aborted) { return; }
        busy(false);
        /* an old link, but he's in already: nothing to complain about */
        var ready = auth.state(back.player) === 'ready';
        show(typeof r === 'string' ? r : '');
        if (typeof r !== 'string' && !ready) { $('error').textContent = r.message; }
      });
    });
  }

  EGE.view('login', {
    title: 'Log in', tab: 'me', mount: mount,
    /* just back from the email: the login, even if someone is logged in here */
    back: function () { return !!link; }
  });
}());
