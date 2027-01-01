/* ==========================================================================
   EGE '99: Player Dashboard, Home. #me
   How this season goes, at a glance: your averages, your last few games and
   the schedule on a calendar (js/pages/me-schedule.js). Somebody else's page
   is the same, without his boosters. The tables are on Stats
   (js/pages/me-stats.js).

   DEMO for now: with js/demo-stats.js on the page every number is a made-up
   one from there. Without it they're the games that were really played
   (EGE.data.getPlayer and getSchedule).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var data = EGE.data;
  var esc = EGE.ui.esc;

  /* { stats: this season's averages, games: the ones played, oldest first } */
  function load(id) {
    if (EGE.demoStats) { return Promise.resolve(EGE.demoStats(id)); }
    return data.getPlayer(id).then(function (p) {
      return { stats: p.stats, games: p.schedule.filter(function (g) { return g.played && g.box && g.result !== '—'; }) };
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
        return '<tr><th scope="row">' + (g.home ? 'vs ' : '@ ') + esc(g.opp) + '<span class="rows__sub"><span class="' + (g.result === 'W' ? 'won' : 'lost') + '">' + g.result + '</span> ' + g.score + '</span></th>' +
          '<td>' + b.pts + '</td><td>' + (b.oreb + b.dreb) + '</td><td>' + b.ast + '</td><td>' + (data.trueShooting(b) == null ? '–' : data.trueShooting(b).toFixed(1)) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  /* --- the calendar ---------------------------------------------------------- */

  /* what it asks for (js/pages/me-schedule.js). Nobody sees somebody
     else's boosters, nor the streaks he has going in games to come */
  function scheduleOf(id, mine, demo) {
    return function () {
      return (demo ? Promise.resolve(demo.schedule()) : data.getSchedule(id)).then(function (s) {
        if (!mine) {
          return { today: s.today, games: s.games.map(function (g) { return Object.assign({}, g, { booster: null, streaks: g.played ? g.streaks : null }); }) };
        }
        if (demo) { return Object.assign(s, { place: demo.place, peel: demo.peel }); }
        return data.getInventory(id).then(function (have) {
          return Object.assign(s, { boosters: have.boosters, limit: EGE.config.boosterLimit,
            place: function (key, kind) { return data.placeBooster(id, key, kind); }, peel: function (key) { return data.peelBooster(id, key); } });
        });
      });
    };
  }

  EGE.dashboard.home = function (box, id, mine, signal) {
    box.innerHTML = '<div class="pair pair--even">' +
      '<section class="widget" data-widget="me-averages" data-icon="stats" data-color="cyan" data-title="Season averages"><div data-averages></div></section>' +
      '<section class="widget" data-widget="me-latest" data-icon="hot-streak" data-color="orange" data-title="Latest performances"></section></div>' +
      EGE.dashboard.schedule.html + (EGE.demoStats ? '<p class="note">Demo numbers on this page for now.</p>' : '');
    EGE.widgets.build(box);
    load(id).then(function (got) {
      if (signal.aborted) { return; }
      box.querySelector('[data-averages]').innerHTML = averages(got.stats, mine);
      box.querySelector('[data-widget="me-latest"] .widget__body').innerHTML = latest(got.games);
      EGE.dashboard.schedule.run(box.querySelector('[data-widget="me-schedule"]'), scheduleOf(id, mine, got.schedule && got), signal);
    });
  };
}());
