/* ==========================================================================
   EGE in the NBA: the simulation page, for the admins. #sim
   Everything that runs a league is here, for the real league and for the
   admin's own test league, with one switch between them:

     #sim                 what's next: the high-school week, the NBA's next
                          two weeks, or whatever the test league is doing
                          (season, draft, re-signings, free agency, camp)
     #sim/calendar        the real league's weeks, once the NBA has begun
     #sim/trades          the test league's offers, trade builder and trade
                          machine (#sim/trades/chi/jordami01: with him in it)
     #sim/rosters         every team: change players, set lineups, sign free
                          agents (#sim/rosters/chi)
     #sim/tests           boosters and LIVES to try on the NBA's next games
     #sim/log             the test league's moves and past seasons

   This file is the page around them (the window at the top, the switch, the
   menu), the pieces they share and the rosters. js/pages/sim-real.js runs
   the real league, js/pages/sim-test.js the test league. #office, where the
   test league used to be, comes here (js/router.js).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var X = EGE.economy;
  var L = EGE.testLeague;
  var esc = ui.esc;
  var SPOTS = EGE.attributes.positions;
  var ORBS = ['purple', 'teal', 'green', 'olive', 'silver'];
  var $ = function (id) { return document.getElementById(id); };

  /* --- small pieces ------------------------------------------------------------------- */

  /* a dark panel, like Home's; a Windows 95 window for the long lists */
  function panel(title, html, aside) {
    return '<section class="panel"><div class="panel__head"><h2 class="panel__title">' + title + '</h2>' + (aside ? '<span class="panel__note">' + aside + '</span>' : '') + '</div>' + html + '</section>';
  }
  function win(title, html, aside) {
    return '<section class="window"><div class="titlebar">' + title + (aside ? '<span class="ml-auto sim-aside">' + aside + '</span>' : '') + '</div>' + html + '</section>';
  }
  /* a button in a panel or a window, and one in the window at the top */
  function btn(act, text, main, off) {
    return '<button class="btn-95' + (main ? ' btn-95--default' : '') + '" type="button" data-do="' + act + '"' + (off ? ' disabled' : '') + '>' + text + '</button>';
  }
  function go(act, text, main, off) {
    return '<button class="btn' + (main ? ' btn--orange' : '') + '" type="button" data-do="' + act + '"' + (off ? ' disabled' : '') + '>' + (main ? '▶ ' : '') + text + '</button>';
  }
  function note(text) { return '<p class="sim-note">' + text + '</p>'; }
  function stat(label, value) { return '<div class="cell stat"><span class="lbl">' + label + '</span><span class="stat__value">' + value + '</span></div>'; }
  function money(n) { return X.fmtMillions(n); }
  function roomOf(n) { var s = money(Math.abs(n)); return (n < 0 && /[1-9]/.test(s) ? '−' : '') + s; }
  function options(list, on) { return list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === on ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); }
  function teamLink(t, year, text) {
    return '<a class="team-cell" href="#team/' + EGE.franchises.code(t.id, year) + '">' + ui.teamLogo(t.id, year) + esc(text || t.full) + '</a>';
  }
  function who(p) { return ui.playerLink(p, ui.headshot(p) + '<span>' + esc(p.name) + '</span>', 'stat-table__who'); }
  function tier(n) { return ui.tier(n, 'sm', false); }
  function pos(p) { return p.pos + (p.pos2 ? '/' + p.pos2 : ''); }
  function byName(teams) { return teams.slice().sort(function (a, b) { return a.full < b.full ? -1 : 1; }); }

  /* both conferences, with the line under the last playoff spot */
  function standings(year) {
    return Promise.resolve(data.listStandings(year)).then(function (s) {
      if (!s.east || !s.west) { return ''; }
      function table(rows) {
        return '<div class="table-wrap"><table class="table-95 table-95--compact table-95--hover"><thead><tr><th scope="col">#</th><th scope="col">TEAM</th><th scope="col" class="num">W</th><th scope="col" class="num">L</th><th scope="col" class="num">GB</th></tr></thead><tbody>' +
          rows.map(function (r) {
            return '<tr' + (r.rank === s.playoffLine || r.rank === s.playInLine ? ' class="playoff-line"' : '') + '><td>' + r.rank + '</td><th scope="row">' + teamLink(r, year, r.team) + '</th><td class="num">' + r.w + '</td><td class="num">' + r.l + '</td><td class="num">' + r.gb + '</td></tr>';
          }).join('') + '</tbody></table></div>';
      }
      return '<div class="grid-2">' + panel('EASTERN CONFERENCE', table(s.east)) + panel('WESTERN CONFERENCE', table(s.west)) + '</div>';
    });
  }

  /* --- rosters (both leagues) ------------------------------------------------------------ */

  var rosters = (function () {
    var team = '';        /* the one that's open: stays from section to section */
    var find = '';

    function one(t, year) {
      var lg = data.testing() ? L.league() : null;
      var pay = EGE.office.payroll(t);
      var room = X.salaryCap(year) - pay;
      var canSign = !data.signingClosed(year);
      var canChange = !data.changesClosed(year);
      var five = EGE.game.rotation(t.roster, t.start).slice(0, 5);
      var picks = lg ? EGE.office.picksOf(lg, t.id).filter(function (k) { return k.r === 1; }) : [];
      var abbr = {};
      if (lg) { L.teams().forEach(function (x) { abbr[x.id] = x.abbr; }); }
      return '<div class="party stack"><div class="party__head"><h2 class="lbl roster-name">' + ui.teamLogo(t.id, year) + esc(t.full) + '</h2><a href="#team/' + EGE.franchises.code(t.id, year) + '">TEAM PAGE ▸</a></div>' +
        '<div class="stat-strip roster-facts">' + stat('Roster', t.roster.length + ' of ' + EGE.real.maxRoster) + stat('Payroll', money(pay)) + stat('Cap room', '<span class="' + (room < 0 ? 'is-bad' : 'is-good') + '">' + roomOf(room) + '</span>') +
        (lg ? stat('First-round picks', picks.map(function (k) { return '<span class="roster-pick">' + k.y + (k.o !== t.id ? ' ' + esc(abbr[k.o]) : '') + '</span>'; }).join('') || '—') : '') + '</div>' +
        '<div class="party__head"><h3 class="lbl roster-five">Starting five</h3>' + (canChange ? '<button class="btn" type="button" data-five>SET LINEUP</button>' : '') + '</div>' +
        '<ol class="plain five__now">' + five.map(function (p, i) {
          return '<li><span class="five__pos">' + SPOTS[i] + '</span><b>' + ui.playerLink(p) + '</b>' + tier(EGE.attributes.overall(p.ratings, SPOTS[i])) + '</li>';
        }).join('') + '</ol></div>' +
        win(EGE.franchises.code(t.id, year).toUpperCase() + '.XLS', '<div class="well table-wrap"><table class="table-95 table-95--compact table-95--hover stat-table roster-table"><thead><tr><th scope="col">PLAYER</th><th scope="col" class="is-mid">OVR</th><th scope="col" class="is-mid">POS</th><th scope="col" class="num">AGE</th><th scope="col">CONTRACT</th><th scope="col"></th></tr></thead><tbody>' +
          t.roster.slice().sort(function (a, b) { return b.ovr - a.ovr; }).map(function (p) {
            var c = p.contract && p.contract.years > 0 ? money(p.contract.aav) + ' <span class="fa-yrs">' + p.contract.years + (p.contract.years === 1 ? ' yr' : ' yrs') + '</span>' : '<span class="muted">Expiring</span>';
            return '<tr><th scope="row">' + who(p) + '</th><td class="is-mid">' + tier(p.ovr) + '</td><td class="is-mid nowrap">' + pos(p) + '</td><td class="num">' + p.age + '</td><td class="nowrap">' + c + '</td><td class="roster-acts">' +
              (canChange ? '<button class="btn-95 btn-95--sm" type="button" data-change-man="' + esc(p.id) + '" aria-label="Edit ' + esc(p.name) + '">Edit</button>' : '') +
              (lg ? '<a class="btn-95 btn-95--sm" href="#sim/trades/' + t.id + '/' + esc(p.id) + '" aria-label="Trade ' + esc(p.name) + '">Trade</a>' : '') + '</td></tr>';
          }).join('') + '</tbody>' +
          (canSign ? '<tfoot><tr><th scope="row"><button type="button" class="who-95 stat-table__who fa-slot" data-sign-man><span class="fa-slot__plus" aria-hidden="true">+</span><span>Free agent</span></button></th><td colspan="5"></td></tr></tfoot>' : '') + '</table></div>');
    }

    /* every team side by side, lightest payroll first (the test league: with
       the first-round picks it owns) */
    function all(teams, year) {
      var lg = L.league();
      var cap = X.salaryCap(year);
      var name = {};
      teams.forEach(function (t) { name[t.id] = t.abbr; });
      return panel('PAYROLLS AND PICKS', '<div class="table-wrap"><table class="table-95 table-95--compact table-95--hover"><thead><tr><th scope="col">TEAM</th><th scope="col" class="num">ROSTER</th><th scope="col" class="num">PAYROLL</th><th scope="col" class="num">CAP ROOM</th><th scope="col">FIRST-ROUND PICKS</th></tr></thead><tbody>' +
        teams.slice().sort(function (a, b) { return EGE.office.payroll(a) - EGE.office.payroll(b); }).map(function (t) {
          var pay = EGE.office.payroll(t);
          var firsts = EGE.office.picksOf(lg, t.id).filter(function (k) { return k.r === 1; });
          return '<tr><th scope="row">' + teamLink(t, year) + '</th><td class="num">' + t.roster.length + '</td><td class="num">' + money(pay) + '</td><td class="num">' + roomOf(cap - pay) + '</td>' +
            '<td class="nowrap">' + (firsts.map(function (k) { return k.y + (k.o !== t.id ? ' (' + esc(name[k.o]) + ')' : ''); }).join(', ') || '—') + '</td></tr>';
        }).join('') + '</tbody></table></div>', 'Cap ' + money(cap));
    }

    /* the list at the side: the teams, or whoever he's looking for */
    function side(teams, year) {
      var q = find.trim().toLowerCase();
      if (!q) {
        return byName(teams).map(function (t) {
          return '<li><button type="button" class="panel__link" data-open-team="' + t.id + '"' + (t.id === team ? ' aria-current="true"' : '') + '><span class="team-cell">' + ui.teamLogo(t.id, year) + esc(t.full) + '</span></button></li>';
        }).join('');
      }
      var hits = [];
      teams.forEach(function (t) { t.roster.forEach(function (p) { if (p.name.toLowerCase().indexOf(q) !== -1) { hits.push({ p: p, t: t }); } }); });
      return hits.sort(function (a, b) { return b.p.ovr - a.p.ovr; }).slice(0, 30).map(function (h) {
        return '<li><button type="button" class="panel__link" data-player="' + esc(h.p.id) + '"><span>' + esc(h.p.name) + ' <span class="muted">' + esc(h.t.abbr) + '</span></span>' + tier(h.p.ovr) + '</button></li>';
      }).join('') || '<li><span class="panel__link muted">Nobody.</span></li>';
    }

    function draw(page) {
      var year = data.teamsYear();
      return data.leagueTeams(year).then(function (teams) {
        if (page.parts[1] && teams.some(function (t) { return t.id === page.parts[1]; })) { team = page.parts[1]; }
        if (!teams.some(function (t) { return t.id === team; })) { team = byName(teams)[0].id; }
        page.teams = teams;
        return '<div class="layout sim-rosters" data-year="' + year + '"><aside class="sidebar">' +
          panel('TEAMS', '<div class="sim-find"><input class="field-95" type="search" data-find-man placeholder="Find a player" aria-label="Find a player" autocomplete="off" value="' + esc(find) + '">' +
            '<select class="field-95" data-team-pick aria-label="Team">' + options(byName(teams).map(function (t) { return [t.id, t.full]; }), team) + '</select></div>' +
            '<ul class="plain panel__list sim-teams' + (find ? ' is-finding' : '') + '" data-side>' + side(teams, year) + '</ul>') + '</aside>' +
          '<div class="main" data-one>' + one(teams.filter(function (t) { return t.id === team; })[0], year) + '</div></div>' +
          (data.testing() ? all(teams, year) : '');
      });
    }

    function wire(page) {
      var on = function (type, fn) { page.root.addEventListener(type, fn, { signal: page.signal }); };
      function open(id) {
        var year = data.teamsYear();
        team = id;
        find = '';
        page.parts[1] = id;
        history.replaceState(history.state, '', '#sim/rosters/' + id);
        page.root.querySelector('[data-one]').innerHTML = one(page.teams.filter(function (t) { return t.id === id; })[0], year);
        page.root.querySelector('[data-side]').innerHTML = side(page.teams, year);
        page.root.querySelector('[data-side]').classList.remove('is-finding');
        page.root.querySelector('[data-team-pick]').value = id;
        page.root.querySelector('[data-find-man]').value = '';
      }
      on('click', function (e) {
        var b = e.target.closest('button');
        if (!b) { return; }
        var mine = function () { return page.teams.filter(function (t) { return t.id === team; })[0]; };
        if (b.hasAttribute('data-open-team')) {
          var to = b.getAttribute('data-open-team');
          open(to);
          page.root.querySelector('[data-open-team="' + to + '"]').focus({ preventScroll: true });
        }
        if (b.hasAttribute('data-five')) { EGE.editor.lineup(mine()); }
        if (b.hasAttribute('data-sign-man')) { EGE.editor.sign(mine(), data.teamsYear()); }
        if (b.hasAttribute('data-change-man')) {
          data.playerCard(b.getAttribute('data-change-man'), data.teamsYear()).then(EGE.editor.player).catch(function (err) { ui.toast('ERROR.EXE', esc(err.message)); });
        }
      });
      on('change', function (e) { if (e.target.hasAttribute('data-team-pick')) { open(e.target.value); } });
      on('input', function (e) {
        if (!e.target.hasAttribute('data-find-man')) { return; }
        find = e.target.value;
        var list = page.root.querySelector('[data-side]');
        list.innerHTML = side(page.teams, data.teamsYear());
        list.classList.toggle('is-finding', !!find.trim());
      });
    }
    return { draw: draw, wire: wire };
  }());

  /* --- the page around it ------------------------------------------------------------------- */

  function door(ctx) {
    $('sim').innerHTML = win('SIMULATION.EXE', '<div class="dialog__body"><div class="dialog__msg">' + EGE.icon('log-in', 36) + '<p>The simulation is for admins.</p></div>' +
      '<div class="dialog__actions">' + (ctx.me ? '' : '<a class="btn-95 btn-95--default" href="#login/sim">Log in</a>') + '<a class="btn-95" href="#home">Back home</a></div></div>');
  }

  EGE.view('sim', { title: 'Simulation', tab: 'sim', mount: function (ctx, arg, signal) {
    if (!EGE.auth.isAdmin()) { door(ctx); return null; }
    var parts = arg.split('/');
    var armed = null;
    var page = {
      ctx: ctx, signal: signal, root: $('sim'), parts: parts, tab: parts[0], teams: [],

      /* the window at the top. h: { chip, title, line (HTML), art: a logo,
         go: its buttons, again: the small ones, strip: the box under it } */
      hero: function (h) {
        armed = null;
        page.root.querySelectorAll('[data-league]').forEach(function (b) { b.disabled = false; });
        $('sim-chip').textContent = h.chip;
        $('sim-art').innerHTML = h.art || '';
        $('sim-now').textContent = h.title;
        $('sim-line').innerHTML = h.line || '';
        $('sim-go').innerHTML = h.go || '';
        $('sim-again').innerHTML = h.again || '';
        $('sim-strip').innerHTML = h.strip || '';
        $('sim-strip').hidden = !h.strip;
      },
      /* its sections: [address, name, how many are waiting] */
      menu: function (list) {
        $('sim-menu').innerHTML = list.map(function (m, i) {
          return '<a class="orb-link" href="#sim' + (m[0] ? '/' + m[0] : '') + '"' + (m[0] === page.tab ? ' aria-current="page"' : '') + '><span class="lbl orb-link__label">' + m[1] + (m[2] ? '<span class="sim-count">' + m[2] + '</span>' : '') + '</span><span class="orb orb--' + ORBS[i] + '"></span></a>';
        }).join('');
      },
      show: function (html) { $('sim-view').innerHTML = html; },
      say: function (text) { if ($('sim-msg')) { $('sim-msg').textContent = text || ''; } },
      /* everything waits while something is played or saved */
      hold: function () { page.root.querySelectorAll('button, select, input').forEach(function (b) { b.disabled = true; }); },
      /* a click that throws something away asks for a second one */
      sure: function (b, text) {
        if (armed === b) { armed = null; return true; }
        if (armed) { armed.textContent = armed.getAttribute('data-text'); }
        armed = b;
        b.setAttribute('data-text', b.textContent);
        b.textContent = text;
        return false;
      }
    };
    var testing = data.testing();
    page.root.querySelectorAll('[data-league]').forEach(function (b) {
      var test = b.getAttribute('data-league') === 'test';
      b.setAttribute('aria-pressed', String(test === testing));
      b.addEventListener('click', function () {
        if (test === testing) { return; }
        page.hold();
        page.say(test ? 'Opening the test league…' : '');
        /* the sections aren't the same, so it's back to the first one, except from the rosters */
        var to = '#sim' + (page.tab === 'rosters' ? '/rosters' : '');
        (test ? L.start() : L.stop()).then(EGE.shell.refresh).then(function () {
          if (location.hash !== to) { history.replaceState(history.state, '', to); }
          EGE.router.go();
        }).catch(function (err) { ui.toast('ERROR.EXE', esc(err.message)); EGE.router.go(); });
      }, { signal: signal });
    });
    rosters.wire(page);
    return (testing ? EGE.simTest : EGE.simReal).mount(page);
  } });

  EGE.simPage = { panel: panel, win: win, btn: btn, go: go, note: note, stat: stat, money: money, roomOf: roomOf, options: options, teamLink: teamLink, who: who, tier: tier, pos: pos, byName: byName,
    standings: standings, rosters: rosters };
}());
