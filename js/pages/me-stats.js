/* ==========================================================================
   EGE '99: Player Dashboard, Stats. #me
   Your averages this season, and every game: the ones played with your
   numbers, the ones to come with a place to stick a booster (they're bought
   on Progression). Somebody else's has the same without a word about boosters.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var data = EGE.data;
  var esc = EGE.ui.esc;

  var AVERAGES = [['pts', 'PPG'], ['reb', 'RPG'], ['ast', 'APG'], ['stl', 'SPG'], ['blk', 'BPG'], ['min', 'MIN'], ['fg', 'FG%'], ['tp', '3P%']];

  function averages(p, mine) {
    if (!p.stats.gp) { return '<p class="empty">No games yet.' + (mine ? ' Your averages start with your first one.' : '') + '</p>'; }
    return '<dl class="tiles">' + AVERAGES.map(function (a) {
      var n = p.stats[a[0]];
      return '<div><dt>' + a[1] + '</dt><dd>' + (n == null ? '–' : n.toFixed(1)) + '</dd></div>';
    }).join('') + '</dl><p class="note">' + p.stats.gp + (p.stats.gp === 1 ? ' game' : ' games') + ' played</p>';
  }

  /* a game to come: which booster is on it, out of the ones you have */
  function sticker(g, owned) {
    var kinds = Object.keys(data.boosters).filter(function (k) { return owned[k] || g.booster === k; });
    if (!kinds.length) { return ''; }
    return '<select class="pick" data-week="' + g.week + '" data-on="' + g.booster + '" aria-label="Booster for week ' + g.week + '"><option value="">No booster</option>' +
      kinds.map(function (k) {
        return '<option value="' + k + '"' + (g.booster === k ? ' selected' : '') + '>' + data.boosters[k].mult + ' booster</option>';
      }).join('') + '</select>';
  }

  /* owned: your boosters. null: it isn't your game */
  function game(g, owned) {
    var boosted = owned && g.booster ? ' · ' + data.boosters[g.booster].mult : '';
    var under = !g.played ? 'Week ' + g.week : g.result === '—' ? 'Did not play'
      : '<span class="' + (g.result === 'W' ? 'won' : 'lost') + '">' + g.result + '</span> ' + g.score + boosted;
    var numbers = g.played && g.result !== '—'
      ? '<td>' + g.pts + '</td><td>' + g.reb + '</td><td>' + g.ast + '</td>'
      : '<td colspan="3">' + (g.played || !owned ? '' : sticker(g, owned)) + '</td>';
    return '<tr><th scope="row">' + (g.home ? 'vs ' : '@ ') + esc(g.opp) + '<span class="rows__sub">' + under + '</span></th>' + numbers + '</tr>';
  }

  EGE.dashboard.stats = function (box, me, mine, signal) {
    box.innerHTML = '<div class="pair">' +
      '<section class="widget" data-widget="me-averages" data-icon="stats" data-color="cyan" data-title="Season averages"><div data-averages></div></section>' +
      '<section class="widget" data-widget="me-games" data-icon="schedule" data-color="blue" data-title="Games"><p class="say" data-say role="status"></p>' +
      '<table class="stats"><thead><tr><th scope="col">Game</th><th scope="col">PTS</th><th scope="col">REB</th><th scope="col">AST</th></tr></thead><tbody data-games></tbody></table></section></div>';
    EGE.widgets.build(box);
    var $ = function (name) { return box.querySelector('[data-' + name + ']'); };

    function draw() {
      return Promise.all([data.getPlayer(me), mine ? data.getInventory(me) : { boosters: null }]).then(function (r) {
        if (signal.aborted) { return; }
        $('averages').innerHTML = averages(r[0], mine);
        $('games').innerHTML = r[0].schedule.map(function (g) { return game(g, r[1].boosters); }).join('');
      });
    }

    $('games').addEventListener('change', function (e) {
      var week = Number(e.target.getAttribute('data-week'));
      var kind = e.target.value;
      e.target.disabled = true;
      (e.target.getAttribute('data-on') ? data.peelBooster(me, week) : Promise.resolve())
        .then(function () { return kind ? data.placeBooster(me, week, kind) : null; })
        .then(function () { return kind ? 'Week ' + week + ' has a ' + data.boosters[kind].mult + ' booster on it.' : 'Week ' + week + ' has no booster now.'; },
          function (err) { return err.message; })
        .then(function (text) { return draw().then(function () { if (!signal.aborted) { $('say').textContent = text; } }); });
    });

    draw();
  };
}());
