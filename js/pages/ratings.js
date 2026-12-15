/* ==========================================================================
   EGE in the NBA: how ratings work. #ratings
   Tabs: #ratings (the scale), #ratings/overall, #ratings/attributes,
   #ratings/archetypes, #ratings/lineup, #ratings/identities.
   Everything here is drawn from js/attributes.js, js/lineup.js and
   js/identities.js, so the help can't drift from the real numbers.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var A = EGE.attributes;
  var I = EGE.identities;
  var $ = function (id) { return document.getElementById(id); };

  var PIPS = ['–', '●', '●●', '●●●'];
  var IMPORTANCE = ['doesn\'t count', 'minor', 'relevant', 'core'];
  var BAND_RANGE = { elite: '95–99', signature: '85–94', key: '75–84', capable: '65–74', shaky: '55–64', bad: '25–54' };
  var LADDER_RANGE = ['99', '95–98', '93–94', '90–92', '87–89', '75–86', '65–74', '56–64', '25–55'];

  function chip(b) { return '<span class="band-chip band-chip--' + b.key + '">' + ui.esc(b.label.toUpperCase()) + '</span>'; }

  function seasonLabel(y) { return y + '–' + String(y + 1).slice(2); }

  function seasonOptions(sel, year) {
    var out = '';
    for (var y = I.seasons.first; y <= I.seasons.last; y += 1) {
      out += '<option value="' + y + '"' + (y === year ? ' selected' : '') + '>' + seasonLabel(y) + '</option>';
    }
    sel.innerHTML = out;
  }

  EGE.view('ratings', { title: 'Ratings', tab: '', mount: function (ctx, arg, signal) {

    /* --- tabs ------------------------------------------------------------ */
    var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab-95'));
    function openTab(t) {
      tabs.forEach(function (o) {
        o.setAttribute('aria-selected', String(o === t));
        $(o.getAttribute('aria-controls')).hidden = o !== t;
      });
    }
    tabs.forEach(function (t) {
      t.addEventListener('click', function () {
        openTab(t);
        var part = t.id === 't-scale' ? '' : '/' + t.id.slice(2);
        history.replaceState(null, '', '#ratings' + part);
      });
    });
    if (arg && $('t-' + arg)) { openTab($('t-' + arg)); }
    /* links inside the help that point at another tab of it */
    $('view').addEventListener('click', function (e) {
      var a = e.target.closest('a[href^="#ratings/"]');
      if (!a) { return; }
      var t = $('t-' + a.getAttribute('href').split('/')[1]);
      if (t) { e.preventDefault(); openTab(t); history.replaceState(null, '', a.getAttribute('href')); t.focus(); }
    }, { signal: signal });

    /* --- the scale -------------------------------------------------------- */
    $('band-table').innerHTML = '<thead><tr><th scope="col">RATING</th><th scope="col">LEVEL</th><th scope="col">WHAT IT MEANS</th><th scope="col">LOOKS LIKE</th></tr></thead><tbody>' +
      A.bands.map(function (b) {
        var mid = b.key === 'bad' ? 45 : (b.key === 'elite' ? 97 : b.min + 5);
        return '<tr><td class="nowrap">' + BAND_RANGE[b.key] + '</td><td>' + chip(b) + '</td><td>' + ui.esc(b.blurb) + '</td>' +
          '<td style="min-width:140px"><span class="rating-bar" style="display:block"><span style="width:' + mid + '%"></span></span></td></tr>';
      }).join('') + '</tbody>';

    /* --- overall ladder ---------------------------------------------------- */
    $('ladder-table').innerHTML = '<thead><tr><th scope="col">OVERALL</th><th scope="col">LEVEL</th><th scope="col">WHO THAT IS</th><th scope="col">CARD</th></tr></thead><tbody>' +
      A.ladder.map(function (l, i) {
        return '<tr><td class="nowrap">' + LADDER_RANGE[i] + '</td><th scope="row">' + ui.esc(l.label) + '</th><td>' + ui.esc(l.blurb) + '</td>' +
          '<td>' + ui.tier(l.min === A.min ? 50 : l.min, 'sm', false) + '</td></tr>';
      }).join('') + '</tbody>';

    /* --- all 45 attributes ------------------------------------------------- */
    $('attr-group').innerHTML = '<option value="all">All groups</option>' + A.groups.map(function (g) {
      return '<option value="' + g.key + '">' + g.label + '</option>';
    }).join('');
    function drawAttributes() {
      var group = $('attr-group').value;
      $('attr-table').innerHTML = '<thead><tr><th scope="col">ATTRIBUTE</th><th scope="col">WHAT IT MEASURES</th>' +
        A.positions.map(function (p) { return '<th scope="col" class="pip-col" title="' + A.positionNames[p] + '">' + p + '</th>'; }).join('') +
        '</tr></thead><tbody>' +
        A.groups.filter(function (g) { return group === 'all' || g.key === group; }).map(function (g) {
          return '<tr class="group-row"><th scope="rowgroup" colspan="7">' + ui.esc(g.label.toUpperCase()) +
            (g.trainingOnly ? ' <span class="muted">· TRAINING ONLY</span>' : '') + '</th></tr>' +
            g.items.map(function (a) {
              return '<tr><th scope="row">' + ui.esc(a.label) + '</th><td>' + ui.esc(a.about) + '</td>' +
                A.positions.map(function (p) {
                  var w = a.weight[p];
                  return '<td class="pip-col pip--' + w + '" title="' + IMPORTANCE[w] + ' at ' + p + '"><span aria-hidden="true">' + PIPS[w] +
                    '</span><span class="sr-only">' + IMPORTANCE[w] + '</span></td>';
                }).join('') + '</tr>';
            }).join('');
        }).join('') + '</tbody>';
    }
    $('attr-group').addEventListener('change', drawAttributes);
    drawAttributes();

    /* --- archetypes ---------------------------------------------------------- */
    $('arch-table').innerHTML = '<thead><tr><th scope="col">ARCHETYPE</th><th scope="col">POSITIONS</th><th scope="col">BUILT ON</th></tr></thead><tbody>' +
      A.archetypeDefs.map(function (a) {
        var keys = Object.keys(a.weights).sort(function (x, y) { return Math.abs(a.weights[y]) - Math.abs(a.weights[x]); });
        var built = keys.map(function (k) {
          var w = a.weights[k];
          var name = A.byKey[k].label;
          return w < 0 ? '<i>not</i> ' + ui.esc(name) : (w >= 3 ? '<b>' + ui.esc(name) + '</b>' : ui.esc(name));
        }).join(', ');
        return '<tr><th scope="row">' + ui.esc(a.label) + '</th><td class="nowrap">' + a.pos.join(' ') + '</td><td>' + built + '</td></tr>';
      }).join('') + '</tbody>';

    /* --- lineup check ---------------------------------------------------------- */
    var roster = [];
    function drawLineup() {
      var picked = roster.filter(function (p) { return $('pick-' + p.id).checked; });
      var boxes = roster.map(function (p) { return $('pick-' + p.id); });
      boxes.forEach(function (b) { b.disabled = picked.length >= 5 && !b.checked; });
      if (picked.length < 2) {
        $('unit-table').innerHTML = '';
        $('effect-table').innerHTML = '';
        $('lineup-notes').textContent = 'Pick at least two players.';
        return;
      }
      var res = EGE.lineup.analyze(picked.map(function (p) { return { id: p.id, name: p.last, ratings: p.ratings }; }));
      var u = res.unit;
      var rows = [['spacing', 'Floor spacing'], ['creation', 'Shot creation'], ['playmaking', 'Playmaking'], ['rimPressure', 'Rim pressure'],
        ['interior', 'Interior scoring'], ['perimeterD', 'Perimeter defense'], ['interiorD', 'Interior defense'], ['disruption', 'Turnover forcing'],
        ['rebounding', 'Rebounding'], ['lobConnection', 'Lob connection']];
      $('unit-table').innerHTML = '<caption class="sr-only">The lineup as a unit</caption><thead><tr><th scope="col">AS A UNIT</th><th scope="col" class="num">RATING</th><th scope="col">LEVEL</th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><th scope="row">' + r[1] + '</th><td class="num">' + u[r[0]] + '</td><td>' + chip(A.band(u[r[0]])) + '</td></tr>';
        }).join('') + '</tbody>';
      function eff(n) {
        var d = Math.round((n - 1) * 100);
        return '<span class="' + (d > 0 ? 'win' : (d < 0 ? 'loss' : '')) + '">' + (d > 0 ? '+' : '') + d + '%</span>';
      }
      $('effect-table').innerHTML = '<caption class="sr-only">What the lineup does for each player</caption><thead><tr><th scope="col">PLAYER</th>' +
        '<th scope="col" class="num" title="Finishing and post-ups, from the spacing around the player">PAINT</th>' +
        '<th scope="col" class="num" title="Jumpers, from the best passer on the floor">LOOKS</th>' +
        '<th scope="col" class="num" title="Share of full alley-oop chances">LOBS</th></tr></thead><tbody>' +
        res.players.map(function (p) {
          return '<tr><th scope="row">' + ui.esc(p.name) + '</th><td class="num">' + eff(p.paintAccess) + '</td><td class="num">' + eff(p.openLook) +
            '</td><td class="num">' + Math.round(p.lobRate * 100) + '%</td></tr>';
        }).join('') + '</tbody>';
      $('lineup-notes').innerHTML = res.notes.length ? res.notes.map(ui.esc).join('<br>') : 'Nothing stands out: this group neither helps nor hurts each other much.';
    }
    EGE.data.listPlayers().then(function (list) {
      return Promise.all(list.map(function (p) { return EGE.data.getPlayer(p.id); }));
    }).then(function (players) {
      if (signal.aborted) { return; }
      roster = players;
      $('lineup-picks').innerHTML = players.map(function (p, i) {
        return '<label class="pick"><input type="checkbox" id="pick-' + p.id + '"' + (i < 5 ? ' checked' : '') + '> ' + ui.esc(p.name) +
          ' <span class="muted">' + p.bestPos + ' · ' + p.ovr + '</span></label>';
      }).join('');
      $('lineup-picks').addEventListener('change', drawLineup);
      drawLineup();
    });

    /* --- team identities --------------------------------------------------------- */
    function drawIdentities() {
      var year = Number($('id-season').value);
      var league = I.league(year);
      $('id-cats').innerHTML = I.categories.map(function (cat) {
        var count = {};
        league.forEach(function (t) { var k = t.identity[cat.key].key; count[k] = (count[k] || 0) + 1; });
        return '<div class="well table-wrap"><table class="table-95 table-95--compact"><caption class="sr-only">' + cat.label + '</caption>' +
          '<thead><tr><th scope="col">' + cat.short + '</th><th scope="col" class="num">ERA PULL</th><th scope="col" class="num">TEAMS</th></tr></thead><tbody>' +
          cat.options.map(function (o) {
            var w = I.eraWeight(o, year);
            return '<tr' + (w === 0 ? ' class="is-bye"' : '') + '><th scope="row">' + ui.esc(o.label) + '</th>' +
              '<td class="num" style="min-width:90px"><span class="rating-bar" style="display:block" title="' + (w === 0 ? 'Not allowed yet' : 'Weight ' + w.toFixed(2)) + '">' +
              '<span style="width:' + Math.min(100, Math.round(w / 2.2 * 100)) + '%"></span></span></td>' +
              '<td class="num">' + (count[o.key] || '') + '</td></tr>';
          }).join('') + '</tbody></table></div>';
      }).join('');
    }
    seasonOptions($('id-season'), I.seasons.first);
    $('id-season').addEventListener('change', drawIdentities);
    drawIdentities();
  } });
}());
