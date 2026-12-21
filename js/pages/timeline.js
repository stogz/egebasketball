/* ==========================================================================
   EGE in the NBA: the timeline. #timeline
   Where the site is on the timeline (and the preview switcher until the
   league is live), the six's road season by season, any season's
   calendar, the drafts so far with the six in them, and the NBA's eras.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var T = EGE.timeline;
  var CFG = EGE.config;
  var $ = function (id) { return document.getElementById(id); };

  var LEVEL = { hs: 'HS', college: 'COLLEGE', nba: 'NBA', fa: 'FREE AGENT', future: 'NEXT', pre: '—' };
  var SHORT_CLASS = { Junior: 'JR', Senior: 'SR', Freshman: 'FR', Sophomore: 'SO' };

  function levelChip(level) {
    return '<span class="level-chip level-chip--' + level + '">' + (LEVEL[level] || level.toUpperCase()) + '</span>';
  }

  /* one season of one player's road, short enough for a grid cell */
  function roadCell(r) {
    if (!r) { return '<td class="muted">—</td>'; }
    var st = r.stage;
    var text;
    if (r.future) {
      text = '→ ' + st.short;
    } else if (st.level === 'hs' || st.level === 'college') {
      text = (SHORT_CLASS[st.classYear] || st.classYear) + ' · ' + r.team.short;
    } else if (st.level === 'nba') {
      text = r.team.short + ' · YR ' + st.seasonsInNba;
    } else {
      text = st.label;
    }
    return '<td class="road__cell road__cell--' + (r.future ? 'future' : st.level) + (r.now ? ' is-now' : '') + (r.later ? ' road__cell--later' : '') + '" title="' +
      ui.esc(r.season + ': ' + (r.future ? st.label : st.label + ', ' + r.team.name)) + '">' + ui.esc(text) + '</td>';
  }

  EGE.view('timeline', { title: 'Timeline', tab: '', mount: function (ctx) {
    var season = ctx.season;

    /* --- where the site is -------------------------------------------------- */
    var facts = [['DATE', season.dateLabel], ['SEASON', season.label], ['PHASE', season.phase],
      season.inSeason ? ['WEEK', String(season.week)] : ['NEXT', season.next ? T.fmt(season.next.date) + ': ' + season.next.label : '—'],
      ['PREVIEW', season.preview]];
    $('tl-now').innerHTML = facts.map(function (f) {
      return '<div class="fact"><span class="fact__label">' + f[0] + '</span><span class="fact__value">' + ui.esc(f[1]) + '</span></div>';
    }).join('');

    $('pv-list').innerHTML = T.previews.map(function (p) {
      var on = p.key === season.previewKey;
      return '<button type="button" class="preview-list__item" data-preview="' + p.key + '" aria-pressed="' + on + '">' +
        '<span class="preview-list__date">' + ui.esc(T.fmt(T.parse(p.date))) + '</span>' +
        '<span class="preview-list__label">' + ui.esc(p.label) + '</span>' +
        (on ? '<span class="chip-live">SHOWING</span>' : '') + '</button>';
    }).join('');
    /* live: the admin sets the date for everyone */
    var locked = EGE.neon && EGE.neon.live && !EGE.auth.isAdmin();
    if (locked) {
      Array.prototype.forEach.call(document.querySelectorAll('#pv-list [data-preview]'), function (b) { b.disabled = true; });
      $('preview').querySelector('.note-95').textContent = 'The admin sets the site\'s date for everyone. This is where the league is now.';
    }
    $('pv-list').addEventListener('click', function (e) {
      if (locked) { return; }
      var b = e.target.closest('[data-preview]');
      if (!b || b.getAttribute('aria-pressed') === 'true') { return; }
      b.disabled = true;
      data.setPreview(b.getAttribute('data-preview')).then(function () {
        /* every page reads the date at load, so start fresh */
        location.hash = '#timeline/preview';
        location.reload();
      }, function (err) { b.disabled = false; ui.toast('Timeline', ui.esc(err.message), 'warning'); });
    });

    /* --- the road ------------------------------------------------------------ */
    data.listPlayers().then(function (players) {
      return Promise.all(players.map(function (p) { return data.getCareer(p.id); })).then(function (careers) {
        var years = [];
        careers.forEach(function (c) { c.road.forEach(function (r) { if (years.indexOf(r.year) === -1) { years.push(r.year); } }); });
        years.sort();
        $('road-note').textContent = 'CLASS OF ' + T.classOf;
        $('road-table').innerHTML = '<thead><tr><th scope="col">PLAYER</th>' + years.map(function (y) {
          return '<th scope="col"' + (y === CFG.year ? ' class="is-now"' : '') + '>' + T.seasonLabel(y) + '</th>';
        }).join('') + '</tr></thead><tbody>' + careers.map(function (c, i) {
          var p = players[i];
          var by = {};
          c.road.forEach(function (r) { by[r.year] = r; });
          return '<tr><th scope="row" class="nowrap"><a href="#' + p.id + '">' + ui.esc(p.name) + '</a></th>' +
            years.map(function (y) { return roadCell(by[y]); }).join('') + '</tr>';
        }).join('') + '</tbody>';
      });
    });

    /* --- calendar --------------------------------------------------------------- */
    var calSel = $('cal-season');
    var opts = '';
    for (var y = T.first; y <= T.last; y += 1) {
      opts += '<option value="' + y + '"' + (y === CFG.year ? ' selected' : '') + '>' + T.seasonLabel(y) + '</option>';
    }
    calSel.innerHTML = opts;
    function drawCalendar() {
      var yr = Number(calSel.value);
      var list = T.calendar(yr);
      var today = false;
      var rows = [];
      list.forEach(function (e) {
        if (!today && e.date > CFG.date && list[0].date <= CFG.date) {
          today = true;
          rows.push('<tr class="is-picking"><td class="nowrap">' + ui.esc(T.fmt(CFG.date)) + '</td><td></td><td><b>TODAY</b></td></tr>');
        }
        rows.push('<tr' + (e.date < CFG.date ? ' class="is-past"' : '') + '><td class="nowrap">' + ui.esc(T.fmt(e.date)) + '</td><td>' +
          levelChip(e.level) + '</td><td>' + ui.esc(e.label) + '</td></tr>');
      });
      $('cal-count').textContent = list.length + ' DATES';
      $('cal-table').innerHTML = '<thead><tr><th scope="col">DATE</th><th scope="col">LEVEL</th><th scope="col">WHAT</th></tr></thead><tbody>' +
        rows.join('') + '</tbody>';
    }
    calSel.addEventListener('change', drawCalendar);
    drawCalendar();

    /* --- drafts ------------------------------------------------------------------- */
    var drSel = $('dr-year');
    var held = [];
    for (var dy = T.firstDraft; dy <= T.last + 1; dy += 1) {
      if (CFG.date >= T.nba(dy - 1).draft.date) { held.push(dy); }
    }
    var next = held.length ? held[held.length - 1] + 1 : T.firstDraft;
    drSel.innerHTML = held.map(function (d) { return '<option value="' + d + '">' + d + '</option>'; }).join('') +
      (next <= T.last + 1 ? '<option value="' + next + '">' + next + ' (next)</option>' : '');
    drSel.value = String(held.length ? held[held.length - 1] : next);

    function upcoming(d) {
      var n = T.nba(d - 1);
      var f = [['DRAFT', T.fmt(n.draft.date)], ['EARLY ENTRY BY', T.fmt(n.draft.earlyEntry)], ['WITHDRAW BY', T.fmt(n.draft.withdraw)],
        ['LOTTERY', T.fmt(n.lottery.date)], ['PICKS', n.draft.picks + ' in 2 rounds'], ['LOTTERY TEAMS', n.lottery.teams + ', top 3 drawn']];
      $('dr-count').textContent = 'NOT YET';
      $('dr-body').innerHTML = '<div class="facts" style="margin:0 8px">' + f.map(function (x) {
        return '<div class="fact"><span class="fact__label">' + x[0] + '</span><span class="fact__value">' + ui.esc(x[1]) + '</span></div>';
      }).join('') + '</div><p class="note-95" style="margin:8px">' + (d === T.firstDraft
        ? 'The first draft the six can enter. A freshman can declare as an early entrant by the deadline and take his name back once, by the withdrawal date, as long as he hasn\'t signed with an agent.'
        : 'Early entrants declare by the deadline and can withdraw by the later date. Anyone still in school after four seasons is in it automatically.') +
        (n.draft.ageRule ? ' From 2006 a player has to be 19 and a year out of high school.' : '') + '</p>';
    }

    /* REAL: where a real prospect really went (UD: undrafted) */
    function pickRow(r, real) {
      var p = r.player;
      var name = r.six ? '<a href="#' + p.six + '"><b>' + ui.esc(p.name) + '</b></a>' : ui.esc(p.name);
      var was = '';
      if (real) {
        var moved = !p.realPick ? '' : (r.pick < p.realPick ? ' class="num win"' : (r.pick > p.realPick ? ' class="num loss"' : ' class="num"'));
        was = '<td' + (moved || ' class="num"') + '>' + (p.realPick || '<span class="muted">UD</span>') + '</td>';
      }
      return '<tr' + (r.six ? ' class="is-picking"' : '') + '><td class="num">' + r.pick + '</td><td class="nowrap" title="' + ui.esc(r.team.full) + '">' + ui.esc(r.team.abbr) +
        '</td><td class="nowrap">' + name + '</td><td>' + ui.esc(p.pos) + '</td><td class="num">' + p.age + '</td><td class="num">' + p.ovr + '</td>' + was + '</tr>';
    }

    function drawDraft() {
      var d = Number(drSel.value);
      if (held.indexOf(d) === -1) { upcoming(d); return; }
      $('dr-body').innerHTML = '<p class="soft-95" style="margin:8px">Running the ' + d + ' draft…</p>';
      data.getDraft(d).then(function (res) {
        var r1 = res.picks.filter(function (r) { return r.round === 1; });
        var r2 = res.picks.filter(function (r) { return r.round === 2; });
        var real = !!res.real;
        var six = real ? res.six : res.picks.filter(function (r) { return r.six; });
        var row = function (r) { return pickRow(r, real); };
        $('dr-count').textContent = real ? 'REAL CLASS' : (six.length ? six.length + ' OF THE SIX' : 'NONE OF THE SIX');
        var head = '<thead><tr><th scope="col" class="num">NO.</th><th scope="col">TEAM</th><th scope="col">PLAYER</th><th scope="col">POS</th>' +
          '<th scope="col" class="num">AGE</th><th scope="col" class="num">OVR</th>' +
          (real ? '<th scope="col" class="num" title="Where he really went (UD: undrafted)">REAL</th>' : '') + '</tr></thead>';
        var note = real
          ? 'The real ' + d + ' class, rated from their real rookie seasons. Front offices pick from scouting reports (mostly where each player really went, a little of what he was), never from how his career turned out, and each still picks by its own mode and needs. REAL is where he really went: green if he went higher here, red if lower.' +
            (six.length ? ' The six aren\'t in the real drafts yet. Their placeholder spots: ' + six.map(function (x) {
              return '<a href="#' + x.id + '">' + ui.esc(x.name) + '</a> No. ' + x.pick + ' ' + ui.esc(x.team.abbr);
            }).join(', ') + '.' : '')
          : 'Sample draft class: made-up prospects until the real ' + d + ' class is loaded. Every pick is made by that front office, with its own mode and needs.';
        $('dr-body').innerHTML =
          '<h3 class="lbl" style="margin:4px 8px;font-size:20px">Lottery · ' + T.fmt(T.nba(d - 1).lottery.date) + '</h3>' +
          '<div class="well table-wrap"><table class="table-95 table-95--compact"><thead><tr><th scope="col" class="num">SEED</th><th scope="col">TEAM</th>' +
          '<th scope="col" class="num">W-L</th><th scope="col" class="num">ODDS AT NO. 1</th><th scope="col" class="num">PICK</th></tr></thead><tbody>' +
          res.lottery.map(function (l) {
            var moved = l.pick < l.seed ? ' class="win"' : (l.pick > l.seed ? ' class="loss"' : '');
            return '<tr><td class="num">' + l.seed + '</td><td class="nowrap">' + ui.esc(l.team.full) + '</td><td class="num">' + l.team.w + '-' + l.team.l +
              '</td><td class="num">' + (l.odds / 10).toFixed(1) + '%</td><td class="num"' + moved + '>' + l.pick + '</td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<h3 class="lbl" style="margin:8px 8px 4px;font-size:20px">First round · ' + T.fmt(T.nba(d - 1).draft.date) + '</h3>' +
          '<div class="well table-wrap"><table class="table-95 table-95--compact">' + head + '<tbody>' + r1.map(row).join('') + '</tbody></table></div>' +
          '<details style="margin:8px"><summary style="cursor:pointer">Second round</summary><div class="well table-wrap"><table class="table-95 table-95--compact">' +
          head + '<tbody>' + r2.map(row).join('') + '</tbody></table></div></details>' +
          '<p class="soft-95" style="margin:8px">' + note + '</p>';
      }, function (err) {
        $('dr-body').innerHTML = '<p style="margin:8px">' + ui.esc(err.message) + '</p>';
      });
    }
    drSel.addEventListener('change', drawDraft);
    drawDraft();

    /* --- the NBA by season ----------------------------------------------------------- */
    var I = EGE.identities;
    var rows = [];
    for (var s = T.first; s <= T.last; s += 1) {
      var events = T.events.filter(function (e) { return e[0] === s; }).map(function (e) { return ui.esc(e[2]); }).join(' ');
      if (s < T.nbaFirst) {
        rows.push('<tr' + (s === CFG.year ? ' class="is-picking"' : '') + '><th scope="row" class="nowrap">' + T.seasonLabel(s) + '</th>' +
          '<td colspan="6" class="muted">The six in high school</td><td>' + events + '</td></tr>');
        continue;
      }
      var n = T.nba(s);
      var three = 0;
      var twoBig = 0;
      if (s >= I.seasons.first && s <= I.seasons.last) {
        I.league(s).forEach(function (t) {
          if (t.identity.offense.key === 'three_volume') { three += 1; }
          if (t.identity.spacing.key === 'two_big') { twoBig += 1; }
        });
      }
      rows.push('<tr' + (s === CFG.year ? ' class="is-picking"' : '') + '><th scope="row" class="nowrap">' + T.seasonLabel(s) + '</th>' +
        '<td class="num">' + n.teams + '</td><td class="num">' + n.games + (n.lockout ? '*' : '') + '</td><td class="nowrap">' + T.fmt(n.opening) + '</td>' +
        '<td class="num">' + n.lottery.teams + '</td><td class="num">' + three + '</td><td class="num">' + twoBig + '</td><td>' + events + '</td></tr>');
    }
    $('era-table').innerHTML = '<thead><tr><th scope="col">SEASON</th><th scope="col" class="num">TEAMS</th><th scope="col" class="num">GAMES</th>' +
      '<th scope="col">OPENING NIGHT</th><th scope="col" class="num">LOTTERY</th><th scope="col" class="num">3PT OFFENSES</th>' +
      '<th scope="col" class="num">TWO-BIG</th><th scope="col">WHAT CHANGED</th></tr></thead><tbody>' + rows.join('') +
      '</tbody><tfoot><tr><td colspan="8" class="soft-95">* Lockout season.</td></tr></tfoot>';
  } });
}());
