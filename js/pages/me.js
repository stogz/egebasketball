/* ==========================================================================
   EGE in the NBA: the Player Dashboard. Everything you decide for your
   player, and how he's doing.

     #me             what's waiting on you, your next games, your Rep and
                     overall, your season so far
     #me/schedule    the games ahead with their boosters, hot streaks, the log
     #me/sponsors    deals and offers
     #me/career      your road, recruiting, the draft, your contract

   Progression (#shop), Camps (#camps) and How it works (#ratings) are pages
   of their own under the same tab (js/tabs.js). Logged out, it's the login.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var A = EGE.attributes;
  var X = EGE.economy;
  var T = EGE.timeline;
  var $ = function (id) { return document.getElementById(id); };

  function sectionOf(arg) { return ['schedule', 'sponsors', 'career'].indexOf(arg) === -1 ? 'overview' : arg; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); }
  function sum(o) { return Object.keys(o).reduce(function (n, k) { return n + o[k]; }, 0); }

  /* the next point that counts most at his position, at its cheapest */
  function bestBuy(p) {
    return A.list.filter(function (a) { return !a.trainingOnly && a.weight[p.bestPos] === 3; }).map(function (a) {
      return { label: a.label, cost: X.pointCost(p.ratings[a.key], X.skillFactor(a.key, p.inches)) };
    }).filter(function (b) { return isFinite(b.cost); }).sort(function (a, b) { return a.cost - b.cost; })[0];
  }

  /* what's waiting on you, most pressing first, then what's coming (later:
     true, nothing to do yet). Each is one row that opens the right page */
  function decisions(d) {
    var out = [];
    var c = d.career;
    var m = d.camps.mine;
    if (m && d.camps.phase === 'junior') {
      out.push({ later: true, icon: 'camp', title: 'Summer camp', text: 'Sign-ups open ' + T.fmt(d.camps.opens) + '.', href: '#camps' });
    } else if (m && d.camps.phase === 'summer' && !m.pick) {
      out.push({ icon: 'camp', title: 'Pick your summer camp', text: 'Five camps, five different payouts. The first one starts ' + T.fmt(d.camps.firstStart, false) + '.', href: '#camps' });
    } else if (m && m.camp && m.camp.name && EGE.config.date < c.signing.early) {
      out.push(m.camp.grade
        ? { later: true, icon: 'camp', title: m.camp.short + ' camp: ' + m.camp.grade.label.toLowerCase() + ' week', text: 'See how it went and what it paid.', href: '#camps/mine' }
        : { later: true, icon: 'camp', title: m.camp.name, text: T.fmt(m.camp.dates.start, false) + ' to ' + T.fmt(m.camp.dates.end, false) + '.', href: '#camps' });
    }
    if (c.offers && c.offers.length && (!c.college || c.college.sample)) {
      out.push(c.signing.open
        ? { icon: 'league', title: 'Sign with a college', text: plural(c.offers.length, 'offer') + '. The signing period closes ' + T.fmt(c.signing.end) + '.', href: '#me/career' }
        : { later: true, icon: 'league', title: plural(c.offers.length, 'college offer'), text: 'You can sign from ' + T.fmt(c.signing.early) + '.', href: '#me/career' });
    }
    if (c.draft && c.draft.canDeclare) {
      out.push({ icon: 'league', title: 'Declare for the ' + c.draft.year + ' draft, or stay in school', text: 'The deadline is ' + T.fmt(c.draft.earlyEntry) + '.' + (c.stock ? ' Projected: ' + c.stock.text + '.' : ''), href: '#me/career' });
    } else if (c.draft && c.draft.canWithdraw) {
      out.push({ icon: 'league', title: 'You\'re in the ' + c.draft.year + ' draft', text: 'You can still withdraw by ' + T.fmt(c.draft.withdraw) + '.', href: '#me/career' });
    }
    if (d.sponsors.offers.length && d.sponsors.deals.length < d.sponsors.max) {
      out.push({ icon: 'cash', title: plural(d.sponsors.offers.length, 'sponsor offer'), text: 'You have ' + d.sponsors.deals.length + ' of ' + d.sponsors.max + ' deals.', href: '#me/sponsors' });
    }
    if (d.streaks.canLight && d.streaks.owned.length) {
      out.push({ icon: 'hot-streak', title: plural(d.streaks.owned.length, 'hot streak') + ' to light', text: 'It starts with your next game.', href: '#me/schedule' });
    }
    var boosters = sum(d.inventory.boosters);
    var room = EGE.config.boosterLimit - d.player.boostersPlaced;
    if (boosters && room > 0 && d.player.schedule.some(function (g) { return !g.played && !g.booster; })) {
      out.push({ icon: 'booster', title: plural(boosters, 'booster') + ' to stick on a game', text: 'You can place ' + room + ' more this season.', href: '#me/schedule' });
    }
    var buy = bestBuy(d.player);
    if (buy && buy.cost <= d.wallet.xp) {
      out.push({ icon: 'training', title: X.fmtXp(d.wallet.xp) + ' to spend', text: 'The next point of ' + buy.label.toLowerCase() + ', a core skill at ' + d.player.bestPos + ', costs ' + X.fmtXp(buy.cost) + '.', href: '#shop' });
    }
    return out.filter(function (r) { return !r.later; }).concat(out.filter(function (r) { return r.later; }));
  }

  function drawDecisions(list) {
    var now = list.filter(function (r) { return !r.later; }).length;
    $('todo-count').hidden = !now;
    $('todo-count').textContent = now;
    $('todo').innerHTML = (now ? '' : '<li class="todo__none">Nothing is waiting on you right now.</li>') + list.map(function (r) {
      return '<li><a class="todo__row' + (r.later ? ' todo__row--later' : '') + '" href="' + r.href + '">' + EGE.icon(r.icon) +
        '<span class="todo__text"><b>' + ui.esc(r.title) + '</b><span>' + ui.esc(r.text) + '</span></span><span class="todo__go" aria-hidden="true">▸</span></a></li>';
    }).join('');
  }

  function drawNext(p, streaks, season) {
    var ahead = p.schedule.filter(function (g) { return !g.played; }).slice(0, 4);
    $('next-games').innerHTML = (streaks.burning.length ? '<li class="next-fire"><div class="streak-list">' + streaks.burning.map(ui.streakLine).join('') + '</div></li>' : '') +
      (ahead.length ? ahead.map(function (g) {
        return '<li class="score-row"><span class="score-row__who"><span class="score-row__name">' + (g.home ? 'vs ' : '@ ') + ui.esc(g.opp) + '</span>' +
          '<span class="score-row__line">Week ' + g.week + (g.week === p.week ? ' · this week' : '') + '</span></span>' +
          (g.booster ? '<span class="sticker sticker--' + g.booster + '" title="' + data.boosters[g.booster].name + '">' + data.boosters[g.booster].mult + '</span>' : '') + '</li>';
      }).join('') : '<li class="score-row"><span class="score-row__line">No games left this season.' +
        (season.next ? ' Next up: ' + ui.esc(season.next.label) + ', ' + ui.esc(T.fmt(season.next.date)) + '.' : '') + '</span></li>');
  }

  /* Rep: high school only, and only your own */
  function drawRep(r) {
    $('rep-panel').hidden = !r;
    if (!r) { return; }
    $('rep-body').innerHTML =
      '<div class="rep-top"><span class="rep-num">' + r.rep + '</span><span class="rep-of">/ 100</span></div>' +
      '<div><span class="rep-tier">' + ui.esc(r.tier.label) + '</span>. ' + ui.esc(r.tier.note) + '</div>' +
      ui.repMeter(r.exact, r.nike) +
      '<div class="row dash__links"><a href="#rankings">' + ui.esc(ui.rankLine(r.standing)) + ' ▸</a><a href="#me/career">What made it ▸</a></div>';
  }

  function drawForm(p) {
    var s = p.stats;
    $('form-gp').textContent = s.gp ? s.gp + ' GP · ' + s.min.toFixed(1) + ' MIN' : '';
    $('form-averages').parentNode.hidden = !s.gp;       /* no games yet: just the line that says so */
    $('form-averages').innerHTML = [['PTS', s.pts], ['REB', s.reb], ['AST', s.ast], ['STL', s.stl], ['BLK', s.blk], ['FG%', s.fg], ['3P%', s.tp]].map(function (x) {
      return '<div class="cell stat"><span class="lbl" style="font-size:18px">' + x[0] + '</span><span class="stat__value">' + (x[1] != null ? x[1].toFixed(1) : '—') + '</span></div>';
    }).join('');
    var last = p.schedule.filter(function (g) { return g.played; }).slice(-3).reverse();
    $('form-games').innerHTML = last.length ? last.map(function (g) {
      var pay = g.pay || {};
      return '<li class="score-row"><span class="score-row__who"><span class="score-row__name">' + (g.home ? 'vs ' : '@ ') + ui.esc(g.opp) +
        (pay.grade ? ' <span class="grade grade--' + pay.grade.key + '">' + pay.grade.label + '</span>' : '') + '</span>' +
        '<span class="score-row__line">' + (g.box && (g.box.sec > 0 || g.box.min > 0) ? g.pts + ' PTS · ' + g.reb + ' REB · ' + g.ast + ' AST · +' + X.fmtXp(pay.xp || 0) : 'DNP') + '</span></span>' +
        '<span class="score-row__result score-row__result--' + (g.result === 'W' ? 'w' : 'l') + '">' + g.result + ' ' + g.score + '</span></li>';
    }).join('') : '<li class="score-row"><span class="score-row__line">No games yet this season.</span></li>';
  }

  function overview(ctx, signal) {
    var me = ctx.me;
    $('card-link').href = '#' + me;
    Promise.all([data.getPlayer(me), data.getCareer(me), data.getCamps(me), data.getSponsors(me), data.getStreaks(me), data.getInventory(me),
      data.getWallet(me), data.getRep(me)]).then(function (r) {
      if (signal.aborted) { return; }
      var p = r[0];
      drawDecisions(decisions({ player: p, career: r[1], camps: r[2], sponsors: r[3], streaks: r[4], inventory: r[5], wallet: r[6] }));
      drawNext(p, r[4], ctx.season);
      drawRep(r[7]);
      $('ovr-body').innerHTML = ui.nextTier(p) + '<div class="row dash__links"><span>Plays like: ' + ui.esc(p.archetype) + '</span><a href="#shop">Raise it ▸</a></div>';
      drawForm(p);
    });
  }

  EGE.view('me', { title: 'Player Dashboard', tab: 'me', section: sectionOf, mount: function (ctx, arg, signal) {
    if (!ctx.me) { location.replace('#login/me'); return; }
    var section = sectionOf(arg);
    document.querySelectorAll('#view [data-section]').forEach(function (el) { if (el.getAttribute('data-section') !== section) { el.remove(); } });
    if (section === 'overview') { overview(ctx, signal); return; }
    EGE.playerParts(document.querySelector('#view [data-section]'), { id: ctx.me, mine: true, signal: signal }).load();
  } });
}());
