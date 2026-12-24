/* ==========================================================================
   EGE in the NBA: the league office, for the admin. #office
   His test league (js/test-league.js) from the first game to the next
   opening night, by the rules in js/office.js:

     #office              what the league is doing now: the season, the
                          draft room, re-signings, free agency or camp
     #office/trades       offers waiting for a yes or a no, the trade
                          builder (get a player traded, fill a gap: it
                          finds deals both front offices like) and the
                          trade machine (#office/trades/chi/jordami01
                          opens them with him in them)
     #office/teams        every team's payroll, cap room and draft picks
     #office/log          every move, and how each season ended

   Reached from the Admin page and the footer; admins only. Nobody else can
   see a test league, and nothing here touches the real one.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var X = EGE.economy;
  var T = EGE.timeline;
  var O = EGE.office;
  var L = EGE.testLeague;
  var esc = ui.esc;
  var $ = function (id) { return document.getElementById(id); };
  var SPOTS = EGE.attributes.positions;

  var STEPS = [['season', 'Season'], ['draft', 'Draft'], ['resign', 'Re-signings'], ['fa', 'Free agency'], ['camp', 'Camp']];
  var TABS = [['', null], ['trades', 'Trades'], ['teams', 'Teams'], ['log', 'Log']];

  /* what's picked in the lists: stays while he works, forgotten when he leaves the site */
  var board = { pos: '', key: 'rank', down: false };
  var market = { pos: '', find: '', key: 'ovr', down: true };
  var staying = { team: '' };
  var machine = { a: '', b: '', give: {}, get: {}, gp: {}, tp: {} };
  var room = '';          /* the team the draft stops for next */
  /* the trade builder: what's asked for, and what it found (got) */
  var builder = { mode: 'move', from: '', id: '', to: '', team: '', pos: '', got: null };

  /* --- small pieces ------------------------------------------------------------------- */

  function money(n) { return X.fmtMillions(n); }
  function roomOf(n) { var s = money(Math.abs(n)); return (n < 0 && /[1-9]/.test(s) ? '−' : '') + s; }
  function deal(c) { return money(c.aav) + ' <span class="fa-yrs">' + c.years + (c.years === 1 ? ' yr' : ' yrs') + '</span>'; }
  function team(id) { return L.teams().filter(function (t) { return t.id === id; })[0]; }
  /* a franchise by the name it had that season */
  function named(id, year) { return EGE.franchises.forSeason(year).filter(function (f) { return f.id === id; })[0] || { full: id, abbr: id.toUpperCase() }; }
  function teamLink(t, year, text) {
    return '<a class="team-cell" href="#team/' + EGE.franchises.code(t.id, year) + '">' + ui.teamLogo(t.id, year) + esc(text || t.full) + '</a>';
  }
  function who(p) { return ui.playerLink(p, ui.headshot(p) + '<span>' + esc(p.name) + '</span>', 'stat-table__who'); }
  function tier(n) { return ui.tier(n, 'sm', false); }
  function pos(p) { return p.pos + (p.pos2 ? '/' + p.pos2 : ''); }
  function fact(label, value) { return '<div class="fact"><span class="fact__label">' + label + '</span><span class="fact__value">' + value + '</span></div>'; }
  function win(title, html, aside) {
    return '<section class="window"><div class="titlebar">' + title + (aside ? '<span class="ml-auto office-aside">' + aside + '</span>' : '') + '</div>' + html + '</section>';
  }
  function btn(act, text, main, off) {
    return '<button class="btn-95' + (main ? ' btn-95--default' : '') + '" type="button" data-do="' + act + '"' + (off ? ' disabled' : '') + '>' + text + '</button>';
  }
  function options(list, on) { return list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === on ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); }
  function teamOptions(on, first) {
    return (first ? '<option value="">' + first + '</option>' : '') + options(L.teams().slice().sort(function (a, b) { return a.full < b.full ? -1 : 1; }).map(function (t) { return [t.id, t.full]; }), on);
  }
  /* a header that sorts, like the team pages' */
  function head(s, key, label, cls) {
    var on = s.key === key;
    return '<th scope="col"' + (cls ? ' class="' + cls + '"' : '') + (on ? ' aria-sort="' + (s.down ? 'descending' : 'ascending') + '"' : '') + '><button type="button" class="sort-95" data-sort="' + key + '">' + label +
      '<span class="sort-95__dir" aria-hidden="true">' + (on ? (s.down ? '▼' : '▲') : '') + '</span></button></th>';
  }
  function sortBy(s, key) { s.down = s.key === key ? !s.down : ['name', 'pos', 'rank'].indexOf(key) === -1; s.key = key; }
  function posFilter(s) { return '<label>Position <select class="field-95" data-pos>' + options([['', 'All']].concat(SPOTS.map(function (p) { return [p, p]; })), s.pos) + '</select></label>'; }
  function plays(p, spot) { return !spot || p.pos === spot || p.pos2 === spot; }

  /* --- the season ------------------------------------------------------------------------ */

  function season(lg) {
    var st = L.sim().seasons[lg.year];
    var bs = EGE.season.batches(lg.year);
    var line = T.iso(T.nba(lg.year).tradeDeadline);
    var strip = '<div class="batch-strip">' + bs.map(function (b) {
      var is = b.n <= lg.stretch ? 'published' : (b.n === lg.stretch + 1 && !lg.over ? 'next' : 'later');
      var note = b.start <= line && b.end >= line ? 'DEADLINE' : (b.postseason ? 'PLAYOFFS' : '');
      return '<span class="batch-strip__item batch-strip__item--' + is + '"><b>' + b.n + '</b><span>' + esc(T.fmt(T.parse(b.start), false) + ' – ' + T.fmt(T.parse(b.end), false)) + '</span><span>' + note + '</span></span>';
    }).join('') + '</div>';
    return Promise.resolve(EGE.data.listStandings(lg.year)).then(function (s) {
      function table(rows) {
        return '<div class="well table-wrap"><table class="table-95 table-95--compact table-95--hover"><thead><tr><th scope="col">#</th><th scope="col">TEAM</th><th scope="col" class="num">W</th><th scope="col" class="num">L</th><th scope="col" class="num">GB</th></tr></thead><tbody>' +
          rows.map(function (r) {
            return '<tr' + (r.rank === s.playoffLine || r.rank === s.playInLine ? ' class="playoff-line"' : '') + '><td>' + r.rank + '</td><th scope="row">' + teamLink(r, lg.year, r.team) + '</th><td class="num">' + r.w + '</td><td class="num">' + r.l + '</td><td class="num">' + r.gb + '</td></tr>';
          }).join('') + '</tbody></table></div>';
      }
      var champ = lg.over && st ? '<section class="window office-champ">' + ui.teamLogo(st.champion, lg.year, 'lg') + '<div><span class="office-champ__label">CHAMPIONS</span><b>' + esc(named(st.champion, lg.year).full) + '</b></div></section>' : '';
      return champ + win('SEASON.DAT', strip, '<a href="#scores">Scores</a> <a href="#teams">Standings and bracket</a>') +
        '<div class="grid-2">' + win('EAST.TXT', table(s.east)) + win('WEST.TXT', table(s.west)) + '</div>';
    });
  }

  /* --- the draft ---------------------------------------------------------------------------- */

  function pickedRow(lg, x) {
    var p = O.prospects(lg.draft.year).seen.filter(function (q) { return q.id === x.id; })[0];
    return '<tr><td class="num">' + x.n + '</td><td class="nowrap">' + teamLink(team(x.t), lg.year, team(x.t).abbr) + (x.o !== x.t ? '<span class="office-via">from ' + esc(team(x.o).abbr) + '</span>' : '') + '</td>' +
      '<th scope="row">' + who(p) + '</th><td class="is-mid">' + tier(p.ovr) + '</td><td class="is-mid nowrap">' + pos(p) + '</td><td class="num">' + p.age + '</td><td>' + (x.by === 'you' ? '<b>You</b>' : '') + '</td></tr>';
  }
  function draft(lg) {
    var d = lg.draft;
    var c = O.clock(lg);
    var html = '';
    if (!d.picks.length) {
      html += win('LOTTERY.EXE', '<div class="well table-wrap"><table class="table-95 table-95--compact"><thead><tr><th scope="col" class="num">PICK</th><th scope="col">TEAM</th><th scope="col" class="num">RECORD</th><th scope="col" class="num">ODDS AT NO. 1</th></tr></thead><tbody>' +
        d.lottery.map(function (x) {
          var t = team(x.t);
          var to = O.clockOwner(lg, 1, x.t);
          return '<tr><td class="num">' + x.pick + '</td><th scope="row">' + teamLink(t, lg.year) + (to !== x.t ? '<span class="office-via">goes to ' + esc(team(to).abbr) + '</span>' : '') + '</th><td class="num nowrap">' + t.w + '-' + t.l + '</td><td class="num">' + (x.odds / 10).toFixed(1) + '%' +
            (x.pick < x.seed ? ' <b class="win">▲' + (x.seed - x.pick) + '</b>' : (x.pick > x.seed ? ' <b class="loss">▼' + (x.pick - x.seed) + '</b>' : '')) + '</td></tr>';
        }).join('') + '</tbody></table></div>');
    }
    if (c && d.you) {
      var t = team(c.t);
      var tips = O.advice(lg, 4);
      html = win('ON_THE_CLOCK.EXE', '<div class="office-clock">' + ui.teamLogo(t.id, lg.year, 'lg') + '<div class="office-clock__who"><span class="office-clock__pick">PICK ' + c.n + '</span><b>' + esc(t.full) + '</b>' +
        '<span>' + (c.r === 1 ? 'First' : 'Second') + ' round' + (c.o !== c.t ? ', from ' + esc(team(c.o).full) : '') + '</span></div></div>' +
        '<h3 class="office-sub">THE FRONT OFFICE WOULD TAKE</h3><ol class="plain office-tips">' + tips.map(function (x, i) {
          var p = x.player;
          return '<li class="office-tip"><span class="office-tip__n">' + (i + 1) + '</span>' + ui.headshot(p) + '<span class="office-tip__who">' + ui.playerLink(p) + '<span>' + pos(p) + ', ' + p.age + ' · ' + esc(x.why) + '</span></span>' + tier(p.ovr) +
            '<button class="btn-95' + (i ? '' : ' btn-95--default') + '" type="button" data-pick="' + esc(p.id) + '" aria-label="Draft ' + esc(p.name) + '">Draft</button></li>';
        }).join('') + '</ol><div class="toolbar-95">' + btn('advise', 'Let them pick') + '<label>Skip to <select class="field-95" data-room>' + teamOptions(room, 'Next team…') + '</select></label>' + btn('skip', 'Skip') +
        btn('finish', 'Let them finish the draft') + btn('unpick', 'Undo last pick', false, !d.picks.length) + '</div>') +
        win('BIG_BOARD.DAT', '<div class="toolbar-95">' + posFilter(board) + '</div><div class="well table-wrap office-list office-board"><table class="table-95 table-95--compact table-95--hover stat-table" data-board data-year="' + lg.year + '"></table></div>');
    }
    if (d.picks.length) {
      html += win('PICKS.TXT', '<div class="well table-wrap office-list"><table class="table-95 table-95--compact stat-table office-plain" data-year="' + lg.year + '"><thead><tr><th scope="col" class="num">#</th><th scope="col">TEAM</th><th scope="col">PLAYER</th><th scope="col" class="is-mid">OVR</th><th scope="col" class="is-mid">POS</th><th scope="col" class="num">AGE</th><th scope="col"></th></tr></thead><tbody>' +
        (c && d.you ? d.picks.slice().reverse() : d.picks).map(function (x) { return pickedRow(lg, x); }).join('') + '</tbody></table></div>');
    }
    return html;
  }
  function drawBoard(lg) {
    var el = document.querySelector('[data-board]');
    if (!el) { return; }
    var val = function (r) { return board.key === 'rank' ? r.rank : (board.key === 'pos' ? SPOTS.indexOf(r.player.pos) : r.player[board.key]); };
    var rows = O.undrafted(lg).filter(function (r) { return plays(r.player, board.pos); }).sort(function (a, b) {
      var d = board.key === 'name' ? a.player.name.localeCompare(b.player.name) : val(a) - val(b);
      return (board.down ? -d : d) || a.rank - b.rank;
    });
    el.innerHTML = '<thead><tr>' + head(board, 'name', 'PLAYER') + head(board, 'rank', 'RANK', 'num') + head(board, 'ovr', 'OVR', 'is-mid') + head(board, 'ceiling', 'UPSIDE', 'num') + head(board, 'pos', 'POS', 'is-mid') + head(board, 'age', 'AGE', 'num') + '<th scope="col"></th></tr></thead><tbody>' +
      rows.map(function (r) {
        var p = r.player;
        return '<tr><th scope="row">' + who(p) + '</th><td class="num">' + r.rank + '</td><td class="is-mid">' + tier(p.ovr) + '</td><td class="num">' + p.ceiling + '</td><td class="is-mid nowrap">' + pos(p) + '</td><td class="num">' + p.age + '</td>' +
          '<td><button type="button" class="btn-95 btn-95--sm" data-pick="' + esc(p.id) + '" aria-label="Draft ' + esc(p.name) + '">Draft</button></td></tr>';
      }).join('') + '</tbody>';
  }

  /* --- July 1: who stays -------------------------------------------------------------------- */

  function resign(lg) {
    var all = {};
    L.teams().forEach(function (t) { t.roster.forEach(function (p) { all[p.id] = p; }); });
    var rows = lg.expiring.filter(function (x) { return all[x.id] && (!staying.team || x.t === staying.team); });
    var html = win('EXPIRING.DAT', '<div class="toolbar-95"><label>Team <select class="field-95" data-staying>' + teamOptions(staying.team, 'Every team') + '</select></label></div>' +
      '<div class="well table-wrap office-list office-expiring"><table class="table-95 table-95--compact stat-table office-plain" data-year="' + lg.year + '"><thead><tr><th scope="col">PLAYER</th><th scope="col">TEAM</th><th scope="col" class="is-mid">OVR</th><th scope="col" class="is-mid">POS</th><th scope="col" class="num">AGE</th><th scope="col" class="num">ASKS</th><th scope="col">THEIR CALL</th><th scope="col"></th></tr></thead><tbody>' +
      (rows.map(function (x) {
        var p = all[x.id];
        return '<tr><th scope="row">' + who(p) + '</th><td>' + esc(team(x.t).abbr) + '</td><td class="is-mid">' + tier(p.ovr) + '</td><td class="is-mid nowrap">' + pos(p) + '</td><td class="num">' + p.age + '</td><td class="num nowrap">' + deal(x) + '</td>' +
          '<td class="nowrap">' + { keep: 'Wants him back', go: 'Lets him go', market: 'He\'s testing the market' }[x.call] + '</td>' +
          '<td><span class="seg-95">' + [[1, 'Stays'], [0, 'Goes']].map(function (o) {
            return '<button type="button" class="btn-95 btn-95--sm" data-keep="' + esc(p.id) + '" data-yes="' + o[0] + '" aria-pressed="' + String(x.keep === !!o[0]) + '">' + o[1] + '</button>';
          }).join('') + '</span></td></tr>';
      }).join('') || '<tr><td colspan="8" class="muted">Nobody.</td></tr>') + '</tbody></table></div>', rows.filter(function (x) { return x.keep; }).length + ' of ' + rows.length + ' stay');
    var s = lg.summer;
    function moved(list, up) {
      return '<div class="well table-wrap"><table class="table-95 table-95--compact" data-year="' + lg.year + '"><tbody>' + list.map(function (p) {
        return '<tr><th scope="row">' + (all[p.id] ? ui.playerLink(all[p.id]) : esc(p.name)) + '</th><td>' + esc(named(p.t, lg.year).abbr) + '</td><td class="num nowrap">' + (up === null ? p.age + ' yrs · ' + p.ovr : p.was + ' ▸ <b class="' + (up ? 'win' : 'loss') + '">' + p.ovr + '</b>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    }
    return html + '<div class="office-summer">' + win('RISING.TXT', moved(s.up, true)) + win('FADING.TXT', moved(s.down, false)) +
      win('RETIRED.TXT', moved(s.retired.filter(function (p) { return p.t; }).slice(0, 8), null)) + '</div>';
  }

  /* --- free agency --------------------------------------------------------------------------- */

  function free(lg) {
    var f = lg.fa;
    var html = '';
    if (f && f.signed.length) {
      html += win('DAY_' + f.day + '.TXT', '<div class="well table-wrap office-list office-list--short office-day"><table class="table-95 table-95--compact" data-year="' + lg.year + '"><tbody>' + f.signed.map(function (x) {
        return '<tr><th scope="row">' + ui.playerLink(x) + '</th><td class="num">' + x.ovr + '</td><td>' + teamLink(team(x.t), lg.year) + '</td><td class="num nowrap">' + deal(x) + '</td></tr>';
      }).join('') + '</tbody></table></div>', f.signed.length + ' signed');
    }
    return html + win('FREE_AGENTS.EXE', '<div class="toolbar-95"><label>Find <input class="field-95" type="search" data-find autocomplete="off" value="' + esc(market.find) + '"></label>' + posFilter(market) + '</div>' +
      '<div class="well table-wrap fa-list office-list"><table class="table-95 table-95--hover table-95--compact stat-table" data-market data-year="' + lg.year + '"></table></div>', lg.free.length + ' left');
  }
  function drawMarket(lg) {
    var el = document.querySelector('[data-market]');
    if (!el) { return; }
    var find = market.find.trim().toLowerCase();
    var rows = L.free(lg.year).map(function (p) { return Object.assign({ p: p }, O.askOf(lg, p)); }).filter(function (a) { return plays(a.p, market.pos) && a.p.name.toLowerCase().indexOf(find) !== -1; });
    var val = function (a) { return market.key === 'aav' ? a.aav : (market.key === 'pos' ? SPOTS.indexOf(a.p.pos) : a.p[market.key]); };
    rows.sort(function (a, b) {
      var d = market.key === 'name' ? a.p.name.localeCompare(b.p.name) : val(a) - val(b);
      return (market.down ? -d : d) || b.p.ovr - a.p.ovr;
    });
    el.innerHTML = '<thead><tr>' + head(market, 'name', 'PLAYER') + head(market, 'ovr', 'OVR', 'is-mid') + head(market, 'pos', 'POS', 'is-mid') + head(market, 'age', 'AGE', 'num') + head(market, 'aav', 'ASKS', 'num') + '<th scope="col"></th></tr></thead><tbody>' +
      (rows.map(function (a) {
        return '<tr><th scope="row">' + who(a.p) + '</th><td class="is-mid">' + tier(a.p.ovr) + '</td><td class="is-mid nowrap">' + pos(a.p) + '</td><td class="num">' + a.p.age + '</td><td class="num nowrap">' + money(a.aav) + '</td>' +
          '<td><button type="button" class="btn-95 btn-95--sm" data-offers="' + esc(a.p.id) + '" aria-label="Offers for ' + esc(a.p.name) + '">Offers</button></td></tr>';
      }).join('') || '<tr><td colspan="6" class="muted">Nobody.</td></tr>') + '</tbody>';
  }
  /* who's calling him, and a team of the admin's own choice */
  function offers(lg, id, run) {
    var teams = L.teams();
    var p = teams.free.filter(function (x) { return x.id === id; })[0];
    var ask = O.askOf(lg, p);
    var bids = lg.phase === 'fa' ? O.bids(lg, teams, p) : [];
    var cap = X.salaryCap(lg.year);
    var via = { own: 'His old team', room: 'Cap room', 'mid-level': 'Mid-level exception', minimum: 'Minimum' };
    var box = ui.popup('OFFERS.EXE', '<div class="office-who">' + ui.headshot(p) + '<span class="office-tip__who"><b>' + esc(p.name) + '</b><span>' + pos(p) + ', ' + p.age + ' · asks ' + money(ask.aav) + '</span></span>' + tier(p.ovr) + '</div>' +
      '<div class="well table-wrap"><table class="table-95 table-95--compact"><tbody>' + (bids.map(function (b, i) {
        return '<tr><th scope="row"><span class="team-cell">' + ui.teamLogo(b.team.id, lg.year) + esc(b.team.full) + '</span></th><td class="muted">' + via[b.via] + '</td><td class="num nowrap">' + deal(b) + '</td>' +
          '<td><button type="button" class="btn-95 btn-95--sm' + (i ? '' : ' btn-95--default') + '" data-bid="' + i + '">Sign</button></td></tr>';
      }).join('') || '<tr><td class="muted">Nobody is calling.</td></tr>') + '</tbody></table></div>' +
      '<div class="toolbar-95"><label>Another team <select class="field-95" data-team>' + teamOptions('', 'Pick one…') + '</select></label><label>Years <select class="field-95" data-years>' + options([1, 2, 3, 4, 5].map(function (n) { return [String(n), String(n)]; }), String(ask.years)) + '</select></label>' +
      '<label data-out-wrap hidden>Release <select class="field-95" data-out></select></label><button type="button" class="btn-95" data-mine disabled>Sign</button></div><p class="fa-note" data-note hidden></p>', 'office-pop');
    var q = function (s) { return box.querySelector(s); };
    function mine() {
      var t = team(q('[data-team]').value);
      q('[data-mine]').disabled = !t;
      q('[data-note]').hidden = !t;
      var full = t && t.roster.length >= (lg.phase === 'season' ? O.rules.max : O.rules.summer);
      q('[data-out-wrap]').hidden = !full;
      if (!t) { return; }
      if (full) { q('[data-out]').innerHTML = options(t.roster.slice().sort(function (a, b) { return a.ovr - b.ovr; }).map(function (x) { return [x.id, x.name + ' (' + x.pos + ', ' + x.ovr + ')']; })); }
      var left = cap - O.payroll(t) - ask.aav;
      q('[data-note]').innerHTML = '<span>Roster: <b>' + t.roster.length + '</b></span><span>' + (left < 0 ? 'This puts them over the cap by <b class="cap-meter__note--bad">' + money(-left) + '</b>' : 'Cap room after: <b>' + money(left) + '</b>') + '</span>';
    }
    q('[data-team]').addEventListener('change', mine);
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-bid]');
      var m = e.target.closest('[data-mine]');
      if (!b && !m) { return; }
      var t = b ? bids[Number(b.getAttribute('data-bid'))] : null;
      var move = t ? { id: id, team: t.team.id, aav: t.aav, years: t.years } : { id: id, team: q('[data-team]').value, years: Number(q('[data-years]').value), out: q('[data-out-wrap]').hidden ? null : q('[data-out]').value };
      box.close();
      run(function () { return L.act('sign', move); }, p.name + ' signs with the ' + team(move.team).name + '.');
    });
  }

  /* --- camp ------------------------------------------------------------------------------------- */

  function camp(lg) {
    var rows = O.cutList(lg);
    var short = L.teams().filter(function (t) { return t.roster.length < O.rules.min; });
    return win('CUTS.EXE', '<div class="well table-wrap"><table class="table-95 table-95--compact"><thead><tr><th scope="col">TEAM</th><th scope="col" class="num">ROSTER</th><th scope="col">WAIVES</th></tr></thead><tbody>' +
      (rows.map(function (r) {
        var list = r.team.roster.slice().sort(function (a, b) { return a.ovr - b.ovr; });
        return '<tr><th scope="row">' + teamLink(r.team, lg.year) + '</th><td class="num">' + r.team.roster.length + '</td><td><span class="office-cuts">' + r.picks.map(function (p, i) {
          return '<select class="field-95" data-cut="' + r.team.id + '" data-i="' + i + '" aria-label="Who the ' + esc(r.team.name) + ' waive">' + options(list.map(function (x) { return [x.id, x.name + ' (' + x.pos + ', ' + x.ovr + ')']; }), p.id) + '</select>';
        }).join('') + '</span></td></tr>';
      }).join('') || '<tr><td colspan="3" class="muted">Nobody has more than ' + O.rules.max + ' players.</td></tr>') + '</tbody></table></div>' +
      (short.length ? '<p class="fa-note office-pad"><span>Short of ' + O.rules.min + ', signing for the minimum: ' + short.map(function (t) { return '<b>' + esc(t.name) + '</b>'; }).join(', ') + '</span></p>' : ''));
  }

  /* --- trades --------------------------------------------------------------------------------------- */

  /* one side of a trade: who and what this team gets */
  function gets(lg, t, players, picks, s, teams) {
    return '<div class="trade__side"><h3 class="trade__team">' + ui.teamLogo(t.id, lg.year) + '<span>' + esc(t.name) + ' get</span></h3><ul class="plain trade__list" data-year="' + lg.year + '">' +
      players.map(function (p) {
        return '<li>' + tier(p.ovr) + '<span class="office-tip__who">' + ui.playerLink(p) + '<span>' + pos(p) + ', ' + p.age + (p.contract ? ' · ' + money(p.contract.aav) + ' for ' + p.contract.years + (p.contract.years === 1 ? ' year' : ' years') : '') + '</span></span></li>';
      }).join('') + picks.map(function (k) {
        return '<li><span class="trade__pick" aria-hidden="true">' + (k.r === 1 ? '1ST' : '2ND') + '</span><span class="office-tip__who"><b>' + esc(O.pickName(k, teams)) + '</b><span>about No. ' + O.slotOf(lg, teams, k) + '</span></span></li>';
      }).join('') + (players.length + picks.length ? '' : '<li class="muted">Nothing yet</li>') + '</ul>' +
      (s ? '<p class="trade__say trade__say--' + s.says + '"><b>' + { yes: 'YES', close: 'CLOSE', no: 'NO' }[s.says] + '</b> ' + esc(s.why) + '</p>' : '') + '</div>';
  }
  function tradesPage(lg) {
    var closed = O.tradesClosed(lg);
    var html = win('OFFERS.EXE', (lg.offers.length ? '<ul class="plain trade-list">' + lg.offers.map(function (o) {
      var j = O.judge(lg, o);
      if (!j) { return ''; }
      var g = j.trade;
      return '<li class="trade"><div class="trade__sides">' + gets(lg, g.a, g.get, g.tp, j.a, g.teams) + gets(lg, g.b, g.give, g.gp, j.b, g.teams) + '</div>' +
        '<div class="toolbar-95"><button class="btn-95 btn-95--default" type="button" data-approve="' + o.id + '">Approve</button><button class="btn-95" type="button" data-refuse="' + o.id + '">Turn down</button></div></li>';
    }).join('') + '</ul>' : '<p class="fa-note office-pad"><span>' + (closed || 'No offers waiting.') + '</span></p>') +
      '<div class="toolbar-95">' + (lg.offers.length > 1 ? btn('approveAll', 'Approve all') + btn('refuseAll', 'Turn down all') : '') + btn('look', 'Ask the front offices for trades', false, !!closed || lg.offers.length >= O.rules.offers) + '</div>', lg.offers.length ? lg.offers.length + ' waiting on you' : '');
    return html + win('TRADE_BUILDER.EXE', '<div data-builder></div>') + win('TRADE_MACHINE.EXE', '<div data-machine></div>');
  }

  /* the trade builder: a player to move, or a spot to fill */
  function drawBuilder(lg) {
    var el = document.querySelector('[data-builder]');
    if (!el) { return; }
    var first = L.teams().slice().sort(function (a, b) { return a.full < b.full ? -1 : 1; })[0].id;
    if (!team(builder.from)) { builder.from = first; }
    if (!team(builder.team)) { builder.team = builder.from; }
    var men = team(builder.from).roster.slice().sort(function (a, b) { return b.ovr - a.ovr; });
    if (!men.some(function (p) { return p.id === builder.id; })) { builder.id = men[0] ? men[0].id : ''; }
    if (builder.to === builder.from) { builder.to = ''; }
    var move = builder.mode === 'move';
    function mode(key, text) { return '<button class="btn-95" type="button" data-mode="' + key + '" aria-pressed="' + (builder.mode === key) + '">' + text + '</button>'; }
    el.innerHTML = '<div class="toolbar-95"><span class="seg-95" role="group" aria-label="What to look for">' + mode('move', 'Trade a player') + mode('gap', 'Fill a gap') + '</span></div>' +
      '<div class="builder__ask">' + (move
        ? '<label>From <select class="field-95" data-b="from">' + teamOptions(builder.from) + '</select></label>' +
          '<label>Player <select class="field-95" data-b="id">' + options(men.map(function (p) { return [p.id, p.name + ' (' + pos(p) + ', ' + p.ovr + ')']; }), builder.id) + '</select></label>' +
          '<label>To <select class="field-95" data-b="to">' + teamOptions(builder.to, 'Any team') + '</select></label>'
        : '<label>Team <select class="field-95" data-b="team">' + teamOptions(builder.team) + '</select></label>' +
          '<label>Position <select class="field-95" data-b="pos">' + options([['', 'Weakest spot']].concat(SPOTS.map(function (s) { return [s, s]; })), builder.pos) + '</select></label>') +
      '<button class="btn-95 btn-95--default" type="button" data-find-deals>Find trades</button></div><div data-deals aria-live="polite">' + found(lg) + '</div>';
  }
  /* what it found. Trades that don't work any more are left out */
  function found(lg) {
    var r = builder.got;
    if (!r) { return ''; }
    if (r.why) { return '<p class="fa-note office-pad"><span>' + esc(r.why) + '</span></p>'; }
    var list = r.deals.map(function (x) { return { x: x, j: O.judge(lg, x.d) }; });
    var html = list.map(function (y, i) {
      if (!y.j || y.j.stop) { return ''; }
      var g = y.j.trade;
      var fine = y.j.a.says === 'yes' && y.j.b.says === 'yes' && !y.j.broken.length;
      return '<li class="trade"><div class="trade__sides">' + gets(lg, g.a, g.get, g.tp, y.j.a, g.teams) + gets(lg, g.b, g.give, g.gp, y.j.b, g.teams) + '</div>' +
        '<div class="toolbar-95"><button class="btn-95' + (fine ? ' btn-95--default' : '') + '" type="button" data-deal="' + i + '">' + (fine ? 'Make the trade' : 'Force the trade') + '</button><button class="btn-95" type="button" data-change="' + i + '">Change it</button></div></li>';
    }).join('');
    return (r.now ? '<p class="fa-note office-pad" data-year="' + lg.year + '"><span><b>' + esc(team(r.team).name) + ' at ' + r.pos + ':</b> ' + (r.now.map(function (p) { return ui.playerLink(p) + ' ' + p.ovr; }).join(', ') || 'nobody') + '</span></p>' : '') +
      (html ? '<ul class="plain trade-list">' + html + '</ul>' : '<p class="fa-note office-pad"><span>No trade both sides would like.</span></p>');
  }
  function keys(o) { return Object.keys(o).filter(function (k) { return o[k]; }); }
  function drawMachine(lg) {
    var el = document.querySelector('[data-machine]');
    if (!el) { return; }
    var teams = L.teams();
    var names = teams.slice().sort(function (a, b) { return a.full < b.full ? -1 : 1; });
    if (!team(machine.a)) { machine.a = names[0].id; }
    if (!team(machine.b) || machine.b === machine.a) { machine.b = names.filter(function (t) { return t.id !== machine.a; })[0].id; }
    /* whoever left in the meantime isn't in it any more */
    [['a', 'give', 'gp'], ['b', 'get', 'tp']].forEach(function (x) {
      var t = team(machine[x[0]]);
      var mine = O.picksOf(lg, t.id).map(O.pickKey);
      keys(machine[x[1]]).forEach(function (id) { if (!t.roster.some(function (p) { return p.id === id; })) { delete machine[x[1]][id]; } });
      keys(machine[x[2]]).forEach(function (k) { if (mine.indexOf(k) === -1) { delete machine[x[2]][k]; } });
    });
    function side(which, sends, picks) {
      var t = team(machine[which]);
      return '<div class="machine__side"><div class="toolbar-95"><select class="field-95" data-machine-team="' + which + '" aria-label="Team">' + teamOptions(t.id) + '</select></div>' +
        '<ul class="plain well machine__list" data-year="' + lg.year + '">' + t.roster.slice().sort(function (a, b) { return b.ovr - a.ovr; }).map(function (p) {
          var no = !p.contract || !(p.contract.years > 0);
          return '<li><label' + (no ? ' class="is-off"' : '') + '><input type="checkbox" data-in="' + sends + '" value="' + esc(p.id) + '"' + (machine[sends][p.id] ? ' checked' : '') + (no ? ' disabled' : '') + '>' + tier(p.ovr) +
            '<span class="office-tip__who"><b>' + esc(p.name) + '</b><span>' + pos(p) + ', ' + p.age + ' · ' + (no ? 'Free agent' : money(p.contract.aav) + ' × ' + p.contract.years) + '</span></span>' + (O.offLimits(p, t) ? '<span class="machine__lock">OFF LIMITS</span>' : '') + '</label></li>';
        }).join('') + O.picksOf(lg, t.id).map(function (k) {
          var key = O.pickKey(k);
          return '<li><label><input type="checkbox" data-in="' + picks + '" value="' + key + '"' + (machine[picks][key] ? ' checked' : '') + '><span class="trade__pick" aria-hidden="true">' + (k.r === 1 ? '1ST' : '2ND') + '</span><span class="office-tip__who"><b>' + esc(O.pickName(k, teams)) + '</b></span></label></li>';
        }).join('') + '</ul></div>';
    }
    el.innerHTML = '<div class="grid-2 machine">' + side('a', 'give', 'gp') + side('b', 'get', 'tp') + '</div><div data-verdict aria-live="polite"></div>';
    verdict(lg);
  }
  function put() { return { a: machine.a, b: machine.b, give: keys(machine.give), get: keys(machine.get), gp: keys(machine.gp), tp: keys(machine.tp) }; }
  function verdict(lg) {
    var j = O.judge(lg, put());
    var el = document.querySelector('[data-verdict]');
    if (!j) { el.innerHTML = '<p class="fa-note office-pad"><span>Tick who goes where.</span></p>'; return; }
    var g = j.trade;
    var fine = j.a.says === 'yes' && j.b.says === 'yes' && !j.broken.length;
    function pay(t, s) {
      return '<span>' + esc(t.name) + ': <b>' + money(s.out) + '</b> out, <b>' + money(s.in) + '</b> in, ' + (s.room < 0 ? '<b>' + money(-s.room) + '</b> over the cap' : '<b>' + money(s.room) + '</b> of cap room') + ', ' + s.size + ' players</span>';
    }
    el.innerHTML = '<div class="trade__sides">' + gets(lg, g.a, g.get, g.tp, j.a, g.teams) + gets(lg, g.b, g.give, g.gp, j.b, g.teams) + '</div>' +
      '<p class="fa-note office-pad">' + pay(g.a, j.a) + pay(g.b, j.b) + '</p>' +
      (j.stop || j.broken.length ? '<ul class="machine__broken">' + (j.stop ? [j.stop] : j.broken).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
      '<div class="toolbar-95"><button class="btn-95' + (fine ? ' btn-95--default' : '') + '" type="button" data-do="trade"' + (j.stop ? ' disabled' : '') + '>' + (fine || j.stop ? 'Make the trade' : 'Force the trade') + '</button><button class="btn-95" type="button" data-do="clear">Clear</button></div>';
  }

  /* --- teams, log ------------------------------------------------------------------------------------- */

  function teamsPage(lg) {
    var cap = X.salaryCap(lg.year);
    return win('TEAMS.DAT', '<div class="well table-wrap"><table class="table-95 table-95--compact table-95--hover"><thead><tr><th scope="col">TEAM</th><th scope="col" class="num">ROSTER</th><th scope="col" class="num">PAYROLL</th><th scope="col" class="num">CAP ROOM</th><th scope="col">FIRST-ROUND PICKS</th></tr></thead><tbody>' +
      L.teams().slice().sort(function (a, b) { return O.payroll(a) - O.payroll(b); }).map(function (t) {
        var pay = O.payroll(t);
        var firsts = O.picksOf(lg, t.id).filter(function (k) { return k.r === 1; });
        return '<tr><th scope="row">' + teamLink(t, lg.year) + '</th><td class="num">' + t.roster.length + '</td><td class="num">' + money(pay) + '</td><td class="num">' + roomOf(cap - pay) + '</td>' +
          '<td class="nowrap">' + (firsts.map(function (k) { return k.y + (k.o !== t.id ? ' (' + esc(team(k.o).abbr) + ')' : ''); }).join(', ') || '—') + '</td></tr>';
      }).join('') + '</tbody></table></div>', 'Cap ' + money(cap));
  }
  var KINDS = { trade: 'TRADE', edit: 'EDIT', sign: 'SIGNED', cut: 'WAIVED', draft: 'DRAFT', league: 'LEAGUE' };
  function logPage(lg) {
    var html = '';
    if (lg.history.length) {
      html = win('HISTORY.DAT', '<div class="well table-wrap"><table class="table-95 table-95--compact"><thead><tr><th scope="col">SEASON</th><th scope="col">CHAMPION</th><th scope="col">BEAT</th><th scope="col">BEST RECORD</th><th scope="col">TOP SCORER</th></tr></thead><tbody>' + lg.history.slice().reverse().map(function (h) {
        return '<tr data-year="' + h.y + '"><td class="nowrap">' + T.seasonLabel(h.y) + '</td><th scope="row">' + teamLink({ id: h.champ }, h.y, named(h.champ, h.y).full) + '</th><td>' + esc(named(h.other, h.y).abbr) + ', 4-' + (h.games - 4) + '</td>' +
          '<td class="nowrap">' + esc(named(h.best, h.y).abbr) + ' ' + h.w + '-' + h.l + '</td><td>' + (h.top ? ui.playerLink(h.top) + ' ' + h.top.ppg.toFixed(1) : '—') + '</td></tr>';
      }).join('') + '</tbody></table></div>');
    }
    return html + win('LOG.TXT', '<div class="well table-wrap office-list"><table class="table-95 table-95--compact office-log"><tbody>' + (lg.log.slice(-400).reverse().map(function (x) {
      return '<tr><td class="nowrap">' + esc(T.fmt(T.parse(x.d))) + '</td><td><span class="log-chip log-chip--' + x.k + '">' + KINDS[x.k] + '</span></td><td>' + esc(x.x) + '</td></tr>';
    }).join('') || '<tr><td class="muted">Nothing yet.</td></tr>') + '</tbody></table></div>');
  }

  /* --- the top window: where the year is and what comes next ---------------------------------------------- */

  function top(lg) {
    var html = '';
    var end = !EGE.real.draftClass(lg.year + 1).length;
    if (lg.phase === 'season' && !lg.over) {
      html = btn('next', 'Play two weeks', true) + btn('deadline', 'To the trade deadline', false, !!O.tradesClosed(lg) || O.lastCall(lg)) +
        btn('playoffs', 'To the playoffs', false, EGE.season.batches(lg.year)[lg.stretch].postseason) + btn('end', 'Finish the season');
    } else if (lg.phase === 'season') {
      html = btn('offseason', 'Start the offseason', true, end);
    } else if (lg.phase === 'draft') {
      var c = O.clock(lg);
      html = !c ? btn('july', 'Go to July 1', true) : (lg.draft.you ? '' : btn('self', 'Draft it myself', true) + btn('finish', 'Let the front offices draft'));
    } else if (lg.phase === 'resign') {
      html = btn('settle', 'Open free agency', true);
    } else if (lg.phase === 'fa') {
      html = lg.fa.done ? btn('camp', 'Go to camp', true) : btn('day', 'Play a day', true) + btn('days', 'Finish free agency');
    } else {
      html = btn('open', 'Opening night', true);
    }
    var again = [];
    if (L.canRedo('season')) { again.push(btn('redoSeason', 'Redo the season')); }
    if (L.canRedo('summer')) { again.push(btn('redoSummer', 'Redo the offseason')); }
    again.push(btn('reset', 'Start over'));
    var waiting = lg.offers.length ? '<a href="#office/trades">' + lg.offers.length + (lg.offers.length === 1 ? ' trade' : ' trades') + ' waiting on you</a>' : '';
    $('of-steps').innerHTML = STEPS.map(function (s, i) {
      var at = STEPS.map(function (x) { return x[0]; }).indexOf(lg.phase);
      /* the summer steps belong to the next season */
      var on = s[0] === lg.phase;
      return '<li class="' + (on ? 'is-now' : (i > at ? '' : 'is-done')) + '"' + (on ? ' aria-current="step"' : '') + '>' + s[1] + '</li>';
    }).join('');
    $('of-top').innerHTML = '<div class="facts">' + fact('SEASON', T.seasonLabel(lg.year)) + fact('DATE', esc(T.fmt(T.parse(O.when(lg))))) +
      (lg.phase === 'fa' ? fact('DAY', lg.fa.day + ' of ' + O.rules.days) : '') + (lg.phase === 'draft' ? fact('PICKS MADE', lg.draft.picks.length + ' of ' + lg.draft.slots.length) : '') +
      fact('TRADES', waiting || 'None waiting') + '</div><div class="row office-go">' + html + '<span class="ml-auto office-again">' + again.join('') + '</span></div>' +
      '<p class="soft-95 office-msg" id="of-msg" aria-live="polite">' + (L.trouble() ? esc(L.trouble()) : (end && lg.over ? 'That\'s as far as the real players go. Start over for another run.' : '')) + '</p>';
  }

  /* --- the page ----------------------------------------------------------------------------------------------- */

  function door(ctx) {
    var box = $('office');
    if (!EGE.auth.isAdmin()) {
      box.innerHTML = win('LEAGUE_OFFICE.EXE', '<div class="dialog__body"><p style="margin:0">The league office is for admins. ' + (ctx.me ? '' : '<a href="#login/office">Log in</a>') + '</p></div>');
      return;
    }
    box.innerHTML = win('LEAGUE_OFFICE.EXE', '<div class="dialog__body"><div class="dialog__msg">' + EGE.icon('teams', 36) + '<p><b>Test league</b><br>A private copy of the NBA. Play seasons, draft, trade and sign free agents, then start over. Only you can see it.</p></div>' +
      '<div class="row" style="gap:8px"><button class="btn-95 btn-95--default" type="button" data-start>Open the test league</button></div></div>');
    box.querySelector('[data-start]').addEventListener('click', function (e) {
      e.target.disabled = true;
      L.start().then(EGE.shell.refresh).then(function () { EGE.router.go(); }).catch(function (err) { ui.toast('ERROR.EXE', esc(err.message)); });
    });
  }

  EGE.view('office', { title: 'League office', tab: 'office', mount: function (ctx, arg, signal) {
    if (!L.on()) { door(ctx); return; }
    var parts = arg.split('/');
    var tab = TABS.some(function (t) { return t[0] === parts[0]; }) ? parts[0] : '';
    var root = $('office');
    var armed = null;
    var working = false;
    if (tab === 'trades' && team(parts[1])) {
      machine = { a: parts[1], b: machine.b, give: {}, get: {}, gp: {}, tp: {} };
      if (parts[2]) { machine.give[parts[2]] = true; }
      Object.assign(builder, { mode: 'move', from: parts[1], id: parts[2] || '', to: '', team: parts[1], got: null });
    }

    function draw() {
      var lg = L.league();
      if (signal.aborted) { return; }
      armed = null;
      top(lg);
      EGE.shell.testBar();
      var now = STEPS.filter(function (s) { return s[0] === lg.phase; })[0][1];
      $('of-tabs').innerHTML = TABS.map(function (t) {
        return '<a class="tab-95" href="#office' + (t[0] ? '/' + t[0] : '') + '"' + (t[0] === tab ? ' aria-current="page"' : '') + '>' + (t[1] || now) + (t[0] === 'trades' && lg.offers.length ? ' <span class="count-chip">' + lg.offers.length + '</span>' : '') + '</a>';
      }).join('');
      var html = tab === 'trades' ? tradesPage(lg) : tab === 'teams' ? teamsPage(lg) : tab === 'log' ? logPage(lg) :
        { season: season, draft: draft, resign: resign, fa: free, camp: camp }[lg.phase](lg);
      return Promise.resolve(html).then(function (h) {
        if (signal.aborted) { return; }
        $('of-view').innerHTML = h;
        drawBoard(lg);
        drawMarket(lg);
        drawBuilder(lg);
        drawMachine(lg);
      });
    }
    /* do something to the league: the buttons wait, then everything's drawn
       again (the lists keep their place). said: a line under the buttons */
    function run(fn, said, busy) {
      if (working) { return Promise.resolve(); }
      working = true;
      var y = window.scrollY;
      root.querySelectorAll('button, select, input').forEach(function (b) { b.disabled = true; });
      if ($('of-msg')) { $('of-msg').textContent = busy || 'Working…'; }
      /* a moment for the page to show it */
      return new Promise(function (r) { setTimeout(r, 20); }).then(fn).then(function (v) { return { said: typeof said === 'function' ? said(v) : said }; }, function (err) { return { err: err }; })
        .then(function (r) {
          working = false;
          return Promise.resolve(draw()).then(function () {
            if (signal.aborted) { return; }
            window.scrollTo(0, y);
            if (r.err) { ui.toast('ERROR.EXE', esc(r.err.message)); } else if (r.said) { $('of-msg').textContent = r.said; }
          });
        });
    }
    /* a click that throws something away asks for a second one */
    function sure(b, text) {
      if (armed === b) { return true; }
      if (armed) { armed.textContent = armed.getAttribute('data-text'); }
      armed = b;
      b.setAttribute('data-text', b.textContent);
      b.textContent = text;
      return false;
    }
    function play(until) {
      return run(function () {
        return L.play(until, function (st) {
          if (signal.aborted) { return; }
          var b = EGE.season.batches(st.year)[st.published - 1];
          $('of-msg').textContent = 'Played to ' + T.fmt(T.parse(b.end)) + '…';
        });
      }, function (r) {
        var lg = L.league();
        return r.stopped ? 'Stopped at the trade deadline: the front offices have trades for you.' : (lg.over ? '' : 'Played to ' + T.fmt(T.parse(O.when(lg))) + '.');
      }, 'Playing…');
    }
    function each(name) {
      return function () {
        var ids = L.league().offers.map(function (o) { return o.id; });
        return ids.reduce(function (p, id) {
          return p.then(function () {
            var o = L.league().offers.filter(function (x) { return x.id === id; })[0];
            return o ? L.act(name, name === 'trade' ? o : id) : null;
          });
        }, Promise.resolve());
      };
    }

    var DO = {
      next: function () { return play('next'); },
      deadline: function () { return play('deadline'); },
      playoffs: function () { return play('playoffs'); },
      end: function () { return play('end'); },
      offseason: function () { return run(function () { return L.act('openDraft'); }); },
      self: function () { return run(function () { return L.act('takeOver'); }); },
      advise: function () { return run(function () { return L.act('pick'); }); },
      skip: function () {
        if (!room) { ui.toast('DRAFT.EXE', 'Pick the team to stop at first.'); return null; }
        return run(function () { return L.act('pickOn', room); });
      },
      finish: function () { return run(function () { return L.act('pickOn', null); }); },
      unpick: function () { return run(function () { return L.act('unpick'); }); },
      july: function () { return run(function () { return L.act('july'); }); },
      settle: function () { return run(function () { return L.act('settle'); }); },
      day: function () { return run(function () { return L.act('day'); }, function () { return L.league().fa.signed.length + ' signed.'; }); },
      days: function () { return run(function () { return L.act('days'); }); },
      camp: function () { return run(function () { return L.act('toCamp'); }); },
      open: function () { return run(function () { return L.act('open'); }); },
      look: function () { return run(function () { return L.act('propose', 3); }, function (n) { return n ? '' : 'Nobody has a deal they both like right now.'; }, 'They\'re on the phone…'); },
      approveAll: function () { return run(each('trade')); },
      refuseAll: function () { return run(each('refuse')); },
      trade: function () { return run(function () { return L.act('trade', put()); }, function (text) { machine.give = {}; machine.get = {}; machine.gp = {}; machine.tp = {}; return text; }); },
      clear: function () { machine.give = {}; machine.get = {}; machine.gp = {}; machine.tp = {}; drawMachine(L.league()); },
      redoSeason: function (b) { return sure(b, 'Click again: this season is thrown away') && run(function () { return L.redo('season'); }); },
      redoSummer: function (b) { return sure(b, 'Click again: everything since the season ended is thrown away') && run(function () { return L.redo('summer'); }); },
      reset: function (b) { return sure(b, 'Click again: the whole run is thrown away') && run(function () { return L.reset(); }).then(function () { location.hash = '#office'; }); }
    };

    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || b.disabled) { return; }
      var a = function (name) { return b.getAttribute('data-' + name); };
      if (a('do')) { DO[a('do')](b); return; }
      if (a('pick')) { run(function () { return L.act('pick', a('pick')); }); return; }
      if (a('approve')) {
        var o = L.league().offers.filter(function (x) { return x.id === Number(a('approve')); })[0];
        run(function () { return L.act('trade', o); }, function (text) { return text; });
        return;
      }
      if (a('refuse')) { run(function () { return L.act('refuse', Number(a('refuse'))); }); return; }
      if (a('mode')) { builder.mode = a('mode'); builder.got = null; drawBuilder(L.league()); root.querySelector('[data-mode="' + builder.mode + '"]').focus({ preventScroll: true }); return; }
      if (b.hasAttribute('data-find-deals')) {
        b.disabled = true;
        root.querySelector('[data-deals]').innerHTML = '<p class="fa-note office-pad"><span>They\'re on the phone…</span></p>';
        setTimeout(function () {
          if (signal.aborted) { return; }
          var lg = L.league();
          try {
            var r = builder.mode === 'move' ? O.shop(lg, { id: builder.id, to: builder.to || null }) : O.gap(lg, { team: builder.team, pos: builder.pos || null });
            builder.got = { why: r.why, deals: r.deals, now: r.now, pos: r.pos, team: builder.team };
          } catch (err) { builder.got = null; ui.toast('ERROR.EXE', esc(err.message)); }
          drawBuilder(lg);
          root.querySelector('[data-find-deals]').focus({ preventScroll: true });
        }, 20);
        return;
      }
      if (a('deal')) {
        var deal = builder.got.deals[Number(a('deal'))].d;
        run(function () { return L.act('trade', deal); }, function (text) { builder.got = null; return text; });
        return;
      }
      if (a('change')) {
        var d = builder.got.deals[Number(a('change'))].d;
        var ticked = function (list) { var o = {}; list.forEach(function (k) { o[k] = true; }); return o; };
        machine = { a: d.a, b: d.b, give: ticked(d.give), get: ticked(d.get), gp: ticked(d.gp), tp: ticked(d.tp) };
        drawMachine(L.league());
        root.querySelector('[data-machine]').closest('.window').scrollIntoView({ block: 'start' });
        return;
      }
      if (a('keep')) { run(function () { return L.act('decide', a('keep'), a('yes') === '1'); }); return; }
      if (a('offers')) { offers(L.league(), a('offers'), run); return; }
      if (a('sort')) {
        var on = b.closest('[data-board]') ? board : market;
        var key = a('sort');
        sortBy(on, key);
        (on === board ? drawBoard : drawMarket)(L.league());
        document.querySelector('#of-view [data-sort="' + key + '"]').focus({ preventScroll: true });
      }
    }, { signal: signal });
    root.addEventListener('change', function (e) {
      var el = e.target;
      if (el.hasAttribute('data-pos')) {
        if (document.querySelector('[data-board]')) { board.pos = el.value; drawBoard(L.league()); } else { market.pos = el.value; drawMarket(L.league()); }
      } else if (el.hasAttribute('data-b')) {
        builder[el.getAttribute('data-b')] = el.value;
        builder.got = null;
        drawBuilder(L.league());
        root.querySelector('[data-b="' + el.getAttribute('data-b') + '"]').focus({ preventScroll: true });
      } else if (el.hasAttribute('data-room')) {
        room = el.value;
      } else if (el.hasAttribute('data-staying')) {
        staying.team = el.value;
        draw();
      } else if (el.hasAttribute('data-cut')) {
        run(function () { return L.act('setCut', el.getAttribute('data-cut'), Number(el.getAttribute('data-i')), el.value); });
      } else if (el.hasAttribute('data-machine-team')) {
        var w = el.getAttribute('data-machine-team');
        var other = w === 'a' ? 'b' : 'a';
        if (machine[other] === el.value) { machine[other] = machine[w]; var g = machine.give; var k = machine.gp; machine.give = machine.get; machine.get = g; machine.gp = machine.tp; machine.tp = k; } else { machine[w === 'a' ? 'give' : 'get'] = {}; machine[w === 'a' ? 'gp' : 'tp'] = {}; }
        machine[w] = el.value;
        drawMachine(L.league());
      } else if (el.hasAttribute('data-in')) {
        machine[el.getAttribute('data-in')][el.value] = el.checked;
        verdict(L.league());
      }
    }, { signal: signal });
    root.addEventListener('input', function (e) {
      if (e.target.hasAttribute('data-find')) { market.find = e.target.value; drawMarket(L.league()); }
    }, { signal: signal });
    draw();
  } });
}());
