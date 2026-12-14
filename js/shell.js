/* ==========================================================================
   EGE in the NBA: the parts every page shares
   Builds the header (logo, nav, search or wallet, log in/out, the bell), the
   news ticker and the taskbar footer, then hands the page its context:

     EGE.shell.ready.then(function (ctx) { ctx.me  // player id or null });

   Each page's <body> says which tab it is: <body class="page" data-page="shop">
   and has empty <header class="site-header">, <div class="ticker"> and
   <footer class="taskbar"> for this script to fill.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var data = EGE.data;
  var icon = EGE.icon;

  /* --- small helpers the pages use ------------------------------------- */

  var ui = EGE.ui = {
    esc: function (s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    },

    /* the overall box: ui.tier(81) or ui.tier(81, 'lg', 'OVR') */
    tier: function (ovr, size, label) {
      var t = EGE.attributes.tier(ovr);
      return '<span class="tier tier--' + t + (size ? ' tier--' + size : '') + '" title="' + t.toUpperCase() + ' tier">' +
        (label === false ? '' : '<span class="tier__label">' + (label || 'OVR') + '</span>') +
        '<span class="tier__value">' + ovr + '</span></span>';
    },

    /* a Win95 message box that floats over the page */
    toast: function (title, message, iconName) {
      var old = document.querySelector('.toast');
      if (old) { old.remove(); }
      var box = document.createElement('section');
      box.className = 'window dialog--float toast';
      box.setAttribute('role', 'alertdialog');
      box.setAttribute('aria-label', title);
      box.innerHTML =
        '<div class="titlebar">' + ui.esc(title) + '<span class="titlebar__controls"><button class="ctl" type="button" data-close aria-label="Close">×</button></span></div>' +
        '<div class="dialog__body"><div class="dialog__msg">' + (iconName ? icon(iconName, 36) : '') +
        '<p>' + message + '</p></div><div class="dialog__actions"><button class="btn-95 btn-95--default" type="button" data-close>OK</button></div></div>';
      document.body.appendChild(box);
      var okBtn = box.querySelector('.btn-95');
      okBtn.focus();
      function close() { box.remove(); document.removeEventListener('keydown', onKey); }
      function onKey(e) { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); close(); } }
      box.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) { close(); } });
      document.addEventListener('keydown', onKey);
    },

    /* what a logged-out visitor sees on Shop and Cards */
    loginWall: function (el, what) {
      el.innerHTML =
        '<section class="window" aria-label="Log in needed"><div class="titlebar">ACCESS_DENIED.EXE</div>' +
        '<div class="dialog__body"><div class="dialog__msg">' + icon('log-in', 36) +
        '<p>Log in to use ' + ui.esc(what) + '. Your credits, diamonds and boosters live on your account.</p></div>' +
        '<div class="dialog__actions"><a class="btn-95 btn-95--default" href="login.html?next=' + encodeURIComponent(location.pathname.split('/').pop()) + '">Log in</a>' +
        '<a class="btn-95" href="index.html">Back home</a></div></div></section>';
    },

    param: function (name) {
      return new URLSearchParams(location.search).get(name);
    }
  };

  /* --- header ----------------------------------------------------------- */

  var TABS = [
    ['home', 'index.html', 'HOME'],
    ['players', 'players.html', 'PLAYERS'],
    ['teams', 'teams.html', 'TEAMS'],
    ['shop', 'shop.html', 'SHOP'],
    ['cards', 'cards.html', 'CARDS']
  ];

  function headerHtml(page, me, wallet, player) {
    var tabs = TABS.map(function (t) {
      return '<a class="btn" href="' + t[1] + '"' + (t[0] === page ? ' aria-current="page"' : '') + '>' + t[2] + '</a>';
    }).join('');

    var right = me
      ? '<a class="wallet" href="player.html?id=' + me + '" aria-label="Your player page and balance">' +
          '<span class="wallet__avatar" aria-hidden="true">' + ui.esc(player.initials) + '</span>' +
          '<span class="wallet__credits row" style="gap:6px;align-items:center">' + icon('credits') + '<span data-credits>¢' + wallet.credits + '</span></span>' +
          '<span class="wallet__diamonds row" style="gap:6px;align-items:center">' + icon('diamonds') + '<span data-diamonds>' + wallet.diamonds + '</span></span></a>' +
        '<button class="btn btn--icon" type="button" data-signout aria-label="Log out" title="Log out">' + icon('log-out') + '</button>'
      : '<form class="search" role="search" action="players.html">' +
          '<input type="search" name="q" placeholder="Search players, teams" aria-label="Search players and teams"></form>' +
        '<a class="btn btn--orange" href="login.html">' + icon('log-in') + 'LOG IN</a>';

    return '<a class="logo" href="index.html" aria-label="EGE in the NBA, home">' +
        '<picture><source srcset="img/ball-still.png" media="(prefers-reduced-motion: reduce)">' +
        '<img class="logo__ball" src="img/ball-spin.gif" alt="" width="72" height="72"></picture>' +
        '<span class="logo__text"><span class="logo__block">EGE</span><span class="logo__tag">IN THE NBA</span></span></a>' +
      '<nav class="site-nav" aria-label="Main">' + tabs + right +
        '<details class="bell"><summary class="btn" aria-label="Notifications">' + icon('bell') +
          '<span class="bell__badge" aria-hidden="true" hidden></span></summary>' +
          '<section class="window bell__pop" aria-label="Notifications"><div class="titlebar" data-bell-title>NOTIFY.EXE</div>' +
          '<ul class="plain well" style="margin-top:3px" data-bell-list></ul>' +
          '<div class="dialog__actions" style="padding:8px 4px 4px">' +
            '<button class="btn-95" type="button" data-bell-read>Mark all read</button>' +
            (me ? '<a class="btn-95" href="player.html?id=' + me + '">My player</a>' : '<a class="btn-95 btn-95--default" href="login.html">Log in</a>') +
          '</div></section></details>' +
      '</nav>';
  }

  function fillBell(header, me) {
    return data.listNotifications(me).then(function (list) {
      var unread = list.filter(function (n) { return n.unread; }).length;
      var badge = header.querySelector('.bell__badge');
      badge.textContent = unread;
      badge.hidden = unread === 0;
      header.querySelector('.bell > summary').setAttribute('aria-label', 'Notifications, ' + unread + ' new');
      header.querySelector('[data-bell-title]').textContent = 'NOTIFY.EXE · ' + (unread ? unread + ' NEW' : 'ALL READ');
      header.querySelector('[data-bell-list]').innerHTML = list.map(function (n) {
        return '<li class="notif notif--' + n.kind + (n.unread ? ' notif--new' : '') + '">' + icon(n.icon) +
          '<span class="notif__text">' + ui.esc(n.text) + '</span><span class="notif__time">' + n.time + '</span></li>';
      }).join('') + (me ? '' : '<li class="notif"><span class="notif__text"><b>Log in</b> to see your own alerts: credits, boosters, streaks.</span></li>');
    });
  }

  function wireHeader(header, me) {
    var bell = header.querySelector('.bell');
    header.querySelector('[data-bell-read]').addEventListener('click', function () {
      data.markNotificationsRead(me).then(function () { return fillBell(header, me); });
    });
    /* close the pop-up on a click elsewhere or Escape */
    document.addEventListener('click', function (e) { if (bell.open && !bell.contains(e.target)) { bell.open = false; } });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && bell.open) { bell.open = false; bell.querySelector('summary').focus(); }
    });
    var out = header.querySelector('[data-signout]');
    if (out) {
      out.addEventListener('click', function () { EGE.auth.signOut().then(function () { location.href = 'index.html'; }); });
    }
  }

  /* --- ticker and footer ----------------------------------------------- */

  function fillTicker(el) {
    return data.ticker().then(function (items) {
      el.innerHTML = '<span>*** ' + items.map(ui.esc).join(' *** ') + ' ***</span>';
    });
  }

  function footerHtml(page, season) {
    return '<a class="btn-95 taskbar__start" href="index.html">Start</a>' +
      '<span class="taskbar__task">EGE_NBA.EXE · ' + page.toUpperCase() + '</span>' +
      '<span class="taskbar__links"><a href="teams.html#standings">League</a><a href="index.html#news">Media</a>' +
      (EGE.config.demo ? '<a href="#" data-reset title="Clears purchases, boosters and cards saved in this browser">Reset sample data</a>' : '') +
      '</span><span class="taskbar__tray">' + ui.esc(season.label) + ' · WK ' + season.week + '</span>';
  }

  /* --- start ------------------------------------------------------------ */

  function refreshWallet(me) {
    if (!me) { return Promise.resolve(null); }
    return data.getWallet(me).then(function (w) {
      document.querySelectorAll('[data-credits]').forEach(function (el) { el.textContent = '¢' + w.credits; });
      document.querySelectorAll('[data-diamonds]').forEach(function (el) { el.textContent = w.diamonds; });
      return w;
    });
  }

  function start() {
    var page = document.body.getAttribute('data-page') || '';
    var me = EGE.auth.current();
    var header = document.querySelector('.site-header');
    var ticker = document.querySelector('.ticker');
    var footer = document.querySelector('.taskbar');

    var who = me ? Promise.all([data.getWallet(me), data.getPlayer(me)]) : Promise.resolve([null, null]);
    return Promise.all([who, data.season()]).then(function (res) {
      var wallet = res[0][0];
      var player = res[0][1];
      var season = res[1];
      if (header) {
        header.innerHTML = headerHtml(page, me, wallet, player);
        wireHeader(header, me);
        fillBell(header, me);
      }
      if (ticker) { fillTicker(ticker); }
      if (footer) {
        footer.innerHTML = footerHtml(page, season);
        var reset = footer.querySelector('[data-reset]');
        if (reset) {
          reset.addEventListener('click', function (e) {
            e.preventDefault();
            data.resetDemo().then(function () { location.reload(); });
          });
        }
      }
      return { me: me, wallet: wallet, player: player, season: season };
    }).catch(function (err) {
      /* a stale session for a player that no longer exists: log out */
      if (me) { EGE.auth.signOut(); }
      throw err;
    });
  }

  EGE.shell = {
    refreshWallet: refreshWallet,
    ready: new Promise(function (resolve, reject) {
      function go() { start().then(resolve, reject); }
      if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', go); } else { go(); }
    })
  };
}());
