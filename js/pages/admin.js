/* ==========================================================================
   EGE in the NBA: the admin portal. #admin  (#admin/<player id> opens him)
   Sam's login only (players.is_admin in neon/schema.sql; the server checks
   it again on every save). Edit anyone's XP, cash, Rep, boosters and all
   45 ratings, give everyone XP or cash, reset players to the blank slate,
   free a forgotten login, set the site's date for everyone, and run the
   sim (#sim).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var A = EGE.attributes;
  var X = EGE.economy;
  var T = EGE.timeline;
  var $ = function (id) { return document.getElementById(id); };

  function fact(label, value) {
    return '<div class="fact"><span class="fact__label">' + ui.esc(label) + '</span><span class="fact__value">' + value + '</span></div>';
  }

  EGE.view('admin', { title: 'Admin', tab: 'admin', mount: function (ctx, arg, signal) {
    if (!EGE.auth.isAdmin()) {
      $('admin').innerHTML = '<section class="window"><div class="titlebar">ADMIN.EXE</div><div class="dialog__body">' +
        '<p class="note-95" style="margin:0">This page is for the admin. ' + (ctx.me ? 'Your account isn\'t one.' : '<a href="#login/admin">Log in ▸</a>') + '</p></div></section>';
      return;
    }
    var on = function (el, type, fn) { el.addEventListener(type, fn, { signal: signal }); };
    var players = [];
    var open = /^[a-z]+$/.test(arg || '') ? arg : null;
    var armed = {};
    function msg(text) { $('ad-msg').textContent = text || ''; }
    function arm(btn, key, label, go) {
      if (armed[key]) { armed[key] = false; btn.textContent = label; go(); return; }
      armed[key] = true;
      btn.textContent = 'Click again to confirm';
      setTimeout(function () { if (armed[key]) { armed[key] = false; btn.textContent = label; } }, 4000);
    }
    function done(text) {
      msg(text);
      return EGE.shell.refresh().then(load);
    }
    function failed(e) { msg('Not saved: ' + e.message); }

    /* --- the site date ----------------------------------------------------------- */
    var live = EGE.neon && EGE.neon.live;
    $('ad-facts').innerHTML =
      fact('MODE', live ? 'LIVE (Neon)' : 'SAMPLE (this browser only)') +
      fact('DATE', ui.esc(T.fmt(EGE.config.date)) + ' · ' + ui.esc(EGE.config.season)) +
      fact('YOU', ui.esc(ctx.player ? ctx.player.name : (ctx.me || '—')));
    $('ad-date').innerHTML = T.previews.map(function (p) {
      return '<option value="' + p.key + '"' + (p.key === EGE.config.preview ? ' selected' : '') + '>' + ui.esc(T.fmt(T.parse(p.date)) + ' · ' + p.label) + '</option>';
    }).join('');
    on($('ad-date-go'), 'click', function () {
      var key = $('ad-date').value;
      if (key === EGE.config.preview) { msg('The site is already on that date.'); return; }
      this.disabled = true;
      msg('Saving the date…');
      data.setPreview(key).then(function () {
        location.hash = '#admin';
        location.reload();
      }, function (e) { $('ad-date-go').disabled = false; failed(e); });
    });

    /* --- everyone ------------------------------------------------------------------ */
    function drawPlayers() {
      $('ad-players').innerHTML = '<thead><tr><th scope="col">PLAYER</th><th scope="col">LOGIN</th><th scope="col" class="num">OVR</th>' +
        '<th scope="col" class="num">XP</th><th scope="col" class="num">CASH</th><th scope="col" class="num">REP</th><th scope="col">BOOSTERS</th><th scope="col"></th></tr></thead><tbody>' +
        players.map(function (p) {
          var b = p.boosters;
          return '<tr' + (p.id === open ? ' aria-current="true"' : '') + '><th scope="row"><a href="#' + p.id + '">' + ui.esc(p.name) + '</a>' + (p.admin ? ' <span class="chip-live">ADMIN</span>' : '') + '</th>' +
            '<td>' + (p.claimed ? 'Set' : 'New') + '</td>' +
            '<td class="num">' + p.ovr + ' <span class="soft-95">' + ui.esc(p.bestPos) + '</span></td>' +
            '<td class="num">' + ui.esc(X.fmtXp(p.xp)) + '</td><td class="num">' + ui.esc(X.fmtCash(p.cash)) + '</td>' +
            '<td class="num">' + (p.rep == null ? '—' : p.rep) + (p.repAdj ? ' <span class="soft-95">(' + (p.repAdj > 0 ? '+' : '') + p.repAdj + ')</span>' : '') + '</td>' +
            '<td>' + ['holo', 'gold', 'silver'].map(function (k) { return (b[k] || 0) + ' ' + k; }).join(' · ') + '</td>' +
            '<td><a class="btn-95" href="#admin/' + p.id + '">Edit</a></td></tr>';
        }).join('') + '</tbody>';
    }

    on($('ad-all-go'), 'click', function () {
      var n = Math.round(Number($('ad-all-n').value));
      var what = $('ad-all-what').value;
      if (!isFinite(n) || !n) { msg('Type an amount.'); return; }
      var btn = this;
      btn.disabled = true;
      var chain = Promise.resolve();
      players.forEach(function (p) {
        chain = chain.then(function () {
          var c = {};
          c[what] = Math.max(0, p[what] + n);
          return data.admin.update(p.id, c);
        });
      });
      chain.then(function () {
        btn.disabled = false;
        return done('Gave everyone ' + (what === 'xp' ? X.fmtXp(n) : X.fmtCash(n)) + '.');
      }, function (e) { btn.disabled = false; failed(e); });
    });

    on($('ad-all-reset'), 'click', function () {
      var btn = this;
      arm(btn, 'all', 'Reset everyone to the blank slate', function () {
        btn.disabled = true;
        var chain = Promise.resolve();
        players.forEach(function (p) { chain = chain.then(function () { return data.admin.reset(p.id); }); });
        chain.then(function () { btn.disabled = false; return done('Everyone is back to the blank slate.'); }, function (e) { btn.disabled = false; failed(e); });
      });
    });

    /* --- one player ------------------------------------------------------------------ */
    var form = $('ad-edit');
    function drawEditor() {
      var p = players.filter(function (x) { return x.id === open; })[0];
      $('ad-edit-win').hidden = !p;
      if (!p) { return; }
      $('ade-title').textContent = 'EDIT_' + p.id.toUpperCase() + '.EXE';
      form.elements.xp.value = p.xp;
      form.elements.cash.value = p.cash;
      form.elements.repAdj.value = p.repAdj;
      ['holo', 'gold', 'silver'].forEach(function (k) { form.elements['b-' + k].value = p.boosters[k] || 0; });
      $('ad-edit-note').innerHTML = '<b>' + ui.esc(p.name) + '</b>: overall ' + p.ovr + ' (' + ui.esc(p.bestPos) + ')' +
        (p.rep == null ? '. Rep only counts in high school.' : ', Rep ' + p.rep + ' with the adjustment.') +
        ' Ratings run ' + A.min + ' to ' + A.max + '.';
      $('ad-ratings').innerHTML = A.groups.map(function (g) {
        return '<fieldset class="admin-ratings__group"><legend>' + ui.esc(g.label) + '</legend>' +
          A.list.filter(function (a) { return a.group === g.key; }).map(function (a) {
            return '<label class="admin-ratings__item" title="' + ui.esc(a.about || '') + '"><span>' + ui.esc(a.label) + '</span>' +
              '<input class="field-95" type="number" min="' + A.min + '" max="' + A.max + '" name="r-' + a.key + '" value="' + p.ratings[a.key] + '"></label>';
          }).join('') + '</fieldset>';
      }).join('');
      $('ad-log').innerHTML = '<thead><tr><th scope="col">HISTORY</th><th scope="col"></th></tr></thead><tbody>' +
        (p.log.length ? p.log.map(function (l) { return '<tr><td>' + ui.esc(l.label) + '</td><td class="soft-95">' + ui.esc(l.note || '') + '</td></tr>'; }).join('')
          : '<tr><td colspan="2">Nothing yet.</td></tr>') + '</tbody>';
      $('ad-release').hidden = !live || !p.claimed || p.id === ctx.me;
    }

    on(form, 'submit', function (e) {
      e.preventDefault();
      var el = form.elements;
      var c = { xp: el.xp.value, cash: el.cash.value, repAdj: el.repAdj.value, boosters: {}, ratings: {} };
      ['holo', 'gold', 'silver'].forEach(function (k) { c.boosters[k] = el['b-' + k].value; });
      A.list.forEach(function (a) { c.ratings[a.key] = el['r-' + a.key].value; });
      msg('Saving…');
      data.admin.update(open, c).then(function (r) {
        return done(r.changed ? 'Saved: ' + r.said.join(', ') + '.' : 'Nothing changed.');
      }, failed);
    });
    on($('ad-all25'), 'click', function () {
      A.list.forEach(function (a) { form.elements['r-' + a.key].value = A.min; });
      msg('All ratings set to ' + A.min + ' in the form. Save to keep it.');
    });
    on($('ad-cancel'), 'click', function () { location.hash = '#admin'; });
    on($('ad-reset'), 'click', function () {
      var btn = this;
      arm(btn, 'reset', 'Reset to the blank slate', function () {
        data.admin.reset(open).then(function () { return done('Back to the blank slate.'); }, failed);
      });
    });
    on($('ad-release'), 'click', function () {
      var btn = this;
      arm(btn, 'release', 'Free his login (forgot password)', function () {
        data.admin.release(open).then(function () { return done('His login is free: the next password set for him claims him. His save is untouched.'); }, failed);
      });
    });

    function load() {
      return data.admin.overview().then(function (list) {
        players = list;
        drawPlayers();
        drawEditor();
      }, failed);
    }
    load().then(function () { if (open) { $('ad-edit-win').scrollIntoView(); } });
  } });
}());
