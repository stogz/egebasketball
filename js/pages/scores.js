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
    var round = g.round ? 'GAME ' + g.game + ' · ' : '';
    if (!g.score) {
      return '<a class="score-box score-box--live" href="#live/' + g.id + '">' + live +
        '<span class="score-box__row"><span>' + ui.esc(g.away.abbr) + '</span><b>–</b></span>' +
        '<span class="score-box__row"><span>@ ' + ui.esc(g.home.abbr) + '</span><b>–</b></span>' +
        '<span class="score-box__foot">' + round + (g.live.startAt ? 'ON NOW' : 'PREMIERES SOON') + '</span></a>';
    }
    var awayWon = g.score[1] > g.score[0];
    return '<a class="score-box" href="#game/' + g.id + '" title="' + ui.esc(g.away.full + ' at ' + g.home.full) + '">' + live +
      '<span class="score-box__row' + (awayWon ? ' is-win' : '') + '"><span>' + ui.esc(g.away.abbr) + '</span><b>' + g.score[1] + '</b></span>' +
      '<span class="score-box__row' + (awayWon ? '' : ' is-win') + '"><span>@ ' + ui.esc(g.home.abbr) + '</span><b>' + g.score[0] + '</b></span>' +
      '<span class="score-box__foot">' + round + 'FINAL' + (g.ot ? '/' + (g.ot > 1 ? g.ot : '') + 'OT' : '') + '</span></a>';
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

  /* high school: the six's games week by week (#scores/hs-<week>), a full
     line each, and their records */
  function highSchool(h, want, signal) {
    $('sc-win').hidden = true;
    $('hs-scores').hidden = false;
    $('hs-records-win').hidden = false;
    $('sc-other').textContent = 'TEAMS ▸';
    if (!EGE.shell.teamsLocked()) { $('sc-other').href = '#teams'; }
    $('hsr-table').innerHTML = ui.hsRecordTable(h.records);
    var sel = $('hsc-week');
    $('hsc-count').textContent = h.season + ' · ' + h.played + ' OF ' + h.of + ' WEEKS';
    if (!h.weeks.length) {
      sel.innerHTML = '<option>None yet</option>';
      sel.disabled = true;
      $('hsc-table').innerHTML = '<tbody><tr><td class="muted">No games yet.</td></tr></tbody>';
      return;
    }
    sel.innerHTML = h.weeks.map(function (w) { return '<option value="' + w.n + '">Week ' + w.n + ' · ' + ui.esc(w.label) + '</option>'; }).join('');
    var wk = h.weeks.filter(function (w) { return w.n === want; })[0] || h.weeks[0];
    sel.value = String(wk.n);
    var X = EGE.economy;
    $('hsc-table').innerHTML = '<thead><tr><th scope="col">PLAYER</th><th scope="col">RESULT</th>' + ui.statHead() + '<th scope="col">GRADE</th></tr></thead><tbody>' +
      wk.lines.map(function (l) {
        var extra = (l.booster && X.boosters[l.booster] ? ' <span class="sticker sticker--' + l.booster + '" title="' + ui.esc(X.boosters[l.booster].name) + '">' + X.boosters[l.booster].mult + '</span>' : '') +
          (l.streaks ? ' ' + l.streaks.map(function (x) { return ui.flame(x.tier, 12); }).join('') : '');
        return '<tr' + (l.min ? '' : ' class="is-bench"') + '><th scope="row"><a href="#' + l.id + '">' + ui.esc(l.name) + '</a>' + extra +
          '<span class="muted" style="display:block;font-size:13px">' + ui.esc(l.school) + '</span></th>' +
          '<td class="nowrap"><span class="' + (l.won ? 'win' : 'loss') + '">' + (l.won ? 'W' : 'L') + ' ' + l.us + '–' + l.them + '</span> ' + (l.home ? 'vs ' : '@ ') + ui.esc(l.opp) + '</td>' +
          ui.statCells(l.box) + '<td>' + (l.min ? ui.esc(l.grade || '—') : 'DNP') + '</td></tr>';
      }).join('') + '</tbody>';
    sel.addEventListener('change', function () { location.hash = '#scores/hs-' + sel.value; }, { signal: signal });
  }

  EGE.view('scores', { title: 'Scores', tab: 'teams', mount: function (ctx, arg, signal) {
    var hsWant = /^hs-(\d+)$/.exec(arg || '');
    if ((ctx.season.level === 'hs' && !data.testing()) || hsWant) {
      data.highSchool().then(function (h) {
        if (signal.aborted) { return; }
        if (h) { highSchool(h, hsWant ? Number(hsWant[1]) : null, signal); } else { draw(null); }
      });
      $('sc-batch').addEventListener('change', function () { location.hash = '#scores/' + $('sc-batch').value; }, { signal: signal });
      return;
    }
    var want = Number(arg) || null;
    var year = data.testing() ? data.teamsYear() : EGE.config.year;
    function draw(n) {
      data.listGames(year, n).then(function (res) {
        var sel = $('sc-batch');
        if (!res.published) {
          sel.innerHTML = '<option>None yet</option>';
          sel.disabled = true;
          $('sc-count').textContent = res.label;
          $('sc-days').innerHTML = '<p class="note-95">Nothing published for ' + ui.esc(res.label) + ' yet. The admin plays the season two weeks at a time from <a href="#sim">the simulation page</a>.</p>';
          return;
        }
        sel.innerHTML = res.batches.map(function (b) { return '<option value="' + b.n + '">' + ui.esc(b.label) + '</option>'; }).join('');
        sel.value = String(res.batch);
        $('sc-count').textContent = res.label + ' · ' + res.games.length + (res.games.length === 1 ? ' GAME' : ' GAMES');
        $('sc-champ').innerHTML = res.champion && res.games.some(function (g) { return g.round === 4; }) ? '<p class="score-champ">' + ui.teamLogo(res.champion, year) + '<span>' + ui.esc(res.championName || '') + ' · NBA champions</span></p>' : '';
        var byDay = {};
        res.games.forEach(function (g) { (byDay[g.date] = byDay[g.date] || []).push(g); });
        $('sc-days').innerHTML = Object.keys(byDay).sort().map(function (d) {
          var list = byDay[d];
          return '<div class="score-day' + (list.length === 1 ? ' score-day--one' : '') + '"><h3 class="score-day__head">' + ui.esc(T.fmt(T.parse(d)).toUpperCase()) +
            (list[0].round ? (list.length === 1 ? '<br>' : ' · ') + ui.esc(EGE.season.ROUND_NAMES[list[0].round].toUpperCase()) : '') + '</h3>' +
            '<div class="score-grid">' + list.map(scoreBox).join('') + '</div></div>';
        }).join('');
      });
      data.simStandings(year).then(function (st) { if (st) { bracket(st); } });
    }
    $('sc-batch').addEventListener('change', function () { location.hash = '#scores/' + $('sc-batch').value; }, { signal: signal });
    draw(want);
  } });
}());
