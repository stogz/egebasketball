/* ==========================================================================
   EGE in the NBA: the data layer
   Every page reads and writes through EGE.data, and every call returns a
   Promise, so swapping the stubs for Neon later doesn't touch the pages.

   LIVE (js/neon.js, neon/schema.sql): the six's saves (XP, cash,
   purchases, boosters, sponsors, cards, streaks, camps) are rows in Neon,
   shared by everyone; yours is sent to the server whenever it changes. The
   league, the schedules and the six's starting ratings are worked out from
   seeds, the same in every browser, so they aren't stored.
   Every price and payout comes from js/economy.js.

   SAMPLE MODE (no Neon, or ?demo): the same, kept in this browser only
   (localStorage `ege.demo.v2`). "Reset sample data" in the footer clears it.

   STILL TO MOVE TO THE SERVER: the price checks. Each purchase is worked out
   here and the whole save is sent, so the server checks who is saving but
   not what they bought. The comments on each function name the Postgres
   function (RPC) that should take over.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var A = EGE.attributes;
  var X = EGE.economy;
  var S = EGE.sample;
  var T = EGE.timeline;
  var SCH = EGE.schools;
  var ST = EGE.streaks;
  var CP = EGE.camps;
  var CFG = EGE.config;

  /* v2: XP and cash replaced credits and diamonds, so v1 saves are ignored */
  var STORE_KEY = 'ege.demo.v2';

  var BOOSTERS = X.boosters;

  var PACKS = {
    standard: { id: 'standard', name: 'Standard pack', price: X.packPrices.standard, cards: 3, odds: { basic: 46, bronze: 30, silver: 15, gold: 6, diamond: 2, pink: 0.8, galaxy: 0.2 } },
    premium:  { id: 'premium', name: 'Premium pack', price: X.packPrices.premium, cards: 3, odds: { basic: 10, bronze: 30, silver: 30, gold: 18, diamond: 8, pink: 3, galaxy: 1 } }
  };

  /* --- sample ratings: the same every visit (seeded) ---------------------- */

  var seed = EGE.rng;

  /* how far each importance level at the player's lean position sits from
     his base: core skills high, skills his position ignores low */
  var LEAN = { 0: -15, 1: -7, 2: 0, 3: 7 };

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  /* the six's sample ratings at an overall (default: the rookie-season base) */
  var ratingCache = {};
  function baseRatings(p, target) {
    /* live: the blank slate. Every rating starts at 25 and moves only by
       what you buy or train (u.bumps), in every season */
    if (blank()) {
      var flat = {};
      A.list.forEach(function (a) { flat[a.key] = A.min; });
      return flat;
    }
    target = target == null ? p.base : target;
    var key = p.id + ':' + target;
    if (ratingCache[key]) { return Object.assign({}, ratingCache[key]); }
    var rnd = seed('ratings:' + p.id);
    var r = {};
    A.list.forEach(function (a) {
      r[a.key] = A.clamp(target + LEAN[a.weight[p.lean]] + Math.round(rnd() * 12 - 6));
    });
    /* shift every rating by the same amount so the overall lands on the
       player's base */
    function closest(from, which) {
      var best = null;
      for (var d = -15; d <= 15; d += 1) {
        var shifted = {};
        A.list.forEach(function (a) { shifted[a.key] = which(a) ? A.clamp(from[a.key] + d) : from[a.key]; });
        var miss = Math.abs(A.overall(shifted) - target) * 100 + Math.abs(d);
        if (!best || miss < best.miss) { best = { miss: miss, r: shifted }; }
      }
      return best.r;
    }
    r = closest(r, function () { return true; });
    /* then fine-tune with his minor skills, which move the overall less */
    r = closest(r, function (a) { return a.weight[p.lean] === 1; });
    ratingCache[key] = r;
    return Object.assign({}, r);
  }

  /* SAMPLE development: the overall each season, next to the rookie-season
     base (js/economy.js's ladder: a high-school junior around 50, a D-I
     freshman around 60, a star around 70) */
  var PATH = { 1995: -24, 1996: -19, 1997: -12, 1998: -6 };
  function baseAt(p, year) { return p.base + (year >= 1999 ? 0 : (PATH[year] != null ? PATH[year] : -24)); }

  /* --- this browser's saved changes ------------------------------------- */

  /* LIVE (js/neon.js): each player's part (state.users[id]) is his row in
     Neon's saves table; everyone reads all six, and a save sends only yours
     (the server refuses anyone else's). What a guest has read stays here. */
  var N = EGE.neon;
  function live() { return !!(N && N.live); }
  var GUEST_KEY = 'ege.guest.v1';

  /* the blank slate (live): all 25s, XP enough to buy up to about a 50
     overall (4,170 to 4,830 spent well, depending on position;
     tools/blank-slate.js), the sample cash, nothing else */
  var BLANK = { xp: 5000, cash: S.startCash };
  function blank() { return live(); }
  function isAdmin() { return !!(EGE.auth && EGE.auth.isAdmin()); }

  /* a change, saved all or nothing. Live (js/neon.js transact): on the
     newest copy, every row it touches in one request, done again on the
     newest copy if someone else saved one of them meanwhile; it resolves
     once the server has it. fn makes its changes and returns ok(..) or
     fail(..). Sample mode: run as it is. MINE: a player's own purchase
     (skips the first sync if the last one is a few seconds old). */
  function change(fn, opts) { return live() ? N.transact(fn, opts) : Promise.resolve().then(fn); }
  var MINE = { fresh: 4000 };
  /* save one of the six's players: yours, or (the admin, inside change())
     anyone's */
  function saveUser(state, id) {
    if (!live()) { save(state); return; }
    if (id === N.me) { save(state); } else { N.adminSavePlayer(id, state.users[id]); }
  }
  function saveAs(state, id) { saveUser(state, id); return ok(true); }
  /* one training session (buyPlan): +3, then the d12 */
  function trainOnce(u, attr) {
    u.training += 1;
    u.bumps[attr.key] = (u.bumps[attr.key] || 0) + X.TRAINING_GAIN;
    var roll = 1 + Math.floor(Math.random() * 12);
    var downside = '';
    if (roll === 1) {
      u.bumps[attr.key] -= X.TRAINING_GAIN;
      downside = 'Overtrained: ' + attr.label + ' −' + X.TRAINING_GAIN;
    } else if (roll <= 3) {
      var pick = A.list[Math.floor(Math.random() * A.list.length)];
      u.bumps[pick.key] = (u.bumps[pick.key] || 0) - 1;
      downside = 'Sore: ' + pick.label + ' −1';
    }
    log(u, 'training', attr.label + ' +' + X.TRAINING_GAIN + ' · rolled ' + roll, downside || 'Clean roll', downside ? 'bad' : 'good');
    return { label: attr.label, roll: roll, downside: downside };
  }
  /* the admin portal's changes (data.admin) */
  function adminUpdate(id, changes) {
    var p = find(id);
    if (!p) { return fail('No player with id ' + id); }
    var state = load();
    var u = user(state, id);
    var said = [];
    var num = function (v, lo, hi) { v = Math.round(Number(v)); return isFinite(v) ? clamp(v, lo, hi) : null; };
    if (changes.xp != null) { var xp = num(changes.xp, 0, 1e9); if (xp !== null && xp !== u.xp) { said.push('XP ' + X.fmtXp(u.xp) + ' → ' + X.fmtXp(xp)); u.xp = xp; } }
    if (changes.cash != null) { var cash = num(changes.cash, 0, 1e9); if (cash !== null && cash !== u.cash) { said.push('Cash ' + X.fmtCash(u.cash) + ' → ' + X.fmtCash(cash)); u.cash = cash; } }
    if (changes.repAdj != null) { var ra = num(changes.repAdj, -100, 100); if (ra !== null && ra !== (u.repAdj || 0)) { said.push('Rep adjustment ' + (ra > 0 ? '+' : '') + ra); u.repAdj = ra; } }
    if (changes.ratings) {
      /* a rating is the blank-slate (or sample) base plus u.bumps */
      var base = baseRatings(p, baseAt(p, CFG.year));
      Object.keys(changes.ratings).forEach(function (k) {
        if (base[k] == null) { return; }
        var v = num(changes.ratings[k], A.min, A.max);
        if (v === null) { return; }
        var b = v - base[k];
        if ((u.bumps[k] || 0) === b) { return; }
        if (b) { u.bumps[k] = b; } else { delete u.bumps[k]; }
        said.push(A.byKey[k].label + ' → ' + v);
      });
    }
    if (changes.boosters) {
      Object.keys(changes.boosters).forEach(function (k) {
        if (!BOOSTERS[k]) { return; }
        var n = num(changes.boosters[k], 0, 99);
        if (n === null || n === (u.boosters[k] || 0)) { return; }
        if (n) { u.boosters[k] = n; } else { delete u.boosters[k]; }
        said.push(BOOSTERS[k].name + 's → ' + n);
      });
    }
    if (!said.length) { return ok({ changed: false }); }
    log(u, 'admin', 'Admin: ' + said.join(', '), '', '');
    return saveAs(state, id).then(function () { return { changed: true, said: said }; });
  }
  function adminReset(id) {
    if (!find(id)) { return fail('No player with id ' + id); }
    var state = load();
    delete state.users[id];
    user(state, id);
    return saveAs(state, id).then(function () { return true; });
  }

  /* --- the admin's weeks (data.admin.weekStatus ... setDate) --------------------- */
  var WEEK_KEY = 'ege.week.v1';      /* sample mode: the week waiting on the admin, this browser */
  function getLeague(key) {
    if (live()) { return N.leagueState(key); }
    try { return (JSON.parse(window.localStorage.getItem(WEEK_KEY)) || {})[key] || null; } catch (e) { return null; }
  }
  function setLeague(key, value) {
    if (live()) { N.saveLeague(key, value); return; }
    var all = {};
    try { all = JSON.parse(window.localStorage.getItem(WEEK_KEY)) || {}; } catch (e) { all = {}; }
    all[key] = value;
    try { window.localStorage.setItem(WEEK_KEY, JSON.stringify(all)); } catch (e) { /* this visit only */ }
  }

  /* a week the admin played before one game a school (PV 2) doesn't count:
     it's played again */
  var PV = 2;
  function fresh(pv) { return !!(pv && pv.v === PV); }

  /* the week the date sits in, and what's in it */
  function weekStatus() {
    var d = CFG.date;
    var y = CFG.year;
    var state = load();
    var cs = careers(state);
    var level = groupLevel(cs);
    var w = level === 'hs' ? T.weekOf(y, 'hs', d) : null;
    var start = w ? w.start : d;
    var end = w ? w.end : T.addDays(d, 6);
    var played = level === 'hs' ? hsPlayed(y) : 0;
    var n = w && w.n <= HS_GAMES ? w.n : null;
    var games = n && n === played + 1;
    var pvRow = getLeague('week-preview');
    var pv = pvRow && fresh(pvRow.preview) && pvRow.preview.year === y && pvRow.preview.n === n ? pvRow.preview : null;
    var next = T.addDays(end, 1);
    var cal = T.calendar(y).concat(T.calendar(y + 1)).filter(function (e) { return e.date >= start && e.date <= end; });
    return {
      date: T.iso(d), dateLabel: T.fmt(d), season: CFG.season, year: y, level: level,
      levelLabel: level === 'hs' ? 'High school' : level === 'college' ? 'College' : level === 'nba' ? 'NBA' : level,
      week: { n: w ? w.n : null, start: T.iso(start), end: T.iso(end), label: T.fmt(start, false) + ' – ' + T.fmt(end) },
      games: !!games, game: n, played: played, gamesInSeason: HS_GAMES,
      gap: n && n > played + 1 ? n - played - 1 : 0,
      notBuilt: level !== 'hs' && level !== 'pre',
      events: cal.map(function (e) { return T.fmt(e.date, false) + ': ' + e.label; }),
      next: T.iso(next), nextLabel: T.fmt(next),
      preview: pv ? previewOut(pv) : null,
      lastPublished: (function () { var l = lastPublished(); return l ? { year: l.year, n: l.n, label: T.seasonLabel(l.year) + ', week ' + l.n } : null; }())
    };
  }
  function previewOut(pv) {
    var lines = weekLines(pv);
    return { year: pv.year, n: pv.n, start: pv.start, end: pv.end, lines: lines, post: hsPost(pv, lines) };
  }
  /* one week's games for the six, a line each (admin, Scores, Home, Discord) */
  function weekLines(pv) {
    return S.players.map(function (p) {
      var g = pv.games[p.id];
      if (!g) { return null; }
      var school = SCH.highSchoolOf(p.id);
      var opp = school.opponents[(g.n - 1) % school.opponents.length];
      return { id: p.id, name: p.first + ' ' + p.last, school: school.short, opp: opp, home: g.home, won: g.won, us: g.us, them: g.them,
        pts: g.box.pts, reb: g.box.oreb + g.box.dreb, ast: g.box.ast, stl: g.box.stl, blk: g.box.blk,
        fg: g.box.fgm + '-' + g.box.fga, min: Math.round(g.box.sec / 60), box: g.box, ovr: g.ovr, grade: g.pay.grade, xp: g.pay.xp, cash: g.pay.cash, streaks: g.streaks,
        booster: g.booster || null, boostHit: g.boostHit == null ? null : g.boostHit };
    }).filter(Boolean);
  }

  /* --- the six's high-school seasons as everyone sees them -------------------------
     hsWeeks(year): the weeks played so far, newest first, a line per game;
     hsRecords(year): each of the six's team, record, last and next game.
     Live: the weeks the admin has published. Sample: the sample seasons up
     to the preview date. */
  function hsSeasonsAt(year, state) {
    var out = {};
    S.players.forEach(function (p) { out[p.id] = hsSeasonFor(p, year, state); });
    return out;
  }
  function hsGameAt(season, n) {
    var g = season.games[n - 1];
    if (!g || !g.box) { return null; }
    if (g.pay) { return g; }
    var pay = X.gamePay({ phase: 'hs', ovr: season.ovr, minutes: g.box.sec / 60, box: g.box });
    return Object.assign({}, g, { ovr: season.ovr, pay: { xp: pay.xp, cash: pay.cash, grade: pay.grade ? pay.grade.label : '' } });
  }
  function hsWeeks(year) {
    var state = load();
    var seasons = hsSeasonsAt(year, state);
    var weeks = T.weeks(year, 'hs');
    var out = [];
    for (var n = hsPlayed(year); n >= 1; n -= 1) {
      var games = {};
      S.players.forEach(function (p) { var g = hsGameAt(seasons[p.id], n); if (g) { games[p.id] = g; } });
      var w = weeks[n - 1];
      out.push({ n: n, start: T.iso(w.start), end: T.iso(w.end), label: T.fmt(w.start, false) + ' – ' + T.fmt(w.end),
        lines: weekLines({ year: year, n: n, games: games }) });
    }
    return out;
  }
  function hsRecords(year) {
    var state = load();
    var seasons = hsSeasonsAt(year, state);
    var done = hsPlayed(year);
    return S.players.map(function (p) {
      var school = SCH.highSchoolOf(p.id);
      var w = 0;
      var l = 0;
      var run = '';
      var runN = 0;
      var last = null;
      for (var n = 1; n <= done; n += 1) {
        var g = seasons[p.id].games[n - 1];
        if (!g || g.won == null) { continue; }
        if (g.won) { w += 1; } else { l += 1; }
        var r = g.won ? 'W' : 'L';
        runN = r === run ? runN + 1 : 1;
        run = r;
        last = { n: n, won: g.won, us: g.us, them: g.them, home: g.home, opp: school.opponents[(n - 1) % school.opponents.length] };
      }
      var nx = done < HS_GAMES ? done + 1 : null;
      return { id: p.id, name: p.first + ' ' + p.last, last_name: p.last, school: school.short, schoolFull: school.name, conference: school.conference || '',
        w: w, l: l, streak: run ? run + runN : '', last: last,
        next: nx ? { n: nx, home: hsHomeAt(school.id, nx), opp: school.opponents[(nx - 1) % school.opponents.length] } : null };
    });
  }

  function playWeek(opts) {
    var ws = weekStatus();
    if (!ws.games) { return fail(ws.gap ? 'Weeks before this one aren\'t published. Set the date back to week ' + (ws.played + 1) + ', or jump ahead (that plays them).' : 'No games for the six this week.'); }
    var state = load();
    var row = getLeague('week-preview');
    var old = row && fresh(row.preview) && row.preview.year === ws.year && row.preview.n === ws.game ? row.preview : null;
    var pv = old && opts.id ? old : { v: PV, year: ws.year, n: ws.game, start: ws.week.start, end: ws.week.end, games: {}, salt: {} };
    /* every play is a brand-new game: a fresh random seed each time (it
       used to count up from the week's own seed, so "play them all again",
       throw away + play, or take back + play could land on a game already
       played and post the same line again). One of the six's game again
       plays everyone in that game again (his teammates, and the six on the
       other side when two of their schools meet) */
    var wk = playHsWeek(ws.year, ws.game, state, old && opts.id ? opts.id : null, old ? old.salt || {} : {});
    pv.salt = pv.salt || {};
    Object.keys(wk.games).forEach(function (id) { pv.games[id] = wk.games[id]; pv.salt[id] = wk.salt[id]; });
    setLeague('week-preview', { preview: pv });
    return ok(weekStatus());
  }

  /* keep the week's games for good and pay for them */
  function commitWeek(pv, state) {
    var key = 'hs:' + pv.year;
    var row = getLeague(key) || { weeks: 0, games: {} };
    row.games = row.games || {};
    S.players.forEach(function (p) {
      var g = pv.games[p.id];
      if (!g) { return; }
      row.games[p.id] = (row.games[p.id] || []).slice(0, pv.n - 1);
      row.games[p.id][pv.n - 1] = g;
      var u = user(state, p.id);
      u.xp += g.pay.xp;
      u.cash += g.pay.cash;
      var school = SCH.highSchoolOf(p.id);
      log(u, 'game', 'Week ' + pv.n + ': ' + (g.won ? 'W' : 'L') + ' ' + g.us + '–' + g.them + ' ' + (g.home ? 'vs ' : '@ ') + school.opponents[(pv.n - 1) % school.opponents.length] +
        ' · ' + g.box.pts + ' pts' + (g.pay.grade ? ' · ' + g.pay.grade : ''), '+' + X.fmtXp(g.pay.xp) + (g.pay.cash ? ' · +' + X.fmtCash(g.pay.cash) : ''));
    });
    row.weeks = pv.n;
    setLeague(key, row);
    S.players.forEach(function (p) { if (pv.games[p.id]) { saveUser(state, p.id); } });
  }
  function moveDate(t) {
    if (live()) {
      var st = N.leagueState('settings') || {};
      st.date = T.iso(t);
      delete st.preview;
      N.saveLeague('settings', st);
    } else {
      setLeague('date', T.iso(t));
    }
  }
  function publishWeek() {
    var ws = weekStatus();
    var post = null;
    var replayed = [];
    if (ws.games) {
      var row = getLeague('week-preview');
      var pv = row && row.preview;
      if (!fresh(pv) || pv.year !== ws.year || pv.n !== ws.game) { return fail('Play the week first, then look it over.'); }
      var state = load();
      /* a booster stuck on (or peeled off) after the week was played: that
         game is played again with what's on it now */
      var again = {};
      S.players.forEach(function (p) {
        var g = pv.games[p.id];
        if (g && (g.booster || '') !== boosterAt(state, p.id, pv.year, pv.n)) {
          replayed.push(p.first + ' ' + p.last);
          if (!again[p.id]) {
            var got = playHsWeek(pv.year, pv.n, state, p.id, pv.salt || {}).games;
            Object.keys(got).forEach(function (id) { pv.games[id] = got[id]; again[id] = true; });
          }
        }
      });
      var out = previewOut(pv);
      commitWeek(pv, state);
      setLeague('week-preview', { preview: null });
      post = out.post;
    } else if (ws.gap) {
      return fail('Weeks before this one aren\'t published yet.');
    }
    moveDate(T.parse(ws.next));
    return ok({ post: post, label: post ? 'High school week ' + ws.game + ', ' + ws.week.label : null, next: ws.next, replayed: replayed });
  }
  /* the last published high-school week, back off the site */
  /* --- the admin's week picker ----------------------------------------------------
     A season runs July 1 to June 30. Its weeks are every Monday-to-Sunday in
     it: the six's season weeks are "Week n" (the level most of the six are at
     that year), the ones before are "Preseason", after are "Offseason". */
  function mondayOf(t) { return T.addDays(t, -((t.getUTCDay() + 6) % 7)); }
  function levelIn(y) {
    var cs = careers(load());
    var count = {};
    S.players.forEach(function (p) { var l = T.stage(cs[p.id], y).level; l = l === 'fa' ? 'nba' : l; count[l] = (count[l] || 0) + 1; });
    return Object.keys(count).sort(function (a, b) { return count[b] - count[a]; })[0];
  }
  var LEVEL_LABEL = { hs: 'High school', college: 'College', nba: 'NBA', pre: '' };
  function weekCalendar(y) {
    var level = levelIn(y);
    var season = level === 'pre' ? [] : T.weeks(y, level);
    var first = mondayOf(T.date(y, 7, 1));
    if (first < T.date(y, 7, 1)) { first = T.addDays(first, 7); }
    var last = T.date(y + 1, 6, 30);
    var out = [];
    for (var m = first; m <= last; m = T.addDays(m, 7)) {
      var end = T.addDays(m, 6);
      var w = season.filter(function (x) { return T.iso(x.start) === T.iso(m); })[0];
      var kind = w ? 'week' : (!season.length || m < season[0].start ? 'pre' : 'off');
      out.push({ start: T.iso(m), end: T.iso(end), n: w ? w.n : null, kind: kind, level: level,
        name: w ? 'Week ' + w.n : (kind === 'pre' ? 'Preseason' : 'Offseason'),
        dates: T.fmt(m, false) + ' – ' + T.fmt(end) });
    }
    return out;
  }
  /* one week as the admin sees it: now, past (with the six's published
     games) or ahead (go there: the weeks on the way are played) */
  function weekView(isoStart) {
    var m = T.parse(isoStart);
    var now = mondayOf(CFG.date);
    var y = T.seasonOf(m);
    var wk = weekCalendar(y).filter(function (x) { return x.start === T.iso(m); })[0];
    if (!wk) { return null; }
    var out = { year: y, season: T.seasonLabel(y), week: wk, when: m < now ? 'past' : (m > now ? 'ahead' : 'now'),
      lines: null, canTakeBack: false };
    if (wk.level === 'hs' && wk.n && wk.n <= HS_GAMES) {
      var row = hsRow(y);
      out.game = wk.n;
      if (wk.n <= (row.weeks || 0)) {
        var games = {};
        S.players.forEach(function (p) { var g = ((row.games || {})[p.id] || [])[wk.n - 1]; if (g) { games[p.id] = g; } });
        out.lines = previewOut({ year: y, n: wk.n, start: wk.start, end: wk.end, games: games }).lines;
        var l = lastPublished();
        out.canTakeBack = !!(l && l.year === y && l.n === wk.n);
      }
    }
    return out;
  }

  function lastPublished() {
    var out = null;
    [T.classOf - 1, T.classOf - 2].forEach(function (y) {
      if (out) { return; }
      var row = getLeague('hs:' + y);
      if (row && row.weeks > 0) { out = { year: y, n: row.weeks, row: row }; }
    });
    return out;
  }
  function unpublishWeek() {
    var last = lastPublished();
    if (!last) { return fail('No published week to take back.'); }
    var state = load();
    var w = T.weeks(last.year, 'hs')[last.n - 1];
    var pv = { v: PV, year: last.year, n: last.n, start: T.iso(w.start), end: T.iso(w.end), games: {}, salt: {} };
    S.players.forEach(function (p) {
      var list = (last.row.games || {})[p.id] || [];
      var g = list[last.n - 1];
      if (!g) { return; }
      pv.games[p.id] = g;
      list.length = last.n - 1;
      var u = user(state, p.id);
      u.xp = Math.max(0, u.xp - ((g.pay && g.pay.xp) || 0));
      u.cash = Math.max(0, u.cash - ((g.pay && g.pay.cash) || 0));
      log(u, 'admin', 'Week ' + last.n + ' taken back by the admin', '-' + X.fmtXp((g.pay && g.pay.xp) || 0) + ((g.pay && g.pay.cash) ? ' · -' + X.fmtCash(g.pay.cash) : ''), 'bad');
      saveUser(state, p.id);
    });
    last.row.weeks = last.n - 1;
    setLeague('hs:' + last.year, last.row);
    setLeague('week-preview', { preview: pv });
    moveDate(w.start);
    return ok({ year: last.year, n: last.n, date: T.iso(w.start) });
  }

  /* to any date: weeks of games on the way are played and published (no post) */
  function jumpTo(t) {
    if (!t || isNaN(t.getTime())) { return fail('That isn\'t a date.'); }
    var state = load();
    var played = 0;
    [T.classOf - 2, T.classOf - 1].forEach(function (y) {
      var have = hsPlayed(y);
      T.weeks(y, 'hs').forEach(function (w) {
        if (w.n > HS_GAMES || w.n <= have || w.end >= t) { return; }
        var wk = playHsWeek(y, w.n, state, null, null);
        var pv = { year: y, n: w.n, start: T.iso(w.start), end: T.iso(w.end), games: wk.games, salt: wk.salt };
        commitWeek(pv, state);
        played += 1;
      });
    });
    setLeague('week-preview', { preview: null });
    moveDate(t);
    return ok({ played: played });
  }

  /* the Discord post for a high-school week (messages under 2,000 characters) */
  /* the full stat line for a post (the same stats as EGE.ui.statCells) */
  function statText(b) {
    return b.pts + ' PTS, ' + (b.oreb + b.dreb) + ' REB, ' + b.ast + ' AST, ' + b.stl + ' STL, ' + b.blk + ' BLK, ' + b.tov + ' TO, ' +
      b.fgm + '-' + b.fga + ' FG, ' + b.tpm + '-' + b.tpa + ' 3P, ' + b.ftm + '-' + b.fta + ' FT in ' + Math.round(b.sec / 60) + ' MIN';
  }
  function hsPost(pv, lines) {
    var site = 'https://stogz.github.io/egebasketball/';
    var head = '🏀 **EGE in the NBA · High school, week ' + pv.n + '** (' + T.fmt(T.parse(pv.start), false) + ' – ' + T.fmt(T.parse(pv.end)) + ')';
    var body = lines.map(function (l) {
      return '• **' + l.name + '** (' + l.school + ') ' + (l.won ? 'W' : 'L') + ' ' + l.us + '–' + l.them + ' ' + (l.home ? 'vs ' : '@ ') + l.opp + ': ' +
        (l.min > 0 ? statText(l.box) : 'didn\'t get off the bench') +
        (l.grade ? ' · ' + l.grade : '') + (l.booster && BOOSTERS[l.booster] ? ' · ' + BOOSTERS[l.booster].mult + ' booster' : '') +
        (l.streaks ? ' · 🔥 ' + l.streaks.map(function (x) { return x.tier; }).join(', ') : '');
    });
    var best = lines.slice().sort(function (a, b) { return (b.pts + b.reb + b.ast) - (a.pts + a.reb + a.ast); })[0];
    var tail = best && best.pts + best.reb + best.ast > 0 ? ['', '⭐ Player of the week: **' + best.name + '**, ' + best.pts + ' pts, ' + best.reb + ' reb, ' + best.ast + ' ast.'] : [];
    var msgs = [];
    var cur = head;
    body.concat(tail).concat(['', site]).forEach(function (line) {
      if ((cur + '\n' + line).length > 1900) { msgs.push(cur); cur = line; } else { cur += '\n' + line; }
    });
    msgs.push(cur);
    return msgs;
  }

  function freshSave() {
    return {
      xp: BLANK.xp, cash: BLANK.cash,
      bumps: {}, boosters: {}, placed: {},
      deals: [], offers: null,
      training: 0, log: [], read: [],
      cards: [], streaks: [], lit: []
    };
  }
  function load() {
    if (live()) {
      var users = {};
      N.saveIds().forEach(function (id) { users[id] = N.saveState(id); });
      var guest = null;
      try { guest = JSON.parse(window.localStorage.getItem(GUEST_KEY)); } catch (e) { guest = null; }
      return { users: users, guestRead: (guest && guest.read) || [] };
    }
    try { return JSON.parse(window.localStorage.getItem(STORE_KEY)) || { users: {} }; } catch (e) { return { users: {} }; }
  }
  function save(state) {
    if (live()) {
      var me = N.me;
      if (me && state.users[me]) {
        var now = JSON.stringify(state.users[me]);
        var had = N.saveState(me);
        if (now !== (had ? JSON.stringify(had) : null)) { N.savePlayer(me, state.users[me]); }
      }
      try { window.localStorage.setItem(GUEST_KEY, JSON.stringify({ read: state.guestRead || [] })); } catch (e) { /* this visit only */ }
      return;
    }
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* private mode: this visit only */ }
  }
  function user(state, id) {
    if (!state.users[id] && blank()) {
      state.users[id] = freshSave();
    }
    if (!state.users[id]) {
      state.users[id] = {
        xp: S.startXp, cash: S.startCash,
        bumps: {}, boosters: { holo: 1, gold: 1, silver: 2 },
        placed: placedFor(id, state),
        deals: [], offers: null,
        training: 0, log: [], read: [],
        cards: [{ player: id, tier: 'basic', serial: 1 }, { player: 'stewart', tier: 'silver', serial: 2 }]
      };
    }
    var u = state.users[id];
    /* hot streaks: the summer camps hand them out (a save from before the
       camps keeps the sample set it was given then) */
    if (!u.streaks) { u.streaks = []; }
    if (!u.lit) { u.lit = []; }
    return u;
  }

  /* --- hot streaks (js/streaks.js) ------------------------------------------------
     Yours (u.streaks, not lit yet: the summer camp hands them out) and the
     ones you've lit (u.lit: skill, tier, the season and level, the game it
     starts with and how many it lasts). Neon: hot_streaks (id, player_id,
     skill, tier, source, lit_at, season, level, from_game, games), lit
     through an RPC that checks the rules on the server. */
  function litFor(state, id) { return ((state.users[id] || {}).lit) || []; }

  /* his next game in high school: { year, n }, or null once it's over.
     The summer after the junior year, that's the senior opener. */
  function nextHsGame(p, state) {
    var c = careers(state)[p.id];
    if (c.level !== 'hs') { return null; }
    var n = hsPlayed(CFG.year) + 1;
    if (n <= HS_GAMES) { return { year: CFG.year, n: n }; }
    return CFG.year + 1 <= T.classOf - 1 ? { year: CFG.year + 1, n: 1 } : null;
  }
  /* what a lit streak is doing at the site's date */
  function litStatus(l, next) {
    var end = l.from + l.games;
    var out = Object.assign({}, l, { label: ST.label(l), text: ST.text(l), season: T.seasonLabel(l.year) });
    if (!next || next.year > l.year || (next.year === l.year && next.n >= end)) {
      var played = Math.max(0, Math.min(l.games, HS_GAMES - l.from + 1));
      return Object.assign(out, { status: 'done', left: 0, played: played, lost: l.games - played });
    }
    if (next.year < l.year || next.n < l.from) { return Object.assign(out, { status: 'ahead', left: l.games }); }
    return Object.assign(out, { status: 'burning', left: Math.min(end, HS_GAMES + 1) - next.n, cut: end > HS_GAMES + 1 });
  }

  function ratingsFor(p, state, year) {
    var r = baseRatings(p, baseAt(p, year == null ? CFG.year : year));
    var bumps = (state.users[p.id] || {}).bumps || {};
    Object.keys(bumps).forEach(function (k) { r[k] = clamp(r[k] + bumps[k], 25, 99); });
    return r;
  }

  /* how tall one of the six is in a season: they're still growing in high
     school, and in the NBA they're the height they picked (js/sample-data.js) */
  function heightAt(p, year, nba) {
    var i = Math.max(0, year - (T.classOf - 2));
    return (!nba && p.grows && i < p.grows.length ? p.grows[i] : p.height) || null;
  }

  /* one of the six as the game engine takes a player */
  function playerOf(p, r, year) {
    var out = { id: p.id, name: p.first + ' ' + p.last, ratings: r, ovr: A.overall(r), pos: p.lean };
    var tall = heightAt(p, year);
    if (tall) { out.height = tall; }
    return out;
  }
  function heightLabel(inches) { return inches ? Math.floor(inches / 12) + '-' + (inches % 12) : 'TBD'; }

  /* pos stays TBD until the draft, so the overall is at the best position */
  function summary(p, state) {
    var r = ratingsFor(p, state);
    var ovr = A.overall(r);
    var c = careers(state)[p.id];
    var st = c.stage;
    var d = c.drafted;
    var tall = heightAt(p, CFG.year, st.level === 'nba');
    return {
      id: p.id, first: p.first, last: p.last, name: p.first + ' ' + p.last,
      initials: p.first.charAt(0) + p.last.charAt(0),
      team: c.team.name, teamShort: c.team.short, teamId: c.team.id || '', pos: 'TBD', jersey: 'TBD', weight: p.weight ? p.weight + ' lb' : 'TBD',
      height: heightLabel(tall), inches: tall, nbaInches: p.height || null, from: p.from || 'TBD',
      conference: c.team.conf, experience: st.classYear || (st.level === 'nba' ? (st.seasonsInNba === 1 ? 'Rookie' : 'Year ' + st.seasonsInNba) : st.label),
      draft: d ? d.year + ' · Rd ' + d.round + ', No. ' + d.pick + ' · ' + d.team.abbr : (c.undrafted ? 'Undrafted (' + c.undrafted + ')' : 'TBD'),
      ovr: ovr, tier: A.tier(ovr), level: A.level(ovr).label, trend: live() ? null : p.trend,
      /* the sample's injuries belong to its rookie season */
      injury: CFG.preview === 'rookie' && !blank() ? p.injury || '' : '',
      bestPos: A.bestPosition(r), archetype: A.archetype(r).label,
      age: CFG.year - p.born, yearsInLeague: st.level === 'nba' ? st.seasonsInNba - 1 : 0, phase: c.level, stage: st.label,
      stats: statsAt(p, c.level, state)
    };
  }

  /* the admin is in his test league (js/test-league.js): the team pages,
     standings and scores are that league's, for him only */
  function testing() { return !!(EGE.testLeague && EGE.testLeague.on()); }

  /* the league in a season: the real one from 1997-98 on (js/real.js), the
     made-up sample before it or if the real data isn't loaded */
  function leagueAt(year, games) {
    if (testing()) { return EGE.testLeague.season(year, games); }
    if (EGE.real && EGE.real.available && year >= EGE.real.start) { return EGE.real.season(year, games); }
    return EGE.league.sample(year, games);
  }

  /* --- careers: where each of the six is on the timeline ------------------
     Saved choices (this browser for now): the college he signed with and
     the drafts he declared for. Until a choice is made the sample fills
     one in: the best offer once signing day has passed, and everyone
     declaring for the 1999 draft (the sample's rookie season is 1999-00). */
  var SAMPLE_DECLARED = { 1999: true };

  function savedCareer(state, id) { return ((state.users[id] || {}).career) || {}; }

  /* --- high school: the six's sample seasons and Rep -------------------------------
     In sample mode each of the six plays a SAMPLE season at the school they
     picked (js/highschool.js: made-up teammates and opponents at one
     program level, SAMPLE_PROGRAM, the same for all six), by the game
     engine at high-school level. Rep reads it. The games use his ratings that season before any points he buys, so a game already
     played never changes; they're kept in this browser (`ege.hs.v1`)
     because they take a moment to play.
     Neon: hs_games (player_id, season, n, home, us, them, opp_strength,
     line) once the admin sims the real ones, and player_rep (player_id,
     rep, base, history), readable by its own player only (RLS on
     auth.user_id()). */
  var SAMPLE_PROGRAM = 'big';
  var HS_GAMES = 16;
  var HS_KEY = 'ege.hs.v1';
  var hsMemo = null;
  function hsStore() {
    if (!hsMemo) {
      try { hsMemo = JSON.parse(window.localStorage.getItem(HS_KEY)) || {}; } catch (e) { hsMemo = {}; }
    }
    return hsMemo;
  }
  function slimBox(b) {
    return { sec: Math.round(b.sec), starter: b.starter, pts: b.pts, fgm: b.fgm, fga: b.fga, tpm: b.tpm, tpa: b.tpa, ftm: b.ftm, fta: b.fta,
      oreb: b.oreb, dreb: b.dreb, ast: b.ast, stl: b.stl, blk: b.blk, tov: b.tov, pf: b.pf, pm: b.pm };
  }
  /* a season kept from before a change of position, height or school, or of
     what's in a box score (pm), is played again */
  function hsKey(p, year) {
    return [p.id, year, EGE.game.VERSION, SAMPLE_PROGRAM, p.lean, heightAt(p, year) || 0, SCH.sixSchools[p.id], 'pm'].join(':');
  }
  function hsSeason(p, year) {
    var key = hsKey(p, year);
    var store = hsStore();
    if (store[key]) { return store[key]; }
    var r = baseRatings(p, baseAt(p, year));
    var me = playerOf(p, r, year);
    var school = SCH.highSchoolOf(p.id);
    var us = EGE.hs.team(SAMPLE_PROGRAM, 'six:' + p.id + ':' + year, { with: [me], name: school.short });
    var games = EGE.hs.playSeason(us, 'six:' + p.id + ':' + year, { games: HS_GAMES, year: year });
    var lines = EGE.hs.repLines(games, us, p.id);
    var out = {
      year: year, ovr: me.ovr, program: SAMPLE_PROGRAM, strength: Math.round(us.strength * 10) / 10,
      mates: Math.round(lines[0].mates * 10) / 10,
      games: games.map(function (g, i) {
        return { n: i + 1, home: g.home, us: g.us, them: g.them, won: g.won, opp: Math.round(g.opp * 10) / 10, box: slimBox(lines[i].box) };
      })
    };
    store[key] = out;
    hsSave();
    return out;
  }
  function hsSave() {
    try { window.localStorage.setItem(HS_KEY, JSON.stringify(hsStore())); } catch (e) { /* this visit only */ }
  }
  /* his season with his hot streaks: every game a streak covers is played
     again (same opponent, same seed) with the boosted ratings; the rest
     stay as they were. Replays are kept with the season. */
  function hsSeasonFor(p, year, state) {
    if (live()) { return liveHsSeason(p, year, state); }
    var base = hsSeason(p, year);
    var lit = litFor(state, p.id).filter(function (l) { return l.year === year && l.level === 'hs'; });
    if (!lit.length) { return base; }
    var store = hsStore();
    var baseKey = hsKey(p, year);
    var team = null;
    var fresh = false;
    var games = base.games.map(function (g) {
      var on = ST.burningAt(lit, year, 'hs', g.n);
      if (!on.length) { return g; }
      var b = ST.boosts(on);
      var key = baseKey + '|g' + g.n + '|' + Object.keys(b).sort().map(function (k) { return k + b[k]; }).join(',');
      if (!store[key]) {
        if (!team) {
          var r = baseRatings(p, baseAt(p, year));
          var me = playerOf(p, r, year);
          team = { me: me, us: EGE.hs.team(SAMPLE_PROGRAM, 'six:' + p.id + ':' + year, { with: [me], name: SCH.highSchoolOf(p.id).short }) };
        }
        var res = EGE.hs.playGame(EGE.hs.withStreak(team.us, p.id, b), 'six:' + p.id + ':' + year, g.n - 1, null, { year: year });
        var line = res.lines.filter(function (x) { return x.id === p.id; })[0];
        store[key] = { n: g.n, home: res.home, us: res.us, them: res.them, won: res.won, opp: Math.round(res.opp * 10) / 10, box: slimBox(line) };
        fresh = true;
      }
      return Object.assign({}, store[key], { streaks: on.map(function (l) { return { skill: l.skill, tier: l.tier }; }) });
    });
    if (fresh) { hsSave(); }
    return Object.assign({}, base, { games: games });
  }
  /* --- live high school: the admin publishes it a week at a time -------------------
     Each week's game for each of the six is played when the admin opens the
     week (#admin), with his ratings right then (and any hot streak he has
     lit), so what you buy shows up in the next game. Publishing keeps the
     results for good in league_state 'hs:<year>' ({ weeks, games: { id:
     [game, ...] } }), pays each of them his game, and moves the date on. */
  function hsRow(year) { return (N && N.leagueState('hs:' + year)) || { weeks: 0, games: {} }; }
  /* One game a school a week. A school is one team with all of its six on
     it, and when two of the six's schools are on each other's schedule the
     same week it's one game, so every one of the six in it has the same
     score. (Today they're at six different schools that never meet.) */
  function hsSchools() {
    var out = [];
    S.players.forEach(function (p) { var s = SCH.highSchoolOf(p.id); if (s && out.indexOf(s.id) < 0) { out.push(s.id); } });
    return out;
  }
  function membersAt(schoolId) { return S.players.filter(function (p) { var s = SCH.highSchoolOf(p.id); return s && s.id === schoolId; }); }
  function oppNameAt(sc, n) { return sc.opponents[(n - 1) % sc.opponents.length]; }
  /* the game a school plays in week n: { schools: [one, or two of the six's
     that meet], home: the home school when two meet, key } */
  function hsMatch(schoolId, n) {
    var sc = SCH.highSchools[schoolId];
    var other = hsSchools().filter(function (o) {
      var os = SCH.highSchools[o];
      return o !== schoolId && os.short === oppNameAt(sc, n) && oppNameAt(os, n) === sc.short;
    })[0] || null;
    var pair = other ? [schoolId, other].sort() : [schoolId];
    return { schools: pair, home: other ? pair[n % 2 === 1 ? 0 : 1] : null, key: pair.join('-') };
  }
  /* is the school at home in week n (every other week, from week 1) */
  function hsHomeAt(schoolId, n) {
    var m = hsMatch(schoolId, n);
    return m.home ? m.home === schoolId : (n - 1) % 2 === 0;
  }
  /* the ids of the six in p's game that week */
  function hsGroupIds(id, n) {
    var out = [];
    hsMatch(SCH.highSchoolOf(id).id, n).schools.forEach(function (sid) { membersAt(sid).forEach(function (p) { out.push(p.id); }); });
    return out;
  }
  /* a school's seed: a school with one of the six keeps that player's (so
     his teammates and opponents are the ones he has always had) */
  function schoolSeed(schoolId, year) {
    var m = membersAt(schoolId);
    return m.length === 1 ? 'six:' + m[0].id + ':' + year : 'school:' + schoolId + ':' + year;
  }
  /* the school's team with its six at their ratings right now (and the hot
     streaks burning in week n, when n is given) */
  function hsTeamAt(schoolId, year, state, n) {
    var sc = SCH.highSchools[schoolId];
    var mine = membersAt(schoolId).map(function (p) {
      var r = ratingsFor(p, state, year);
      return { p: p, me: playerOf(p, r, year), streaks: [] };
    });
    var us = EGE.hs.team(SAMPLE_PROGRAM, schoolSeed(schoolId, year), { with: mine.map(function (x) { return x.me; }), name: sc.short });
    if (n) {
      mine.forEach(function (x) {
        var lit = litFor(state, x.p.id).filter(function (l) { return l.year === year && l.level === 'hs'; });
        x.streaks = ST.burningAt(lit, year, 'hs', n);
        if (x.streaks.length) { us = EGE.hs.withStreak(us, x.p.id, ST.boosts(x.streaks)); }
      });
    }
    return { us: us, mine: mine };
  }
  function hsTeamFor(p, year, state) {
    var t = hsTeamAt(SCH.highSchoolOf(p.id).id, year, state);
    return { us: t.us, me: t.mine.filter(function (x) { return x.p.id === p.id; })[0].me };
  }
  function lineIn(lines, id) {
    return lines.filter(function (x) { return x.id === id; })[0] || { sec: 0, pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0, pm: 0 };
  }

  /* The week-n game of p's school, played now: { id: game } for every one
     of the six in it. salt > 0 is a re-roll (another seed, same opponent).
     Boosters (Website.md: they promise nothing, they heavily raise the
     odds): economy.BOOST_ODDS of the time the game is played again, up to
     HS_BOOST_TRIES times, until each boosted player in it has at least the
     night his booster asks for (economy.boosters[kind].band, in grades of
     z); the closest try if none gets there. */
  var HS_BOOST_TRIES = 60;
  function playHsGame(p, year, n, state, salt) {
    var m = hsMatch(SCH.highSchoolOf(p.id).id, n);
    var sides = m.schools.map(function (id) { return hsTeamAt(id, year, state, n); });
    var one = sides.length === 1;
    var seedBase = (one ? schoolSeed(m.schools[0], year) : 'match:' + m.key + ':' + year + ':' + n) + (salt ? ':r' + salt : '');
    var oppMean = one ? oppMeanFor(m.schools[0], year, n, sides[0].us) : null;
    function take(k) {
      var key = seedBase + (k ? ':b' + k : '');
      var out = {};
      if (one) {
        var res = EGE.hs.playGame(sides[0].us, key, n - 1, oppMean, { year: year });
        sides[0].mine.forEach(function (x) {
          out[x.p.id] = { home: res.home, us: res.us, them: res.them, won: res.won, opp: res.opp, line: lineIn(res.lines, x.p.id), x: x };
        });
      } else {
        var hi = m.schools.indexOf(m.home);
        var both = [sides[hi], sides[1 - hi]];
        var r = EGE.hs.playMatch(both[0].us, both[1].us, key, { year: year });
        both.forEach(function (sd, s) {
          sd.mine.forEach(function (x) {
            out[x.p.id] = { home: s === 0, us: r.score[s], them: r.score[1 - s], won: r.score[s] > r.score[1 - s], opp: both[1 - s].us.strength,
              line: lineIn(r.box[s], x.p.id), x: x };
          });
        });
      }
      Object.keys(out).forEach(function (id) {
        var o = out[id];
        o.box = slimBox(o.line);
        o.pay = X.gamePay({ phase: 'hs', ovr: o.x.me.ovr, minutes: o.box.sec / 60, box: o.box });
      });
      return out;
    }
    var got = take(0);
    var boosted = {};
    Object.keys(got).forEach(function (id) { var k = boosterAt(state, id, year, n); if (k && BOOSTERS[k]) { boosted[id] = k; } });
    var ids = Object.keys(boosted);
    var shortOf = function (o, kind) { return o.box.sec <= 0 ? 9 : Math.max(0, BOOSTERS[kind].band[0] - o.pay.z); };
    var short = function (t) { return ids.reduce(function (sum, id) { return sum + shortOf(t[id], boosted[id]); }, 0); };
    if (ids.length && short(got) > 0 && EGE.rng('hs-boost:' + m.key + ':' + year + ':' + n + ':' + (salt || 0))() < X.BOOST_ODDS) {
      for (var k = 1; k <= HS_BOOST_TRIES && short(got) > 0; k += 1) {
        var t = take(k);
        if (short(t) < short(got)) { got = t; }
      }
    }
    var games = {};
    Object.keys(got).forEach(function (id) {
      var o = got[id];
      var kind = boosted[id] || null;
      games[id] = { n: n, home: o.home, us: o.us, them: o.them, won: o.won, opp: Math.round(o.opp * 10) / 10, box: o.box, ovr: o.x.me.ovr,
        streaks: o.x.streaks.length ? o.x.streaks.map(function (l) { return { skill: l.skill, tier: l.tier }; }) : null,
        booster: kind, boostHit: kind ? shortOf(o, kind) === 0 : null,
        pay: { xp: o.pay.xp, cash: o.pay.cash, grade: o.pay.grade ? o.pay.grade.label : '' } };
    });
    return games;
  }
  /* week n's games for the six: { id: game }. only: just the game with that
     one of the six in it. salts: { id: salt } used last time (never again) */
  function playHsWeek(year, n, state, only, salts) {
    var games = {};
    var salt = {};
    S.players.forEach(function (p) {
      if (games[p.id] || (only && hsGroupIds(only, n).indexOf(p.id) === -1)) { return; }
      var s;
      do { s = 1 + Math.floor(Math.random() * 2147483646); } while (salts && s === salts[p.id]);
      var got = playHsGame(p, year, n, state, s);
      Object.keys(got).forEach(function (id) { games[id] = got[id]; salt[id] = s; });
    });
    return { games: games, salt: salt };
  }
  /* the opponent stays the one the season drew, whatever the re-roll */
  function oppMeanFor(schoolId, year, n, us) {
    var prog = EGE.hs.program[us.level] || EGE.hs.program.average;
    var rnd = EGE.rng('hs-season:' + schoolSeed(schoolId, year));
    var g = function () { return Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd()); };
    var m = null;
    for (var i = 0; i < n; i += 1) { m = prog.opp + g() * prog.spread; }
    return m;
  }
  function liveHsSeason(p, year, state) {
    var row = hsRow(year);
    var mine = (row.games || {})[p.id] || [];
    var t = hsTeamFor(p, year, state);
    var games = [];
    for (var n = 1; n <= HS_GAMES; n += 1) {
      games.push(mine[n - 1] || { n: n, home: hsHomeAt(SCH.highSchoolOf(p.id).id, n), us: null, them: null, won: null, opp: null, box: null, upcoming: true });
    }
    return {
      year: year, ovr: t.me.ovr, program: SAMPLE_PROGRAM, strength: Math.round(t.us.strength * 10) / 10,
      mates: Math.round(EGE.hs.strength(t.us.roster.filter(function (x) { return x.id !== p.id; })) * 10) / 10,
      games: games
    };
  }

  /* a high-school game the way the game log and the calendar have it: they
     play on Friday nights, one a week */
  function hsLogged(p, year, g) {
    var names = SCH.highSchoolOf(p.id).opponents;
    var name = names[(g.n - 1) % names.length];
    return { date: T.iso(T.addDays(T.highSchool(year).opening, 7 * (g.n - 1))), home: g.home, opp: SCH.codeFor(name), oppName: name, won: g.won, us: g.us, them: g.them, po: false, box: g.box };
  }

  /* games of a high-school season played by the site's date (one a week, as the game log shows them) */
  function hsPlayed(year) {
    if (live()) { return Math.min(HS_GAMES, hsRow(year).weeks || 0); }
    if (year < CFG.year) { return HS_GAMES; }
    if (year > CFG.year) { return 0; }
    return Math.max(0, Math.min(HS_GAMES, weekFor('hs') - 1));
  }
  function repLine(season, g) { return { box: g.box, opp: g.opp, mates: season.mates, us: season.strength, won: g.won }; }

  /* --- summer camps (js/camps.js) ------------------------------------------------
     His pick (u.camp: the camp, the day he signed up and the points he had
     bought by then, which count at the camp) or, once the camps have
     started without one, the sample's (SAMPLE_CAMP: it counts for Rep and
     offers like the sample college does, but pays nothing). The week is
     played from his junior-year ratings plus those points against the
     camp's field, and kept with the high-school seasons (`ege.hs.v1`).
     Neon: camp_signups (player_id, camp, signed_at), camp_results
     (player_id, camp, games, z, grade, rep_move, xp, streaks, offers),
     played by the admin sim when the camp ends; its XP and streaks are
     paid then, the way game pay is. */
  var SAMPLE_CAMP = { stogsdill: 'fivestar', stewart: 'nike', parr: 'abcd', clark: 'university', hatch: 'regional', vitel: 'abcd' };
  function campPick(p, state, rep) {
    var mine = (state.users[p.id] || {}).camp;
    if (mine && CP.camp[mine.key]) { return { key: mine.key, bumps: mine.bumps || {}, signed: mine.signed, sample: false }; }
    var key = SAMPLE_CAMP[p.id] || 'fivestar';
    if (!CP.eligible(CP.camp[key], rep).ok) { key = 'abcd'; }
    if (CFG.date < CP.dates(CP.camp[key]).start) { return null; }
    return { key: key, bumps: {}, signed: null, sample: true };
  }
  function gradeByKey(k) { return CP.grades.filter(function (g) { return g.key === k; })[0]; }
  function campResult(p, pick, rep) {
    var camp = CP.camp[pick.key];
    var r = baseRatings(p, baseAt(p, T.classOf - 2));
    Object.keys(pick.bumps).forEach(function (k) { if (r[k] != null) { r[k] = clamp(r[k] + pick.bumps[k], 25, 99); } });
    var sig = Object.keys(pick.bumps).sort().map(function (k) { return k + pick.bumps[k]; }).join(',');
    var key = 'camp:' + hsKey(p, T.classOf - 2) + ':' + camp.key + ':' + sig + ':' + Math.round(rep * 10);
    var store = hsStore();
    if (!store[key]) {
      var me = playerOf(p, r, T.classOf - 2);
      var res = CP.attend(camp.key, me, rep, SCH.highSchoolOf(p.id).state, 'six:' + p.id);
      res.games = res.games.map(function (g) { return Object.assign({}, g, { box: slimBox(g.box) }); });
      res.grade = res.grade.key;
      store[key] = res;
      hsSave();
    }
    return Object.assign({}, store[key], { grade: gradeByKey(store[key].grade) });
  }
  /* where his summer stands: { pick, camp, status, result, delta }. rep:
     his Rep after the junior year (invitations and offers go by it);
     grade: the part of it the camp moves (repAll) */
  function campFor(p, state, rep, grade) {
    var pick = campPick(p, state, rep);
    if (!pick) { return { pick: null, camp: null, status: CFG.date < CP.season().opens ? 'early' : 'open' }; }
    var camp = CP.camp[pick.key];
    var out = { pick: pick, camp: camp, status: CP.status(camp, CFG.date), sample: pick.sample };
    if (out.status === 'done') {
      out.result = campResult(p, pick, rep);
      out.delta = CP.repDelta(camp, out.result.z, grade);
    }
    return out;
  }

  /* Rep at the site's date, all six at once. Each has a scouting GRADE: the
     base from the junior year (an estimate while it's still going), the
     summer camp, then every senior-year game (and the admin's hand on it).
     The scouts' eye reads his overall: as it was for a season that's over,
     with the points he's bought for the one going on. After each step the
     six are placed in the class of 1997 by their grades (js/prospects.js),
     and Rep is the grade plus the bonus his place in his state pays. All
     six together, because one of them can be who another has to beat. */
  var repCache = { key: null, value: null };
  function repAll(state) {
    var junior = T.classOf - 2;
    var senior = T.classOf - 1;
    if (CFG.year < junior) { return null; }
    var key = JSON.stringify([+CFG.date, CFG.year, live() ? [hsRow(junior), hsRow(senior)] : 0].concat(S.players.map(function (p) {
      var u = state.users[p.id] || {};
      return [p.id, p.lean, SCH.sixSchools[p.id], u.bumps, u.lit, u.camp, u.repAdj];
    })));
    if (repCache.key === key) { return repCache.value; }

    var jn = hsPlayed(junior);
    var sn = hsPlayed(senior);
    var all = S.players.map(function (p) {
      var eye = function (year) { return year < CFG.year ? A.overall(baseRatings(p, baseAt(p, year))) : A.overall(ratingsFor(p, state, year)); };
      var js = hsSeasonFor(p, junior, state);
      var lines = js.games.slice(0, jn).map(function (g) { return repLine(js, g); });
      var b = EGE.hs.rep.base(lines, SAMPLE_PROGRAM, eye(junior));
      return { p: p, eye: eye, lines: lines, base: b, grade: b.rep, camp: null, history: [] };
    });
    /* places in the class as the grades stand now, and Rep from them */
    var place = function () {
      var st = EGE.prospects.standings(all.map(function (x) {
        return { id: x.p.id, grade: x.grade, state: (SCH.highSchoolOf(x.p.id) || {}).state || '', pos: x.p.lean };
      }));
      all.forEach(function (x) {
        x.standing = st[x.p.id];
        x.rep = clamp(Math.round((x.grade + x.standing.bonus) * 10) / 10, 0, 100);
      });
    };

    place();
    all.forEach(function (x) {
      x.base = Object.assign({}, x.base, { rep: x.rep, grade: x.grade, parts: Object.assign({}, x.base.parts, { state: x.standing.bonus }) });
      x.history.push({ year: junior, n: jn, rep: x.rep, state: x.standing.bonus, label: jn < HS_GAMES ? 'Junior year so far' : 'Junior year' });
    });

    /* the summer camp, once the junior year is over */
    if (jn >= HS_GAMES) {
      all.forEach(function (x) {
        x.camp = campFor(x.p, state, x.rep, x.grade);
        if (x.camp.result) { x.grade = EGE.hs.rep.adjust(x.grade, x.camp.delta); }
      });
      place();
      all.forEach(function (x) {
        if (x.camp.result) {
          x.history.push({ year: senior, camp: x.camp.camp.key, label: x.camp.camp.name, rep: x.rep, state: x.standing.bonus, delta: x.camp.delta, grade: x.camp.result.grade.label });
        }
      });
    }

    if (sn > 0) {
      all.forEach(function (x) { x.season = hsSeasonFor(x.p, senior, state); x.ovr = x.eye(senior); });
      for (var i = 0; i < sn; i += 1) {
        all.forEach(function (x) { x.grade = EGE.hs.rep.afterGame(x.grade, repLine(x.season, x.season.games[i]), SAMPLE_PROGRAM, x.ovr); });
        place();
        all.forEach(function (x) {
          var g = x.season.games[i];
          x.history.push({ year: senior, n: g.n, rep: x.rep, state: x.standing.bonus, won: g.won, score: g.us + '–' + g.them, pts: g.box.pts, opp: g.opp, streaks: g.streaks || null });
        });
      }
    }

    /* the admin's hand on it (#admin): added on top, kept between 0 and 100 */
    var adjusted = all.filter(function (x) { x.adj = (state.users[x.p.id] || {}).repAdj || 0; return x.adj; });
    if (adjusted.length) {
      adjusted.forEach(function (x) { x.grade = clamp(x.grade + x.adj, 0, 100); });
      place();
      adjusted.forEach(function (x) { x.history.push({ year: CFG.year, label: 'Admin adjustment', rep: x.rep, state: x.standing.bonus, delta: x.adj }); });
    }

    var out = {};
    all.forEach(function (x) {
      var jl = x.lines.filter(function (l) { return l.box.sec > 0; });
      var avg = function (k) { return jl.length ? Math.round(jl.reduce(function (s, l) { return s + l.box[k]; }, 0) / jl.length * 10) / 10 : 0; };
      out[x.p.id] = {
        rep: Math.round(x.rep), exact: x.rep, tier: EGE.hs.rep.tier(x.rep), base: x.base, history: x.history,
        standing: x.standing,
        status: jn < HS_GAMES ? 'junior' : (CFG.year >= T.classOf ? 'final' : (sn > 0 ? 'senior' : 'base')),
        junior: { gp: jl.length, games: HS_GAMES, pts: avg('pts'), reb: Math.round((avg('oreb') + avg('dreb')) * 10) / 10, ast: avg('ast'),
          min: jl.length ? Math.round(jl.reduce(function (s, l) { return s + l.box.sec; }, 0) / jl.length / 6) / 10 : 0 },
        program: Object.assign({ sample: !live() }, EGE.hs.program[SAMPLE_PROGRAM]),
        nike: EGE.hs.NIKE_REP,
        camp: x.camp
      };
    });
    repCache = { key: key, value: out };
    return out;
  }
  function repFor(p, state) { var all = repAll(state); return all && all[p.id]; }

  /* the class rankings as anyone sees them: places, never the Rep or the
     grade behind them */
  function publicStanding(st) {
    if (!st) { return null; }
    var out = Object.assign({}, st);
    delete out.grade;
    delete out.bonus;
    return out;
  }

  /* recruiting offers: what Rep says about him (the overall too, a little)
     at the site's date, final once the senior year is over */
  function offersFor(p, state) {
    var hs = SCH.highSchoolOf(p.id);
    var r = repFor(p, state);
    var ovr = A.overall(ratingsFor(p, state, T.classOf - 1));
    var list = SCH.offers({ rep: r ? r.exact : null, ovr: ovr, state: hs.state }, seed('offers:' + p.id), 6);
    /* the summer camp's offers stand whatever Rep does next */
    var camp = r && r.camp && r.camp.result ? r.camp.result.offers : [];
    if (camp.length) {
      list = camp.concat(list.filter(function (o) { return !camp.some(function (c) { return c.id === o.id; }); }))
        .sort(function (a, b) { return b.prestige - a.prestige || b.interest - a.interest; });
    }
    /* the timeline has all six in college in 1997: a Rep too low for any
       offer still finds a program that takes him on his overall */
    return list.length ? list : SCH.offers({ ovr: Math.max(ovr, 47), state: hs.state }, seed('offers:' + p.id), 2);
  }

  /* a camp you picked pays once it's over: its XP and its hot streaks.
     True if it just paid (the caller saves). */
  function settleCamp(state, id) {
    var u = state.users[id];
    if (!u || !u.camp || u.campPaid || !CP.camp[u.camp.key]) { return false; }
    var camp = CP.camp[u.camp.key];
    if (CP.status(camp, CFG.date) !== 'done') { return false; }
    var p = find(id);
    var r = p ? repFor(p, state) : null;
    var cm = r && r.camp;
    if (!cm || !cm.result || cm.sample) { return false; }
    var res = cm.result;
    u.xp += res.xp;
    res.streaks.forEach(function (s, i) {
      u.streaks.push({ id: 'camp-' + camp.key + '-' + (i + 1), skill: s.skill, tier: s.tier, source: camp.name });
    });
    u.campPaid = { key: camp.key, xp: res.xp, streaks: res.streaks.length, grade: res.grade.label, at: T.iso(CFG.date) };
    log(u, 'camp', camp.short + ' camp: ' + res.grade.label.toLowerCase() + ' week', '+' + X.fmtXp(res.xp) + ' · ' + res.streaks.length + ' hot streaks', 'good');
    return true;
  }

  /* what the summer needs from you, for the bell: sign up, you're going,
     how it went (until the early signing period) */
  /* your last two published high-school games, newest first */
  function hsNews(p, c, state) {
    if (!p || c.stage.level !== 'hs') { return []; }
    var y = CFG.year;
    var done = hsPlayed(y);
    if (!done) { return []; }
    var season = hsSeasonFor(p, y, state);
    var weeks = T.weeks(y, 'hs');
    var school = SCH.highSchoolOf(p.id);
    var out = [];
    for (var n = done; n >= Math.max(1, done - 1); n -= 1) {
      var g = hsGameAt(season, n);
      if (!g) { continue; }
      var days = Math.max(0, Math.round(T.daysBetween(weeks[n - 1].end, CFG.date)));
      var b = g.box;
      out.push({ id: 'hs-' + y + '-' + n, kind: 'game', icon: 'schedule', ahead: days < 1,
        time: days < 1 ? 'TODAY' : (days < 14 ? days + 'D' : Math.round(days / 7) + 'W'),
        text: 'Week ' + n + ': ' + (g.won ? 'W' : 'L') + ' ' + g.us + '–' + g.them + ' ' + (g.home ? 'vs ' : '@ ') + school.opponents[(n - 1) % school.opponents.length] + '. ' +
          (b.sec > 0 ? b.pts + ' pts, ' + (b.oreb + b.dreb) + ' reb, ' + b.ast + ' ast in ' + Math.round(b.sec / 60) + ' min' : 'Didn\'t play') +
          ', +' + X.fmtXp(g.pay.xp) + (g.pay.cash ? ', +' + X.fmtCash(g.pay.cash) : '') + '.' });
    }
    return out;
  }
  function campNews(p, state) {
    var y = T.classOf - 1;
    var sea = CP.season();
    if (!p || CFG.date < sea.opens || CFG.date >= T.college(y).earlySigning) { return []; }
    var r = repFor(p, state);
    var cm = r && r.camp;
    var u = state.users[p.id] || {};
    if (!cm) { return []; }
    if (!u.camp && !cm.pick) {
      var open = CP.list.filter(function (c) { return CP.status(c, CFG.date) === 'open'; });
      if (!open.length) { return []; }
      return [{ id: 'camp-open-' + y, kind: 'career', icon: 'hot-streak', ahead: true, time: 'NOW',
        text: 'Summer camp sign-ups are open: pick one on the Camps page. ' + open[0].short + ' closes ' + T.fmt(CP.dates(open[0]).closes) + '.' }];
    }
    if (u.camp && cm.status !== 'done') {
      return [{ id: 'camp-signed-' + y, kind: 'career', icon: 'hot-streak', ahead: true, time: 'NOW',
        text: 'You\'re signed up for the ' + cm.camp.name + ', ' + T.fmt(CP.dates(cm.camp).start) + ' to ' + T.fmt(CP.dates(cm.camp).end) + '.' }];
    }
    if (u.camp && cm.result) {
      return [{ id: 'camp-result-' + y, kind: 'career', icon: 'hot-streak', ahead: true, time: 'NOW',
        text: 'A ' + cm.result.grade.label.toLowerCase() + ' week at the ' + cm.camp.name + ': Rep ' + (cm.delta >= 0 ? '+' : '') + cm.delta.toFixed(1) +
          ', ' + X.fmtXp(cm.result.xp) + ', ' + cm.result.streaks.length + ' hot streaks' + (cm.result.offers.length ? ', ' + cm.result.offers.length + ' offer' + (cm.result.offers.length === 1 ? '' : 's') : '') + '.' }];
    }
    return [];
  }

  /* the summer as anyone sees it: which camp, how he played, the offers it
     brought (his Rep change stays his own) */
  function campPublic(cm) {
    if (!cm || !cm.camp) { return null; }
    var out = { key: cm.camp.key, name: cm.camp.name, short: cm.camp.short, where: cm.camp.where, status: cm.status, sample: !!cm.sample,
      dates: CP.dates(cm.camp) };
    if (cm.result) {
      out.grade = cm.result.grade;
      out.avg = cm.result.avg;
      out.gp = cm.result.games.length;
      out.z = cm.result.z;
      out.offers = cm.result.offers.map(function (o) { return { id: o.id, name: o.name, prestige: o.prestige }; });
      out.streaks = cm.result.streaks.length;
    }
    return out;
  }

  /* a sample prospect for the draft: the six at the end of a college season */
  function prospect(p, state, draftYear) {
    /* a draft that has already happened doesn't move when you buy points
       later: only this season's prospects carry what you've bought */
    var r = draftYear - 1 >= CFG.year ? ratingsFor(p, state, draftYear - 1) : baseRatings(p, baseAt(p, draftYear - 1));
    /* a couple of points over the spring */
    var ovr = A.overall(r);
    r = EGE.league.shiftTo(r, Math.min(99, ovr + 2));
    return { id: 'six:' + p.id, six: p.id, name: p.first + ' ' + p.last, age: draftYear - p.born,
      ratings: r, ovr: A.overall(r), pos: A.bestPosition(r), yearsInLeague: 0 };
  }

  /* the sample league's draft for a year, with whichever of the six are in it */
  var draftCache = {};
  function draftFor(draftYear, entrants) {
    var key = draftYear + ':' + entrants.map(function (e) { return e.id + '@' + e.ovr; }).join(',');
    if (draftCache[key]) { return draftCache[key]; }
    var season = draftYear - 1;
    var teams = EGE.league.sample(season, T.nba(season).games);
    var klass = EGE.league.draftClass(draftYear, seed('draft-class:' + draftYear), T.nba(season).draft.picks + 2);
    var res = EGE.draft.run(draftYear, teams, klass, entrants, seed('draft:' + draftYear));
    draftCache[key] = res;
    return res;
  }

  /* every one of the six at the site's date: stage, team, draft */
  var careerCache = { key: null, value: null };
  function careers(state) {
    var key = JSON.stringify(Object.keys(state.users).map(function (id) {
      var u = state.users[id] || {};
      return [id, savedCareer(state, id), u.bumps, u.lit, u.camp];
    })) + CFG.preview;
    if (careerCache.key === key) { return careerCache.value; }
    var now = CFG.date;
    var signingOver = now > T.college(T.classOf - 1).lateSigningEnd;
    var out = {};
    S.players.forEach(function (p) {
      var saved = savedCareer(state, p.id);
      /* the sample's own choices only count once their deadline has passed */
      var sample = {};
      Object.keys(SAMPLE_DECLARED).forEach(function (yr) {
        if (CFG.date > T.nba(+yr - 1).draft.earlyEntry) { sample[yr] = SAMPLE_DECLARED[yr]; }
      });
      var c = { id: p.id, born: p.born, highSchool: SCH.sixSchools[p.id], college: saved.college || null,
        declared: Object.assign(sample, saved.declared || {}), withdrew: (saved.withdrew || []).slice(), sampleCollege: false };
      if (!c.college && signingOver) {
        c.college = offersFor(p, state)[0].id;
        c.sampleCollege = true;
      }
      out[p.id] = c;
    });
    /* the drafts that have happened by now, with the six who were in them */
    for (var dy = T.firstDraft; dy <= T.classOf + T.collegeYears; dy += 1) {
      if (now < T.nba(dy - 1).draft.date) { break; }
      var entrants = [];
      S.players.forEach(function (p) {
        var c = out[p.id];
        if (c.drafted || c.undrafted) { return; }
        var left = T.leftCollege(c);
        if (left === dy || (left === null && dy === T.classOf + T.collegeYears)) { entrants.push(prospect(p, state, dy)); }
      });
      if (!entrants.length) { continue; }
      var res = draftFor(dy, entrants);
      entrants.forEach(function (e) {
        var row = res.filter(function (x) { return x.player.id === e.id; })[0];   /* by id: a saved draft (draftCache) has the same six, made earlier */
        if (row) { out[e.six].drafted = { year: dy, pick: row.pick, round: row.round, team: row.team }; } else { out[e.six].undrafted = dy; }
      });
    }
    S.players.forEach(function (p) {
      var c = out[p.id];
      c.stage = T.stage(c, CFG.year);
      c.level = c.stage.level === 'fa' ? 'nba' : c.stage.level;
      c.team = teamOf(c, CFG.year);
    });
    careerCache = { key: key, value: out };
    return out;
  }

  /* the team he plays for in a season */
  function teamOf(c, year) {
    var st = T.stage(c, year);
    if (st.level === 'hs') {
      var hs = SCH.highSchools[c.highSchool];
      return { kind: 'hs', name: hs.name, short: hs.short, abbr: hs.abbr, conf: hs.league, place: hs.city ? hs.city + ', ' + hs.state : 'TBD' };
    }
    if (st.level === 'college') {
      var col = c.college ? SCH.college[c.college] : null;
      return col ? { kind: 'college', id: col.id, name: col.name, short: col.name, abbr: col.abbr, conf: col.conf }
        : { kind: 'college', name: 'Undecided', short: 'TBD', abbr: 'TBD', conf: 'TBD' };
    }
    if (st.level === 'nba' && c.drafted) {
      var f = EGE.franchises.forSeason(year).filter(function (t) { return t.id === c.drafted.team.id; })[0] || c.drafted.team;
      return { kind: 'nba', id: f.id, name: f.full, short: f.abbr, abbr: f.abbr, conf: f.conf + 'ern Conference' };
    }
    return { kind: 'fa', name: 'Free agent', short: 'FA', abbr: 'FA', conf: '—' };
  }

  /* sample season averages by level (the sample stats are NBA numbers) */
  var LEVEL_STATS = { college: { min: 29, pts: 1.05, reb: 1.05, ast: 1, gp: 0.7 } };
  function statsAt(p, level, state) {
    if (level === 'hs') { return hsStats(p, state); }
    var m = LEVEL_STATS[level];
    if (!m) { return p.stats; }
    var s = Object.assign({}, p.stats);
    s.min = m.min;
    s.pts = Math.round(s.pts * m.pts * 10) / 10;
    s.reb = Math.round(s.reb * m.reb * 10) / 10;
    s.ast = Math.round(s.ast * m.ast * 10) / 10;
    s.gp = Math.round(s.gp * m.gp);
    return s;
  }

  /* high school: his sample season's averages so far (before the season
     opens, last season's) */
  function hsStats(p, state) {
    var year = CFG.year;
    var n = hsPlayed(year);
    if (!n && year > T.classOf - 2) { year -= 1; n = HS_GAMES; }
    var games = hsSeasonFor(p, year, state).games.slice(0, n).filter(function (g) { return g.box && g.box.sec > 0; });
    var sum = function (k) { return games.reduce(function (s, g) { return s + g.box[k]; }, 0); };
    var per = function (k) { return games.length ? Math.round(sum(k) / games.length * 10) / 10 : 0; };
    /* no attempts: no percentage (null) */
    var pct = function (m, a) { return sum(a) ? Math.round(sum(m) / sum(a) * 1000) / 10 : null; };
    return { gp: games.length, min: games.length ? Math.round(sum('sec') / games.length / 6) / 10 : 0, pts: per('pts'),
      reb: games.length ? Math.round((sum('oreb') + sum('dreb')) / games.length * 10) / 10 : 0, ast: per('ast'), stl: per('stl'), blk: per('blk'),
      fg: pct('fgm', 'fga'), tp: pct('tpm', 'tpa') };
  }

  /* boosters stuck on games; Stogsdill starts with a gold one on week 9 */
  /* a booster sits on one game of one season: u.placed keys are
     '<season year>:<week>' (a bare '<week>' from before counts for the
     season the site is in) */
  function placedIn(u, year) {
    var out = {};
    var all = (u && u.placed) || {};
    Object.keys(all).forEach(function (k) {
      var i = k.indexOf(':');
      if (i < 0) { if (year === CFG.year) { out[k] = all[k]; } return; }
      if (Number(k.slice(0, i)) === year) { out[k.slice(i + 1)] = all[k]; }
    });
    return out;
  }
  function placedKey(u, year, week) {
    var all = (u && u.placed) || {};
    if (all[year + ':' + week]) { return year + ':' + week; }
    return year === CFG.year && all[week] ? String(week) : null;
  }
  function placedFor(id, state) {
    if (state.users[id]) { return placedIn(state.users[id], CFG.year); }
    if (blank()) { return {}; }
    return id === 'stogsdill' ? { 9: 'gold' } : {};
  }
  /* the booster on one of his games ('' for none) */
  function boosterAt(state, id, year, week) {
    var u = state.users[id];
    var m = u ? placedIn(u, year) : (year === CFG.year ? placedFor(id, state) : {});
    return m[week] || '';
  }

  function find(id) {
    return S.players.filter(function (p) { return p.id === id; })[0];
  }

  /* sponsor offers: three a season, sized to the player when they're made */
  function sponsorOffersFor(u, p, state) {
    if (!u.offers) {
      var ratings = ratingsFor(p, state);
      u.offers = X.sponsorOffers({ ratings: ratings, year: CFG.year, exclude: u.deals.map(function (d) { return d.criterion; }) },
        seed('sponsors:' + p.id + ':' + CFG.year), 3);
    }
    return u.offers;
  }

  /* a made-up box score around the sample season averages, and what it paid */
  function boxScore(p, rnd, pts, reb, ast) {
    var s = p.stats;
    var minutes = Math.max(10, Math.round(s.min + rnd() * 8 - 4));
    var tpm = s.tp ? Math.min(Math.floor(pts / 3), Math.round(rnd() * 4)) : 0;
    /* attempts from makes at about 36%, with no extra roll so the games after it don't change */
    var tpa = s.tp ? Math.max(tpm, Math.round(tpm / 0.36) + (pts % 2)) : 0;
    var ftm = Math.min(pts - 3 * tpm, Math.round(pts * (0.12 + rnd() * 0.12)));
    var fgm2 = Math.max(0, Math.floor((pts - 3 * tpm - ftm) / 2));
    ftm = pts - 3 * tpm - 2 * fgm2;
    var fgm = fgm2 + tpm;
    var fga = Math.max(fgm, Math.round(fgm / (s.fg / 100) + rnd() * 2 - 1));
    var oreb = Math.round(reb * (0.15 + rnd() * 0.2));
    return { min: minutes, pts: pts, fgm: fgm, fga: Math.max(fga, tpa), tpm: tpm, tpa: tpa, ftm: ftm, fta: ftm + Math.round(rnd() * 2),
      oreb: oreb, dreb: reb - oreb, ast: ast, stl: Math.round(rnd() * s.stl * 2), blk: Math.round(rnd() * s.blk * 2),
      tov: Math.round(rnd() * 4), pf: 1 + Math.round(rnd() * 3) };
  }

  /* points for what he shot, free throws counted in. t: a box or a tally() */
  function trueShooting(t) {
    var tries = 2 * (t.fga + .44 * t.fta);
    return tries ? t.pts / tries * 100 : null;
  }

  /* box scores added up, with how many games, starts, double-doubles and
     triple-doubles. pm is null if a game doesn't have it (from before it was
     saved) */
  function tally(boxes) {
    var out = { gp: 0, gs: 0, sec: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, pm: 0, dd: 0, td: 0 };
    boxes.forEach(function (b) {
      if (!b || !b.sec) { return; }
      var reb = b.oreb + b.dreb;
      var tens = [b.pts, reb, b.ast, b.stl, b.blk].filter(function (n) { return n >= 10; }).length;
      out.gp += 1;
      out.gs += b.starter ? 1 : 0;
      out.reb += reb;
      out.dd += tens >= 2 ? 1 : 0;
      out.td += tens >= 3 ? 1 : 0;
      ['sec', 'pts', 'ast', 'stl', 'blk', 'tov', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta'].forEach(function (k) { out[k] += b[k]; });
      out.pm = out.pm == null || b.pm == null ? null : out.pm + b.pm;
    });
    return out;
  }

  function ok(value) { return Promise.resolve(value); }
  function fail(message) { return Promise.reject(new Error(message)); }
  function log(u, tag, label, note, tone) {
    u.log.unshift({ tag: tag, label: label, note: note || '', tone: tone || '', at: Date.now() });
    u.log = u.log.slice(0, 40);
  }

  /* the week a player is in at the site's date: 0 before his season starts,
     99 once it's over (so no game is "this week" in the offseason) */
  function weekFor(level) {
    if (level === 'fa') { return 0; }
    var span = T.span(CFG.year, level);
    if (CFG.date < span.start) { return 0; }
    if (CFG.date > span.end) { return 99; }
    var w = T.weekOf(CFG.year, level, CFG.date);
    return w ? w.n : 1;
  }

  /* NBA games every team has played by the site's date */
  function gamesPlayed(year) {
    var n = T.nba(year);
    /* the test league goes by its own games (js/sim-data.js), never the date */
    if (testing()) { return year < EGE.testLeague.from() ? n.games : 0; }
    if (CFG.date <= n.opening) { return 0; }
    if (CFG.date >= n.end) { return n.games; }
    return Math.round(n.games * T.daysBetween(n.opening, CFG.date) / T.daysBetween(n.opening, n.end));
  }

  /* the level most of the six are at, for the header */
  function groupLevel(cs) {
    var count = {};
    S.players.forEach(function (p) { var l = cs[p.id].stage.level; count[l] = (count[l] || 0) + 1; });
    return Object.keys(count).sort(function (a, b) { return count[b] - count[a]; })[0];
  }

  /* sample opponents for a season at a level */
  function opponentsFor(p, c) {
    if (c.level === 'hs') { return SCH.highSchoolOf(p.id).opponents.slice(0, 16); }
    if (c.level === 'college') {
      var conf = c.college ? SCH.conferenceOf(c.college).map(function (o) { return o.name; }) : [];
      var others = SCH.colleges.filter(function (o) { return !c.college || o.conf !== SCH.college[c.college].conf; });
      var rnd = seed('nonconf:' + p.id + ':' + CFG.year);
      var non = [];
      while (non.length < 16 - Math.min(conf.length, 10)) {
        var o = others[Math.floor(rnd() * others.length)].name;
        if (non.indexOf(o) === -1) { non.push(o); }
      }
      return non.slice(0, 6).concat(conf.slice(0, 10)).concat(non.slice(6)).slice(0, 16);
    }
    if (c.level === 'nba') { return S.opponents.slice(); }
    return [];
  }

  /* where the six are right now, as a short line for the ticker */
  function stageLine(p, c) {
    if (c.stage.level === 'hs') { return p.last.toUpperCase() + ': ' + c.stage.classYear.toUpperCase() + (SCH.highSchoolOf(p.id).undecided ? ', HIGH SCHOOL UNDECIDED' : ' AT ' + c.team.short.toUpperCase()); }
    if (c.stage.level === 'college') { return p.last.toUpperCase() + ': ' + c.stage.classYear.toUpperCase() + ' AT ' + c.team.short.toUpperCase(); }
    if (c.stage.level === 'nba') { return p.last.toUpperCase() + ': ' + c.team.short + (c.drafted ? ' (NO. ' + c.drafted.pick + ' IN ' + c.drafted.year + ')' : ''); }
    return p.last.toUpperCase() + ': FREE AGENT';
  }

  /* ===================================================================== */

  var data = {
    boosters: BOOSTERS,
    packs: PACKS,
    trainingGain: X.TRAINING_GAIN,

    /* Neon: GET /seasons?is_current=eq.true */
    season: function () {
      var cs = careers(load());
      var level = groupLevel(cs);
      var lead = cs[S.players[0].id];
      S.players.forEach(function (p) { if (cs[p.id].stage.level === level) { lead = lead.stage.level === level ? lead : cs[p.id]; } });
      var st = T.status(CFG.date, level === 'fa' ? 'nba' : level);
      var phase = level === 'hs' ? 'HS ' + lead.stage.classYear.toUpperCase() + ' SEASON'
        : level === 'college' ? lead.stage.classYear.toUpperCase() + ' SEASON'
          : level === 'nba' ? (lead.stage.seasonsInNba === 1 ? 'ROOKIE SEASON' : 'NBA YEAR ' + lead.stage.seasonsInNba) : 'FREE AGENCY';
      if (!st.inSeason) {
        phase = level === 'hs' && CFG.year === T.classOf - 1 ? 'SENIOR YEAR'
          : level === 'college' && CFG.date < T.nba(CFG.year).draft.date ? 'DRAFT DECISIONS' : 'OFFSEASON';
      }
      return ok({ label: CFG.season, phase: phase, week: st.week, inSeason: st.inSeason, level: level, date: CFG.date,
        dateLabel: T.fmt(CFG.date), next: st.next, preview: T.now().label, previewKey: CFG.preview });
    },

    /* the six's high-school season so far (Home, Teams, Scores): null once
       they're past high school. { year, season, played, of, weeks (newest
       first, a line per game), records } */
    highSchool: function (year) {
      var y = year || CFG.year;
      if (y < T.classOf - 2 || y > T.classOf - 1 || (!year && groupLevel(careers(load())) !== 'hs')) { return ok(null); }
      return ok({ year: y, season: T.seasonLabel(y), played: hsPlayed(y), of: HS_GAMES, weeks: hsWeeks(y), records: hsRecords(y) });
    },

    /* Neon: GET /players?select=*,player_ratings(*) */
    listPlayers: function () {
      var state = load();
      return ok(S.players.map(function (p) { return summary(p, state); }));
    },

    /* how tall one of the six is now, in inches */
    heightOf: function (id) { var p = find(id); return heightAt(p, CFG.year, careers(load())[id].stage.level === 'nba'); },

    /* Neon: GET /players?id=eq.<id>&select=*,player_ratings(*),games(*),boosters(*) */
    getPlayer: function (id) {
      var p = find(id);
      if (!p) { return fail('No player with id ' + id); }
      var state = load();
      var out = summary(p, state);
      out.ratings = ratingsFor(p, state);
      out.ovrByPos = A.overallByPosition(out.ratings);
      out.archetypes = A.archetypeScores(out.ratings).slice(0, 3);
      out.schedule = data._schedule(p, state);
      out.week = weekFor(careers(state)[id].level);
      out.boostersPlaced = Object.keys(placedFor(id, state)).length;
      /* Neon: contracts?player_id=eq.<id>&order=signed_at.desc&limit=1
         sample: his rookie-scale deal from the draft */
      var c = careers(state)[id];
      out.contract = null;
      if (c.stage.level === 'nba' && c.drafted) {
        out.contract = { team: c.team.name, years: Math.max(1, 4 - (c.stage.seasonsInNba - 1)), rookie: true,
          aav: EGE.management.rookieScale(c.drafted.pick, c.drafted.year), xp: X.salaryXP({ rookieScale: true }) };
      }
      /* Neon: sponsor_deals?player_id=eq.<id>&active=is.true */
      out.deals = ((state.users[id] || {}).deals || []).slice();
      /* Neon: hot_streaks?player_id=eq.<id>&lit_at=not.is.null (anyone can
         see a streak that's burning: it's on the schedule) */
      var next = nextHsGame(p, state);
      var burning = litFor(state, id).map(function (l) { return litStatus(l, next); }).filter(function (l) { return l.status === 'burning'; });
      out.streaks = { burning: burning, boosts: next ? ST.boosts(ST.burningAt(litFor(state, id), next.year, 'hs', next.n)) : {} };
      return ok(out);
    },

    tally: tally,
    trueShooting: trueShooting,

    /* every season so far, oldest first: { year, season, age, team (three
       letters), teamName, pos, reg, po }. reg and po (the playoffs) are totals like tally()'s, or null. High
       school is the games played so far, and has no playoffs yet; the NBA is
       the sim's (js/sim-data.js), which doesn't count double-doubles.
       Nobody plays college games yet. */
    getSeasons: function (id) {
      var p = find(id);
      if (!p) { return fail('No player with id ' + id); }
      var state = load();
      var c = careers(state)[id];
      var fromSim = function (t) { return t ? Object.assign({ dd: null, td: null }, t, { gp: t.g, reb: t.oreb + t.dreb }) : null; };
      var out = [];
      for (var y = T.first; y <= CFG.year; y += 1) {
        var tm = teamOf(c, y);
        out.push({ year: y, season: T.seasonLabel(y), age: y - p.born, team: tm.abbr, teamName: tm.name, pos: 'TBD', level: T.stage(c, y).level, reg: null, po: null });
      }
      return Promise.all(out.map(function (s) {
        if (s.level === 'hs') { s.reg = tally(hsSeasonFor(p, s.year, state).games.slice(0, hsPlayed(s.year)).map(function (g) { return g.box; })); }
        if (s.level !== 'nba') { return s; }
        return data.simPlayerSeason(id, s.year).then(function (got) {
          s.reg = fromSim(got && got.rs);
          s.po = fromSim(got && got.po);
          return s;
        });
      }));
    },

    /* every game his team has played in a season, oldest first: { date
       ('1995-11-24'), home, opp (three letters), oppName, won, us, them, po (a
       playoff game), box (as slimBox() keeps it; null or no sec: he missed
       it), out (why he missed it) }. The sim has no injuries yet, so nothing
       fills in `out`. */
    getGameLog: function (id, year) {
      var p = find(id);
      if (!p) { return fail('No player with id ' + id); }
      var state = load();
      var level = T.stage(careers(state)[id], year).level;
      if (level === 'hs') { return ok(hsSeasonFor(p, year, state).games.slice(0, hsPlayed(year)).map(function (g) { return hsLogged(p, year, g); })); }
      if (level !== 'nba') { return ok([]); }
      return data.simGameLog(id, year).then(function (games) {
        return games.reverse().map(function (g) {
          return { date: g.day, home: g.home, opp: g.opp, oppName: '', won: g.won, us: g.us, them: g.them, po: g.round > 0, box: g.box, booster: g.booster };
        });
      });
    },

    /* this season's games, first to last, the ones to come too: like
       getGameLog()'s, plus played, logo (a file, or null: high schools have
       none), nick ('Bulls', NBA only), record (the opponent's [won, lost], or null), booster (which kind
       is on it, or null), streaks ([{ skill, tier }], or null) and key (what
       placeBooster and peelBooster take; null: no boosters on this one).
       One that isn't played has no score and no box. Resolves to { today,
       games } */
    getSchedule: function (id) {
      var p = find(id);
      if (!p) { return fail('No player with id ' + id); }
      var state = load();
      var year = CFG.year;
      var level = T.stage(careers(state)[id], year).level;
      var today = T.iso(CFG.date);
      if (level === 'hs') {
        var done = hsPlayed(year);
        var placed = placedFor(id, state);
        return ok({ today: today, games: hsSeasonFor(p, year, state).games.map(function (g) {
          var played = g.n <= done;
          var lit = played ? g.streaks : ST.burningAt(litFor(state, id), year, 'hs', g.n);
          return Object.assign(hsLogged(p, year, g), played ? {} : { won: null, us: null, them: null, box: null },
            { played: played, logo: null, record: null, booster: g.booster || placed[g.n] || null, streaks: lit && lit.length ? lit : null, key: g.n });
        }) });
      }
      if (level !== 'nba') { return ok({ today: today, games: [] }); }
      return Promise.all([data.getGameLog(id, year), data.simComing(id, year), data.listStandings(year)]).then(function (r) {
        var teams = EGE.franchises.forSeason(year);
        var records = {};
        r[2].east.concat(r[2].west).forEach(function (t) { records[t.abbr] = [t.w, t.l]; });
        return { today: today, games: r[0].map(function (g) { return Object.assign({ played: true }, g); }).concat(r[1].map(function (g) {
          return { played: false, date: g.day, home: g.home, opp: g.opp, won: null, us: null, them: null, po: false, box: null, booster: g.booster };
        })).map(function (g) {
          var t = teams.filter(function (x) { return x.abbr === g.opp; })[0];
          return Object.assign(g, { oppName: t.full, nick: t.name, logo: EGE.logos.src(t.name, year), record: records[g.opp] || null, streaks: null, key: null });
        }) };
      });
    },

    _schedule: function (p, state) {
      var c = careers(state)[p.id];
      var level = c.level;
      var rnd = seed('games:' + p.id + ':' + CFG.year);
      var placed = placedFor(p.id, state);
      var now = weekFor(level);
      var stats = statsAt(p, level, state);
      p = Object.assign({}, p, { stats: stats });
      /* final scores by level: high school in the 50s and 60s, college 70s, the NBA of 1999 in the 90s */
      var base = level === 'hs' ? 50 : (level === 'college' ? 64 : 88);
      var injured = p.injury && CFG.preview === 'rookie';
      var ovr = baseAt(p, CFG.year);
      /* high school: his sample season, played by the engine (js/highschool.js) */
      if (level === 'hs') {
        var hsYear = hsSeasonFor(p, CFG.year, state);
        var names = opponentsFor(p, c);
        var hsDone = hsPlayed(CFG.year);
        return hsYear.games.map(function (hg, i) {
          var g = { week: i + 1, opp: names[i % names.length], home: hg.home, played: i < hsDone, booster: placed[i + 1] || '', streaks: hg.streaks || null };
          if (g.played) {
            var min = hg.box.sec / 60;
            g.result = hg.won ? 'W' : 'L';
            g.score = hg.us + '–' + hg.them;
            g.pts = hg.box.pts;
            g.reb = hg.box.oreb + hg.box.dreb;
            g.ast = hg.box.ast;
            g.box = Object.assign({}, hg.box, { min: Math.round(min) });
            /* graded against his overall when it was played (what it paid) */
            g.pay = X.gamePay({ phase: 'hs', ovr: hg.ovr || hsYear.ovr, minutes: min, box: g.box });
          }
          return g;
        });
      }
      return opponentsFor(p, c).map(function (opp, i) {
        var week = i + 1;
        var played = week < now;
        var g = { week: week, opp: opp, home: i % 2 === 0, played: played, booster: placed[week] || '' };
        if (played) {
          var us = base + Math.floor(rnd() * 30);
          var them = base + Math.floor(rnd() * 30);
          if (us === them) { us += 2; }
          g.result = us > them ? 'W' : 'L';
          g.score = us + '–' + them;
          g.pts = Math.max(0, Math.round(stats.pts + (rnd() * 14 - 7)));
          g.reb = Math.max(0, Math.round(stats.reb + (rnd() * 4 - 2)));
          g.ast = Math.max(0, Math.round(stats.ast + (rnd() * 4 - 2)));
          g.box = boxScore(p, rnd, g.pts, g.reb, g.ast);
          if (injured && week >= now - 1) { g.result = '—'; g.score = 'DNP'; g.pts = g.reb = g.ast = 0; g.box = { min: 0 }; }
          /* graded against the overall at the time */
          g.pay = X.gamePay({ phase: level, ovr: ovr, minutes: g.box.min, box: g.box });
        }
        return g;
      });
    },

    /* the season the team pages show: the league's own, or its first one
       (1997-98, before opening night) while the six are in high school */
    teamsYear: function () { return testing() ? EGE.testLeague.year() : Math.max(CFG.year, T.nbaFirst); },
    testing: testing,

    /* everyone in the NBA (before 1997-98: as that season starts), for
       "Shades of..." on Progression (js/shades.js) */
    listNba: function () {
      var out = [];
      var year = data.teamsYear();
      leagueAt(year, 0).forEach(function (t) {
        t.roster.forEach(function (p) {
          if (p.real) { out.push({ id: p.id, name: p.name, team: t.full || t.name, pos: p.pos, ovr: p.ovr, nbaId: p.nbaId, ratings: p.ratings, height: p.height, born: year - p.age }); }
        });
      });
      return ok(out);
    },

    /* the seasons the team pages can show, first to last: from 1996-97, the
       real one before the sim (js/season-1996.js); id: only this team's */
    teamSeasons: function (id) {
      var out = [];
      for (var y = EGE.past ? EGE.past.year : T.nbaFirst; y <= data.teamsYear(); y += 1) {
        if (!id || EGE.franchises.plays(EGE.franchises.byId[id], y)) { out.push(y); }
      }
      return out;
    },

    /* how the season before this one ended, as { team id: sort key }, best
       first (a team that didn't play it isn't in there): the order of the
       standings until the first game */
    lastFinish: function (year) {
      var out = {};
      if (year <= T.nbaFirst) {
        var f = EGE.franchises.finish1996;
        ['East', 'West'].forEach(function (c) { f[c].forEach(function (r, i) { out[r[0]] = i / 1e5 - r[1] / (r[1] + r[2]); }); });
        return out;
      }
      leagueAt(year - 1, T.nba(year - 1).games).slice().sort(function (a, b) { return b.w - a.w || (a.city < b.city ? -1 : 1); })
        .forEach(function (t, i) { out[t.id] = i / 1e5 - t.w / (t.w + t.l); });
      return out;
    },

    /* Neon: GET /standings?season=eq.<season>&order=conference,rank
       year: another season than the league's own (data.teamsYear()) */
    listStandings: function (year) {
      year = year || CFG.year;
      if (EGE.past && year === EGE.past.year) { return ok(EGE.past.standings()); }
      if (year < T.nbaFirst) {
        return ok({ east: [], west: [], playoffLine: 8, playInLine: 0, games: 0,
          note: 'The NBA side of the sim starts with the ' + T.seasonLabel(T.nbaFirst) + ' season, when the six are in college.' });
      }
      var games = gamesPlayed(year);
      var league = leagueAt(year, games);
      /* two teams in one city (the Lakers and Clippers): "LA Lakers" */
      function label(t) {
        var shared = league.filter(function (o) { return o.city === t.city; }).length > 1;
        return shared ? t.city.replace('Los Angeles', 'LA') + ' ' + t.name : t.city;
      }
      /* everyone 0-0: in the order last season ended, a new team last */
      var last = games ? {} : data.lastFinish(year);
      function before(t) { return last[t.id] == null ? 9 : last[t.id]; }
      function rows(conf) {
        var list = league.filter(function (t) { return t.conf === conf; })
          .sort(function (a, b) { return b.w - a.w || before(a) - before(b) || (a.city < b.city ? -1 : 1); });
        var leader = list[0];
        return list.map(function (t, i) {
          return { rank: i + 1, id: t.id, team: label(t), full: t.full, abbr: t.abbr, w: t.w, l: t.l, mode: t.mode,
            pct: (games ? t.w / (t.w + t.l) : 0).toFixed(3).replace(/^0/, ''),
            gb: i === 0 || !games ? '—' : (((leader.w - t.w) + (t.l - leader.l)) / 2).toFixed(1) };
        });
      }
      /* eight a conference made the playoffs until the play-in (2020-21) */
      return ok({ east: rows('East'), west: rows('West'), playoffLine: year >= 2020 ? 6 : 8, playInLine: year >= 2020 ? 10 : 0,
        games: games, of: T.nba(year).games });
    },

    /* Neon: GET /teams?id=eq.<id>&season=eq.<season>&select=*,players(*)
       Resolves to { team } */
    getTeam: function (id, year) {
      year = year || CFG.year;
      if (EGE.past && year === EGE.past.year) { return EGE.past.team(id) ? ok({ team: EGE.past.team(id) }) : fail('No team ' + id); }
      if (year < T.nbaFirst) { return fail('The NBA side of the sim starts in ' + T.seasonLabel(T.nbaFirst) + '.'); }
      var team = leagueAt(year, gamesPlayed(year)).filter(function (t) { return t.id === id; })[0];
      return team ? ok({ team: team }) : fail('No team ' + id);
    },

    /* Neon: GET /games?week=eq.<week>&player_id=not.is.null */
    listScores: function () {
      var state = load();
      var out = [];
      S.players.forEach(function (sp) {
        var games = data._schedule(sp, state).filter(function (g) { return g.played; });
        var g = games[games.length - 1];
        if (!g) { return; }
        var p = summary(sp, state);
        var opp = (g.home ? 'vs ' : '@ ') + g.opp;
        var line = g.score === 'DNP' ? opp + ' · OUT, ' + (sp.injury || '').split('·').pop().trim()
          : opp + ' · ' + g.pts + ' PTS · ' + g.reb + ' REB · ' + g.ast + ' AST';
        out.push({ player: p, result: g.result, score: g.score, line: line });
      });
      return ok(out);
    },

    /* Neon: GET /news?order=created_at.desc&limit=8 */
    ticker: function () {
      if (CFG.preview === 'rookie') { return ok(S.ticker.slice()); }
      var state = load();
      var cs = careers(state);
      var lines = S.players.map(function (p) { return stageLine(p, cs[p.id]); });
      var next = T.calendar(CFG.year).concat(T.calendar(CFG.year + 1)).filter(function (e) { return e.date >= CFG.date; }).slice(0, 3);
      return ok(next.map(function (e) { return T.fmt(e.date).toUpperCase() + ': ' + e.label.toUpperCase(); }).concat(lines));
    },

    /* Neon: GET /notifications?or=(user_id.is.null,user_id.eq.<me>)&order=created_at.desc */
    listNotifications: function (userId) {
      var state = load();
      var read = userId ? user(state, userId).read : (state.guestRead || []);
      var league = S.notifications.league;
      var mine = S.notifications.mine;
      if (CFG.preview !== 'rookie') {
        /* before the NBA: the calendar is the news */
        league = T.calendar(CFG.year).concat(T.calendar(CFG.year + 1)).filter(function (e) { return e.date >= CFG.date; }).slice(0, 4)
          .map(function (e) {
            var days = T.daysBetween(CFG.date, e.date);
            return { id: 'cal-' + e.key + '-' + T.iso(e.date), kind: 'schedule', icon: 'schedule', text: e.label + ': ' + T.fmt(e.date) + '.', ahead: true,
              time: days < 1 ? 'TODAY' : (days < 14 ? 'IN ' + days + 'D' : 'IN ' + Math.round(days / 7) + 'W') };
          });
        /* yours: what the timeline needs from you now */
        mine = [];
        if (userId) {
          var c = careers(state)[userId];
          if (settleCamp(state, userId)) { save(state); }
          campNews(find(userId), state).forEach(function (n) { mine.push(n); });
          hsNews(find(userId), c, state).forEach(function (n) { mine.push(n); });
          var col = T.college(T.classOf - 1);
          if (c.stage.level === 'hs' && CFG.year === T.classOf - 1 && !savedCareer(state, userId).college && CFG.date <= col.lateSigningEnd) {
            mine.push({ id: 'career-offers-' + T.classOf, kind: 'career', icon: 'players', ahead: true, time: 'NOW',
              text: offersFor(find(userId), state).length + ' colleges have offered you a scholarship. Sign with one under Career, on your Player Dashboard, by ' + T.fmt(col.lateSigningEnd) + '.' });
          }
          if (c.stage.level === 'college') {
            var el = T.eligibility(c, CFG.year + 1);
            var n = T.nba(CFG.year).draft;
            if (el.status === 'early' && CFG.date <= n.earlyEntry) {
              mine.push({ id: 'career-declare-' + n.year, kind: 'career', icon: 'players', ahead: true, time: 'NOW',
                text: 'Declare for the ' + n.year + ' draft by ' + T.fmt(n.earlyEntry) + ', or stay in school. Your draft stock is under Career, on your Player Dashboard.' });
            }
          }
        }
      }
      var list = (userId ? mine.concat(league) : league)
        .map(function (n) { return Object.assign({}, n, { unread: read.indexOf(n.id) === -1 }); });
      return ok(list);
    },

    /* Neon: POST /rpc/mark_notifications_read */
    markNotificationsRead: function (userId) {
      /* what's in the list now (a camp result or a week that isn't out yet
         still comes in unread later), on top of what was read before */
      return data.listNotifications(userId).then(function (list) {
        var run = userId ? function (fn) { return change(fn, MINE); } : function (fn) { return Promise.resolve().then(fn); };
        return run(function () {
          var state = load();
          var had = userId ? (user(state, userId).read || []) : (state.guestRead || []);
          var all = had.slice();
          list.concat(S.notifications.league, userId ? S.notifications.mine : []).forEach(function (n) { if (all.indexOf(n.id) === -1) { all.push(n.id); } });
          all = all.slice(-200);
          if (userId) { user(state, userId).read = all; } else { state.guestRead = all; }
          save(state);
          return ok(true);
        });
      });
    },

    /* Neon: GET /wallets?user_id=eq.<me> */
    getWallet: function (userId) {
      var state = load();
      var u = user(state, userId);
      settleCamp(state, userId);
      save(state);
      return ok({ xp: u.xp, cash: u.cash });
    },

    /* Neon: GET /inventory?user_id=eq.<me> */
    getInventory: function (userId) {
      var state = load();
      var u = user(state, userId);
      settleCamp(state, userId);
      save(state);
      return ok({ boosters: Object.assign({}, u.boosters), streaks: u.streaks.slice(), log: u.log.slice(), training: u.training,
        trainingPrice: X.trainingCost(u.training) });
    },

    /* Everything on the Progression page is bought at once (Sam, 2026-12-30:
       plan it, then lock it in): all of it or, if the XP isn't there, none.
         points    { rating: how many points }, at the prices for his NBA height (js/economy.js, builds)
         training  { athletics rating: how many sessions }: +3 each, and the price doubles
                   every session. Then a d12: 1 = overtrained (the 3 back off), 2-3 = sore
                   (-1 to a random rating), 4-12 = clean
         boosters  { kind: how many }. The page buys these one at a time, on their own
       Neon: POST /rpc/buy_plan -> checks the XP and rolls the dice in Postgres */
    buyPlan: function (userId, plan) {
      return change(function () {
        var state = load();
        var u = user(state, userId);
        var p = find(userId);
        var before = ratingsFor(p, state);
        var sum = data.planCost(plan, before, p.height, u.training);
        if (!sum.total) { return fail('There\'s nothing in your plan.'); }
        if (!isFinite(sum.total)) { return fail('Something in your plan can\'t be bought.'); }
        if (sum.total > u.xp) { return fail('Not enough XP. That costs ' + X.fmtXp(sum.total) + '.'); }
        u.xp -= sum.total;
        Object.keys(plan.points || {}).forEach(function (key) {
          u.bumps[key] = (u.bumps[key] || 0) + plan.points[key];
          log(u, 'points', A.byKey[key].label + ' +' + plan.points[key], X.fmtXp(sum.points[key]));
        });
        Object.keys(plan.boosters || {}).forEach(function (kind) {
          var b = BOOSTERS[kind];
          u.boosters[kind] = (u.boosters[kind] || 0) + plan.boosters[kind];
          log(u, 'booster', plan.boosters[kind] + ' × ' + b.name + ' (' + b.mult + ')', X.fmtXp(b.price * plan.boosters[kind]));
        });
        var rolls = [];
        Object.keys(plan.training || {}).forEach(function (key) {
          for (var i = 0; i < plan.training[key]; i += 1) { rolls.push(trainOnce(u, A.byKey[key])); }
        });
        save(state);
        return ok({ cost: sum.total, xp: u.xp, rolls: rolls, ovrBefore: A.overall(before), ovr: A.overall(ratingsFor(p, state)) });
      }, MINE);
    },
    /* what a plan costs: { total, points: { rating: xp } }. Infinity: it can't be bought */
    planCost: function (plan, ratings, height, trained) {
      var out = { total: 0, points: {} };
      var each = function (what, fn) {
        Object.keys(what || {}).forEach(function (k) { out.total += what[k] > 0 && what[k] % 1 === 0 ? fn(k, what[k]) : Infinity; });
      };
      each(plan.points, function (key, n) {
        var a = A.byKey[key];
        out.points[key] = a && !a.trainingOnly ? X.costFor(ratings[key], n, X.skillFactor(key, height)) : Infinity;
        return out.points[key];
      });
      each(plan.boosters, function (kind, n) { return BOOSTERS[kind] ? BOOSTERS[kind].price * n : Infinity; });
      each(plan.training, function (key, n) {
        var xp = 0;
        for (var i = 0; i < n; i += 1) { xp += X.trainingCost(trained); trained += 1; }
        return A.byKey[key] && A.byKey[key].trainingOnly ? xp : Infinity;
      });
      return out;
    },

    /* Neon: GET /hot_streaks?player_id=eq.<me>
       Your hot streaks: the ones you have, the ones you've lit, and
       whether you can light one now (and if not, why). */
    getStreaks: function (userId) {
      var p = find(userId);
      if (!p) { return fail('No player with id ' + userId); }
      var state = load();
      var u = user(state, userId);
      settleCamp(state, userId);
      save(state);
      var next = nextHsGame(p, state);
      var lit = u.lit.map(function (l) { return litStatus(l, next); });
      var burning = lit.filter(function (l) { return l.status === 'burning'; });
      var level = careers(state)[userId].level;
      var why = '';
      if (level !== 'hs') {
        why = 'Streaks count in high-school games for now. College and NBA games will use them once the six play in the sim.';
      } else if (!next) {
        why = 'High school is over. Save them for college.';
      } else if (burning.length >= ST.MAX_LIT) {
        why = 'Two streaks are already burning. Light another when one cools off.';
      }
      var left = next ? HS_GAMES - next.n + 1 : 0;
      return ok({
        owned: u.streaks.map(function (s) {
          var same = burning.filter(function (l) { return l.skill === s.skill; })[0];
          return Object.assign({}, s, { label: ST.label(s), text: ST.text(s),
            blocked: same ? 'Your ' + ST.skill[s.skill].label.toLowerCase() + ' streak is still burning.' : '',
            short: next && ST.tiers[s.tier].games > left ? left : 0 });
        }),
        lit: lit.slice().reverse(), burning: burning, max: ST.MAX_LIT, level: level,
        next: next ? { year: next.year, n: next.n, season: T.seasonLabel(next.year), left: left } : null,
        canLight: !why, why: why
      });
    },

    /* Neon: POST /rpc/light_streak { streak_id } -> the rules are checked
       in Postgres: high school only for now, a next game to start on, two
       burning at most, never two of the same skill */
    lightStreak: function (userId, streakId) {
      return change(function () {
        var p = find(userId);
        if (!p) { return fail('No player with id ' + userId); }
        var state = load();
        var u = user(state, userId);
        var s = u.streaks.filter(function (x) { return x.id === streakId; })[0];
        if (!s) { return fail('You don\'t have that streak.'); }
        if (careers(state)[userId].level !== 'hs') { return fail('Streaks count in high-school games for now.'); }
        var next = nextHsGame(p, state);
        if (!next) { return fail('High school is over. Save it for college.'); }
        var burning = u.lit.map(function (l) { return litStatus(l, next); }).filter(function (l) { return l.status === 'burning'; });
        if (burning.length >= ST.MAX_LIT) { return fail('Two streaks are already burning. Light another when one cools off.'); }
        if (burning.some(function (l) { return l.skill === s.skill; })) { return fail('Your ' + ST.skill[s.skill].label.toLowerCase() + ' streak is still burning.'); }
        var t = ST.tiers[s.tier];
        var l = { id: s.id, skill: s.skill, tier: s.tier, source: s.source, year: next.year, level: 'hs', from: next.n, games: t.games, lit: T.iso(CFG.date) };
        u.streaks = u.streaks.filter(function (x) { return x.id !== streakId; });
        u.lit.push(l);
        log(u, 'streak', ST.label(s), '+' + t.plus + ' for ' + t.games + ' games, from game ' + next.n, 'good');
        save(state);
        return ok(litStatus(l, next));
      }, MINE);
    },

    /* Neon: POST /rpc/place_booster { week, kind } -> only on unplayed games */
    placeBooster: function (userId, week, kind) {
      return change(function () {
        var state = load();
        var u = user(state, userId);
        var level = careers(state)[userId].level;
        var mine = placedIn(u, CFG.year);
        if (!BOOSTERS[kind]) { return fail('No such booster.'); }
        if (week < weekFor(level) || (level === 'hs' && week <= hsPlayed(CFG.year))) { return fail('That game is already played.'); }
        if (mine[week]) { return fail('That game already has a booster.'); }
        if (Object.keys(mine).length >= CFG.boosterLimit) { return fail('You can place ' + CFG.boosterLimit + ' boosters a season.'); }
        if (!u.boosters[kind]) { return fail('You have no ' + BOOSTERS[kind].name + 's.'); }
        u.boosters[kind] -= 1;
        u.placed = u.placed || {};
        u.placed[CFG.year + ':' + week] = kind;
        save(state);
        return ok(true);
      }, MINE);
    },

    /* Neon: POST /rpc/peel_booster { week } */
    peelBooster: function (userId, week) {
      return change(function () {
        var state = load();
        var u = user(state, userId);
        var key = placedKey(u, CFG.year, week);
        var kind = key && u.placed[key];
        var level = careers(state)[userId].level;
        if (!kind) { return fail('No booster there.'); }
        if (week < weekFor(level) || (level === 'hs' && week <= hsPlayed(CFG.year))) { return fail('Played games keep their booster.'); }
        delete u.placed[key];
        u.boosters[kind] = (u.boosters[kind] || 0) + 1;
        save(state);
        return ok(true);
      }, MINE);
    },

    /* Neon: GET /cards?owner_id=eq.<me>&order=created_at.desc */
    listCards: function (userId) {
      var state = load();
      var u = user(state, userId);
      save(state);
      return ok(u.cards.slice().reverse().map(function (c) {
        var p = find(c.player);
        return { player: c.player, name: p.first + ' ' + p.last, last: p.last, tier: c.tier, serial: c.serial };
      }));
    },

    /* Neon: POST /rpc/open_pack { pack } -> the draw must happen in Postgres */
    openPack: function (userId, packId) {
      return change(function () {
        var state = load();
        var u = user(state, userId);
        var pack = PACKS[packId];
        if (!pack) { return fail('Unknown pack'); }
        if (pack.price > u.cash) { return fail('Not enough cash. That pack costs ' + X.fmtCash(pack.price) + '.'); }
        u.cash -= pack.price;
        var pulled = [];
        for (var i = 0; i < pack.cards; i += 1) {
          var roll = Math.random() * 100;
          var tier = 'basic';
          Object.keys(pack.odds).some(function (t) { roll -= pack.odds[t]; tier = t; return roll < 0; });
          var p = S.players[Math.floor(Math.random() * S.players.length)];
          var card = { player: p.id, tier: tier, serial: u.cards.length + 1 };
          u.cards.push(card);
          pulled.push({ player: p.id, name: p.first + ' ' + p.last, last: p.last, tier: tier, serial: card.serial });
        }
        save(state);
        return ok({ cards: pulled, cash: u.cash });
      }, MINE);
    },

    /* Neon: GET /sponsor_offers?player_id=eq.<me> and /sponsor_deals?player_id=eq.<me>
       Offers are made once a season, sized to the player's ratings then. */
    getSponsors: function (userId) {
      var state = load();
      var u = user(state, userId);
      if (careers(state)[userId].stage.level !== 'nba') {
        save(state);
        return ok({ offers: [], deals: u.deals.slice(), max: X.MAX_DEALS,
          closed: 'Sponsors start in the NBA.' });
      }
      var offers = sponsorOffersFor(u, find(userId), state);
      save(state);
      return ok({ offers: offers.slice(), deals: u.deals.slice(), max: X.MAX_DEALS });
    },

    /* Neon: POST /rpc/sign_sponsor { offer_id } -> pays the signing bonus */
    signSponsor: function (userId, sponsorId) {
      return change(function () {
        var state = load();
        var u = user(state, userId);
        if (careers(state)[userId].stage.level !== 'nba') { return fail('Sponsors are for pros only.'); }
        var offers = sponsorOffersFor(u, find(userId), state);
        var offer = offers.filter(function (o) { return o.sponsorId === sponsorId; })[0];
        if (!offer) { return fail('That offer is gone.'); }
        if (u.deals.length >= X.MAX_DEALS) { return fail('You already have ' + X.MAX_DEALS + ' sponsors. A deal has to run out first.'); }
        if (u.deals.some(function (d) { return d.criterion === offer.criterion; })) { return fail('You already have a deal for that.'); }
        var deal = Object.assign({ signed: CFG.year, seasonsLeft: offer.seasons, hits: 0, paid: offer.bonus }, offer);
        u.deals.push(deal);
        u.offers = offers.filter(function (o) { return o.sponsorId !== sponsorId; });
        if (offer.pays === 'xp') { u.xp += offer.bonus; } else { u.cash += offer.bonus; }
        var amount = offer.pays === 'xp' ? X.fmtXp(offer.bonus) : X.fmtCash(offer.bonus);
        log(u, 'sponsor', offer.sponsor + ' · ' + offer.seasons + (offer.seasons === 1 ? ' season' : ' seasons'), '+' + amount + ' bonus', 'good');
        save(state);
        return ok({ deal: deal, xp: u.xp, cash: u.cash });
      }, MINE);
    },

    /* Neon: POST /rpc/decline_sponsor { offer_id } */
    declineSponsor: function (userId, sponsorId) {
      return change(function () {
        var state = load();
        var u = user(state, userId);
        u.offers = sponsorOffersFor(u, find(userId), state).filter(function (o) { return o.sponsorId !== sponsorId; });
        save(state);
        return ok(true);
      }, MINE);
    },

    /* --- careers ---------------------------------------------------------- */

    /* Neon: GET /careers?player_id=eq.<id> (+ recruiting offers, draft entries)
       Everything about where he's been and what's next: the road season by
       season, recruiting, and the draft (eligibility, stock, result). */
    getCareer: function (id) {
      var p = find(id);
      if (!p) { return fail('No player with id ' + id); }
      var state = load();
      var c = careers(state)[id];
      var hs = SCH.highSchoolOf(id);
      var out = { id: id, stage: c.stage, level: c.level, team: c.team, highSchool: hs,
        college: c.college ? Object.assign({ sample: c.sampleCollege }, SCH.college[c.college]) : null,
        drafted: c.drafted ? { year: c.drafted.year, pick: c.drafted.pick, round: c.drafted.round, team: { id: c.drafted.team.id, full: c.drafted.team.full, abbr: c.drafted.team.abbr } } : null,
        undrafted: c.undrafted || null };
      /* where he is in the class of 1997 (#rankings) */
      var reps = repAll(state);
      out.classRank = reps ? publicStanding(reps[id].standing) : null;

      /* the road: every season so far and the ones still planned */
      var lastYear = Math.max(CFG.year, T.classOf + T.collegeYears - 1);
      out.road = [];
      for (var y = T.first; y <= lastYear + 1 && y <= T.last; y += 1) {
        var st = T.stage(c, y);
        var tm = teamOf(c, y);
        if (y > CFG.year && (st.level === 'fa' || st.level === 'nba')) {
          /* the future past college: the NBA, through whichever draft he enters */
          var left = T.leftCollege(c);
          var dy = (c.drafted && c.drafted.year) || left || T.classOf + T.collegeYears;
          var label = c.drafted ? 'NBA, ' + tm.name : (left ? 'The NBA, through the ' + dy + ' draft'
            : 'The NBA, by the ' + dy + ' draft at the latest (or earlier if he declares)');
          var short = c.drafted ? tm.short : (left ? dy + ' draft' : dy + ' draft at the latest');
          out.road.push({ year: y, season: T.seasonLabel(y) + ' →', future: true, team: tm,
            stage: { level: 'future', label: label, short: short } });
          break;
        }
        out.road.push({ year: y, season: T.seasonLabel(y), stage: st, team: tm, now: y === CFG.year, past: y < CFG.year, later: y > CFG.year,
          ovr: y <= CFG.year ? A.overall(ratingsFor(p, state, y)) : null });
      }

      /* recruiting: the senior year */
      var col = T.college(T.classOf - 1);
      out.signing = { early: col.earlySigning, late: col.lateSigning, end: col.lateSigningEnd,
        open: CFG.date >= col.earlySigning && CFG.date <= col.lateSigningEnd,
        before: CFG.date < col.earlySigning };
      if (CFG.year >= T.classOf - 1 && CFG.date <= col.lateSigningEnd) { out.offers = offersFor(p, state); }
      /* the summer camp after the junior year */
      if (CFG.year >= T.classOf - 2 && CFG.year <= T.classOf - 1) {
        var rr = repFor(p, state);
        out.camp = rr && rr.status !== 'junior' ? campPublic(rr.camp) : null;
        out.campOpens = CP.season().opens;
      }

      /* the draft at the end of this season */
      if (c.stage.level === 'college' || (c.stage.level === 'hs' && CFG.year === T.classOf - 1)) {
        var dy = c.stage.level === 'college' ? CFG.year + 1 : T.firstDraft;
        var el = T.eligibility(c, dy);
        var n = T.nba(dy - 1).draft;
        el.canDeclare = el.status === 'early' && c.stage.level === 'college' && CFG.date <= n.earlyEntry;
        el.canWithdraw = el.status === 'declared' && el.canWithdraw && CFG.date <= n.withdraw;
        el.draftDate = n.date;
        out.draft = el;
        if (c.stage.level === 'college') {
          var klass = EGE.league.draftClass(dy, seed('draft-class:' + dy), n.picks + 2);
          out.stock = EGE.draft.stock(prospect(p, state, dy), klass, dy);
        }
      }
      return ok(out);
    },

    /* Neon: GET /camps, camp_signups and camp_results (your Rep change: RLS)
       The five camps; where each of the six went and how it went once
       it's over; and for you (userId = the logged-in player): your pick,
       your result with its Rep change, and what you can sign up for. */
    getCamps: function (userId) {
      var state = load();
      var me = EGE.auth && EGE.auth.current();
      var mine = !!userId && me === userId && !!find(userId);
      if (mine) { user(state, userId); if (settleCamp(state, userId)) { save(state); } }
      var junior = T.classOf - 2;
      var sea = CP.season();
      var out = {
        year: CFG.year, date: CFG.date, opens: sea.opens, firstStart: sea.firstStart, lastEnd: sea.lastEnd,
        phase: CFG.year < junior ? 'before' : (CFG.date < sea.opens ? 'junior' : (CFG.date <= sea.lastEnd ? 'summer' : (CFG.year < T.classOf ? 'senior' : 'after'))),
        camps: CP.list.map(function (c) {
          return Object.assign({}, c, { dates: CP.dates(c), status: CP.status(c, CFG.date), outlook: CP.outlook(c) });
        }),
        report: CFG.year < junior ? [] : S.players.map(function (p) {
          var r = repFor(p, state);
          return { id: p.id, name: p.first + ' ' + p.last, last: p.last, camp: campPublic(r && r.camp) };
        })
      };
      if (mine) {
        var p = find(userId);
        var u = user(state, userId);
        var r = repFor(p, state);
        var cm = r && r.camp;
        var baseRep = r ? r.base.rep : null;
        var locked = !!(u.camp && CP.camp[u.camp.key] && CP.status(CP.camp[u.camp.key], CFG.date) !== 'open');
        var why = '';
        if (CFG.year < junior || (r && r.status === 'junior')) { why = 'Sign-ups open when your junior season ends, ' + T.fmt(sea.opens) + '.'; }
        else if (CFG.year >= T.classOf || CFG.date > sea.lastEnd) { why = 'The summer camps are over.'; }
        else if (locked) { why = 'You\'re at the ' + CP.camp[u.camp.key].name + '.'; }
        out.mine = {
          id: userId, rep: r ? r.exact : null, baseRep: baseRep, repStatus: r ? r.status : null,
          pick: u.camp ? Object.assign({ name: CP.camp[u.camp.key].name }, u.camp) : null,
          camp: cm && cm.camp ? Object.assign(campPublic(cm), { delta: cm.delta, move: cm.result ? cm.result.move : null,
            xp: cm.result ? cm.result.xp : null, streaks: cm.result ? cm.result.streaks : null, games: cm.result ? cm.result.games : null,
            offers: cm.result ? cm.result.offers : null, per32: cm.result ? cm.result.per32 : null, ovr: cm.result ? cm.result.ovr : null }) : null,
          paid: u.campPaid || null, locked: locked, why: why,
          options: CP.list.map(function (c) {
            var el = CP.eligible(c, baseRep);
            var st = CP.status(c, CFG.date);
            var reason = why || (st !== 'open' ? (st === 'early' ? 'Opens ' + T.fmt(CP.dates(c).opens) + '.' : 'Sign-ups closed ' + T.fmt(CP.dates(c).closes) + '.') : (el.ok ? '' : el.why));
            return { key: c.key, can: !reason, why: reason, chosen: !!(u.camp && u.camp.key === c.key) };
          })
        };
      }
      return ok(out);
    },

    /* Neon: POST /rpc/sign_up_camp { camp } -> checks the dates and the
       Nike invite in Postgres. One camp a summer; switch freely until the
       one you're signed up for starts. */
    signUpCamp: function (userId, campKey) {
      return change(function () {
        var p = find(userId);
        var camp = CP.camp[campKey];
        if (!p) { return fail('No player with id ' + userId); }
        if (!camp) { return fail('There\'s no camp called ' + campKey + '.'); }
        var state = load();
        var u = user(state, userId);
        var st = CP.status(camp, CFG.date);
        if (st === 'early') { return fail('Sign-ups open when your junior season ends, ' + T.fmt(CP.dates(camp).opens) + '.'); }
        if (st !== 'open') { return fail('The ' + camp.name + ' has already started.'); }
        if (u.camp && CP.camp[u.camp.key] && CP.status(CP.camp[u.camp.key], CFG.date) !== 'open') {
          return fail('You\'re already at the ' + CP.camp[u.camp.key].name + '.');
        }
        var r = repFor(p, state);
        if (!r || r.status === 'junior') { return fail('Sign-ups open when your junior season ends.'); }
        var el = CP.eligible(camp, r.base.rep);
        if (!el.ok) { return fail(el.why); }
        if (u.camp && u.camp.key === campKey) { return ok({ camp: camp, dates: CP.dates(camp), same: true }); }
        u.camp = { key: campKey, signed: T.iso(CFG.date), bumps: Object.assign({}, u.bumps) };
        log(u, 'camp', 'Signed up: ' + camp.name, T.fmt(CP.dates(camp).start) + ' to ' + T.fmt(CP.dates(camp).end), 'good');
        save(state);
        return ok({ camp: camp, dates: CP.dates(camp) });
      }, MINE);
    },

    /* Neon: GET /player_rep?player_id=eq.<me> (RLS: only its own player reads it)
       Rep: what college recruiters think of you, in high school only. */
    getRep: function (userId) {
      var me = EGE.auth && EGE.auth.current();
      if (!userId || me !== userId) { return fail('Only you can see your own Rep.'); }
      var p = find(userId);
      if (!p) { return fail('No player with id ' + userId); }
      if (CFG.year > T.classOf - 1) { return ok(null); }
      return ok(repFor(p, load()));
    },

    /* Neon: GET /class_rankings, and player_rep for your own part (RLS)
       The class of 1997 (js/prospects.js) with the six in it. Places are
       public; `mine` (the logged-in player's) adds what only he sees: the
       Rep his place in his state pays and how far off the next players
       are. A teammate's distance stays out: it would give his Rep away. */
    getRankings: function (userId) {
      var me = EGE.auth && EGE.auth.current();
      var P = EGE.prospects;
      var all = repAll(load());
      var six = S.players.map(function (p) {
        var hs = SCH.highSchoolOf(p.id) || {};
        return { id: p.id, name: p.first + ' ' + p.last, pos: p.lean, height: heightAt(p, CFG.year), school: hs.undecided ? 'High school undecided' : hs.short, city: hs.city || '', state: hs.state || '',
          college: '', honors: {}, grade: all ? all[p.id].standing.grade : 0 };
      });
      var strip = function (o) { var c = Object.assign({}, o); delete c.score; delete c.honors; if (o.six) { delete c.grade; delete c.gap; } return c; };
      var out = {
        classOf: P.classOf, status: all ? all[S.players[0].id].status : 'before', ranked: P.ranked, sources: P.sources, states: P.states,
        six: all ? six.map(function (o) { return Object.assign(strip(Object.assign({ six: true }, o)), { standing: publicStanding(all[o.id].standing) }); })
          .sort(function (a, b) { return a.standing.nation.rank - b.standing.nation.rank; }) : [],
        board: P.board(all ? six : []).map(function (o) { return Object.assign(strip(o), { honors: P.honorText(o) }); }),
        mine: null
      };
      if (all && userId && me === userId && all[userId]) {
        var st = all[userId].standing;
        var t = P.targets(six, userId, 3);
        Object.keys(t).forEach(function (k) { t[k] = t[k] && t[k].map(strip); });
        out.mine = { id: userId, standing: st, targets: t, final: all[userId].status === 'final',
          top: st.state ? P.payFor(st.grade, 1, st.state) : 0, toBonus: P.toBonus(six, userId) };
      }
      return ok(out);
    },

    /* Neon: POST /rpc/commit_college { college } -> signing periods only */
    commitCollege: function (userId, collegeId) {
      return change(function () {
        var state = load();
        var p = find(userId);
        var col = T.college(T.classOf - 1);
        if (CFG.date < col.earlySigning || CFG.date > col.lateSigningEnd) {
          return fail('You can sign between ' + T.fmt(col.earlySigning) + ' and ' + T.fmt(col.lateSigningEnd) + '.');
        }
        var offer = offersFor(p, state).filter(function (o) { return o.id === collegeId; })[0];
        if (!offer) { return fail('That school hasn\'t offered you a scholarship.'); }
        var u = user(state, userId);
        if ((u.career || {}).college) {
          return fail('You already signed with ' + SCH.college[u.career.college].name + '. A letter of intent is binding.');
        }
        u.career = Object.assign({}, u.career, { college: collegeId });
        log(u, 'career', 'Signed with ' + offer.name, offer.conf, 'good');
        save(state);
        return ok({ college: offer });
      }, MINE);
    },

    /* Neon: POST /rpc/declare_for_draft { year } */
    declareForDraft: function (userId, draftYear) {
      return change(function () {
        var state = load();
        var c = careers(state)[userId];
        var el = T.eligibility(c, draftYear);
        var n = T.nba(draftYear - 1).draft;
        if (c.stage.level !== 'college') { return fail('Only college players declare as early entrants.'); }
        if (el.status !== 'early') { return fail(el.text); }
        if (CFG.date > n.earlyEntry) { return fail('The early-entry deadline (' + T.fmt(n.earlyEntry) + ') has passed.'); }
        var u = user(state, userId);
        var declared = Object.assign({}, (u.career || {}).declared);
        declared[draftYear] = true;
        u.career = Object.assign({}, u.career, { declared: declared });
        log(u, 'career', 'Declared for the ' + draftYear + ' draft', el.canReturn ? 'can withdraw by ' + T.fmt(n.withdraw) : 'for good', 'good');
        save(state);
        return ok(true);
      }, MINE);
    },

    /* Neon: POST /rpc/withdraw_from_draft { year } */
    withdrawFromDraft: function (userId, draftYear) {
      return change(function () {
        var state = load();
        var c = careers(state)[userId];
        var el = T.eligibility(c, draftYear);
        var n = T.nba(draftYear - 1).draft;
        if (el.status !== 'declared' || !el.canWithdraw) { return fail('You can\'t take your name out of this draft.'); }
        if (CFG.date > n.withdraw) { return fail('The withdrawal deadline (' + T.fmt(n.withdraw) + ') has passed.'); }
        var u = user(state, userId);
        var declared = Object.assign({}, (u.career || {}).declared);
        declared[draftYear] = 'withdrew';
        var withdrew = ((u.career || {}).withdrew || []).concat([draftYear]);
        u.career = Object.assign({}, u.career, { declared: declared, withdrew: withdrew });
        log(u, 'career', 'Withdrew from the ' + draftYear + ' draft', 'back to school');
        save(state);
        return ok(true);
      }, MINE);
    },

    /* Neon: GET /drafts?year=eq.<year>&order=pick (once it has happened)
       The whole draft with the six in it, plus the lottery. */
    getDraft: function (draftYear) {
      var state = load();
      if (CFG.date < T.nba(draftYear - 1).draft.date) { return fail('The ' + draftYear + ' draft hasn\'t happened yet.'); }
      var cs = careers(state);
      /* the six's own spots (a placeholder draft until they join the real ones) */
      var six = S.players.filter(function (p) { return cs[p.id].drafted && cs[p.id].drafted.year === draftYear; }).map(function (p) {
        var d = cs[p.id].drafted;
        return { id: p.id, name: p.first + ' ' + p.last, pick: d.pick, round: d.round, team: d.team };
      });
      if (EGE.real && EGE.real.available) {
        var real = EGE.real.draft(draftYear);
        return ok({ year: draftYear, picks: real, lottery: real.lottery, real: true, six: six });
      }
      var entrants = [];
      S.players.forEach(function (p) {
        var c = cs[p.id];
        if ((c.drafted && c.drafted.year === draftYear) || c.undrafted === draftYear) { entrants.push(prospect(p, state, draftYear)); }
      });
      var res = draftFor(draftYear, entrants);
      return ok({ year: draftYear, picks: res, lottery: res.lottery });
    },

    /* the preview date (until the league is live) */
    /* the preview date. Live: the admin sets it for everyone (league_state
       'settings'); in sample mode it's this browser's own */
    setPreview: function (key) {
      if (live()) {
        if (!N.admin) { return fail('Only the admin sets the date.'); }
        return change(function () {
          var st = N.leagueState('settings') || {};
          st.preview = key;
          N.saveLeague('settings', st);
          return ok(true);
        });
      }
      T.setPreview(key);
      setLeague('date', null);
      return ok(true);
    },

    /* --- the admin portal (#admin) ------------------------------------------
       Live: the server's admin_save_player checks players.is_admin. */
    admin: {
      overview: function () {
        if (!isAdmin()) { return fail('Admins only.'); }
        var state = load();
        return ok(S.players.map(function (p) {
          var u = user(state, p.id);
          var r = ratingsFor(p, state);
          var rep = null;
          try { rep = CFG.year <= T.classOf - 1 ? repFor(p, state) : null; } catch (e) { rep = null; }
          var acct = live() ? (N.players[p.id] || {}) : { claimed: true, admin: p.id === 'stogsdill' };
          return {
            id: p.id, name: p.first + ' ' + p.last, initials: p.first.charAt(0) + p.last.charAt(0),
            claimed: !!acct.claimed, admin: !!acct.admin,
            xp: u.xp, cash: u.cash, ovr: A.overall(r), bestPos: A.bestPosition(r),
            rep: rep ? rep.rep : null, repAdj: u.repAdj || 0,
            boosters: Object.assign({}, u.boosters), ratings: r, bumps: Object.assign({}, u.bumps),
            log: u.log.slice(0, 8)
          };
        }));
      },

      /* changes: { xp, cash, repAdj, ratings: { key: value }, boosters: { kind: n } } */
      update: function (id, changes) {
        if (!isAdmin()) { return fail('Admins only.'); }
        return change(function () { return adminUpdate(id, changes); });
      },
      reset: function (id) {
        if (!isAdmin()) { return fail('Admins only.'); }
        return change(function () { return adminReset(id); });
      },
      /* everyone at once (one save: all six or none): XP or cash added */
      giveAll: function (what, amount) {
        if (!isAdmin()) { return fail('Admins only.'); }
        if (what !== 'xp' && what !== 'cash') { return fail('XP or cash.'); }
        var n = Math.round(Number(amount));
        if (!isFinite(n) || !n) { return fail('Type an amount.'); }
        return change(function () {
          var all = S.players.map(function (p) {
            var u = user(load(), p.id);
            var c = {};
            c[what] = Math.max(0, u[what] + n);
            return adminUpdate(p.id, c);
          });
          return Promise.all(all).then(function () { return { what: what, amount: n }; });
        });
      },
      resetAll: function () {
        if (!isAdmin()) { return fail('Admins only.'); }
        return change(function () {
          return Promise.all(S.players.map(function (p) { return adminReset(p.id); })).then(function () { return true; });
        });
      },

      /* --- publishing weeks ---------------------------------------------------
         The league's date sits on a Monday; "the week" runs to Sunday. In
         high school each of the six plays one game a week. */
      weekStatus: function () {
        if (!isAdmin()) { return fail('Admins only.'); }
        return ok(weekStatus());
      },
      /* the week picker: seasons, a season's weeks, one week */
      seasons: function () {
        var out = [];
        for (var y = T.first; y <= T.last; y += 1) { out.push({ year: y, label: T.seasonLabel(y) }); }
        return out;
      },
      weeks: function (y) { return weekCalendar(+y); },
      weekView: function (isoStart) { return weekView(isoStart); },
      thisMonday: function () { return T.iso(mondayOf(CFG.date)); },
      /* play the week's games (again, with reroll; one player with id) */
      playWeek: function (opts) {
        if (!isAdmin()) { return fail('Admins only.'); }
        return change(function () { return playWeek(opts || {}); });
      },
      discardWeek: function () {
        if (!isAdmin()) { return fail('Admins only.'); }
        return change(function () {
          setLeague('week-preview', { preview: null });
          return ok(weekStatus());
        });
      },
      /* publish: keep the games, pay the six and move the date on (all of
         it or none), then post to Discord */
      publishWeek: function () {
        if (!isAdmin()) { return fail('Admins only.'); }
        return change(publishWeek).then(function (r) {
          if (!r.post || !EGE.discord) { return { post: null, sent: null, next: r.next, replayed: r.replayed }; }
          return EGE.discord.post(r.label, r.post).then(function (sent) {
            return { post: r.post, sent: sent, next: r.next, replayed: r.replayed };
          }, function (err) {
            return { post: r.post, sent: { sent: false, error: err.message }, next: r.next, replayed: r.replayed };
          });
        });
      },
      /* take the last published week back off the site: its games go back
         to waiting on the admin (re-roll them, publish again), the pay comes
         back off, and the date goes back to that week's Monday */
      unpublishWeek: function () {
        if (!isAdmin()) { return fail('Admins only.'); }
        return change(unpublishWeek);
      },
      /* any date (Monday or not). Weeks of games it skips are played and
         published on the way, without a Discord post */
      setDate: function (isoDate) {
        if (!isAdmin()) { return fail('Admins only.'); }
        return change(function () { return jumpTo(T.parse(isoDate)); });
      },

      /* forgotten password: free his login (live only) */
      release: function (id) {
        if (!isAdmin()) { return fail('Admins only.'); }
        if (!live()) { return fail('Logins are only real on the live site.'); }
        return N.adminRelease(id);
      }
    },

    resetDemo: function () {
      try { window.localStorage.removeItem(STORE_KEY); } catch (e) { /* nothing saved */ }
      return ok(true);
    }
  };

  EGE.data = data;

  /* sample mode: the date the admin portal moved to, in this browser */
  if (!(N && N.wanted)) {
    var sampleDate = getLeague('date');
    if (sampleDate) { T.forceDate(sampleDate); }
  }
}());
