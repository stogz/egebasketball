/* ==========================================================================
   EGE in the NBA: the sim, for the admin. #sim
   Simulation section (Website.md): play the next two weeks, look them
   over, play a game or all of them again, publish (with the Discord
   post). Booster and LIVE tests on stand-ins until the six are on NBA
   rosters. Reached from the footer; with Neon, admins only (players.is_admin
   in neon/schema.sql), like EGE Football's admin page.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var T = EGE.timeline;
  var X = EGE.economy;
  var $ = function (id) { return document.getElementById(id); };

  function fact(label, value) {
    return '<div class="fact"><span class="fact__label">' + ui.esc(label) + '</span><span class="fact__value">' + value + '</span></div>';
  }

  EGE.view('sim', { title: 'Sim', tab: 'league', section: 'sim', mount: function (ctx, arg, signal) {
    /* live: admins only (the server refuses anyone else's league saves too) */
    if (!EGE.auth.isAdmin()) {
      document.getElementById('sim-page').innerHTML = '<section class="window"><div class="titlebar">SIM_ADMIN.EXE</div><div class="dialog__body">' +
        '<p class="note-95" style="margin:0">The sim is for admins. ' + (ctx.me ? 'Your account isn\'t one.' : '<a href="#login/sim">Log in ▸</a>') +
        ' Published games are on <a href="#scores">Scores ▸</a></p></div></section>';
      return;
    }
    /* the test league has controls of its own */
    if (data.testing()) { location.replace('#office'); return; }
    var year = EGE.config.year;
    var status = null;
    var resetArmed = false;
    var on = function (el, type, fn) { el.addEventListener(type, fn, { signal: signal }); };
    function msg(text) { $('sim-msg').textContent = text || ''; }
    function busy(yes, text) {
      Array.prototype.forEach.call(document.querySelectorAll('#sim-actions button'), function (b) { b.disabled = yes; });
      if (yes) { msg(text || 'Playing…'); }
    }

    function draw(s) {
      status = s;
      var pub = s.batches.filter(function (b) { return b.status === 'published'; }).length;
      $('sim-facts').innerHTML =
        fact('SEASON', ui.esc(s.label)) +
        fact('PUBLISHED', pub + ' of ' + s.batches.length + ' two-week stretches') +
        fact('NEXT', s.next ? ui.esc(s.batches[s.next - 1].label) : '—') +
        fact('CHAMPION', s.championName ? ui.esc(s.championName) : '—') +
        fact('ENGINE', 'v' + s.engine) +
        fact('LIVES', String(s.lives));
      $('sim-batches').innerHTML = s.batches.map(function (b) {
        return '<span class="batch-strip__item batch-strip__item--' + b.status + '" title="' + ui.esc(b.label + ': ' + b.games + ' regular-season games' + (b.postseason ? ', playoffs' : '')) + '">' +
          '<b>' + b.n + '</b><span>' + ui.esc(b.label) + '</span><span>' + (b.status === 'published' ? 'PUBLISHED' : b.status === 'preview' ? 'WAITING ON YOU' : b.status === 'next' ? 'NEXT' : '') + '</span></span>';
      }).join('');
      var pv = s.preview;
      document.querySelector('[data-act="next"]').disabled = !!pv || s.done;
      document.querySelector('[data-act="reroll"]').disabled = !pv;
      document.querySelector('[data-act="publish"]').disabled = !pv;
      document.querySelector('[data-act="discard"]').disabled = !pv;
      document.querySelector('[data-act="unpublish"]').disabled = !s.undo || !!pv;
      $('sim-preview-win').hidden = !pv;
      $('sim-post-win').hidden = !pv && !s.posted;
      if (pv) {
        $('sim-pv-note').innerHTML = '<b>' + ui.esc(T.fmt(T.parse(pv.start), false) + ' – ' + T.fmt(T.parse(pv.end), false)) + ':</b> ' + pv.games.length + ' games, played in ' +
          (pv.ms / 1000).toFixed(1) + ' s. Nobody else sees them until you publish. Play any game again with its ↻, or all of them with "Play them all again".';
        $('sim-games').innerHTML = '<thead><tr><th scope="col">DATE</th><th scope="col">GAME</th><th scope="col" class="num">SCORE</th><th scope="col" class="num">TAKE</th><th scope="col"></th></tr></thead><tbody>' +
          pv.games.map(function (g) {
            var awayWon = g.score[1] > g.score[0];
            return '<tr><td class="nowrap">' + ui.esc(g.dateLabel) + '</td><th scope="row" class="nowrap">' +
              (awayWon ? '<b>' + ui.esc(g.away.abbr) + '</b>' : ui.esc(g.away.abbr)) + ' @ ' + (awayWon ? ui.esc(g.home.abbr) : '<b>' + ui.esc(g.home.abbr) + '</b>') +
              (g.round ? ' <span class="muted">' + ui.esc(EGE.season.ROUND_NAMES[g.round]) + ' G' + g.game + '</span>' : '') +
              (g.live ? ' <span class="live-chip">LIVE</span>' : '') + (g.boosts ? ' <span class="muted">booster</span>' : '') + '</th>' +
              '<td class="num nowrap">' + g.score[1] + '-' + g.score[0] + (g.ot ? ' ' + (g.ot > 1 ? g.ot : '') + 'OT' : '') + '</td><td class="num">' + (g.take >= 1000 ? 'boost' : g.take) + '</td>' +
              '<td class="nowrap"><button class="btn-95 btn-95--sm" type="button" data-reroll="' + g.id + '" title="Play this game again">↻</button> ' +
              '<a href="#game/' + g.id + '/preview">Box</a></td></tr>';
          }).join('') + '</tbody>';
        $('sim-top').innerHTML = '<thead><tr><th scope="col" colspan="3">BIGGEST NIGHTS</th></tr></thead><tbody>' + pv.top.map(function (l) {
          return '<tr><th scope="row">' + ui.esc(l.name) + ' <span class="muted">' + ui.esc(l.team.toUpperCase()) + '</span></th><td>' + l.pts + ' pts, ' + l.reb + ' reb, ' + l.ast + ' ast</td><td class="num">' + l.gs.toFixed(1) + '</td></tr>';
        }).join('') + '</tbody>';
        $('sim-six').innerHTML = '<thead><tr><th scope="col" colspan="3">THE SIX (AND BOOSTER TESTS)</th></tr></thead><tbody>' + (pv.six.length ? pv.six.map(function (l) {
          return '<tr><th scope="row">' + ui.esc(l.name) + (l.standIn ? ' <span class="muted">stand-in</span>' : '') + '</th><td>' + l.pts + '/' + l.reb + '/' + l.ast + ' in ' + l.min + ' min' +
            (l.booster ? ' · ' + ui.esc(X.boosters[l.booster].mult) : '') + '</td><td>' + ui.esc(l.grade) + ' <span class="muted">' + (l.standIn ? '' : '+' + l.xp + ' XP') + '</span></td></tr>';
        }).join('') : '<tr><td colspan="3" class="muted">None of the six play in these games (they aren\'t on NBA rosters yet).</td></tr>') + '</tbody>';
      }
      var post = pv ? pv.discord : s.posted;
      if (post) {
        $('sim-post').innerHTML = post.map(function (m, i) {
          return '<div class="post-95"><div class="toolbar-95" style="padding:4px 8px"><span>Message ' + (i + 1) + ' of ' + post.length + ' · ' + m.length + ' characters</span>' +
            '<button class="btn-95 btn-95--sm ml-auto" type="button" data-copy="' + i + '">Copy</button></div><pre class="post-95__text">' + ui.esc(m) + '</pre></div>';
        }).join('');
      }
      tests(s);
    }

    /* the booster and LIVE tests: games of the next two weeks not played yet */
    function tests(s) {
      var b = s.next ? s.batches[s.next - 1] : null;
      var games = [];
      if (b) {
        var sched = EGE.season.schedule(year, EGE.real.season(year, 0).map(function (t) { return t.id; }).sort());
        games = sched.filter(function (g) { return g.batch === b.n; });
      }
      var teams = {};
      EGE.real.season(year, 0).forEach(function (t) { teams[t.id] = t; });
      var opts = games.slice(0, 80).map(function (g) {
        return '<option value="' + g.id + '">' + ui.esc(T.fmt(T.parse(g.date), false) + ': ' + teams[g.away].abbr + ' @ ' + teams[g.home].abbr) + '</option>';
      }).join('');
      var keepB = $('bt-game').value;
      var keepL = $('lt-game').value;
      $('bt-game').innerHTML = opts || '<option value="">No games left</option>';
      $('lt-game').innerHTML = opts || '<option value="">No games left</option>';
      /* keep the choice if it's still in the list */
      if (keepB && $('bt-game').querySelector('option[value="' + keepB + '"]')) { $('bt-game').value = keepB; }
      if (keepL && $('lt-game').querySelector('option[value="' + keepL + '"]')) { $('lt-game').value = keepL; }
      players();
      $('bt-list').innerHTML = s.boosts.map(function (x) {
        return '<li>' + ui.esc(x.game) + ': ' + ui.esc(x.name) + ', ' + ui.esc(X.boosters[x.kind].name) +
          (x.played ? ' · ' + (x.hit ? 'got its night' : 'played') : ' <button class="btn-95 btn-95--sm" type="button" data-unboost="' + x.game + '|' + x.player + '">Take off</button>') + '</li>';
      }).join('') || '<li class="muted">No boosters on any game.</li>';
      $('lt-list').innerHTML = s.liveList.map(function (lv) {
        return '<li>' + ui.esc(lv.game) + (lv.test ? ' (test)' : ': ' + ui.esc(lv.members.join(', '))) + ' · ' +
          (lv.played ? '<a href="#live/' + lv.game + '">' + (lv.started ? 'started ▸' : 'waiting: start it ▸') + '</a>' : 'not published yet <button class="btn-95 btn-95--sm" type="button" data-unlive="' + lv.game + '">Take off</button>') + '</li>';
      }).join('') || '<li class="muted">No LIVES this season yet (the six aren\'t on NBA rosters).</li>';
    }
    function players() {
      var gid = $('bt-game').value;
      if (!gid) { $('bt-player').innerHTML = ''; return; }
      var meta = EGE.season.schedule(year, EGE.real.season(year, 0).map(function (t) { return t.id; }).sort())[Number(gid.split('-')[1]) - 1];
      var teams = {};
      EGE.real.season(year, 0).forEach(function (t) { teams[t.id] = t; });
      var keep = $('bt-player').value;
      $('bt-player').innerHTML = [meta.away, meta.home].map(function (tid) {
        return '<optgroup label="' + ui.esc(teams[tid].full) + '">' + EGE.game.rotation(teams[tid].roster).slice(0, 10).map(function (p) {
          return '<option value="' + p.id + '">' + ui.esc(p.name + ' (' + p.pos + ' ' + p.ovr + ')') + '</option>';
        }).join('') + '</optgroup>';
      }).join('');
      if (keep && $('bt-player').querySelector('option[value="' + keep + '"]')) { $('bt-player').value = keep; }
    }

    function act(promise, text, after) {
      busy(true, text);
      /* let the "Playing…" paint before the sim takes the main thread */
      setTimeout(function () {
        promise().then(function (s) { busy(false); draw(s); msg(s.discordNote || after || ''); }).catch(function (e) { busy(false); if (status) { draw(status); } msg(e.message); });
      }, 30);
    }

    on($('sim-actions'), 'click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) { return; }
      var a = b.getAttribute('data-act');
      if (a !== 'reset') { resetArmed = false; document.querySelector('[data-act="reset"]').textContent = 'Start the season over'; }
      if (a === 'unpublish') {
        if (!b.hasAttribute('data-armed')) {
          b.setAttribute('data-armed', '1');
          b.textContent = 'Click again: takes them off the site';
          setTimeout(function () { b.removeAttribute('data-armed'); b.textContent = 'Take back the last two weeks'; }, 4000);
          return;
        }
        b.removeAttribute('data-armed');
        b.textContent = 'Take back the last two weeks';
        act(function () { return data.simUnpublish(year); }, 'Taking them back…', 'Taken back. "Play the next two weeks" plays them again; its Discord post was dropped (anything already in the channel stays).');
      }
      if (a === 'next') { act(function () { return data.simNext(year); }, 'Playing the next two weeks…'); }
      if (a === 'reroll') { act(function () { return data.simReroll(); }, 'Playing them all again…'); }
      if (a === 'discard') { act(function () { return data.simDiscard(); }); }
      if (a === 'publish') {
        var label = status && status.preview ? 'NBA ' + status.label + ', ' + T.fmt(T.parse(status.preview.start), false) + ' – ' + T.fmt(T.parse(status.preview.end)) : 'NBA';
        act(function () {
          return data.simPublish().then(function (s) {
            /* and to Discord, through the webhook saved in #admin */
            if (!s.posted || !EGE.discord) { return s; }
            return EGE.discord.post(label, s.posted).then(function (r) {
              s.discordNote = r.sent ? 'Published and posted to Discord.' : 'Published. Not posted to Discord: ' + r.error + ' Send it again from Admin.';
              return s;
            }, function () { return s; });
          });
        }, 'Publishing…', '');
      }
      if (a === 'reset') {
        if (!resetArmed) { resetArmed = true; b.textContent = 'Click again: drops everything published'; return; }
        resetArmed = false;
        b.textContent = 'Start the season over';
        act(function () { return data.simReset(year); });
      }
    });
    on($('sim-games'), 'click', function (e) {
      var b = e.target.closest('[data-reroll]');
      if (b) { act(function () { return data.simReroll(b.getAttribute('data-reroll')); }, 'Playing ' + b.getAttribute('data-reroll') + ' again…'); }
    });
    on($('sim-post'), 'click', function (e) {
      var b = e.target.closest('[data-copy]');
      if (!b) { return; }
      var text = b.closest('.post-95').querySelector('.post-95__text').textContent;
      if (navigator.clipboard) { navigator.clipboard.writeText(text).then(function () { b.textContent = 'Copied'; }); }
    });
    on($('bt-game'), 'change', players);
    on($('bt-place'), 'click', function () {
      var gid = $('bt-game').value;
      if (!gid) { return; }
      data.simBoost(gid, $('bt-player').value, $('bt-kind').value).then(function () {
        msg('Booster placed. It counts the next time those two weeks are played.');
        return data.simStatus(year);
      }).then(draw).catch(function (e) { msg(e.message); });
    });
    on($('bt-list'), 'click', function (e) {
      var b = e.target.closest('[data-unboost]');
      if (!b) { return; }
      var gp = b.getAttribute('data-unboost').split('|');
      data.simBoost(gp[0], gp[1], null).then(function () { return data.simStatus(year); }).then(draw);
    });
    on($('lt-make'), 'click', function () {
      var gid = $('lt-game').value;
      if (!gid) { return; }
      data.simMakeLive(gid, true).then(function () { msg('That game is a LIVE now. Publish its two weeks, then start it from its page.'); return data.simStatus(year); }).then(draw).catch(function (e) { msg(e.message); });
    });
    on($('lt-list'), 'click', function (e) {
      var b = e.target.closest('[data-unlive]');
      if (b) { data.simMakeLive(b.getAttribute('data-unlive'), false).then(function () { return data.simStatus(year); }).then(draw); }
    });

    data.simStatus(year).then(draw).catch(function (e) {
      $('sim-facts').innerHTML = '';
      msg(e.message + ' Pick a later preview date on the timeline.');
      busy(true, e.message);
    });
  } });
}());
