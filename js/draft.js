/* ==========================================================================
   EGE in the NBA: the draft
   The lottery and the order (js/timeline.js has each era's odds), the
   league's consensus board, where one of the six would go if the draft
   were today, and the draft itself with the six in it. Every pick is made
   by that team's front office with its own mode and weights
   (js/management.js), so a rebuilding team reaches for upside and a
   contender takes the player who can help now.

   Draft classes come from EGE.league.draftClass until the real classes
   (1998 on) are loaded; see README.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var T = EGE.timeline;
  var M = EGE.management;
  var L = EGE.league;

  /* the lottery: the worst teams, top three picks drawn by the era's odds,
     everyone else by record. teams: [{ id, w, conf }], any order.
     Returns { order: [team...] for round 1, round2: [...], lottery: [{ team,
     seed, odds, pick }] } */
  function order(teams, draftYear, rnd) {
    var byRecord = teams.slice().sort(function (a, b) { return a.w - b.w || (rnd() - 0.5); });
    var playoff = {};
    ['East', 'West'].forEach(function (conf) {
      byRecord.filter(function (t) { return t.conf === conf; }).slice(-8).forEach(function (t) { playoff[t.id] = true; });
    });
    var odds = T.nba(draftYear - 1).lottery.odds;
    var lotto = byRecord.filter(function (t) { return !playoff[t.id]; }).slice(0, odds.length);
    var pool = lotto.map(function (t, i) { return { team: t, seed: i + 1, odds: odds[i] || 0 }; });
    var drawn = [];
    for (var k = 0; k < 3 && pool.length; k += 1) {
      var total = pool.reduce(function (s, x) { return s + x.odds; }, 0);
      var roll = rnd() * total;
      for (var i = 0; i < pool.length; i += 1) {
        roll -= pool[i].odds;
        if (roll < 0 || i === pool.length - 1) { drawn.push(pool.splice(i, 1)[0]); break; }
      }
    }
    var lotteryOrder = drawn.concat(pool.sort(function (a, b) { return a.seed - b.seed; }));
    lotteryOrder.forEach(function (x, i) { x.pick = i + 1; });
    var rest = byRecord.filter(function (t) { return lotto.indexOf(t) === -1; });
    return {
      order: lotteryOrder.map(function (x) { return x.team; }).concat(rest),
      round2: byRecord.slice(),
      lottery: lotteryOrder
    };
  }

  /* where a prospect sits on the league's board: { rank, of, pick, range,
     text } (pick: where he'd most likely go; range: from-to) */
  function stock(prospect, klass, year) {
    var board = M.consensusBoard(klass.concat([prospect]), year);
    var row = board.filter(function (r) { return r.player === prospect; })[0];
    var picks = T.nba(year - 1).draft.picks;
    var rank = row.rank;
    /* boards differ team to team: about a fifth of the slot either way */
    var lo = Math.max(1, Math.round(rank * 0.8) - 1);
    var hi = Math.round(rank * 1.25) + 1;
    var out = { rank: rank, of: board.length, pick: rank, range: [lo, hi], score: row.score };
    out.text = rank <= 5 ? 'a top-5 pick' : rank <= 14 ? 'a lottery pick' : rank <= picks / 2 ? 'a first-round pick' :
      rank <= picks ? 'a second-round pick' : 'probably undrafted';
    return out;
  }

  /* who a front office would take at `pick` from what's left of the
     consensus board ([{ player, rank }]): its best eight, best first,
     [{ row, s: its score, eval: M.evaluate }]. A quick look at everyone,
     the full look (roster needs) at the best eight */
  function board(team, left, pick, year) {
    return left.map(function (r) {
      return { row: r, s: M.evaluate(r.player, team, 'draft', { year: year, quick: true, draftValue: M.draftValue(pick, r.rank) }).score };
    }).sort(function (a, b) { return b.s - a.s; }).slice(0, 8).map(function (x) {
      x.eval = M.evaluate(x.row.player, team, 'draft', { year: year, draftValue: M.draftValue(pick, x.row.rank) });
      x.s = x.eval.score;
      return x;
    }).sort(function (a, b) { return b.s - a.s; });
  }

  /* run a whole draft. teams: that season's league ([{ id, w, conf, roster,
     identity, mode }]); klass: prospects; extra: the six who are in it.
     Returns [{ pick, round, team, player, six }] */
  function run(draftYear, teams, klass, extra, rnd) {
    var all = klass.concat(extra || []);
    var consensus = M.consensusBoard(all, draftYear);
    var ord = order(teams, draftYear, rnd);
    var taken = {};
    var out = [];
    var slots = ord.order.map(function (t) { return { team: t, round: 1 }; })
      .concat(ord.round2.map(function (t) { return { team: t, round: 2 }; }));
    slots.forEach(function (slot, i) {
      var pick = i + 1;
      var left = consensus.filter(function (r) { return !taken[r.player.id]; });
      if (!left.length) { return; }
      var shortlist = board(slot.team, left, pick, draftYear);
      var p = shortlist[0].row.player;
      taken[p.id] = true;
      out.push({ pick: pick, round: slot.round, team: slot.team, player: p, rank: shortlist[0].row.rank, six: (extra || []).indexOf(p) !== -1 });
    });
    out.lottery = ord.lottery;
    return out;
  }

  EGE.draft = { order: order, stock: stock, board: board, run: run };
}());
