/* ==========================================================================
   EGE '99: Home
   A widget for each of the six, best overall first, and one with everyone's
   averages.

   MOCK: every number here is made up (js/sample-data.js), logged in or not,
   because the real season has no games yet. For the real ones, use
   EGE.data.listPlayers(): the same names, with ovr and stats (it has no TS%
   yet).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var esc = EGE.ui.esc;

  function height(inches) { return inches ? Math.floor(inches / 12) + '\'' + inches % 12 + '"' : 'Height TBD'; }

  function playerWidget(p, i) {
    var last = EGE.sample.scores.filter(function (g) { return g.player === p.id; })[0];
    var out = last.score === 'DNP';
    return '<section class="widget" data-widget="home-' + p.id + '" data-icon="players" data-title="' + (i + 1) + '. ' + esc(p.first + ' ' + p.last) + '">' +
      '<div class="six"><p class="six__ovr"><span class="six__label">OVR</span>' + p.base + '</p>' +
      '<div><p>' + esc(height(p.height) + ' · ' + (p.from || 'Hometown TBD')) + '</p>' +
      '<p class="six__last">' + esc(out ? last.line : 'Last game: ' + last.result + ' ' + last.score) + '</p>' +
      (out ? '' : '<p class="six__last">' + esc(last.line) + '</p>') + '</div></div></section>';
  }

  function averagesRow(p) {
    return '<tr><th scope="row">' + esc(p.last) + '</th>' + ['pts', 'reb', 'ast', 'ts'].map(function (k) {
      return '<td>' + p.stats[k].toFixed(1) + '</td>';
    }).join('') + '</tr>';
  }

  EGE.view('home', { title: '', tab: 'home', mount: function () {
    var six = EGE.sample.players.slice().sort(function (a, b) { return b.base - a.base; });
    var box = document.querySelector('[data-six]');
    box.innerHTML = six.map(playerWidget).join('');
    EGE.widgets.build(box);
    document.querySelector('[data-averages]').innerHTML = six.map(averagesRow).join('');
  } });
}());
