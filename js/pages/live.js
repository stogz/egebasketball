/* ==========================================================================
   EGE in the NBA: a LIVE. #live/<id>   (#live/<id>/test: any game, from now)
   LIVES (Website.md): games premiered play-by-play in real time, like EGE
   Football's live games. Each of the six has five a season. A published
   LIVE waits, score hidden, until the admin starts it; then everyone
   watching sees the same play at the same moment (the start time is
   saved, so the page works out where the game is from the clock). A
   quarter takes about six minutes, halftime two (EGE.data.LIVE_TIMING).
   The test mode plays any published game from the moment you open it,
   faster if you like, for trying it out before the six are on NBA rosters.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var G = EGE.game;
  var T = EGE.timeline;
  var $ = function (id) { return document.getElementById(id); };

  function leaders(g, upto) {
    /* points, rebounds and assists so far, from the plays */
    var line = [{}, {}];
    g.plays.slice(0, upto).forEach(function (p) {
      var r = p.raw;
      var side = r[2];
      var add = function (s, i, k, n) { if (i === -1 || i === undefined) { return; } var L = line[s][i] = line[s][i] || { pts: 0, reb: 0, ast: 0 }; L[k] += n; };
      if (p.type === 'shot' && r[6]) { add(side, r[4], 'pts', r[5] === 'three' || r[5] === 'heave' ? 3 : 2); add(side, r[9], 'ast', 1); }
      if (p.type === 'ft' && r[5]) { add(side, r[4], 'pts', 1); }
      if (p.type === 'reb') { add(side, r[4], 'reb', 1); }
    });
    var team = function (s, abbr) {
      var rows = Object.keys(line[s]).map(function (i) { return { name: g.names[s][i], l: line[s][i] }; });
      var top = function (k) {
        var best = rows.slice().sort(function (a, b) { return b.l[k] - a.l[k]; })[0];
        return best && best.l[k] ? ui.esc(best.name) + ' ' + best.l[k] : '—';
      };
      return '<tr><th scope="row">' + ui.esc(abbr) + '</th><td>' + top('pts') + '</td><td>' + top('reb') + '</td><td>' + top('ast') + '</td></tr>';
    };
    return '<table class="table-95 table-95--compact"><thead><tr><th scope="col"></th><th scope="col">PTS</th><th scope="col">REB</th><th scope="col">AST</th></tr></thead><tbody>' +
      team(1, g.away.abbr) + team(0, g.home.abbr) + '</tbody></table>';
  }

  function board(g, p, done) {
    var score = p ? p.score : [0, 0];
    var mid = done ? '<span class="scoreboard__clock">FINAL' + (g.ot ? '/' + (g.ot > 1 ? g.ot : '') + 'OT' : '') + '</span>'
      : (p ? '<span class="scoreboard__clock">' + G.periodLabel(Math.max(1, p.period)) + ' ' + p.clock + '</span>' : '<span class="scoreboard__clock">TIP-OFF SOON</span>');
    return EGE.pages.game.board(g, score, '<span class="live-chip' + (done ? ' live-chip--done' : '') + '">LIVE</span>' + mid +
      '<span>' + ui.esc(T.fmt(T.parse(g.date)) + (g.roundName ? ' · ' + g.roundName + ', game ' + g.game : '')) + '</span>');
  }

  EGE.view('live', { title: 'LIVE', tab: 'league', section: 'scores', mount: function (ctx, arg, signal) {
    var parts = String(arg || '').split('/');
    var id = parts[0];
    var test = parts[1] === 'test';
    $('lv-path').textContent = 'C:\\EGE\\LIVE\\' + id + (test ? '.TEST' : '.LIVE');
    var timer = null;
    signal.addEventListener('abort', function () { if (timer) { clearInterval(timer); } });

    function load() {
      return data.getLive(id, { test: test }).then(function (g) {
        if (!g.isLive && !test) {
          $('lv-board').innerHTML = EGE.pages.game.board(g, g.score, '<span>Not a LIVE</span>');
          $('lv-note').innerHTML = 'This game wasn\'t a LIVE. <a href="#game/' + g.id + '">Box score ▸</a> · <a href="#live/' + g.id + '/test">Watch it play out anyway ▸</a>';
          return;
        }
        if (g.waiting) {
          $('lv-board').innerHTML = board(g, null, false);
          $('lv-note').textContent = 'Waiting for the admin to start it. Everyone watching sees it from tip-off at the same moment.';
          if (EGE.auth.isAdmin()) {
            $('lv-tools').innerHTML = '<button class="btn-95 btn-95--default" type="button" id="lv-start">Start the LIVE (admin)</button>';
            $('lv-start').addEventListener('click', function () {
              data.liveStart(id).then(function () { load(); }).catch(function (e) { ui.toast('LIVE', ui.esc(e.message), 'warning'); });
            }, { signal: signal });
          } else {
            $('lv-tools').innerHTML = '';
          }
          /* live: look for the admin's start every 15 seconds */
          if (EGE.neon && EGE.neon.live && !timer) {
            timer = setInterval(function () {
              EGE.neon.sync(true).then(function (changed) { if (changed) { clearInterval(timer); timer = null; load(); } });
            }, 15000);
          }
          return;
        }
        run(g);
      }).catch(function (e) {
        $('lv-board').innerHTML = '<p class="note-95" style="margin:0">' + ui.esc(e.message) + ' <a href="#scores">Back to scores ▸</a></p>';
      });
    }

    function run(g) {
      var speed = 1;
      var startAt = test ? Date.now() : g.startAt;
      /* in test mode the clock can run faster; changing speed keeps the spot */
      var offset = 0;
      var since = startAt;
      $('lv-tools').innerHTML = (test ? '<label>Speed <select class="field-95" id="lv-speed"><option value="1">Real time</option><option value="4">4x</option><option value="16">16x</option><option value="60">60x</option></select></label>' : '') +
        '<a class="btn-95 ml-auto" href="#game/' + g.id + '">Box score</a>';
      if (test) {
        $('lv-speed').addEventListener('change', function () {
          var now = Date.now();
          offset += (now - since) * speed;
          since = now;
          speed = Number($('lv-speed').value);
        }, { signal: signal });
        $('lv-note').textContent = 'Test: the game plays from the moment you opened it, for you only. A real LIVE starts for everyone when the admin starts it.';
      } else {
        $('lv-note').textContent = 'Started ' + new Date(g.startAt).toLocaleTimeString() + '. A quarter takes about six minutes, halftime two.';
      }
      var shown = 0;
      var feed = $('lv-feed');
      function tick() {
        var elapsed = offset + (Date.now() - since) * speed;
        var upto = 0;
        while (upto < g.plays.length && g.plays[upto].ms <= elapsed) { upto += 1; }
        var done = elapsed >= g.duration;
        if (upto !== shown || done) {
          var html = '';
          for (var i = shown; i < upto; i += 1) {
            var p = g.plays[i];
            if (p.type === 'sub') { continue; }
            var abbr = p.side === 0 ? g.home.abbr : g.away.abbr;
            var big = p.type === 'shot' && p.raw[6] && (p.raw[5] === 'three' || /dunk|alley/.test(p.raw[7]));
            html = '<li class="pbp__row' + (big ? ' pbp__row--big' : (p.type === 'shot' && p.raw[6] || (p.type === 'ft' && p.raw[5]) ? ' pbp__row--score' : '')) + '">' +
              '<span class="pbp__clock">' + (p.type === 'end' ? '' : G.periodLabel(Math.max(1, p.period)) + ' ' + p.clock) + '</span><span class="pbp__team">' + (p.type === 'end' ? '' : ui.esc(abbr)) + '</span>' +
              '<span class="pbp__text">' + ui.esc(p.text) + '</span><span class="pbp__score">' + p.score[1] + '-' + p.score[0] + '</span></li>' + html;
          }
          feed.insertAdjacentHTML('afterbegin', html);
          shown = upto;
          var cur = upto ? g.plays[upto - 1] : null;
          $('lv-board').innerHTML = board(g, done ? { score: g.final } : cur, done);
          $('lv-leaders').innerHTML = leaders(g, upto);
          $('lv-bar').style.width = Math.min(100, elapsed / g.duration * 100).toFixed(1) + '%';
        }
        if (done && timer) { clearInterval(timer); timer = null; }
      }
      tick();
      timer = setInterval(tick, 500);
    }
    load();
  } });
}());
