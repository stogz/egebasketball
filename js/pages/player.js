/* ==========================================================================
   EGE in the NBA: a player's card. #stogsdill
   The way everyone sees him, whoever's looking: what he decides, he decides
   on his Player Dashboard (js/pages/me.js). Career, the game log, contract,
   sponsors, hot streaks and the schedule are js/player-parts.js.
   Headshots: drop a picture at img/headshots/<id>.png (3:4, e.g. 600x800)
   and add the id to headshots in js/config.js.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var A = EGE.attributes;
  var $ = function (id) { return document.getElementById(id); };
  var ST = EGE.streaks;

  EGE.view('player', { title: 'Player', tab: 'league', section: 'players', mount: function (ctx, arg, signal) {
    var id = arg;
    var player = null;
    var parts = EGE.playerParts($('player'), { id: id, mine: false, signal: signal, onChange: function (p) { player = p; drawCard(); } });
    $('own-card').hidden = id !== ctx.me;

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
      EGE.shell.markPage(p.last);
      $('path').textContent = 'C:\\EGE\\PLAYERS\\' + p.last.toUpperCase() + '.EXE';
      $('first').textContent = p.first.toUpperCase();
      $('last').textContent = p.last;
      $('jersey').textContent = '#' + p.jersey;
      $('team').textContent = p.teamShort;
      $('team').title = p.team;
      $('pos').textContent = 'POS ' + p.pos;
      $('ovr').textContent = p.ovr;
      $('ovr-tier').textContent = p.tier.toUpperCase() + ' TIER';
      $('trend').textContent = p.trend == null ? '' : (p.trend > 0 ? '▲ +' + p.trend + ' this season' : (p.trend < 0 ? '▼ ' + p.trend + ' this season' : '— even this season'));
      $('trend').className = 'ovr-orb__trend' + (p.trend < 0 ? ' loss' : '');

      /* headshot: a picture if there is one, the dashed slot if not */
      $('headshot').innerHTML = '<div class="headshot headshot--empty" role="img" aria-label="No photo yet"></div>';
      if ((EGE.config.headshots || []).indexOf(p.id) !== -1) {
        var img = new Image();
        img.className = 'headshot';
        img.alt = p.name;
        img.onload = function () { $('headshot').replaceChildren(img); };
        img.src = 'img/headshots/' + p.id + '.png';
      }

      var facts = [['HEIGHT', p.height], ['FROM', p.from], ['CONF', p.conference], ['EXP', p.experience], ['DRAFT', p.draft],
        ['LEVEL', p.level], ['BEST FIT', p.bestPos], ['ARCHETYPE', p.archetype]];
      /* nobody has given a weight yet */
      if (p.weight !== 'TBD') { facts.splice(1, 0, ['WEIGHT', p.weight]); }
      if (p.injury) { facts.push(['STATUS', '<span class="loss">' + ui.esc(p.injury) + '</span>']); }
      $('facts').innerHTML = facts.map(function (f) {
        return '<div class="fact"><span class="fact__label">' + f[0] + '</span><span class="fact__value">' + (f[0] === 'STATUS' ? f[1] : ui.esc(f[1])) + '</span></div>';
      }).join('');

      var s = p.stats;
      $('gp').textContent = s.gp + ' GP · ' + s.min.toFixed(1) + ' MIN';
      $('averages').innerHTML = [['PTS', s.pts], ['REB', s.reb], ['AST', s.ast], ['STL', s.stl], ['BLK', s.blk], ['FG%', s.fg], ['3P%', s.tp]]
        .map(function (x) {
          return '<div class="cell stat"><span class="lbl" style="font-size:18px">' + x[0] + '</span><span class="stat__value">' + (s.gp && x[1] != null ? x[1].toFixed(1) : '—') + '</span></div>';
        }).join('');

      function bar(label, n, about) {
        var b = A.band(n);
        return '<span class="lbl" style="font-size:17px"' + (about ? ' title="' + ui.esc(about) + '"' : '') + '>' + label + '</span>' +
          '<span class="bar"><span class="bar__fill" style="width:' + n + '%"></span></span>' +
          '<span class="ratings__num band--' + b.key + '" title="' + ui.esc(b.label + ': ' + b.blurb) + '">' + n + '</span>';
      }
      $('ratings').innerHTML = A.groups.map(function (g) { return bar(g.label, A.groupAverage(p.ratings, g.key)); }).join('');
      /* a burning streak shows on its ratings (the overall doesn't move) */
      var hotTier = {};
      p.streaks.burning.forEach(function (l) { ST.skill[l.skill].attrs.forEach(function (k) { hotTier[k] = l.tier; }); });
      $('all-ratings').innerHTML = A.groups.map(function (g) {
        return '<span class="ratings__group">' + ui.esc(g.label.toUpperCase()) + (g.trainingOnly ? ' · TRAINING ONLY' : '') + '</span>' +
          g.items.map(function (a) {
            var plus = p.streaks.boosts[a.key] || 0;
            var n = plus ? Math.min(99, p.ratings[a.key] + plus) : p.ratings[a.key];
            var label = plus ? '<span class="rating-boost">' + a.label + ' ' + ui.flame(hotTier[a.key], 12, p.ratings[a.key] + ' + ' + plus + ' while the streak burns') + '</span>' : a.label;
            return bar(label, n, a.about) + '<span class="ratings__band band--' + A.band(n).key + '">' + A.band(n).label.toUpperCase() + '</span>';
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
    }

    parts.load().catch(function (err) {
      if (window.console) { window.console.warn(err); }
      $('player').innerHTML = '<section class="window"><div class="titlebar">ERROR.EXE</div><div class="dialog__body"><p style="margin:0">' +
        'There is no page or player called "' + ui.esc(id) + '". <a href="#players">See all players</a>.</p></div></section>';
    });
  } });
}());
