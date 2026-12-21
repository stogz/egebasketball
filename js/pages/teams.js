/* ==========================================================================
   EGE in the NBA: Teams. Where the six play, full standings, every front
   office's mode this season (js/management.js) and its identity
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;

  /* a line under the last playoff spot (8th until 2020, then 6th) and the play-in (10th) */
  function table(rows, st) {
    return '<table class="table-95 table-95--hover"><thead><tr><th scope="col">#</th><th scope="col">TEAM</th>' +
      '<th scope="col" class="num">W</th><th scope="col" class="num">L</th><th scope="col" class="num">PCT</th><th scope="col" class="num">GB</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var cut = r.rank === st.playoffLine || r.rank === st.playInLine ? ' style="box-shadow: inset 0 -2px var(--w95-navy)"' : '';
        return '<tr' + cut + '><td>' + r.rank + '</td><th scope="row"><a class="team-cell" href="#team/' + r.id + '" title="' + ui.esc(r.full) + '">' + ui.teamLogo(r.id, EGE.config.year) + ui.esc(r.team) + '</a></th><td class="num">' + r.w +
          '</td><td class="num">' + r.l + '</td><td class="num">' + r.pct + '</td><td class="num">' + r.gb + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  /* every team's mode this season, why, and what it's looking for */
  function modes(teams) {
    var M = EGE.management;
    var order = ['contending', 'declining', 'hopeful', 'developing', 'rebuilding'];
    var sel = document.getElementById('fm-filter');
    sel.innerHTML += order.map(function (k) { return '<option value="' + k + '">' + ui.esc(M.mode[k].label) + '</option>'; }).join('');
    var count = {};
    teams.forEach(function (t) { count[t.mode] = (count[t.mode] || 0) + 1; });
    document.getElementById('fm-strip').innerHTML = order.map(function (k) {
      return '<button type="button" class="mode-strip__item" data-mode="' + k + '" aria-label="Show ' + ui.esc(M.mode[k].label) + ' teams">' +
        ui.modeChip(k) + '<b>' + (count[k] || 0) + '</b></button>';
    }).join('');

    function draw() {
      var only = sel.value;
      var rows = teams.filter(function (t) { return !only || t.mode === only; }).sort(function (a, b) {
        return order.indexOf(a.mode) - order.indexOf(b.mode) || b.wins - a.wins;
      });
      document.getElementById('fm-count').textContent = rows.length + ' TEAMS';
      document.getElementById('fm-table').innerHTML = '<thead><tr><th scope="col">TEAM</th><th scope="col" class="num">W-L</th>' +
        '<th scope="col">MODE</th><th scope="col">WHY</th><th scope="col">LOOKING FOR</th></tr></thead><tbody>' +
        rows.map(function (t) {
          return '<tr><th scope="row" class="nowrap"><a class="team-cell" href="#team/' + t.id + '">' + ui.teamLogo(t.id, EGE.config.year) + ui.esc(t.full) + '</a></th>' +
            '<td class="num nowrap">' + t.w + '-' + t.l + '</td><td>' + ui.modeChip(t.mode) + '</td><td>' + ui.esc(t.why) + '</td>' +
            '<td>' + t.needs.slice(0, 2).map(function (n) { return ui.esc(n.label); }).join(', ') + '</td></tr>';
        }).join('') + '</tbody>';
    }
    sel.addEventListener('change', draw);
    document.getElementById('fm-strip').addEventListener('click', function (e) {
      var b = e.target.closest('[data-mode]');
      if (!b) { return; }
      sel.value = sel.value === b.getAttribute('data-mode') ? '' : b.getAttribute('data-mode');
      draw();
    });
    draw();
  }

  /* "Slow (deliberate half-court execution)" -> "Slow" in the table; the full label is the tooltip */
  function short(label) { return label.replace(/\s*\(.*\)$/, ''); }

  function frontOffices() {
    var I = EGE.identities;
    var sel = document.getElementById('fo-season');
    var opts = '';
    for (var y = I.seasons.first; y <= I.seasons.last; y += 1) {
      opts += '<option value="' + y + '">' + y + '–' + String(y + 1).slice(2) + '</option>';
    }
    sel.innerHTML = opts;
    var now = EGE.config.year;
    sel.value = String(Math.max(I.seasons.first, Math.min(I.seasons.last, now)));

    function draw() {
      var year = Number(sel.value);
      var league = I.league(year).sort(function (a, b) { return a.full < b.full ? -1 : 1; });
      document.getElementById('fo-count').textContent = league.length + ' TEAMS';
      document.getElementById('fo-table').innerHTML = '<thead><tr><th scope="col">TEAM</th><th scope="col">FRONT-OFFICE THEME</th>' +
        I.categories.map(function (c) { return '<th scope="col" title="' + ui.esc(c.label) + '">' + c.short + '</th>'; }).join('') +
        '</tr></thead><tbody>' + league.map(function (t) {
          return '<tr><th scope="row" class="nowrap"><span class="team-cell">' + ui.teamLogo(t.id, year) + ui.esc(t.full) + '&nbsp;<span class="muted">' + t.conf.charAt(0) + '</span></span></th>' +
            '<td title="' + ui.esc(t.theme.blurb) + '">' + ui.esc(t.theme.label) + '</td>' +
            I.categories.map(function (c) {
              var o = t.identity[c.key];
              return '<td title="' + ui.esc(o.label) + '">' + ui.esc(short(o.label)) + '</td>';
            }).join('') + '</tr>';
        }).join('') + '</tbody>';

      /* the most common choice in each category this season */
      document.getElementById('fo-trends').innerHTML = '<b>Around the league:</b> ' + I.categories.map(function (c) {
        var count = {};
        league.forEach(function (t) { var k = t.identity[c.key].key; count[k] = (count[k] || 0) + 1; });
        var top = Object.keys(count).sort(function (a, b) { return count[b] - count[a]; })[0];
        return c.short.charAt(0) + c.short.slice(1).toLowerCase() + ': ' + ui.esc(short(I.option[top].label)) + ' (' + count[top] + ')';
      }).join(' · ');
    }
    sel.addEventListener('change', draw);
    draw();
  }

  EGE.view('teams', { title: 'Teams', tab: 'teams', mount: function (ctx, arg, signal) {
    frontOffices();
    var $ = function (id) { return document.getElementById(id); };
    /* before the NBA side starts: the six's high-school records instead */
    EGE.data.highSchool().then(function (h) {
      if (signal.aborted || !h) { return; }
      $('tm-hs-head').hidden = false;
      $('tm-hs-win').hidden = false;
      $('tm-hs-title').textContent = 'RECORDS.TXT · ' + h.season;
      $('tm-hs-records').innerHTML = ui.hsRecordTable(h.records);
    });
    EGE.data.listStandings().then(function (st) {
      if (st.note) {
        $('standings').hidden = true;
        $('standings-grid').hidden = true;
        return;
      }
      document.getElementById('as-of').innerHTML = (st.sim ? '<a href="#scores">SCORES ▸</a> ' : '') +
        (st.games === 0 ? 'BEFORE OPENING NIGHT' : (st.games >= st.of ? 'FINAL' : 'AFTER ' + st.games + ' OF ' + st.of + ' GAMES')) +
        (st.sim ? '' : ' · ESTIMATED');
      document.getElementById('east').innerHTML = table(st.east, st);
      document.getElementById('west').innerHTML = table(st.west, st);
    });
    EGE.data.listTeams().then(function (teams) {
      if (!teams.length) {
        $('modes').hidden = true;
        $('fm-win').hidden = true;
        return;
      }
      modes(teams);
    });
    EGE.data.listPlayers().then(function (players) {
      document.getElementById('six-teams').innerHTML = players.map(function (p) {
        var nba = p.teamId && p.phase === 'nba';
        var link = nba ? '#team/' + p.teamId : '#' + p.id;
        return '<a class="cell pcard" style="background:var(--party-cell)" href="' + link + '">' + ((nba && ui.teamLogo(p.teamId, EGE.config.year, 'md')) || EGE.icon('teams', 36)) +
          '<span class="pcard__text"><span class="pcard__name">' + ui.esc(p.name.toUpperCase()) + '</span>' +
          '<span class="pcard__meta">' + ui.esc(p.team) + (p.conference ? ' · ' + ui.esc(p.conference) : '') + '</span></span></a>';
      }).join('');
    });
  } });
}());
