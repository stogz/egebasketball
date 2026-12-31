/* ==========================================================================
   EGE '99: Player Dashboard, Awards. #me/awards
   The trophy case: what there is to win in high school, college and the NBA,
   dark until it's won.

   Nothing in the sim hands out awards yet. When it does, the player from
   EGE.data.getPlayer() gets awards: { mvp: ['2003–04', '2004–05'] }, by the
   keys below, and they light up here.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var esc = EGE.ui.esc;

  var LEVELS = [
    { key: 'hs', label: 'High school', color: 'cyan', awards: [
      ['hs-state-poy', 'State player of the year'], ['hs-poy', 'National player of the year'],
      ['hs-all-american', 'McDonald\'s All-American'], ['hs-title', 'State champion']] },
    { key: 'college', label: 'College', color: 'purple', awards: [
      ['col-all-american', 'All-American'], ['col-poy', 'Player of the year'],
      ['col-mop', 'Final Four MOP'], ['col-title', 'National champion']] },
    { key: 'nba', label: 'NBA', color: 'yellow', awards: [
      ['mvp', 'MVP'], ['finals-mvp', 'Finals MVP'], ['title', 'NBA champion'], ['all-star', 'All-Star'],
      ['all-nba', 'All-NBA'], ['dpoy', 'Defensive player of the year'], ['roy', 'Rookie of the year'], ['scoring', 'Scoring title']] }
  ];

  function trophy(a, won) {
    return '<li' + (won.length ? ' class="is-won"' : '') + '>' + EGE.icon('league', 48) + '<span>' + esc(a[1]) + (won.length > 1 ? ' ×' + won.length : '') + '</span>' +
      (won.length ? '<small>' + won.map(esc).join(', ') + '</small>' : '<span class="sr-only">Not won yet</span>') + '</li>';
  }
  function widget(l) {
    return '<section class="widget" data-widget="awards-' + l.key + '" data-icon="league" data-color="' + l.color + '" data-title="' + l.label + '"><ul class="trophies" data-level="' + l.key + '"></ul></section>';
  }

  EGE.dashboard.awards = function (box, id, mine, signal) {
    box.innerHTML = '<div class="pair pair--even">' + widget(LEVELS[0]) + widget(LEVELS[1]) + '</div>' + widget(LEVELS[2]);
    EGE.widgets.build(box);
    EGE.data.getPlayer(id).then(function (p) {
      if (signal.aborted) { return; }
      var won = p.awards || {};
      LEVELS.forEach(function (l) {
        box.querySelector('[data-level="' + l.key + '"]').innerHTML = l.awards.map(function (a) { return trophy(a, won[a[0]] || []); }).join('');
      });
    });
  };
}());
