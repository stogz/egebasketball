/* ==========================================================================
   EGE in the NBA: one team in one season. #team/lal98 is the 1997-98
   Lakers, #team/chi97 the 1996-97 Bulls (EGE.franchises.code); #team/lal
   goes to this season. The season list and its arrows follow the franchise
   when it moves or changes its name (chh02, noh03, nop14).
   Its record, place, winning percentage and ratings, its starting five
   and depth chart, and every player's season (EGE.data.simTeam: regular season, playoffs
   or both, a game or in all, sorted by any column), and its salaries for
   six seasons against the cap and the floor (EGE.economy.capSheet). A
   click on any player opens his card (js/player-card.js). Under the last
   player in the stats the admin has a slot for a free agent. What
   its front office goes by (js/management.js: status, needs, weights,
   identity, trade targets) stays behind the scenes: Sam took it off this
   page. The teams are the league's that season (the real one from
   1997-98, js/real.js). 1996-97, the real season before the sim
   (js/past.js), has no salaries.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var X = EGE.economy;
  var $ = function (id) { return document.getElementById(id); };

  function nth(n) {
    var t = n % 100;
    return n + (t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  }

  /* --- the stats table ---------------------------------------------------------
     who he is first (overall, positions, age), then his games and starts,
     then COLS: [key, header a game, header in all]. What you picked stays
     picked from one team's page to the next */
  var ABOUT = [['ovr', 'OVR'], ['pos', 'POS'], ['pos2', '2ND POS'], ['age', 'AGE']];
  var GAMES = [['g', 'GP'], ['gs', 'GS']];
  var UP = { name: 1, pos: 1, pos2: 1 };     /* these start with A, or the point guards */
  var COLS = [['pts', 'PPG', 'PTS'], ['reb', 'RPG', 'REB'], ['ast', 'APG', 'AST'], ['stl', 'SPG', 'STL'], ['blk', 'BPG', 'BLK'], ['tov', 'TOPG', 'TO'],
    ['fgm', 'FGM', 'FGM'], ['fga', 'FGA', 'FGA'], ['tpm', '3PM', '3PM'], ['tpa', '3PA', '3PA'], ['ftm', 'FTM', 'FTM'], ['fta', 'FTA', 'FTA'], ['pm', '+/-', '+/-']];
  var pick = { part: 'rs', per: 'game', sort: 'pts', down: true };

  /* one player's totals in the part picked: null if he didn't play in it */
  function totals(s, part) {
    var parts = !s ? [] : (part === 'all' ? [s.rs, s.po] : [s[part]]).filter(function (x) { return x && x.g > 0; });
    if (!parts.length) { return null; }
    var out = { g: 0, gs: 0 };
    parts.forEach(function (x) {
      out.g += x.g;
      out.gs += x.gs || 0;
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
    var about = ABOUT.some(function (c) { return c[0] === pick.sort; });
    var spots = EGE.attributes.positions;
    var rows = roster.map(function (p, i) {
      var t = totals(players[p.id], pick.part);
      /* js/real.js knows a real player's second position, or that he has none */
      var pos2 = p.pos2 === undefined ? EGE.attributes.secondPosition(p.ratings, p.pos) : p.pos2;
      var v = { ovr: p.ovr, age: p.age, pos: spots.indexOf(p.pos), pos2: pos2 ? spots.indexOf(pos2) : null, g: t ? t.g : null, gs: t ? t.gs : null };
      COLS.forEach(function (c) { v[c[0]] = t && t[c[0]] !== null ? t[c[0]] / (per ? t.g : 1) : null; });
      return { p: p, i: i, v: v };
    });
    /* a dash stays at the bottom either way: whoever hasn't played, or has no second position */
    rows.sort(function (a, b) {
      if (pick.sort === 'name') { return (pick.down ? -1 : 1) * a.p.name.localeCompare(b.p.name); }
      var x = a.v[pick.sort];
      var y = b.v[pick.sort];
      if ((x === null) !== (y === null)) { return x === null ? 1 : -1; }
      return (x === null ? 0 : (pick.down ? y - x : x - y)) || (about ? b.p.ovr - a.p.ovr : 0) || a.i - b.i;
    });
    function kind(key) { return key === 'ovr' || key === 'pos' || key === 'pos2' ? 'is-mid' : 'num'; }
    function head(key, label) {
      var on = pick.sort === key;
      return '<th scope="col"' + (key === 'name' ? '' : ' class="' + kind(key) + '"') + (on ? ' aria-sort="' + (pick.down ? 'descending' : 'ascending') + '"' : '') + '>' +
        '<button type="button" class="sort-95" data-sort="' + key + '">' + label + '<span class="sort-95__dir" aria-hidden="true">' + (on ? (pick.down ? '▼' : '▲') : '') + '</span></button></th>';
    }
    function cell(key, row) {
      var on = kind(key) + (pick.sort === key ? ' is-sorted' : '');
      var n = row.v[key];
      if (n === null) { return '<td class="muted ' + on + '">—</td>'; }
      if (key === 'ovr') { return '<td class="' + on + '">' + ui.tier(n, 'sm', false) + '</td>'; }
      var whole = key === 'g' || key === 'gs' || key === 'age';
      var text = key === 'pos' || key === 'pos2' ? spots[n] : (per && !whole ? n.toFixed(1) : String(n)).replace(/^-(0\.0)$/, '$1');
      return '<td class="' + on + '">' + (key === 'pm' && Number(text) > 0 ? '+' : '') + text.replace('-', '−') + '</td>';
    }
    var cols = ABOUT.concat(GAMES, COLS);
    return '<thead><tr>' + head('name', 'PLAYER') + cols.map(function (c) { return head(c[0], c[!per && c[2] ? 2 : 1]); }).join('') +
      '</tr></thead><tbody>' + rows.map(function (r) {
        return '<tr><th scope="row">' + ui.playerLink(r.p, ui.headshot(r.p) + '<span>' + ui.esc(r.p.name) + (r.p.gone ? ' <span class="muted">(' + r.p.gone + ')</span>' : '') + '</span>', 'stat-table__who') + '</th>' +
          cols.map(function (c) { return cell(c[0], r); }).join('') + '</tr>';
      }).join('') + '</tbody>';
  }
  /* open: the admin can sign a free agent here, so there's a slot for him under the last player */
  function stats(roster, players, open, signal) {
    var slot = open ? '<tfoot><tr><th scope="row"><button type="button" class="who-95 stat-table__who fa-slot" id="tm-sign"><span class="fa-slot__plus" aria-hidden="true">+</span><span>Free agent</span></button></th>' +
      '<td colspan="' + (ABOUT.length + GAMES.length + COLS.length) + '"></td></tr></tfoot>' : '';
    function draw() {
      $('tm-stats').innerHTML = statTable(roster, players) + slot;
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
      /* numbers start with the most; again turns it around */
      pick.down = pick.sort === v ? !pick.down : !UP[v];
      pick.sort = v;
    });
    /* the table is drawn again: keep the keyboard on the header just used */
    $('tm-stats').addEventListener('click', function (e) {
      if (e.target.closest('[data-sort]')) { $('tm-stats').querySelector('[data-sort="' + pick.sort + '"]').focus({ preventScroll: true }); }
    }, { signal: signal });
    draw();
  }

  /* the five the coach starts (js/game.js), or the admin's own (js/editor.js);
     1996-97: who really did. Point guard to center */
  function starters(t) { return t.five || EGE.game.rotation(t.roster, t.start).slice(0, 5); }
  function lineup(t, players) {
    var slots = ['PG', 'SG', 'SF', 'PF', 'C'];
    return starters(t).map(function (p, i) {
      var s = totals(players[p.id], 'rs');
      var line = function (key, label) { return '<span><b>' + (s ? (s[key] / s.g).toFixed(1) : '—') + '</b> ' + label + '</span>'; };
      return '<li class="lineup__card"><span class="lineup__pos">' + slots[i] + '</span><span class="lineup__shot">' + ui.headshot(p, 'lg') + '</span>' +
        '<span class="lineup__text">' + ui.playerLink(p, null, 'lineup__name') +
        '<span class="lineup__line">' + line('pts', 'PPG') + line('reb', 'RPG') + line('ast', 'APG') + '</span></span>' + ui.tier(p.ovr, 'sm', false) + '</li>';
    }).join('');
  }

  /* everybody by position, starters first. On a phone a position is a row */
  function depth(t) {
    var slots = EGE.attributes.positions;
    return EGE.game.depth(t.roster, starters(t)).map(function (list, i) {
      return '<div class="depth__pos"><h3 class="depth__head">' + slots[i] + '</h3><ol class="plain depth__list">' + list.map(function (p) {
        return '<li>' + ui.playerLink(p, ui.tier(p.ovr, 'sm', false) + '<span>' + ui.esc(p.name) + '</span>', 'depth__who') + '</li>';
      }).join('') + '</ol></div>';
    }).join('');
  }

  /* --- free agents (the admin's) --------------------------------------------------------
     who has no team this season, what he asks for, and a button to sign
     him. A full roster has to release someone for him */
  var faSort = { key: 'ovr', down: true };
  function freeAgents(t, year) {
    EGE.data.freeAgents(year).then(function (list) {
      var spots = EGE.attributes.positions;
      var s = X.capSheet(t.roster, year);
      var room = Math.round((s.cap - s.payroll) * 10) / 10;
      var full = t.roster.length >= EGE.real.maxRoster;
      var box = ui.popup('FREE_AGENTS.EXE', '<div class="toolbar-95">' +
        '<label>Find <input class="field-95" type="search" data-fa-find autocomplete="off"></label>' +
        '<label>Position <select class="field-95" data-fa-pos><option value="">All</option>' + spots.map(function (p) { return '<option>' + p + '</option>'; }).join('') + '</select></label>' +
        (full ? '<label>Release <select class="field-95" data-fa-out>' + t.roster.slice().sort(function (a, b) { return a.ovr - b.ovr; }).map(function (p) {
          return '<option value="' + ui.esc(p.id) + '">' + ui.esc(p.name) + ' (' + p.pos + ', ' + p.ovr + ')</option>';
        }).join('') + '</select></label>' : '') + '</div>' +
        '<p class="fa-note"><span>Roster: <b>' + t.roster.length + ' of ' + EGE.real.maxRoster + '</b></span><span>' + (room < 0 ? 'Over the cap by' : 'Cap room:') + ' <b' + (room < 0 ? ' class="cap-meter__note--bad"' : '') + '>' + X.fmtMillions(Math.abs(room)) + '</b></span></p>' +
        '<div class="well table-wrap fa-list"><table class="table-95 table-95--hover table-95--compact stat-table" data-year="' + year + '"></table></div>', 'fa');
      var $q = function (sel) { return box.querySelector(sel); };
      var COLS = [['ovr', 'OVR'], ['pos', 'POS'], ['age', 'AGE'], ['aav', 'ASKS']];
      function value(a, key) { return key === 'aav' ? a.aav : (key === 'pos' ? spots.indexOf(a.p.pos) : a.p[key]); }
      function draw() {
        var find = $q('[data-fa-find]').value.trim().toLowerCase();
        var pos = $q('[data-fa-pos]').value;
        var rows = list.filter(function (a) { return a.p.name.toLowerCase().indexOf(find) !== -1 && (!pos || a.p.pos === pos || a.p.pos2 === pos); }).sort(function (a, b) {
          var d = faSort.key === 'name' ? a.p.name.localeCompare(b.p.name) : value(a, faSort.key) - value(b, faSort.key);
          return (faSort.down ? -d : d) || b.p.ovr - a.p.ovr;
        });
        var head = function (key, label, cls) {
          var on = faSort.key === key;
          return '<th scope="col"' + (cls ? ' class="' + cls + '"' : '') + (on ? ' aria-sort="' + (faSort.down ? 'descending' : 'ascending') + '"' : '') + '><button type="button" class="sort-95" data-sort="' + key + '">' + label +
            '<span class="sort-95__dir" aria-hidden="true">' + (on ? (faSort.down ? '▼' : '▲') : '') + '</span></button></th>';
        };
        $q('table').innerHTML = '<thead><tr>' + head('name', 'PLAYER') + COLS.map(function (c) { return head(c[0], c[1], c[0] === 'age' || c[0] === 'aav' ? 'num' : 'is-mid'); }).join('') + '<th scope="col"></th></tr></thead><tbody>' +
          (rows.map(function (a) {
            return '<tr><th scope="row">' + ui.playerLink(a.p, ui.headshot(a.p) + '<span>' + ui.esc(a.p.name) + '</span>', 'stat-table__who') + '</th><td class="is-mid">' + ui.tier(a.p.ovr, 'sm', false) + '</td>' +
              '<td class="is-mid nowrap">' + a.p.pos + (a.p.pos2 ? '/' + a.p.pos2 : '') + '</td><td class="num">' + a.p.age + '</td>' +
              '<td class="num nowrap">' + X.fmtMillions(a.aav) + ' <span class="fa-yrs">' + a.years + (a.years === 1 ? ' yr' : ' yrs') + '</span></td><td><button type="button" class="btn-95 btn-95--sm" data-sign="' + ui.esc(a.p.id) + '" aria-label="Sign ' + ui.esc(a.p.name) + '">Sign</button></td></tr>';
          }).join('') || '<tr><td colspan="6" class="muted">Nobody.</td></tr>') + '</tbody>';
      }
      $q('.toolbar-95').addEventListener('input', draw);
      $q('table').addEventListener('click', function (e) {
        var by = e.target.closest('[data-sort]');
        var sign = e.target.closest('[data-sign]');
        if (by) {
          var key = by.getAttribute('data-sort');
          faSort = { key: key, down: faSort.key === key ? !faSort.down : !UP[key] };
          draw();
          $q('[data-sort="' + key + '"]').focus({ preventScroll: true });
        }
        if (sign) {
          var a = list.filter(function (x) { return x.p.id === sign.getAttribute('data-sign'); })[0];
          var out = full ? $q('[data-fa-out]') : null;
          var gone = out ? t.roster.filter(function (p) { return p.id === out.value; })[0] : null;
          box.querySelectorAll('[data-sign]').forEach(function (b) { b.disabled = true; });
          EGE.data.signPlayer(t.id, a.p.id, gone ? gone.id : null).then(function (res) {
            box.close();
            EGE.router.go();
            ui.toast('FREE_AGENTS.EXE', 'The ' + ui.esc(t.name) + ' signed ' + ui.esc(a.p.name) + (gone ? ' and released ' + ui.esc(gone.name) : '') + '.' +
              (res.dropped ? ' Simulate the next two weeks again: they were played without him.' : ''), 'teams');
          }).catch(function (err) {
            box.querySelectorAll('[data-sign]').forEach(function (b) { b.disabled = false; });
            ui.toast('ERROR.EXE', ui.esc(err.message));
          });
        }
      });
      draw();
    });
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
        return '<tr><th scope="row">' + ui.playerLink(r.p) + '</th><td>' + r.p.pos + '</td><td class="num">' + r.p.ovr + '</td>' + r.pay.map(function (n, i) {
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
          : 'There is no team called "' + ui.esc(arg) + '" this season. <a href="#teams">See every team</a>.') + '</p></div></section>';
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
      $('team').setAttribute('data-year', year);
      $('team').setAttribute('data-team', id);
      $('tm-lineup').innerHTML = lineup(t, sim.players);
      $('tm-depth').innerHTML = depth(t);
      if (!EGE.data.changesClosed(year)) {
        $('tm-five').hidden = false;
        $('tm-five').addEventListener('click', function () { EGE.editor.lineup(t); }, { signal: signal });
      }
      var gone = (sim.gone || []).map(function (g) { return Object.assign({}, g.p, { gone: g.traded ? 'traded' : 'released' }); });
      var open = !EGE.data.signingClosed(year);
      stats(t.roster.concat(gone).sort(function (a, b) { return b.ovr - a.ovr; }), sim.players, open, signal);
      if (open) { $('tm-stats').addEventListener('click', function (e) { if (e.target.closest('#tm-sign')) { freeAgents(t, year); } }, { signal: signal }); }
      if (t.past) { $('tm-money').hidden = true; } else { salaries(t.roster, year); }
    });
  } });
}());
