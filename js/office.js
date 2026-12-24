/* ==========================================================================
   EGE in the NBA: the league office (EGE.office)
   Everything between two seasons, and the trades during one, on a league
   that is plain data and can be saved, copied and started over:

     season   the games are played (js/season.js), trades until the deadline
     draft    the season is over: the lottery, then two rounds, each pick
              made by the admin or by that team's front office
     resign   July 1: everyone a year older, some retire, deals run out;
              every team says which of its own free agents it wants back
     fa       free agency, a day at a time
     camp     who gets cut to 15; then opening night of the next season

   WHO DECIDES. The front offices (js/management.js) by their own mode and
   weights, like in tools/league-sim.js, which these rules come from. The
   admin can make any of the calls himself. A trade never happens on its
   own: the front offices agree on one and it waits in `offers` until the
   admin approves it or turns it down.

   THE RULES the front offices keep to: a soft cap, one mid-level exception
   a summer, minimum deals, a team's own free agents at any price (Bird
   rights), salaries in a trade within 125% + $100,000 unless there's cap
   room, never two drafts in a row without a first-round pick, 13 to 15
   players in the season. Stars are off limits. The admin is told when
   something breaks a rule, and can do it anyway (a full roster is the one
   thing nobody gets around).

   THE LEAGUE (lg), plain JSON:
     seed        its luck: another seed, another league
     year        the season it's in; from July 1 on, the next one
     phase       season | draft | resign | fa | camp
     stretch     two-week stretches played this season
     over        the season has a champion
     teams, free this season's opening rosters and free agents (from July 1
                 to opening night: as they are now)
     moves       signings, releases, trades, lineups and the admin's changes
                 to players since opening night, in order,
                 each with `from`, the first two weeks it counts in, so a
                 game already played can always be shown again by the rosters
                 that played it
     records     { team: [w, l] } once the regular season is over
     picks       future draft picks: { y, r (round), o (whose), t (who owns it) }
     offers      trades waiting on the admin
     draft, expiring, fa, cuts   what each phase is working on
     log         every move, { y, d (date), k (kind), x (text) }
     history     every finished season
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var A = EGE.attributes;
  var X = EGE.economy;
  var F = EGE.franchises;
  var I = EGE.identities;
  var M = EGE.management;
  var T = EGE.timeline;

  var RULES = {
    min: 13, max: 15,     /* players in the season */
    summer: 20,           /* and in the summer */
    resign: 30,           /* a team keeps its own free agent at this score or better, */
    rookie: 25,           /* one off his rookie deal at this one, */
    tax: 1.35,            /* and thinks twice past this share of the cap */
    sign: 26,             /* and bids on someone else's at this one */
    mle: 0.066,           /* the mid-level exception, share of the cap */
    days: 10,             /* free agency */
    offers: 6,            /* the most trades waiting at once */
    ahead: 3              /* drafts whose picks can be traded */
  };

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function r2(n) { return Math.round(n * 100) / 100; }
  function sum(xs) { return xs.reduce(function (s, n) { return s + n; }, 0); }
  function byId(list, id) { return list.filter(function (x) { return x.id === id; })[0] || null; }
  function byOvr(a, b) { return b.ovr - a.ovr || (a.id < b.id ? -1 : 1); }
  function shuffle(list, rnd) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i -= 1) {
      var j = Math.floor(rnd() * (i + 1));
      var x = out[i];
      out[i] = out[j];
      out[j] = x;
    }
    return out;
  }
  /* luck: every roll its own numbers, the same again from the same league */
  function luck(lg, what) { lg.rolls += 1; return EGE.rng(['office', lg.seed, lg.year, lg.rolls, what].join(':')); }

  /* --- rosters ------------------------------------------------------------------------
     A season's opening rosters plus its moves. `rec` is the league itself or
     a season it has finished ({ year, teams, free, moves, records }) */
  function plain(teams) {
    return teams.map(function (t) { var out = Object.assign({}, t); delete out.modeWhy; return out; });
  }
  /* everyone in the league, the free agents and the rights held abroad too */
  function everyone(teams) { return teams.reduce(function (all, t) { return all.concat(t.roster, t.stash || []); }, []).concat(teams.free || []); }
  function whole(rec) { var t = rec.teams.slice(); t.free = rec.free.slice(); return t; }

  function apply(teams, m) {
    var limit = m.from && m.from < 900 ? RULES.max : RULES.summer;
    function gone(p) { p.team = null; p.contract = null; delete p.ask; teams.free.push(p); }
    function take(t, id) { var p = byId(t.roster, id); if (p) { t.roster.splice(t.roster.indexOf(p), 1); } return p; }
    if (m.k === 'edit') {
      var who = everyone(teams).filter(function (x) { return x.id === m.id; })[0];
      if (!who) { return false; }
      EGE.real.amend(who, m.set);
      return true;
    }
    var t = byId(teams, m.k === 'trade' ? m.a : m.team);
    if (!t) { return false; }
    if (m.k === 'lineup') {
      if (m.five) { t.start = m.five.slice(); } else { delete t.start; }
      return true;
    }
    if (m.k === 'sign') {
      var p = byId(teams.free, m.id);
      if (!p || (m.out && !byId(t.roster, m.out)) || t.roster.length - (m.out ? 1 : 0) >= limit) { return false; }
      if (m.out) { gone(take(t, m.out)); }
      teams.free.splice(teams.free.indexOf(p), 1);
      p.team = t.id;
      p.contract = { aav: m.aav, years: m.years };
      delete p.out;
      delete p.ask;
      t.roster.push(p);
    } else if (m.k === 'cut') {
      if (!byId(t.roster, m.id)) { return false; }
      gone(take(t, m.id));
    } else {
      var b = byId(teams, m.b);
      if (!b || !m.give.every(function (id) { return byId(t.roster, id); }) || !m.get.every(function (id) { return byId(b.roster, id); }) ||
        t.roster.length - m.give.length + m.get.length > limit || b.roster.length - m.get.length + m.give.length > limit) { return false; }
      var over = m.give.map(function (id) { return take(t, id); });
      var back = m.get.map(function (id) { return take(b, id); });
      over.forEach(function (x) { x.team = b.id; x.moved = m.y; b.roster.push(x); });
      back.forEach(function (x) { x.team = t.id; x.moved = m.y; t.roster.push(x); });
    }
    teams.free.sort(byOvr);
    return true;
  }

  /* the teams of a season as they are now, or as they were in two weeks `n`:
     rosters, strength, mode, record */
  var memo = new WeakMap();
  function season(rec, n) {
    var m = memo.get(rec);
    if (!m || m.rev !== rec.rev) { m = { rev: rec.rev, views: {} }; memo.set(rec, m); }
    var moves = n ? rec.moves.filter(function (x) { return x.from <= n; }) : rec.moves;
    if (m.views[moves.length]) { return m.views[moves.length]; }
    var teams = EGE.real.copy(whole(rec));
    moves.forEach(function (x) { apply(teams, x); });
    EGE.real.finish(teams, rec.year, 0, null);
    teams.forEach(function (t) {
      var r = (rec.records || {})[t.id];
      t.w = r ? r[0] : 0;
      t.l = r ? r[1] : 0;
    });
    m.views[moves.length] = teams;
    return teams;
  }
  /* carry out a move: on the season's list while its games can still be
     looked back at, straight on the rosters from July 1 to opening night */
  function change(lg, m) {
    m.y = lg.year;
    if (lg.phase === 'season' || lg.phase === 'draft') {
      m.from = lg.over ? 999 : lg.stretch + 1;
      if (!apply(EGE.real.copy(season(lg)), m)) { return false; }
      lg.moves.push(m);
    } else {
      m.from = 0;
      var teams = whole(lg);
      if (!apply(teams, m)) { return false; }
      lg.free = teams.free;
    }
    lg.rev += 1;
    return true;
  }
  /* new rosters worked out on a copy */
  function set(lg, teams) {
    lg.teams = plain(teams);
    lg.free = teams.free.sort(byOvr);
    lg.rev += 1;
  }

  function payroll(t) { return sum(t.roster.map(function (p) { return p.contract && p.contract.years > 0 ? p.contract.aav : 0; })); }

  /* --- the calendar and the log --------------------------------------------------------- */

  function when(lg) {
    var n = T.nba(lg.year);
    if (lg.phase === 'season') { return lg.stretch ? EGE.season.batches(lg.year)[lg.stretch - 1].end : T.iso(n.opening); }
    if (lg.phase === 'draft') { return T.iso(n.draft.date); }
    var july = T.nba(lg.year - 1).freeAgency;
    if (lg.phase === 'camp') { return T.iso(n.camp); }
    return T.iso(new Date(july.getTime() + (lg.phase === 'fa' ? lg.fa.day : 0) * 864e5));
  }
  function log(lg, kind, text) { lg.log.push({ y: lg.year, d: when(lg), k: kind, x: text }); }
  function deal(c) { return c.years + (c.years === 1 ? ' year' : ' years') + ' at ' + X.fmtMillions(c.aav); }
  function names(list) {
    return list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }

  /* --- a new league ---------------------------------------------------------------------- */

  function addPicks(lg, year, ids) {
    ids.forEach(function (id) { [1, 2].forEach(function (r) { lg.picks.push({ y: year, r: r, o: id, t: id }); }); });
  }
  /* it starts from the real one's opening rosters that season (js/real.js) */
  function create(year, seed) {
    var teams = EGE.real.copy(EGE.real.season(year, 0));
    teams.forEach(function (t) { t.w = 0; t.l = 0; t.roster.forEach(function (p) { delete p.signed; }); });
    var lg = { v: 2, seed: String(seed), rolls: 0, rev: 1, start: year, year: year, phase: 'season', stretch: 0, over: false,
      teams: plain(teams), free: teams.free, moves: [], records: {}, picks: [], offers: [], next: 1, no: {},
      draft: null, expiring: null, fa: null, cuts: null, summer: null, log: [], history: [] };
    for (var i = 1; i <= RULES.ahead; i += 1) { addPicks(lg, year + i, teams.map(function (t) { return t.id; })); }
    return lg;
  }

  /* --- the draft ------------------------------------------------------------------------- */

  var classes = {};
  /* that June's prospects: as they are, as the scouts see them (what every
     front office and the admin go by), and the league's board of them */
  function prospects(year) {
    if (!classes[year]) {
      var all = EGE.real.draftClass(year);
      var seen = all.map(function (p) { return Object.assign({}, p, { ovr: p.scout, ratings: EGE.real.shiftTo(p.ratings, p.scout) }); });
      classes[year] = { all: all, seen: seen, board: M.consensusBoard(seen, year) };
    }
    return classes[year];
  }
  function openDraft(lg) {
    var year = lg.year + 1;
    var o = EGE.draft.order(season(lg), year, luck(lg, 'lottery'));
    lg.phase = 'draft';
    lg.offers = [];
    lg.draft = { year: year, picks: [],
      lottery: o.lottery.map(function (x) { return { t: x.team.id, seed: x.seed, odds: x.odds, pick: x.pick }; }),
      slots: o.order.map(function (t) { return { r: 1, o: t.id }; }).concat(o.round2.map(function (t) { return { r: 2, o: t.id }; })) };
    log(lg, 'draft', 'The ' + byId(season(lg), o.lottery[0].team.id).name + ' won the ' + year + ' lottery.');
    propose(lg, 3);
  }
  function owner(lg, y, r, o) {
    var k = lg.picks.filter(function (x) { return x.y === y && x.r === r && x.o === o; })[0];
    return k ? k.t : o;
  }
  /* the pick on the clock: { n, r, o (whose it was), t (who picks), left } or
     null once it's over (nobody left, or no picks left) */
  function clock(lg) {
    var d = lg.draft;
    var n = d.picks.length;
    if (n >= d.slots.length || n >= prospects(d.year).seen.length) { return null; }
    return { n: n + 1, r: d.slots[n].r, o: d.slots[n].o, t: owner(lg, d.year, d.slots[n].r, d.slots[n].o) };
  }
  function undrafted(lg) {
    var taken = {};
    lg.draft.picks.forEach(function (x) { taken[x.id] = true; });
    return prospects(lg.draft.year).board.filter(function (r) { return !taken[r.player.id]; });
  }
  /* why he's on this team's list: what he has over the others on it */
  function because(x, list, last, n) {
    if (last) { return 'Best player left'; }
    var best = null;
    var most = 0;
    M.factors.forEach(function (f) {
      var avg = sum(list.map(function (o) { return o.eval.counted[f.key]; })) / list.length;
      var plus = x.eval.weights[f.key] * (x.eval.counted[f.key] - avg);
      if (plus > most) { most = plus; best = f.key; }
    });
    return { ca: 'Ready to help now', potential: 'The most upside', systemFit: 'Fits how they play', needs: 'Fills a hole', value: x.row.rank < n ? 'A steal this late' : 'High on every board' }[best] || 'Best player left';
  }
  /* what the front office on the clock would do, best first:
     [{ player, rank (on the league's board), score, why }] */
  function advice(lg, count) {
    var c = clock(lg);
    if (!c) { return []; }
    var left = undrafted(lg);
    var list = EGE.draft.board(byId(season(lg), c.t), left, c.n, lg.draft.year);
    var top = Math.min.apply(null, left.map(function (r) { return r.rank; }));
    return list.slice(0, count || 3).map(function (x) {
      return { player: x.row.player, rank: x.row.rank, score: x.s, why: because(x, list, x.row.rank === top, c.n) };
    });
  }
  /* make the pick: `id`, or whoever the front office likes best */
  function pick(lg, id) {
    var c = clock(lg);
    if (!c) { throw new Error('The draft is over.'); }
    var row = id ? undrafted(lg).filter(function (r) { return r.player.id === id; })[0] : null;
    if (id && !row) { throw new Error('He\'s already gone.'); }
    if (!row) { row = advice(lg, 1)[0]; }
    lg.draft.picks.push({ n: c.n, r: c.r, o: c.o, t: c.t, id: row.player.id, rank: row.rank, by: id ? 'you' : 'ai' });
    return row.player;
  }
  /* the front offices pick until `team` is on the clock (or to the end) */
  function pickOn(lg, team) {
    for (var c = clock(lg); c && c.t !== team; c = clock(lg)) { pick(lg); }
  }
  /* the admin makes the picks himself */
  function takeOver(lg) { lg.draft.you = true; }
  function clockOwner(lg, r, o) { return owner(lg, lg.draft.year, r, o); }
  function unpick(lg) { return lg.draft.picks.pop() || null; }

  /* --- July 1 ------------------------------------------------------------------------------ */

  /* what a player asks for: his worth on the market, a little up or down */
  function asking(p, year, rnd) {
    var worth = X.marketValue({ ovr: p.ovr, age: p.age, year: year, yearsInLeague: p.yearsInLeague });
    return r2(clamp(worth * (0.95 + rnd() * 0.17), X.vetMinimum(year), X.maxContract(year, p.yearsInLeague)));
  }
  function wants(p) { return p.age >= 33 ? 1 : (p.age >= 30 ? 2 : 3); }

  /* a new franchise (Charlotte, 2004): every team keeps its best eight by
     its own weights, and the new one takes who it likes, one a team at most */
  function expansion(lg, teams, year) {
    F.forSeason(year).filter(function (f) { return !byId(teams, f.id); }).forEach(function (f) {
      var t = Object.assign({}, f, { roster: [], stash: [], mode: 'rebuilding', identity: I.identity(f.id, year), w: 0, l: 0 });
      function by(o, p) { return M.evaluate(p, o, 'trade', { year: year, quick: true }).score; }
      var left = [];
      teams.forEach(function (o) {
        var open = o.roster.filter(function (p) { return p.contract && p.contract.years > 0; }).sort(function (a, b) { return by(o, b) - by(o, a); }).slice(8);
        open.sort(function (a, b) { return by(t, b) - by(t, a); });
        if (open.length) { left.push({ p: open[0], o: o }); }
      });
      left.sort(function (a, b) { return by(t, b.p) - by(t, a.p); }).slice(0, 12).forEach(function (x) {
        x.o.roster.splice(x.o.roster.indexOf(x.p), 1);
        x.p.team = t.id;
        t.roster.push(x.p);
      });
      teams.push(t);
      for (var i = 1; i < RULES.ahead; i += 1) { addPicks(lg, year + i, [t.id]); }
      log(lg, 'league', 'The ' + t.full + ' joined the league and took ' + t.roster.length + ' players in the expansion draft.');
    });
  }

  /* from the draft into the next season: the rookies sign, everyone gets a
     year older (js/real.js: his potential and his real career steer it),
     some retire, deals get a year shorter. Gives back the season that's
     over, to keep for its games and team pages */
  function july(lg) {
    var past = { year: lg.year, teams: lg.teams, free: lg.free, moves: lg.moves, records: lg.records, rev: 1 };
    var next = lg.year + 1;
    var d = lg.draft;
    var teams = EGE.real.copy(season(lg));
    var rnd = luck(lg, 'july');
    var pool = [];
    var better = [];
    var retired = [];
    function older(p, t) {
      var was = p.ovr;
      EGE.real.progress(p, next, rnd);
      if (EGE.real.retires(p)) { retired.push({ name: p.name, id: p.id, t: t ? t.id : null, age: p.age, ovr: was }); return false; }
      if (t) { better.push({ id: p.id, name: p.name, t: t.id, age: p.age, was: was, ovr: p.ovr }); }
      return true;
    }
    function rookie(p, year) {
      p.contract = p.drafted.round === 1 ? { aav: M.rookieScale(p.drafted.pick, year), years: 3, rookie: true } : { aav: X.vetMinimum(year), years: 2 };
      p.yearsInLeague = 0;
    }
    lg.year = next;
    lg.phase = 'resign';
    lg.offers = [];
    /* free agents nobody signed: three seasons without a team and they stop looking */
    teams.free.forEach(function (p) {
      p.out = (p.out || 0) + 1;
      if (older(p, null) && p.out < 3) { pool.push(p); }
    });
    teams.forEach(function (t) {
      /* a new year, a new five */
      delete t.start;
      t.roster = t.roster.filter(function (p) {
        if (!older(p, t)) { return false; }
        p.contract.years -= 1;
        return true;
      });
      /* rights held abroad: he comes over when he really did */
      t.stash = (t.stash || []).filter(function (p) {
        if (!older(p, null)) { return false; }
        if (p.arrives > next) { return true; }
        rookie(p, next);
        p.team = t.id;
        t.roster.push(p);
        return false;
      });
    });
    var taken = {};
    var fresh = EGE.real.draftClass(d.year);
    d.picks.forEach(function (x) {
      var p = byId(fresh, x.id);
      var t = byId(teams, x.t);
      taken[x.id] = true;
      p.drafted = { year: d.year, pick: x.n, round: x.r };
      p.team = t.id;
      if (p.arrives && p.arrives > next) { t.stash.push(p); return; }
      rookie(p, next);
      t.roster.push(p);
    });
    fresh.forEach(function (p) { if (!taken[p.id] && !(p.arrives && p.arrives > next)) { pool.push(p); } });

    /* the drafts still to come, and the franchises of the new season */
    lg.picks = lg.picks.filter(function (k) { return k.y > next; });
    addPicks(lg, next + RULES.ahead, F.forSeason(next).map(function (f) { return f.id; }));
    expansion(lg, teams, next);
    teams.forEach(function (t) {
      var f = byId(F.forSeason(next), t.id);
      if (f.full !== t.full) { log(lg, 'league', 'The ' + t.full + ' are now the ' + f.full + '.'); }
      Object.assign(t, f, { identity: I.identity(t.id, next) });
    });
    teams.free = pool;
    lg.moves = [];
    lg.records = {};
    lg.stretch = 0;
    lg.over = false;
    lg.draft = null;
    lg.lastDraft = d;
    set(lg, teams);

    better.sort(function (a, b) { return (b.ovr - b.was) - (a.ovr - a.was) || b.ovr - a.ovr; });
    lg.summer = { up: better.slice(0, 8), down: better.slice(-8).reverse(), retired: retired.sort(byOvr) };
    retired.filter(function (p) { return p.t && p.ovr >= 78; }).forEach(function (p) { log(lg, 'league', p.name + ' (' + byId(teams, p.t).abbr + ') retired at ' + p.age + '.'); });

    /* every team's own free agents, and whether it wants them back */
    var now = season(lg);
    lg.expiring = [];
    now.forEach(function (t) {
      var owed = payroll(t);
      t.roster.filter(function (p) { return !(p.contract.years > 0); }).sort(byOvr).forEach(function (p) {
        var c = { aav: asking(p, next, rnd), years: M.preferredYears(t.mode, p.age) };
        var line = p.contract.rookie ? RULES.rookie : RULES.resign;
        /* way over the cap already, only the good ones */
        if (owed + c.aav > RULES.tax * X.salaryCap(next)) { line += 12; }
        var yes = M.evaluate(p, t, 'fa', { year: next, contract: c }).score >= line;
        /* some want to hear what others offer first, more of them on a losing
           team. His old team can still bid, at any price */
        var shop = p.ovr >= 72 && rnd() < clamp(0.3 + 0.012 * (41 - t.wins), 0.15, 0.5);
        var call = shop ? 'market' : (yes ? 'keep' : 'go');
        if (yes) { owed += c.aav; }
        lg.expiring.push({ id: p.id, t: t.id, aav: c.aav, years: c.years, keep: call === 'keep', call: call });
      });
    });
    lg.expiring.sort(function (a, b) { return b.aav - a.aav; });
    return past;
  }

  /* the admin's own word on one of them */
  function decide(lg, id, keep) { lg.expiring.forEach(function (x) { if (x.id === id) { x.keep = keep; } }); }

  /* the calls are made: who stays signs, the rest are free agents */
  function settle(lg) {
    var teams = EGE.real.copy(season(lg));
    var rnd = luck(lg, 'ask');
    lg.expiring.forEach(function (x) {
      var t = byId(teams, x.t);
      var p = t && byId(t.roster, x.id);
      if (!p) { return; }
      if (x.keep) {
        p.contract = { aav: x.aav, years: x.years };
        log(lg, 'sign', 'The ' + t.name + ' re-signed ' + p.name + ', ' + deal(p.contract) + '.');
        return;
      }
      t.roster.splice(t.roster.indexOf(p), 1);
      p.team = null;
      p.contract = null;
      p.ask = x.aav;
      p.was = t.id;
      teams.free.push(p);
    });
    teams.free.forEach(function (p) { if (!p.ask) { p.ask = asking(p, lg.year, rnd); } });
    lg.expiring = null;
    lg.phase = 'fa';
    lg.fa = { day: 0, mle: {}, signed: [], done: false };
    set(lg, teams);
  }

  /* --- free agency ------------------------------------------------------------------------- */

  function pull(o) { return o.aav * (1 + 0.004 * (o.team.wins - 41)) * (o.via === 'own' ? 1.03 : 1); }
  /* who would sign him today and for what, the one he'd take first:
     [{ team, aav, years, via 'own' (his old team)|'room'|'mid-level'|'minimum' }] */
  function bids(lg, teams, p) {
    var cap = X.salaryCap(lg.year);
    var min = X.vetMinimum(lg.year);
    var out = [];
    teams.forEach(function (t) {
      if (t.roster.length >= RULES.max) { return; }
      var room = cap - payroll(t);
      var own = p.was === t.id;
      var aav = own ? p.ask : Math.min(p.ask, Math.max(room, lg.fa.mle[t.id] ? 0 : cap * RULES.mle, min));
      if (aav < 0.7 * p.ask) { return; }
      var o = { team: t, aav: Math.max(min, r2(aav)), years: M.preferredYears(t.mode, p.age), via: own ? 'own' : room >= aav ? 'room' : (aav <= min + 0.01 ? 'minimum' : 'mid-level') };
      o.score = M.evaluate(p, t, 'fa', { year: lg.year, quick: true, contract: o }).score;
      out.push(o);
    });
    return out.sort(function (a, b) { return b.score - a.score; }).slice(0, 6).filter(function (o) {
      o.score = M.evaluate(p, o.team, 'fa', { year: lg.year, contract: o }).score;
      return o.score >= RULES.sign || (o.team.roster.length < RULES.min && o.via === 'minimum');
    }).sort(function (a, b) {
      /* he takes the money, with a small discount for a winner and for his old team */
      return pull(b) - pull(a);
    });
  }
  /* one day: the best ones left hear their offers and take the best; nobody
     calling brings a price down */
  function day(lg) {
    var teams = EGE.real.copy(season(lg));
    var min = X.vetMinimum(lg.year);
    lg.fa.day += 1;
    lg.fa.signed = [];
    var asked = teams.free.slice().sort(function (a, b) { return b.ask - a.ask || byOvr(a, b); }).slice(0, 8 + 6 * lg.fa.day);
    var still = false;
    asked.forEach(function (p) {
      var o = bids(lg, teams, p)[0];
      if (!o) {
        if (p.ask > min) { p.ask = Math.max(min, r2(p.ask * 0.85)); still = true; }
        return;
      }
      if (o.via === 'mid-level') { lg.fa.mle[o.team.id] = true; }
      teams.free.splice(teams.free.indexOf(p), 1);
      hire(o.team, p, o);
      lg.fa.signed.push({ id: p.id, name: p.name, ovr: p.ovr, t: o.team.id, aav: o.aav, years: o.years });
      log(lg, 'sign', 'The ' + o.team.name + ' signed ' + p.name + ', ' + deal(o) + '.');
    });
    lg.fa.done = lg.fa.day >= RULES.days || (!still && !lg.fa.signed.length);
    set(lg, teams);
    tidy(lg);
    if (luck(lg, 'talk')() < 0.4) { propose(lg, 1); }
  }
  function days(lg) { while (!lg.fa.done) { day(lg); } }
  function hire(t, p, c) {
    p.team = t.id;
    p.contract = { aav: c.aav, years: c.years };
    delete p.ask;
    delete p.out;
    delete p.was;
    t.roster.push(p);
  }

  /* --- camp and opening night ----------------------------------------------------------------- */

  function toCamp(lg) {
    lg.phase = 'camp';
    lg.cuts = {};
    tidy(lg);
    propose(lg, 2);
  }
  /* everyone over 15: { team, over, picks: [who goes] }, the admin's own
     choice where he made one, the front office's otherwise */
  function cutList(lg) {
    return season(lg).filter(function (t) { return t.roster.length > RULES.max; }).map(function (t) {
      var n = t.roster.length - RULES.max;
      var worst = t.roster.map(function (p) { return { p: p, s: M.evaluate(p, t, 'trade', { year: lg.year, quick: true }).score }; })
        .sort(function (a, b) { return a.s - b.s; }).map(function (x) { return x.p; });
      var mine = ((lg.cuts || {})[t.id] || []).map(function (id) { return byId(t.roster, id); });
      var out = [];
      for (var i = 0; i < n; i += 1) {
        out.push(mine[i] && out.indexOf(mine[i]) === -1 ? mine[i] : worst.filter(function (p) { return out.indexOf(p) === -1 && mine.indexOf(p) === -1; })[0]);
      }
      return { team: t, over: n, picks: out };
    });
  }
  function setCut(lg, team, i, id) {
    var row = cutList(lg).filter(function (x) { return x.team.id === team; })[0];
    var list = row.picks.map(function (p) { return p.id; });
    if (list.indexOf(id) !== -1 && list.indexOf(id) !== i) { throw new Error('He\'s already on the list.'); }
    list[i] = id;
    lg.cuts[team] = list;
  }
  /* opening night: the cuts are made, short rosters get filled, and the
     rosters are the season's */
  function open(lg) {
    var min = X.vetMinimum(lg.year);
    cutList(lg).forEach(function (row) {
      row.picks.forEach(function (p) {
        change(lg, { k: 'cut', team: row.team.id, id: p.id });
        log(lg, 'cut', 'The ' + row.team.name + ' waived ' + p.name + '.');
      });
    });
    var teams = EGE.real.copy(season(lg));
    for (;;) {
      var t = teams.filter(function (x) { return x.roster.length < RULES.min; }).sort(function (a, b) { return a.roster.length - b.roster.length || a.strength - b.strength; })[0];
      if (!t || !teams.free.length) { break; }
      var best = teams.free.slice().sort(byOvr).slice(0, 15).map(function (p) {
        return { p: p, s: M.evaluate(p, t, 'fa', { year: lg.year, quick: true, contract: { aav: min, years: 1 } }).score };
      }).sort(function (a, b) { return b.s - a.s; })[0].p;
      teams.free.splice(teams.free.indexOf(best), 1);
      hire(t, best, { aav: min, years: 1 });
      log(lg, 'sign', 'The ' + t.name + ' signed ' + best.name + ' for the minimum.');
    }
    teams.free.forEach(function (p) { delete p.ask; delete p.was; });
    lg.phase = 'season';
    lg.offers = [];
    lg.cuts = null;
    lg.fa = null;
    lg.summer = null;
    set(lg, teams);
  }

  /* --- the admin's own moves ----------------------------------------------------------------- */

  /* { id, team, aav, years, out }: aav and years only if they're not what he asks for */
  function sign(lg, m) {
    var teams = season(lg);
    var t = byId(teams, m.team);
    var p = byId(teams.free, m.id);
    if (!t || !p) { throw new Error('He isn\'t a free agent.'); }
    var limit = lg.phase === 'season' ? RULES.max : RULES.summer;
    if (t.roster.length >= limit && !m.out) { throw new Error('The ' + t.name + ' have ' + limit + ' players: release someone first.'); }
    var ask = askOf(lg, p);
    var c = { aav: r2(m.aav || ask.aav), years: m.years || ask.years };
    var gone = m.out ? byId(t.roster, m.out) : null;
    if (!change(lg, { k: 'sign', id: p.id, team: t.id, aav: c.aav, years: c.years, out: m.out || null })) { throw new Error('That signing doesn\'t work any more.'); }
    log(lg, 'sign', 'The ' + t.name + ' signed ' + p.name + ', ' + deal(c) + (gone ? ', and released ' + gone.name : '') + '.');
  }
  function askOf(lg, p) {
    var worth = X.marketValue({ ovr: p.ovr, age: p.age, year: lg.year, yearsInLeague: p.yearsInLeague });
    return { aav: p.ask || r2(clamp(worth, X.vetMinimum(lg.year), X.maxContract(lg.year, p.yearsInLeague))), years: lg.phase === 'season' ? (p.age >= 33 ? 1 : 2) : wants(p) };
  }
  function release(lg, id) {
    var t = season(lg).filter(function (x) { return byId(x.roster, id); })[0];
    if (!t) { throw new Error('He has no team.'); }
    if (lg.phase === 'season' && t.roster.length <= RULES.min) { throw new Error('The ' + t.name + ' need ' + RULES.min + ' players: sign someone first.'); }
    var p = byId(t.roster, id);
    change(lg, { k: 'cut', id: id, team: t.id });
    log(lg, 'cut', 'The ' + t.name + ' released ' + p.name + '.');
  }

  /* change a player: { id, set } (EGE.real.amend). He plays that way from the
     next two weeks on */
  function edit(lg, m) {
    var teams = season(lg);
    var p = everyone(teams).filter(function (x) { return x.id === m.id; })[0];
    if (!p) { throw new Error('He isn\'t in the league.'); }
    var said = changes(p, m.set);
    if (!said.length) { throw new Error('Nothing changed.'); }
    change(lg, { k: 'edit', id: p.id, set: m.set });
    tidy(lg);
    var text = p.name + ': ' + said.join(', ') + '.';
    log(lg, 'edit', text);
    return text;
  }
  /* in words, what an edit does to him */
  function changes(p, set) {
    var out = [];
    var keys = Object.keys(set.r || {}).filter(function (k) { return set.r[k] !== p.ratings[k]; });
    var ovr = keys.length ? A.overall(Object.assign({}, p.ratings, set.r)) : p.ovr;
    function spots(a, b) { return a + (b ? '/' + b : ''); }
    if (ovr !== p.ovr) { out.push('overall ' + p.ovr + ' to ' + ovr); } else if (keys.length) { out.push(keys.length + (keys.length === 1 ? ' attribute' : ' attributes') + ' changed'); }
    if (set.pos && spots(set.pos, set.pos2) !== spots(p.pos, p.pos2)) { out.push('position ' + spots(p.pos, p.pos2) + ' to ' + spots(set.pos, set.pos2)); }
    if (set.aav && p.contract && (set.aav !== p.contract.aav || set.years !== p.contract.years)) { out.push('contract ' + deal({ aav: set.aav, years: set.years || p.contract.years })); }
    return out;
  }
  /* who starts, point guard to center: { team, five: [ids] } or five: null
     for the coach's own */
  function lineup(lg, m) {
    var t = byId(season(lg), m.team);
    if (!t) { throw new Error('No such team.'); }
    fiveOf(t, m.five);
    change(lg, { k: 'lineup', team: t.id, five: m.five || null });
  }
  /* is that a five this team can start? */
  function fiveOf(t, five) {
    if (five && (five.length !== 5 || five.some(function (id, i) { return five.indexOf(id) !== i || !byId(t.roster, id); }))) { throw new Error('Pick five different players from the roster.'); }
  }

  /* --- trades --------------------------------------------------------------------------------- */

  /* open until the deadline, and again from the day the season is over */
  function tradesClosed(lg) {
    if (lg.phase !== 'season' || lg.over) { return null; }
    var b = EGE.season.batches(lg.year)[lg.stretch];
    return !b || b.start > T.iso(T.nba(lg.year).tradeDeadline) ? 'The trade deadline has passed.' : null;
  }
  /* his own team wouldn't talk about him: a superstar, the man a good team
     is built on, or a kid the scouts see becoming one */
  function offLimits(p, t) {
    if (p.ovr >= 91) { return true; }
    if (p.age <= 24 && M.ceilingOf(p) >= 90) { return true; }
    return p.ovr >= 86 && p.age <= 31 && t.mode !== 'rebuilding' && t.mode !== 'declining' && t.roster.every(function (o) { return o.ovr <= p.ovr; });
  }
  function pickKey(k) { return k.y + '-' + k.r + '-' + k.o; }
  function pickOf(lg, key) { return lg.picks.filter(function (k) { return pickKey(k) === key; })[0] || null; }
  /* a team's picks that can still be traded, the next draft's first */
  function picksOf(lg, id) {
    var used = {};
    if (lg.phase === 'draft') { lg.draft.picks.forEach(function (x) { used[lg.draft.year + '-' + x.r + '-' + x.o] = true; }); }
    return lg.picks.filter(function (k) { return k.t === id && !used[pickKey(k)]; }).sort(function (a, b) { return a.y - b.y || a.r - b.r || (a.o < b.o ? -1 : 1); });
  }
  /* where it lands: known once the lottery is drawn, a guess by how good
     that team is until then, and closer to the middle every year out */
  function slotOf(lg, teams, k) {
    if (lg.phase === 'draft' && k.y === lg.draft.year) {
      for (var i = 0; i < lg.draft.slots.length; i += 1) { if (lg.draft.slots[i].r === k.r && lg.draft.slots[i].o === k.o) { return i + 1; } }
    }
    var order = teams.slice().sort(function (a, b) { return a.strength - b.strength; });
    var out = k.y - (lg.year + 1);
    var s = (order.indexOf(byId(teams, k.o)) + 1 + 15 * out) / (out + 1);
    return Math.round(s) + (k.r - 1) * teams.length;
  }
  function pickName(k, teams) {
    return k.y + (k.r === 1 ? ' first' : ' second') + '-round pick' + (k.o !== k.t ? ' (' + byId(teams, k.o).abbr + ')' : '');
  }
  /* no team goes two drafts in a row without a first-rounder */
  function bare(lg, id, gone, come) {
    var years = {};
    if (!gone.some(function (k) { return k.r === 1; })) { return false; }
    lg.picks.forEach(function (k) {
      if (k.r === 1 && ((k.t === id && gone.indexOf(k) === -1) || come.indexOf(k) !== -1)) { years[k.y] = true; }
    });
    var from = lg.phase === 'draft' ? lg.year + 2 : lg.year + 1;
    for (var y = from; y < lg.year + RULES.ahead; y += 1) { if (!years[y] && !years[y + 1]) { return true; } }
    return false;
  }

  /* a trade { a, b, give: [ids a sends], get: [ids b sends], gp: [pick keys
     a sends], tp: [pick keys b sends] } with everyone in it, or null if
     someone or something isn't there any more */
  function gather(lg, d) {
    var teams = season(lg);
    var a = byId(teams, d.a);
    var b = byId(teams, d.b);
    function own(t, ids) { return (ids || []).map(function (id) { return byId(t.roster, id); }); }
    function hold(t, keys) { var mine = picksOf(lg, t.id); return (keys || []).map(function (key) { return mine.filter(function (k) { return pickKey(k) === key; })[0] || null; }); }
    if (!a || !b || a === b) { return null; }
    var out = { teams: teams, a: a, b: b, give: own(a, d.give), get: own(b, d.get), gp: hold(a, d.gp), tp: hold(b, d.tp) };
    var all = out.give.concat(out.get, out.gp, out.tp);
    return all.length && all.every(Boolean) ? out : null;
  }
  /* what both front offices make of it, and the rules:
     { a, b: { says 'yes'|'close'|'no', why, in, out (salaries), ok (they
       match), size (roster after), room (cap room after) },
       broken: [rules it breaks], stop: what makes it impossible } */
  function judge(lg, d) {
    var g = gather(lg, d);
    if (!g) { return null; }
    var cap = X.salaryCap(lg.year);
    var broken = [];
    var stop = tradesClosed(lg);
    function pay(list) { return sum(list.map(function (p) { return p.contract && p.contract.years > 0 ? p.contract.aav : 0; })); }
    function slots(list) { return list.map(function (k) { return { slot: slotOf(lg, g.teams, k) }; }); }
    function side(t, sends, gets, sp, gp) {
      var s = { out: pay(sends), in: pay(gets), size: t.roster.length - sends.length + gets.length };
      s.room = cap - (payroll(t) - s.out + s.in);
      s.ok = s.in <= 1.25 * s.out + 0.1 || s.room >= 0;
      s.delta = M.tradeDelta(t, { players: sends, picks: slots(sp) }, { players: gets, picks: slots(gp) }, lg.year);
      var worth = sum(sends.map(function (p) { return M.tradeValue(p, t, lg.year); })) + sum(slots(sp).map(function (k) { return M.pickValue(k.slot, t, lg.year); }));
      var star = sends.filter(function (p) { return offLimits(p, t); })[0];
      s.says = star ? 'no' : (s.delta > 0 ? 'yes' : (s.delta > -0.12 * worth ? 'close' : 'no'));
      s.why = star ? star.name + ' is off limits' : reason(t, sends, gets, sp, gp, s);
      if (!s.ok) { broken.push('The ' + t.name + ' would take back too much salary.'); }
      if (bare(lg, t.id, sp, gp)) { broken.push('The ' + t.name + ' would go two drafts in a row without a first-round pick.'); }
      if (lg.phase === 'season' && !lg.over && s.size > RULES.max) { stop = stop || 'The ' + t.name + ' would have ' + s.size + ' players. The limit is ' + RULES.max + '.'; }
      if (lg.phase === 'season' && !lg.over && s.size < RULES.min) { stop = stop || 'The ' + t.name + ' would have only ' + s.size + ' players. They need ' + RULES.min + '.'; }
      if (s.size > RULES.summer) { stop = stop || 'The ' + t.name + ' would have ' + s.size + ' players. The summer limit is ' + RULES.summer + '.'; }
      return s;
    }
    var out = { a: side(g.a, g.give, g.get, g.gp, g.tp), b: side(g.b, g.get, g.give, g.tp, g.gp), broken: broken };
    if (g.give.concat(g.get).some(function (p) { return !p.contract || !(p.contract.years > 0); })) { stop = stop || 'A free agent can\'t be traded.'; }
    out.stop = stop;
    out.trade = g;
    return out;
  }
  /* in a few words, what a team gets out of it */
  function reason(t, sends, gets, sp, gp, s) {
    function top(list) { return Math.max.apply(null, [0].concat(list.map(function (p) { return p.ovr; }))); }
    function age(list) { return list.length ? sum(list.map(function (p) { return p.age; })) / list.length : null; }
    if (s.says === 'no') { return 'Not enough coming back'; }
    if (s.says === 'close') { return 'Close, but wants a little more'; }
    var firsts = gp.filter(function (k) { return k.r === 1; }).length - sp.filter(function (k) { return k.r === 1; }).length;
    if (top(gets) > top(sends)) { return 'Gets the best player in it'; }
    if (firsts > 0) { return firsts > 1 ? 'Adds first-round picks' : 'Adds a first-round pick'; }
    if (age(gets) !== null && age(sends) !== null && age(gets) <= age(sends) - 2.5) { return 'Gets younger'; }
    if (s.out - s.in > 1.5) { return 'Saves ' + X.fmtMillions(s.out - s.in) + ' this season'; }
    if (gets.length > sends.length) { return 'Gets deeper'; }
    return 'Fits how they play';
  }
  function describe(g) {
    function list(ps, ks) { return names(ps.map(function (p) { return p.name; }).concat(ks.map(function (k) { return 'a ' + pickName(k, g.teams); }))) || 'nothing'; }
    return 'The ' + g.a.name + ' traded ' + list(g.give, g.gp) + ' to the ' + g.b.name + ' for ' + list(g.get, g.tp) + '.';
  }
  /* it goes through (approving an offer, or one the admin put together) */
  function trade(lg, d) {
    var j = judge(lg, d);
    if (!j) { throw new Error('That trade doesn\'t work any more: someone in it has moved.'); }
    if (j.stop) { throw new Error(j.stop); }
    var text = describe(j.trade);
    if (!change(lg, { k: 'trade', a: d.a, b: d.b, give: d.give.slice(), get: d.get.slice() })) { throw new Error('That trade doesn\'t work any more.'); }
    (d.gp || []).forEach(function (key) { pickOf(lg, key).t = d.b; });
    (d.tp || []).forEach(function (key) { pickOf(lg, key).t = d.a; });
    log(lg, 'trade', text);
    lg.offers = lg.offers.filter(function (o) { return o.id !== d.id; });
    tidy(lg);
    return text;
  }
  /* offers whose players or picks have gone elsewhere are off */
  function tidy(lg) {
    lg.offers = lg.offers.filter(function (o) { var j = judge(lg, o); return j && !j.stop; });
  }
  function refuse(lg, id) {
    var o = lg.offers.filter(function (x) { return x.id === id; })[0];
    if (!o) { return; }
    lg.offers.splice(lg.offers.indexOf(o), 1);
    /* he asked for him once: not again this season */
    lg.no[o.a + ':' + o.get.join('+')] = lg.year;
  }

  /* the front offices look for trades: up to `max` more that both sides
     want and that keep to the rules. They wait in lg.offers. A team goes
     after someone who'd make its rotation and whom it values more than his
     own team does, and gives what that team likes more than it does. */
  function propose(lg, max) {
    var made = 0;
    max = Math.min(max, RULES.offers - lg.offers.length);
    if (max <= 0 || tradesClosed(lg)) { return 0; }
    var year = lg.year;
    var teams = season(lg);
    var rnd = luck(lg, 'trades');
    var busy = {};
    lg.offers.forEach(function (o) { o.give.concat(o.get, o.gp, o.tp).forEach(function (id) { busy[id] = true; }); busy[o.a] = busy[o.b] = true; });
    function fixed(p, t) {
      return busy[p.id] || p.moved === year || (p.drafted && p.drafted.year >= year) || !p.contract || !(p.contract.years > 0) || offLimits(p, t);
    }
    var inSeason = lg.phase === 'season' && !lg.over;
    var tries = shuffle(teams, rnd).slice(0, 14);
    for (var ti = 0; ti < tries.length && made < max; ti += 1) {
      var t = tries[ti];
      if (busy[t.id]) { continue; }
      var found = M.tradeTargets(t, teams, year, { count: 3, skip: function (p, o) {
        return busy[o.id] || lg.no[t.id + ':' + p.id] === year || fixed(p, o);
      } });
      for (var k = 0; k < found.length; k += 1) {
        var d = offerFor(lg, teams, t, found[k], fixed, inSeason);
        if (!d) { continue; }
        d.id = lg.next;
        d.d = when(lg);
        lg.next += 1;
        lg.offers.push(d);
        d.give.concat(d.get, d.gp, d.tp, [d.a, d.b]).forEach(function (id) { busy[id] = true; });
        made += 1;
        break;
      }
    }
    return made;
  }
  var FAIR = 0.62;
  function offerFor(lg, teams, t, target, fixed, inSeason) {
    var year = lg.year;
    var p = target.player;
    var o = target.team;
    var cap = X.salaryCap(year);
    var cost = M.tradeValue(p, o, year);
    /* and no robbery: by a neutral team's weights neither side gives much more than it gets */
    function plainly(x) { return x.k ? M.pickValue(slotOf(lg, teams, x.k), o, year, 'hopeful') : M.tradeValue(x.p, o, year, 'hopeful'); }
    var par = plainly({ p: p });
    var fair = 0;
    var mine = M.tradeWorth(target.eval.score);
    function fits(x, inS, outS) { return inS <= 1.25 * outS + 0.1 || payroll(x) - outS + inS <= cap; }
    /* whatever they like more than we do, first */
    var assets = t.roster.filter(function (x) { return !fixed(x, t); }).map(function (x) {
      return { p: x, them: M.tradeValue(x, o, year), us: M.tradeValue(x, t, year), aav: x.contract.aav };
    }).concat(picksOf(lg, t.id).filter(function (k) { return k.r === 1; }).map(function (k) {
      var s = slotOf(lg, teams, k);
      return { k: k, them: M.pickValue(s, o, year), us: M.pickValue(s, t, year), aav: 0 };
    })).filter(function (a) { return a.us < mine; }).sort(function (a, b) { return (b.them - b.us) - (a.them - a.us); });
    var give = [];
    var worth = 0;
    var out = 0;
    var n = { p: 0, k: 0 };
    /* one more player is one more place on their bench: in the season there may be none */
    var most = inSeason ? Math.min(3, RULES.max - o.roster.length + 1, t.roster.length - RULES.min + 1) : 3;
    function enough() { return worth >= 1.05 * cost && fair >= FAIR * par; }
    for (var i = 0; i < assets.length && (!enough() || !fits(t, p.contract.aav, out)); i += 1) {
      var a = assets[i];
      if ((a.p && n.p >= most) || (a.k && n.k >= 2) || (enough() && !a.p)) { continue; }
      give.push(a);
      worth += a.them;
      fair += plainly(a);
      out += a.aav;
      n[a.p ? 'p' : 'k'] += 1;
    }
    if (!enough() || par < FAIR * fair || !fits(t, p.contract.aav, out) || !fits(o, out, p.contract.aav)) { return null; }
    var d = { a: t.id, b: o.id, give: give.filter(function (x) { return x.p; }).map(function (x) { return x.p.id; }), get: [p.id],
      gp: give.filter(function (x) { return x.k; }).map(function (x) { return pickKey(x.k); }), tp: [] };
    var j = judge(lg, d);
    return j && !j.stop && !j.broken.length && j.a.says === 'yes' && j.b.says === 'yes' ? d : null;
  }

  /* --- the trade builder ------------------------------------------------------------------------
     The admin says who goes where, or which hole a team has; it looks for
     what the other side would have to send. A deal is { d (a trade, see
     gather; a gets the player), j (judge), ok (it's worth it to both), fair
     (and both front offices say yes: his isn't one they won't trade) } */

  /* what `t` could send for `p` of team `o`, the best deals first: every mix
     of up to three players and two picks, by what each front office thinks
     they're worth, the closest ones put to both of them. When `o`'s roster
     is full its last men come along. If nobody would sign off, the one that
     comes closest */
  function deals(lg, t, o, p, count) {
    var teams = season(lg);
    var year = lg.year;
    var cap = X.salaryCap(year);
    var inSeason = lg.phase === 'season' && !lg.over;
    var most = inSeason ? RULES.max : RULES.summer;
    var least = inSeason ? RULES.min : 0;
    var star = offLimits(p, o);
    var cost = M.tradeValue(p, o, year);
    var mine = M.tradeValue(p, t, year);
    var plain = M.tradeValue(p, o, year, 'hopeful');
    function owed(x) { return x.contract && x.contract.years > 0; }
    var men = t.roster.filter(function (x) { return owed(x) && !offLimits(x, t); }).map(function (x) {
      return { p: x, them: M.tradeValue(x, o, year), us: M.tradeValue(x, t, year), par: M.tradeValue(x, o, year, 'hopeful'), aav: x.contract.aav };
    });
    /* the dozen they'd like most, and the biggest contracts (to match salaries) */
    var some = men.slice().sort(function (a, b) { return b.them - a.them; }).slice(0, 12);
    men.slice().sort(function (a, b) { return b.aav - a.aav; }).slice(0, 4).forEach(function (x) { if (some.indexOf(x) === -1) { some.push(x); } });
    var picks = picksOf(lg, t.id).filter(function (k) { return k.r === 1; }).slice(0, 4).map(function (k) {
      var s = slotOf(lg, teams, k);
      return { k: k, them: M.pickValue(s, o, year), us: M.pickValue(s, t, year), par: M.pickValue(s, o, year, 'hopeful'), aav: 0 };
    });
    function mixes(list, max) {
      var out = [[]];
      list.forEach(function (x) { out.slice().forEach(function (m) { if (m.length < max) { out.push(m.concat([x])); } }); });
      return out;
    }
    var fill = o.roster.filter(function (x) { return x !== p && owed(x) && !offLimits(x, o); }).sort(function (a, b) { return a.ovr - b.ovr; });
    var payA = payroll(t);
    var payB = payroll(o);
    var pickMixes = mixes(picks, 2);
    var found = [];
    mixes(some, 3).forEach(function (m) {
      /* a full roster has to let somebody go */
      var back = fill.slice(0, clamp(o.roster.length - 1 + m.length - most, 0, 2));
      var inA = p.contract.aav + sum(back.map(function (x) { return x.contract.aav; }));
      var out = sum(m.map(function (x) { return x.aav; }));
      if (o.roster.length - 1 - back.length + m.length > most || o.roster.length - 1 - back.length + m.length < least) { return; }
      if (t.roster.length + 1 + back.length - m.length > most || t.roster.length + 1 + back.length - m.length < least) { return; }
      if (!(inA <= 1.25 * out + 0.1 || payA - out + inA <= cap) || !(out <= 1.25 * inA + 0.1 || payB - inA + out <= cap)) { return; }
      pickMixes.forEach(function (ks) {
        var all = m.concat(ks);
        if (!all.length) { return; }
        var them = sum(all.map(function (x) { return x.them; })) / Math.max(1, cost);
        var us = sum(all.map(function (x) { return x.us; })) / Math.max(1, mine);
        /* a robbery, whatever they'd say themselves: only if there's nothing else */
        var par = sum(all.map(function (x) { return x.par; })) / Math.max(1, plain);
        /* how far from a deal: their side short, or ours giving up too much;
           then the simpler the better */
        var rob = par < 0.7 || par > 1.6;
        var miss = Math.max(0, 1.04 - them) * 3 + Math.max(0, us - 0.97) * 3 + (rob ? 1 + Math.abs(par - 1) : 0);
        found.push({ all: all, back: back, rob: rob, score: miss * 10 + Math.abs(them - 1.08) + 0.07 * all.length + 0.1 * back.length });
      });
    });
    found.sort(function (a, b) { return a.score - b.score; });
    var good = [];
    var close = null;
    var led = {};
    for (var i = 0; i < found.length && i < (count > 1 ? 60 : 20) && good.length < count; i += 1) {
      var x = found[i];
      /* looking at the whole league: a team that far off isn't in it */
      if (count === 1 && x.score > 6) { break; }
      /* not the same deal twice with another last man in it */
      var head = x.all.slice().sort(function (a, b) { return b.them - a.them; })[0];
      var key = head.p ? head.p.id : 'pick';
      if (led[key]) { continue; }
      var d = { a: t.id, b: o.id, give: x.all.filter(function (y) { return y.p; }).map(function (y) { return y.p.id; }), get: [p.id].concat(x.back.map(function (y) { return y.id; })),
        gp: x.all.filter(function (y) { return y.k; }).map(function (y) { return pickKey(y.k); }), tp: [] };
      var j = judge(lg, d);
      if (!j || j.stop) { continue; }
      var yes = !x.rob && j.a.says === 'yes' && !j.broken.length && (star ? j.b.delta > 0 : j.b.says === 'yes');
      if (yes) { led[key] = true; good.push({ d: d, j: j, ok: true, fair: !star }); } else if (!close && !j.broken.length) { close = { d: d, j: j, ok: false, fair: false }; }
    }
    return good.length ? good : (close ? [close] : []);
  }

  /* get a player traded: { id, to (a team, or null: whoever offers most) }.
     { p, team, star (his team says he's off limits), why (nothing can be
     done now), deals } */
  function shop(lg, m) {
    var teams = season(lg);
    var o = teams.filter(function (t) { return byId(t.roster, m.id); })[0];
    if (!o) { throw new Error('He has no team: sign him instead.'); }
    var p = byId(o.roster, m.id);
    var out = { p: p, team: o, star: offLimits(p, o), why: tradesClosed(lg), deals: [] };
    if (!out.why && !(p.contract && p.contract.years > 0)) { out.why = 'His contract is up, so he can\'t be traded.'; }
    if (out.why) { return out; }
    if (m.to) {
      if (m.to === o.id) { throw new Error('He already plays there.'); }
      out.deals = deals(lg, byId(teams, m.to), o, p, 4);
      return out;
    }
    /* whoever has the most use for him over what he's worth to his own team */
    var list = teams.filter(function (t) { return t !== o; }).map(function (t) { return { t: t, s: M.evaluate(p, t, 'trade', { year: lg.year }).score }; }).sort(function (a, b) { return b.s - a.s; });
    for (var i = 0; i < list.length && out.deals.length < 6; i += 1) {
      var best = deals(lg, list[i].t, o, p, 1)[0];
      if (best && best.ok) { out.deals.push(best); }
    }
    /* what his own team likes best first */
    out.deals.sort(function (a, b) { return b.j.b.delta - a.j.b.delta; });
    return out;
  }

  /* how each spot on a team stands: [{ pos, men (who plays there, starter
     first), level (the starter's overall, and a little for who's behind him) }] */
  function spots(t) {
    return EGE.game.depth(t.roster, EGE.game.rotation(t.roster, t.start).slice(0, 5)).map(function (men, i) {
      return { pos: A.positions[i], men: men, level: men.length ? 0.8 * men[0].ovr + 0.2 * (men[1] ? men[1].ovr : 60) : 0 };
    });
  }
  /* fill a hole: { team, pos (or null: its weakest spot) }. Players at that
     spot who'd be better than who's there and can be had, the most useful
     first: { team, pos, now (who's there), why, deals } */
  function gap(lg, m) {
    var teams = season(lg);
    var t = byId(teams, m.team);
    var all = spots(t);
    var spot = m.pos ? all.filter(function (x) { return x.pos === m.pos; })[0] : all.slice().sort(function (a, b) { return a.level - b.level; })[0];
    var out = { team: t, pos: spot.pos, now: spot.men, why: tradesClosed(lg), deals: [] };
    if (out.why) { return out; }
    var bar = spot.men.length ? spot.men[0].ovr : 0;
    var list = [];
    teams.forEach(function (o) {
      if (o === t) { return; }
      o.roster.forEach(function (p) {
        if ((p.pos !== spot.pos && p.pos2 !== spot.pos) || p.ovr <= bar || offLimits(p, o) || !p.contract || !(p.contract.years > 0)) { return; }
        var s = M.evaluate(p, t, 'trade', { year: lg.year, quick: true }).score;
        /* his own spot before his second one; not somebody his team needs more */
        list.push({ p: p, o: o, s: s - 0.5 * M.evaluate(p, o, 'trade', { year: lg.year, quick: true }).score + (p.pos === spot.pos ? 2 : 0) + 0.35 * (p.ovr - bar) });
      });
    });
    list.sort(function (a, b) { return b.s - a.s; });
    for (var i = 0; i < list.length && i < 24 && out.deals.length < 6; i += 1) {
      var best = deals(lg, t, list[i].o, list[i].p, 1)[0];
      if (best && best.fair) { out.deals.push(best); }
    }
    return out;
  }

  /* --- during the season ------------------------------------------------------------------------ */

  /* two more weeks are played (n in all): offers that no longer work are
     off, and the front offices talk, most of all right before the deadline */
  function played(lg, n) {
    lg.stretch = n;
    lg.rev += 1;
    if (tradesClosed(lg)) { lg.offers = []; return; }
    tidy(lg);
    if (lastCall(lg)) { propose(lg, 4); } else if (n >= 2 && luck(lg, 'talk')() < 0.55) { propose(lg, 1); }
  }
  /* the next two weeks are the last before the deadline */
  function lastCall(lg) {
    var b = EGE.season.batches(lg.year)[lg.stretch + 1];
    return !tradesClosed(lg) && (!b || b.start > T.iso(T.nba(lg.year).tradeDeadline));
  }
  /* it has a champion: its records and how it ended */
  function finished(lg, records, row) {
    lg.over = true;
    lg.records = records;
    lg.offers = [];
    lg.history.push(row);
    lg.rev += 1;
  }

  EGE.office = {
    rules: RULES,
    create: create,
    season: season,
    when: when,
    payroll: payroll,
    /* the draft */
    openDraft: openDraft,
    prospects: prospects,
    clock: clock,
    undrafted: undrafted,
    advice: advice,
    pick: pick,
    pickOn: pickOn,
    unpick: unpick,
    takeOver: takeOver,
    clockOwner: clockOwner,
    /* the summer */
    july: july,
    decide: decide,
    settle: settle,
    bids: bids,
    day: day,
    days: days,
    toCamp: toCamp,
    cutList: cutList,
    setCut: setCut,
    open: open,
    /* the admin's */
    sign: sign,
    askOf: askOf,
    release: release,
    edit: edit,
    changes: changes,
    lineup: lineup,
    fiveOf: fiveOf,
    /* trades */
    tradesClosed: tradesClosed,
    offLimits: offLimits,
    picksOf: picksOf,
    pickKey: pickKey,
    pickName: pickName,
    slotOf: slotOf,
    judge: judge,
    describe: describe,
    trade: trade,
    refuse: refuse,
    propose: propose,
    shop: shop,
    gap: gap,
    spots: spots,
    /* the season */
    played: played,
    lastCall: lastCall,
    finished: finished
  };
}());
