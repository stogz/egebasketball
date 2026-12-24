/* ==========================================================================
   EGE in the NBA: the simulation page, the real league (#sim, js/pages/sim.js)
   What everyone else sees comes from here. In high school (and, once the
   NBA has begun, on #sim/calendar) the league moves a week at a time: play
   the six's games, look them over, play one again, publish them with the
   Discord post, take a week back, or go to any other week. From 1997-98 on
   the NBA plays two weeks at a time, the same way, and #sim/tests tries
   boosters and LIVES on its next games.
   The work is in js/data.js (admin) and js/sim-data.js; the server checks
   that it's an admin on every save.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var T = EGE.timeline;
  var X = EGE.economy;
  var P = EGE.simPage;
  var esc = ui.esc;
  var SAID = 'ege.sim.msg';       /* a word on what happened, over a redraw of the whole site */

  /* --- the parts ---------------------------------------------------------------------------- */

  /* the six's games that week, a line each */
  function weekTable(lines, reroll) {
    return '<div class="well table-wrap"><table class="table-95 table-95--compact box-95 adw__table"><thead><tr><th scope="col">PLAYER</th><th scope="col" class="num">OVR</th><th scope="col">RESULT</th><th scope="col">OPP</th>' + ui.statHead() +
      '<th scope="col">GRADE</th><th scope="col" class="num">XP</th><th scope="col" class="num">CASH</th>' + (reroll ? '<th scope="col"><span class="sr-only">Play again</span></th>' : '') + '</tr></thead><tbody>' +
      lines.map(function (l) {
        return '<tr' + (l.min ? '' : ' class="is-bench"') + '><th scope="row">' + esc(l.name) + (l.streaks ? ' 🔥' : '') +
          (l.booster && X.boosters[l.booster] ? ' <span class="sticker sticker--' + l.booster + '" title="' + esc(X.boosters[l.booster].name) + (l.boostHit === false ? ': didn\'t land' : '') + '">' + X.boosters[l.booster].mult + '</span>' : '') +
          '</th><td class="num">' + l.ovr + '</td>' +
          '<td class="' + (l.won ? 'win' : 'loss') + '">' + (l.won ? 'W' : 'L') + ' ' + l.us + '–' + l.them + '</td>' +
          '<td>' + (l.home ? 'vs ' : '@ ') + esc(l.opp) + '</td>' +
          ui.statCells(l.box) +
          '<td>' + esc(l.grade || '—') + '</td><td class="num adw__pay">' + esc(X.fmtXp(l.xp)) + '</td><td class="num adw__pay">' + (l.cash ? esc(X.fmtCash(l.cash)) : '—') + '</td>' +
          (reroll ? '<td><button class="btn-95" type="button" data-again-id="' + l.id + '" title="Play ' + esc(l.name) + '\'s game again" aria-label="Play ' + esc(l.name) + '\'s game again">↻</button></td>' : '') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  /* the channel the posts go to, and the ones that go there */
  function discord() {
    var d = EGE.discord.status();
    return P.panel('DISCORD', '<div class="builder__ask"><label class="sim-hook">Webhook <input class="field-95" type="password" data-hook autocomplete="off" placeholder="' + (d.hooked ? 'Saved: ' + esc(d.hint) + ' (paste a new one to replace it)' : 'https://discord.com/api/webhooks/...') + '"></label>' +
      P.btn('hook', 'Save') + P.btn('hookTest', 'Send a test') + '</div>', d.hooked ? 'Connected' : 'No webhook yet');
  }
  function posts(list) {
    return P.panel('DISCORD POST', list.map(function (m, i) {
      return '<div class="sim-post"><div class="toolbar-95"><span>' + (i + 1) + ' of ' + list.length + '</span><button class="btn-95 btn-95--sm ml-auto" type="button" data-copy>Copy</button></div><pre class="post-95__text">' + esc(m) + '</pre></div>';
    }).join(''));
  }

  function strip(s) {
    return P.panel('SEASON', '<div class="batch-strip">' + s.batches.map(function (b) {
      return '<span class="batch-strip__item batch-strip__item--' + b.status + '"><b>' + b.n + '</b><span>' + esc(b.label) + '</span><span>' +
        ({ published: '', preview: 'WAITING ON YOU', next: 'NEXT' }[b.status] || (b.postseason ? 'PLAYOFFS' : '')) + '</span></span>';
    }).join('') + '</div>', '<a href="#scores">SCORES ▸</a><a href="#teams">BRACKET ▸</a>');
  }

  /* two weeks waiting on the admin */
  function preview(pv) {
    var dates = T.fmt(T.parse(pv.start), false) + ' – ' + T.fmt(T.parse(pv.end), false);
    return P.win('GAMES.TXT', '<div class="well table-wrap office-list"><table class="table-95 table-95--compact"><thead><tr><th scope="col">DATE</th><th scope="col">GAME</th><th scope="col" class="num">SCORE</th><th scope="col" class="num">TAKE</th><th scope="col"></th></tr></thead><tbody>' +
      pv.games.map(function (g) {
        var awayWon = g.score[1] > g.score[0];
        return '<tr><td class="nowrap">' + esc(g.dateLabel) + '</td><th scope="row" class="nowrap">' +
          (awayWon ? '<b>' + esc(g.away.abbr) + '</b>' : esc(g.away.abbr)) + ' @ ' + (awayWon ? esc(g.home.abbr) : '<b>' + esc(g.home.abbr) + '</b>') +
          (g.round ? ' <span class="muted">' + esc(EGE.season.ROUND_NAMES[g.round]) + ' G' + g.game + '</span>' : '') +
          (g.live ? ' <span class="live-chip">LIVE</span>' : '') + (g.boosts ? ' <span class="muted">booster</span>' : '') + '</th>' +
          '<td class="num nowrap">' + g.score[1] + '-' + g.score[0] + (g.ot ? ' ' + (g.ot > 1 ? g.ot : '') + 'OT' : '') + '</td><td class="num">' + (g.take >= 1000 ? 'boost' : g.take) + '</td>' +
          '<td class="nowrap"><button class="btn-95 btn-95--sm" type="button" data-again-game="' + g.id + '" title="Play this game again" aria-label="Play this game again">↻</button> ' +
          '<a href="#game/' + g.id + '/preview">Box</a></td></tr>';
      }).join('') + '</tbody></table></div>', esc(dates) + ' · ' + pv.games.length + ' games') +
      '<div class="grid-2">' + P.panel('BIGGEST NIGHTS', '<div class="table-wrap"><table class="table-95 table-95--compact"><tbody>' + pv.top.map(function (l) {
        return '<tr><th scope="row">' + esc(l.name) + ' <span class="muted">' + esc(l.team.toUpperCase()) + '</span></th><td>' + l.pts + ' pts, ' + l.reb + ' reb, ' + l.ast + ' ast</td><td class="num">' + l.gs.toFixed(1) + '</td></tr>';
      }).join('') + '</tbody></table></div>') + P.panel('THE SIX', pv.six.length ? '<div class="table-wrap"><table class="table-95 table-95--compact"><tbody>' + pv.six.map(function (l) {
        return '<tr><th scope="row">' + esc(l.name) + (l.standIn ? ' <span class="muted">stand-in</span>' : '') + '</th><td>' + l.pts + '/' + l.reb + '/' + l.ast + ' in ' + l.min + ' min' +
          (l.booster ? ' · ' + esc(X.boosters[l.booster].mult) : '') + '</td><td>' + esc(l.grade) + ' <span class="muted">' + (l.standIn ? '' : '+' + l.xp + ' XP') + '</span></td></tr>';
      }).join('') + '</tbody></table></div>' : P.note('None of the six play in these games.')) + '</div>';
  }

  /* boosters and LIVES to try on the next two weeks' games */
  var tries = { game: '', player: '', live: '' };
  function tests(s) {
    var teams = {};
    var list = EGE.real.season(s.year, 0);
    list.forEach(function (t) { teams[t.id] = t; });
    var games = s.next ? EGE.season.schedule(s.year, list.map(function (t) { return t.id; }).sort()).filter(function (g) { return g.batch === s.next; }).slice(0, 80) : [];
    if (!games.some(function (g) { return g.id === tries.game; })) { tries.game = games.length ? games[0].id : ''; }
    if (!games.some(function (g) { return g.id === tries.live; })) { tries.live = games.length ? games[0].id : ''; }
    var meta = games.filter(function (g) { return g.id === tries.game; })[0];
    var gameList = games.map(function (g) { return [g.id, T.fmt(T.parse(g.date), false) + ': ' + teams[g.away].abbr + ' @ ' + teams[g.home].abbr]; });
    var none = [['', 'No games left']];
    function off(what, id) { return ' <button class="btn-95 btn-95--sm" type="button" data-' + what + '="' + esc(id) + '">Take off</button>'; }
    return '<div class="grid-2">' + P.panel('BOOSTERS', '<div class="builder__ask">' +
      '<label>Game <select class="field-95" data-try="game">' + P.options(gameList.length ? gameList : none, tries.game) + '</select></label>' +
      '<label>Player <select class="field-95" data-try="player">' + (meta ? [meta.away, meta.home].map(function (id) {
        return '<optgroup label="' + esc(teams[id].full) + '">' + P.options(EGE.game.rotation(teams[id].roster, teams[id].start).slice(0, 10).map(function (p) { return [p.id, p.name + ' (' + p.pos + ' ' + p.ovr + ')']; }), tries.player) + '</optgroup>';
      }).join('') : '') + '</select></label>' +
      '<label>Booster <select class="field-95" data-kind><option value="holo">Holo 2.5x</option><option value="gold">Gold 2.0x</option><option value="silver">Silver 1.5x</option></select></label>' +
      P.btn('boost', 'Place', true, !meta) + '</div><ul class="plain sim-list">' + (s.boosts.map(function (x) {
        return '<li><span>' + esc(x.game) + ': ' + esc(x.name) + ', ' + esc(X.boosters[x.kind].name) + '</span>' + (x.played ? '<span class="muted">' + (x.hit ? 'Got its night' : 'Played') + '</span>' : off('unboost', x.game + '|' + x.player)) + '</li>';
      }).join('') || '<li class="muted">No boosters on any game.</li>') + '</ul>') +
      P.panel('LIVES', '<div class="builder__ask"><label>Game <select class="field-95" data-try="live">' + P.options(gameList.length ? gameList : none, tries.live) + '</select></label>' + P.btn('live', 'Make it a LIVE', true, !games.length) + '</div><ul class="plain sim-list">' +
        (s.liveList.map(function (lv) {
          return '<li><span>' + esc(lv.game) + (lv.test ? '' : ': ' + esc(lv.members.join(', '))) + '</span>' + (lv.played ? '<a href="#live/' + lv.game + '">' + (lv.started ? 'Started ▸' : 'Start it ▸') + '</a>' : '<span class="muted">Not published yet</span>' + off('unlive', lv.game)) + '</li>';
        }).join('') || '<li class="muted">No LIVES yet.</li>') + '</ul>') + '</div>';
  }

  /* --- the page ------------------------------------------------------------------------------- */

  function mount(page) {
    var signal = page.signal;
    var root = page.root;
    var year = EGE.config.year;
    var nba = year >= T.nbaFirst && EGE.real && EGE.real.available;
    var tabs = nba ? [['', 'Season'], ['calendar', 'Calendar'], ['rosters', 'Rosters'], ['tests', 'Tests']] : [['', 'Weeks'], ['rosters', 'Rosters']];
    if (!tabs.some(function (t) { return t[0] === page.tab; })) { page.tab = ''; }
    var tab = page.tab;
    var weekly = !nba || tab === 'calendar';
    var working = false;
    page.menu(tabs);

    /* the league's date moved (or a week went back): the whole site again,
       with a word on what happened */
    function redrawAll(text) {
      try { window.sessionStorage.setItem(SAID, text); } catch (err) { /* fine */ }
      return EGE.shell.refresh().then(function () { EGE.router.go(); });
    }
    /* do something: everything waits, then it's all drawn again. after(r)
       gives the words for it, or a promise when it redraws the site itself */
    function run(fn, busy, after) {
      if (working) { return; }
      working = true;
      page.hold();
      page.say(busy);
      setTimeout(function () {
        fn().then(function (r) { return { said: after ? after(r) : '' }; }, function (err) { return { err: err }; }).then(function (r) {
          working = false;
          if (r.said && r.said.then) { return r.said; }
          return draw().then(function () { page.say(r.err ? 'Not saved: ' + r.err.message : r.said); });
        });
      }, 30);
    }

    /* --- a week at a time --- */
    var monday = data.admin.thisMonday();
    var start = monday;                     /* the week on the screen */
    var seasons = data.admin.seasons();
    var cache = {};
    var focus = null;
    function weeksOf(y) { return cache[y] || (cache[y] = data.admin.weeks(y)); }
    function yearOf(iso) { return T.seasonOf(T.parse(iso)); }

    function picker(y, list, i) {
      function arrow(dir, sign, text, off) { return '<button class="btn" type="button" data-nav="' + dir + '" aria-label="' + text + '"' + (off ? ' disabled' : '') + '>' + sign + '</button>'; }
      return '<div class="sim-weeks dark-95">' + arrow(-1, '◀', 'Previous week', y <= seasons[0].year && i <= 0) +
        '<select class="field-95" data-week-year aria-label="Season">' + P.options(seasons.map(function (x) { return [String(x.year), x.label]; }), String(y)) + '</select>' +
        '<select class="field-95" data-week aria-label="Week">' + P.options(list.map(function (w) { return [w.start, w.name + ' · ' + w.dates + (w.start === monday ? ' ●' : '')]; }), start) + '</select>' +
        arrow(1, '▶', 'Next week', y >= seasons[seasons.length - 1].year && i >= list.length - 1) +
        (start === monday ? '' : '<button class="btn" type="button" data-nav="0">THIS WEEK</button>') + '</div>';
    }
    function week(status) {
      var y = yearOf(start);
      var list = weeksOf(y);
      var i = list.map(function (w) { return w.start; }).indexOf(start);
      var wk = list[i];
      var now = start === monday;
      var v = now ? null : data.admin.weekView(start);
      var pv = now && status.preview;
      var lines = pv ? pv.lines : (v && v.lines);
      var html = '';
      var again = '';
      if (now) {
        if (status.games && !pv) { html += P.go('play', 'Play the week', true); }
        if (!status.games || pv) { html += P.go('publish', status.games ? 'Publish the week' : 'Next week', true, !!status.gap); }
        if (pv) { html += P.go('reroll', 'Play them all again') + P.go('discard', 'Throw away'); }
        if (status.lastPublished && !pv) { again = P.go('unpublish', 'Take back ' + status.lastPublished.label.replace(/^.*, /, '')); }
      } else {
        if (v && v.when === 'ahead') { html = P.go('travel', 'Go to this week', true); }
        if (v && v.canTakeBack) { html = P.go('unpublish', 'Take back this week'); }
      }
      page.hero({
        chip: T.seasonLabel(y), title: wk ? wk.name : T.fmt(EGE.config.date),
        line: (wk ? esc(wk.dates) : '') + (pv ? ' · Waiting on you' : (lines ? ' · Published' : '')),
        go: html, again: again, strip: picker(y, list, i)
      });
      return (now && status.gap ? P.note(status.gap === 1 ? 'Week ' + (status.game - 1) + ' isn\'t published yet.' : 'Weeks ' + (status.played + 1) + ' to ' + (status.game - 1) + ' aren\'t published yet.') : '') +
        (lines ? P.win('WEEK_' + ((pv && pv.n) || wk.n) + '.XLS', weekTable(lines, !!pv)) : '') + discord();
    }
    function step(dir) {
      var y = yearOf(start);
      var list = weeksOf(y);
      var i = list.map(function (w) { return w.start; }).indexOf(start) + dir;
      if (i < 0) { if (y <= seasons[0].year) { return; } list = weeksOf(y - 1); i = list.length - 1; }
      if (i >= list.length) { if (y >= seasons[seasons.length - 1].year) { return; } list = weeksOf(y + 1); i = 0; }
      start = list[i].start;
    }

    /* --- the NBA, two weeks at a time --- */
    var last = null;
    var posted = null;     /* what went to Discord just now */
    function season(s) {
      last = s;
      var pv = s.preview;
      var done = s.batches.filter(function (b) { return b.status === 'published'; }).length;
      page.hero({
        chip: s.champion ? s.label : done + ' of ' + s.batches.length + ' published', title: s.championName || s.label,
        art: s.champion ? ui.teamLogo(s.champion, s.year, 'lg') : '',
        line: s.champion ? 'NBA champions' : (pv ? esc(s.batches[pv.batch - 1].label) + ' · ' + pv.games.length + ' games waiting on you' : 'NBA season'),
        go: pv ? P.go('publishTwo', 'Publish', true) + P.go('rerollTwo', 'Play them all again') + P.go('discardTwo', 'Throw away') : P.go('next', 'Play the next two weeks', true, s.done),
        again: (s.undo && !pv ? P.go('undoTwo', 'Take back the last two weeks') : '') + P.go('reset', 'Start the season over'),
        strip: '<div class="party stat-strip">' + P.stat('Next', s.next ? esc(s.batches[s.next - 1].label) : '—') + P.stat('LIVES', s.lives) + P.stat('Boosters', s.boosts.length) + '</div>'
      });
      if (tab === 'tests') { return tests(s); }
      var post = pv ? pv.discord : posted;
      return Promise.resolve(tab ? '' : P.standings(s.year)).then(function (tables) {
        return strip(s) + (pv ? preview(pv) : '') + (post ? posts(post) : '') + tables + discord();
      });
    }

    function draw() {
      if (signal.aborted) { return Promise.resolve(); }
      return Promise.resolve(weekly ? data.admin.weekStatus() : data.simStatus(year)).then(function (s) { return weekly ? week(s) : season(s); }).then(function (html) {
        return tab === 'rosters' ? P.rosters.draw(page) : html;
      }).then(function (html) {
        if (signal.aborted) { return; }
        page.show(html);
        if (focus && root.querySelector(focus)) { root.querySelector(focus).focus({ preventScroll: true }); }
        focus = null;
      });
    }

    /* --- what the buttons do --- */
    var DO = {
      play: function () { run(function () { return data.admin.playWeek(); }, 'Playing the week…'); },
      reroll: function () { run(function () { return data.admin.playWeek({ reroll: true }); }, 'Playing them all again…'); },
      discard: function () { run(function () { return data.admin.discardWeek(); }, 'Throwing it away…'); },
      publish: function () {
        run(function () { return data.admin.publishWeek(); }, 'Publishing…', function (r) {
          var again = r.replayed && r.replayed.length ? ' Played again for a booster put on or taken off since: ' + r.replayed.join(', ') + '.' : '';
          return redrawAll((r.post ? (r.sent && r.sent.sent ? 'Published and posted to Discord.' : 'Published. Not posted to Discord: ' + ((r.sent && r.sent.error) || 'no webhook')) : 'On to the next week.') + again);
        });
      },
      unpublish: function (b) {
        if (!page.sure(b, 'Click again to take it back')) { return; }
        run(function () { return data.admin.unpublishWeek(); }, 'Taking it back…', function (r) { return redrawAll('Week ' + r.n + ' taken back.'); });
      },
      travel: function (b) {
        if (!page.sure(b, 'Click again to go there')) { return; }
        var to = start;
        run(function () { return data.admin.setDate(to); }, 'Going there (and playing the weeks on the way)…', function (r) {
          return redrawAll('The league is on ' + T.fmt(T.parse(to)) + '.' + (r.played ? ' Played and published ' + r.played + ' week' + (r.played === 1 ? '' : 's') + ' on the way.' : ''));
        });
      },
      next: function () { posted = null; run(function () { return data.simNext(year); }, 'Playing the next two weeks…'); },
      rerollTwo: function () { run(function () { return data.simReroll(); }, 'Playing them all again…'); },
      discardTwo: function () { run(function () { return data.simDiscard(); }, 'Throwing it away…'); },
      publishTwo: function () {
        var pv = last.preview;
        var label = 'NBA ' + last.label + ', ' + T.fmt(T.parse(pv.start), false) + ' – ' + T.fmt(T.parse(pv.end));
        run(function () {
          return data.simPublish().then(function (s) {
            posted = s.posted;
            /* and to Discord, through the saved webhook */
            if (!s.posted || !EGE.discord) { return ''; }
            return EGE.discord.post(label, s.posted).then(function (r) { return r.sent ? 'Published and posted to Discord.' : 'Published. Not posted to Discord: ' + r.error; }, function () { return 'Published.'; });
          });
        }, 'Publishing…', function (text) { return text; });
      },
      undoTwo: function (b) {
        if (page.sure(b, 'Click again: takes them off the site')) { run(function () { return data.simUnpublish(year); }, 'Taking them back…', function () { return 'Taken back.'; }); }
      },
      reset: function (b) {
        if (page.sure(b, 'Click again: drops everything published')) { run(function () { return data.simReset(year); }, 'Starting over…'); }
      },
      boost: function () {
        var who = root.querySelector('[data-try="player"]').value;
        var kind = root.querySelector('[data-kind]').value;
        run(function () { return data.simBoost(tries.game, who, kind); }, 'Placing it…', function () { return 'Booster placed. It counts the next time those two weeks are played.'; });
      },
      live: function () {
        run(function () { return data.simMakeLive(tries.live, true); }, 'Saving…', function () { return 'That game is a LIVE now. Publish its two weeks, then start it from its page.'; });
      },
      hook: function () {
        var v = root.querySelector('[data-hook]').value;
        if (!v.trim()) { page.say('Paste the webhook URL first.'); return; }
        run(function () { return EGE.discord.setWebhook(v); }, 'Saving…', function () { return 'Webhook saved.'; });
      },
      hookTest: function () {
        EGE.discord.test().then(function () { page.say('Test sent. Check the channel.'); }, function (e) { page.say('Test not sent: ' + (e.message === 'Failed to fetch' ? 'couldn\'t reach Discord.' : e.message)); });
      }
    };
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || b.disabled) { return; }
      var a = function (name) { return b.getAttribute('data-' + name); };
      if (a('do')) { DO[a('do')](b); return; }
      if (a('nav')) {
        focus = '[data-nav="' + a('nav') + '"]';
        if (a('nav') === '0') { start = monday; } else { step(Number(a('nav'))); }
        draw();
      } else if (a('again-id')) {
        run(function () { return data.admin.playWeek({ id: a('again-id') }); }, 'Playing his game again…');
      } else if (a('again-game')) {
        run(function () { return data.simReroll(a('again-game')); }, 'Playing ' + a('again-game') + ' again…');
      } else if (b.hasAttribute('data-copy')) {
        if (navigator.clipboard) { navigator.clipboard.writeText(b.closest('.sim-post').querySelector('pre').textContent).then(function () { b.textContent = 'Copied'; }); }
      } else if (a('unboost')) {
        var gp = a('unboost').split('|');
        run(function () { return data.simBoost(gp[0], gp[1], null); }, 'Taking it off…');
      } else if (a('unlive')) {
        run(function () { return data.simMakeLive(a('unlive'), false); }, 'Taking it off…');
      }
    }, { signal: signal });
    root.addEventListener('change', function (e) {
      var el = e.target;
      if (el.hasAttribute('data-week')) {
        start = el.value;
        focus = '[data-week]';
        draw();
      } else if (el.hasAttribute('data-week-year')) {
        /* this week if it's in there, else the season's first */
        var list = weeksOf(Number(el.value));
        start = (list.filter(function (w) { return w.start === monday; })[0] || list.filter(function (w) { return w.kind === 'week'; })[0] || list[0]).start;
        focus = '[data-week-year]';
        draw();
      } else if (el.hasAttribute('data-try')) {
        tries[el.getAttribute('data-try')] = el.value;
        if (el.getAttribute('data-try') === 'game') { focus = '[data-try="game"]'; draw(); }
      }
    }, { signal: signal });

    draw().then(function () {
      try {
        var said = window.sessionStorage.getItem(SAID);
        if (said) { window.sessionStorage.removeItem(SAID); page.say(said); }
      } catch (err) { /* fine */ }
    }, function (err) { page.say(err.message); });
    return draw;
  }

  EGE.simReal = { mount: mount };
}());
