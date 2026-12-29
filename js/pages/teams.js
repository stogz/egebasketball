/* ==========================================================================
   EGE in the NBA: Teams. The standings of any season (#teams/98 is
   1997-98), each team a link to its page, and that season's playoffs under
   them (js/bracket.js): how they went, or who would meet if it ended today.
   While the six are in high school it's locked (js/shell.js), and the
   admin sees the league's first season, 1997-98, before opening night.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;

  function link(id, year) { return '#team/' + EGE.franchises.code(id, year); }

  /* a line under the last playoff spot (8th until 2020, then 6th) and the
     play-in (10th), all season long */
  function table(rows, st, year) {
    return '<table class="table-95 table-95--hover"><thead><tr><th scope="col">#</th><th scope="col">TEAM</th>' +
      '<th scope="col" class="num">W</th><th scope="col" class="num">L</th><th scope="col" class="num">PCT</th><th scope="col" class="num">GB</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var cut = r.rank === st.playoffLine || r.rank === st.playInLine ? ' class="playoff-line"' : '';
        return '<tr' + cut + '><td>' + r.rank + '</td><th scope="row"><a class="team-cell" href="' + link(r.id, year) + '" title="' + ui.esc(r.full) + '">' + ui.teamLogo(r.id, year) + ui.esc(r.team) + '</a></th><td class="num">' + r.w +
          '</td><td class="num">' + r.l + '</td><td class="num">' + r.pct + '</td><td class="num">' + r.gb + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  EGE.view('teams', { title: 'Teams', tab: 'league', section: 'standings', mount: function (ctx, arg, signal) {
    if (EGE.shell.teamsLocked()) { ui.teamsWall(document.getElementById('teams-page')); return; }
    /* #teams/97 is 1996-97; anything else is this season */
    var now = EGE.data.teamsYear();
    var years = EGE.data.teamSeasons();
    var asked = /^\d\d$/.test(arg) ? (Number(arg) >= 90 ? 1900 : 2000) + Number(arg) - 1 : now;
    var year = years.indexOf(asked) === -1 ? now : asked;
    ui.seasonNav(document.getElementById('ts-season'), years, year, function (y) { return '#teams/' + ('0' + (y + 1) % 100).slice(-2); });
    EGE.data.listStandings(year).then(function (st) {
      if (signal.aborted) { return; }
      document.getElementById('as-of').innerHTML = (st.sim ? '<a href="#scores">SCORES ▸</a> ' : '') +
        (st.games === 0 ? '' : (st.games >= st.of ? 'FINAL' : 'AFTER ' + st.games + ' OF ' + st.of + ' GAMES')) +
        (st.sim || st.real || !st.games ? '' : ' · ESTIMATED');
      document.getElementById('east').innerHTML = table(st.east, st, year);
      document.getElementById('west').innerHTML = table(st.west, st, year);
    });
    EGE.data.bracket(year).then(function (b) {
      if (!signal.aborted) { document.getElementById('bracket').innerHTML = EGE.bracket.draw(b); }
    });
  } });
}());
