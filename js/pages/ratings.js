/* ==========================================================================
   EGE in the NBA: how ratings work. #ratings
   Tabs: #ratings (the scale), #ratings/overall, #ratings/attributes,
   #ratings/archetypes, #ratings/lineup, #ratings/identities, #ratings/xp,
   #ratings/ai, #ratings/rep, #ratings/streaks, #ratings/camps. Everything here is drawn from js/attributes.js,
   js/lineup.js, js/identities.js, js/economy.js and js/management.js, so
   the help can't drift from the real numbers.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var A = EGE.attributes;
  var I = EGE.identities;
  var X = EGE.economy;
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

  EGE.view('ratings', { title: 'Ratings', tab: 'me', section: 'help', mount: function (ctx, arg, signal) {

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

    /* --- XP & cash ------------------------------------------------------------ */
    function drawEconomy() {
      var bounds = { monster: '1.8+', great: '1.1 to 1.8', good: '0.4 to 1.1', solid: '−0.3 to 0.4', below: '−1 to −0.3', rough: 'under −1' };
      var blurb = { monster: 'Far beyond what your overall should do', great: 'Well above it', good: 'Above it',
        solid: 'About what\'s expected', below: 'A bit under it', rough: 'Well under it' };
      function pay(phase, g) { return Math.round(X.phases[phase].xp * g.mult); }
      $('grade-table').innerHTML = '<thead><tr><th scope="col">GRADE</th><th scope="col">YOUR GAME</th><th scope="col" class="num">VS EXPECTED</th>' +
        '<th scope="col" class="num">HS</th><th scope="col" class="num">COLLEGE</th><th scope="col" class="num">NBA</th><th scope="col" class="num">NBA CASH</th></tr></thead><tbody>' +
        X.grades.map(function (g) {
          return '<tr><th scope="row"><span class="grade grade--' + g.key + '">' + g.label + '</span></th><td>' + blurb[g.key] + '</td>' +
            '<td class="num">' + bounds[g.key] + '</td><td class="num">' + pay('hs', g) + '</td><td class="num">' + pay('college', g) +
            '</td><td class="num">' + pay('nba', g) + '</td><td class="num">' + X.fmtCash(X.phases.nba.cash * g.mult) + '</td></tr>';
        }).join('') + '</tbody>';
      $('grade-table').insertAdjacentHTML('afterend', '<p class="soft-95" style="margin:6px 4px 2px">XP per game for 36 minutes. Fewer minutes pay a little less (60% at none), playoff games 25% more. VS EXPECTED is how far the game sat from your expected Game Score, counted in typical game-to-game swings.</p>');

      var rungs = [50, 60, 70, 75, 80, 85, 88, 90, 92, 95, 97, 98];
      $('price-table').innerHTML = '<thead><tr><th scope="col">RATING</th>' + rungs.map(function (r) { return '<th scope="col" class="num">' + r + '</th>'; }).join('') +
        '</tr></thead><tbody><tr><th scope="row">NEXT POINT</th>' + rungs.map(function (r) { return '<td class="num">' + X.pointCost(r) + '</td>'; }).join('') +
        '</tr><tr><th scope="row">+5 FROM HERE</th>' + rungs.map(function (r) { var c = X.costFor(r, 5); return '<td class="num">' + (isFinite(c) ? c : '—') + '</td>'; }).join('') +
        '</tr></tbody>';
      var tall = [73, 77, 80, 82, 84];
      $('build-table').innerHTML = '<thead><tr><th scope="col">AT A HEIGHT OF</th>' + tall.map(function (h) { return '<th scope="col" class="num">' + Math.floor(h / 12) + '-' + (h % 12) + '</th>'; }).join('') +
        '</tr></thead><tbody>' + X.builds.map(function (b) {
          return '<tr><th scope="row">' + ui.esc(b.label) + '</th>' + tall.map(function (h) { return '<td class="num">' + (ui.buildPct(X.buildFactor(b, h)) || '—') + '</td>'; }).join('') + '</tr>';
        }).join('') + '</tbody>';

      var b = X.boosters;
      $('xp-extras').innerHTML =
        '<li><b>Offseason training</b> is the only way to raise Athletics: +' + X.TRAINING_GAIN + ' to one Athletics rating for ' +
          [0, 1, 2].map(function (n) { return X.fmtXp(X.trainingCost(n)); }).join(', then ') + ' (it doubles every session that offseason), then a d12 for the risk.</li>' +
        '<li><b>Boosters</b> cost XP: ' + ['silver', 'gold', 'holo'].map(function (k) { return b[k].name.replace(' booster', '') + ' ' + b[k].mult + ' ' + X.fmtXp(b[k].price); }).join(', ') +
          '. They raise the odds of a big game (' + ['silver', 'gold', 'holo'].map(function (k) { return b[k].mult + ': ' + b[k].promise.toLowerCase(); }).join('; ') +
          ') without promising one. A boosted game pays by its grade, so some XP comes back, never as much as the booster cost.</li>' +
        '<li><b>Aging</b> starts at ' + X.tune.agingStart + '. Athletics slip first, then the skills built on them (finishing, on-ball and rim defense, rebounding), then everything else. Shooters age best. XP can buy points back, at the price for where the rating is.</li>';
      var ages = [];
      for (var age = X.tune.agingStart; age <= X.tune.agingStart + 9; age += 1) { ages.push(age); }
      $('aging-table').innerHTML = '<thead><tr><th scope="col">EVERY OFFSEASON AT AGE</th>' + ages.map(function (a) { return '<th scope="col" class="num">' + a + '</th>'; }).join('') +
        '</tr></thead><tbody>' + [['Athletics', X.agingLoss], ['Finishing, defense, rebounding', X.agingSkillLoss], ['Everything else', X.agingOtherLoss]].map(function (row) {
          return '<tr><th scope="row">' + row[0] + '</th>' + ages.map(function (a) { var n = row[1](a); return '<td class="num">' + (n ? '−' + n : '—') + '</td>'; }).join('') + '</tr>';
        }).join('') + '</tbody>';
    }
    drawEconomy();

    /* --- front-office AI --------------------------------------------------- */
    function drawAI() {
      var M = EGE.management;
      function pct(n) { return Math.round(n * 100) + '%'; }
      $('ai-modes').innerHTML = '<thead><tr><th scope="col">MODE</th><th scope="col">WHAT IT MEANS</th>' +
        '<th scope="col" class="num">CURRENT ABILITY</th><th scope="col" class="num">TEAM FIT</th><th scope="col" class="num">POTENTIAL</th>' +
        '<th scope="col" class="num">ASSET VALUE</th><th scope="col" class="num" title="Contract years it offers a player 26 or younger / 27-30 / 31+">YEARS OFFERED</th></tr></thead><tbody>' +
        M.modes.map(function (m) {
          var w = m.weights;
          return '<tr><th scope="row">' + ui.modeChip(m.key) + '</th><td>' + ui.esc(m.blurb) + '</td><td class="num">' + pct(w.ca) + '</td><td class="num">' +
            pct(w.tf) + '</td><td class="num">' + pct(w.p) + '</td><td class="num">' + pct(w.av) + '</td><td class="num nowrap">' +
            m.years.young + ' / ' + m.years.prime + ' / ' + m.years.old + '</td></tr>';
        }).join('') + '</tbody>';

      var L = M.lines;
      $('ai-rules').innerHTML = [
        ['declining', 'top three average ' + L.oldCore + '+ years old and still ' + L.declining + '+ wins'],
        ['contending', L.contending + '+ wins'],
        ['developing', 'has a future star, under ' + L.developingMax + ' wins and a young rotation (' + L.youngRotation + ' or younger on average)'],
        ['hopeful', L.hopeful + '+ wins'],
        ['developing', 'has a future star'],
        ['rebuilding', 'everyone else']
      ].map(function (r) { return '<li>' + ui.modeChip(r[0]) + ' ' + ui.esc(r[1]) + '</li>'; }).join('') +
        '<li style="list-style:none;margin-left:-22px">A team keeps last season\'s mode while it\'s within ' + L.sticky + ' wins of the line, so modes don\'t flip every year.</li>';

      $('ai-venues').innerHTML = '<thead><tr><th scope="col">VENUE</th>' + M.factors.map(function (f) {
        return '<th scope="col" class="num">' + ui.esc(f.label.toUpperCase()) + '</th>';
      }).join('') + '</tr></thead><tbody>' + M.venues.map(function (v) {
        return '<tr><th scope="row">' + ui.esc(v.label) + '</th>' + M.factors.map(function (f) {
          return '<td class="num">' + pct(v.weights[f.key]) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody>';

      $('ai-matrix').innerHTML = '<thead><tr><th scope="col">MODE</th><th scope="col">VENUE</th>' + M.factors.map(function (f) {
        return '<th scope="col" class="num">' + ui.esc(f.label.toUpperCase()) + '</th>';
      }).join('') + '</tr></thead><tbody>' + M.modes.map(function (m) {
        return M.venues.map(function (v, i) {
          var w = M.weights(m.key, v.key);
          var top = M.factors.reduce(function (a, f) { return w[f.key] > w[a.key] ? f : a; });
          return '<tr' + (i === 0 ? ' class="group-start"' : '') + '>' + (i === 0 ? '<th scope="rowgroup" rowspan="3">' + ui.modeChip(m.key) + '</th>' : '') +
            '<th scope="row">' + ui.esc(v.label) + '</th>' + M.factors.map(function (f) {
              return '<td class="num">' + (f === top ? '<b>' + pct(w[f.key]) + '</b>' : pct(w[f.key])) + '</td>';
            }).join('') + '</tr>';
        }).join('');
      }).join('') + '</tbody>';

      var ex = M.example();
      var needs = M.needs(ex.team);
      $('ai-example-intro').innerHTML = 'A contender that runs <b>high-volume threes, heliocentric, slow, switch-heavy and five-out</b>, with an elite primary creator, a strong perimeter defender and a secondary playmaker, but no interior defense and little defensive versatility. Sam\'s spec says what it should go after; the engine works it out from the roster alone:';
      $('ai-example').innerHTML = '<thead><tr><th scope="col">#</th><th scope="col">ARCHETYPE</th><th scope="col" class="need-col">ENGINE</th><th scope="col" class="num">SAM</th></tr></thead><tbody>' +
        needs.map(function (n, i) {
          var sam = ex.sam[n.key];
          return '<tr' + (sam != null ? ' class="row-mark"' : '') + '><td>' + (i + 1) + '</td><th scope="row">' + ui.esc(n.label) + '</th>' +
            '<td><span class="need-cell"><span class="progress-95" aria-hidden="true"><span style="width:' + n.score + '%"></span></span><b>' + n.score + '</b></span></td>' +
            '<td class="num">' + (sam != null ? sam : '') + '</td></tr>';
        }).join('') + '</tbody>';
      var gaps = Object.keys(ex.sam).map(function (k) {
        var n = needs.filter(function (x) { return x.key === k; })[0];
        return { key: k, label: n.label, engine: n.score, sam: ex.sam[k], off: Math.abs(n.score - ex.sam[k]) };
      }).sort(function (a, b) { return b.off - a.off; });
      var g = gaps[0];
      var top = needs[0];
      var last = needs[needs.length - 1];
      var extra = needs.filter(function (n) { return ex.sam[n.key] == null; })[0];
      var extraRank = needs.indexOf(extra) + 1;
      var lines = [];
      lines.push(top.key === 'stretch_def_center' ? '<b>Same first choice as Sam: ' + ui.esc(top.label.toLowerCase()) + '.</b>' :
        '<b>First choice: ' + ui.esc(top.label.toLowerCase()) + '</b> (Sam: stretch defensive center).');
      if (last.key === 'non_shooting_post') { lines.push('Same last choice too, out of all 18.'); }
      if (extraRank <= 3) {
        lines.push(ui.esc(extra.label) + ', which Sam didn\'t list, comes ' + ['first', 'second', 'third'][extraRank - 1] + ': this roster has no interior defense at all.');
      }
      lines.push('Biggest difference: ' + ui.esc(g.label.toLowerCase()) + ' (' + g.engine + ' here, Sam ' + g.sam + ')' +
        (g.key === 'defensive_guard' ? ', because a guard who can\'t shoot clogs a five-out, three-heavy offense, and this team\'s guards are the creators it runs on.' : '.'));
      $('ai-example-note').innerHTML = '<span>' + lines.join(' ') + '</span>';
    }
    drawAI();

    /* --- Rep (js/highschool.js) ------------------------------------------- */
    function drawRep() {
      var H = EGE.hs;
      var R = H.REP;
      var SCH = EGE.schools;
      var sign = function (x) { return (x > 0 ? '+' : '') + x; };
      $('rep-programs').innerHTML = '<thead><tr><th scope="col">PROGRAM</th><th scope="col" class="num">TEAM</th><th scope="col" class="num">OPPONENTS</th><th scope="col" class="num">REP</th><th scope="col">WHAT IT IS</th></tr></thead><tbody>' +
        H.programs.map(function (p) {
          return '<tr><th scope="row" class="nowrap">' + ui.esc(p.label) + '</th><td class="num">' + p.team + '</td><td class="num">' + p.opp + '</td><td class="num">' + sign(p.exposure) + '</td><td>' + ui.esc(p.blurb) + '</td></tr>';
        }).join('') + '</tbody>';
      $('rep-games').innerHTML = 'After that, every game pulls your Rep ' + Math.round(R.game * 100) + '% of the way toward what that game showed (the same reading as the junior year, one game at a time), by at most ' + R.gameCap +
        ' a game. A game against a better team than yours counts ' + R.bigGame + 'x. So a great senior year moves you up steadily, and so does getting better: the scouts\' eye sees your new overall. Choices move it too: the summer camps, below.';
      var P = EGE.prospects;
      $('rep-rank').innerHTML = 'Your Rep also places you among the real players of your class: in the nation, in your state and at your position, on the <a href="#rankings">class rankings</a>. No. 10 in the country takes about ' + Math.round(P.gradeAt(10)) +
        ', No. 50 about ' + Math.round(P.gradeAt(50)) + ', No. 150 about ' + Math.round(P.gradeAt(150)) + '. Being near the top of your state pays extra Rep on top: up to +' + P.BONUS.top + ' for No. 1, less for each place below, down to the top ' + P.depthOf('CA') + ' in California, ' + P.depthOf('IL') + ' in Illinois, ' + P.depthOf('NC') + ' in North Carolina or ' + P.depthOf('WA') +
        ' in Washington (a bigger state pays deeper). Like every bonus it counts less near 100, and it doesn\'t push you up the rankings itself.';
      var offerAt = function (rep) {
        var ok = Object.keys(SCH.minRep).filter(function (k) { return rep >= SCH.minRep[k]; }).map(Number);
        if (ok.length) { return 'Programs up to ' + '★★★★★'.slice(0, Math.max.apply(null, ok)); }
        return rep >= SCH.minRep[1] - 6 ? 'Nearby ★ programs' : 'None yet';
      };
      $('rep-tiers').innerHTML = '<thead><tr><th scope="col" class="num">REP</th><th scope="col">ON THE LADDER</th><th scope="col">OFFERS FROM</th><th scope="col">WHAT IT MEANS</th></tr></thead><tbody>' +
        H.rep.tiers.map(function (t, i) {
          var top = i === 0 ? 100 : H.rep.tiers[i - 1].min - 1;
          return '<tr' + (t.min === H.NIKE_REP ? ' class="row-mark"' : '') + '><td class="num nowrap">' + t.min + (t.min === top ? '' : '–' + top) + '</td><th scope="row">' + ui.esc(t.label) + '</th><td class="nowrap">' + offerAt(t.min) + '</td><td>' + ui.esc(t.note) + '</td></tr>';
        }).join('') + '</tbody>';
      var ovrs = [44, 48, 52, 56, 60, 64, 68, 72, 76];
      $('rep-expect').innerHTML = '<thead><tr><th scope="col">PROGRAM</th>' + ovrs.map(function (o) { return '<th scope="col" class="num">' + o + '</th>'; }).join('') + '</tr></thead><tbody>' +
        H.programs.map(function (p) {
          return '<tr><th scope="row" class="nowrap">' + ui.esc(p.label) + '</th>' + ovrs.map(function (o) {
            var r = Math.round(H.rep.expected(o, p.key));
            return '<td class="num"' + (r >= H.NIKE_REP ? ' style="font-weight:700"' : '') + '>' + r + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody>';
    }
    drawRep();

    /* --- hot streaks (js/streaks.js) ---------------------------------------- */
    function drawStreaks() {
      var ST = EGE.streaks;
      var M = ST.measured || {};
      var sign = function (x) { return (x > 0 ? '+' : (x < 0 ? '−' : '')) + Math.abs(x); };
      var avgZ = function (t) {
        var keys = Object.keys(M);
        return keys.length ? keys.reduce(function (s, k) { return s + M[k][t].z; }, 0) / keys.length : 0;
      };
      $('streak-tiers').innerHTML = '<thead><tr><th scope="col">TIER</th><th scope="col" class="num">BOOST</th><th scope="col" class="num">GAMES</th><th scope="col" class="num" title="Game grades are z-scores: 1 is a whole grade band">GRADE A GAME</th><th scope="col">WHAT IT IS</th></tr></thead><tbody>' +
        ST.order.map(function (k) {
          var t = ST.tiers[k];
          return '<tr><th scope="row" class="nowrap">' + ui.flame(k, 24, false) + ' ' + t.label + '</th><td class="num">+' + t.plus + '</td><td class="num">' + t.games + '</td>' +
            '<td class="num">+' + avgZ(k).toFixed(2) + '</td><td>' + ui.esc(t.blurb) + '</td></tr>';
        }).join('') + '</tbody>';
      $('streak-rules').innerHTML = [
        '<b>Light it</b> on your schedule, on the Player Dashboard. It starts with your next game, raises every rating of its skill for its games, then they go back.',
        '<b>Two at once</b>, never two of the same skill.',
        '<b>It ends with the season.</b> Games it hasn\'t reached by then are lost, so a blazing streak lit with four games left burns for four. The page tells you before you light it.',
        '<b>Your overall doesn\'t move.</b> Games are graded against your overall, so a streak means better grades (more XP), and Rep reads the numbers, so it helps Rep a little. Your ratings show the boost while it burns.',
        '<b>Everyone sees the fire</b> on your schedule and game log. The streaks you haven\'t lit only you see.',
        '<b>High-school games only, for now.</b> College and NBA games will use them once the six play in the sim; until then you keep the ones you have.'
      ].map(function (x) { return '<li>' + x + '</li>'; }).join('');
      var posOf = function (key) {
        return A.positions.filter(function (p) { return ST.weights(p)[key] > 0; }).join(' ');
      };
      $('streak-skills').innerHTML = '<thead><tr><th scope="col">SKILL</th><th scope="col">RATINGS</th><th scope="col">WHO GETS IT</th><th scope="col">WATCH</th>' +
        ST.order.map(function (t) { return '<th scope="col" class="num">' + ui.flame(t, 12, false) + ' ' + ST.tiers[t].label.toUpperCase() + '</th>'; }).join('') + '</tr></thead><tbody>' +
        ST.skills.map(function (sk) {
          var w = ST.watch[sk.watch];
          return '<tr><th scope="row" class="nowrap">' + ui.esc(sk.label) + '</th><td>' + ui.esc(ST.ratingNames(sk.key)) + '</td><td class="nowrap">' + posOf(sk.key) + '</td>' +
            '<td class="nowrap">' + ui.esc(w.label) + '</td>' +
            ST.order.map(function (t) {
              var m = M[sk.key] && M[sk.key][t];
              return '<td class="num nowrap">' + (m ? sign(m.stat) + (w.pct ? '' : '') : '—') + '</td>';
            }).join('') + '</tr>';
        }).join('') + '</tbody>';
      $('streak-source').innerHTML = 'The <a href="#ratings/camps">summer camps</a> after the junior year hand them out. Each camp has a Hot Streaks score out of five, and you leave with that many, in skills your position uses. Five-Star and Regional Skills hand out the same tiers every time; at the others a better week makes them hotter (a dominant week draws as if the score were about two higher).';
      $('streak-camps').innerHTML = '<thead><tr><th scope="col">CAMP</th><th scope="col" class="num">SCORE</th><th scope="col" class="num">STREAKS</th>' +
        ST.order.map(function (t) { return '<th scope="col" class="num">' + ui.flame(t, 12, false) + ' ' + ST.tiers[t].label.toUpperCase() + '</th>'; }).join('') + '</tr></thead><tbody>' +
        EGE.camps.list.map(function (c) {
          var n = c.score.streaks;
          var cells;
          if (c.tiers) {
            cells = ST.order.map(function (t) { return '<td class="num">' + c.tiers.filter(function (x) { return x === t; }).length + '</td>'; }).join('');
          } else {
            var o = ST.tierOdds(n);
            cells = ST.order.map(function (t) { return '<td class="num">' + Math.round(o[t] * 100) + '%</td>'; }).join('');
          }
          return '<tr><th scope="row" class="nowrap">' + ui.esc(c.short) + '</th><td class="num">' + n + ' / 5</td><td class="num">' + n + '</td>' + cells + '</tr>';
        }).join('') + '</tbody>';
      $('streak-camps').insertAdjacentHTML('afterend', '<p class="soft-95" style="margin:6px 4px 2px">Flat camps: how many of each. The others: the odds of each tier for a solid week.</p>');
    }
    drawStreaks();

    /* --- summer camps (js/camps.js) ------------------------------------------- */
    function drawCamps() {
      var CP = EGE.camps;
      var T = EGE.timeline;
      var sign = function (x) { return (x > 0 ? '+' : (x < 0 ? '−' : '±')) + Math.abs(x); };
      $('camp-table').innerHTML = '<thead><tr><th scope="col">CAMP</th><th scope="col">WHEN, WHERE</th><th scope="col" class="num">XP</th><th scope="col" class="num">REP</th>' +
        '<th scope="col" class="num">STREAKS</th><th scope="col">OFFERS</th></tr></thead><tbody>' +
        CP.list.map(function (c) {
          var o = CP.outlook(c);
          var d = CP.dates(c);
          var xp = o.xp.length > 1 ? o.xp[0] + '–' + o.xp[2] + ' <span class="muted">(' + o.xp[1] + ')</span>' : String(o.xp[0]);
          var rep = o.rep.length > 1 ? sign(o.rep[0]) + ' to ' + sign(o.rep[2]) + ' <span class="muted">(' + sign(o.rep[1]) + ')</span>' : sign(o.rep[0]);
          return '<tr><th scope="row">' + ui.esc(c.name) + (c.invite ? '<br><span class="soft-95">Invite only: ' + c.invite + ' Rep</span>' : '') + '</th>' +
            '<td>' + ui.esc(T.fmt(d.start, false)) + '–' + ui.esc(T.fmt(d.end, false)) + '<br><span class="soft-95">' + ui.esc(c.where) + '</span></td>' +
            '<td class="num nowrap">' + c.score.xp + '/5<br>' + xp + '</td><td class="num nowrap">' + c.score.rep + '/5<br>' + rep + '</td>' +
            '<td class="num nowrap">' + c.score.streaks + '/5<br>' + o.streaks + '</td><td>' + ui.esc(c.offersText) + '</td></tr>';
        }).join('') + '</tbody>';
      $('camp-table').insertAdjacentHTML('afterend', '<p class="soft-95" style="margin:6px 4px 2px">Scores out of 5 are the spec\'s. Under them: what the camp pays, worst to best (typical in brackets). One flat number means it pays that every time, however you play.</p>');
      $('camp-grading').innerHTML = 'Camp games are high-school games on made-up camp teams drawn from the camp\'s field (the Nike field is the best in the country), and the coaches play everyone about the same minutes. Your week is graded against what <b>your</b> overall usually does against <b>that</b> field (game score per 32 minutes), so a grade means the same at every camp: a 50 can dominate ABCD and a 65 can have a rough week at Nike. The grade moves XP, Rep and the streaks at Nike and ABCD, and the offers everywhere but Regional.';
      $('camp-grades').innerHTML = '<thead><tr><th scope="col">WEEK</th><th scope="col" class="num">HOW OFTEN</th><th scope="col" class="num">NIKE REP</th><th scope="col" class="num">ABCD REP</th><th scope="col" class="num">NIKE XP</th><th scope="col">OFFERS</th></tr></thead><tbody>' +
        [['dominant', 1.6, '10%'], ['standout', 0.85, '20%'], ['solid', 0, '40%'], ['quiet', -0.85, '20%'], ['rough', -1.6, '10%']].map(function (r) {
          var g = CP.grades.filter(function (x) { return x.key === r[0]; })[0];
          var offers = { dominant: 'Nike 3, ABCD 2, Five-Star sometimes 1, University: Duke or Kentucky (+1)', standout: 'Nike 2, ABCD 1, University: a top program (+1)',
            solid: 'Nike 1, University: a decent Division I school', quiet: 'University: a decent Division I school', rough: 'University: a decent Division I school' }[r[0]];
          return '<tr><th scope="row"><span class="grade camp-grade camp-grade--' + g.key + '">' + g.label.toUpperCase() + '</span></th><td class="num">' + r[2] + '</td>' +
            '<td class="num">' + sign(Math.round(CP.repMove(CP.camp.nike, r[1]) * 10) / 10) + '</td><td class="num">' + sign(Math.round(CP.repMove(CP.camp.abcd, r[1]) * 10) / 10) + '</td>' +
            '<td class="num">' + CP.xpFor(CP.camp.nike, r[1]) + '</td><td>' + offers + '</td></tr>';
        }).join('') + '</tbody>';
      $('camp-grades').insertAdjacentHTML('afterend', '<p class="soft-95" style="margin:6px 4px 2px">Typical numbers for each grade (Nike and ABCD move smoothly with how far above or below your level the week was).</p>');
      $('camp-rules').innerHTML = [
        '<b>One camp a summer.</b> Sign-ups open the day after the junior season\'s state finals (' + T.fmt(CP.season().opens) + ') and close the day before each camp. Switch as often as you like until yours starts.',
        '<b>Nike is invite only:</b> ' + CP.camp.nike.invite + ' Rep after your junior year. Nike and ABCD are the same week, so they\'re one or the other anyway.',
        '<b>Your ratings the day you sign up</b> are the ones the camp plays with. Buy points first, then sign up (again) to bring them.',
        '<b>Rep:</b> a gain counts for less the nearer you are to 100 (a 70 can gain the full 15, an 85 half of it). A loss counts in full.',
        '<b>Offers from a camp are for keeps.</b> They stay on your list through the senior year, whatever your Rep does next, next to the ones your Rep brings in.',
        '<b>XP and streaks</b> are paid when the camp ends. The streaks wait on your player card for the senior season.',
        '<b>The camp report</b> (who went where, how they played, the offers) is public. Your Rep change only you see.'
      ].map(function (x) { return '<li>' + x + '</li>'; }).join('');
    }
    drawCamps();
  } });
}());
