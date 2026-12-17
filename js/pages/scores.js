/* ==========================================================================
   EGE in the NBA: Scores. #scores, #scores/<batch>
   Every game the sim has published, two weeks at a time, day by day, and
   the playoff picture once it starts. Under the TEAMS tab.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var T = EGE.timeline;
  var $ = function (id) { return document.getElementById(id); };

  /* one score: the winner in bold, a LIVE that hasn't aired shows no score */
  function scoreBox(g) {
    var live = g.live ? '<span class="live-chip' + (g.live.hidden ? '' : ' live-chip--done') + '">LIVE</span>' : '';
    var round = g.round ? '<span class="score-box__round">G' + g.game + '</span>' : '';
    if (!g.score) {
      return '<a class="score-box score-box--live" href="#live/' + g.id + '">' + live + round +
        '<span class="score-box__row"><span>' + ui.esc(g.away.abbr) + '</span><b>–</b></span>' +
        '<span class="score-box__row"><span>@ ' + ui.esc(g.home.abbr) + '</span><b>–</b></span>' +
        '<span class="score-box__foot">' + (g.live.startAt ? 'ON NOW' : 'PREMIERES SOON') + '</span></a>';
    }
    var awayWon = g.score[1] > g.score[0];
    return '<a class="score-box" href="#game/' + g.id + '" title="' + ui.esc(g.away.full + ' at ' + g.home.full) + '">' + live + round +
      '<span class="score-box__row' + (awayWon ? ' is-win' : '') + '"><span>' + ui.esc(g.away.abbr) + '</span><b>' + g.score[1] + '</b></span>' +
      '<span class="score-box__row' + (awayWon ? '' : ' is-win') + '"><span>@ ' + ui.esc(g.home.abbr) + '</span><b>' + g.score[0] + '</b></span>' +
      '<span class="score-box__foot">FINAL' + (g.ot ? '/' + (g.ot > 1 ? g.ot : '') + 'OT' : '') + '</span></a>';
  }

  function bracket(st) {
    var po = st.playoffs;
    if (!po) { $('sc-bracket-win').hidden = true; return; }
    $('sc-bracket-win').hidden = false;
    var abbr = {};
    st.table.East.concat(st.table.West).forEach(function (r) { abbr[r.id] = r.abbr; });
    var rows = po.series.slice().sort(function (a, b) { return a.round - b.round || (a.conf || '').localeCompare(b.conf || '') || a.slot - b.slot; });
    $('sc-bracket').innerHTML = '<thead><tr><th scope="col">ROUND</th><th scope="col">SERIES</th><th scope="col" class="num">GAMES</th><th scope="col">WHERE IT STANDS</th></tr></thead><tbody>' +
      rows.map(function (se) {
        var w = Math.max(se.wins[0], se.wins[1]);
        var l = Math.min(se.wins[0], se.wins[1]);
        var lead = se.wins[0] >= se.wins[1] ? se.hi : se.lo;
        var where = se.winner ? '<b>' + abbr[se.winner] + ' win ' + w + '-' + l + '</b>' : (!se.games.length ? 'Starts ' + T.fmt(T.parse(se.start), false) : (w === l ? 'Tied ' + w + '-' + l : abbr[lead] + ' lead ' + w + '-' + l));
        return '<tr><td class="nowrap">' + ui.esc(EGE.season.ROUND_NAMES[se.round]) + (se.conf ? ' · ' + se.conf.charAt(0) : '') + '</td>' +
          '<th scope="row" class="nowrap">(' + se.hiSeed + ') ' + abbr[se.hi] + ' v (' + se.loSeed + ') ' + abbr[se.lo] + '</th>' +
          '<td class="num">' + se.games.length + ' of ' + se.best + '</td><td>' + where + '</td></tr>';
      }).join('') + '</tbody>';
  }

  EGE.view('scores', { title: 'Scores', tab: 'teams', mount: function (ctx, arg, signal) {
    var want = Number(arg) || null;
    function draw(n) {
      data.listGames(EGE.config.year, n).then(function (res) {
        var sel = $('sc-batch');
        if (!res.published) {
          sel.innerHTML = '<option>None yet</option>';
          sel.disabled = true;
          $('sc-count').textContent = res.label;
          $('sc-days').innerHTML = '<p class="note-95" style="margin:8px">Nothing published for ' + ui.esc(res.label) + ' yet. The admin plays the season two weeks at a time from <a href="#sim">the sim page</a>.</p>';
          return;
        }
        sel.innerHTML = res.batches.map(function (b) { return '<option value="' + b.n + '">' + ui.esc(b.label) + '</option>'; }).join('');
        sel.value = String(res.batch);
        $('sc-count').textContent = res.label + ' · ' + res.games.length + ' GAMES';
        $('sc-champ').innerHTML = res.champion ? '<p class="note-95" style="margin:8px"><b>Champions: ' + ui.esc(res.championName || '') + '</b></p>' : '';
        var byDay = {};
        res.games.forEach(function (g) { (byDay[g.date] = byDay[g.date] || []).push(g); });
        $('sc-days').innerHTML = Object.keys(byDay).sort().map(function (d) {
          var list = byDay[d];
          return '<div class="score-day"><h3 class="score-day__head">' + ui.esc(T.fmt(T.parse(d)).toUpperCase()) +
            (list[0].round ? ' · ' + ui.esc(EGE.season.ROUND_NAMES[list[0].round].toUpperCase()) : '') + '</h3>' +
            '<div class="score-grid">' + list.map(scoreBox).join('') + '</div></div>';
        }).join('');
      });
      data.simStandings(EGE.config.year).then(function (st) { if (st) { bracket(st); } });
    }
    $('sc-batch').addEventListener('change', function () { location.hash = '#scores/' + $('sc-batch').value; }, { signal: signal });
    draw(want);
  } });
}());
