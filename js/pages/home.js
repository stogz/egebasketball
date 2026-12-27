/* ==========================================================================
   EGE in the NBA: Home, the dashboard
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;

  function standingsTable(rows) {
    return '<table class="table-95 table-95--hover table-95--compact"><thead><tr>' +
      '<th scope="col">#</th><th scope="col">TEAM</th><th scope="col" class="num">W</th><th scope="col" class="num">L</th><th scope="col" class="num">GB</th>' +
      '</tr></thead><tbody>' + rows.slice(0, 8).map(function (r) {
        return '<tr><td>' + r.rank + '</td><th scope="row"><a href="#team/' + EGE.franchises.code(r.id, EGE.config.year) + '" title="' + ui.esc(r.full) + '">' + ui.esc(r.team) + '</a></th><td class="num">' + r.w + '</td><td class="num">' + r.l + '</td><td class="num">' + r.gb + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  EGE.view('home', { title: '', tab: 'home', mount: function (ctx, arg, signal) {
    var s = ctx.season;
    var hs = s.level === 'hs';
    document.getElementById('live-chip').textContent = s.phase + (s.inSeason ? ' · WK ' + s.week : '');
    if (hs) { document.getElementById('hero-go').href = '#scores'; }
    document.getElementById('season-list').innerHTML =
      '<li><a class="panel__link" href="#home" aria-current="true">' + ui.esc(ctx.season.label) + ' <span class="chip-live">LIVE</span></a></li>' +
      '<li><a class="panel__link" href="#timeline">Timeline · ' + ui.esc(s.dateLabel) + '</a></li>' +
      (hs ? '<li><a class="panel__link" href="#scores">Scores</a></li>' : '<li><a class="panel__link" href="#teams/standings">Standings</a></li>') +
      (EGE.config.year <= EGE.timeline.classOf - 1 ? '<li><a class="panel__link" href="#camps">Summer camps</a></li>' : '') +
      (hs ? '<li><a class="panel__link" href="#rankings">Class rankings</a></li>' : '') +
      '<li><a class="panel__link" href="#players">Season stats</a></li>';

    var portal = document.getElementById('portal');
    if (ctx.me) {
      portal.href = '#' + ctx.me;
      portal.querySelector('.lbl').textContent = '[ ▶ My player ]';
      /* Rep: high school only, and only your own */
      data.getRep(ctx.me).then(function (r) {
        if (!r || signal.aborted) { return; }
        document.getElementById('rep-panel').hidden = false;
        document.getElementById('rep-body').innerHTML =
          '<div class="rep-top"><span class="rep-num">' + r.rep + '</span><span class="rep-of">/ 100</span></div>' +
          '<div><span class="rep-tier">' + ui.esc(r.tier.label) + '</span>. ' + ui.esc(r.tier.note) + '</div>' +
          ui.repMeter(r.exact, r.nike) +
          '<div style="font-size:14px"><a href="#rankings">' + ui.esc(ui.rankLine(r.standing)) + ' ▸</a></div>' +
          '<div class="row" style="gap:12px;font-size:14px"><a href="#' + ctx.me + '">Career tab ▸</a><a href="#ratings/rep">How Rep works ▸</a></div>';
      }, function () { /* not yours: nothing to show */ });
      /* the summer camp: from sign-ups until the early signing period */
      data.getCamps(ctx.me).then(function (res) {
        var m = res.mine;
        var T = EGE.timeline;
        if (signal.aborted || !m || res.phase === 'before' || res.phase === 'after' || EGE.config.date >= T.college(T.classOf - 1).earlySigning) { return; }
        var cm = m.camp;
        var body;
        if (cm && cm.grade) {
          body = '<p style="margin:0;font-size:15px"><b>' + ui.esc(cm.short) + ' camp: ' + ui.esc(cm.grade.label.toLowerCase()) + ' week.</b> ' +
            (cm.sample ? 'The sample\'s pick: it paid nothing.' : 'Rep ' + (cm.delta >= 0 ? '+' : '') + cm.delta.toFixed(1) + ', ' + EGE.economy.fmtXp(cm.xp) + ', ' + cm.streaks.length + ' hot streaks') +
            (cm.offers.length ? ', ' + cm.offers.length + ' offer' + (cm.offers.length === 1 ? '' : 's') : '') + '.</p>';
        } else if (cm && cm.name) {
          body = '<p style="margin:0;font-size:15px">You\'re signed up for the <b>' + ui.esc(cm.name) + '</b>, ' + ui.esc(T.fmt(cm.dates.start, false)) + ' to ' + ui.esc(T.fmt(cm.dates.end, false)) + '.</p>';
        } else if (res.phase === 'junior') {
          body = '<p style="margin:0;font-size:15px">Sign-ups open ' + ui.esc(T.fmt(res.opens, false)) + '.</p>';
        } else {
          body = '<p style="margin:0;font-size:15px">Pick your summer camp. Five camps, five different payouts; Nike takes 70 Rep.</p>';
        }
        document.getElementById('camp-panel').hidden = false;
        document.getElementById('camp-icon').innerHTML = EGE.icon('camp', 12);
        document.getElementById('camp-body').innerHTML = body +
          '<div class="row" style="gap:12px;font-size:14px"><a href="#camps' + (cm && cm.grade ? '/mine' : '') + '">' + (cm ? 'Camps ▸' : 'Pick a camp ▸') + '</a><a href="#ratings/camps">How camps work ▸</a></div>';
      }, function () { /* nothing to show */ });
      /* hot streaks: what's burning and what's ready (where they count) */
      data.getStreaks(ctx.me).then(function (st) {
        if (signal.aborted || (st.level !== 'hs' && !st.burning.length)) { return; }
        document.getElementById('streak-panel').hidden = false;
        document.getElementById('streak-icon').innerHTML = ui.flame('hot', 12, false);
        var ready = st.owned.length ? '<div class="row" style="gap:6px;align-items:center;font-size:14px">' +
            st.owned.map(function (s) { return ui.flame(s.tier, 12, s.label); }).join('') + '<span>' + st.owned.length + ' ready to light</span></div>' : '';
        document.getElementById('streak-body').innerHTML =
          (st.burning.length ? '<div class="streak-list">' + st.burning.map(ui.streakLine).join('') + '</div>' : '<p style="margin:0;font-size:14px">Nothing burning.</p>') + ready +
          '<div class="row" style="gap:12px;font-size:14px"><a href="#' + ctx.me + '">' + (st.owned.length && st.canLight ? 'Light one ▸' : 'Your streaks ▸') + '</a><a href="#ratings/streaks">How streaks work ▸</a></div>';
      }, function () { /* nothing to show */ });
    }

    data.listPlayers().then(function (players) {
      document.getElementById('six').innerHTML = players.map(function (p) {
        var initials = p.name.split(' ').map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase();
        return '<a class="cell pcard" href="#' + p.id + '"><span class="pcard__headshot pcard__headshot--initials" aria-hidden="true">' + ui.esc(initials) + '</span>' +
          '<span class="pcard__text"><span class="pcard__name">' + ui.esc(p.name.toUpperCase()) + '</span>' +
          '<span class="pcard__meta' + (p.injury ? ' pcard__meta--out' : '') + '">' +
            (p.injury && p.phase === 'nba' ? ui.esc(p.injury) : ui.esc(p.teamShort) + ' · ' + ui.esc(p.experience)) + '</span></span>' + ui.tier(p.ovr) + '</a>';
      }).join('');

      /* leaders among the six */
      var cats = [['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['stl', 'STL'], ['blk', 'BLK']];
      document.getElementById('leaders').innerHTML = '<div class="party" style="padding:10px"><div class="stack" style="gap:8px">' +
        cats.map(function (c) {
          var best = players.slice().sort(function (a, b) { return b.stats[c[0]] - a.stats[c[0]]; })[0];
          var any = best.stats[c[0]] > 0;
          return '<div class="kv"><span class="lbl" style="font-size:20px">' + c[1] + '</span>' +
            (any ? '<a href="#' + best.id + '" style="color:inherit">' + ui.esc(best.last.toUpperCase()) + '</a>' : '<span class="muted">—</span>') +
            '<span class="stat__value" style="font-size:18px">' + (any ? best.stats[c[0]].toFixed(1) : '—') + '</span></div>';
        }).join('') + '</div></div>';

      var legend = [['basic', 74], ['bronze', 75], ['silver', 80], ['gold', 85], ['diamond', 90], ['pink', 95], ['galaxy', 99]];
      document.getElementById('tier-legend').innerHTML = legend.map(function (t) {
        return '<div class="tier-legend__item">' + ui.tier(t[1], 'sm', false) + t[0].toUpperCase() + '</div>';
      }).join('');
    });

    /* high school: the last published week, a full line each, and the
       six's records where the NBA standings go */
    if (hs) {
      data.highSchool().then(function (h) {
        if (signal.aborted || !h) { return; }
        var last = h.weeks[0];
        document.getElementById('scores-title').textContent = last ? 'WEEK ' + last.n : 'THIS WEEK';
        document.getElementById('score-list').innerHTML = last ? last.lines.map(function (l) {
          return '<li class="score-row"><span class="score-row__who"><a class="score-row__name" href="#' + l.id + '">' + ui.esc(l.name.split(' ').pop().toUpperCase()) + '</a>' +
            '<span class="score-row__line">' + (l.home ? 'vs ' : '@ ') + ui.esc(l.opp) + ' · ' + (l.min > 0 ? ui.esc(ui.statText(l.box)) : 'DNP') + '</span></span>' +
            '<span class="score-row__result score-row__result--' + (l.won ? 'w' : 'l') + '">' + (l.won ? 'W' : 'L') + ' ' + l.us + '–' + l.them + '</span></li>';
        }).join('') + '<li class="score-row"><a class="score-row__line" href="#scores">All weeks ▸</a></li>'
          : '<li class="score-row"><span class="score-row__line">No games yet.' + (s.next ? ' Next: ' + ui.esc(s.next.label) + ', ' + ui.esc(EGE.timeline.fmt(s.next.date)) + '.' : '') + '</span></li>';
        document.getElementById('hs-head').hidden = false;
        document.getElementById('hs-win').hidden = false;
        document.getElementById('hs-title').textContent = 'RECORDS.TXT · ' + h.season;
        document.getElementById('hs-records').innerHTML = ui.hsRecordTable(h.records);
        document.getElementById('standings').hidden = true;
        document.getElementById('standings-grid').hidden = true;
      });
    } else data.listScores().then(function (scores) {
      if (!scores.length) {
        document.getElementById('score-list').innerHTML = '<li class="score-row"><span class="score-row__line">No games yet this season.' +
          (s.next ? ' Next: ' + ui.esc(s.next.label) + ', ' + ui.esc(EGE.timeline.fmt(s.next.date)) + '.' : '') + '</span></li>';
        return;
      }
      document.getElementById('score-list').innerHTML = scores.map(function (s) {
        var cls = s.result === 'W' ? ' score-row__result--w' : (s.result === 'L' ? ' score-row__result--l' : '');
        return '<li class="score-row"><span class="score-row__who"><a class="score-row__name" href="#' + s.player.id + '">' +
          ui.esc(s.player.last.toUpperCase()) + '</a><span class="score-row__line">' + ui.esc(s.line) + '</span></span>' +
          '<span class="score-row__result' + cls + '">' + s.result + ' ' + ui.esc(s.score) + '</span></li>';
      }).join('');
    });

    if (!hs) data.listStandings().then(function (st) {
      if (st.note) {
        document.getElementById('east').innerHTML = '<p class="note-95" style="margin:8px">' + ui.esc(st.note) + '</p>';
        document.getElementById('west').innerHTML = '<p class="note-95" style="margin:8px"><a href="#timeline">See the timeline ▸</a></p>';
        return;
      }
      document.getElementById('east').innerHTML = standingsTable(st.east);
      document.getElementById('west').innerHTML = standingsTable(st.west);
    });

    data.listNotifications(null).then(function (list) {
      document.getElementById('news-list').innerHTML = list.map(function (n) {
        return '<li class="score-row">' + EGE.icon(n.icon) + '<span class="score-row__who"><span class="score-row__name" style="font-size:15px">' +
          ui.esc(n.text) + '</span><span class="score-row__line">' + n.time + (n.ahead ? '' : ' AGO') + '</span></span></li>';
      }).join('');
    });
  } });
}());
