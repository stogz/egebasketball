/* ==========================================================================
   EGE in the NBA: the data layer
   Every page reads and writes through EGE.data, and every call returns a
   Promise, so swapping the stubs for Neon later doesn't touch the pages.

   RIGHT NOW (EGE.config.demo): sample data from js/sample-data.js, with your
   purchases, boosters and cards kept in this browser (localStorage
   `ege.demo.v1`). "Reset sample data" in the footer clears them.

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
  var S = EGE.sample;
  var CFG = EGE.config;

  var STORE_KEY = 'ege.demo.v1';

  var BOOSTERS = {
    holo:   { kind: 'holo', mult: '2.5x', name: 'Holo booster', price: 60 },
    gold:   { kind: 'gold', mult: '2.0x', name: 'Gold booster', price: 35 },
    silver: { kind: 'silver', mult: '1.5x', name: 'Silver booster', price: 20 }
  };
  var TRAINING_BASE = 40;      /* doubles every time you train this season */
  var TRAINING_GAIN = 3;

  var PACKS = {
    standard: { id: 'standard', name: 'Standard pack', price: 2, cards: 3, odds: { basic: 46, bronze: 30, silver: 15, gold: 6, diamond: 2, pink: 0.8, galaxy: 0.2 } },
    premium:  { id: 'premium', name: 'Premium pack', price: 5, cards: 3, odds: { basic: 10, bronze: 30, silver: 30, gold: 18, diamond: 8, pink: 3, galaxy: 1 } }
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
        credits: S.startCredits, diamonds: S.startDiamonds,
        bumps: {}, boosters: { holo: 1, gold: 1, silver: 2 },
        placed: placedFor(id, state),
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
    trainingGain: TRAINING_GAIN,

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
          if (p.injury && week >= CFG.week - 1) { g.result = '—'; g.score = 'DNP'; g.pts = g.reb = g.ast = 0; }
        }
        return g;
      });
    },

    /* Neon: GET /standings?season=eq.<season>&order=conference,rank */
    listStandings: function () {
      function rows(list) {
        var leader = list[0];
        return list.map(function (t, i) {
          return { rank: i + 1, team: t[0], w: t[1], l: t[2], pct: (t[1] / (t[1] + t[2])).toFixed(3).replace(/^0/, ''),
            gb: i === 0 ? '—' : (((leader[1] - t[1]) + (t[2] - leader[2])) / 2).toFixed(1) };
        });
      }
      return ok({ east: rows(S.east), west: rows(S.west) });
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
      return ok({ credits: u.credits, diamonds: u.diamonds });
    },

    /* Neon: GET /inventory?user_id=eq.<me> */
    getInventory: function (userId) {
      var state = load();
      var u = user(state, userId);
      save(state);
      return ok({ boosters: Object.assign({}, u.boosters), log: u.log.slice(), training: u.training,
        trainingPrice: TRAINING_BASE * Math.pow(2, u.training) });
    },

    /* Neon: POST /rpc/buy_rating { attribute, steps } -> checks credits server-side */
    buyRating: function (userId, key, steps) {
      var state = load();
      var u = user(state, userId);
      var p = find(userId);
      var attr = A.list.filter(function (a) { return a.key === key; })[0];
      if (!attr) { return fail('Unknown rating'); }
      if (attr.trainingOnly) { return fail(attr.label + ' only goes up through training.'); }
      var before = ratingsFor(p, state);
      var cost = A.pointCost(before[key], steps);
      if (!isFinite(cost)) { return fail(attr.label + ' is maxed out.'); }
      if (cost > u.credits) { return fail('Not enough credits. That costs ¢' + cost + '.'); }
      var ovrBefore = A.overall(before);
      u.credits -= cost;
      u.bumps[key] = (u.bumps[key] || 0) + steps;
      log(u, 'points', attr.label + ' +' + steps, '¢' + cost);
      save(state);
      var after = ratingsFor(p, state);
      return ok({ cost: cost, rating: after[key], ovrBefore: ovrBefore, ovr: A.overall(after), credits: u.credits });
    },

    /* Neon: POST /rpc/buy_booster { kind } */
    buyBooster: function (userId, kind) {
      var state = load();
      var u = user(state, userId);
      var b = BOOSTERS[kind];
      if (!b) { return fail('Unknown booster'); }
      if (b.price > u.credits) { return fail('Not enough credits. That costs ¢' + b.price + '.'); }
      u.credits -= b.price;
      u.boosters[kind] = (u.boosters[kind] || 0) + 1;
      log(u, 'booster', b.name + ' (' + b.mult + ')', '¢' + b.price);
      save(state);
      return ok({ credits: u.credits, count: u.boosters[kind] });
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
      var price = TRAINING_BASE * Math.pow(2, u.training);
      if (price > u.credits) { return fail('Not enough credits. Training costs ¢' + price + '.'); }
      var ovrBefore = A.overall(ratingsFor(p, state));
      u.credits -= price;
      u.training += 1;
      u.bumps[key] = (u.bumps[key] || 0) + TRAINING_GAIN;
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
      log(u, 'training', attr.label + ' +' + TRAINING_GAIN + ' · rolled ' + roll, downside || 'Clean roll', downside ? 'bad' : 'good');
      save(state);
      return ok({ roll: roll, downside: downside, price: price, credits: u.credits,
        ovrBefore: ovrBefore, ovr: A.overall(ratingsFor(p, state)), nextPrice: price * 2 });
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
      if (pack.price > u.diamonds) { return fail('Not enough diamonds. That pack costs ' + pack.price + '.'); }
      u.diamonds -= pack.price;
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
      return ok({ cards: pulled, diamonds: u.diamonds });
    },

    resetDemo: function () {
      try { window.localStorage.removeItem(STORE_KEY); } catch (e) { /* nothing saved */ }
      return ok(true);
    }
  };

  EGE.data = data;
}());
