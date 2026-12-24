/* ==========================================================================
   EGE in the NBA: the admin's changes to a team, in pop-ups
     EGE.editor.player(c)      EDIT_PLAYER.EXE, from his card (c is what
                               EGE.data.playerCard gives): his overall, his
                               positions, his contract and all 45 ratings.
                               Another overall moves every rating with it;
                               another rating gives another overall
     EGE.editor.lineup(t)      LINEUP.EXE, from the team page: everyone's
                               overall at all five positions. A click puts
                               him there; whoever he pushes out takes his old
                               spot, or sits down
     EGE.editor.sign(t, year)  FREE_AGENTS.EXE: who has no team this season,
                               what he asks for, and a button to sign him
   Admins only, this season only (EGE.data.changesClosed), in the test league
   or the real one. A change counts from the next two weeks on.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var A = EGE.attributes;
  var esc = ui.esc;
  var SPOTS = A.positions;

  /* save, close, draw the page again. A mistake stays on the screen */
  function save(box, fn, said) {
    var off = box.querySelectorAll('button, input, select');
    off.forEach(function (b) { b.disabled = true; });
    return fn().then(function (res) {
      box.close();
      EGE.router.redraw();
      ui.toast('SAVED.EXE', said + (res && res.dropped ? ' Simulate the next two weeks again: they were played without this.' : ''), 'teams');
    }).catch(function (err) {
      off.forEach(function (b) { b.disabled = false; });
      ui.toast('ERROR.EXE', esc(err.message));
    });
  }
  function options(list, on) { return list.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === on ? ' selected' : '') + '>' + o[1] + '</option>'; }).join(''); }

  /* --- a player --------------------------------------------------------------------------- */

  /* these ratings, all moved until they make this overall. A point on all 45
     can be more than one overall: then one at a time, until it's exact */
  function toward(r, ovr) {
    var out = EGE.real.shiftTo(r, ovr);
    var now = A.overall(out);
    var step = now < ovr ? 1 : -1;
    for (var i = 0; i < A.list.length * 12 && A.overall(out) !== ovr; i += 1) {
      var k = A.list[i % A.list.length].key;
      var was = out[k];
      out[k] = A.clamp(was + step);
      if ((A.overall(out) - ovr) * step > 0) { out[k] = was; }
    }
    return out;
  }

  function player(c) {
    var p = c.p;
    var had = { pos: p.pos, pos2: (p.pos2 === undefined ? A.secondPosition(p.ratings, p.pos) : p.pos2) || '' };
    var r = Object.assign({}, p.ratings);
    var base = r;         /* what another overall shifts: his ratings as last set one by one */
    var spots = SPOTS.map(function (s) { return [s, s]; });
    var paid = p.contract && p.contract.years > 0;
    function num(attr, value, min, max, step) {
      return '<input class="field-95" type="number" inputmode="' + (step ? 'decimal' : 'numeric') + '" ' + attr + ' min="' + min + '" max="' + max + '"' + (step ? ' step="' + step + '"' : '') + ' value="' + value + '">';
    }
    var cols = [0, 1, 2].map(function () { return { n: 0, html: '' }; });
    A.groups.slice().sort(function (a, b) { return b.items.length - a.items.length; }).forEach(function (g) {
      var col = cols.slice().sort(function (a, b) { return a.n - b.n; })[0];
      col.n += g.items.length;
      col.html += '<fieldset class="edit__group"><legend>' + esc(g.label.toUpperCase()) + '</legend>' + g.items.map(function (a) {
        return '<label class="edit__attr" title="' + esc(a.about || '') + '"><span>' + esc(a.label) + '</span>' + num('data-r="' + a.key + '"', r[a.key], A.min, A.max) + '</label>';
      }).join('') + '</fieldset>';
    });
    var box = ui.popup('EDIT_PLAYER.EXE', '<div class="edit__top">' + ui.headshot(p) + '<h2 class="edit__name" id="edit-name">' + esc(p.name) + '</h2><span data-tier></span></div>' +
      '<div class="edit__facts"><label>Overall ' + num('data-ovr', p.ovr, A.min, A.max) + '</label>' +
      '<label>Position <select class="field-95" data-pos1>' + options(spots, had.pos) + '</select></label>' +
      '<label>Second position <select class="field-95" data-pos2>' + options([['', 'None']].concat(spots), had.pos2) + '</select></label>' +
      (paid ? '<label>Salary ($M) ' + num('data-aav', p.contract.aav, 0.1, 99, 0.01) + '</label><label>Seasons left ' + num('data-years', p.contract.years, 1, 6) + '</label>' : '') + '</div>' +
      '<div class="edit__attrs">' + cols.map(function (x) { return '<div>' + x.html + '</div>'; }).join('') + '</div>' +
      '<div class="toolbar-95 edit__foot"><button class="btn-95 btn-95--default" type="button" data-save>Save</button><button class="btn-95" type="button" data-again>Start again</button><button class="btn-95 ml-auto" type="button" data-close>Cancel</button></div>', 'edit');
    box.setAttribute('aria-labelledby', 'edit-name');
    var q = function (s) { return box.querySelector(s); };
    /* every number on the screen, except the one he's typing in */
    function show(but) {
      var ovr = A.overall(r);
      q('[data-tier]').innerHTML = ui.tier(ovr, null);
      if (but !== q('[data-ovr]')) { q('[data-ovr]').value = ovr; }
      box.querySelectorAll('[data-r]').forEach(function (el) {
        var k = el.getAttribute('data-r');
        if (el !== but) { el.value = r[k]; }
        el.classList.toggle('is-changed', r[k] !== p.ratings[k]);
      });
    }
    function between(el, lo, hi) { var n = Number(el.value); return el.value !== '' && isFinite(n) && n >= lo && n <= hi ? n : null; }
    box.addEventListener('input', function (e) {
      var el = e.target;
      var n;
      if (el.hasAttribute('data-ovr')) {
        n = between(el, A.min, A.max);
        if (n !== null) { r = Math.round(n) === A.overall(base) ? base : toward(base, Math.round(n)); show(el); }
      } else if (el.hasAttribute('data-r')) {
        n = between(el, A.min, A.max);
        if (n !== null) { r = Object.assign({}, r); r[el.getAttribute('data-r')] = Math.round(n); base = r; show(el); }
      }
    });
    /* left empty or out of range: back to what it was */
    box.addEventListener('change', function (e) {
      if (e.target.hasAttribute('data-ovr') || e.target.hasAttribute('data-r')) { show(); }
      if (e.target.hasAttribute('data-pos1') || e.target.hasAttribute('data-pos2')) {
        if (q('[data-pos1]').value === q('[data-pos2]').value) { q('[data-pos2]').value = ''; }
      }
    });
    box.addEventListener('click', function (e) {
      if (e.target.closest('[data-again]')) {
        r = base = Object.assign({}, p.ratings);
        q('[data-pos1]').value = had.pos;
        q('[data-pos2]').value = had.pos2;
        if (paid) { q('[data-aav]').value = p.contract.aav; q('[data-years]').value = p.contract.years; }
        show();
      }
      if (e.target.closest('[data-save]')) {
        var set = {};
        var keys = Object.keys(r).filter(function (k) { return r[k] !== p.ratings[k]; });
        if (keys.length) { set.r = {}; keys.forEach(function (k) { set.r[k] = r[k]; }); }
        if (q('[data-pos1]').value !== had.pos || q('[data-pos2]').value !== had.pos2) { set.pos = q('[data-pos1]').value; set.pos2 = q('[data-pos2]').value || null; }
        if (paid) {
          var aav = between(q('[data-aav]'), 0.1, 99);
          var years = between(q('[data-years]'), 1, 6);
          if (aav === null || years === null) { ui.toast('ERROR.EXE', 'A contract is $0.1M to $99M, for 1 to 6 seasons.'); return; }
          aav = Math.round(aav * 100) / 100;
          years = Math.round(years);
          if (aav !== p.contract.aav || years !== p.contract.years) { set.aav = aav; set.years = years; }
        }
        var said = EGE.office.changes(p, set);
        if (!said.length) { box.close(); return; }
        save(box, function () { return EGE.data.editPlayer(p.id, set); }, esc(p.name + ': ' + said.join(', ') + '.'));
      }
    });
    show();
  }

  /* --- a starting five ---------------------------------------------------------------------- */

  function lineup(t) {
    var G = EGE.game;
    var men = t.roster.slice().sort(function (a, b) { return b.ovr - a.ovr; });
    var at = {};
    men.forEach(function (p) { at[p.id] = SPOTS.map(function (s) { return A.overall(p.ratings, s); }); });
    function ids(start) { return G.rotation(t.roster, start).slice(0, 5).map(function (p) { return p.id; }); }
    var auto = ids(null);
    var five = ids(t.start);
    var box = ui.popup('LINEUP.EXE', '<ol class="plain five__now" data-now></ol>' +
      '<div class="well table-wrap five__list"><table class="table-95 table-95--compact"><thead><tr><th scope="col">PLAYER</th>' + SPOTS.map(function (s) { return '<th scope="col" class="is-mid">' + s + '</th>'; }).join('') + '</tr></thead><tbody data-men></tbody></table></div>' +
      '<div class="toolbar-95 edit__foot"><button class="btn-95 btn-95--default" type="button" data-save>Save</button><button class="btn-95" type="button" data-auto>Coach\'s pick</button><button class="btn-95 ml-auto" type="button" data-close>Cancel</button></div>', 'five');
    var q = function (s) { return box.querySelector(s); };
    function draw() {
      q('[data-now]').innerHTML = five.map(function (id, k) {
        var p = men.filter(function (x) { return x.id === id; })[0];
        return '<li><span class="five__pos">' + SPOTS[k] + '</span><b>' + esc(p.name) + '</b>' + ui.tier(at[id][k], 'sm', false) + '</li>';
      }).join('');
      q('[data-men]').innerHTML = men.map(function (p) {
        var starts = five.indexOf(p.id);
        return '<tr' + (starts === -1 ? '' : ' class="is-in"') + '><th scope="row"><span class="five__who"><b>' + esc(p.name) + '</b><span>' + p.pos + (p.pos2 ? '/' + p.pos2 : '') + ' · ' + p.ovr + '</span></span></th>' + SPOTS.map(function (s, k) {
          var own = p.pos === s || p.pos2 === s;
          return '<td class="is-mid"><button type="button" class="five__at' + (own ? ' is-own' : '') + '" data-id="' + esc(p.id) + '" data-k="' + k + '" aria-pressed="' + (starts === k) + '" aria-label="' + esc(p.name) + ' at ' + s + ', ' + at[p.id][k] + '">' + at[p.id][k] + '</button></td>';
        }).join('') + '</tr>';
      }).join('');
    }
    box.addEventListener('click', function (e) {
      var b = e.target.closest('.five__at');
      if (b) {
        var id = b.getAttribute('data-id');
        var k = Number(b.getAttribute('data-k'));
        var was = five.indexOf(id);
        if (was !== -1) { five[was] = five[k]; }
        five[k] = id;
        draw();
        Array.prototype.filter.call(box.querySelectorAll('.five__at'), function (x) { return x.getAttribute('data-id') === id && Number(x.getAttribute('data-k')) === k; })[0].focus({ preventScroll: true });
      }
      if (e.target.closest('[data-auto]')) { five = auto.slice(); draw(); }
      if (e.target.closest('[data-save]')) {
        var same = five.join() === ids(t.start).join();
        if (same) { box.close(); return; }
        var own = five.join() === auto.join();
        save(box, function () { return EGE.data.setLineup(t.id, own ? null : five); }, own ? 'The ' + esc(t.name) + (/s$/.test(t.name) ? '\'' : '\'s') + ' coach picks the starters again.' : 'The ' + esc(t.name) + ' have a new starting five.');
      }
    });
    draw();
  }

  /* --- free agents (the admin's) --------------------------------------------------------
     who has no team this season, what he asks for, and a button to sign
     him. A full roster has to release someone for him */
  var faSort = { key: 'ovr', down: true };
  var UP = { name: 1, pos: 1 };     /* these start with A, or the point guards */
  function sign(t, year) {
    EGE.data.freeAgents(year).then(function (list) {
      var s = EGE.economy.capSheet(t.roster, year);
      var room = Math.round((s.cap - s.payroll) * 10) / 10;
      var full = t.roster.length >= EGE.real.maxRoster;
      var box = ui.popup('FREE_AGENTS.EXE', '<div class="toolbar-95">' +
        '<label>Find <input class="field-95" type="search" data-fa-find autocomplete="off"></label>' +
        '<label>Position <select class="field-95" data-fa-pos><option value="">All</option>' + SPOTS.map(function (p) { return '<option>' + p + '</option>'; }).join('') + '</select></label>' +
        (full ? '<label>Release <select class="field-95" data-fa-out>' + t.roster.slice().sort(function (a, b) { return a.ovr - b.ovr; }).map(function (p) {
          return '<option value="' + esc(p.id) + '">' + esc(p.name) + ' (' + p.pos + ', ' + p.ovr + ')</option>';
        }).join('') + '</select></label>' : '') + '</div>' +
        '<p class="fa-note"><span>Roster: <b>' + t.roster.length + ' of ' + EGE.real.maxRoster + '</b></span><span>' + (room < 0 ? 'Over the cap by' : 'Cap room:') + ' <b' + (room < 0 ? ' class="cap-meter__note--bad"' : '') + '>' + EGE.economy.fmtMillions(Math.abs(room)) + '</b></span></p>' +
        '<div class="well table-wrap fa-list"><table class="table-95 table-95--hover table-95--compact stat-table" data-year="' + year + '"></table></div>', 'fa');
      var $q = function (sel) { return box.querySelector(sel); };
      var COLS = [['ovr', 'OVR'], ['pos', 'POS'], ['age', 'AGE'], ['aav', 'ASKS']];
      function value(a, key) { return key === 'aav' ? a.aav : (key === 'pos' ? SPOTS.indexOf(a.p.pos) : a.p[key]); }
      function draw() {
        var find = $q('[data-fa-find]').value.trim().toLowerCase();
        var pos = $q('[data-fa-pos]').value;
        var rows = list.filter(function (a) { return a.p.name.toLowerCase().indexOf(find) !== -1 && (!pos || a.p.pos === pos || a.p.pos2 === pos); }).sort(function (a, b) {
          var d = faSort.key === 'name' ? a.p.name.localeCompare(b.p.name) : value(a, faSort.key) - value(b, faSort.key);
          return (faSort.down ? -d : d) || b.p.ovr - a.p.ovr;
        });
        var head = function (key, label, cls) {
          var on = faSort.key === key;
          return '<th scope="col"' + (cls ? ' class="' + cls + '"' : '') + (on ? ' aria-sort="' + (faSort.down ? 'descending' : 'ascending') + '"' : '') + '><button type="button" class="sort-95" data-sort="' + key + '">' + label +
            '<span class="sort-95__dir" aria-hidden="true">' + (on ? (faSort.down ? '▼' : '▲') : '') + '</span></button></th>';
        };
        $q('table').innerHTML = '<thead><tr>' + head('name', 'PLAYER') + COLS.map(function (c) { return head(c[0], c[1], c[0] === 'age' || c[0] === 'aav' ? 'num' : 'is-mid'); }).join('') + '<th scope="col"></th></tr></thead><tbody>' +
          (rows.map(function (a) {
            return '<tr><th scope="row">' + ui.playerLink(a.p, ui.headshot(a.p) + '<span>' + esc(a.p.name) + '</span>', 'stat-table__who') + '</th><td class="is-mid">' + ui.tier(a.p.ovr, 'sm', false) + '</td>' +
              '<td class="is-mid nowrap">' + a.p.pos + (a.p.pos2 ? '/' + a.p.pos2 : '') + '</td><td class="num">' + a.p.age + '</td>' +
              '<td class="num nowrap">' + EGE.economy.fmtMillions(a.aav) + ' <span class="fa-yrs">' + a.years + (a.years === 1 ? ' yr' : ' yrs') + '</span></td><td><button type="button" class="btn-95 btn-95--sm" data-sign="' + esc(a.p.id) + '" aria-label="Sign ' + esc(a.p.name) + '">Sign</button></td></tr>';
          }).join('') || '<tr><td colspan="6" class="muted">Nobody.</td></tr>') + '</tbody>';
      }
      $q('.toolbar-95').addEventListener('input', draw);
      $q('table').addEventListener('click', function (e) {
        var by = e.target.closest('[data-sort]');
        var pick = e.target.closest('[data-sign]');
        if (by) {
          var key = by.getAttribute('data-sort');
          faSort = { key: key, down: faSort.key === key ? !faSort.down : !UP[key] };
          draw();
          $q('[data-sort="' + key + '"]').focus({ preventScroll: true });
        }
        if (pick) {
          var a = list.filter(function (x) { return x.p.id === pick.getAttribute('data-sign'); })[0];
          var out = full ? $q('[data-fa-out]') : null;
          var gone = out ? t.roster.filter(function (p) { return p.id === out.value; })[0] : null;
          box.querySelectorAll('[data-sign]').forEach(function (b) { b.disabled = true; });
          EGE.data.signPlayer(t.id, a.p.id, gone ? gone.id : null).then(function (res) {
            box.close();
            EGE.router.redraw();
            ui.toast('FREE_AGENTS.EXE', 'The ' + esc(t.name) + ' signed ' + esc(a.p.name) + (gone ? ' and released ' + esc(gone.name) : '') + '.' +
              (res.dropped ? ' Simulate the next two weeks again: they were played without him.' : ''), 'teams');
          }).catch(function (err) {
            box.querySelectorAll('[data-sign]').forEach(function (b) { b.disabled = false; });
            ui.toast('ERROR.EXE', esc(err.message));
          });
        }
      });
      draw();
    });
  }

  EGE.editor = { player: player, lineup: lineup, sign: sign };
}());
