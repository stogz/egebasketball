/* ==========================================================================
   EGE '99: Player Dashboard, Stats. #me
   Your averages this season and your last few games, then your career, a
   season a row: per game, and in totals. Both sort by any column and have a
   switch for the regular season or the playoffs. Somebody else's is the same.

   DEMO for now: with js/demo-stats.js on the page every number is a made-up
   one from there. Without it they're the games that were really played
   (EGE.data.getPlayer and getSeasons).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var data = EGE.data;
  var esc = EGE.ui.esc;

  /* { stats: this season's averages, games: the ones played, oldest first,
     seasons: EGE.data.getSeasons()'s } */
  function load(id) {
    if (EGE.demoStats) { return Promise.resolve(EGE.demoStats(id)); }
    return Promise.all([data.getPlayer(id), data.getSeasons(id)]).then(function (r) {
      return { stats: r[0].stats, games: r[0].schedule.filter(function (g) { return g.played && g.box && g.result !== '—'; }), seasons: r[1] };
    });
  }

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
        var tries = 2 * (b.fga + .44 * b.fta);
        return '<tr><th scope="row">' + (g.home ? 'vs ' : '@ ') + esc(g.opp) + '<span class="rows__sub"><span class="' + (g.result === 'W' ? 'won' : 'lost') + '">' + g.result + '</span> ' + g.score + '</span></th>' +
          '<td>' + b.pts + '</td><td>' + (b.oreb + b.dreb) + '</td><td>' + b.ast + '</td><td>' + (tries ? (b.pts / tries * 100).toFixed(1) : '–') + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  /* --- the career: two sheets ------------------------------------------------ */

  /* a column: its label, what it stands for, the number out of a season's
     totals (t: EGE.data.tally()'s) and how that's written. The first three
     have words from the season itself (s) in them */
  function tenth(n) { return n.toFixed(1); }
  function whole(n) { return Math.round(n).toLocaleString('en-US'); }
  function signed(n) { return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(1); }
  function per(key) { return function (t) { return t[key] == null ? null : t[key] / t.gp; }; }
  function sum(key) { return function (t) { return t[key]; }; }
  function pct(made, tried) { return function (t) { return t[tried] ? t[made] / t[tried] * 100 : null; }; }
  function minutes(t) { return t.sec / 60; }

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

  /* every season's totals together. Something a season doesn't have (null)
     can't be added up */
  function together(list) {
    var out = {};
    list.filter(function (t) { return t && t.gp; }).forEach(function (t, i) {
      Object.keys(t).forEach(function (k) { out[k] = i && out[k] == null || t[k] == null ? null : (out[k] || 0) + t[k]; });
    });
    return out;
  }

  /* kind: 'reg' or 'po'. by: the column it's sorted by, down: most first */
  function sheet(cols, seasons, kind, by, down) {
    /* a season with no playoffs isn't in them, but this one is up before its first game */
    var rows = seasons.filter(function (s) { return kind === 'reg' || s.po; });
    var number = function (col, t) { return t && t.gp ? col.n(t) : null; };
    var value = function (col, s) { return col.of ? col.of(s) : number(col, s[kind]); };
    var cell = function (col, n) { return n == null ? '–' : col.as ? col.as(n) : esc(String(n)); };
    var at = cols[by];
    rows.sort(function (a, b) {
      var x = value(at, a);
      var y = value(at, b);
      if (x === y) { return a.year - b.year; }
      if (x == null || y == null) { return x == null ? 1 : -1; }      /* nothing to compare: last, either way */
      return (x < y ? 1 : -1) * (down ? 1 : -1) * (at.words ? -1 : 1);      /* words go from A to Z first */
    });
    var look = function (col, i) { return [col.words ? 'is-words' : '', i === by ? 'is-by' : ''].join(' ').trim(); };
    var td = function (col, i, inside, title) {
      var tag = i ? 'td' : 'th scope="row"';
      return '<' + tag + ' class="' + look(col, i) + '"' + (title ? ' title="' + esc(title) + '"' : '') + '>' + inside + '</' + (i ? 'td' : 'th') + '>';
    };
    var all = together(rows.map(function (s) { return s[kind]; }));
    return '<thead><tr>' + cols.map(function (col, i) {
      return '<th scope="col" class="' + look(col, i) + '"' + (i === by ? ' aria-sort="' + (down === !col.words ? 'descending' : 'ascending') + '"' : '') + '>' +
        '<button type="button" data-by="' + i + '"' + (col.name ? ' title="' + col.name + '"' : '') + '>' + col.label + '</button></th>';
    }).join('') + '</tr></thead><tbody>' + (rows.length ? rows.map(function (s) {
      return '<tr>' + cols.map(function (col, i) { return td(col, i, col.text ? col.text(s) : cell(col, value(col, s)), col.full && col.full(s)); }).join('') + '</tr>';
    }).join('') : '<tr><td class="sheet__none" colspan="' + cols.length + '"><span>No playoff games yet.</span></td></tr>') + '</tbody>' +
      (rows.length ? '<tfoot><tr>' + cols.map(function (col, i) { return td(col, i, i ? (col.n ? cell(col, number(col, all)) : '') : 'Career'); }).join('') + '</tr></tfoot>' : '');
  }

  function sheetWidget(key, title, color) {
    return '<section class="widget" data-widget="me-' + key + '" data-icon="stats" data-color="' + color + '" data-title="' + title + '" data-sheet="' + key + '">' +
      '<div class="switch slide--inpage" data-head role="group" aria-label="' + title + ': which games">' +
      '<button class="slide__tab" type="button" data-kind="reg" aria-label="Regular season">Regular</button><button class="slide__tab" type="button" data-kind="po">Playoffs</button></div>' +
      '<div class="sheet" role="region" tabindex="0" aria-label="' + title + ', a season a row"><table></table></div></section>';
  }
  function runSheet(widget, seasons) {
    var cols = SHEETS[widget.getAttribute('data-sheet')];
    var table = widget.querySelector('table');
    var bar = widget.querySelector('.switch');
    var kind = 'reg';
    var by = 0;              /* as they were played, until you pick a column */
    var down = false;
    function draw() { table.innerHTML = sheet(cols, seasons, kind, by, down); }
    var slider = EGE.slide(bar, function (button) {
      kind = button.getAttribute('data-kind');
      slider.mark(button);
      draw();
    });
    slider.mark(bar.querySelector('button'));
    table.addEventListener('click', function (e) {
      var button = e.target.closest('[data-by]');
      if (!button) { return; }
      var i = Number(button.getAttribute('data-by'));
      down = i === by ? !down : true;      /* most first, then the other way around */
      by = i;
      draw();
      table.querySelector('[data-by="' + i + '"]').focus({ preventScroll: true });
    });
    draw();
  }

  EGE.dashboard.stats = function (box, id, mine, signal) {
    box.innerHTML = '<div class="pair pair--even">' +
      '<section class="widget" data-widget="me-averages" data-icon="stats" data-color="cyan" data-title="Season averages"><div data-averages></div></section>' +
      '<section class="widget" data-widget="me-latest" data-icon="hot-streak" data-color="orange" data-title="Latest performances"></section></div>' +
      sheetWidget('per', 'Per game', 'blue') + sheetWidget('totals', 'Totals', 'purple') +
      (EGE.demoStats ? '<p class="note">Demo numbers on this page for now.</p>' : '');
    EGE.widgets.build(box);
    load(id).then(function (got) {
      if (signal.aborted) { return; }
      box.querySelector('[data-averages]').innerHTML = averages(got.stats, mine);
      box.querySelector('[data-widget="me-latest"] .widget__body').innerHTML = latest(got.games);
      box.querySelectorAll('[data-sheet]').forEach(function (w) { runSheet(w, got.seasons); });
    });
  };
}());
