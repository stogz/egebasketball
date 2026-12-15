/* ==========================================================================
   EGE in the NBA: a player's card. #stogsdill
   On your own card, the dashed + on an upcoming game opens the booster
   drawer. Stickers on unplayed games can be peeled off; played ones stay.
   Headshots: drop a picture at img/headshots/<id>.png (3:4, e.g. 600x800).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var A = EGE.attributes;
  var $ = function (id) { return document.getElementById(id); };

  EGE.view('player', { title: 'Player', tab: 'players', mount: function (ctx, arg, signal) {
    var id = arg;
    var mine = id === ctx.me;
    var player = null;
    var drawerWeek = null;
    var lastSlot = null;

    /* tabs */
    var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab-95'));
    tabs.forEach(function (t) {
      t.addEventListener('click', function () {
        tabs.forEach(function (o) {
          o.setAttribute('aria-selected', String(o === t));
          $(o.getAttribute('aria-controls')).hidden = o !== t;
        });
      });
    });
    $('awards-icon').innerHTML = EGE.icon('league', 36);

    function drawCard() {
      var p = player;
      document.title = p.name + ' · EGE in the NBA';
      EGE.shell.markTab(mine ? '' : 'players', p.last);
      $('path').textContent = 'C:\\EGE\\PLAYERS\\' + p.last.toUpperCase() + '.EXE';
      $('first').textContent = p.first.toUpperCase();
      $('last').textContent = p.last;
      $('jersey').textContent = '#' + p.jersey;
      $('team').textContent = 'TEAM ' + p.team;
      $('pos').textContent = 'POS ' + p.pos;
      $('ovr').textContent = p.ovr;
      $('ovr-tier').textContent = p.tier.toUpperCase() + ' TIER';
      $('trend').textContent = p.trend > 0 ? '▲ +' + p.trend + ' this season' : (p.trend < 0 ? '▼ ' + p.trend + ' this season' : '— even this season');
      $('trend').className = 'ovr-orb__trend' + (p.trend < 0 ? ' loss' : '');

      /* headshot: a picture if there is one, the dashed slot if not */
      var img = new Image();
      img.className = 'headshot';
      img.alt = p.name;
      img.onload = function () { $('headshot').replaceChildren(img); };
      img.src = 'img/headshots/' + p.id + '.png';
      $('headshot').innerHTML = '<div class="headshot headshot--empty" role="img" aria-label="No photo yet"></div>';

      var facts = [['HEIGHT', p.height], ['WEIGHT', p.weight], ['CONF', p.conference], ['EXP', p.experience], ['DRAFT', p.draft],
        ['LEVEL', p.level], ['BEST FIT', p.bestPos], ['ARCHETYPE', p.archetype]];
      if (p.injury) { facts.push(['STATUS', '<span class="loss">' + ui.esc(p.injury) + '</span>']); }
      $('facts').innerHTML = facts.map(function (f) {
        return '<div class="fact"><span class="fact__label">' + f[0] + '</span><span class="fact__value">' + (f[0] === 'STATUS' ? f[1] : ui.esc(f[1])) + '</span></div>';
      }).join('');

      var s = p.stats;
      $('gp').textContent = s.gp + ' GP · ' + s.min.toFixed(1) + ' MIN';
      $('averages').innerHTML = [['PTS', s.pts], ['REB', s.reb], ['AST', s.ast], ['STL', s.stl], ['BLK', s.blk], ['FG%', s.fg], ['3P%', s.tp]]
        .map(function (x) {
          return '<div class="cell stat"><span class="lbl" style="font-size:18px">' + x[0] + '</span><span class="stat__value">' + (x[1] ? x[1].toFixed(1) : '—') + '</span></div>';
        }).join('');

      function bar(label, n, about) {
        var b = A.band(n);
        return '<span class="lbl" style="font-size:17px"' + (about ? ' title="' + ui.esc(about) + '"' : '') + '>' + label + '</span>' +
          '<span class="bar"><span class="bar__fill" style="width:' + n + '%"></span></span>' +
          '<span class="ratings__num band--' + b.key + '" title="' + ui.esc(b.label + ': ' + b.blurb) + '">' + n + '</span>';
      }
      $('ratings').innerHTML = A.groups.map(function (g) { return bar(g.label, A.groupAverage(p.ratings, g.key)); }).join('');
      $('all-ratings').innerHTML = A.groups.map(function (g) {
        return '<span class="ratings__group">' + ui.esc(g.label.toUpperCase()) + (g.trainingOnly ? ' · TRAINING ONLY' : '') + '</span>' +
          g.items.map(function (a) {
            var n = p.ratings[a.key];
            return bar(a.label, n, a.about) + '<span class="ratings__band band--' + A.band(n).key + '">' + A.band(n).label.toUpperCase() + '</span>';
          }).join('');
      }).join('');

      /* overall at each position; the best one is the overall */
      $('pos-strip').innerHTML = A.positions.map(function (pos) {
        var best = pos === p.bestPos;
        return '<span class="cell pos-strip__cell' + (best ? ' is-best' : '') + '" title="' + A.positionNames[pos] + (best ? ' (best fit)' : '') + '">' +
          '<span class="pixel">' + pos + '</span><span class="pos-strip__num">' + p.ovrByPos[pos] + '</span></span>';
      }).join('') + '<span class="pos-strip__arch soft">Fits as: ' + p.archetypes.map(function (a) {
        return ui.esc(a.label) + ' <span class="muted">' + a.score + '</span>';
      }).join(' · ') + '</span>';
      $('buy-link').hidden = !mine;
    }

    function drawLog() {
      var played = player.schedule.filter(function (g) { return g.played; });
      $('log').innerHTML = '<thead><tr><th scope="col">WK</th><th scope="col">OPP</th><th scope="col">RESULT</th>' +
        '<th scope="col" class="num">PTS</th><th scope="col" class="num">REB</th><th scope="col" class="num">AST</th></tr></thead><tbody>' +
        played.slice().reverse().map(function (g) {
          return '<tr><td>' + g.week + '</td><td>' + (g.home ? 'vs ' : '@ ') + ui.esc(g.opp) + '</td>' +
            '<td class="' + (g.result === 'W' ? 'win' : (g.result === 'L' ? 'loss' : '')) + '">' + g.result + ' ' + g.score + '</td>' +
            '<td class="num">' + g.pts + '</td><td class="num">' + g.reb + '</td><td class="num">' + g.ast + '</td></tr>';
        }).join('') + '</tbody>';
    }

    function sticker(kind) {
      return '<span class="sticker sticker--' + kind + '">' + data.boosters[kind].mult + '</span>';
    }

    function drawSchedule() {
      var limit = EGE.config.boosterLimit;
      $('booster-count').textContent = 'BOOSTERS ' + player.boostersPlaced + ' / ' + limit;
      $('schedule').innerHTML = '<thead><tr><th scope="col">WK</th><th scope="col">OPP</th><th scope="col">RESULT</th>' +
        '<th scope="col">LINE</th><th scope="col">BOOSTER</th></tr></thead><tbody>' +
        player.schedule.map(function (g) {
          var cell = '';
          if (g.booster && !g.played && mine) {
            cell = '<button class="peel" type="button" data-peel="' + g.week + '" aria-label="Peel the ' + g.booster + ' booster off week ' + g.week + '">' + sticker(g.booster) + '</button>';
          } else if (g.booster) {
            cell = sticker(g.booster);
          } else if (!g.played && mine) {
            cell = '<button class="slot" type="button" data-slot="' + g.week + '" aria-label="Add a booster to week ' + g.week + '"' +
              (player.boostersPlaced >= limit ? ' disabled title="Season limit reached"' : '') + '>+</button>';
          } else {
            cell = '<span class="muted">—</span>';
          }
          var current = g.week === EGE.config.week ? ' class="is-picking"' : '';
          return '<tr' + current + '><td>' + g.week + '</td><td>' + (g.home ? 'vs ' : '@ ') + ui.esc(g.opp) + '</td>' +
            '<td' + (g.played ? ' class="' + (g.result === 'W' ? 'win' : (g.result === 'L' ? 'loss' : '')) + '"' : '') + '>' + (g.played ? g.result + ' ' + g.score : (g.week === EGE.config.week ? 'THIS WEEK' : 'Upcoming')) + '</td>' +
            '<td>' + (g.played ? g.pts + ' PTS · ' + g.reb + ' REB · ' + g.ast + ' AST' : '') + '</td>' +
            '<td style="padding-top:4px;padding-bottom:4px">' + cell + '</td></tr>';
        }).join('') + '</tbody>';
    }

    /* --- the sticker drawer ------------------------------------------------ */
    function openDrawer(week, from) {
      drawerWeek = week;
      lastSlot = from;
      data.getInventory(ctx.me).then(function (inv) {
        $('drawer-title').firstChild.nodeValue = 'BOOSTERS.EXE · WEEK ' + week + ' ';
        $('drawer-picks').innerHTML = ['holo', 'gold', 'silver'].map(function (k) {
          var n = inv.boosters[k] || 0;
          return '<button class="drawer__pick" type="button" data-pick="' + k + '"' + (n ? '' : ' disabled') + '>' +
            '<span class="sticker sticker--lg sticker--' + k + '">' + data.boosters[k].mult + '</span>' +
            data.boosters[k].name + '<span class="count-chip">× ' + n + '</span></button>';
        }).join('');
        $('drawer-note').innerHTML = EGE.icon('booster') + '<span>' + player.boostersPlaced + ' of ' + EGE.config.boosterLimit +
          ' placed this season. Out of stickers? <a href="#shop/boosters">Buy more in the shop</a>.</span>';
        $('drawer').hidden = false;
        var first = $('drawer-picks').querySelector('button:not(:disabled)') || $('drawer-close');
        first.focus();
      });
    }
    function closeDrawer() {
      $('drawer').hidden = true;
      if (lastSlot && document.body.contains(lastSlot)) { lastSlot.focus(); }
    }
    $('drawer-close').addEventListener('click', closeDrawer);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('drawer').hidden) { closeDrawer(); } }, { signal: signal });
    $('drawer-picks').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-pick]');
      if (!btn) { return; }
      data.placeBooster(ctx.me, drawerWeek, btn.getAttribute('data-pick')).then(function () {
        $('drawer').hidden = true;
        return reload();
      }, function (err) { ui.toast('BOOSTERS.EXE', ui.esc(err.message), 'booster'); });
    });
    $('schedule').addEventListener('click', function (e) {
      var slot = e.target.closest('[data-slot]');
      var peel = e.target.closest('[data-peel]');
      if (slot) { openDrawer(Number(slot.getAttribute('data-slot')), slot); }
      if (peel) {
        data.peelBooster(ctx.me, Number(peel.getAttribute('data-peel'))).then(reload, function (err) {
          ui.toast('BOOSTERS.EXE', ui.esc(err.message), 'booster');
        });
      }
    });

    function reload() {
      return data.getPlayer(id).then(function (p) {
        player = p;
        drawCard();
        drawLog();
        drawSchedule();
      }, function () {
        $('player').innerHTML = '<section class="window"><div class="titlebar">ERROR.EXE</div><div class="dialog__body"><p style="margin:0">' +
          'There is no page or player called "' + ui.esc(id) + '". <a href="#players">See all players</a>.</p></div></section>';
      });
    }
    reload();
  } });
}());
