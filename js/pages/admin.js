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
    function postHtml(msgs) {
      return msgs.map(function (m, i) {
        return '<div class="post-95" style="margin:8px"><div class="post-95__head">Message ' + (i + 1) + ' of ' + msgs.length + '</div><pre class="post-95__text">' + ui.esc(m) + '</pre></div>';
      }).join('');
    }
    function drawWeek(w) {
      week = w;
      var pv = w.preview;
      var note = '<b>' + ui.esc(w.levelLabel) + ', ' + ui.esc(w.week.label) + '.</b> ';
      if (w.games) {
        note += 'Game ' + w.game + ' of ' + w.gamesInSeason + ' for each of the six. ' + (pv ? 'Look it over, play any game again with its ↻, then publish: the results stay for good, everyone is paid, the post goes to Discord and the date moves to ' + ui.esc(w.nextLabel) + '.' :
          'Play it to see the results. Nobody else sees them until you publish. Each game is played with the ratings he has right now.');
      } else if (w.gap) {
        note += 'Weeks ' + (w.played + 1) + ' to ' + (w.game - 1) + ' were never published. Jump back to week ' + (w.played + 1) + ' to publish them one by one, or jump ahead to play them all.';
      } else if (w.notBuilt) {
        note += 'The six\'s ' + ui.esc(w.levelLabel.toLowerCase()) + ' weeks aren\'t built yet. "Publish the week" moves the date to ' + ui.esc(w.nextLabel) + '. The NBA itself plays on the NBA sim.';
      } else {
        note += 'No games for the six this week. "Publish the week" moves the date to ' + ui.esc(w.nextLabel) + '.';
      }
      if (w.events.length) { note += '<br>This week: ' + w.events.map(ui.esc).join(' · ') + '.'; }
      $('ad-week-note').innerHTML = note;
      var btn = function (k) { return document.querySelector('[data-wk="' + k + '"]'); };
      btn('play').hidden = !w.games || !!pv;
      btn('reroll').hidden = !pv;
      btn('discard').hidden = !pv;
      btn('publish').disabled = (w.games && !pv) || !!w.gap;
      btn('publish').textContent = w.games ? 'Publish the week' : 'Next week ▸';
      btn('unpublish').hidden = !w.lastPublished || !!pv;
      if (w.lastPublished) { btn('unpublish').textContent = 'Take back ' + w.lastPublished.label; }
      $('ad-week-wrap').hidden = !pv;
      $('ad-week-post').hidden = !pv;
      if (pv) {
        $('ad-week').innerHTML = '<thead><tr><th scope="col">PLAYER</th><th scope="col">GAME</th><th scope="col">LINE</th><th scope="col">GRADE</th><th scope="col" class="num">PAYS</th><th scope="col"></th></tr></thead><tbody>' +
          pv.lines.map(function (l) {
            return '<tr><th scope="row">' + ui.esc(l.name) + ' <span class="soft-95">' + l.ovr + '</span></th>' +
              '<td>' + (l.won ? 'W' : 'L') + ' ' + l.us + '–' + l.them + ' ' + (l.home ? 'vs ' : '@ ') + ui.esc(l.opp) + '</td>' +
              '<td>' + l.min + ' min · ' + l.pts + ' pts, ' + l.reb + ' reb, ' + l.ast + ' ast · ' + l.fg + ' FG' + (l.streaks ? ' · 🔥' : '') + '</td>' +
              '<td>' + ui.esc(l.grade || '—') + '</td><td class="num">' + ui.esc(X.fmtXp(l.xp)) + (l.cash ? ' · ' + ui.esc(X.fmtCash(l.cash)) : '') + '</td>' +
              '<td><button class="btn-95" type="button" data-reroll="' + l.id + '" title="Play his game again">↻</button></td></tr>';
          }).join('') + '</tbody>';
        $('ad-week-post').innerHTML = '<p class="note-95" style="margin:8px">The Discord post:</p>' + postHtml(pv.post);
      }
    }
    function weekBusy(yes, text) {
      Array.prototype.forEach.call(document.querySelectorAll('#ad-week-actions button, #ad-week [data-reroll]'), function (b) { b.disabled = yes; });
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
            try { window.sessionStorage.setItem('ege.admin.msg', 'Week ' + r.n + ' is off the site and its pay taken back. Its games are waiting below: re-roll any, then publish again (Discord gets a new post; the old one stays in the channel).'); } catch (err) { /* fine */ }
            location.reload();
          });
        });
      }
      if (k === 'discard') { weekAct(function () { return data.admin.discardWeek(); }, 'Throwing it away…'); }
      if (k === 'publish') {
        weekAct(function () { return data.admin.publishWeek(); }, 'Publishing…', function (r) {
          var said = r.post ? (r.sent && r.sent.sent ? 'Published and posted to Discord.' : 'Published. Not posted to Discord: ' + ((r.sent && r.sent.error) || 'no webhook') + ' Send it again below.') : 'On to the next week.';
          try { window.sessionStorage.setItem('ege.admin.msg', said); } catch (err) { /* fine */ }
          location.reload();
        });
      }
    });
    on($('ad-week'), 'click', function (e) {
      var b = e.target.closest('[data-reroll]');
      if (b) { weekAct(function () { return data.admin.playWeek({ id: b.getAttribute('data-reroll') }); }, 'Playing his game again…'); }
    });

    /* jump to a date */
    $('ad-date').value = T.iso(EGE.config.date);
    $('ad-date-pick').innerHTML = '<option value="">Or pick…</option>' + [{ date: T.iso(T.weeks(T.classOf - 2, 'hs')[0].start), label: 'Start of the junior season' }]
      .concat(T.previews).map(function (p) { return '<option value="' + p.date + '">' + ui.esc(T.fmt(T.parse(p.date)) + ' · ' + p.label) + '</option>'; }).join('');
    on($('ad-date-pick'), 'change', function () { if (this.value) { $('ad-date').value = this.value; } });
    on($('ad-date-go'), 'click', function () {
      var v = $('ad-date').value;
      if (!v) { msg('Pick a date.'); return; }
      if (v === T.iso(EGE.config.date)) { msg('The league is already on that date.'); return; }
      var btn = this;
      btn.disabled = true;
      msg('Moving the date (and playing any weeks on the way)…');
      setTimeout(function () {
        data.admin.setDate(v).then(function (r) {
          try { window.sessionStorage.setItem('ege.admin.msg', 'The date is ' + T.fmt(T.parse(v)) + '.' + (r.played ? ' Played and published ' + r.played + ' week' + (r.played === 1 ? '' : 's') + ' on the way.' : '')); } catch (err) { /* fine */ }
          location.reload();
        }, function (e) { btn.disabled = false; failed(e); });
      }, 30);
    });

    /* --- Discord ------------------------------------------------------------------- */
    function drawDiscord() {
      var d = EGE.discord.status();
      $('ad-hook').placeholder = d.hooked ? 'Saved: ' + d.hint + ' (paste a new one to replace it)' : 'https://discord.com/api/webhooks/...';
      $('ad-hook-note').textContent = d.hooked ? 'A webhook is saved.' : 'No webhook yet: posts are kept here and can be sent once one is saved.';
      $('ad-posts').innerHTML = '<thead><tr><th scope="col">POST</th><th scope="col">WHEN</th><th scope="col">DISCORD</th><th scope="col"></th></tr></thead><tbody>' +
        (d.posts.length ? d.posts.slice(0, 12).map(function (p) {
          return '<tr><td>' + ui.esc(p.label) + '</td><td>' + ui.esc(new Date(p.at).toLocaleString()) + '</td>' +
            '<td>' + (p.sent ? 'Sent' : ui.esc(p.error || 'Not sent')) + '</td>' +
            '<td><button class="btn-95" type="button" data-send="' + p.id + '">' + (p.sent ? 'Post again' : 'Send') + '</button> <button class="btn-95" type="button" data-show="' + p.id + '">Show</button></td></tr>' +
            '<tr hidden data-body="' + p.id + '"><td colspan="4">' + postHtml(p.messages) + '</td></tr>';
        }).join('') : '<tr><td colspan="4">No posts yet.</td></tr>') + '</tbody>';
    }
    on($('ad-hook-save'), 'click', function () {
      var v = $('ad-hook').value;
      if (!v.trim()) { msg('Paste the webhook URL first.'); return; }
      EGE.discord.setWebhook(v).then(function () { $('ad-hook').value = ''; drawDiscord(); msg('Webhook saved.'); }, failed);
    });
    on($('ad-hook-test'), 'click', function () {
      EGE.discord.test().then(function () { msg('Test sent. Check the channel.'); }, function (e) { msg('Test not sent: ' + (e.message === 'Failed to fetch' ? 'couldn\'t reach Discord.' : e.message)); });
    });
    on($('ad-posts'), 'click', function (e) {
      var s = e.target.closest('[data-send]');
      var sh = e.target.closest('[data-show]');
      if (sh) { var row = document.querySelector('[data-body="' + sh.getAttribute('data-show') + '"]'); row.hidden = !row.hidden; }
      if (s) {
        s.disabled = true;
        EGE.discord.send(s.getAttribute('data-send')).then(function (r) { drawDiscord(); msg(r.sent ? 'Sent.' : 'Not sent: ' + r.error); }, failed);
      }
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
        drawWeek(res[1]);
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
