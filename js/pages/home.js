/* ==========================================================================
   EGE in the NBA: Home. The six and their overalls, their last games, the
   news, the leaders and a look at the standings.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var $ = function (id) { return document.getElementById(id); };

  /* a conference's top five */
  function standingsTable(name, rows) {
    return '<div class="well table-wrap"><table class="table-95 table-95--compact"><thead><tr>' +
      '<th scope="col">#</th><th scope="col">' + name + '</th><th scope="col" class="num">W</th><th scope="col" class="num">L</th><th scope="col" class="num">GB</th>' +
      '</tr></thead><tbody>' + rows.slice(0, 5).map(function (r) {
        return '<tr><td>' + r.rank + '</td><th scope="row"><a href="#team/' + EGE.franchises.code(r.id, EGE.config.year) + '" title="' + ui.esc(r.full) + '">' + ui.esc(r.team) + '</a></th><td class="num">' + r.w + '</td><td class="num">' + r.l + '</td><td class="num">' + r.gb + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function row(who, line, result) {
    return '<li class="score-row"><span class="score-row__who">' + who + '<span class="score-row__line">' + line + '</span></span>' + (result || '') + '</li>';
  }
  function whoLink(id, last) { return '<a class="score-row__name" href="#' + id + '">' + ui.esc(last.toUpperCase()) + '</a>'; }
  function result(r, score) {
    return '<span class="score-row__result' + (r === 'W' ? ' score-row__result--w' : (r === 'L' ? ' score-row__result--l' : '')) + '">' + r + ' ' + ui.esc(score) + '</span>';
  }

  EGE.view('home', { title: '', tab: 'home', mount: function (ctx, arg, signal) {
    var s = ctx.season;
    var hs = s.level === 'hs';
    var none = '<li class="score-row"><span class="score-row__line">No games yet this season.' +
      (s.next ? ' Next: ' + ui.esc(s.next.label) + ', ' + ui.esc(EGE.timeline.fmt(s.next.date)) + '.' : '') + '</span></li>';
    $('live-chip').textContent = s.phase + (s.inSeason ? ' · WK ' + s.week : '');
    $('hero-date').textContent = s.label + ' season · ' + s.dateLabel;

    /* the six on the arc, each an orb with his overall in his tier's colour */
    data.listPlayers().then(function (players) {
      if (signal.aborted) { return; }
      $('six').innerHTML = players.slice().sort(function (a, b) { return b.ovr - a.ovr; }).map(function (p) {
        var hurt = p.injury && p.phase === 'nba';
        return '<li><a class="orb-link" href="#' + p.id + '"><span class="orb-link__who"><span class="lbl orb-link__label">' + ui.esc(p.last) + '</span>' +
          '<span class="orb-link__meta' + (hurt ? ' orb-link__meta--out' : '') + '">' + (hurt ? ui.esc(p.injury) : ui.esc(p.teamShort) + ' · ' + ui.esc(p.experience)) + '</span></span>' +
          '<span class="orb orb--ovr orb--' + p.tier + '"><span class="sr-only">Overall </span>' + p.ovr + '</span></a></li>';
      }).join('');

      var cats = [['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['stl', 'STL'], ['blk', 'BLK']];
      /* nobody has played yet: one line, not five dashes */
      if (!players.some(function (p) { return p.stats.gp > 0; })) {
        $('leaders').innerHTML = '<span class="score-row__line">No stats yet this season.</span>';
        return;
      }
      $('leaders').innerHTML = cats.map(function (c) {
        var best = players.slice().sort(function (a, b) { return b.stats[c[0]] - a.stats[c[0]]; })[0];
        return '<div class="leader"><span class="lbl">' + c[1] + '</span><a href="#' + best.id + '">' + ui.esc(best.last.toUpperCase()) + '</a>' +
          '<span class="leader__n">' + best.stats[c[0]].toFixed(1) + '</span></div>';
      }).join('');
    });

    /* high school: the last published week, a full line each, and the six's
       records where the NBA standings go */
    if (hs) {
      data.highSchool().then(function (h) {
        if (signal.aborted || !h) { return; }
        var last = h.weeks[0];
        $('scores-title').textContent = last ? 'WEEK ' + last.n + ' SCORES' : 'RECENT SCORES';
        $('score-list').innerHTML = last ? last.lines.map(function (l) {
          return row(whoLink(l.id, l.name.split(' ').pop()), (l.home ? 'vs ' : '@ ') + ui.esc(l.opp) + ' · ' + (l.min > 0 ? ui.esc(ui.statText(l.box)) : 'DNP'),
            result(l.won ? 'W' : 'L', l.us + '–' + l.them));
        }).join('') : none;
        $('table-title').textContent = 'RECORDS · ' + h.season;
        $('tables').innerHTML = '<div class="well table-wrap"><table class="table-95 table-95--compact">' + ui.hsRecordTable(h.records) + '</table></div>';
      });
    } else {
      $('table-more').href = '#teams';
      $('table-more').textContent = 'FULL TABLE ▸';
      data.listScores().then(function (scores) {
        if (signal.aborted) { return; }
        $('score-list').innerHTML = scores.length ? scores.map(function (g) {
          return row(whoLink(g.player.id, g.player.last), ui.esc(g.line), result(g.result, g.score));
        }).join('') : none;
      });
      data.listStandings().then(function (st) {
        if (signal.aborted) { return; }
        $('tables').innerHTML = st.note ? '<p class="home__note">' + ui.esc(st.note) + ' <a href="#timeline">See the timeline ▸</a></p>'
          : standingsTable('EAST', st.east) + standingsTable('WEST', st.west);
      });
    }

    data.listNotifications(null).then(function (list) {
      if (signal.aborted) { return; }
      $('news-list').innerHTML = list.map(function (n) {
        return '<li class="score-row">' + EGE.icon(n.icon) + '<span class="score-row__who"><span class="score-row__name">' +
          ui.esc(n.text) + '</span><span class="score-row__line">' + n.time + (n.ahead ? '' : ' AGO') + '</span></span></li>';
      }).join('');
    });
  } });
}());
