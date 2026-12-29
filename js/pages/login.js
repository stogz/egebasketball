/* ==========================================================================
   EGE in the NBA: Log in, bare. Pick yourself and type your password (twice
   the first time, to set it). The way here is the bell. #login/shop goes on
   to that page after.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var auth = EGE.auth;
  var $ = function (id) { return document.getElementById(id); };

  EGE.view('login', { title: 'Log in', tab: 'me', mount: function (ctx, arg, signal) {
    var dest = /^[a-z]+$/.test(arg) && arg !== 'login' ? arg : 'me';
    var isNew = {};      /* player id: nobody has set his password yet */

    function pick() {
      var fresh = !!isNew[$('who').value];
      $('pw-label').textContent = fresh ? 'New password' : 'Password';
      $('pw').setAttribute('autocomplete', fresh ? 'new-password' : 'current-password');
      $('pw2-wrap').hidden = !fresh;
      $('pw-go').textContent = fresh ? 'Set password' : 'Log in';
      $('pw').value = $('pw2').value = '';
      $('pw-error').textContent = '';
      $('pw-note').hidden = !fresh;
      $('pw-note').textContent = fresh ? 'Use at least ' + (EGE.config.demo ? 6 : 8) + ' characters. Whoever sets it first owns this player.' : '';
    }

    if (EGE.neon && EGE.neon.error) { $('pw-error').textContent = 'The database couldn\'t be reached, so this is sample data: ' + EGE.neon.error; }

    EGE.data.listPlayers().then(function (players) {
      return Promise.all(players.map(function (p) { return auth.hasPassword(p.id); })).then(function (has) {
        if (signal.aborted) { return; }
        var why = $('pw-error').textContent;
        $('who').innerHTML = players.map(function (p, i) {
          isNew[p.id] = !has[i];
          return '<option value="' + EGE.ui.esc(p.id) + '"' + (p.id === ctx.me ? ' selected' : '') + '>' + EGE.ui.esc(p.name) + '</option>';
        }).join('');
        pick();
        $('pw-error').textContent = why;
      });
    });

    $('who').addEventListener('change', pick);
    $('login').addEventListener('submit', function (e) {
      e.preventDefault();
      var id = $('who').value;
      var btn = $('pw-go');
      if (!id) { return; }
      $('pw-error').textContent = '';
      btn.disabled = true;
      (isNew[id] ? auth.createPassword(id, $('pw').value, $('pw2').value) : auth.signIn(id, $('pw').value)).then(function () {
        /* the bell for the new player, then go on */
        return EGE.shell.refresh().then(function () { location.hash = '#' + dest; });
      }).catch(function (err) {
        btn.disabled = false;
        $('pw-error').textContent = err.message;
      });
    });
  } });
}());
