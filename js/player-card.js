/* ==========================================================================
   EGE in the NBA: a player's card, PLAYER.EXE, in a pop-up
   Anything with data-player="<id>" opens it when it's clicked, for the
   season in the nearest data-year (ui.playerLink writes the button;
   data-team: the team it's about, for a player who had two in 1996-97):
   his picture, overall and facts, his seasons, his contract, his team's
   last five games and all 45 ratings. What it shows comes from
   EGE.data.playerCard; what he could become stays hidden. The six have
   pages of their own, so they go there instead.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var A = EGE.attributes;
  var X = EGE.economy;
  var T = EGE.timeline;

  function fact(label, value) { return value ? '<div class="fact"><span class="fact__label">' + label + '</span><span class="fact__value">' + ui.esc(value) + '</span></div>' : ''; }
  function inches(n) { return n ? Math.floor(n / 12) + '-' + (n % 12) : ''; }
  function seasons(n) { return n + (n === 1 ? ' season' : ' seasons'); }

  /* picture, name, overall, who he is */
  function top(c) {
    var p = c.p;
    var b = c.bio || {};
    var pos2 = p.pos2 === undefined ? A.secondPosition(p.ratings, p.pos) : p.pos2;
    var draft = p.drafted ? p.drafted.year + ' · Rd ' + p.drafted.round + ', No. ' + p.drafted.pick
      /* from 1998 on the drafts are ours: his real one doesn't count */
      : (b.pick && b.draftYear <= T.nbaFirst ? b.draftYear + ' · No. ' + b.pick : (c.bio ? 'Undrafted' : ''));
    if (c.prospect) { draft = String(c.prospect); }
    var team = c.team
      ? '<a class="pfile__team" href="#team/' + EGE.franchises.code(c.team.id, c.year) + '">' + ui.teamLogo(c.team.id, c.year) + ui.esc(c.team.full) + '</a>'
      : '<span class="pfile__team">' + (c.prospect ? 'Draft prospect' : 'Free agent') + '</span>';
    return '<div class="pfile__top"><div class="pfile__shot">' + ui.headshot(p, 'lg') + '</div>' +
      '<div class="pfile__who"><div class="pfile__head"><div class="pfile__names"><h2 class="pfile__name" id="pfile-name">' + ui.esc(p.name) + '</h2>' + team + '</div>' + ui.tier(p.ovr, 'lg') + '</div>' +
      '<div class="facts">' + fact('POSITION', p.pos + (pos2 ? ' / ' + pos2 : '')) + fact('AGE', p.age) + fact('HEIGHT', inches(b.height)) + fact('WEIGHT', b.weight ? b.weight + ' lb' : '') +
      fact(b.college ? 'COLLEGE' : 'COUNTRY', b.college || b.country) + fact('DRAFT', draft) + '</div>' +
      /* the admin's (js/editor.js) */
      (c.edit ? '<div class="row"><button class="btn-95 btn-95--sm" type="button" data-edit>Edit player</button></div>' : '') + '</div></div>';
  }

  /* a row a season, the playoffs under the regular season */
  var COLS = [['pts', 'PPG'], ['reb', 'RPG'], ['ast', 'APG'], ['stl', 'SPG'], ['blk', 'BPG'], ['tov', 'TOPG']];
  function statRow(y, s) {
    var pct = function (m, a) { return '<td class="num">' + (a ? (m / a * 100).toFixed(1) : '—') + '</td>'; };
    return '<tr><th scope="row" class="nowrap">' + T.seasonLabel(y.year) + '</th><td>' + ui.esc(y.team) + '</td><td class="num">' + s.g + '</td><td class="num">' + (s.gs || 0) + '</td>' +
      COLS.map(function (c) { return '<td class="num">' + ((c[0] === 'reb' ? s.oreb + s.dreb : s[c[0]]) / s.g).toFixed(1) + '</td>'; }).join('') +
      pct(s.fgm, s.fga) + pct(s.tpm, s.tpa) + pct(s.ftm, s.fta) + '</tr>';
  }
  function stats(c) {
    function rows(part) { return c.seasons.filter(function (y) { return y[part] && y[part].g; }).map(function (y) { return statRow(y, y[part]); }); }
    var rs = rows('rs');
    var po = rows('po');
    if (!rs.length && !po.length) { return '<p class="pfile__none">No games yet.</p>'; }
    return '<div class="well table-wrap"><table class="table-95 table-95--compact"><thead><tr><th scope="col">SEASON</th><th scope="col">TEAM</th><th scope="col" class="num">GP</th><th scope="col" class="num">GS</th>' +
      COLS.map(function (x) { return x[1]; }).concat(['FG%', '3P%', 'FT%']).map(function (x) { return '<th scope="col" class="num">' + x + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rs.join('') + (po.length ? '<tr class="group-row"><td colspan="13">PLAYOFFS</td></tr>' + po.join('') : '') + '</tbody></table></div>';
  }

  function contract(c) {
    if (!c.team) {
      return '<p class="pfile__none">No team. Asks for ' + X.fmtMillions(c.asks.aav) + ' a season, for ' + seasons(c.asks.years) + '.</p>';
    }
    var s = X.capSheet([c.p], c.year);
    var pay = s.rows[0].pay;
    var n = pay.filter(Boolean).length;
    return '<div class="facts">' + pay.slice(0, n).map(function (m, i) { return fact(T.seasonLabel(s.years[i]), X.fmtMillions(m)); }).join('') +
      fact(T.seasonLabel(c.year + n), 'Free agent') + '</div>';
  }

  /* his team's last five games, newest first */
  function recent(c) {
    if (!c.recent.length) { return '<p class="pfile__none">No games yet.</p>'; }
    return '<div class="well table-wrap"><table class="table-95 table-95--compact box-95"><thead><tr><th scope="col">GAME</th>' + ui.statHead() + '</tr></thead><tbody>' +
      c.recent.map(function (g) {
        var text = g.date + ' ' + (g.home ? 'vs ' : '@ ') + g.opp + ', ' + (g.won ? 'W ' : 'L ') + g.score + (g.ot ? ' OT' : '');
        return '<tr><th scope="row" class="nowrap"><a href="#game/' + ui.esc(g.id) + '">' + ui.esc(text) + '</a></th>' +
          (g.box && g.box.sec > 0 ? ui.statCells(g.box) : '<td class="muted" colspan="' + ui.STAT_COLS.length + '">' + (g.gone ? '—' : 'Did not play') + '</td>') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  /* the seven groups in three columns about as tall as each other */
  function attributes(p) {
    var cols = [0, 1, 2].map(function () { return { n: 0, groups: [] }; });
    A.groups.slice().sort(function (a, b) { return b.items.length - a.items.length; }).forEach(function (g) {
      var c = cols.slice().sort(function (a, b) { return a.n - b.n; })[0];
      c.n += g.items.length;
      c.groups.push(g);
    });
    function group(g) {
      return '<div class="ratings pfile__group"><span class="ratings__group">' + ui.esc(g.label.toUpperCase()) + '</span>' + g.items.map(function (a) {
        var n = p.ratings[a.key];
        var b = A.band(n);
        return '<span class="pfile__attr" title="' + ui.esc(a.about || '') + '">' + ui.esc(a.label) + '</span><span class="bar"><span class="bar__fill" style="width:' + n + '%"></span></span>' +
          '<span class="ratings__num band--' + b.key + '" title="' + ui.esc(b.label) + '">' + n + '</span>';
      }).join('') + '</div>';
    }
    return '<div class="pfile__attrs">' + cols.map(function (c) { return '<div>' + c.groups.map(group).join('') + '</div>'; }).join('') + '</div>';
  }

  function section(title, html) { return '<section class="pfile__part"><h3 class="pfile__title">' + title + '</h3>' + html + '</section>'; }

  function open(id, year, team) {
    if (EGE.sample.players.some(function (x) { return x.id === id; })) { location.hash = '#' + id; return; }
    EGE.data.playerCard(id, year, team).then(function (c) {
      var box = ui.popup('PLAYER.EXE', top(c) + (c.prospect ? '' : section('STATS', stats(c))) +
        /* nobody wrote down 1996-97's contracts and box scores */
        (c.past || c.prospect ? '' : section('CONTRACT', contract(c) + (c.undo ? '<button class="btn-95 btn-95--sm" type="button" data-undo>Take back the signing</button>' : '') +
          /* the league office (js/pages/office.js), in the admin's test league */
          (c.office ? '<div class="row" style="gap:8px"><a class="btn-95 btn-95--sm" href="#office/trades/' + c.team.id + '/' + ui.esc(id) + '">Trade</a><button class="btn-95 btn-95--sm" type="button" data-release>Release</button></div>' : '')) + section('LAST 5 GAMES', recent(c))) +
        section('ATTRIBUTES', attributes(c.p)), 'pfile');
      box.setAttribute('aria-labelledby', 'pfile-name');
      var edit = box.querySelector('[data-edit]');
      if (edit) { edit.addEventListener('click', function () { box.close(); EGE.editor.player(c); }); }
      var release = box.querySelector('[data-release]');
      if (release) {
        release.addEventListener('click', function () {
          if (!release.hasAttribute('data-sure')) { release.setAttribute('data-sure', ''); release.textContent = 'Click again to release him'; return; }
          release.disabled = true;
          EGE.testLeague.act('release', id).then(function () {
            box.close();
            EGE.router.go();
            ui.toast('LEAGUE_OFFICE.EXE', 'The ' + ui.esc(c.team.name) + ' released ' + ui.esc(c.p.name) + '.', 'teams');
          }).catch(function (err) { release.disabled = false; ui.toast('ERROR.EXE', ui.esc(err.message)); });
        });
      }
      var undo = box.querySelector('[data-undo]');
      if (undo) {
        undo.addEventListener('click', function () {
          undo.disabled = true;
          EGE.data.undoSigning(id).then(function () {
            box.close();
            EGE.router.go();
            ui.toast('FREE_AGENTS.EXE', ui.esc(c.p.name) + ' is a free agent again.', 'teams');
          }).catch(function (err) { undo.disabled = false; ui.toast('ERROR.EXE', ui.esc(err.message)); });
        });
      }
    }).catch(function (err) { ui.toast('ERROR.EXE', ui.esc(err.message)); });
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-player]');
    if (!el) { return; }
    var y = el.closest('[data-year]');
    var t = el.closest('[data-team]');
    open(el.getAttribute('data-player'), y ? Number(y.getAttribute('data-year')) : EGE.data.teamsYear(), t ? t.getAttribute('data-team') : null);
  });

  EGE.playerCard = { open: open };
}());
