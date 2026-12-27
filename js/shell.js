/* ==========================================================================
   EGE in the NBA: the parts every page shares
   Builds the header (logo, nav, search or wallet, log in/out, the bell), the
   news ticker and the taskbar footer once, and again when you log in or out.
   js/router.js then draws the page you're on into <main id="view">.

   EGE.shell.ctx is what every page gets: { me, wallet, player, season },
   where me is the logged-in player's id or null.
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

    /* what a height does to a skill's price (js/economy.js, builds):
       buildPct(0.9) "−10%", buildPct(1.6) "+60%", '' at the standard price */
    buildPct: function (factor) {
      var n = Math.round((factor - 1) * 100);
      return n ? (n > 0 ? '+' : '−') + Math.abs(n) + '%' : '';
    },
    buildTag: function (factor, height) {
      var t = ui.buildPct(factor);
      return t ? '<span class="build build--' + (factor < 1 ? 'less' : 'more') + '">' + t + ' XP AT ' + ui.esc(height) + '</span>' : '';
    },

    /* Rep (js/highschool.js) on a bar to 100, with the Nike camp's line */
    repMeter: function (rep, mark) {
      var w = Math.max(0, Math.min(100, rep));
      return '<div class="rep-meter" role="img" aria-label="Rep ' + Math.round(rep) + ' of 100">' +
        '<span class="rep-meter__fill" style="width:' + w + '%"></span>' +
        (mark ? '<span class="rep-meter__mark" style="left:' + mark + '%" title="Nike All-American Camp invite: ' + mark + '"></span>' : '') + '</div>' +
        (mark ? '<div class="rep-meter__scale"><span>0</span><span style="left:' + mark + '%">NIKE ' + mark + '</span><span>100</span></div>' : '');
    },

    /* the stat line every simulated game keeps (Sam: MIN PTS REB AST STL BLK
       TO FG FGA 3P 3PA FT FTA). box is a game's box: sec or min, oreb + dreb
       or reb, the rest by name. statHead() for the <th>s, statCells(box) for
       the <td>s (an unplayed game gets dashes) */
    STAT_COLS: ['MIN', 'PTS', 'REB', 'AST', 'STL', 'BLK', 'TO', 'FG', 'FGA', '3P', '3PA', 'FT', 'FTA'],
    statLine: function (b) {
      b = b || {};
      var n = function (v) { return +v || 0; };
      var min = b.sec != null ? Math.round(b.sec / 60) : n(b.min);
      var reb = b.oreb != null || b.dreb != null ? n(b.oreb) + n(b.dreb) : n(b.reb);
      return [min, n(b.pts), reb, n(b.ast), n(b.stl), n(b.blk), n(b.tov), n(b.fgm), n(b.fga), n(b.tpm), n(b.tpa), n(b.ftm), n(b.fta)];
    },
    statHead: function () {
      return ui.STAT_COLS.map(function (c) { return '<th scope="col" class="num">' + c + '</th>'; }).join('');
    },
    statCells: function (b) {
      if (!b) { return ui.STAT_COLS.map(function () { return '<td class="num muted">—</td>'; }).join(''); }
      return ui.statLine(b).map(function (v) { return '<td class="num">' + v + '</td>'; }).join('');
    },
    /* the same line as text, for posts: "12 PTS, 5 REB, ... in 24 MIN" */
    statText: function (b) {
      var l = ui.statLine(b);
      return l[1] + ' PTS, ' + l[2] + ' REB, ' + l[3] + ' AST, ' + l[4] + ' STL, ' + l[5] + ' BLK, ' + l[6] + ' TO, ' +
        l[7] + '-' + l[8] + ' FG, ' + l[9] + '-' + l[10] + ' 3P, ' + l[11] + '-' + l[12] + ' FT in ' + l[0] + ' MIN';
    },

    /* the six's high-school records (data.highSchool().records) as a table */
    hsRecordTable: function (rows) {
      var game = function (g, played) {
        if (!g) { return '<span class="muted">—</span>'; }
        return (played ? '<b class="' + (g.won ? 'win' : 'loss') + '">' + (g.won ? 'W' : 'L') + ' ' + g.us + '–' + g.them + '</b> ' : 'Wk ' + g.n + ' ') +
          (g.home ? 'vs ' : '@ ') + ui.esc(g.opp);
      };
      return '<thead><tr><th scope="col">PLAYER</th><th scope="col">SCHOOL</th><th scope="col" class="num nowrap">W-L</th><th scope="col">STRK</th>' +
        '<th scope="col">LAST</th><th scope="col">NEXT</th></tr></thead><tbody>' + rows.map(function (r) {
          return '<tr><th scope="row" class="nowrap"><a href="#' + r.id + '">' + ui.esc(r.name) + '</a></th><td>' + ui.esc(r.school) + '</td>' +
            '<td class="num nowrap">' + r.w + '-' + r.l + '</td><td>' + (r.streak || '—') + '</td><td>' + game(r.last, true) + '</td><td>' + game(r.next, false) + '</td></tr>';
        }).join('') + '</tbody>';
    },
    /* one of the six's games as a line: "W 66–43 vs Normal Community" */
    hsResult: function (l) {
      return (l.won ? 'W' : 'L') + ' ' + l.us + '–' + l.them + ' ' + (l.home ? 'vs ' : '@ ') + l.opp;
    },

    /* a hot streak's flame in its tier's colour (js/streaks.js) */
    flame: function (tier, size, title) {
      var t = EGE.streaks.tiers[tier];
      return '<span class="flame flame--' + tier + '" role="img" aria-label="' + t.label + '"' + (title === false ? '' : ' title="' + ui.esc(title || t.label) + '"') + '>' +
        EGE.icon('hot-streak', size || 12) + '</span>';
    },
    /* a streak as a line: flame, name, what it does, games left */
    streakLine: function (l) {
      var left = l.status === 'burning' ? (l.left === l.games ? 'Starts with your next game' : l.left + ' of ' + l.games + ' games left')
        : (l.status === 'done' ? 'Burned out' + (l.lost ? ' (' + l.lost + ' games lost to the end of the season)' : '') : 'Lit');
      return '<div class="streak-line streak-line--' + l.tier + '">' + ui.flame(l.tier, 24, false) +
        '<span class="streak-line__text"><b>' + ui.esc(l.label) + '</b><span>' + ui.esc(l.text) + '</span></span>' +
        '<span class="streak-line__left">' + ui.esc(left) + '</span></div>';
    },

    /* a place in the class of 1997, in a line (js/prospects.js) */
    rankLine: function (st) {
      return st.nation.text + ' in the class' + (st.inState ? ', ' + st.inState.text.replace(/^[AO]/, function (c) { return c.toLowerCase(); }) + ' in ' + st.stateName : '');
    },

    /* what a Rep result says, in a sentence (data.getRep) */
    repNote: function (r) {
      var j = r.junior;
      var line = j.gp ? j.pts + ' pts, ' + j.reb + ' reb, ' + j.ast + ' ast in ' + j.min + ' min a game' : '';
      var where = r.program.label.toLowerCase() + (r.program.sample ? ' (a sample season: nobody has picked a school yet)' : '');
      if (r.status === 'junior') {
        return j.gp ? 'Your junior year so far, ' + j.gp + ' of ' + j.games + ' games at a ' + where + ': ' + line + '. Your base Rep is set when the season ends.'
          : 'No junior-year minutes yet, so the scouts only have their eye. Your junior year sets your base Rep.';
      }
      var base = 'Set by your junior year at a ' + where + ': ' + line + '.';
      var sign = function (x) { return (x >= 0 ? '+' : '') + x.toFixed(1); };
      var camp = r.history.filter(function (h) { return h.camp; })[0];
      if (camp) { base += ' Then the ' + camp.label + ': a ' + camp.grade.toLowerCase() + ' week, ' + sign(camp.delta) + '.'; }
      var senior = r.history.filter(function (h) { return h.n && h.year === r.history[0].year + 1; });
      if (senior.length) {
        /* the games' own part: without what his place in the state adds */
        var from = camp || r.history[0];
        var to = senior[senior.length - 1];
        base += ' ' + sign((to.rep - to.state) - (from.rep - from.state)) + ' over ' + senior.length + ' senior-year game' + (senior.length === 1 ? '' : 's') + '.';
      }
      if (r.standing.bonus) { base += ' Being ' + r.standing.inState.text.replace(/^A/, 'a') + ' in ' + r.standing.stateName + ' adds ' + sign(r.standing.bonus) + '.'; }
      return base;
    },

    /* a front office's mode (js/management.js): ui.modeChip('contending') */
    modeChip: function (key) {
      var m = EGE.management.mode[key];
      return '<span class="mode-chip mode-chip--' + key + '" title="' + ui.esc(m.blurb) + '">' + ui.esc(m.label.toUpperCase()) + '</span>';
    },

    /* a team's logo that season (js/logos.js), or nothing where there is
       none: ui.teamLogo('sas', 1999), ui.teamLogo('sas', 1999, 'lg').
       Always next to the team's name, so it's silent for screen readers. */
    teamLogo: function (id, year, size) {
      var t = EGE.franchises.forSeason(year).filter(function (f) { return f.id === id; })[0];
      var file = t && EGE.logos.src(t.name, year);
      return file ? '<img class="team-logo' + (size ? ' team-logo--' + size : '') + '" src="' + file + '" alt="" decoding="async">' : '';
    },

    /* pick a season: a list and the arrows either side of it. years: first
       to last; href(year): where that season lives */
    seasonNav: function (el, years, year, href) {
      var label = EGE.timeline.seasonLabel;
      function arrow(y, sign, text) {
        return years.indexOf(y) !== -1 ? '<a class="btn-95 season-nav__arrow" href="' + href(y) + '" aria-label="' + text + ', ' + label(y) + '">' + sign + '</a>'
          : '<span class="btn-95 season-nav__arrow is-off" aria-hidden="true">' + sign + '</span>';
      }
      el.className = 'season-nav';
      el.innerHTML = arrow(year - 1, '◀', 'Previous season') + '<select class="field-95" aria-label="Season">' + years.slice().reverse().map(function (y) {
        return '<option value="' + y + '"' + (y === year ? ' selected' : '') + '>' + label(y) + '</option>';
      }).join('') + '</select>' + arrow(year + 1, '▶', 'Next season');
      el.querySelector('select').addEventListener('change', function (e) { location.hash = href(Number(e.target.value)); });
    },

    /* a player's headshot from nba.com (p.nbaId, js/real-data.js), or his
       initials where nba.com has none: ui.headshot(p) small, for a table;
       ui.headshot(p, 'lg') the full 1040x760 picture. The six use
       img/headshots/<id>.png (config.headshots). */
    headshot: function (p, size) {
      var big = NBA_SHOTS + '1040x760/' + p.nbaId + '.png';
      var src = p.nbaId ? (size === 'lg' ? big : NBA_SHOTS + '260x190/' + p.nbaId + '.png')
        : (EGE.config.headshots.indexOf(p.id) !== -1 ? 'img/headshots/' + p.id + '.png' : '');
      var cls = 'shot' + (size ? ' shot--' + size : '');
      if (!src) { return '<span class="' + cls + ' shot--none" aria-hidden="true">' + initials(p.name) + '</span>'; }
      return '<img class="' + cls + '" src="' + src + '" data-initials="' + initials(p.name) + '"' + (p.nbaId && size !== 'lg' ? ' data-big="' + big + '"' : '') +
        ' alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">';
    },

    /* grey a link out and take its address away (TEAMS while it's locked) */
    lockLink: function (a) {
      a.removeAttribute('href');
      a.setAttribute('role', 'link');
      a.setAttribute('aria-disabled', 'true');
      a.title = teamsOpen();
    },
    /* every link to the team pages in a view that was just drawn */
    lockTeamLinks: function (root) {
      root.querySelectorAll('a[href="#teams"], a[href^="#teams/"], a[href^="#team/"]').forEach(ui.lockLink);
    },
    /* the team pages for someone who followed an old link there */
    teamsWall: function (el) {
      el.innerHTML =
        '<section class="window" aria-label="Teams is locked"><div class="titlebar">TEAMS.EXE</div>' +
        '<div class="dialog__body"><div class="dialog__msg">' + icon('teams', 36) + '<p>' + ui.esc(teamsOpen()) + '</p></div>' +
        '<div class="dialog__actions"><a class="btn-95 btn-95--default" href="#home">Back home</a></div></div></section>';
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
      /* over an open pop-up it goes inside, or nobody could reach it */
      (Array.prototype.slice.call(document.querySelectorAll('dialog[open]')).pop() || document.body).appendChild(box);
      var okBtn = box.querySelector('.btn-95');
      okBtn.focus();
      function close() { box.remove(); document.removeEventListener('keydown', onKey); }
      function onKey(e) { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); close(); } }
      box.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) { close(); } });
      document.addEventListener('keydown', onKey);
    },

    /* a window over the page that the page waits for. ×, Escape, a click
       beside it or going to another page close it. Gives back the <dialog>;
       its body is the part that scrolls. cls: a class for the dialog */
    popup: function (title, html, cls) {
      var box = document.createElement('dialog');
      box.className = 'popup' + (cls ? ' ' + cls : '');
      box.setAttribute('aria-label', title);
      box.innerHTML = '<div class="window popup__win"><div class="titlebar">' + ui.esc(title) +
        '<span class="titlebar__controls"><button class="ctl" type="button" data-close aria-label="Close">×</button></span></div><div class="popup__body">' + html + '</div></div>';
      function shut() { box.close(); }
      box.addEventListener('click', function (e) {
        if (e.target.closest('.toast')) { return; }     /* a message box over it closes itself */
        if (e.target === box || e.target.closest('[data-close]') || e.target.closest('a[href]')) { shut(); }
      });
      box.addEventListener('close', function () { window.removeEventListener('hashchange', shut); box.remove(); });
      window.addEventListener('hashchange', shut);
      document.body.appendChild(box);
      box.showModal();
      return box;
    },

    /* a player's name (or anything) that opens his card (js/player-card.js) */
    playerLink: function (p, html, cls) {
      return '<button type="button" class="who-95' + (cls ? ' ' + cls : '') + '" data-player="' + ui.esc(p.id) + '">' + (html || ui.esc(p.name)) + '</button>';
    },

    /* what a logged-out visitor sees on Shop and Cards */
    loginWall: function (el, what) {
      el.innerHTML =
        '<section class="window" aria-label="Log in needed"><div class="titlebar">ACCESS_DENIED.EXE</div>' +
        '<div class="dialog__body"><div class="dialog__msg">' + icon('log-in', 36) +
        '<p>Log in to use ' + ui.esc(what) + '. Your XP, cash and boosters live on your account.</p></div>' +
        '<div class="dialog__actions"><a class="btn-95 btn-95--default" href="#login/' + (EGE.router ? EGE.router.current().name : '') + '">Log in</a>' +
        '<a class="btn-95" href="#home">Back home</a></div></div></section>';
    }
  };

  /* --- headshots ------------------------------------------------------------ */
  var NBA_SHOTS = 'https://cdn.nba.com/headshots/nba/latest/';
  function initials(name) {
    return ui.esc(String(name).split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase());
  }
  /* a picture that isn't there: the small one's big version, then initials */
  document.addEventListener('error', function (e) {
    var img = e.target;
    if (!img.classList || !img.classList.contains('shot')) { return; }
    var big = img.getAttribute('data-big');
    if (big) { img.removeAttribute('data-big'); img.src = big; return; }
    var none = document.createElement('span');
    none.className = img.className + ' shot--none';
    none.setAttribute('aria-hidden', 'true');
    none.textContent = img.getAttribute('data-initials');
    img.replaceWith(none);
  }, true);

  /* --- the team pages wait for the NBA ------------------------------------
     While the six are in high school (before 1997-98) TEAMS is greyed out
     for everyone but the admin, who sees the league as it will be on its
     first opening night (data.teamsYear()). It opens by itself when the
     league's date reaches 1997-98. */
  function teamsLocked() { return EGE.config.year < EGE.timeline.nbaFirst && !EGE.auth.isAdmin(); }
  function teamsOpen() { return 'Opens with the ' + EGE.timeline.seasonLabel(EGE.timeline.nbaFirst) + ' season.'; }
  /* a link to the team pages: its address, or greyed out with none */
  function teamsAttrs(href) {
    return teamsLocked() ? 'role="link" aria-disabled="true" title="' + ui.esc(teamsOpen()) + '"' : 'href="' + href + '"';
  }

  /* --- header ----------------------------------------------------------- */

  var TABS = [
    ['home', '#home', 'HOME'],
    ['players', '#players', 'PLAYERS'],
    ['teams', '#teams', 'TEAMS'],
    ['shop', '#shop', 'SHOP'],
    ['cards', '#cards', 'CARDS']
  ];

  function headerHtml(me, wallet, player) {
    var tabs = TABS.map(function (t) {
      return '<a class="btn" ' + (t[0] === 'teams' ? teamsAttrs(t[1]) : 'href="' + t[1] + '"') + ' data-tab="' + t[0] + '">' + t[2] + '</a>';
    }).join('');

    var right = me
      ? '<a class="wallet" href="#' + me + '" aria-label="Your player page and balance">' +
          '<span class="wallet__avatar" aria-hidden="true">' + ui.esc(player.initials) + '</span>' +
          '<span class="wallet__xp row" style="gap:6px;align-items:center" title="XP: spent on ratings and boosters">' + icon('xp') +
            '<span data-xp>' + EGE.economy.fmtXp(wallet.xp) + '</span></span>' +
          '<span class="wallet__cash row" style="gap:6px;align-items:center" title="Cash: spent on cards">' + icon('cash') +
            '<span data-cash>' + EGE.economy.fmtCash(wallet.cash) + '</span></span></a>' +
        '<button class="btn btn--icon" type="button" data-signout aria-label="Log out" title="Log out">' + icon('log-out') + '</button>'
      : '<form class="search" role="search" data-search>' +
          '<input type="search" name="q" placeholder="Search players, teams" aria-label="Search players and teams"></form>' +
        '<a class="btn btn--orange" href="#login">' + icon('log-in') + 'LOG IN</a>';

    return '<a class="logo" href="#home" aria-label="EGE in the NBA, home">' +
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
            (me ? '<a class="btn-95" href="#' + me + '">My player</a>' : '<a class="btn-95 btn-95--default" href="#login">Log in</a>') +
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
      }).join('') + (me ? '' : '<li class="notif"><span class="notif__text"><b>Log in</b> to see your own alerts: pay, sponsors, boosters.</span></li>');
    });
  }

  var headerWiring = null;     /* aborted when the header is rebuilt */

  function wireHeader(header, me) {
    if (headerWiring) { headerWiring.abort(); }
    headerWiring = new AbortController();
    var on = { signal: headerWiring.signal };
    var bell = header.querySelector('.bell');
    header.querySelector('[data-bell-read]').addEventListener('click', function () {
      data.markNotificationsRead(me).then(function () { return fillBell(header, me); });
    });
    /* close the pop-up on a click elsewhere, on Escape, or on a link in it */
    document.addEventListener('click', function (e) {
      if (bell.open && (!bell.contains(e.target) || e.target.closest('.bell__pop a'))) { bell.open = false; }
    }, on);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && bell.open) { bell.open = false; bell.querySelector('summary').focus(); }
    }, on);
    var search = header.querySelector('[data-search]');
    if (search) {
      search.addEventListener('submit', function (e) {
        e.preventDefault();
        var q = search.elements.q.value.trim();
        location.hash = '#players' + (q ? '/' + encodeURIComponent(q) : '');
      });
    }
    var out = header.querySelector('[data-signout]');
    if (out) {
      out.addEventListener('click', function () {
        out.disabled = true;
        /* live: js/neon.js tells everyone (onAuth below redraws) */
        EGE.auth.signOut().then(function () {
          if (!(EGE.neon && EGE.neon.live)) { return refresh().then(function () { EGE.router.go(); }); }
        });
      });
    }
  }

  /* which tab is lit, and the footer's task name */
  function markTab(tab, label) {
    document.querySelectorAll('.site-nav [data-tab]').forEach(function (a) {
      if (a.getAttribute('data-tab') === tab && a.hasAttribute('href')) { a.setAttribute('aria-current', 'page'); } else { a.removeAttribute('aria-current'); }
    });
    var task = document.querySelector('.taskbar__task');
    if (task) { task.textContent = 'EGE_NBA.EXE · ' + label.toUpperCase(); }
    var bell = document.querySelector('.bell');
    if (bell) { bell.open = false; }
  }

  /* --- ticker and footer ----------------------------------------------- */

  function fillTicker(el) {
    return data.ticker().then(function (items) {
      el.innerHTML = '<span>*** ' + items.map(ui.esc).join(' *** ') + ' ***</span>';
    });
  }

  function footerHtml(season) {
    return '<a class="btn-95 taskbar__start" href="#home">Start</a>' +
      '<span class="taskbar__task">EGE_NBA.EXE</span>' +
      '<span class="taskbar__links"><a href="#timeline">Timeline</a>' + (EGE.config.year <= EGE.timeline.classOf - 1 ? '<a href="#camps">Camps</a>' : '') + '<a ' + teamsAttrs('#teams/standings') + '>League</a><a href="#scores">Scores</a><a href="#home/news">Media</a><a href="#ratings">Ratings</a>' + (EGE.auth.isAdmin() ? '<a href="#admin" title="XP, cash, Rep, ratings, the date (admins)">Admin</a><a href="#office" title="Drafts, trades and free agency in a test league (admins)">Office</a>' : '') +
      (EGE.config.demo ? '<a href="#" data-reset title="Clears purchases, boosters and cards saved in this browser">Reset sample data</a>' : '') +
      '</span>' + (EGE.neon && EGE.neon.live ? '<span class="taskbar__save" data-save role="status" aria-live="polite"></span>' : '') +
      '<a class="taskbar__tray" href="#timeline" title="' + ui.esc((EGE.config.demo ? 'Preview: ' + season.preview + '. ' : '') + 'See the timeline') + '">' +
        ui.esc(season.dateLabel.toUpperCase() + ' · ' + (season.inSeason ? 'WK ' + season.week : season.phase)) + '</a>';
  }

  /* the bar across the top while the admin is in his test league: which one
     he's looking at, and the way out */
  function testBar() {
    var el = document.querySelector('.test-bar');
    if (!el) { return; }
    el.hidden = !data.testing();
    if (el.hidden) { el.innerHTML = ''; return; }
    var lg = EGE.testLeague.league();
    el.innerHTML = '<b class="test-bar__name">TEST LEAGUE</b><span>' + EGE.timeline.seasonLabel(lg.year) + ' · ' + ui.esc(EGE.timeline.fmt(EGE.timeline.parse(EGE.office.when(lg)))) + '</span>' +
      '<span class="test-bar__go"><a class="btn-95 btn-95--sm" href="#office">Office</a><button class="btn-95 btn-95--sm" type="button" data-leave>Leave</button></span>';
    el.querySelector('[data-leave]').addEventListener('click', function () {
      EGE.testLeague.stop().then(refresh).then(function () { EGE.router.go(); });
    });
  }

  /* --- start ------------------------------------------------------------ */

  function refreshWallet(me) {
    if (!me) { return Promise.resolve(null); }
    return data.getWallet(me).then(function (w) {
      document.querySelectorAll('[data-xp]').forEach(function (el) { el.textContent = EGE.economy.fmtXp(w.xp); });
      document.querySelectorAll('[data-cash]').forEach(function (el) { el.textContent = EGE.economy.fmtCash(w.cash); });
      return w;
    });
  }

  /* the save light in the footer (live only) */
  function showSave() {
    var el = document.querySelector('[data-save]');
    if (!el || !EGE.neon) { return; }
    var s = EGE.neon.status;
    el.className = 'taskbar__save taskbar__save--' + s;
    el.textContent = s === 'saving' ? 'SAVING…' : s === 'error' ? 'NOT SAVED' : s === 'saved' ? 'SAVED' : s === 'offline' ? 'OFFLINE' : 'ONLINE';
    el.title = s === 'error' || s === 'offline' ? EGE.neon.statusWhy : 'Your changes go to the database as you make them.';
  }
  if (EGE.neon) {
    EGE.neon.onStatus(function (s, why) {
      showSave();
      if (s === 'error' && why) { ui.toast('Database', ui.esc(why), 'warning'); }
    });
    /* who you are changed (logged out in another tab, the login ran out,
       logged in elsewhere): the header and the page again. The login page
       goes on by itself after a login. */
    EGE.neon.onAuth(function (why) {
      if (why === 'login') { return; }
      refresh().then(function () {
        if (EGE.router) { EGE.router.go(); }
        if (why === 'expired') { ui.toast('Logged out', 'Your login ran out. Log in again to keep going.', 'log-in'); }
      });
    });
    /* new saves or a new week from somewhere else: the header now; the page
       too if the league's date moved (a week was published) */
    var drawnOn = null;
    EGE.neon.onChange(function (local) {
      if (!built) { return; }
      var moved = drawnOn !== null && drawnOn !== String(EGE.config.date && EGE.config.date.getTime());
      /* (a change made on this page redraws it itself) */
      refresh().then(function () { if (moved && !local && EGE.router) { EGE.router.go(); } });
    });
  }

  var ctx = { me: null, wallet: null, player: null, season: null };
  var built = false;
  var refreshing = null;

  /* (re)build the header for whoever is logged in; the ticker and footer only once */
  function refresh() {
    if (refreshing) { return refreshing; }
    refreshing = build().then(function (c) { refreshing = null; return c; }, function (err) { refreshing = null; throw err; });
    return refreshing;
  }
  function build() {
    var me = EGE.auth.current();
    var header = document.querySelector('.site-header');
    var who = me ? Promise.all([data.getWallet(me), data.getPlayer(me)]) : Promise.resolve([null, null]);
    return Promise.all([who, data.season()]).then(function (res) {
      ctx.me = me;
      ctx.wallet = res[0][0];
      ctx.player = res[0][1];
      ctx.season = res[1];
      header.innerHTML = headerHtml(me, ctx.wallet, ctx.player);
      wireHeader(header, me);
      fillBell(header, me);
      if (!built) {
        built = true;
        var ticker = document.querySelector('.ticker');
        if (ticker) { fillTicker(ticker); }
      }
      /* the footer again: its Sim link is for admins only */
      var footer = document.querySelector('.taskbar');
      if (footer) {
        footer.innerHTML = footerHtml(ctx.season);
        var reset = footer.querySelector('[data-reset]');
        if (reset) {
          reset.addEventListener('click', function (e) {
            e.preventDefault();
            data.resetDemo().then(function () { location.reload(); });
          });
        }
        showSave();
      }
      testBar();
      if (typeof drawnOn !== 'undefined') { drawnOn = String(EGE.config.date && EGE.config.date.getTime()); }
      return ctx;
    }, function (err) {
      /* sample mode: a saved login for a player that isn't one of the six */
      if (me && !(EGE.neon && EGE.neon.live)) { return EGE.auth.signOut().then(build); }
      throw err;
    });
  }

  EGE.shell = {
    ctx: ctx,
    refresh: refresh,
    refreshWallet: refreshWallet,
    testBar: testBar,
    markTab: markTab,
    teamsLocked: teamsLocked
  };

  /* pages register themselves here; js/router.js draws them
     EGE.view('shop', { title: 'Shop', tab: 'shop', mount: function (ctx, arg, signal) { ... } }) */
  var views = {};
  EGE.view = function (name, def) { views[name] = def; };
  EGE.views = views;
}());
