/* ==========================================================================
   EGE '99: Player Dashboard, Progression. #me/progression
   What XP buys, laid out like EGE Football's shop. Nothing is bought as you
   go: every + goes into a plan, every - takes it back out, and the page shows
   the build as it would be. "Lock in" buys the whole plan at once. The plan
   is kept in this browser until then. Boosters aren't in it: they're bought
   right there, one at a time, in two clicks (Buy, then Confirm).

   Each group of skills is a widget in its own colour. Athletics isn't for
   sale: it only goes up through training, and the die is rolled when you lock
   in. The XP you have is up in the header (EGE.shell.purse). At the bottom,
   "Shades of..." is who the planned build resembles (js/shades.js).

   Prices are js/economy.js's (a skill costs more or less by the height you'll be
   in the NBA).

   Somebody else's (look) is only what he's at and who he resembles: no plan,
   nothing to buy, no boosters, no XP and no progress to his next overall.

   The page must stay put under your thumb while you tap + and -. So a tap
   only changes what's different (patch), nothing over the skills may change
   height, and css/style.css keeps room for what comes and goes under them.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var data = EGE.data;
  var esc = EGE.ui.esc;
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

  /* --- the plan: { points: { rating: n }, training: { rating: sessions } } --- */

  function empty() { return { points: {}, training: {} }; }
  function kept(me) {
    try {
      var was = JSON.parse(window.localStorage.getItem('ege.plan.' + me)) || {};
      return { points: was.points || {}, training: was.training || {} };      /* (it had boosters in it once) */
    } catch (e) { return empty(); }
  }
  function keep(me, plan) {
    try { window.localStorage.setItem('ege.plan.' + me, JSON.stringify(plan)); } catch (e) { /* this visit only */ }
  }
  /* put n more in it, or take them out */
  function add(plan, kind, key, n) {
    var now = Math.max(0, (plan[kind][key] || 0) + n);
    if (now) { plan[kind][key] = now; } else { delete plan[kind][key]; }
  }
  /* the ratings with the plan in them (training as if every roll is clean) */
  function planned(plan, ratings) {
    var out = Object.assign({}, ratings);
    Object.keys(plan.points).forEach(function (k) { out[k] = Math.min(A.max, out[k] + plan.points[k]); });
    Object.keys(plan.training).forEach(function (k) { out[k] = Math.min(A.max, out[k] + X.TRAINING_GAIN * plan.training[k]); });
    return out;
  }

  /* make el's inside look like html, touching only what's different: what's
     there stays there. (Rebuilt from scratch on every tap, an iPhone lost its
     place on the page and scrolled.) */
  function patch(el, html) {
    var now = document.createElement(el.tagName);
    now.innerHTML = html;
    match(el, now);
  }
  function match(old, now) {
    var had = Array.from(old.childNodes), have = Array.from(now.childNodes);
    have.forEach(function (n, i) {
      var o = had[i];
      if (!o) { old.appendChild(n); return; }
      if (o.nodeName !== n.nodeName) { old.replaceChild(n, o); return; }
      if (n.nodeType !== 1) { if (o.data !== n.data) { o.data = n.data; } return; }
      Array.from(o.attributes).forEach(function (a) { if (!n.hasAttribute(a.name)) { o.removeAttribute(a.name); } });
      Array.from(n.attributes).forEach(function (a) { if (o.getAttribute(a.name) !== a.value) { o.setAttribute(a.name, a.value); } });
      match(o, n);
    });
    had.slice(have.length).forEach(function (o) { o.remove(); });
  }

  /* --- what it looks like ------------------------------------------------------- */

  function groupWidgets(look) {
    return '<div class="pair">' + COLUMNS.map(function (list) {
      return '<div class="stack">' + list.map(function (c) { return groupWidget(c, look); }).join('') + '</div>';
    }).join('') + '</div>';
  }
  var SHADES = '<section class="widget" data-widget="shop-shades" data-icon="players" data-color="purple" data-title="Shades of..."><div class="shades"><div class="shades__shot" data-shot></div><div class="shades__who"><div data-shades></div><p class="note" data-credit></p></div></div></section>';

  function groupWidget(c, look) {
    return '<section class="widget" data-widget="shop-' + c[0] + '" data-icon="' + c[2] + '" data-color="' + c[1] + '" data-title="' + GROUP[c[0]].label + '">' +
      '<ul class="skills' + (look ? ' skills--look' : '') + '" data-group="' + c[0] + '"></ul></section>';
  }
  /* kind, key and n: what it puts in the plan. left: the XP the plan leaves */
  function plus(kind, key, n, big, price, left, label) {
    var can = isFinite(price);
    return '<button class="buy" type="button" data-plan="' + kind + '" data-key="' + key + '" data-n="' + n + '"' + (can && price <= left ? '' : ' disabled') +
      ' aria-label="' + label + (can ? ', ' + X.fmtXp(price) : ', maxed out') + '"><b>' + big + '</b> <span>' + (can ? X.fmtXp(price) : 'Maxed') + '</span></button>';
  }
  function minus(plan, kind, key, label) {
    return '<button class="buy buy--back" type="button" data-plan="' + kind + '" data-key="' + key + '" data-n="-1"' + (plan[kind][key] ? '' : ' disabled') +
      ' aria-label="' + label + ' minus 1"><b>−</b></button>';
  }

  function nameOf(a) { return '<span class="skill__name" title="' + esc(a.about) + '">' + a.label + '</span>'; }
  /* one rating of somebody else's: what it's at */
  function skillToSee(a, n) {
    return '<li class="skill">' + nameOf(a) + '<span class="skill__num">' + n + '</span><span class="meter" aria-hidden="true"><span style="width:' + n + '%"></span></span></li>';
  }
  /* one of yours: what it's at, what it would be, and what more costs */
  function skill(a, s) {
    var was = s.p.ratings[a.key], now = s.ratings[a.key];
    var factor = X.skillFactor(a.key, s.p.nbaInches);
    var buttons = a.trainingOnly
      ? minus(s.plan, 'training', a.key, a.label) + plus('training', a.key, 1, 'Train +' + X.TRAINING_GAIN, now >= A.max ? Infinity : s.nextTraining, s.left, 'Train ' + a.label)
      : minus(s.plan, 'points', a.key, a.label) + [1, 2, 4].map(function (n) { return plus('points', a.key, n, '+' + n, X.costFor(now, n, factor), s.left, a.label + ' plus ' + n); }).join('');
    return '<li class="skill' + (now > was ? ' is-planned' : '') + '">' + nameOf(a) +
      '<span class="skill__num">' + (now > was ? '<small>+' + (now - was) + '</small> ' : '') + now + '</span>' +
      '<span class="meter" aria-hidden="true"><span style="width:' + was + '%"></span><span class="meter__plan" style="width:' + (now - was) + '%"></span></span>' +
      '<span class="skill__buy">' + buttons + '</span></li>';
  }

  function overall(s) {
    var o = X.nextOverall(s.ratings);
    var pct = Math.floor(o.progress * 100);
    var more = o.ovr - A.overall(s.p.ratings);
    return '<div class="next"><p class="next__ovr"><span>OVR' + (more > 0 ? ' +' + more : '') + '</span>' + o.ovr + '</p>' +
      '<div class="next__bar"><span class="meter meter--big" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="Progress to your next overall"><span style="width:' + pct + '%"></span></span>' +
      '<p>' + (o.next === null ? 'Maxed out' : pct + '%') + '</p></div>' +
      (o.next === null ? '' : '<p class="next__ovr next__ovr--next"><span>Next</span>' + o.next + '</p>') + '</div>';
  }

  /* s.boost: the one you're buying, and how far along that is */
  var STEP = { sure: 'Confirm', busy: 'Confirm', done: 'Bought' };
  function boosters(s) {
    return BOOSTERS.map(function (b) {
      var it = data.boosters[b[0]], step = s.boost.kind === b[0] ? s.boost.step : '';
      var price = X.fmtXp(it.price);
      return '<li data-color="' + b[1] + '"><b class="boost__x">' + it.mult + '</b>' +
        '<button class="buy' + (step ? ' is-' + step : '') + '" type="button" data-boost="' + b[0] + '"' + (step || it.price <= s.left ? '' : ' disabled') +
        ' aria-label="' + (step === 'done' ? 'Bought a ' + it.mult + ' booster' : (step ? 'Confirm: ' : 'Buy ') + 'a ' + it.mult + ' booster, ' + price) + '">' +
        '<b>' + (STEP[step] || 'Buy') + '</b> <span>' + price + '</span></button></li>';
    }).join('');
  }

  function shades(list, mine) {
    if (!list.length) { return '<p class="empty">Nobody yet.' + (mine ? ' Put some XP into the skills you want to be known for and see who you start to look like.' : ' There\'s nothing to stand out in so far.') + '</p>'; }
    var top = list[0];
    return '<p class="shades__name">' + esc(top.name) + '</p><p>' + esc(top.about) + '</p>' +
      '<p>' + Math.round(top.alike * 100) + '% alike' + (top.both.length ? '. ' + (mine ? 'You' : 'They') + ' both stand out in: ' + top.both.join(', ') : '') + '</p>' +
      '<p class="dim">Next closest: ' + list.slice(1).map(function (m) { return esc(m.name); }).join(' and ') + '</p>';
  }

  /* the bar that follows you down the page while there's something in the plan */
  function bar(s, like) {
    var was = A.overall(s.p.ratings), now = A.overall(s.ratings);
    return '<p class="lock__what"><b>OVR ' + was + (now === was ? '' : ' to ' + now) + '</b> <span>' + X.fmtXp(s.cost) + ', ' + s.left.toLocaleString('en-US') + ' left</span>' +
      (like ? ' <span class="dim">Shades of ' + esc(like.name) + '</span>' : '') + '</p>' +
      '<button class="buy" type="button" data-clear><b>Clear</b></button><button class="btn" type="button" data-lock>Lock in</button>';
  }

  /* the Shades of... widget in box: fn(the closest players), as often as you like */
  function shadesIn(box, mine, signal) {
    var $ = function (name) { return box.querySelector('[data-' + name + ']'); };
    /* his picture (js/shots.js), once he's been on top for a moment */
    var shown = null, soon = 0;
    function picture(p) {
      if (shown === (p ? p.id : null)) { return; }
      shown = p ? p.id : null;
      $('shot').innerHTML = $('credit').innerHTML = '';
      $('shot').hidden = !p;
      window.clearTimeout(soon);
      if (!p) { return; }
      soon = window.setTimeout(function () {
        EGE.shots.of(p).then(function (shot) {
          if (signal.aborted || shown !== p.id) { return; }
          var img = new Image();
          img.alt = p.name;
          var next = function () {
            if (shot.src.length) { img.src = shot.src.shift(); } else if (shown === p.id) { $('shot').hidden = true; }
          };
          img.addEventListener('error', next);
          img.addEventListener('load', function () {
            if (shown !== p.id) { return; }
            $('shot').replaceChildren(img);
            if (shot.page && /thesportsdb/.test(img.src)) {
              $('credit').innerHTML = 'Picture: <a href="' + esc(shot.page) + '" target="_blank" rel="noopener">TheSportsDB</a>' +
                (shot.by ? '. ' + (shot.from ? '<a href="' + esc(shot.from) + '" target="_blank" rel="noopener">' + esc(shot.by) + '</a>' : esc(shot.by)) : '');
            }
          });
          next();
        });
      }, 400);
    }
    return function (list) { patch($('shades'), shades(list, mine)); picture(list[0]); };
  }

  function look(box, id, signal) {
    box.innerHTML = groupWidgets(true) + SHADES;
    EGE.widgets.build(box);
    var draw = shadesIn(box, false, signal);
    data.getPlayer(id).then(function (p) {
      if (signal.aborted) { return; }
      box.querySelectorAll('[data-group]').forEach(function (ul) {
        ul.innerHTML = GROUP[ul.getAttribute('data-group')].items.map(function (a) { return skillToSee(a, p.ratings[a.key]); }).join('');
      });
      return data.listNba().then(function (players) {
        if (!signal.aborted) { draw(EGE.shades(players)(p.ratings, p.nbaInches)); }
      });
    });
  }

  EGE.dashboard.progression = function (box, me, mine, signal, changed) {
    if (!mine) { look(box, me, signal); return; }
    EGE.shell.purse(EGE.shell.ctx.wallet && EGE.shell.ctx.wallet.xp, signal);
    box.innerHTML = '<div class="pair pair--even">' +
      '<section class="widget" data-widget="shop-overall" data-icon="xp" data-title="Your overall"></section>' +
      '<section class="widget" data-widget="shop-boosters" data-icon="booster" data-title="Boosters"><ul class="boosts" data-boosters></ul></section></div>' +
      groupWidgets(false) + SHADES +
      '<div class="lock" data-bar hidden></div><p class="sr-only" data-say role="status"></p>';
    box.querySelector('[data-group="athletics"]').insertAdjacentHTML('beforebegin', '<p class="note">Not for sale: train it. The price doubles every time, and a 12-sided die is rolled when you lock in: ' +
      'on a 1 you lose the points again, on a 2 or 3 one of your other ratings drops by 1.</p>');
    EGE.widgets.build(box);
    box.querySelector('[data-widget="shop-overall"] .widget__body').setAttribute('data-overall', '');
    var $ = function (name) { return box.querySelector('[data-' + name + ']'); };

    var plan = kept(me);
    var got = null;        /* what he has: { p, trained, xp } */
    var boost = {};        /* the booster being bought: { kind, step: 'sure', then 'busy', then 'done', at } */
    var find = null;       /* js/shades.js, once the league is here */
    var resembles = shadesIn(box, true, signal);

    function draw() {
      if (!got) { return; }
      var cost = data.planCost(plan, got.p.ratings, got.p.nbaInches, got.trained).total;
      /* it can't be bought any more (the XP went somewhere else): start over */
      if (!(cost <= got.xp)) { plan = empty(); cost = 0; }
      keep(me, plan);
      var sessions = Object.keys(plan.training).reduce(function (n, k) { return n + plan.training[k]; }, 0);
      var s = { p: got.p, boost: boost, plan: plan, cost: cost, left: got.xp - cost,
        ratings: planned(plan, got.p.ratings), nextTraining: X.trainingCost(got.trained + sessions) };
      var at = document.activeElement;

      patch($('overall'), overall(s));
      patch($('boosters'), boosters(s));
      box.querySelectorAll('[data-group]').forEach(function (ul) {
        patch(ul, GROUP[ul.getAttribute('data-group')].items.map(function (a) { return skill(a, s); }).join(''));
      });
      var list = find ? find(s.ratings, got.p.nbaInches) : [];
      if (find) { resembles(list); }
      $('bar').hidden = !cost;
      patch($('bar'), cost ? bar(s, list[0]) : '');

      /* the button you just pressed is off now: the keyboard goes on from the next one along */
      var next = at && at.disabled && at.hasAttribute('data-plan') && at.parentNode.querySelector('.buy:not([disabled])');
      if (next) { next.focus({ preventScroll: true }); }
    }

    function fetch() {
      return Promise.all([data.getPlayer(me), data.getInventory(me), data.getWallet(me)]).then(function (r) {
        if (signal.aborted) { return; }
        got = { p: r[0], trained: r[1].training, xp: r[2].xp };
        EGE.shell.purse(got.xp, signal);
        draw();
      });
    }

    /* what locking in did: the bar says it until you plan something new */
    function done(r) {
      return 'Locked in for ' + X.fmtXp(r.cost) + '. ' + (r.ovr === r.ovrBefore ? 'Your overall is still ' + r.ovr + '.' : 'Your overall went from ' + r.ovrBefore + ' to ' + r.ovr + '.') +
        r.rolls.map(function (t) { return ' ' + t.label + ': you rolled a ' + t.roll + ', ' + (t.downside ? t.downside : 'nothing lost') + '.'; }).join('');
    }
    function say(text) {
      $('bar').hidden = false;
      $('bar').insertAdjacentHTML('afterbegin', '<p class="lock__said"></p>');
      $('bar').firstChild.textContent = text;
      $('say').textContent = text;
    }

    /* the first click asks, in the same button, and the second one buys. (Not
       two in a flash: that's a slip of the thumb.) It spends the XP your plan
       leaves, so the plan can always still be bought */
    function clickBoost(kind, at) {
      if (boost.kind !== kind || boost.step === 'done') {
        boost = { kind: kind, step: 'sure', at: at };
        draw();
        return;
      }
      if (boost.step !== 'sure' || at - boost.at < 300) { return; }
      var mine = boost;
      boost.step = 'busy';
      busy = true;
      draw();
      data.buyPlan(me, { boosters: { [kind]: 1 } }).then(function () {
        boost.step = 'done';
        window.setTimeout(function () { if (boost === mine && !signal.aborted) { boost = {}; draw(); } }, 1500);
        return 'You bought a ' + data.boosters[kind].mult + ' booster.';
      }, function (err) { boost = {}; return err.message; }).then(function (text) {
        return fetch().then(function () {
          if (signal.aborted) { return; }
          if (boost === mine) { $('say').textContent = text; } else { say(text); }
        });
      }).finally(function () { busy = false; });
    }
    /* a click anywhere else: never mind */
    document.addEventListener('click', function (e) {
      if (boost.step === 'sure' && !e.target.closest('[data-boost="' + boost.kind + '"]')) { boost = {}; draw(); }
    }, { signal: signal });

    var busy = false;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || busy || !got) { return; }
      if (b.hasAttribute('data-boost')) {
        clickBoost(b.getAttribute('data-boost'), e.timeStamp);
      } else if (b.hasAttribute('data-plan')) {
        add(plan, b.getAttribute('data-plan'), b.getAttribute('data-key'), Number(b.getAttribute('data-n')));
        draw();
      } else if (b.hasAttribute('data-clear')) {
        plan = empty();
        draw();
      } else if (b.hasAttribute('data-lock')) {
        busy = true;
        b.disabled = true;
        data.buyPlan(me, plan).then(function (r) { plan = empty(); keep(me, plan); return done(r); }, function (err) { return err.message; }).then(function (text) {
          changed();
          return fetch().then(function () { if (!signal.aborted) { say(text); } });
        }).finally(function () { busy = false; });
      }
    });

    fetch().then(function () { return data.listNba(); }).then(function (players) {
      if (signal.aborted) { return; }
      find = EGE.shades(players);
      draw();
    });
  };
}());
