/* ==========================================================================
   EGE in the NBA: Cards. Spend cash on packs (cash buys nothing else),
   collect the six in every tier. The draw happens in EGE.data (later: a Postgres function, so nobody
   can pick their own pulls).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var $ = function (id) { return document.getElementById(id); };
  var TIERS = ['basic', 'bronze', 'silver', 'gold', 'diamond', 'pink', 'galaxy'];

  function cardHtml(c, fresh) {
    var initials = c.name.split(' ').map(function (w) { return w.charAt(0); }).join('');
    return '<article class="tcard tcard--' + c.tier + (fresh ? ' tcard--new' : '') + '" aria-label="' + ui.esc(c.name) + ', ' + c.tier + ' card number ' + c.serial + '">' +
      '<div class="tcard__art" aria-hidden="true">' + ui.esc(initials) + '</div>' +
      '<div class="tcard__name">' + ui.esc(c.last) + '</div>' +
      '<div class="tcard__meta">' + c.tier.toUpperCase() + ' · #' + c.serial + '</div></article>';
  }

  EGE.view('cards', { title: 'Cards', tab: 'cards', mount: function (ctx, arg, signal) {
    if (!ctx.me) { ui.loginWall($('cards-page'), 'cards'); return; }
    var me = ctx.me;
    var cards = [];

    $('packs').innerHTML = Object.keys(data.packs).map(function (k) {
      var p = data.packs[k];
      return '<div class="card-95"><span class="card-95__name">' + p.name + '</span>' +
        '<span>' + p.cards + ' cards. ' + (k === 'premium' ? 'Better odds at gold and up.' : 'Mostly basic and bronze.') + '</span>' +
        '<button class="btn-95" type="button" data-pack="' + k + '">' + EGE.icon('cash') + 'Open · ' + EGE.economy.fmtCash(p.price) + '</button></div>';
    }).join('');

    $('odds').innerHTML = '<table class="table-95 table-95--compact"><thead><tr><th scope="col">TIER</th>' +
      Object.keys(data.packs).map(function (k) { return '<th scope="col" class="num">' + k.toUpperCase() + '</th>'; }).join('') +
      '</tr></thead><tbody>' + TIERS.map(function (t) {
        return '<tr><th scope="row">' + t + '</th>' + Object.keys(data.packs).map(function (k) {
          return '<td class="num">' + data.packs[k].odds[t] + '%</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table>';

    $('tier-filter').innerHTML += TIERS.map(function (t) { return '<option value="' + t + '">' + t + '</option>'; }).join('');
    data.listPlayers().then(function (players) {
      $('player-filter').innerHTML += players.map(function (p) { return '<option value="' + p.id + '">' + ui.esc(p.name) + '</option>'; }).join('');
    });
    $('tier-filter').addEventListener('change', draw);
    $('player-filter').addEventListener('change', draw);

    function draw() {
      var t = $('tier-filter').value;
      var p = $('player-filter').value;
      var list = cards.filter(function (c) { return (t === 'all' || c.tier === t) && (p === 'all' || c.player === p); });
      $('col-count').textContent = list.length + ' of ' + cards.length + ' cards';
      $('collection').innerHTML = list.length ? list.map(function (c) { return cardHtml(c); }).join('')
        : '<p style="color:#000;margin:0">No cards here yet. Open a pack.</p>';
    }

    function reload() {
      return data.listCards(me).then(function (list) { cards = list; draw(); });
    }

    $('packs').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-pack]');
      if (!btn) { return; }
      btn.disabled = true;
      data.openPack(me, btn.getAttribute('data-pack')).then(function (res) {
        btn.disabled = false;
        EGE.shell.refreshWallet(me);
        $('reveal-cards').innerHTML = res.cards.map(function (c) { return cardHtml(c, true); }).join('');
        $('reveal').hidden = false;
        $('reveal-ok').focus();
        reload();
      }, function (err) {
        btn.disabled = false;
        ui.toast('PACKS.EXE', ui.esc(err.message), 'cash');
      });
    });
    function closeReveal() { $('reveal').hidden = true; }
    $('reveal-ok').addEventListener('click', closeReveal);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeReveal(); } }, { signal: signal });

    reload();
  } });
}());
