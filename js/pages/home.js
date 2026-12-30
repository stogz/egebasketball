/* ==========================================================================
   EGE '99: Home
   A widget for each of the six, best overall first, and what's going on:
   the latest scores, what's up next, the performance of the week, everyone's
   averages and the news.

   MOCK: every number but Up Next's is made up (js/sample-data.js), logged in
   or not, because the real season has no games yet. For the real ones:
   EGE.data.listPlayers() has the same names with ovr and stats (no TS% yet),
   and EGE.data.highSchool() every published week's games.
   Up Next is real: the league's date and calendar (js/timeline.js) and each
   player's own schedule.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var esc = EGE.ui.esc;
  var S = EGE.sample;

  function byId(id) { return S.players.filter(function (p) { return p.id === id; })[0]; }
  function dot(p) { return '<span class="dot" data-color="' + p.color + '"></span>'; }
  function height(inches) { return inches ? Math.floor(inches / 12) + '\'' + inches % 12 + '"' : 'Height TBD'; }

  /* --- the six ------------------------------------------------------------- */

  function playerWidget(p, i) {
    var school = EGE.schools.highSchoolOf(p.id);
    return '<section class="widget" data-widget="home-' + p.id + '" data-icon="players" data-color="' + p.color + '" data-title="' + (i + 1) + '. ' + esc(p.first + ' ' + p.last) + '">' +
      '<div class="six"><p class="six__ovr"><span class="six__label">OVR</span>' + p.base + '</p>' +
      '<div><p>' + esc(height(p.height) + ' · ' + (p.from || 'Hometown TBD')) + '</p>' +
      '<p class="dim">' + esc(school.undecided ? 'High school TBD' : school.name) + '</p>' +
      (p.injury ? '<p class="lost">' + esc(p.injury) + '</p>' : '') + '</div></div></section>';
  }

  /* --- averages --------------------------------------------------------------- */

  function averagesRow(p) {
    return '<tr><th scope="row">' + dot(p) + esc(p.last) + '</th>' + ['pts', 'reb', 'ast', 'ts'].map(function (k) {
      return '<td>' + p.stats[k].toFixed(1) + '</td>';
    }).join('') + '</tr>';
  }

  /* --- latest scores ------------------------------------------------------------ */

  function result(g) {
    return g.box ? '<span class="chip chip--' + (g.result === 'W' ? 'won">W' : 'lost">L') + '</span> ' + esc(g.score) : '<span class="lost">DNP</span>';
  }
  function scoreRow(p) {
    var g = S.scores.filter(function (s) { return s.player === p.id; })[0];
    return '<li>' + dot(p) + '<div class="rows__main">' + esc(p.last) + '<span class="rows__sub">' + esc(g.line) + '</span></div>' +
      '<div class="rows__end">' + result(g) + '<span class="rows__sub">' + esc(g.opp) + '</span></div></li>';
  }

  /* --- the performance of the week: the best Game Score ------------------------- */

  function best() {
    var score = function (g) { return EGE.economy.gameScore(g.box); };
    return S.scores.filter(function (g) { return g.box; }).sort(function (a, b) { return score(b) - score(a); })[0];
  }
  function bestHtml(g, p) {
    var b = g.box;
    var stats = [['PTS', b.pts], ['REB', b.oreb + b.dreb], ['AST', b.ast], ['STL', b.stl], ['BLK', b.blk]].filter(function (s) { return s[1]; });
    return '<p class="best__who">' + esc(p.first + ' ' + p.last) + '</p>' +
      '<p class="best__game">' + result(g) + ' <span class="dim">' + esc(g.opp + ' · ' + b.fgm + ' of ' + b.fga + ' shooting') + '</span></p>' +
      '<dl class="best__stats">' + stats.map(function (s) { return '<div><dt>' + s[0] + '</dt><dd>' + s[1] + '</dd></div>'; }).join('') + '</dl>';
  }

  /* --- news --------------------------------------------------------------------------- */

  function newsRow(n) {
    return '<li data-color="' + n.color + '">' + EGE.icon(n.icon) + '<div class="rows__main">' + esc(n.text) + '<span class="rows__sub">' + esc(n.time) + '</span></div></li>';
  }

  /* --- up next: the next big date, then everyone's next game ------------------------- */

  function nextDate() {
    var T = EGE.timeline;
    var now = EGE.config.date;
    var e = T.calendar(EGE.config.year).concat(T.calendar(EGE.config.year + 1)).filter(function (x) { return x.date >= now; })[0];
    if (!e) { return ''; }
    var days = T.daysBetween(now, e.date);
    return '<div class="next"><p class="next__days">' + (days ? days + '<span>' + (days === 1 ? 'day' : 'days') + '</span>' : 'Today') + '</p>' +
      '<div><p>' + esc(e.label) + '</p><p class="dim">' + esc(T.fmt(e.date)) + '</p></div></div>';
  }
  function nextRow(p, player) {
    var g = player.schedule.filter(function (x) { return !x.played; })[0];
    var at = !g ? 'No games left' : (g.opp === 'TBD' ? 'Opponent TBD' : (g.home ? 'vs ' : '@ ') + g.opp);
    return '<li>' + dot(p) + '<div class="rows__main">' + esc(p.last) + '</div><div class="rows__end">' + esc(at) + '</div></li>';
  }

  EGE.view('home', { title: '', tab: 'home', mount: function (ctx, arg, signal) {
    var $ = function (name) { return document.querySelector('[data-' + name + ']'); };
    var six = S.players.slice().sort(function (a, b) { return b.base - a.base; });
    var fill = function (name, html) { $(name).innerHTML = html; };

    fill('six', six.map(playerWidget).join(''));
    EGE.widgets.build($('six'));
    fill('averages', six.map(averagesRow).join(''));
    fill('scores', six.map(scoreRow).join(''));
    fill('news', S.news.map(newsRow).join(''));

    var top = best();
    var star = byId(top.player);
    $('best').closest('.widget').setAttribute('data-color', star.color);
    fill('best', bestHtml(top, star));

    fill('next-date', nextDate());
    Promise.all(six.map(function (p) { return EGE.data.getPlayer(p.id); })).then(function (players) {
      if (signal.aborted) { return; }
      fill('next-games', players.map(function (player, i) { return nextRow(six[i], player); }).join(''));
    });
  } });
}());
