/* ==========================================================================
   EGE in the NBA: Teams. Where the six play, full standings, every front
   office's mode this season (js/management.js) and its identity.
   While the six are in high school it's locked (js/shell.js), and the
   admin sees the league's first season, 1997-98, before opening night.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;

  function link(id, year) { return '#team/' + EGE.franchises.code(id, year); }

  /* a line under the last playoff spot (8th until 2020, then 6th) and the play-in (10th) */
  function table(rows, st, year) {
    return '<table class="table-95 table-95--hover"><thead><tr><th scope="col">#</th><th scope="col">TEAM</th>' +
      '<th scope="col" class="num">W</th><th scope="col" class="num">L</th><th scope="col" class="num">PCT</th><th scope="col" class="num">GB</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var cut = st.games && (r.rank === st.playoffLine || r.rank === st.playInLine) ? ' style="box-shadow: inset 0 -2px var(--w95-navy)"' : '';
        return '<tr' + cut + '><td>' + r.rank + '</td><th scope="row"><a class="team-cell" href="' + link(r.id, year) + '" title="' + ui.esc(r.full) + '">' + ui.teamLogo(r.id, year) + ui.esc(r.team) + '</a></th><td class="num">' + r.w +
          '</td><td class="num">' + r.l + '</td><td class="num">' + r.pct + '</td><td class="num">' + r.gb + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  /* every team's mode this season, why, and what it's looking for */
  function modes(teams, year) {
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
          return '<tr><th scope="row" class="nowrap"><a class="team-cell" href="' + link(t.id, year) + '">' + ui.teamLogo(t.id, year) + ui.esc(t.full) + '</a></th>' +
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

  function frontOffices(now) {
    var I = EGE.identities;
    var sel = document.getElementById('fo-season');
    var opts = '';
    for (var y = I.seasons.first; y <= I.seasons.last; y += 1) {
      opts += '<option value="' + y + '">' + y + '–' + String(y + 1).slice(2) + '</option>';
    }
    sel.innerHTML = opts;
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

  EGE.view('teams', { title: 'Teams', tab: 'teams', part: function (arg) { return /^\d\d$/.test(arg) ? 'standings' : ''; }, mount: function (ctx, arg, signal) {
    if (EGE.shell.teamsLocked()) { ui.teamsWall(document.getElementById('teams-page')); return; }
    /* #teams/97 is 1996-97; anything else is this season */
    var now = EGE.data.teamsYear();
    var years = EGE.data.teamSeasons();
    var asked = /^\d\d$/.test(arg) ? (Number(arg) >= 90 ? 1900 : 2000) + Number(arg) - 1 : now;
    var year = years.indexOf(asked) === -1 ? now : asked;
    ui.seasonNav(document.getElementById('ts-season'), years, year, function (y) { return '#teams/' + ('0' + (y + 1) % 100).slice(-2); });
    frontOffices(year);
    EGE.data.listStandings(year).then(function (st) {
      if (signal.aborted) { return; }
      document.getElementById('as-of').innerHTML = (st.sim ? '<a href="#scores">SCORES ▸</a> ' : '') +
        (st.games === 0 ? 'BEFORE OPENING NIGHT' : (st.games >= st.of ? 'FINAL' : 'AFTER ' + st.games + ' OF ' + st.of + ' GAMES')) +
        (st.sim || st.real || !st.games ? '' : ' · ESTIMATED');
      document.getElementById('east').innerHTML = table(st.east, st, year);
      document.getElementById('west').innerHTML = table(st.west, st, year);
    });
    /* 1996-97 was before the sim's front offices */
    document.querySelectorAll('#teams-page [data-office]').forEach(function (el) { el.hidden = year < EGE.timeline.nbaFirst; });
    EGE.data.listTeams(year).then(function (teams) { if (!signal.aborted) { modes(teams, year); } });
    EGE.data.sixTeams(year).then(function (players) {
      if (signal.aborted) { return; }
      document.getElementById('six-teams').innerHTML = players.map(function (p) {
        var to = p.teamId ? link(p.teamId, year) : '#' + p.id;
        return '<a class="cell pcard" style="background:var(--party-cell)" href="' + to + '">' + ((p.teamId && ui.teamLogo(p.teamId, year, 'md')) || EGE.icon('teams', 36)) +
          '<span class="pcard__text"><span class="pcard__name">' + ui.esc(p.name.toUpperCase()) + '</span>' +
          '<span class="pcard__meta">' + (p.undecided ? ui.esc(p.stage) + ' · Undecided' : ui.esc(p.team) + (p.conference ? ' · ' + ui.esc(p.conference) : '')) + '</span></span></a>';
      }).join('');
    });
  } });
}());
