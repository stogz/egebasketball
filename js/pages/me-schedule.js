/* ==========================================================================
   EGE '99: Player Dashboard, Home: the schedule
   For who doesn't care for tables: this season on a calendar, who they play
   and how it went, in his three best numbers. Tap a game and it opens in a
   pop-up, where you can put a booster on it if it's still to come.
   js/pages/me-home.js puts it on the page:

     EGE.dashboard.schedule.html                         the widget, empty
     EGE.dashboard.schedule.run(widget, get, signal)
       get(): resolves to { today, games (EGE.data.getSchedule()'s) } and, on
       your own page only, { boosters: how many you have of each, limit: how
       many a season, place(key, kind), peel(key) }. Asked again after a
       booster is put on or taken off

   A team without a logo (high schools, colleges) gets its three letters in a
   colour of its own.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var T = EGE.timeline;
  var esc = EGE.ui.esc;
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  /* --- one game -------------------------------------------------------------- */

  /* his best three: what counts most in a Hoop score (js/pages/me-stats.js), in the usual order */
  var STATS = [['PTS', 1, function (b) { return b.pts; }], ['REB', 1.2, function (b) { return b.oreb + b.dreb; }], ['AST', 1.5, function (b) { return b.ast; }],
    ['STL', 3, function (b) { return b.stl; }], ['BLK', 3, function (b) { return b.blk; }]];
  function best(box) {
    var all = STATS.map(function (s, i) { var n = s[2](box); return { label: s[0], n: n, worth: n * s[1], i: i }; });
    var top = all.slice().sort(function (a, b) { return b.worth - a.worth || a.i - b.i; }).slice(0, 3).filter(function (s) { return s.n; });
    return (top.length ? top : all.slice(0, 1)).sort(function (a, b) { return a.i - b.i; });
  }
  function played(g) { return g.played && g.box && g.box.sec > 0; }

  var CREST = ['blue', 'cyan', 'purple', 'pink', 'red', 'orange', 'yellow'];
  function logo(g) {
    if (g.logo) { return '<img class="crest" src="' + esc(g.logo) + '" alt="" draggable="false">'; }
    var n = 0;
    for (var i = 0; i < g.oppName.length; i += 1) { n += g.oppName.charCodeAt(i) * (i + 1); }
    return '<span class="crest crest--drawn" data-color="' + CREST[n % CREST.length] + '" aria-hidden="true">' + esc(g.opp) + '</span>';
  }

  /* a small square for what was going on: a booster, a hot streak, an injury */
  var BOOST = { holo: 'pink', gold: 'yellow', silver: 'blue' };
  function mark(color, icon, words) { return '<span class="mark" data-color="' + color + '">' + EGE.icon(icon, 12) + (words ? '<span>' + words + '</span>' : '') + '</span>'; }
  function marks(g, words) {
    return (g.booster ? mark(BOOST[g.booster], 'booster', words && EGE.data.boosters[g.booster].mult) : '') +
      (g.streaks || []).map(function (s) { return mark('orange', 'hot-streak', words && EGE.streaks.tiers[s.tier].label + ' ' + EGE.streaks.skill[s.skill].short); }).join('') +
      (g.played && !played(g) ? mark('red', 'injury', words && 'Out') : '');
  }
  /* the same in words, for a screen reader */
  function spoken(g) {
    return T.fmt(T.parse(g.date), false) + ', ' + (g.home ? 'vs ' : 'at ') + g.oppName + (g.played ? ', ' + (g.won ? 'won ' : 'lost ') + g.us + ' to ' + g.them +
      (played(g) ? ', ' + best(g.box).map(function (s) { return s.n + ' ' + s.label; }).join(', ') : ', didn’t play') : '') +
      (g.booster ? ', ' + EGE.data.boosters[g.booster].name : '') + (g.streaks || []).map(function (s) { return ', ' + EGE.streaks.label(s) + ' streak'; }).join('');
  }

  /* --- the pop-up ------------------------------------------------------------ */

  function far(days) { return days === 0 ? 'today' : days === 1 ? 'tomorrow' : days > 0 ? 'in ' + days + ' days' : ''; }
  /* one game, all of it. got: what get() gave. say: what went wrong, if anything did */
  function inside(g, got, busy, say) {
    var on = T.parse(g.date);
    var sub = g.played ? '<span class="' + (g.won ? 'won">Won' : 'lost">Lost') + '</span> ' + g.us + '–' + g.them
      : (g.record ? g.record.join('–') : g.home ? 'At home' : 'On the road') + ' <span class="dim">· ' + far(T.daysBetween(T.parse(got.today), on)) + '</span>';
    var chips = marks(g.played ? g : Object.assign({}, g, { booster: null }), true);      /* one to come says so below */
    return '<header class="widget__head">' + EGE.icon('schedule') + '<h2 class="widget__title">' + DAYS[on.getUTCDay()] + ', ' + T.fmt(on, false) + '</h2>' +
      '<button class="widget__btn" type="button" data-shut aria-label="Close" title="Close"><span>' + EGE.icon('close', 12) + '</span></button></header>' +
      '<div class="game">' + logo(g) + '<div><p class="game__opp">' + (g.home ? 'vs ' : '@ ') + esc(g.nick || g.oppName) + '</p><p>' + sub + '</p></div>' +
      (chips ? '<p class="game__marks">' + chips + '</p>' : '') +
      (!g.played ? (got.boosters && g.key != null ? '<div class="game__boost">' + booster(g, got, busy) + '</div>' : '')
        : played(g) ? '<dl class="game__best">' + best(g.box).map(function (s) { return '<div><dt>' + s.label + '</dt><dd>' + s.n + '</dd></div>'; }).join('') + '</dl>'
          : '<p class="dim">' + (g.out ? 'Out: ' + esc(g.out.toLowerCase()) : 'Didn’t play') + '</p>') +
      '<p class="game__say" role="status">' + esc(say) + '</p></div>';
  }
  function booster(g, got, busy) {
    var off = busy ? ' disabled' : '';
    var kinds = EGE.data.boosters;
    if (g.booster) {
      return '<p>' + kinds[g.booster].name + ' is on</p><button class="buy" type="button" data-peel data-color="' + BOOST[g.booster] + '"' + off + '><b>Take off</b></button>';
    }
    var on = got.games.filter(function (x) { return x.booster; }).length;
    if (on >= got.limit) { return '<p>All ' + got.limit + ' boosters used this season</p>'; }
    if (!Object.keys(BOOST).some(function (k) { return got.boosters[k]; })) { return '<p>No boosters to use</p><a class="buy" href="#me/progression"><b>Get one</b></a>'; }
    return '<p>Use a booster <span class="dim">' + on + ' of ' + got.limit + ' used</span></p>' + ['silver', 'gold', 'holo'].map(function (k) {
      var n = got.boosters[k] || 0;
      return '<button class="buy" type="button" data-place="' + k + '" data-color="' + BOOST[k] + '"' + (n ? off : ' disabled') + ' aria-label="Put a ' + kinds[k].mult + ' booster on this game, you have ' + n + '"><b>' + kinds[k].mult + '</b> <span>' + n + ' left</span></button>';
    }).join('');
  }

  /* --- the calendar ---------------------------------------------------------- */

  function monthOf(iso) { return iso.slice(0, 7); }
  function day(iso, month, g, today) {
    var n = Number(iso.slice(8));
    var look = 'day' + (monthOf(iso) === month ? '' : ' day--other') + (iso === today ? ' day--today' : '');
    var top = '<span class="day__n">' + n + '</span>';
    if (!g) { return '<div class="' + look + '">' + top + '</div>'; }
    return '<button type="button" class="' + look + ' day--game' + (g.played ? (g.won ? ' day--won' : ' day--lost') : ' day--next') + '" data-day="' + iso + '" aria-haspopup="dialog" aria-label="' + esc(spoken(g)) + '">' +
      '<span class="day__top">' + top + '<span class="day__opp">' + (g.home ? 'vs ' : '@ ') + esc(g.opp) + '</span><span class="day__marks">' + marks(g) + '</span></span>' +
      '<span class="day__mid">' + logo(g) + '<span class="day__best">' + (played(g) ? best(g.box).map(function (s) { return '<span><b>' + s.n + '</b> ' + s.label + '</span>'; }).join('')
        : g.played ? '<span>Out</span>' : g.record ? '<span>' + g.record.join('–') + '</span>' : '') + '</span></span>' +
      '<span class="day__end">' + (g.played ? '<b class="' + (g.won ? 'won">W' : 'lost">L') + '</b><span class="day__score"> ' + g.us + '–' + g.them + '</span>'
        : '<span class="day__where">' + (g.home ? 'vs' : '@') + '</span>') + '</span></button>';
  }
  /* whole weeks, Sunday to Saturday. Never fewer than five, so most months are
     as tall. When the next game is in a month's first week, the week before is
     there too: how the last ones went is what you want beside it */
  function grid(month, games, today, next) {
    var first = T.parse(month + '-01');
    var from = T.addDays(first, -first.getUTCDay());
    if (next && monthOf(next.date) === month && T.daysBetween(from, T.parse(next.date)) < 7) { from = T.addDays(from, -7); }
    var by = {};
    games.forEach(function (g) { by[g.date] = g; });
    var out = DAYS.map(function (d) { return '<span class="cal__day">' + d + '</span>'; }).join('');
    for (var i = 0; i < 35 || i % 7 || monthOf(T.iso(T.addDays(from, i))) === month; i += 1) {
      var iso = T.iso(T.addDays(from, i));
      out += day(iso, month, by[iso], today);
    }
    return out;
  }

  /* --- the widget ------------------------------------------------------------ */

  function run(widget, get, signal) {
    var body = widget.querySelector('[data-schedule]');
    var pop = document.createElement('dialog');
    var got;
    var month = null;
    var open = '';         /* the day of the game in the pop-up */
    var busy = false;
    var say = '';

    pop.className = 'pop';
    body.after(pop);

    function game(iso) { return got.games.filter(function (g) { return g.date === iso; })[0]; }
    function draw() {
      if (!got.games.length) { body.innerHTML = '<p class="empty">No games on the schedule yet.</p>'; return; }
      var next = got.games.filter(function (g) { return !g.played; })[0] || null;
      var months = got.games.map(function (g) { return monthOf(g.date); }).filter(function (m, i, all) { return all.indexOf(m) === i; });
      month = month || monthOf((next || got.games[got.games.length - 1]).date);
      var at = months.indexOf(month);
      var step = function (by, label) {
        return '<button class="step__go" type="button" data-month="' + (months[at + by] || '') + '" aria-label="' + label + '"' + (months[at + by] ? '' : ' disabled') + '>' + EGE.icon('back', 24) + '</button>';
      };
      body.innerHTML = '<div class="cal__bar"><div class="step">' + step(-1, 'The month before') + '<span class="step__at">' + MONTHS[Number(month.slice(5)) - 1] + ' ' + month.slice(0, 4) + '</span>' + step(1, 'The month after') + '</div>' +
        '<p class="cal__key">' + (got.boosters ? mark('yellow', 'booster', 'Booster') : '') + mark('orange', 'hot-streak', 'Hot streak') + mark('red', 'injury', 'Out') + '</p></div>' +
        '<div class="cal">' + grid(month, got.games, got.today, next) + '</div>';
    }
    function fill() {
      var g = game(open);
      pop.setAttribute('aria-label', T.fmt(T.parse(g.date), false) + ', ' + (g.home ? 'vs ' : 'at ') + g.oppName);
      pop.innerHTML = inside(g, got, busy, say);
    }
    /* what had the keyboard on it is drawn again: put it back */
    function focus(box, find) {
      var to = box.querySelector(find);
      if (to) { to.focus({ preventScroll: true }); }
    }
    function boost(what, then) {
      busy = true;
      say = '';
      fill();
      what.then(get).then(function (now) { got = now; }, function (e) { say = e.message; }).then(function () {
        busy = false;
        if (signal.aborted) { return; }
        draw();
        if (pop.open) { fill(); focus(pop, then); }
      });
    }

    body.addEventListener('click', function (e) {
      var button = e.target.closest('button');
      if (!button) { return; }
      if (button.hasAttribute('data-month')) {
        month = button.getAttribute('data-month');
        draw();
        focus(body, '[aria-label="' + button.getAttribute('aria-label') + '"]');
      } else if (!busy) {
        open = button.getAttribute('data-day');
        say = '';
        fill();
        pop.showModal();
      }
    });
    pop.addEventListener('click', function (e) {
      var button = e.target.closest('button');
      if (e.target === pop || (button && button.hasAttribute('data-shut'))) { pop.close(); return; }      /* the X, or next to it */
      if (!button || busy) { return; }
      var key = game(open).key;
      if (button.hasAttribute('data-peel')) { boost(got.peel(key), '[data-place]:enabled'); } else { boost(got.place(key, button.getAttribute('data-place')), '[data-peel]'); }
    });
    pop.addEventListener('close', function () { focus(body, '[data-day="' + open + '"]'); });

    get().then(function (now) {
      if (signal.aborted) { return; }
      got = now;
      draw();
    });
  }

  EGE.dashboard.schedule = {
    html: '<section class="widget" data-widget="me-schedule" data-icon="schedule" data-color="yellow" data-title="Schedule"><div data-schedule></div></section>',
    run: run
  };
}());
