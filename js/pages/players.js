/* ==========================================================================
   EGE in the NBA: Players, the sortable list. #players/stew filters.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;

  EGE.view('players', { title: 'Players', tab: 'league', section: 'players', mount: function (ctx, arg, signal) {
    var filter = document.getElementById('filter');
    var sort = document.getElementById('sort');
    var rows = document.getElementById('rows');
    var count = document.getElementById('count');
    filter.value = arg || '';

    EGE.data.listPlayers().then(function (players) {
      function draw() {
        var q = filter.value.trim().toLowerCase();
        var key = sort.value;
        var list = players.filter(function (p) {
          return !q || (p.name + ' ' + p.team + ' ' + p.teamShort + ' ' + p.pos).toLowerCase().indexOf(q) !== -1;
        }).sort(function (a, b) {
          if (key === 'last') { return a.last.localeCompare(b.last); }
          if (key === 'ovr') { return b.ovr - a.ovr; }
          return b.stats[key] - a.stats[key];
        });
        count.textContent = list.length + ' of ' + players.length;
        rows.innerHTML = list.length ? list.map(function (p) {
          var s = p.stats;
          return '<tr><th scope="row"><a href="#' + p.id + '">' + ui.esc(p.name) + '</a>' +
            (p.injury ? ' <span class="loss" style="font-size:13px">' + ui.esc(p.injury) + '</span>' : '') + '</th>' +
            '<td title="' + ui.esc(p.team) + '">' + ui.esc(p.teamShort) + '</td><td>' + p.pos + '</td><td class="num">' + s.gp + '</td><td class="num">' + s.min.toFixed(1) + '</td>' +
            '<td class="num">' + s.pts.toFixed(1) + '</td><td class="num">' + s.reb.toFixed(1) + '</td><td class="num">' + s.ast.toFixed(1) + '</td>' +
            '<td class="num">' + (s.fg == null ? '—' : s.fg.toFixed(1)) + '</td><td class="num">' + (s.tp == null ? '—' : s.tp.toFixed(1)) + '</td>' +
            '<td class="num"><span style="display:inline-flex">' + ui.tier(p.ovr, 'sm', false) + '</span></td></tr>';
        }).join('') : '<tr><td colspan="11">No player matches "' + ui.esc(q) + '".</td></tr>';
      }
      filter.addEventListener('input', function () {
        /* keep the address in step without redrawing the view */
        var q = filter.value.trim();
        history.replaceState(null, '', '#players' + (q ? '/' + encodeURIComponent(q) : ''));
        draw();
      });
      sort.addEventListener('change', draw);
      draw();
    });
  } });
}());
