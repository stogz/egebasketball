/* ==========================================================================
   EGE in the NBA: the admin portal. #admin  (#admin/<player id> opens him)
   Sam's login only (players.is_admin in neon/schema.sql; the server checks
   it again on every save). Edit anyone's XP, cash, Rep, boosters and all
   45 ratings, give everyone XP or cash, reset players to the blank slate,
   free a forgotten login, publish the six's games a week at a time (with
   the Discord post), move the league's date, and run the NBA sim (#sim).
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

    /* --- the week --------------------------------------------------------------- */
    var live = EGE.neon && EGE.neon.live;
    $('ad-facts').innerHTML =
      fact('MODE', live ? 'LIVE (Neon)' : 'SAMPLE (this browser only)') +
      fact('DATE', ui.esc(T.fmt(EGE.config.date)) + ' · ' + ui.esc(EGE.config.season)) +
      fact('YOU', ui.esc(ctx.player ? ctx.player.name : (ctx.me || '—')));
    var week = null;
    function wkBtn(k) { return document.querySelector('[data-wk="' + k + '"]'); }
    function tag(kind, text) { var t = $('adw-tag'); t.className = 'adw__tag adw__tag--' + kind; t.textContent = text; }

    /* the picker: a season, one of its weeks, arrows to walk week by week */
    var thisMonday = data.admin.thisMonday();
    var viewStart = thisMonday;
    var weeksCache = {};
    function weeksOf(y) { return weeksCache[y] || (weeksCache[y] = data.admin.weeks(y)); }
    var seasons = data.admin.seasons();
    $('adw-season').innerHTML = seasons.map(function (x) { return '<option value="' + x.year + '">' + ui.esc(x.label) + '</option>'; }).join('');
    function seasonOfIso(iso) { return T.seasonOf(T.parse(iso)); }
    function drawNav() {
      var y = seasonOfIso(viewStart);
      $('adw-season').value = String(y);
      var list = weeksOf(y);
      $('adw-week').innerHTML = list.map(function (w) {
        return '<option value="' + w.start + '">' + ui.esc(w.name + ' · ' + w.dates) + (w.start === thisMonday ? ' ●' : '') + '</option>';
      }).join('');
      $('adw-week').value = viewStart;
      var i = list.map(function (w) { return w.start; }).indexOf(viewStart);
      document.querySelector('[data-nav="-1"]').disabled = y <= seasons[0].year && i <= 0;
      document.querySelector('[data-nav="1"]').disabled = y >= seasons[seasons.length - 1].year && i >= list.length - 1;
      $('adw-today').hidden = viewStart === thisMonday;
    }
    function step(dir) {
      var y = seasonOfIso(viewStart);
      var list = weeksOf(y);
      var i = list.map(function (w) { return w.start; }).indexOf(viewStart) + dir;
      if (i < 0) { if (y <= seasons[0].year) { return; } list = weeksOf(y - 1); i = list.length - 1; }
      if (i >= list.length) { if (y >= seasons[seasons.length - 1].year) { return; } list = weeksOf(y + 1); i = 0; }
      go(list[i].start);
    }
    function go(start) { viewStart = start; showWeek(); }
    function showWeek(status) {
      drawNav();
      if (viewStart === thisMonday) {
        return (status ? Promise.resolve(status) : data.admin.weekStatus()).then(drawWeek, failed);
      }
      drawOther(data.admin.weekView(viewStart));
      return Promise.resolve();
    }
    on($('adw-nav'), 'click', function (e) {
      var b = e.target.closest('[data-nav]');
      if (b) { step(+b.getAttribute('data-nav')); }
    });
    on($('adw-today'), 'click', function () { go(thisMonday); });
    on($('adw-season'), 'change', function () {
      var y = +this.value;
      var list = weeksOf(y);
      var mine = list.filter(function (w) { return w.start === thisMonday; })[0];
      var first = list.filter(function (w) { return w.kind === 'week'; })[0] || list[0];
      go((mine || first).start);
    });
    on($('adw-week'), 'change', function () { go(this.value); });

    /* any week but this one: what was published there, or a way to get there */
    function drawOther(v) {
      week = null;
      ['play', 'reroll', 'discard', 'publish'].forEach(function (k) { wkBtn(k).hidden = true; });
      wkBtn('go').hidden = !v || v.when !== 'ahead';
      wkBtn('go').textContent = 'Go to this week';
      wkBtn('unpublish').hidden = !v || !v.canTakeBack;
      wkBtn('unpublish').textContent = 'Take back this week';
      $('ad-week-note').hidden = true;
      tag(v && v.when === 'past' ? 'past' : 'ahead', !v ? '' : v.when === 'past' ? (v.lines ? 'PUBLISHED' : 'PAST') : 'AHEAD');
      $('ad-week-wrap').hidden = !(v && v.lines);
      if (v && v.lines) { $('ad-week').innerHTML = weekTable(v.lines, false); }
    }
    function weekTable(lines, reroll) {
      return '<thead><tr><th scope="col">PLAYER</th><th scope="col" class="num">OVR</th><th scope="col">RESULT</th><th scope="col">OPP</th>' + ui.statHead() +
        '<th scope="col">GRADE</th><th scope="col" class="num">XP</th><th scope="col" class="num">CASH</th>' + (reroll ? '<th scope="col"><span class="sr-only">Play again</span></th>' : '') + '</tr></thead><tbody>' +
        lines.map(function (l) {
          return '<tr' + (l.min ? '' : ' class="is-bench"') + '><th scope="row">' + ui.esc(l.name) + (l.streaks ? ' 🔥' : '') + '</th><td class="num">' + l.ovr + '</td>' +
            '<td class="' + (l.won ? 'win' : 'loss') + '">' + (l.won ? 'W' : 'L') + ' ' + l.us + '–' + l.them + '</td>' +
            '<td>' + (l.home ? 'vs ' : '@ ') + ui.esc(l.opp) + '</td>' +
            ui.statCells(l.box) +
            '<td>' + ui.esc(l.grade || '—') + '</td><td class="num adw__pay">' + ui.esc(X.fmtXp(l.xp)) + '</td><td class="num adw__pay">' + (l.cash ? ui.esc(X.fmtCash(l.cash)) : '—') + '</td>' +
            (reroll ? '<td><button class="btn-95" type="button" data-reroll="' + l.id + '" title="Play ' + ui.esc(l.name) + '\'s game again" aria-label="Play ' + ui.esc(l.name) + '\'s game again">↻</button></td>' : '') + '</tr>';
        }).join('') + '</tbody>';
    }

    function drawWeek(w) {
      week = w;
      var pv = w.preview;
      /* no explanations here (Sam asked for them gone); only the one thing
         that blocks publishing gets a line */
      var note = w.gap ? 'Weeks ' + (w.played + 1) + ' to ' + (w.game - 1) + ' aren\'t published yet.' : '';
      $('ad-week-note').hidden = !note;
      tag('now', 'THIS WEEK');
      $('ad-week-note').innerHTML = note;
      var btn = wkBtn;
      btn('play').hidden = !w.games || !!pv;
      btn('reroll').hidden = !pv;
      btn('discard').hidden = !pv;
      btn('publish').disabled = (w.games && !pv) || !!w.gap;
      btn('publish').textContent = w.games ? 'Publish the week' : 'Next week ▸';
      btn('publish').hidden = false;
      btn('go').hidden = true;
      btn('unpublish').hidden = !w.lastPublished || !!pv;
      if (w.lastPublished) { btn('unpublish').textContent = 'Take back ' + w.lastPublished.label; }
      $('ad-week-wrap').hidden = !pv;
      if (pv) {
        $('ad-week').innerHTML = weekTable(pv.lines, true);
      }
    }
    function weekBusy(yes, text) {
      Array.prototype.forEach.call(document.querySelectorAll('#ad-week-actions button, #ad-week [data-reroll], #adw-nav button, #adw-nav select'), function (b) { b.disabled = yes; });
      if (yes) { msg(text); }
    }
    function weekAct(go, text, after) {
      weekBusy(true, text);
      setTimeout(function () {
        go().then(function (r) {
          weekBusy(false);
          return after ? after(r) : (drawWeek(r), msg(''));
        }).catch(function (e) { weekBusy(false); if (week) { drawWeek(week); } failed(e); });
      }, 30);
    }
    on($('ad-week-actions'), 'click', function (e) {
      var b = e.target.closest('[data-wk]');
      if (!b) { return; }
      var k = b.getAttribute('data-wk');
      if (k === 'play') { weekAct(function () { return data.admin.playWeek(); }, 'Playing the week…'); }
      if (k === 'reroll') { weekAct(function () { return data.admin.playWeek({ reroll: true }); }, 'Playing them all again…'); }
      if (k === 'unpublish') {
        arm(b, 'unpublish', b.textContent, function () {
          weekAct(function () { return data.admin.unpublishWeek(); }, 'Taking it back…', function (r) {
            try { window.sessionStorage.setItem('ege.admin.msg', 'Week ' + r.n + ' taken back.'); } catch (err) { /* fine */ }
            location.reload();
          });
        });
      }
      if (k === 'go') {
        var to = viewStart;
        arm(b, 'go', b.textContent, function () {
          weekAct(function () { return data.admin.setDate(to); }, 'Going there (and playing the weeks on the way)…', function (r) {
            try { window.sessionStorage.setItem('ege.admin.msg', 'The league is on ' + T.fmt(T.parse(to)) + '.' + (r.played ? ' Played and published ' + r.played + ' week' + (r.played === 1 ? '' : 's') + ' on the way.' : '')); } catch (err) { /* fine */ }
            location.reload();
          });
        });
      }
      if (k === 'discard') { weekAct(function () { return data.admin.discardWeek(); }, 'Throwing it away…'); }
      if (k === 'publish') {
        weekAct(function () { return data.admin.publishWeek(); }, 'Publishing…', function (r) {
          var said = r.post ? (r.sent && r.sent.sent ? 'Published and posted to Discord.' : 'Published. Not posted to Discord: ' + ((r.sent && r.sent.error) || 'no webhook') + '') : 'On to the next week.';
          try { window.sessionStorage.setItem('ege.admin.msg', said); } catch (err) { /* fine */ }
          location.reload();
        });
      }
    });
    on($('ad-week'), 'click', function (e) {
      var b = e.target.closest('[data-reroll]');
      if (b) { weekAct(function () { return data.admin.playWeek({ id: b.getAttribute('data-reroll') }); }, 'Playing his game again…'); }
    });

    /* --- Discord ------------------------------------------------------------------- */
    function drawDiscord() {
      var d = EGE.discord.status();
      $('ad-hook').placeholder = d.hooked ? 'Saved: ' + d.hint + ' (paste a new one to replace it)' : 'https://discord.com/api/webhooks/...';
      $('ad-hook-note').textContent = d.hooked ? 'A webhook is saved.' : 'No webhook yet.';
    }
    on($('ad-hook-save'), 'click', function () {
      var v = $('ad-hook').value;
      if (!v.trim()) { msg('Paste the webhook URL first.'); return; }
      EGE.discord.setWebhook(v).then(function () { $('ad-hook').value = ''; drawDiscord(); msg('Webhook saved.'); }, failed);
    });
    on($('ad-hook-test'), 'click', function () {
      EGE.discord.test().then(function () { msg('Test sent. Check the channel.'); }, function (e) { msg('Test not sent: ' + (e.message === 'Failed to fetch' ? 'couldn\'t reach Discord.' : e.message)); });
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
      return Promise.all([data.admin.overview(), data.admin.weekStatus()]).then(function (res) {
        players = res[0];
        drawPlayers();
        drawEditor();
        showWeek(res[1]);
        drawDiscord();
      }, failed);
    }
    try {
      var said = window.sessionStorage.getItem('ege.admin.msg');
      if (said) { window.sessionStorage.removeItem('ege.admin.msg'); setTimeout(function () { msg(said); }, 0); }
    } catch (err) { /* fine */ }
    load().then(function () { if (open) { $('ad-edit-win').scrollIntoView(); } });
  } });
}());
