/* ==========================================================================
   EGE in the NBA: the summer camps. #camps  (#camps/mine, #camps/report)
   The five camps of summer 1996 (js/camps.js), signing up for one, your
   week (with your Rep change, which only you see) and the camp report:
   where each of the six went and how he played.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var T = EGE.timeline;
  var X = EGE.economy;
  var ST = EGE.streaks;
  var $ = function (id) { return document.getElementById(id); };

  var STATUS = { open: 'SIGN-UPS OPEN', on: 'ON NOW', done: 'OVER' };

  function sign(x) { return (x > 0 ? '+' : (x < 0 ? '−' : '±')) + Math.abs(Math.round(x * 10) / 10); }
  function span(d) {
    var same = d.start.getUTCMonth() === d.end.getUTCMonth();
    return T.fmt(d.start, false) + '–' + (same ? d.end.getUTCDate() : T.fmt(d.end, false));
  }
  /* Sam's 1-5 scores as five blocks */
  function pips(n, kind, label) {
    var out = '';
    for (var i = 1; i <= 5; i += 1) { out += '<span class="pip' + (i <= n ? ' pip--on' : '') + '"></span>'; }
    return '<span class="pips pips--' + kind + '" role="img" aria-label="' + label + ' ' + n + ' of 5">' + out + '</span>';
  }
  function gradeChip(g) { return '<span class="grade camp-grade camp-grade--' + g.key + '">' + ui.esc(g.label.toUpperCase()) + '</span>'; }
  function flames(list) { return '<span class="streak-cell">' + list.map(function (s) { return ui.flame(s.tier, 12, ST.label(s)); }).join('') + '</span>'; }

  function card(c, opt, mine) {
    var o = c.outlook;
    var xp = o.xp.length > 1 ? o.xp[0] + '–' + X.fmtXp(o.xp[2]) + ', by how you play' : X.fmtXp(o.xp[0]) + ', every time';
    var rep = o.rep.length > 1 ? sign(o.rep[0]) + ' to ' + sign(o.rep[2]) + ', about ' + sign(o.rep[1]) : sign(o.rep[0]) + ', every time';
    var st = c.status === 'early' ? 'OPENS ' + T.fmt(c.dates.opens, false).toUpperCase() : (STATUS[c.status] || '');
    var action = '';
    if (opt) {
      if (opt.chosen && (c.status === 'open')) {
        action = '<span class="row" style="gap:8px;align-items:center"><span class="chip-live">SIGNED UP</span><span class="soft-95">You can still switch until ' + T.fmt(c.dates.closes, false) + '.</span></span>';
      } else if (opt.chosen) {
        action = '<span class="chip-live">' + (c.status === 'done' ? 'YOUR CAMP' : 'YOU\'RE HERE') + '</span>';
      } else if (opt.can) {
        action = '<button class="btn-95 btn-95--default" type="button" data-camp="' + c.key + '">' + (mine && mine.pick ? 'Switch to ' + ui.esc(c.short) : 'Sign up') + '</button>';
      } else if (opt.why && c.status !== 'done') {
        action = '<span class="soft-95">' + ui.esc(opt.why) + '</span>';
      }
    }
    return '<div class="card-95 camp-card camp-card--' + c.key + (opt && opt.chosen ? ' is-chosen' : '') + '">' +
      '<span class="camp-card__head">' + EGE.icon('camp', 24) + '<span class="card-95__name">' + ui.esc(c.name) + '</span></span>' +
      '<span class="camp-card__tags"><span class="camp-chip">' + ui.esc(c.kind.toUpperCase()) + '</span>' +
        (c.invite ? '<span class="camp-chip camp-chip--invite">INVITE ONLY · ' + c.invite + ' REP</span>' : '') +
        '<span class="camp-chip camp-chip--' + c.status + '">' + ui.esc(st) + '</span></span>' +
      '<span class="soft-95">' + ui.esc(c.where) + ' · ' + ui.esc(c.venue) + ' · ' + span(c.dates) + ' · ' + c.games + ' games</span>' +
      '<span>' + ui.esc(c.blurb) + '</span>' +
      '<span class="camp-scores">' +
        '<span class="camp-score"><span class="camp-score__k">XP</span>' + pips(c.score.xp, 'xp', 'XP') + '<span class="camp-score__v">' + xp + '</span></span>' +
        '<span class="camp-score"><span class="camp-score__k">REP</span>' + pips(c.score.rep, 'rep', 'Rep') + '<span class="camp-score__v">' + rep + '</span></span>' +
        '<span class="camp-score"><span class="camp-score__k">STREAKS</span>' + pips(c.score.streaks, 'streaks', 'Hot streaks') + '<span class="camp-score__v">' +
          o.streaks + (o.tiers ? ' <span class="streak-cell">' + o.tiers.map(function (t) { return ui.flame(t, 12); }).join('') + '</span> every time' : ', hotter for a better week') + '</span></span>' +
        '<span class="camp-score"><span class="camp-score__k">OFFERS</span><span class="camp-score__v">' + ui.esc(c.offersText) + '</span></span>' +
      '</span>' + action + '</div>';
  }

  /* your week: the grade, what it paid, the games */
  function mineHtml(m) {
    var cm = m.camp;
    if (!cm) {
      if (m.why) { return '<p style="margin:0">' + ui.esc(m.why) + '</p>'; }
      return '<p style="margin:0">You haven\'t picked a camp yet. Pick one above.</p>';
    }
    var d = cm.dates;
    if (!cm.grade) {
      return '<p style="margin:0">You\'re signed up for the <b>' + ui.esc(cm.name) + '</b>, ' + span(d) + ', ' + d.start.getUTCFullYear() + ', ' + ui.esc(cm.where || '') + '. ' +
        (cm.status === 'open' ? 'You can switch until ' + T.fmt(d.closes, false) + '. ' : '') +
        'The camp plays with your ratings as they were the day you signed up, so if you buy points first, sign up again to bring them along.</p>';
    }
    var head = (cm.sample ? '<p class="note-95" style="margin:0">You didn\'t pick a camp, so the sample sent you to the ' + ui.esc(cm.name) + '. It counts for your Rep and your offers, but it pays nothing. To pick your own, go back to the summer 1996 preview on the <a href="#timeline/preview">timeline</a>.</p>' : '');
    var exp = EGE.camps.expected(cm.ovr, EGE.camps.camp[cm.key]);
    var facts = [
      ['GRADE', gradeChip(cm.grade)],
      ['REP', '<b>' + sign(cm.delta) + '</b>' + (cm.move !== cm.delta ? ' <span class="soft-95">(' + sign(cm.move) + ', less near the top)</span>' : '')],
      ['XP', cm.sample ? '—' : '+' + X.fmtXp(cm.xp)],
      ['STREAKS', cm.sample ? '—' : (cm.streaks.length ? flames(cm.streaks) : 'None')],
      ['OFFERS', cm.offers.length ? cm.offers.map(function (o) { return ui.esc(o.name); }).join(', ') : 'None']
    ].map(function (f) { return '<div class="fact"><span class="fact__label">' + f[0] + '</span><span class="fact__value">' + f[1] + '</span></div>'; }).join('');
    var games = '<div class="well table-wrap"><table class="table-95 table-95--compact box-95"><thead><tr><th scope="col">GAME</th><th scope="col">RESULT</th>' +
      '<th scope="col" class="num">MIN</th><th scope="col" class="num">PTS</th><th scope="col" class="num">REB</th><th scope="col" class="num">AST</th>' +
      '<th scope="col" class="num">STL</th><th scope="col" class="num">BLK</th><th scope="col" class="num">TO</th><th scope="col" class="num">FG</th><th scope="col" class="num">3PT</th></tr></thead><tbody>' +
      cm.games.map(function (g) {
        var b = g.box;
        return '<tr><td>' + g.n + '</td><td class="nowrap">' + (g.won ? 'W ' : 'L ') + g.us + '–' + g.them + '</td><td class="num">' + Math.round(b.sec / 60) + '</td>' +
          '<td class="num">' + b.pts + '</td><td class="num">' + (b.oreb + b.dreb) + '</td><td class="num">' + b.ast + '</td><td class="num">' + b.stl + '</td>' +
          '<td class="num">' + b.blk + '</td><td class="num">' + b.tov + '</td><td class="num nowrap">' + b.fgm + '-' + b.fga + '</td><td class="num nowrap">' + b.tpm + '-' + b.tpa + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    var a = cm.avg;
    return head +
      '<p style="margin:0"><b>' + ui.esc(cm.name) + '</b>, ' + span(d) + ': ' + ui.esc(cm.grade.note) + ' ' + a.pts + ' pts, ' + a.reb + ' reb and ' + a.ast + ' ast in ' + a.min + ' minutes a game. ' +
        'Game score per 32 minutes: <b>' + cm.per32 + '</b>, where a ' + cm.ovr + ' usually puts up ' + exp.toFixed(1) + ' against that field.</p>' +
      '<div class="facts">' + facts + '</div>' + games +
      (cm.sample ? '' : '<p class="soft-95" style="margin:0">' + (m.paid ? 'Paid ' + ui.esc(T.fmt(T.parse(m.paid.at))) + ': the XP is in your wallet and the streaks are on your <a href="#' + m.id + '">player card</a>, ready to light in the senior season.' : '') + '</p>');
  }

  EGE.view('camps', { title: 'Summer camps', tab: '', mount: function (ctx, arg, signal) {
    function draw() {
      return data.getCamps(ctx.me).then(function (res) {
        if (signal.aborted) { return; }
        var m = res.mine;
        $('cp-facts').innerHTML = [
          ['SIGN-UPS', T.fmt(res.opens, false) + ' to the day before each camp'],
          ['CAMPS', T.fmt(res.firstStart, false) + ' to ' + T.fmt(res.lastEnd)],
          ['YOUR REP', m && m.baseRep != null ? Math.round(m.baseRep) + ' after the junior year' : (ctx.me ? '—' : 'Log in to see yours')]
        ].map(function (f) { return '<div class="fact"><span class="fact__label">' + f[0] + '</span><span class="fact__value">' + ui.esc(f[1]) + '</span></div>'; }).join('');

        var note;
        if (res.phase === 'before') { note = 'The six\'s junior year hasn\'t started yet.'; }
        else if (res.phase === 'junior') { note = 'Sign-ups open when the junior season ends, ' + T.fmt(res.opens) + '. Look around and plan: Nike takes 70 Rep.'; }
        else if (res.phase === 'summer') { note = ctx.me ? (m && m.pick ? 'You\'re signed up for the ' + m.pick.name + '.' : 'Pick your camp below. One camp a summer; you can switch until yours starts.') : '<a href="#login/camps">Log in</a> to sign up for a camp.'; }
        else { note = 'The camps are over. Their results are below, and their offers are on each player\'s Career tab.'; }
        $('cp-note').innerHTML = note;

        var opts = {};
        if (m) { m.options.forEach(function (o) { opts[o.key] = o; }); }
        $('cp-list').innerHTML = res.camps.map(function (c) { return card(c, m ? opts[c.key] : null, m); }).join('');

        $('cp-mine-wrap').hidden = !m || res.phase === 'before';
        if (m) { $('cp-mine').innerHTML = mineHtml(m); }

        var any = res.report.some(function (r) { return r.camp && r.camp.grade; });
        $('cp-report-note').textContent = any ? '(SAMPLE): PICKED BY THE SAMPLE' : '';
        $('cp-report').innerHTML = '<thead><tr><th scope="col">PLAYER</th><th scope="col">CAMP</th><th scope="col">WEEK</th>' +
          '<th scope="col" class="num">MIN</th><th scope="col" class="num">PTS</th><th scope="col" class="num">REB</th><th scope="col" class="num">AST</th><th scope="col">OFFERS</th></tr></thead><tbody>' +
          (res.report.length ? res.report.map(function (r) {
            var c = r.camp;
            var mineRow = ctx.me === r.id;
            if (!c || !c.grade) {
              var what = c ? c.name + ' (' + span(c.dates) + ')' : (mineRow ? 'Not picked yet' : '—');
              return '<tr' + (mineRow ? ' class="row-mark"' : '') + '><th scope="row"><a href="#' + r.id + '">' + ui.esc(r.name) + '</a></th><td colspan="7" class="muted">' + ui.esc(what) + '</td></tr>';
            }
            return '<tr' + (mineRow ? ' class="row-mark"' : '') + '><th scope="row"><a href="#' + r.id + '">' + ui.esc(r.name) + '</a></th>' +
              '<td class="nowrap">' + ui.esc(c.short) + (c.sample ? ' <span class="muted">(sample)</span>' : '') + '</td><td>' + gradeChip(c.grade) + '</td>' +
              '<td class="num">' + c.avg.min + '</td><td class="num">' + c.avg.pts + '</td><td class="num">' + c.avg.reb + '</td><td class="num">' + c.avg.ast + '</td>' +
              '<td>' + (c.offers.length ? c.offers.map(function (o) { return ui.esc(o.name); }).join(', ') : '<span class="muted">—</span>') + '</td></tr>';
          }).join('') : '<tr><td colspan="8" class="muted">Nobody has been to camp yet.</td></tr>') + '</tbody>';
      });
    }

    $('cp-list').addEventListener('click', function (e) {
      var b = e.target.closest('[data-camp]');
      if (!b) { return; }
      b.disabled = true;
      data.signUpCamp(ctx.me, b.getAttribute('data-camp')).then(function (res) {
        ui.toast('CAMPS.EXE', 'You\'re signed up for the <b>' + ui.esc(res.camp.name) + '</b>, ' + span(res.dates) + ' (' + ui.esc(res.camp.where) + ').', 'camp');
        return draw();
      }, function (err) { b.disabled = false; ui.toast('CAMPS.EXE', ui.esc(err.message), 'camp'); });
    });

    draw();
  } });
}());
