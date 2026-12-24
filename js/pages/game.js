/* ==========================================================================
   EGE in the NBA: one game. #game/<id>  (#game/<id>/preview for the admin)
   The final, the quarters, both box scores and the play-by-play. The box
   score and the plays are the game played again from its seed (the sim is
   deterministic), checked against the published score.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var G = EGE.game;
  var T = EGE.timeline;
  var $ = function (id) { return document.getElementById(id); };

  function mmss(sec) {
    var m = Math.floor(sec / 60);
    var s = Math.round(sec - m * 60);
    if (s === 60) { m += 1; s = 0; }
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function frac(a, b) { return a + '-' + b; }

  /* one team's box score */
  function box(lines, team, name) {
    var played = lines.filter(function (b) { return b.sec > 0; });
    var dnp = lines.filter(function (b) { return b.sec <= 0; });
    var row = function (b) {
      return '<tr><th scope="row" class="nowrap">' + ui.playerLink(b) + ' <span class="muted">' + b.pos + '</span></th>' +
        '<td class="num">' + mmss(b.sec) + '</td><td class="num"><b>' + b.pts + '</b></td><td class="num">' + frac(b.fgm, b.fga) + '</td><td class="num">' + frac(b.tpm, b.tpa) + '</td>' +
        '<td class="num">' + frac(b.ftm, b.fta) + '</td><td class="num">' + b.oreb + '</td><td class="num">' + (b.oreb + b.dreb) + '</td><td class="num">' + b.ast + '</td>' +
        '<td class="num">' + b.stl + '</td><td class="num">' + b.blk + '</td><td class="num">' + b.tov + '</td><td class="num">' + b.pf + '</td>' +
        '<td class="num">' + (b.pm > 0 ? '+' : '') + b.pm + '</td></tr>';
    };
    var starters = played.filter(function (b) { return b.starter; });
    var bench = played.filter(function (b) { return !b.starter; });
    var tot = team;
    var pct = function (m, a) { return a ? (m / a * 100).toFixed(1) : '—'; };
    return '<section class="window" aria-label="' + ui.esc(name) + ' box score"><div class="titlebar">' + ui.esc(name.toUpperCase()) + '</div>' +
      '<div class="well table-wrap" style="margin-top:3px"><table class="table-95 table-95--compact box-95"><thead><tr><th scope="col">PLAYER</th>' +
      ['MIN', 'PTS', 'FG', '3P', 'FT', 'OR', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF', '+/-'].map(function (h) { return '<th scope="col" class="num">' + h + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      '<tr class="group-row"><td colspan="14">STARTERS</td></tr>' + starters.map(row).join('') +
      '<tr class="group-row"><td colspan="14">BENCH</td></tr>' + bench.map(row).join('') +
      (dnp.length ? '<tr><td colspan="14" class="muted">DNP: ' + dnp.map(function (b) { return ui.playerLink(b); }).join(', ') + '</td></tr>' : '') +
      '<tr class="box-95__total"><th scope="row">TEAM</th><td class="num"></td><td class="num"><b>' + tot.pts + '</b></td><td class="num">' + frac(tot.fgm, tot.fga) + '</td>' +
      '<td class="num">' + frac(tot.tpm, tot.tpa) + '</td><td class="num">' + frac(tot.ftm, tot.fta) + '</td><td class="num">' + tot.oreb + '</td><td class="num">' + (tot.oreb + tot.dreb) + '</td>' +
      '<td class="num">' + tot.ast + '</td><td class="num">' + tot.stl + '</td><td class="num">' + tot.blk + '</td><td class="num">' + tot.tov + '</td><td class="num">' + tot.pf + '</td><td></td></tr>' +
      '</tbody></table></div><p class="soft-95" style="margin:8px">FG ' + pct(tot.fgm, tot.fga) + '% · 3P ' + pct(tot.tpm, tot.tpa) + '% · FT ' + pct(tot.ftm, tot.fta) + '% · ' +
      tot.poss + ' possessions · ' + tot.paintPts + ' in the paint · ' + tot.fbPts + ' on the break</p></section>';
  }

  /* the scoreboard: away on the left, home on the right, like a broadcast */
  function board(g, score, extra) {
    var s = score || ['–', '–'];
    var awayWon = score && score[1] > score[0];
    return '<div class="scoreboard__team' + (score && awayWon ? ' is-win' : '') + '"><span class="scoreboard__abbr">' + ui.esc(g.away.abbr) + '</span><span class="scoreboard__name">' + ui.esc(g.away.full) + '</span><span class="scoreboard__pts">' + s[1] + '</span></div>' +
      '<div class="scoreboard__mid">' + (extra || '') + '</div>' +
      '<div class="scoreboard__team scoreboard__team--home' + (score && !awayWon ? ' is-win' : '') + '"><span class="scoreboard__pts">' + s[0] + '</span><span class="scoreboard__name">' + ui.esc(g.home.full) + '</span><span class="scoreboard__abbr">' + ui.esc(g.home.abbr) + '</span></div>';
  }

  function periods(g) {
    var heads = g.periods.map(function (p, i) { return '<th scope="col" class="num">' + G.periodLabel(i + 1) + '</th>'; }).join('');
    var line = function (side, abbr) {
      return '<tr><th scope="row">' + ui.esc(abbr) + '</th>' + g.periods.map(function (p) { return '<td class="num">' + p[side] + '</td>'; }).join('') +
        '<td class="num"><b>' + g.score[side] + '</b></td></tr>';
    };
    return '<table class="table-95 table-95--compact"><thead><tr><th scope="col"></th>' + heads + '<th scope="col" class="num">T</th></tr></thead><tbody>' +
      line(1, g.away.abbr) + line(0, g.home.abbr) + '</tbody></table>';
  }

  /* the plays of one period, newest last, scores where they change */
  function plays(g, period) {
    var last = '';
    return g.plays.filter(function (p) { return p.period === period && p.type !== 'tip' || (period === 1 && p.type === 'tip'); }).map(function (p) {
      var sc = p.score[1] + '-' + p.score[0];
      var scored = sc !== last && (p.type === 'shot' || p.type === 'ft');
      last = sc;
      var abbr = p.side === 0 ? g.home.abbr : g.away.abbr;
      var cls = p.type === 'sub' ? ' pbp__row--sub' : (scored ? ' pbp__row--score' : '');
      return '<li class="pbp__row' + cls + '"><span class="pbp__clock">' + p.clock + '</span><span class="pbp__team">' + (p.type === 'end' ? '' : ui.esc(abbr)) + '</span>' +
        '<span class="pbp__text">' + ui.esc(p.text) + '</span><span class="pbp__score">' + (scored ? sc : '') + '</span></li>';
    }).join('');
  }

  EGE.view('game', { title: 'Game', tab: 'teams', mount: function (ctx, arg, signal) {
    var parts = String(arg || '').split('/');
    var id = parts[0];
    var preview = parts[1] === 'preview';
    $('gm-path').textContent = 'C:\\EGE\\GAMES\\' + id + '.BOX';
    if (preview) { $('gm-back').setAttribute('href', '#sim'); $('gm-back').textContent = '◀ Sim'; }
    data.getGame(id, { preview: preview, admin: preview }).then(function (g) {
      var when = T.fmt(T.parse(g.date)) + (g.roundName ? ' · ' + g.roundName + ', game ' + g.game : '');
      if (g.live && g.live.hidden && !g.box) {
        $('gm-board').innerHTML = board(g, null, '<span class="live-chip">LIVE</span><span>' + ui.esc(when) + '</span>');
        $('gm-periods').hidden = true;
        $('gm-pbp-win').hidden = true;
        $('gm-note').innerHTML = 'This game premieres LIVE, so its score stays hidden until it airs. <a href="#live/' + g.id + '">Go to the LIVE ▸</a>';
        return;
      }
      $('gm-board').innerHTML = board(g, g.score, '<span>' + (g.preview ? 'PREVIEW · ' : '') + 'FINAL' + (g.ot ? '/' + (g.ot > 1 ? g.ot : '') + 'OT' : '') + '</span><span>' + ui.esc(when) + '</span>' +
        (g.live ? '<a class="live-chip" href="#live/' + g.id + '">LIVE</a>' : '') + (g.gone ? '' : '<a class="soft-95" href="#live/' + g.id + '/test">Watch it play out ▸</a>'));
      if (g.gone) {
        $('gm-periods').hidden = true;
        $('gm-pbp-win').hidden = true;
        $('gm-note').textContent = 'Played before the sim was updated, so only the score is left.';
        return;
      }
      $('gm-periods').innerHTML = periods(g);
      $('gm-note').textContent = 'Played possession by possession by the sim (engine ' + G.VERSION + ', take ' + g.take + '). This box score and play-by-play are the game played again from its seed' +
        (g.check ? ', and they match the published score.' : '; they DON\'T match the published score (the rosters or the engine changed since).') +
        (g.boost ? ' A booster was on this game' + (g.boost.hit ? ' and it got its night.' : (g.boost.rolled ? ', and it never found its night.' : ', and the dice left it as it was.')) : '');
      $('gm-boxes').setAttribute('data-year', g.year);
      $('gm-boxes').innerHTML = box(g.box[1], g.team[1], g.away.full) + box(g.box[0], g.team[0], g.home.full);
      var tabs = $('gm-tabs');
      tabs.innerHTML = g.periods.map(function (p, i) {
        return '<button class="tab-95" type="button" role="tab" data-p="' + (i + 1) + '" aria-selected="' + (i === 0) + '">' + G.periodLabel(i + 1) + '</button>';
      }).join('');
      function show(n) {
        Array.prototype.forEach.call(tabs.children, function (b) { b.setAttribute('aria-selected', String(Number(b.getAttribute('data-p')) === n)); });
        $('gm-pbp').innerHTML = plays(g, n);
      }
      tabs.addEventListener('click', function (e) {
        var b = e.target.closest('[data-p]');
        if (b) { show(Number(b.getAttribute('data-p'))); }
      }, { signal: signal });
      show(1);
    }).catch(function (err) {
      $('gm-board').innerHTML = '<p class="note-95" style="margin:0">' + ui.esc(err.message) + ' <a href="#scores">Back to scores ▸</a></p>';
      $('gm-periods').hidden = true;
      $('gm-pbp-win').hidden = true;
    });
  } });

  EGE.pages = EGE.pages || {};
  EGE.pages.game = { box: box, board: board };
}());
