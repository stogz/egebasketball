/* ==========================================================================
   EGE in the NBA: the data layer
   Every page reads and writes through EGE.data, and every call returns a
   Promise, so swapping the stubs for Neon later doesn't touch the pages.

   RIGHT NOW (EGE.config.demo): sample data from js/sample-data.js, with your
   XP, cash, purchases, boosters, sponsors and cards kept in this browser
   (localStorage `ege.demo.v2`). "Reset sample data" in the footer clears
   them. Every price and payout comes from js/economy.js.

   LATER (Neon): each function says which table or RPC it should call through
   the Neon Data API (PostgREST-style: GET /players?select=*, POST /rpc/x).
   Buying must happen in a Postgres function (RPC) that checks the balance on
   the server, never in the browser. Cache what you read and fetch only
   changes, to stay under the free plan's 5 GB a month of egress.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var A = EGE.attributes;
  var X = EGE.economy;
  var S = EGE.sample;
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

  function baseRatings(p) {
    var rnd = seed('ratings:' + p.id);
    var r = {};
    A.list.forEach(function (a) {
      r[a.key] = A.clamp(p.base + LEAN[a.weight[p.lean]] + Math.round(rnd() * 12 - 6));
    });
    /* shift every rating by the same amount so the overall lands on the
       player's base */
    function closest(from, which) {
      var best = null;
      for (var d = -15; d <= 15; d += 1) {
        var shifted = {};
        A.list.forEach(function (a) { shifted[a.key] = which(a) ? A.clamp(from[a.key] + d) : from[a.key]; });
        var miss = Math.abs(A.overall(shifted) - p.base) * 100 + Math.abs(d);
        if (!best || miss < best.miss) { best = { miss: miss, r: shifted }; }
      }
      return best.r;
    }
    r = closest(r, function () { return true; });
    /* then fine-tune with his minor skills, which move the overall less */
    return closest(r, function (a) { return a.weight[p.lean] === 1; });
  }

  /* --- this browser's saved changes ------------------------------------- */

  function load() {
    try { return JSON.parse(window.localStorage.getItem(STORE_KEY)) || { users: {} }; } catch (e) { return { users: {} }; }
  }
  function save(state) {
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* private mode: this visit only */ }
  }
  function user(state, id) {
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
    return state.users[id];
  }

  function ratingsFor(p, state) {
    var r = baseRatings(p);
    var bumps = (state.users[p.id] || {}).bumps || {};
    Object.keys(bumps).forEach(function (k) { r[k] = clamp(r[k] + bumps[k], 25, 99); });
    return r;
  }

  /* pos stays TBD until the draft, so the overall is at the best position */
  function summary(p, state) {
    var r = ratingsFor(p, state);
    var ovr = A.overall(r);
    return {
      id: p.id, first: p.first, last: p.last, name: p.first + ' ' + p.last,
      initials: p.first.charAt(0) + p.last.charAt(0),
      team: 'TBD', pos: 'TBD', jersey: 'TBD', height: 'TBD', weight: 'TBD',
      conference: 'TBD', experience: 'Rookie', draft: 'TBD',
      ovr: ovr, tier: A.tier(ovr), level: A.level(ovr).label, trend: p.trend, injury: p.injury || '',
      bestPos: A.bestPosition(r), archetype: A.archetype(r).label,
      age: CFG.year - p.born, yearsInLeague: 0, phase: 'nba',
      stats: p.stats
    };
  }

  /* boosters stuck on games; Stogsdill starts with a gold one on week 9 */
  function placedFor(id, state) {
    if (state.users[id]) { return state.users[id].placed; }
    return id === 'stogsdill' ? { 9: 'gold' } : {};
  }

  function find(id) {
    return S.players.filter(function (p) { return p.id === id; })[0];
  }

  /* sponsor offers: three a season, sized to the player when they're made */
  function offersFor(u, p, state) {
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
    var ftm = Math.min(pts - 3 * tpm, Math.round(pts * (0.12 + rnd() * 0.12)));
    var fgm2 = Math.max(0, Math.floor((pts - 3 * tpm - ftm) / 2));
    ftm = pts - 3 * tpm - 2 * fgm2;
    var fgm = fgm2 + tpm;
    var fga = Math.max(fgm, Math.round(fgm / (s.fg / 100) + rnd() * 2 - 1));
    var oreb = Math.round(reb * (0.15 + rnd() * 0.2));
    return { min: minutes, pts: pts, fgm: fgm, fga: fga, tpm: tpm, ftm: ftm, fta: ftm + Math.round(rnd() * 2),
      oreb: oreb, dreb: reb - oreb, ast: ast, stl: Math.round(rnd() * s.stl * 2), blk: Math.round(rnd() * s.blk * 2),
      tov: Math.round(rnd() * 4), pf: 1 + Math.round(rnd() * 3) };
  }

  function ok(value) { return Promise.resolve(value); }
  function fail(message) { return Promise.reject(new Error(message)); }
  function log(u, tag, label, note, tone) {
    u.log.unshift({ tag: tag, label: label, note: note || '', tone: tone || '', at: Date.now() });
    u.log = u.log.slice(0, 40);
  }

  /* ===================================================================== */

  var data = {
    boosters: BOOSTERS,
    packs: PACKS,
    trainingGain: X.TRAINING_GAIN,

    /* Neon: GET /seasons?is_current=eq.true */
    season: function () {
      return ok({ label: CFG.season, phase: CFG.seasonLabel, week: CFG.week });
    },

    /* Neon: GET /players?select=*,player_ratings(*) */
    listPlayers: function () {
      var state = load();
      return ok(S.players.map(function (p) { return summary(p, state); }));
    },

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
      out.boostersPlaced = Object.keys(placedFor(id, state)).length;
      /* Neon: contracts?player_id=eq.<id>&order=signed_at.desc&limit=1 */
      out.contract = null;
      /* Neon: sponsor_deals?player_id=eq.<id>&active=is.true */
      out.deals = ((state.users[id] || {}).deals || []).slice();
      return ok(out);
    },

    _schedule: function (p, state) {
      var rnd = seed('games:' + p.id);
      var placed = placedFor(p.id, state);
      return S.opponents.map(function (opp, i) {
        var week = i + 1;
        var played = week < CFG.week;
        var g = { week: week, opp: opp, home: i % 2 === 0, played: played, booster: placed[week] || '' };
        if (played) {
          var us = 92 + Math.floor(rnd() * 30);
          var them = 92 + Math.floor(rnd() * 30);
          if (us === them) { us += 2; }
          g.result = us > them ? 'W' : 'L';
          g.score = us + '–' + them;
          g.pts = Math.max(0, Math.round(p.stats.pts + (rnd() * 14 - 7)));
          g.reb = Math.max(0, Math.round(p.stats.reb + (rnd() * 4 - 2)));
          g.ast = Math.max(0, Math.round(p.stats.ast + (rnd() * 4 - 2)));
          g.box = boxScore(p, rnd, g.pts, g.reb, g.ast);
          if (p.injury && week >= CFG.week - 1) { g.result = '—'; g.score = 'DNP'; g.pts = g.reb = g.ast = 0; g.box = { min: 0 }; }
          /* graded against the overall at the time (the sample's base) */
          g.pay = X.gamePay({ phase: 'nba', ovr: p.base, minutes: g.box.min, box: g.box });
        }
        return g;
      });
    },

    /* Neon: GET /standings?season=eq.<season>&order=conference,rank */
    listStandings: function () {
      var league = EGE.league.sample(CFG.year, S.games);
      /* two teams in one city (the Lakers and Clippers): "LA Lakers" */
      function label(t) {
        var shared = league.filter(function (o) { return o.city === t.city; }).length > 1;
        return shared ? t.city.replace('Los Angeles', 'LA') + ' ' + t.name : t.city;
      }
      function rows(conf) {
        var list = league.filter(function (t) { return t.conf === conf; })
          .sort(function (a, b) { return b.w - a.w || (a.city < b.city ? -1 : 1); });
        var leader = list[0];
        return list.map(function (t, i) {
          return { rank: i + 1, id: t.id, team: label(t), full: t.full, abbr: t.abbr, w: t.w, l: t.l, mode: t.mode,
            pct: (t.w / (t.w + t.l)).toFixed(3).replace(/^0/, ''),
            gb: i === 0 ? '—' : (((leader.w - t.w) + (t.l - leader.l)) / 2).toFixed(1) };
        });
      }
      /* eight a conference made the playoffs until the play-in (2020-21) */
      return ok({ east: rows('East'), west: rows('West'), playoffLine: CFG.year >= 2020 ? 6 : 8, playInLine: CFG.year >= 2020 ? 10 : 0 });
    },

    /* Neon: GET /teams?season=eq.<season> (the sim saves every team's mode,
       its reason and its top needs each offseason, so pages never run the
       front-office AI themselves) */
    listTeams: function () {
      var M = EGE.management;
      var league = EGE.league.sample(CFG.year, S.games);
      return ok(league.map(function (t) {
        return { id: t.id, full: t.full, city: t.city, abbr: t.abbr, conf: t.conf, w: t.w, l: t.l, mode: t.mode,
          why: t.modeWhy.text, wins: Math.round(t.wins), coreAge: t.modeWhy.coreAge, needs: M.needs(t).slice(0, 3) };
      }));
    },

    /* Neon: GET /teams?id=eq.<id>&season=eq.<season>&select=*,players(*)
       Resolves to { team, league }: league is every team, for trade targets */
    getTeam: function (id) {
      var league = EGE.league.sample(CFG.year, S.games);
      var team = league.filter(function (t) { return t.id === id; })[0];
      return team ? ok({ team: team, league: league }) : fail('No team ' + id);
    },

    /* Neon: GET /games?week=eq.<week>&player_id=not.is.null */
    listScores: function () {
      var state = load();
      return ok(S.scores.map(function (s) {
        var p = summary(find(s.player), state);
        return { player: p, result: s.result, score: s.score, line: s.line };
      }));
    },

    /* Neon: GET /news?order=created_at.desc&limit=8 */
    ticker: function () { return ok(S.ticker.slice()); },

    /* Neon: GET /notifications?or=(user_id.is.null,user_id.eq.<me>)&order=created_at.desc */
    listNotifications: function (userId) {
      var state = load();
      var read = userId ? user(state, userId).read : (state.guestRead || []);
      var list = (userId ? S.notifications.mine.concat(S.notifications.league) : S.notifications.league)
        .map(function (n) { return Object.assign({}, n, { unread: read.indexOf(n.id) === -1 }); });
      return ok(list);
    },

    /* Neon: POST /rpc/mark_notifications_read */
    markNotificationsRead: function (userId) {
      var state = load();
      var all = S.notifications.league.concat(userId ? S.notifications.mine : []).map(function (n) { return n.id; });
      if (userId) { user(state, userId).read = all; } else { state.guestRead = all; }
      save(state);
      return ok(true);
    },

    /* Neon: GET /wallets?user_id=eq.<me> */
    getWallet: function (userId) {
      var state = load();
      var u = user(state, userId);
      save(state);
      return ok({ xp: u.xp, cash: u.cash });
    },

    /* Neon: GET /inventory?user_id=eq.<me> */
    getInventory: function (userId) {
      var state = load();
      var u = user(state, userId);
      save(state);
      return ok({ boosters: Object.assign({}, u.boosters), log: u.log.slice(), training: u.training,
        trainingPrice: X.trainingCost(u.training) });
    },

    /* Neon: POST /rpc/buy_rating { attribute, steps } -> checks XP server-side */
    buyRating: function (userId, key, steps) {
      var state = load();
      var u = user(state, userId);
      var p = find(userId);
      var attr = A.list.filter(function (a) { return a.key === key; })[0];
      if (!attr) { return fail('Unknown rating'); }
      if (attr.trainingOnly) { return fail(attr.label + ' only goes up through training.'); }
      var before = ratingsFor(p, state);
      var cost = X.costFor(before[key], steps);
      if (!isFinite(cost)) { return fail(attr.label + ' is maxed out.'); }
      if (cost > u.xp) { return fail('Not enough XP. That costs ' + X.fmtXp(cost) + '.'); }
      var ovrBefore = A.overall(before);
      u.xp -= cost;
      u.bumps[key] = (u.bumps[key] || 0) + steps;
      log(u, 'points', attr.label + ' +' + steps, X.fmtXp(cost));
      save(state);
      var after = ratingsFor(p, state);
      return ok({ cost: cost, rating: after[key], ovrBefore: ovrBefore, ovr: A.overall(after), xp: u.xp });
    },

    /* Neon: POST /rpc/buy_booster { kind } -> boosters are the one thing
       outside attributes that XP buys (Sam, 2026-12-15) */
    buyBooster: function (userId, kind) {
      var state = load();
      var u = user(state, userId);
      var b = BOOSTERS[kind];
      if (!b) { return fail('Unknown booster'); }
      if (b.price > u.xp) { return fail('Not enough XP. That costs ' + X.fmtXp(b.price) + '.'); }
      u.xp -= b.price;
      u.boosters[kind] = (u.boosters[kind] || 0) + 1;
      log(u, 'booster', b.name + ' (' + b.mult + ')', X.fmtXp(b.price));
      save(state);
      return ok({ xp: u.xp, count: u.boosters[kind] });
    },

    /* Neon: POST /rpc/train { attribute } -> the roll must happen in Postgres
       SAMPLE RULES: +3 to one Athletics rating, price doubles each time, then a
       d12: 1 = overtrained (-3 back off the same rating), 2-3 = sore (-1 to a
       random rating), 4-12 = clean. */
    train: function (userId, key) {
      var state = load();
      var u = user(state, userId);
      var p = find(userId);
      var attr = A.list.filter(function (a) { return a.key === key; })[0];
      if (!attr || !attr.trainingOnly) { return fail('Training works on Athletics ratings only.'); }
      var price = X.trainingCost(u.training);
      if (price > u.xp) { return fail('Not enough XP. Training costs ' + X.fmtXp(price) + '.'); }
      var ovrBefore = A.overall(ratingsFor(p, state));
      u.xp -= price;
      u.training += 1;
      u.bumps[key] = (u.bumps[key] || 0) + X.TRAINING_GAIN;
      var roll = 1 + Math.floor(Math.random() * 12);
      var downside = '';
      if (roll === 1) {
        u.bumps[key] -= 3;
        downside = 'Overtrained: ' + attr.label + ' −3';
      } else if (roll <= 3) {
        var pick = A.list[Math.floor(Math.random() * A.list.length)];
        u.bumps[pick.key] = (u.bumps[pick.key] || 0) - 1;
        downside = 'Sore: ' + pick.label + ' −1';
      }
      log(u, 'training', attr.label + ' +' + X.TRAINING_GAIN + ' · rolled ' + roll, downside || 'Clean roll', downside ? 'bad' : 'good');
      save(state);
      return ok({ roll: roll, downside: downside, price: price, xp: u.xp,
        ovrBefore: ovrBefore, ovr: A.overall(ratingsFor(p, state)), nextPrice: X.trainingCost(u.training) });
    },

    /* Neon: POST /rpc/place_booster { week, kind } -> only on unplayed games */
    placeBooster: function (userId, week, kind) {
      var state = load();
      var u = user(state, userId);
      if (week < CFG.week) { return fail('That game is already played.'); }
      if (u.placed[week]) { return fail('That game already has a booster.'); }
      if (Object.keys(u.placed).length >= CFG.boosterLimit) { return fail('You can place ' + CFG.boosterLimit + ' boosters a season.'); }
      if (!u.boosters[kind]) { return fail('You have no ' + BOOSTERS[kind].name + 's.'); }
      u.boosters[kind] -= 1;
      u.placed[week] = kind;
      save(state);
      return ok(true);
    },

    /* Neon: POST /rpc/peel_booster { week } */
    peelBooster: function (userId, week) {
      var state = load();
      var u = user(state, userId);
      var kind = u.placed[week];
      if (!kind) { return fail('No booster there.'); }
      if (week < CFG.week) { return fail('Played games keep their booster.'); }
      delete u.placed[week];
      u.boosters[kind] = (u.boosters[kind] || 0) + 1;
      save(state);
      return ok(true);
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
    },

    /* Neon: GET /sponsor_offers?player_id=eq.<me> and /sponsor_deals?player_id=eq.<me>
       Offers are made once a season, sized to the player's ratings then. */
    getSponsors: function (userId) {
      var state = load();
      var u = user(state, userId);
      var offers = offersFor(u, find(userId), state);
      save(state);
      return ok({ offers: offers.slice(), deals: u.deals.slice(), max: X.MAX_DEALS });
    },

    /* Neon: POST /rpc/sign_sponsor { offer_id } -> pays the signing bonus */
    signSponsor: function (userId, sponsorId) {
      var state = load();
      var u = user(state, userId);
      var offers = offersFor(u, find(userId), state);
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
    },

    /* Neon: POST /rpc/decline_sponsor { offer_id } */
    declineSponsor: function (userId, sponsorId) {
      var state = load();
      var u = user(state, userId);
      u.offers = offersFor(u, find(userId), state).filter(function (o) { return o.sponsorId !== sponsorId; });
      save(state);
      return ok(true);
    },

    resetDemo: function () {
      try { window.localStorage.removeItem(STORE_KEY); } catch (e) { /* nothing saved */ }
      return ok(true);
    }
  };

  EGE.data = data;
}());
