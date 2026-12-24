/* ==========================================================================
   EGE in the NBA: one team in one season. #team/lal98 is the 1997-98
   Lakers, #team/chi97 the 1996-97 Bulls (EGE.franchises.code); #team/lal
   goes to this season. The season list and its arrows follow the franchise
   when it moves or changes its name (chh02, noh03, nop14).
   Its record, place, winning percentage and ratings, its starting five,
   and every player's season (EGE.data.simTeam: regular season, playoffs
   or both, a game or in all, sorted by any column), and its salaries for
   six seasons against the cap and the floor (EGE.economy.capSheet). Then
   the team through its front office's eyes: its mode and why, what its rotation is missing (roster needs by
   archetype), the weights it uses in the draft, trades and free agency,
   its identity, who it would trade for, and its roster as it values it.
   Everything comes from js/management.js on the league that season (the
   real one from 1997-98, js/real.js). 1996-97, the real season before the
   sim (js/past.js), has no salaries or front offices, so it stops there.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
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

  function nth(n) {
    var t = n % 100;
    return n + (t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  }

  /* --- the stats table ---------------------------------------------------------
     [key, header a game, header in all]; what you picked stays picked from
     one team's page to the next */
  var COLS = [['pts', 'PPG', 'PTS'], ['reb', 'RPG', 'REB'], ['ast', 'APG', 'AST'], ['stl', 'SPG', 'STL'], ['blk', 'BPG', 'BLK'], ['tov', 'TOPG', 'TO'],
    ['fgm', 'FGM', 'FGM'], ['fga', 'FGA', 'FGA'], ['tpm', '3PM', '3PM'], ['tpa', '3PA', '3PA'], ['ftm', 'FTM', 'FTM'], ['fta', 'FTA', 'FTA'], ['pm', '+/-', '+/-']];
  var pick = { part: 'rs', per: 'game', sort: 'pts', down: true };

  /* one player's totals in the part picked: null if he didn't play in it */
  function totals(s, part) {
    var parts = !s ? [] : (part === 'all' ? [s.rs, s.po] : [s[part]]).filter(function (x) { return x && x.g > 0; });
    if (!parts.length) { return null; }
    var out = { g: 0 };
    parts.forEach(function (x) {
      out.g += x.g;
      COLS.forEach(function (c) {
        var n = c[0] === 'reb' ? x.oreb + x.dreb : x[c[0]];
        /* null: nobody knows (some of 1996-97's plus-minus) */
        out[c[0]] = n === null || out[c[0]] === null ? null : (out[c[0]] || 0) + n;
      });
    });
    return out;
  }
  function statTable(roster, players) {
    var per = pick.per === 'game';
    var rows = roster.map(function (p, i) {
      var t = totals(players[p.id], pick.part);
      var v = { g: t ? t.g : 0 };
      COLS.forEach(function (c) { v[c[0]] = t && t[c[0]] !== null ? t[c[0]] / (per ? t.g : 1) : null; });
      return { p: p, i: i, played: !!t, v: v };
    });
    /* whoever hasn't played stays at the bottom, in roster order */
    rows.sort(function (a, b) {
      if (pick.sort === 'name') { return (pick.down ? -1 : 1) * a.p.name.localeCompare(b.p.name); }
      if (a.played !== b.played) { return a.played ? -1 : 1; }
      var known = [a, b].map(function (r) { return r.v[pick.sort] !== null; });
      if (known[0] !== known[1]) { return known[0] ? -1 : 1; }
      return (a.played && known[0] ? (pick.down ? 1 : -1) * (b.v[pick.sort] - a.v[pick.sort]) : 0) || a.i - b.i;
    });
    function head(key, label, num) {
      var on = pick.sort === key;
      return '<th scope="col"' + (num ? ' class="num"' : '') + (on ? ' aria-sort="' + (pick.down ? 'descending' : 'ascending') + '"' : '') + '>' +
        '<button type="button" class="sort-95" data-sort="' + key + '">' + label + '<span class="sort-95__dir" aria-hidden="true">' + (on ? (pick.down ? '▼' : '▲') : '') + '</span></button></th>';
    }
    function cell(key, row) {
      var on = pick.sort === key ? ' is-sorted' : '';
      if (!row.played || row.v[key] === null) { return '<td class="num muted' + on + '">—</td>'; }
      var n = row.v[key];
      var text = (per && key !== 'g' ? n.toFixed(1) : String(n)).replace(/^-(0\.0)$/, '$1');
      return '<td class="num' + on + '">' + (key === 'pm' && Number(text) > 0 ? '+' : '') + text.replace('-', '−') + '</td>';
    }
    return '<thead><tr>' + head('name', 'PLAYER') + head('g', 'GP', true) + COLS.map(function (c) { return head(c[0], c[per ? 1 : 2], true); }).join('') +
      '</tr></thead><tbody>' + rows.map(function (r) {
        return '<tr><th scope="row"><span class="stat-table__who">' + ui.headshot(r.p) + '<span>' + ui.esc(r.p.name) + ' <span class="muted">' + r.p.pos + '</span></span></span></th>' +
          cell('g', r) + COLS.map(function (c) { return cell(c[0], r); }).join('') + '</tr>';
      }).join('') + '</tbody>';
  }
  function stats(roster, players, signal) {
    function draw() {
      $('tm-stats').innerHTML = statTable(roster, players);
      document.querySelectorAll('#tm-part [data-part]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-part') === pick.part)); });
      document.querySelectorAll('#tm-per [data-per]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-per') === pick.per)); });
    }
    function on(id, attr, fn) {
      $(id).addEventListener('click', function (e) {
        var b = e.target.closest('[' + attr + ']');
        if (b) { fn(b.getAttribute(attr)); draw(); }
      }, { signal: signal });
    }
    on('tm-part', 'data-part', function (v) { pick.part = v; });
    on('tm-per', 'data-per', function (v) { pick.per = v; });
    on('tm-stats', 'data-sort', function (v) {
      /* numbers start with the most, names with A; again turns it around */
      pick.down = pick.sort === v ? !pick.down : v !== 'name';
      pick.sort = v;
    });
    /* the table is drawn again: keep the keyboard on the header just used */
    $('tm-stats').addEventListener('click', function (e) {
      if (e.target.closest('[data-sort]')) { $('tm-stats').querySelector('[data-sort="' + pick.sort + '"]').focus({ preventScroll: true }); }
    }, { signal: signal });
    draw();
  }

  /* the five the coach starts (js/game.js; 1996-97: who really did), point guard to center */
  function lineup(t, players) {
    var slots = ['PG', 'SG', 'SF', 'PF', 'C'];
    return (t.five || EGE.game.rotation(t.roster).slice(0, 5)).map(function (p, i) {
      var s = totals(players[p.id], 'rs');
      var line = function (key, label) { return '<span><b>' + (s ? (s[key] / s.g).toFixed(1) : '—') + '</b> ' + label + '</span>'; };
      return '<li class="lineup__card"><span class="lineup__pos">' + slots[i] + '</span><span class="lineup__shot">' + ui.headshot(p, 'lg') + '</span>' +
        '<span class="lineup__text"><span class="lineup__name">' + ui.esc(p.name) + '</span>' +
        '<span class="lineup__line">' + line('pts', 'PPG') + line('reb', 'RPG') + line('ast', 'APG') + '</span></span>' + ui.tier(p.ovr, 'sm', false) + '</li>';
    }).join('');
  }

  /* --- the salary cap ------------------------------------------------------------ */

  /* one meter, full at the cap, with a mark at the floor. Over the cap the
     whole bar is red and says by how much */
  function salaries(roster, year) {
    var s = X.capSheet(roster, year);
    /* from the numbers as shown, so they add up on the page */
    var r1 = function (n) { return Math.round(n * 10) / 10; };
    var room = r1(r1(s.cap) - r1(s.payroll));
    var short = r1(r1(s.floor) - r1(s.payroll));
    var full = Math.round(s.payroll / s.cap * 100);
    var over = room < 0;
    var note = (over ? 'Over by ' : 'Room: ') + X.fmtMillions(Math.abs(room));
    var floor = 'Floor ' + X.fmtMillions(s.floor) + ' · ' + (short > 0 ? 'short by ' + X.fmtMillions(short) : 'met');
    var at = ' style="--at:' + (s.floor / s.cap).toFixed(4) + '"';
    $('tm-cap').innerHTML = '<div class="cap-meter__head"><b>SALARY CAP</b><span>' + X.fmtMillions(s.payroll) + ' of ' + X.fmtMillions(s.cap) + '</span>' +
      '<span class="cap-meter__note' + (over ? ' cap-meter__note--bad' : '') + '">' + note + '</span></div>' +
      '<div class="cap-meter__track"><div class="progress-95' + (over ? ' cap-meter__bar--over' : '') + '" role="meter" aria-label="Salary cap" aria-valuemin="0" aria-valuemax="' + Math.max(100, full) +
      '" aria-valuenow="' + full + '" aria-valuetext="' + full + '% of the cap. ' + note + '. ' + floor + '"><span style="width:' + Math.min(100, s.payroll / s.cap * 100).toFixed(1) + '%"></span></div>' +
      '<span class="cap-meter__floor"' + at + '></span></div><span class="cap-meter__pct" aria-hidden="true">' + full + '%</span>' +
      '<div class="cap-meter__scale"><span class="cap-meter__label' + (short > 0 ? ' cap-meter__note--bad' : '') + '"' + at + '>' + floor + '</span></div>';
    function sums(label, list) {
      return '<tr><th scope="row">' + label + '</th><td></td><td></td>' + list.map(function (n) { return '<td class="num">' + (n ? X.fmtMillions(n) : '—') + '</td>'; }).join('') + '</tr>';
    }
    $('tm-salaries').innerHTML = '<thead><tr><th scope="col">NAME</th><th scope="col">POSITION</th><th scope="col" class="num">OVERALL</th>' +
      s.years.map(function (y) { return '<th scope="col" class="num">' + EGE.timeline.seasonLabel(y) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      s.rows.map(function (r) {
        return '<tr><th scope="row">' + ui.esc(r.p.name) + '</th><td>' + r.p.pos + '</td><td class="num">' + r.p.ovr + '</td>' + r.pay.map(function (n, i) {
          return n ? '<td class="num">' + X.fmtMillions(n) + '</td>' : '<td class="num muted">' + (i && r.pay[i - 1] ? '<abbr title="Free agent">FA</abbr>' : '—') + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody><tfoot>' + sums('Total', s.total) + sums('Salary cap', s.caps) + '</tfoot>';
  }

  EGE.view('team', { title: 'Team', tab: 'teams', mount: function (ctx, arg, signal) {
    if (EGE.shell.teamsLocked()) { ui.teamsWall($('team')); return; }
    /* without a year it's this season (in high school the admin sees
       1997-98, the league's first); the address then gets one */
    var F = EGE.franchises;
    var asked = F.parse(arg);
    var id = asked && asked.id;
    var years = id ? EGE.data.teamSeasons(id) : [];
    var year = asked && asked.year !== null ? asked.year : EGE.data.teamsYear();
    if (years.indexOf(year) === -1) {
      $('team').innerHTML = '<section class="window"><div class="titlebar">ERROR.EXE</div><div class="dialog__body"><p style="margin:0">' +
        (years.length ? 'The ' + EGE.timeline.seasonLabel(year) + ' season isn\'t here. <a href="#team/' + F.code(id, years[years.length - 1]) + '">See ' + EGE.timeline.seasonLabel(years[years.length - 1]) + '</a>.'
          : 'There is no team called "' + ui.esc(arg) + '" this season. <a href="#teams/modes">See every team</a>.') + '</p></div></section>';
      return;
    }
    function href(y) { return '#team/' + F.code(id, y); }
    if (location.hash !== href(year)) { history.replaceState(history.state, '', href(year)); }
    ui.seasonNav($('tm-season'), years, year, href);
    if (year !== EGE.data.teamsYear()) { $('tm-back').href = '#teams/' + F.code(id, year).slice(3); }
    Promise.all([EGE.data.getTeam(id, year), EGE.data.listStandings(year), EGE.data.simTeam(id, year)]).then(function (got) {
      if (signal.aborted) { return; }
      var res = got[0];
      var st = got[1];
      var sim = got[2] || { players: {}, rating: null };
      var t = res.team;
      document.title = t.full + ' ' + EGE.timeline.seasonLabel(year) + ' · EGE in the NBA';
      $('tm-path').textContent = 'C:\\EGE\\TEAMS\\' + F.code(id, year).toUpperCase() + '.EXE';
      $('tm-logo').innerHTML = ui.teamLogo(t.id, year, 'lg');
      $('tm-name').textContent = t.full.toUpperCase();
      var real = t.roster.some(function (p) { return p.real; });
      $('tm-sub').textContent = t.conf + 'ern Conference' + (real ? '' : ' · sample league') +
        (st.sim || st.real || !st.games ? '' : ' · estimated record');

      /* the standings say where it is; the ratings need games */
      var row = st.east.concat(st.west).filter(function (r) { return r.id === t.id; })[0];
      $('tm-record').innerHTML = [
        ['RECORD', row.w + '–' + row.l], [t.conf.toUpperCase() + 'ERN CONF.', nth(row.rank)], ['WIN %', row.pct],
        ['OFF. RATING', sim.rating ? sim.rating.off.toFixed(1) : '—', 'Points scored per 100 possessions'],
        ['DEF. RATING', sim.rating ? sim.rating.def.toFixed(1) : '—', 'Points allowed per 100 possessions']
      ].map(function (f) {
        return '<div class="fact"' + (f[2] ? ' title="' + f[2] + '"' : '') + '><span class="fact__label">' + f[0] + '</span><span class="fact__value">' + ui.esc(f[1]) + '</span></div>';
      }).join('');
      $('tm-lineup').innerHTML = lineup(t, sim.players);
      stats(t.roster.slice().sort(function (a, b) { return b.ovr - a.ovr; }), sim.players, signal);
      if (t.past) { document.querySelectorAll('#team [data-office]').forEach(function (el) { el.hidden = true; }); return; }
      salaries(t.roster, year);

      $('tm-mode').innerHTML = ui.modeChip(t.mode);
      $('tm-why').innerHTML = '<b>' + ui.esc(M.mode[t.mode].label) + ':</b> ' + ui.esc(M.mode[t.mode].blurb) + ' ' + ui.esc(t.modeWhy.text);
      var facts = [
        ['ON PAPER', Math.round(t.wins) + ' wins'], ['TOP-3 AGE', t.modeWhy.coreAge],
        ['ROTATION AGE', t.modeWhy.rotationAge]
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
          return '<tr><th scope="row">' + ui.esc(p.name) + '</th><td class="nowrap"><a href="#team/' + F.code(x.team.id, year) + '">' + x.team.abbr + '</a> ' +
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
    });
  } });
}());
