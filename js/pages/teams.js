/* ==========================================================================
   EGE in the NBA: Teams, full standings and where the six play
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;

  function table(rows) {
    return '<table class="table-95 table-95--hover"><thead><tr><th scope="col">#</th><th scope="col">TEAM</th>' +
      '<th scope="col" class="num">W</th><th scope="col" class="num">L</th><th scope="col" class="num">PCT</th><th scope="col" class="num">GB</th></tr></thead><tbody>' +
      rows.map(function (r) {
        /* a line under 6th (playoffs) and 10th (play-in) */
        var cut = r.rank === 6 || r.rank === 10 ? ' style="box-shadow: inset 0 -2px var(--w95-navy)"' : '';
        return '<tr' + cut + '><td>' + r.rank + '</td><th scope="row">' + ui.esc(r.team) + '</th><td class="num">' + r.w +
          '</td><td class="num">' + r.l + '</td><td class="num">' + r.pct + '</td><td class="num">' + r.gb + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  EGE.view('teams', { title: 'Teams', tab: 'teams', mount: function (ctx, arg, signal) {
    document.getElementById('as-of').textContent = 'AFTER WEEK ' + (ctx.season.week - 1);
    EGE.data.listStandings().then(function (st) {
      document.getElementById('east').innerHTML = table(st.east);
      document.getElementById('west').innerHTML = table(st.west);
    });
    EGE.data.listPlayers().then(function (players) {
      document.getElementById('six-teams').innerHTML = players.map(function (p) {
        return '<a class="cell pcard" style="background:var(--party-cell)" href="#' + p.id + '">' + EGE.icon('teams', 36) +
          '<span class="pcard__text"><span class="pcard__name">' + ui.esc(p.name.toUpperCase()) + '</span>' +
          '<span class="pcard__meta">TEAM ' + p.team + ' · ' + p.conference + '</span></span></a>';
      }).join('');
    });
  } });
}());
