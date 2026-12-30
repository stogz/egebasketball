/* ==========================================================================
   EGE '99: Player Dashboard, Progression. #me/progression
   What XP buys, laid out like EGE Football's shop: how far you are from
   your next overall, boosters, and points in your ratings, one, two or four
   at a time. Each group of skills is a widget in its own colour.
   Athletics isn't for sale: it only goes up through training.

   Prices are js/economy.js's (a skill costs more or less by your height),
   and every purchase goes through EGE.data, which checks what you have.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var data = EGE.data;
  var A = EGE.attributes;
  var X = EGE.economy;

  /* the seven groups (js/attributes.js), each with a colour and an icon of
     its own. Two columns on a computer; a phone goes down one, then the other */
  var COLUMNS = [
    [['shooting', 'orange', 'shooting'], ['range', 'yellow', 'range'], ['defense', 'blue', 'defense'], ['rebounding', 'cyan', 'rebounding']],
    [['finishing', 'pink', 'finishing'], ['iq', 'purple', 'iq'], ['athletics', 'red', 'training']]
  ];
  var GROUP = {};
  A.groups.forEach(function (g) { GROUP[g.key] = g; });
  var BOOSTERS = [['holo', 'pink'], ['gold', 'yellow'], ['silver', 'blue']];

  function groupWidget(c) {
    return '<section class="widget" data-widget="shop-' + c[0] + '" data-icon="' + c[2] + '" data-color="' + c[1] + '" data-title="' + GROUP[c[0]].label + '">' +
      '<p class="say" data-say role="status"></p><ul class="skills" data-group="' + c[0] + '"></ul></section>';
  }
  function buy(what, big, price, xp, label) {
    var can = isFinite(price);
    return '<button class="buy" type="button" ' + what + (can && price <= xp ? '' : ' disabled') + ' aria-label="' + label + (can ? ', ' + X.fmtXp(price) : ', maxed out') + '">' +
      '<b>' + big + '</b> <span>' + (can ? X.fmtXp(price) : 'Maxed') + '</span></button>';
  }

  /* how many points in it make you one better overall. A skill you're bad at
     counts for little until it's among your best, so each number of points is worked out */
  function worth(p, a, pos, o) {
    var left = A.max - p.ratings[a.key];
    if (!left) { return 'Maxed out'; }
    var most = X.pointGain(p.ratings, a.key, left);
    if (most < 0.05) { return 'Doesn\'t count at ' + pos; }
    /* still at the lowest overall there is: what a point does for the bar at the top */
    if (o.ovr === A.min) { return 'Each point: ' + (100 * o.share * X.pointGain(p.ratings, a.key, 1)).toFixed(1) + '% of the way to ' + o.next; }
    if (most < 1) { return '+' + most.toFixed(1) + ' OVR if you max it'; }
    var low = 1, high = left;
    while (low < high) {
      var n = Math.floor((low + high) / 2);
      if (X.pointGain(p.ratings, a.key, n) >= 1) { high = n; } else { low = n + 1; }
    }
    return low + (low === 1 ? ' point' : ' points') + ' for +1 OVR';
  }

  /* one rating: what it's at, what it does for you, and what more costs */
  function skill(a, p, pos, xp, train, o) {
    var n = p.ratings[a.key];
    var factor = X.skillFactor(a.key, p.inches);
    return '<li class="skill"><span class="skill__name" title="' + EGE.ui.esc(a.about) + '">' + a.label + '<span class="rows__sub">' + worth(p, a, pos, o) + '</span></span>' +
      '<span class="skill__num">' + n + '</span><span class="meter" aria-hidden="true"><span style="width:' + n + '%"></span></span><span class="skill__buy">' +
      (a.trainingOnly ? buy('data-train="' + a.key + '"', 'Train +' + X.TRAINING_GAIN, train, xp, 'Train ' + a.label)
        : [1, 2, 4].map(function (k) { return buy('data-buy="' + a.key + '" data-n="' + k + '"', '+' + k, X.costFor(n, k, factor), xp, a.label + ' plus ' + k); }).join('')) +
      '</span></li>';
  }

  function overall(o, xp) {
    var pct = Math.floor(o.progress * 100);
    return '<div class="next"><p class="next__ovr"><span>OVR</span>' + o.ovr + '</p>' +
      '<div class="next__bar"><span class="meter meter--big" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="Progress to your next overall"><span style="width:' + pct + '%"></span></span>' +
      '<p>' + (o.next === null ? 'Maxed out' : pct + '%<span>' + (o.xp === null ? '' : X.fmtXp(o.xp) + ' to ' + o.next) + '</span>') + '</p></div>' +
      (o.next === null ? '' : '<p class="next__ovr next__ovr--next"><span>Next</span>' + o.next + '</p>') + '</div>' +
      '<p class="balance">You have <b>' + X.fmtXp(xp) + '</b> to spend.</p>';
  }

  function boosters(owned, xp) {
    return BOOSTERS.map(function (b) {
      var it = data.boosters[b[0]];
      return '<li data-color="' + b[1] + '"><b class="boost__x">' + it.mult + '</b><span class="boost__what">' + it.promise + '</span>' +
        '<span class="dim">' + (owned[b[0]] || 0) + ' owned</span>' + buy('data-boost="' + b[0] + '"', 'Buy', it.price, xp, it.mult + ' booster') + '</li>';
    }).join('');
  }

  EGE.dashboard.progression = function (box, me, signal) {
    box.innerHTML = '<div class="pair">' +
      '<section class="widget" data-widget="shop-overall" data-icon="xp" data-title="Your overall"><div data-overall></div></section>' +
      '<section class="widget" data-widget="shop-boosters" data-icon="booster" data-title="Boosters"><p class="say" data-say role="status"></p><ul class="boosts" data-boosters></ul>' +
      '<p class="note">Stick one on a game to come, on your Stats tab. ' + EGE.config.boosterLimit + ' a season at most.</p></section></div>' +
      '<div class="pair">' + COLUMNS.map(function (list) { return '<div class="stack">' + list.map(groupWidget).join('') + '</div>'; }).join('') + '</div>';
    box.querySelector('[data-group="athletics"]').insertAdjacentHTML('beforebegin', '<p class="note">Not for sale: train it. The price doubles every time, and a 12-sided die is rolled: ' +
      'on a 1 you lose the points again, on a 2 or 3 one of your other ratings drops by 1.</p>');
    EGE.widgets.build(box);

    function draw() {
      return Promise.all([data.getPlayer(me), data.getInventory(me), data.getWallet(me)]).then(function (r) {
        if (signal.aborted) { return; }
        var p = r[0], xp = r[2].xp;
        var pos = A.bestPosition(p.ratings);
        var o = X.nextOverall(p.ratings, p.inches);
        /* the button you just pressed keeps the keyboard's focus */
        var at = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null;
        box.querySelector('[data-overall]').innerHTML = overall(o, xp);
        box.querySelector('[data-boosters]').innerHTML = boosters(r[1].boosters, xp);
        box.querySelectorAll('[data-group]').forEach(function (ul) {
          ul.innerHTML = GROUP[ul.getAttribute('data-group')].items.map(function (a) { return skill(a, p, pos, xp, r[1].trainingPrice, o); }).join('');
        });
        var again = at && Array.prototype.filter.call(box.querySelectorAll('.buy'), function (b) { return b.getAttribute('aria-label').split(',')[0] === at.split(',')[0]; })[0];
        if (again) { again.focus({ preventScroll: true }); }
      });
    }

    /* buy it, one thing at a time, then say what happened in the same widget */
    var busy = false;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('.buy');
      if (!b || busy) { return; }
      busy = true;
      var say = b.closest('.widget').querySelector('[data-say]');
      var label = function (key) { return A.byKey[key].label; };
      var ovr = function (r) { return r.ovr === r.ovrBefore ? '' : ' Your overall went from ' + r.ovrBefore + ' to ' + r.ovr + '.'; };
      var key = b.getAttribute('data-buy'), train = b.getAttribute('data-train'), kind = b.getAttribute('data-boost');
      (key ? data.buyRating(me, key, Number(b.getAttribute('data-n'))).then(function (r) { return label(key) + ' is ' + r.rating + ' now, for ' + X.fmtXp(r.cost) + '.' + ovr(r); })
        : train ? data.train(me, train).then(function (r) { return label(train) + ' +' + X.TRAINING_GAIN + ', and you rolled a ' + r.roll + '. ' + (r.downside ? r.downside + '.' : 'Nothing lost.') + ovr(r); })
          : data.buyBooster(me, kind).then(function (r) { return 'You have ' + r.count + ' of the ' + data.boosters[kind].mult + ' now.'; })
      ).then(null, function (err) { return err.message; }).then(function (text) {
        return draw().then(function () { say.textContent = text; });
      }).finally(function () { busy = false; });
    });

    draw();
  };
}());
