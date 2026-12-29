/* ==========================================================================
   EGE in the NBA: Log in. Pick yourself, then type your password (or set
   one the first time). #login/shop returns you to Progression after.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var auth = EGE.auth;
  var $ = function (id) { return document.getElementById(id); };

  EGE.view('login', { title: 'Log in', tab: 'me', section: 'login', mount: function (ctx, arg, signal) {
    var dest = /^[a-z]+$/.test(arg) && arg !== 'login' ? arg : null;     /* a view name, nothing else */
    var picked = null;
    var isNew = false;

    $('pick-icon').innerHTML = EGE.icon('players', 36);
    $('pw-show').innerHTML = EGE.icon('show-password');
    $('note').innerHTML = EGE.icon('log-in') +
      '<span>No email, no reset link. Forgot your password? Ask an admin to set a new one.' +
      (EGE.config.demo ? '<br><b>Sample mode:</b> passwords aren\'t checked and nothing leaves this browser.' +
        (EGE.neon && EGE.neon.error ? ' (The database couldn\'t be reached: ' + ui.esc(EGE.neon.error) + ')' : '') : '') + '</span>';

    if (ctx.me) {
      $('step-pick').querySelector('p').innerHTML = 'You\'re logged in as <b>' + ui.esc(ctx.player.name) + '</b>. Pick someone else to switch.';
    }

    EGE.data.listPlayers().then(function (players) {
      return Promise.all(players.map(function (p) { return auth.hasPassword(p.id); })).then(function (has) {
        $('accounts').innerHTML = players.map(function (p, i) {
          return '<button class="btn-95 account" type="button" data-id="' + p.id + '" data-new="' + (has[i] ? '0' : '1') + '">' +
            '<span class="account__initials" aria-hidden="true">' + p.initials + '</span>' +
            '<span class="stack" style="gap:0"><span>' + ui.esc(p.name) + '</span>' +
            '<span class="account__status">' + (has[i] ? 'Returning' : 'New · set a password') + '</span></span></button>';
        }).join('');
        $('accounts').addEventListener('click', function (e) {
          var btn = e.target.closest('[data-id]');
          if (!btn) { return; }
          picked = players.filter(function (p) { return p.id === btn.getAttribute('data-id'); })[0];
          isNew = btn.getAttribute('data-new') === '1';
          showPassword();
        });
      });
    });

    function showPassword() {
      $('step-pick').hidden = true;
      $('step-pw').hidden = false;
      $('pw-initials').textContent = picked.initials;
      $('pw-name').textContent = picked.name;
      $('pw-hint').textContent = isNew ? 'First time here. Set a password (' + (EGE.config.demo ? 6 : 8) + '+ characters). Whoever sets it first owns this player, so only set your own.' : 'Welcome back. Type your password.';
      $('pw-label').textContent = isNew ? 'New password' : 'Password';
      $('pw').setAttribute('autocomplete', isNew ? 'new-password' : 'current-password');
      $('pw2-wrap').hidden = !isNew;
      $('pw-go').textContent = isNew ? 'Set password' : 'Log in';
      $('pw').value = $('pw2').value = '';
      $('pw-error').textContent = '';
      $('pw').focus();
    }

    $('pw-back').addEventListener('click', function () {
      $('step-pw').hidden = true;
      $('step-pick').hidden = false;
      var btn = document.querySelector('[data-id="' + picked.id + '"]');
      if (btn) { btn.focus(); }
    });

    $('pw-show').addEventListener('click', function () {
      var show = $('pw').type === 'password';
      $('pw').type = $('pw2').type = show ? 'text' : 'password';
      this.setAttribute('aria-pressed', String(show));
      this.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });

    $('step-pw').addEventListener('submit', function (e) {
      e.preventDefault();
      $('pw-error').textContent = '';
      var go = isNew ? auth.createPassword(picked.id, $('pw').value, $('pw2').value) : auth.signIn(picked.id, $('pw').value);
      var btn = $('pw-go');
      btn.disabled = true;
      go.then(function (id) {
        btn.disabled = false;
        /* rebuild the header for the new player, then go on */
        return EGE.shell.refresh().then(function () { location.hash = '#' + (dest || 'me'); });
      }, function (err) {
        btn.disabled = false;
        $('pw-error').textContent = err.message;
      });
    });
  } });
}());
