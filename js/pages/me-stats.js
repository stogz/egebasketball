/* ==========================================================================
   EGE '99: Player Dashboard, Stats. #me
   Your averages this season and your last few games, then your career, a
   season a row: per game, and in totals, with a switch for the regular season
   or the playoffs. Under them the game log: every game of the season you pick,
   the ones you missed too, the playoffs last. All three sort by any column.
   Somebody else's page is the same.

   DEMO for now: with js/demo-stats.js on the page every number is a made-up
   one from there. Without it they're the games that were really played
   (EGE.data.getPlayer, getSeasons and getGameLog).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var data = EGE.data;
  var T = EGE.timeline;
  var esc = EGE.ui.esc;

  /* { stats: this season's averages, games: the ones played, oldest first,
     seasons: EGE.data.getSeasons()'s } */
  function load(id) {
    if (EGE.demoStats) { return Promise.resolve(EGE.demoStats(id)); }
    return Promise.all([data.getPlayer(id), data.getSeasons(id)]).then(function (r) {
      return { stats: r[0].stats, games: r[0].schedule.filter(function (g) { return g.played && g.box && g.result !== '—'; }), seasons: r[1] };
    });
  }

  /* every game of a season: EGE.data.getGameLog()'s */
  function gamesOf(id, season) { return season.log ? Promise.resolve(season.log) : data.getGameLog(id, season.year); }

  /* --- this season ----------------------------------------------------------- */

  var AVERAGES = [['pts', 'PPG'], ['reb', 'RPG'], ['ast', 'APG'], ['stl', 'SPG'], ['blk', 'BPG'], ['min', 'MIN'], ['fg', 'FG%'], ['tp', '3P%']];

  function averages(s, mine) {
    if (!s.gp) { return '<p class="empty">No games yet.' + (mine ? ' Your averages start with your first one.' : '') + '</p>'; }
    return '<dl class="tiles">' + AVERAGES.map(function (a) {
      var n = s[a[0]];
      return '<div><dt>' + a[1] + '</dt><dd>' + (n == null ? '–' : n.toFixed(1)) + '</dd></div>';
    }).join('') + '</dl><p class="note">' + s.gp + (s.gp === 1 ? ' game' : ' games') + ' played</p>';
  }

  /* the last three, or all of the last week's if there were more. Newest first */
  function latest(games) {
    if (!games.length) { return '<p class="empty">No games yet.</p>'; }
    var week = games[games.length - 1].week;
    var n = Math.max(3, games.filter(function (g) { return g.week === week; }).length);
    return '<table class="stats"><thead><tr><th scope="col">Game</th><th scope="col">PTS</th><th scope="col">REB</th><th scope="col">AST</th><th scope="col" title="True shooting percentage">TS%</th></tr></thead><tbody>' +
      games.slice(-n).reverse().map(function (g) {
        var b = g.box;
        return '<tr><th scope="row">' + (g.home ? 'vs ' : '@ ') + esc(g.opp) + '<span class="rows__sub"><span class="' + (g.result === 'W' ? 'won' : 'lost') + '">' + g.result + '</span> ' + g.score + '</span></th>' +
          '<td>' + b.pts + '</td><td>' + (b.oreb + b.dreb) + '</td><td>' + b.ast + '</td><td>' + (trueShooting(b) == null ? '–' : trueShooting(b).toFixed(1)) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  /* --- the sheets' columns --------------------------------------------------- */

  /* a column: its label, what it stands for (name), the number out of a row's
     totals (n; t: EGE.data.tally()'s, of a season or of one game) and how
     that's written (as; along the bottom too, unless it has a foot). The
     first few have words from the season or game itself (of, text; s), or the
     day it was (when) */
  function tenth(n) { return n.toFixed(1); }
  function whole(n) { return Math.round(n).toLocaleString('en-US'); }
  function signed(n) { return sign(n) + Math.abs(n).toFixed(1); }
  function sign(n) { return n > 0 ? '+' : n < 0 ? '−' : ''; }
  function per(key) { return function (t) { return t[key] == null ? null : t[key] / t.gp; }; }
  function sum(key) { return function (t) { return t[key]; }; }
  function pct(made, tried) { return function (t) { return t[tried] ? t[made] / t[tried] * 100 : null; }; }
  function minutes(t) { return t.sec / 60; }
  function trueShooting(t) { var tries = 2 * (t.fga + .44 * t.fta); return tries ? t.pts / tries * 100 : null; }
  /* a game in one number, the way the NBA's own and Yahoo's fantasy leagues
     count it */
  function hoop(t) { return (t.pts + 1.2 * t.reb + 1.5 * t.ast + 3 * t.stl + 3 * t.blk - t.tov) / t.gp; }

  var WHO = [
    { label: 'Season', of: function (s) { return s.year; }, text: function (s) { return s.season; } },
    { label: 'Age', of: function (s) { return s.age; } },
    { label: 'Team', of: function (s) { return s.team; }, words: true, full: function (s) { return s.teamName; } }
  ];
  var SHEETS = {
    per: WHO.concat([
      { label: 'PPG', name: 'Points per game', n: per('pts'), as: tenth },
      { label: 'RPG', name: 'Rebounds per game', n: per('reb'), as: tenth },
      { label: 'APG', name: 'Assists per game', n: per('ast'), as: tenth },
      { label: 'SPG', name: 'Steals per game', n: per('stl'), as: tenth },
      { label: 'BPG', name: 'Blocks per game', n: per('blk'), as: tenth },
      { label: 'TPG', name: 'Turnovers per game', n: per('tov'), as: tenth },
      { label: 'FG%', name: 'Field goal percentage', n: pct('fgm', 'fga'), as: tenth },
      { label: '3P%', name: 'Three-point percentage', n: pct('tpm', 'tpa'), as: tenth },
      { label: 'FT%', name: 'Free throw percentage', n: pct('ftm', 'fta'), as: tenth },
      { label: '3PA', name: 'Three-pointers attempted per game', n: per('tpa'), as: tenth },
      { label: 'GS', name: 'Games started', n: sum('gs'), as: whole },
      { label: 'GP', name: 'Games played', n: sum('gp'), as: whole },
      { label: 'MPG', name: 'Minutes per game', n: function (t) { return minutes(t) / t.gp; }, as: tenth },
      { label: '+/-', name: 'Plus minus per game', n: per('pm'), as: signed }
    ]),
    totals: WHO.concat([
      { label: 'Pos', name: 'Position', of: function (s) { return s.pos; }, words: true },
      { label: 'PTS', name: 'Points', n: sum('pts'), as: whole },
      { label: 'REB', name: 'Rebounds', n: sum('reb'), as: whole },
      { label: 'AST', name: 'Assists', n: sum('ast'), as: whole },
      { label: 'STL', name: 'Steals', n: sum('stl'), as: whole },
      { label: 'BLK', name: 'Blocks', n: sum('blk'), as: whole },
      { label: 'TOV', name: 'Turnovers', n: sum('tov'), as: whole },
      { label: 'FGM', name: 'Field goals made', n: sum('fgm'), as: whole },
      { label: 'FGA', name: 'Field goals attempted', n: sum('fga'), as: whole },
      { label: '3PM', name: 'Three-pointers made', n: sum('tpm'), as: whole },
      { label: '3PA', name: 'Three-pointers attempted', n: sum('tpa'), as: whole },
      { label: 'FTM', name: 'Free throws made', n: sum('ftm'), as: whole },
      { label: 'FTA', name: 'Free throws attempted', n: sum('fta'), as: whole },
      { label: 'MIN', name: 'Minutes', n: minutes, as: whole },
      { label: 'GS', name: 'Games started', n: sum('gs'), as: whole },
      { label: 'GP', name: 'Games played', n: sum('gp'), as: whole },
      { label: 'DD', name: 'Double-doubles', n: sum('dd'), as: whole },
      { label: 'TD', name: 'Triple-doubles', n: sum('td'), as: whole }
    ])
  };

  /* the game log. Its shooting is either what went up and in or percentages */
  function each(label, name, key) { return { label: label, name: name, n: per(key), as: whole, foot: tenth }; }
  var GAME = [
    { label: 'Date', of: function (g) { return g.date; }, when: true, text: function (g) { return T.fmt(T.parse(g.date), false); } },
    { label: 'Opp', name: 'Opponent', of: function (g) { return g.opp; }, words: true, full: function (g) { return g.oppName; }, text: function (g) { return '<span class="sheet__at">' + (g.home ? 'vs' : '@') + '</span> ' + esc(g.opp); } },
    { label: 'Score', name: 'Won or lost, and by how much', of: function (g) { return g.us - g.them; }, left: true, text: function (g) { return '<span class="' + (g.won ? 'won">W' : 'lost">L') + '</span> ' + g.us + '–' + g.them; } },
    { label: 'GS', name: 'Started', n: sum('gs'), as: whole },
    { label: 'MIN', name: 'Minutes', n: function (t) { return minutes(t) / t.gp; }, as: whole, foot: tenth },
    each('PTS', 'Points', 'pts'), each('REB', 'Rebounds', 'reb'), each('AST', 'Assists', 'ast'), each('STL', 'Steals', 'stl'), each('BLK', 'Blocks', 'blk'), each('TOV', 'Turnovers', 'tov')
  ];
  var SHOTS = [each('FGM', 'Field goals made', 'fgm'), each('FGA', 'Field goals attempted', 'fga'), each('3PM', 'Three-pointers made', 'tpm'), each('3PA', 'Three-pointers attempted', 'tpa'),
    each('FTM', 'Free throws made', 'ftm'), each('FTA', 'Free throws attempted', 'fta')];
  var PERCENTS = SHEETS.per.filter(function (col) { return /%$/.test(col.label); }).concat({ label: 'TS%', name: 'True shooting percentage', n: trueShooting, as: tenth });
  var GAME_END = [
    { label: '+/-', name: 'Plus minus', n: per('pm'), as: function (n) { return sign(n) + Math.abs(n); }, foot: signed },
    { label: 'DD', name: 'Double-double', n: sum('dd'), as: whole },
    { label: 'TD', name: 'Triple-double', n: sum('td'), as: whole },
    /* the better the game, the hotter the colour */
    { label: 'Hoop', name: 'Hoop score: points, 1.2 a rebound, 1.5 an assist, 3 a steal or block, minus turnovers', n: hoop, foot: tenth,
      as: function (n) { return '<span class="hoop"' + (n < 20 ? '' : ' data-color="' + (n < 35 ? 'blue' : n < 50 ? 'purple' : 'orange') + '"') + '>' + n.toFixed(1) + '</span>'; } }
  ];

  /* --- a sheet that sorts ---------------------------------------------------- */

  /* every season's totals together. Something a season doesn't have (null)
     can't be added up */
  function together(list) {
    var out = {};
    list.filter(function (t) { return t && t.gp; }).forEach(function (t, i) {
      Object.keys(t).forEach(function (k) { out[k] = i && out[k] == null || t[k] == null ? null : (out[k] || 0) + t[k]; });
    });
    return out;
  }

  /* parts: one after the other, each sorted by itself: { rows, title: over
     them (not over the first), end: what its row along the bottom is called }.
     rows: { s: the season or the game, t: its totals, say: words in place of
     its numbers }. by: the column it's sorted by, down: most first. none: what
     it says without any rows */
  function sheet(cols, parts, by, down, none) {
    var number = function (col, t) { return t && t.gp ? col.n(t) : null; };
    var value = function (col, r) { return col.of ? col.of(r.s) : number(col, r.t); };
    var cell = function (col, n, as) { return n == null ? '–' : as ? as(n) : esc(String(n)); };
    var at = cols[by];
    var compare = function (a, b) {
      var x = value(at, a);
      var y = value(at, b);
      if (x === y) { return 0; }
      if (x == null || y == null) { return x == null ? 1 : -1; }      /* nothing to compare: last, either way */
      return (x < y ? 1 : -1) * (down ? 1 : -1) * (at.words ? -1 : 1);      /* words go from A to Z first */
    };
    var words = cols.filter(function (col) { return col.of; }).length;
    var look = function (col, i) { return [col.words || col.left ? 'is-words' : '', i === by ? 'is-by' : ''].join(' ').trim(); };
    var td = function (col, i, inside, title) {
      var tag = i ? 'td' : 'th scope="row"';
      return '<' + tag + ' class="' + look(col, i) + '"' + (title ? ' title="' + esc(title) + '"' : '') + '>' + inside + '</' + (i ? 'td' : 'th') + '>';
    };
    var row = function (r) {
      return '<tr>' + (r.say ? cols.slice(0, words) : cols).map(function (col, i) { return td(col, i, col.text ? col.text(r.s) : cell(col, value(col, r), col.as), col.full && col.full(r.s)); }).join('') +
        (r.say ? '<td class="sheet__out" colspan="' + (cols.length - words) + '"><span>' + esc(r.say) + '</span></td>' : '') + '</tr>';
    };
    var foot = function (part) {
      var all = together(part.rows.map(function (r) { return r.t; }));
      return all.gp ? '<tr>' + cols.map(function (col, i) { return td(col, i, i ? (col.n ? cell(col, number(col, all), col.foot || col.as) : '') : part.end); }).join('') + '</tr>' : '';
    };
    parts = parts.filter(function (part) { return part.rows.length; });
    var order = at.when && down ? parts.slice().reverse() : parts;      /* the last game first: the last part too */
    var feet = parts.map(foot).join('');
    return '<thead><tr>' + cols.map(function (col, i) {
      return '<th scope="col" class="' + look(col, i) + '"' + (i === by ? ' aria-sort="' + (down === !col.words ? 'descending' : 'ascending') + '"' : '') + '>' +
        '<button type="button" data-by="' + i + '"' + (col.name ? ' title="' + col.name + '"' : '') + '>' + col.label + '</button></th>';
    }).join('') + '</tr></thead><tbody>' + (order.map(function (part, i) {
      return (i ? '<tr><th class="sheet__part" scope="rowgroup" colspan="' + cols.length + '"><span>' + part.title + '</span></th></tr>' : '') + part.rows.slice().sort(compare).map(row).join('');
    }).join('') || '<tr><td class="sheet__none" colspan="' + cols.length + '"><span>' + none + '</span></td></tr>') + '</tbody>' + (feet && '<tfoot>' + feet + '</tfoot>');
  }

  var KINDS = '<button class="slide__tab" type="button" data-kind="reg" aria-label="Regular season">Regular</button><button class="slide__tab" type="button" data-kind="po">Playoffs</button>';
  /* top: what's over the table. Without one there's the switch in the header */
  function sheetWidget(key, icon, title, color, rows, top) {
    return '<section class="widget" data-widget="me-' + key + '" data-icon="' + icon + '" data-color="' + color + '" data-title="' + title + '" data-sheet="' + key + '">' +
      (top || '<div class="switch slide--inpage" data-head role="group" aria-label="' + title + ': which games">' + KINDS + '</div>') + '<div class="sheet" role="region" tabindex="0" aria-label="' + title + ', ' + rows + ' a row"><table></table></div></section>';
  }
  /* get(kind): { cols, parts, none } for sheet(), kind 'reg' or 'po' where
     there's a switch. In the order they were played until you pick a column.
     Gives back what draws it again */
  function runSheet(widget, get) {
    var table = widget.querySelector('table');
    var bar = widget.querySelector('.switch');
    var kind = 'reg';
    var by = null;           /* the label of the column it's sorted by. null, or not there any more: the first */
    var down = false;
    function draw() {
      var got = get(kind);
      var at = got.cols.map(function (col) { return col.label; }).indexOf(by);
      if (at < 0) { at = 0; by = got.cols[0].label; down = false; }
      table.innerHTML = sheet(got.cols, got.parts, at, down, got.none);
    }
    if (bar) {
      var slider = EGE.slide(bar, function (button) {
        kind = button.getAttribute('data-kind');
        slider.mark(button);
        draw();
      });
      slider.mark(bar.querySelector('button'));
    }
    table.addEventListener('click', function (e) {
      var button = e.target.closest('[data-by]');
      if (!button) { return; }
      down = button.textContent === by ? !down : true;      /* most first, then the other way around */
      by = button.textContent;
      draw();
      table.querySelector('[data-by="' + button.getAttribute('data-by') + '"]').focus({ preventScroll: true });
    });
    draw();
    return draw;
  }

  /* --- the career ------------------------------------------------------------ */

  function runCareer(widget, seasons) {
    var cols = SHEETS[widget.getAttribute('data-sheet')];
    runSheet(widget, function (kind) {
      /* a season with no playoffs isn't in them, but this one is up before its first game */
      var rows = seasons.filter(function (s) { return kind === 'reg' || s.po; });
      return { cols: cols, parts: [{ rows: rows.map(function (s) { return { s: s, t: s[kind] }; }), end: 'Career' }], none: 'No playoff games yet.' };
    });
  }

  /* --- the game log ---------------------------------------------------------- */

  var SHOTS_KEY = 'ege.log.shots';      /* the browser remembers which shooting you like: '1' for field goal data */
  function step(by, label) { return '<button class="log__step" type="button" data-step="' + by + '" aria-label="' + label + '">' + EGE.icon('back', 24) + '</button>'; }
  var LOG_BAR = '<div class="log"><div class="log__season">' + step(-1, 'The season before') + '<select aria-label="Season"></select>' + step(1, 'The season after') + '</div>' +
    '<button class="onoff" type="button" role="switch"><span class="onoff__label">Field&nbsp;goal data</span><span class="onoff__box"></span></button></div>';

  function runLog(widget, id, seasons, signal) {
    var pick = widget.querySelector('select');
    var steps = widget.querySelectorAll('[data-step]');
    var onoff = widget.querySelector('.onoff');
    var scroll = widget.querySelector('.sheet');
    var games = [];
    var season = seasons[seasons.length - 1];
    var shots = false;
    try { shots = window.localStorage.getItem(SHOTS_KEY) === '1'; } catch (e) { /* percentages */ }

    var draw = runSheet(widget, function () {
      var rows = function (po) {
        return games.filter(function (g) { return g.po === po; }).map(function (g) {
          var t = data.tally([g.box]);
          return { s: g, t: t, say: t.gp ? '' : g.out ? 'Out: ' + g.out.toLowerCase() : 'Didn’t play' };
        });
      };
      var playoffs = rows(true);
      return {
        cols: GAME.concat(shots ? SHOTS : PERCENTS, GAME_END),
        parts: [{ rows: rows(false), title: 'Regular season', end: playoffs.length ? 'Regular' : 'Average' }, { rows: playoffs, title: 'Playoffs', end: 'Playoffs' }],
        none: 'No games yet in ' + season.season + '.'
      };
    });
    function open(i) {
      season = seasons[i];
      pick.value = String(i);
      steps[0].disabled = i === 0;
      steps[1].disabled = i === seasons.length - 1;
      var mine = season;
      gamesOf(id, season).then(function (got) {
        if (signal.aborted || mine !== season) { return; }
        games = got;
        scroll.scrollTop = 0;
        draw();
      });
    }
    function mark() { onoff.setAttribute('aria-checked', String(shots)); }

    pick.innerHTML = seasons.map(function (s, i) { return '<option value="' + i + '">' + s.season + ' ' + esc(s.team) + '</option>'; }).reverse().join('');
    pick.addEventListener('change', function () { open(Number(pick.value)); });
    steps.forEach(function (b) { b.addEventListener('click', function () { open(Number(pick.value) + Number(b.getAttribute('data-step'))); }); });
    onoff.addEventListener('click', function () {
      shots = !shots;
      try { window.localStorage.setItem(SHOTS_KEY, shots ? '1' : '0'); } catch (e) { /* this visit only */ }
      mark();
      draw();
    });
    mark();
    open(seasons.length - 1);
  }

  EGE.dashboard.stats = function (box, id, mine, signal) {
    box.innerHTML = '<div class="pair pair--even">' +
      '<section class="widget" data-widget="me-averages" data-icon="stats" data-color="cyan" data-title="Season averages"><div data-averages></div></section>' +
      '<section class="widget" data-widget="me-latest" data-icon="hot-streak" data-color="orange" data-title="Latest performances"></section></div>' +
      sheetWidget('per', 'stats', 'Per game', 'blue', 'a season') + sheetWidget('totals', 'stats', 'Totals', 'purple', 'a season') +
      sheetWidget('log', 'schedule', 'Game log', 'pink', 'a game', LOG_BAR) +
      (EGE.demoStats ? '<p class="note">Demo numbers on this page for now.</p>' : '');
    EGE.widgets.build(box);
    load(id).then(function (got) {
      if (signal.aborted) { return; }
      box.querySelector('[data-averages]').innerHTML = averages(got.stats, mine);
      box.querySelector('[data-widget="me-latest"] .widget__body').innerHTML = latest(got.games);
      ['per', 'totals'].forEach(function (key) { runCareer(box.querySelector('[data-sheet="' + key + '"]'), got.seasons); });
      runLog(box.querySelector('[data-sheet="log"]'), id, got.seasons, signal);
    });
  };
}());
