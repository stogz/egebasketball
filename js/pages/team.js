/* ==========================================================================
   EGE in the NBA: one team through its front office's eyes. #team/<id>
   Its mode and why, what its rotation is missing (roster needs by
   archetype), the weights it uses in the draft, trades and free agency,
   its identity, who it would trade for, and its roster as it values it.
   Everything comes from js/management.js on the league that season (the
   real one from 1997-98, js/real.js).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var CFG = EGE.config;
  var A = EGE.attributes;
  var I = EGE.identities;
  var M = EGE.management;
  var X = EGE.economy;
  var $ = function (id) { return document.getElementById(id); };

  function pct(n) { return Math.round(n * 100) + '%'; }
  function archOf(p) { return p.arch ? A.archetypeByKey[p.arch] : A.archetype(p.ratings); }
  function archLabel(p) { return archOf(p).label; }
  function contract(c) {
    if (!c) { return '—'; }
    return X.fmtMillions(c.aav) + ' × ' + c.years + (c.rookie ? ' <span class="muted">ROOKIE</span>' : '');
  }

  EGE.view('team', { title: 'Team', tab: 'teams', mount: function (ctx, arg) {
    EGE.data.getTeam(arg).then(function (res) {
      var t = res.team;
      var year = CFG.year;
      document.title = t.full + ' · EGE in the NBA';
      $('tm-path').textContent = 'C:\\EGE\\TEAMS\\' + t.abbr + '.EXE';
      $('tm-logo').innerHTML = ui.teamLogo(t.id, year, 'lg');
      $('tm-name').textContent = t.full.toUpperCase();
      var real = t.roster.some(function (p) { return p.real; });
      $('tm-sub').textContent = t.conf + 'ern Conference · ' + CFG.season + (real ? '' : ' · sample league');
      $('tm-mode').innerHTML = ui.modeChip(t.mode);
      $('tm-why').innerHTML = '<b>' + ui.esc(M.mode[t.mode].label) + ':</b> ' + ui.esc(M.mode[t.mode].blurb) + ' ' + ui.esc(t.modeWhy.text);
      var facts = [
        ['RECORD', t.w + '-' + t.l], ['ON PAPER', Math.round(t.wins) + ' wins'], ['TOP-3 AGE', t.modeWhy.coreAge],
        ['ROTATION AGE', t.modeWhy.rotationAge], ['PAYROLL', X.fmtMillions(t.roster.reduce(function (s, p) { return s + p.contract.aav; }, 0))],
        ['CAP', X.fmtMillions(X.salaryCap(year))]
      ];
      $('tm-facts').innerHTML = facts.map(function (f) {
        return '<div class="fact"><span class="fact__label">' + f[0] + '</span><span class="fact__value">' + ui.esc(f[1]) + '</span></div>';
      }).join('');

      /* roster needs, all 18 archetypes */
      var needs = M.needs(t);
      var needOf = {};
      needs.forEach(function (n) { needOf[n.key] = n.score; });
      $('tm-needs').innerHTML = needs.map(function (n, i) {
        return '<div class="need-row' + (i < 3 ? ' need-row--top' : '') + '"><span class="need-row__label">' + ui.esc(n.label) + '</span>' +
          '<span class="progress-95" aria-hidden="true"><span style="width:' + n.score + '%"></span></span>' +
          '<span class="need-row__num">' + n.score + '</span></div>';
      }).join('');

      /* the weights for this mode in each venue */
      var m = M.mode[t.mode];
      $('tm-weights-note').innerHTML = 'As a <b>' + ui.esc(m.label.toLowerCase()) + '</b> team (Sam\'s weights: current ability ' + pct(m.weights.ca) +
        ', team fit ' + pct(m.weights.tf) + ', potential ' + pct(m.weights.p) + ', asset value ' + pct(m.weights.av) + '), times each venue\'s own weights:';
      $('tm-weights').innerHTML = '<thead><tr><th scope="col">VENUE</th>' + M.factors.map(function (f) {
        return '<th scope="col" class="num">' + ui.esc(f.label.toUpperCase()) + '</th>';
      }).join('') + '</tr></thead><tbody>' + M.venues.map(function (v) {
        var w = M.weights(t.mode, v.key);
        var top = M.factors.reduce(function (a, f) { return w[f.key] > w[a.key] ? f : a; });
        return '<tr><th scope="row">' + ui.esc(v.label) + '</th>' + M.factors.map(function (f) {
          return '<td class="num">' + (f === top ? '<b>' + pct(w[f.key]) + '</b>' : pct(w[f.key])) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody>';
      $('tm-weights').insertAdjacentHTML('afterend', '<p class="soft-95" style="margin:6px 4px 0">Contracts it offers in free agency: ' +
        m.years.young + ' years to a player 26 or younger, ' + m.years.prime + ' at 27-30, ' + m.years.old + ' at 31 and up.</p>');

      /* identity and theme */
      $('tm-identity').innerHTML = '<tbody>' + I.categories.map(function (c) {
        var o = t.identity[c.key];
        return '<tr><th scope="row">' + ui.esc(c.label) + '</th><td>' + ui.esc(o.label) + '</td></tr>';
      }).join('') + '</tbody>';
      $('tm-theme').innerHTML = '<b>Front-office theme: ' + ui.esc(t.theme.label) + '.</b> ' + ui.esc(t.theme.blurb);

      /* trade targets around the league */
      /* the five likeliest deals, shown by how much this team wants them */
      var targets = M.tradeTargets(t, res.league, year, { count: 5 }).sort(function (a, b) { return b.eval.score - a.eval.score; });
      $('tm-targets').innerHTML = '<thead><tr><th scope="col">PLAYER</th><th scope="col">TEAM</th><th scope="col">ARCHETYPE</th>' +
        '<th scope="col" class="num">AGE</th><th scope="col" class="num">OVR</th><th scope="col" class="num">NEED</th>' +
        '<th scope="col" class="num">VALUE HERE</th><th scope="col" class="num" title="What his own team thinks he\'s worth">THEIRS</th></tr></thead><tbody>' +
        (targets.length ? targets.map(function (x) {
          var p = x.player;
          return '<tr><th scope="row">' + ui.esc(p.name) + '</th><td class="nowrap"><a href="#team/' + x.team.id + '">' + x.team.abbr + '</a> ' +
            ui.modeChip(x.team.mode) + '</td><td>' + ui.esc(archLabel(p)) + '</td><td class="num">' + p.age + '</td><td class="num">' + p.ovr +
            '</td><td class="num">' + (needOf[archOf(p).key] != null ? needOf[archOf(p).key] : '—') + '</td><td class="num"><b>' + Math.round(x.eval.score) +
            '</b></td><td class="num">' + Math.round(x.theirs) + '</td></tr>';
        }).join('') : '<tr><td colspan="8">Nobody this front office values more than his own team does right now.</td></tr>') + '</tbody>';

      /* the roster, as this front office sees it */
      var roster = t.roster.slice().sort(function (a, b) { return b.ovr - a.ovr; });
      /* real players: height and where he came from (college, or country) */
      function from(p) {
        if (p.college) { return ui.esc(p.college); }
        return p.country && p.country !== 'USA' ? ui.esc(p.country) : '<span class="muted">—</span>';
      }
      $('tm-roster').innerHTML = '<thead><tr><th scope="col">PLAYER</th><th scope="col">POS</th>' +
        (real ? '<th scope="col" class="num">HT</th><th scope="col">FROM</th>' : '') + '<th scope="col">ARCHETYPE</th>' +
        '<th scope="col" class="num">AGE</th><th scope="col" class="num">OVR</th><th scope="col" class="num">IN 3 YRS</th>' +
        '<th scope="col">CONTRACT</th><th scope="col" class="num">VALUE</th></tr></thead><tbody>' + roster.map(function (p) {
          var later = Math.round(M.project(p, 3));
          var trend = later > p.ovr ? ' ▲' : (later < p.ovr ? ' ▼' : '');
          var e = M.evaluate(p, t, 'trade', { year: year });
          return '<tr><th scope="row" class="nowrap">' + ui.esc(p.name) + '</th><td>' + p.pos + '</td>' +
            (real ? '<td class="num nowrap">' + ui.esc(p.height || '') + '</td><td class="nowrap">' + from(p) + '</td>' : '') +
            '<td>' + ui.esc(archLabel(p)) + '</td>' +
            '<td class="num">' + p.age + '</td><td class="num">' + p.ovr + '</td><td class="num nowrap">' + later + trend + '</td>' +
            '<td class="nowrap">' + contract(p.contract) + '</td><td class="num">' + Math.round(e.score) + '</td></tr>';
        }).join('') + '</tbody>';
      /* draft rights held while a pick plays abroad */
      var stash = t.stash || [];
      if (stash.length) {
        $('tm-roster').insertAdjacentHTML('afterend', '<p class="soft-95" style="margin:6px 4px 0">Draft rights held, still playing abroad: ' + stash.map(function (p) {
          return '<b>' + ui.esc(p.name) + '</b> (' + ui.esc(p.country || 'overseas') + ', No. ' + p.drafted.pick + ' in ' + p.drafted.year +
            ', comes over for ' + EGE.timeline.seasonLabel(p.arrives) + ')';
        }).join(', ') + '.</p>');
      }
    }, function () {
      var early = CFG.year < EGE.timeline.nbaFirst;
      $('team').innerHTML = '<section class="window"><div class="titlebar">ERROR.EXE</div><div class="dialog__body"><p style="margin:0">' +
        (early ? 'The NBA side of the sim starts in ' + EGE.timeline.seasonLabel(EGE.timeline.nbaFirst) + '. <a href="#timeline">See the timeline</a>.'
          : 'There is no team called "' + ui.esc(arg) + '" this season. <a href="#teams/modes">See every team</a>.') + '</p></div></section>';
    });
  } });
}());
