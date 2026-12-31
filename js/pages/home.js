/* ==========================================================================
   EGE '99: Home
   A widget for each of the six, best overall first, the performance of the
   week under them, and everyone's averages and the news beside them.
   Each has his headshot, img/headshots/<id>.webp: football ones, until the
   real ones are in. The share button opens his Player Dashboard (yours, if
   it's you).

   MOCK: every number is made up (js/sample-data.js), logged in or not,
   because the real season has no games yet. For the real ones:
   EGE.data.listPlayers() has the same names with ovr and stats (no TS% yet),
   and EGE.data.highSchool() every published week's games.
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
    var name = esc(p.first + ' ' + p.last);
    return '<section class="widget" data-widget="home-' + p.id + '" data-icon="players" data-color="' + p.color + '" data-title="' + (i + 1) + '. ' + name + '"' +
      ' data-share="#' + (p.id === EGE.shell.ctx.me ? 'me' : p.id) + '" data-share-label="' + name + '\'s Player Dashboard">' +
      '<div class="six"><img class="six__shot" src="img/headshots/' + p.id + '.webp" alt="" width="600" height="440">' +
      '<p class="six__ovr"><span class="six__label">OVR</span>' + p.base + '</p>' +
      '<div class="six__about"><p>' + esc(height(EGE.data.heightOf(p.id))) + '</p><p>' + esc(p.from || 'Hometown TBD') + '</p>' +
      '<p class="dim">' + esc(EGE.schools.called(school)) + '</p>' +
      (p.injury ? '<p class="lost">' + esc(p.injury) + '</p>' : '') + '</div></div></section>';
  }

  /* --- averages --------------------------------------------------------------- */

  function averagesRow(p) {
    return '<tr><th scope="row">' + dot(p) + esc(p.last) + '</th>' + ['pts', 'reb', 'ast', 'ts'].map(function (k) {
      return '<td>' + p.stats[k].toFixed(1) + '</td>';
    }).join('') + '</tr>';
  }

  /* --- the performance of the week: the best Game Score ------------------------- */

  function best() {
    var score = function (g) { return EGE.economy.gameScore(g.box); };
    return S.scores.filter(function (g) { return g.box; }).sort(function (a, b) { return score(b) - score(a); })[0];
  }
  function bestHtml(g, p) {
    var b = g.box;
    var stats = [['PTS', b.pts], ['REB', b.oreb + b.dreb], ['AST', b.ast], ['STL', b.stl], ['BLK', b.blk]].filter(function (s) { return s[1]; });
    return '<div><p class="best__who">' + esc(p.first + ' ' + p.last) + '</p>' +
      '<p class="best__game"><span class="chip chip--' + (g.result === 'W' ? 'won' : 'lost') + '">' + g.result + '</span> ' + esc(g.score) +
      ' <span class="dim">' + esc(g.opp) + '</span></p><p class="best__game dim">' + b.fgm + ' of ' + b.fga + ' shooting</p></div>' +
      '<dl class="best__stats">' + stats.map(function (s) { return '<div><dt>' + s[0] + '</dt><dd>' + s[1] + '</dd></div>'; }).join('') + '</dl>';
  }

  /* --- news --------------------------------------------------------------------------- */

  function newsRow(n) {
    return '<li data-color="' + n.color + '">' + EGE.icon(n.icon) + '<div class="rows__main">' + esc(n.text) + '<span class="rows__sub">' + esc(n.time) + '</span></div></li>';
  }

  EGE.view('home', { title: '', tab: 'home', mount: function () {
    var $ = function (name) { return document.querySelector('[data-' + name + ']'); };
    var six = S.players.slice().sort(function (a, b) { return b.base - a.base; });
    var fill = function (name, html) { $(name).innerHTML = html; };

    fill('six', six.map(playerWidget).join(''));
    EGE.widgets.build($('six'));
    fill('averages', six.map(averagesRow).join(''));
    fill('news', S.news.map(newsRow).join(''));

    var top = best();
    var star = byId(top.player);
    $('best').closest('.widget').setAttribute('data-color', star.color);
    fill('best', bestHtml(top, star));
  } });
}());
