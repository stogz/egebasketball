/* ==========================================================================
   EGE in the NBA: the class rankings. #rankings  (#rankings/six, #rankings/class)
   The six in the real high-school class of 1997 (js/prospects.js): where
   each of them stands in the nation, in his state and at his position, who
   you have to pass next (yours, when you're logged in), and the whole list.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var T = EGE.timeline;
  var $ = function (id) { return document.getElementById(id); };

  /* the list opens on this many (all of a state or a position) */
  var SHORT = 30;
  var POS = { PG: 'point guard', SG: 'shooting guard', SF: 'small forward', PF: 'power forward', C: 'center' };

  function feet(inches) { return inches ? Math.floor(inches / 12) + '\'' + (inches % 12) + '"' : '—'; }
  function stars(n) { return n ? '<span class="stars" role="img" aria-label="' + n + ' of 5 stars">' + '★★★★★'.slice(0, n) + '</span>' : '—'; }
  function fact(label, html) { return '<div class="fact"><span class="fact__label">' + label + '</span><span class="fact__value">' + html + '</span></div>'; }
  function where(o) { return ui.esc(o.city ? o.school + ', ' + o.city : o.school); }
  function name(o) { return o.six ? '<a href="#' + o.id + '"><b>' + ui.esc(o.name) + '</b></a>' : ui.esc(o.name); }

  /* the next players to pass on one list */
  function nextTable(title, rank, list, empty) {
    return '<div class="stack" style="gap:6px"><h3 class="lbl" style="margin:0;font-size:20px;color:#000">' + ui.esc(title) + '</h3>' +
      (list && list.length ? '<div class="well table-wrap"><table class="table-95 table-95--compact"><thead><tr><th scope="col">RANK</th><th scope="col">PLAYER</th><th scope="col">SCHOOL</th><th scope="col" class="num">YOU NEED</th></tr></thead><tbody>' +
        list.map(function (o) {
          return '<tr><td class="nowrap" title="In the nation">' + ui.esc(o.text) + '</td><th scope="row">' + name(o) + ' <span class="muted">' + o.pos + '</span></th><td>' + where(o) + (o.state ? ', ' + o.state : '') + '</td>' +
            '<td class="num nowrap">' + (o.gap == null ? 'one of the six' : '+' + o.gap.toFixed(1) + ' Rep') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p style="margin:0">' + empty + '</p>') + '</div>';
  }

  function mineHtml(m) {
    var s = m.standing;
    var facts = fact('NATION', ui.esc(s.nation.text)) +
      fact(s.state ? ui.esc(s.stateName.toUpperCase()) : 'STATE', s.state ? ui.esc(s.inState.text) : 'No school yet') +
      fact('AT ' + s.pos, ui.esc(s.position.text)) +
      fact('STARS', stars(s.stars)) +
      fact('STATE BONUS', s.state ? '+' + s.bonus.toFixed(1) + ' Rep' : '—');
    var pay;
    if (m.final) {
      pay = 'High school is over, so this is where the class finished.';
    } else if (!s.state) {
      pay = 'You\'re in the national and position rankings. Your state ranking, and the Rep it pays, starts once you\'ve picked a high school.';
    } else if (s.inState.rank === 1) {
      pay = 'You\'re the top player in ' + ui.esc(s.stateName) + '. That\'s worth +' + s.bonus.toFixed(1) + ' Rep, and it\'s yours for as long as you stay there.';
    } else if (s.bonus > 0) {
      pay = 'Your place in ' + ui.esc(s.stateName) + ' is worth +' + s.bonus.toFixed(1) + ' Rep. No. 1 in the state would be worth +' + m.top.toFixed(1) + '.';
    } else {
      pay = 'The top ' + s.depth + ' in ' + ui.esc(s.stateName) + ' get extra Rep for it, the most for No. 1. You\'re about ' + m.toBonus.toFixed(1) + ' Rep away.';
    }
    var t = m.targets;
    if (m.final) { return '<div class="facts facts--big">' + facts + '</div><p style="margin:0">' + pay + '</p>'; }
    var up = 'Rep moves with every game you play and the camp you pick. Pass the players below and your rank goes up.';
    return '<div class="facts facts--big">' + facts + '</div><p style="margin:0">' + pay + ' ' + up + '</p>' +
      nextTable('Next in the nation', s.nation, t.nation, 'Nobody. You\'re the No. 1 player in the country.') +
      (s.state ? nextTable('Next in ' + s.stateName, s.inState, t.state, s.inState.rank === 1 ? 'Nobody. You\'re No. 1 in ' + ui.esc(s.stateName) + '.' : 'Nobody on the list from here is ahead of you, but there are others who aren\'t on it.') : '') +
      nextTable('Next at ' + POS[s.pos], s.position, t.position, 'Nobody. You\'re the No. 1 ' + POS[s.pos] + ' in the country.');
  }

  function sixTable(res, me) {
    return '<thead><tr><th scope="col">PLAYER</th><th scope="col">SCHOOL</th><th scope="col">NATION</th><th scope="col">STATE</th><th scope="col">POSITION</th><th scope="col">STARS</th></tr></thead><tbody>' +
      res.six.map(function (o) {
        var s = o.standing;
        return '<tr' + (o.id === me ? ' class="row-mark"' : '') + '><th scope="row" class="nowrap"><a href="#' + o.id + '">' + ui.esc(o.name) + '</a></th><td>' + ui.esc(o.school) + '</td><td class="nowrap">' + ui.esc(s.nation.text) + '</td>' +
          '<td class="nowrap">' + (s.state ? ui.esc(s.inState.text) + ' <span class="muted">' + s.state + '</span>' : '—') + '</td>' +
          '<td class="nowrap">' + ui.esc(s.position.text) + ' <span class="muted">' + s.pos + '</span></td><td class="nowrap">' + stars(s.stars) + '</td></tr>';
      }).join('') + '</tbody>';
  }

  EGE.view('rankings', { title: 'Class rankings', tab: 'league', section: 'rankings', mount: function (ctx, arg, signal) {
    data.getRankings(ctx.me).then(function (res) {
      if (signal.aborted) { return; }
      var started = res.status !== 'before';
      $('rk-now').textContent = res.status === 'final' ? 'FINAL' : (started ? T.fmt(EGE.config.date).toUpperCase() : 'NOT STARTED');
      $('rk-mine').innerHTML = res.mine ? mineHtml(res.mine)
        : '<p style="margin:0">' + (started ? '<a href="#login/rankings">Log in</a> to see who you have to pass next.' : 'The six join the rankings when their junior year starts.') + '</p>';
      $('six').hidden = !started;
      $('rk-six').innerHTML = sixTable(res, ctx.me);

      /* the list, by state and by position */
      var state = $('rk-state');
      var pos = $('rk-pos');
      var has = {};
      res.board.forEach(function (o) { if (o.state) { has[o.state] = (has[o.state] || 0) + 1; } });
      state.innerHTML = '<option value="">All states</option>' + Object.keys(has).sort(function (a, b) { return res.states[a] < res.states[b] ? -1 : 1; })
        .map(function (st) { return '<option value="' + st + '">' + ui.esc(res.states[st]) + ' (' + has[st] + ')</option>'; }).join('');
      pos.innerHTML = '<option value="">All positions</option>' + Object.keys(POS).map(function (p) { return '<option value="' + p + '">' + p + '</option>'; }).join('');
      var all = false;
      function drawList() {
        var rows = res.board.filter(function (o) { return (!state.value || o.state === state.value) && (!pos.value || o.pos === pos.value); });
        $('rk-count').textContent = rows.length + ' PLAYERS';
        var cut = !all && !state.value && !pos.value && rows.length > SHORT;
        $('rk-more').hidden = !cut;
        $('rk-more').textContent = 'Show all ' + rows.length;
        if (cut) { rows = rows.slice(0, SHORT); }
        $('rk-list').innerHTML = '<thead><tr><th scope="col">NATION</th><th scope="col">PLAYER</th><th scope="col">POS</th><th scope="col">HT</th><th scope="col">HIGH SCHOOL</th><th scope="col">STATE</th><th scope="col">STARS</th><th scope="col">COLLEGE</th><th scope="col">HONORS</th></tr></thead><tbody>' +
          (rows.length ? rows.map(function (o) {
            return '<tr' + (o.six ? ' class="row-mark"' : '') + '><td class="nowrap">' + ui.esc(o.text) + '</td><th scope="row" class="nowrap">' + name(o) + '</th><td>' + o.pos + '</td><td>' + feet(o.height) + '</td><td class="nowrap">' + where(o) + '</td><td>' + (o.state || '—') + '</td>' +
              '<td class="nowrap">' + stars(o.stars) + '</td><td class="nowrap">' + ui.esc(o.college || '—') + '</td><td class="nowrap">' + ui.esc(o.honors || '') + '</td></tr>';
          }).join('') : '<tr><td colspan="9">Nobody on the list there.</td></tr>') + '</tbody>';
      }
      state.addEventListener('change', drawList);
      pos.addEventListener('change', drawList);
      $('rk-more').addEventListener('click', function () { all = true; drawList(); });
      drawList();
      $('rk-sources').innerHTML = res.sources.map(function (x) { return '<li>' + ui.esc(x) + '</li>'; }).join('');
      $('rk-ranked').textContent = res.ranked;
      if (/^(six|class)$/.test(arg)) { $(arg).scrollIntoView(); }
    });
  } });
}());
