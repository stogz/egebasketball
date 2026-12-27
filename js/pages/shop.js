/* ==========================================================================
   EGE in the NBA: the Shop. Everything here costs XP: rating points,
   boosters and offseason training. Prices come from js/economy.js. Every
   purchase goes through EGE.data, which (later) calls a Postgres function
   that checks your balance on the server.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var A = EGE.attributes;
  var X = EGE.economy;
  var IMPORTANCE = ['DOESN\'T COUNT', 'MINOR', 'RELEVANT', 'CORE'];
  var $ = function (id) { return document.getElementById(id); };
  var TIER_FLOORS = [[75, 'bronze'], [80, 'silver'], [85, 'gold'], [90, 'diamond'], [95, 'pink'], [99, 'galaxy']];

  EGE.view('shop', { title: 'Shop', tab: 'shop', mount: function (ctx, arg, signal) {
    if (!ctx.me) { ui.loginWall($('shop'), 'the shop'); return; }
    var me = ctx.me;
    var player = null;

    /* --- tabs ---------------------------------------------------------- */
    var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab-95'));
    function openTab(tab) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', String(on));
        $(t.getAttribute('aria-controls')).hidden = !on;
      });
    }
    tabs.forEach(function (t) {
      t.addEventListener('click', function () {
        openTab(t);
        var part = t.id === 't-ratings' ? '' : '/' + t.id.slice(2);
        history.replaceState(null, '', '#shop' + part);
      });
    });
    if (arg === 'boosters') { openTab($('t-boosters')); }
    if (arg === 'training') { openTab($('t-training')); }

    /* a skill's price for your height (js/economy.js, builds) */
    function factor(a) { return X.skillFactor(a.key, player.inches); }
    function nextPoint(a) { return X.pointCost(player.ratings[a.key], factor(a)); }

    $('price-line').textContent = [50, 70, 80, 90, 95].map(function (n) { return X.fmtXp(X.pointCost(n)) + ' at ' + n; }).join(', ');

    /* --- group and sort menus ------------------------------------------ */
    $('group').innerHTML = '<option value="all">All groups</option>' + A.groups.map(function (g) {
      return '<option value="' + g.key + '">' + g.label + (g.trainingOnly ? ' (training)' : '') + '</option>';
    }).join('');
    $('group').addEventListener('change', drawRatings);
    $('sort').addEventListener('change', drawRatings);

    function drawSide() {
      $('me-tier').innerHTML = ui.tier(player.ovr, 'lg');
      $('me-name').textContent = player.name.toUpperCase();
      $('me-name').href = '#' + me;
      var next = TIER_FLOORS.filter(function (t) { return t[0] > player.ovr; })[0];
      if (next) {
        var prev = TIER_FLOORS.filter(function (t) { return t[0] <= player.ovr; }).pop();
        var from = prev ? prev[0] : 60;
        $('next-label').textContent = 'Next tier · ' + next[1];
        $('next-bar').style.width = Math.max(4, Math.round((player.ovr - from) / (next[0] - from) * 100)) + '%';
        $('next-note').textContent = (next[0] - player.ovr) + ' overall to go (' + next[0] + ').';
      } else {
        $('next-label').textContent = 'Top tier';
        $('next-bar').style.width = '100%';
        $('next-note').textContent = 'Galaxy. Nothing left to reach.';
      }
      return data.getWallet(me).then(function (w) {
        $('me-xp').textContent = X.fmtXp(w.xp);
        $('me-cash').textContent = X.fmtCash(w.cash);
      });
    }

    function drawRatings() {
      var group = $('group').value;
      var sort = $('sort').value;
      var list = A.list.filter(function (a) { return group === 'all' || a.group === group; });
      var r = player.ratings;
      var pos = player.bestPos;
      if (sort === 'low') { list = list.slice().sort(function (a, b) { return r[a.key] - r[b.key]; }); }
      if (sort === 'high') { list = list.slice().sort(function (a, b) { return r[b.key] - r[a.key]; }); }
      if (sort === 'cheap') {
        list = list.filter(function (a) { return !a.trainingOnly; })
          .sort(function (a, b) { return nextPoint(a) - nextPoint(b); });
      }
      /* what moves the overall: core skills first, cheapest first within each */
      if (sort === 'counts') {
        list = list.filter(function (a) { return !a.trainingOnly; }).sort(function (a, b) {
          return (b.weight[pos] - a.weight[pos]) || (nextPoint(a) - nextPoint(b));
        });
      }
      var groupLabel = {};
      A.groups.forEach(function (g) { groupLabel[g.key] = g.label; });
      $('rating-rows').innerHTML = list.map(function (a) {
        var buy = a.trainingOnly
          ? '<span class="rating-row__lock">TRAINING ONLY</span>'
          : '<span class="buy-row">' + [1, 2, 4].map(function (n) {
            var cost = X.costFor(r[a.key], n, factor(a));
            return '<button class="btn-95 buy-mini" type="button" data-buy="' + a.key + '" data-n="' + n + '"' +
              (isFinite(cost) ? '' : ' disabled') + ' aria-label="' + (isFinite(cost) ? 'Buy ' + n + ' ' + a.label + ' for ' + X.fmtXp(cost) : a.label + ' can\'t go that high') + '">+' + n +
              '<small>' + (isFinite(cost) ? X.fmtXp(cost) : '—') + '</small></button>';
          }).join('') + '</span>';
        return '<div class="rating-row"><span class="rating-row__name">' + a.label +
          '<span class="rating-row__group">' + groupLabel[a.group] + ' · <span class="imp imp--' + a.weight[pos] + '">' +
          IMPORTANCE[a.weight[pos]] + ' at ' + pos + '</span>' + ui.buildTag(a.trainingOnly ? 1 : factor(a), player.height) + '</span></span>' +
          '<span class="rating-bar" aria-hidden="true"><span style="width:' + r[a.key] + '%"></span></span>' +
          '<span class="rating-row__num">' + r[a.key] + '</span>' + buy + '</div>';
      }).join('');
    }

    $('rating-rows').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-buy]');
      if (!btn) { return; }
      btn.disabled = true;
      data.buyRating(me, btn.getAttribute('data-buy'), Number(btn.getAttribute('data-n'))).then(function (res) {
        return reload().then(function () {
          var before = A.tier(res.ovrBefore);
          var after = A.tier(res.ovr);
          if (after !== before) {
            ui.toast('TIER_UP.EXE', 'Overall ' + res.ovrBefore + ' → <b>' + res.ovr + '</b>. You reached <b>' + after.toUpperCase() + '</b> tier!', 'league');
          } else if (res.ovr !== res.ovrBefore) {
            ui.toast('SHOP.EXE', 'Overall ' + res.ovrBefore + ' → <b>' + res.ovr + '</b>. Spent ' + X.fmtXp(res.cost) + '.', 'xp');
          }
        });
      }, function (err) {
        btn.disabled = false;
        ui.toast('SHOP.EXE', ui.esc(err.message), 'xp');
      });
    });

    /* --- boosters -------------------------------------------------------- */
    function drawBoosterCards() {
      $('booster-cards').innerHTML = ['holo', 'gold', 'silver'].map(function (k) {
        var b = data.boosters[k];
        return '<div class="card-95 card-95--row"><span class="sticker sticker--lg sticker--' + k + '">' + b.mult + '</span>' +
          '<span class="stack" style="gap:6px;flex:1"><span class="card-95__name">' + b.name + '</span>' +
          '<span class="card-95__gain">' + b.promise + '.</span>' +
          '<button class="btn-95" type="button" data-booster="' + k + '">Buy · ' + X.fmtXp(b.price) + '</button></span></div>';
      }).join('');
    }
    $('booster-cards').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-booster]');
      if (!btn) { return; }
      data.buyBooster(me, btn.getAttribute('data-booster')).then(function (res) {
        reload();
        ui.toast('SHOP.EXE', 'Booster added. You have ' + res.count + ' of those now. Stick it on a game from your <a href="#' + me + '">player page</a>.', 'booster');
      }, function (err) { ui.toast('SHOP.EXE', ui.esc(err.message), 'xp'); });
    });

    /* --- training -------------------------------------------------------- */
    var athletics = A.list.filter(function (a) { return a.trainingOnly; });
    $('train-title').innerHTML = EGE.icon('training') + 'Offseason training';
    $('train-gain').textContent = '+' + data.trainingGain + ' to one Athletics rating. The price doubles every time.';
    function drawTraining(inv) {
      var keep = $('train-pick').value;
      $('train-pick').innerHTML = athletics.map(function (a) {
        return '<option value="' + a.key + '">' + a.label + ' (' + player.ratings[a.key] + ')</option>';
      }).join('');
      if (keep) { $('train-pick').value = keep; }
      $('train-go').textContent = 'Train · ' + X.fmtXp(inv.trainingPrice);
    }
    $('train-go').addEventListener('click', function () {
      var btn = this;
      btn.disabled = true;
      var face = $('d12-face');
      $('d12').hidden = false;
      face.className = 'd12__face d12__face--rolling';
      face.textContent = '?';
      $('d12-text').textContent = 'Rolling…';
      data.train(me, $('train-pick').value).then(function (res) {
        setTimeout(function () {       /* let the choppy shake play first */
          face.className = 'd12__face' + (res.downside ? ' d12__face--bad' : '');
          face.textContent = res.roll;
          $('d12-text').textContent = (res.downside || 'Clean roll. No downside.') + ' Overall ' + res.ovrBefore + ' → ' + res.ovr + '.';
          btn.disabled = false;
          reload();
        }, 900);
      }, function (err) {
        btn.disabled = false;
        $('d12').hidden = true;
        ui.toast('TRAINING.EXE', ui.esc(err.message), 'training');
      });
    });

    /* --- inventory ------------------------------------------------------- */
    function drawInventory(inv) {
      $('inv-boosters').innerHTML = ['holo', 'gold', 'silver'].map(function (k) {
        return '<span class="stack" style="align-items:center;gap:6px"><span class="sticker sticker--md sticker--' + k + '">' +
          data.boosters[k].mult + '</span><span class="count-chip">× ' + (inv.boosters[k] || 0) + '</span></span>';
      }).join('');
      var tiers = EGE.streaks.order;
      $('inv-streaks').innerHTML = tiers.map(function (t) {
        var n = (inv.streaks || []).filter(function (s) { return s.tier === t; }).length;
        return '<span class="stack" style="align-items:center;gap:6px">' + ui.flame(t, 36) + '<span class="count-chip">' + EGE.streaks.tiers[t].label.toUpperCase() + ' × ' + n + '</span></span>';
      }).join('');
      $('inv-log').innerHTML = inv.log.length ? inv.log.map(function (l) {
        return '<div class="inventory__row"><span class="inventory__tag inventory__tag--' + l.tag + '">' + l.tag.toUpperCase() + '</span>' +
          '<span class="inventory__label">' + ui.esc(l.label) + '</span>' +
          '<span class="inventory__note' + (l.tone ? ' inventory__note--' + l.tone : '') + '">' + ui.esc(l.note) + '</span></div>';
      }).join('') : '<div class="inventory__row"><span class="inventory__label">Nothing bought yet this season.</span></div>';
    }

    function reload() {
      return Promise.all([data.getPlayer(me), data.getInventory(me)]).then(function (res) {
        player = res[0];
        drawSide();
        drawRatings();
        drawTraining(res[1]);
        drawInventory(res[1]);
        EGE.shell.refreshWallet(me);
      });
    }

    drawBoosterCards();
    reload();
  } });
}());
