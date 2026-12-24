/* ==========================================================================
   EGE in the NBA: the playoff bracket, drawn (PLAYOFFS.EXE on Teams).
     EGE.bracket.draw(b)   b: data.bracket(year); returns HTML

   A hardwood floor from above, 16-bit style: the East comes in from the
   left and the West from the right (like the standings above it), to the
   scoreboard that hangs over center court, and the trophy. Every team is a
   Win95 plate with its seed, its logo that season and an LED with the games
   it won: green for who went through, red for who went home. The champion's
   road is lit.
   Until the playoffs start it's a preview: a team is a gray ghost while it
   could still miss them, in color once it's in, and its seed lights up once it
   can't change (season.js picture()). The scoreboard loads as the season
   is played.

   All of it is SVG in its own pixels, twice: a wide one, and a tall one
   for phones with the East coming down and the West coming up (css/style.css
   section 28 shows one of them).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;

  var INK = '#14100c';
  var LIT = '#ffd23a';
  var ROAD = '#fff4d6';
  var DARK = '#6d4526';
  var LED = { on: '#39ff6a', out: '#ff5136', live: '#ffb21a' };

  function rect(x, y, w, h, fill, more) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '"' + (more ? ' ' + more : '') + '/>';
  }
  function text(x, y, size, fill, words, anchor, thin) {
    return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" fill="' + fill + '" text-anchor="' + (anchor || 'middle') + '"' + (thin ? ' class="is-thin"' : '') + '>' + ui.esc(words) + '</text>';
  }

  /* a picture made of letters: runs of one letter are one rect */
  function sprite(rows, x, y, px, colors) {
    return rows.map(function (row, j) {
      var out = '';
      for (var i = 0; i < row.length; i += 1) {
        var n = 1;
        while (row[i + n] === row[i]) { n += 1; }
        if (colors[row[i]]) { out += rect(x + i * px, y + j * px, n * px, px, colors[row[i]]); }
        i += n - 1;
      }
      return out;
    }).join('');
  }

  /* the Larry O'Brien trophy, 21 x 34 */
  var TROPHY = [
    '........kkkkk........',
    '......kkwykggkk......',
    '.....kkwyykggokk.....',
    '.....kykyykggkok.....',
    '....kywykykgkgook....',
    '....kyyykykgkgook....',
    '....kkkkkkkkkkkkk....',
    '....kyggkgkgkgoek....',
    '....kgggkgkgkgoek....',
    '.....kgkggkgokek.....',
    '..kkkkkkkkkkkkkkkkk..',
    '..kwyyyggggggggooek..',
    '..kkkkkkkkkkkkkkkkk..',
    '...kygkgykgykgkgok...',
    '...kygkgykgykgkgek...',
    '....kykgykgykgkok....',
    '....kykgykgykgkek....',
    '.....kygkgkgkgok.....',
    '.....kygkgkgkgek.....',
    '......kygkgkgok......',
    '......kygkgkgek......',
    '......kwygggoek......',
    '.......kwygoek.......',
    '.......kwygoek.......',
    '.......kwygoek.......',
    '.......kwygoek.......',
    '......kwyggooek......',
    '......kwyggooek......',
    '.....kwyygggooek.....',
    '....kwyygggggooek....',
    '....kkkkkkkkkkkkk....',
    '...kwyygggggggooek...',
    '...kwyygggggggooek...',
    '...kkkkkkkkkkkkkkk...'
  ];
  var GOLD = { k: '#3a1c00', w: '#fffbe0', y: '#fff08a', g: '#ffd23a', o: '#e0921a', e: '#a85c08' };
  var STEEL = { k: '#26262b', w: '#e2e4ea', y: '#c3c6cf', g: '#a3a7b3', o: '#7f8390', e: '#626672' };

  /* one digit on an LED, seven segments; the dark ones show a little */
  var SEGMENTS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
  function digit(n, x, y, w, h, color) {
    var t = Math.max(2, Math.round(w / 5));
    var m = Math.round((h - t) / 2);
    var at = { a: [t, 0, w - 2 * t, t], g: [t, m, w - 2 * t, t], d: [t, h - t, w - 2 * t, t],
      f: [0, t, t, m - t], b: [w - t, t, t, m - t], e: [0, m + t, t, h - m - 2 * t], c: [w - t, m + t, t, h - m - 2 * t] };
    return 'abcdefg'.split('').map(function (k) {
      var s = at[k];
      return rect(x + s[0], y + s[1], s[2], s[3], n !== null && SEGMENTS[n].indexOf(k) !== -1 ? color : '#2b1f1c');
    }).join('');
  }

  /* what's shared by everything in one drawing */
  function board(b, tall) {
    var id = tall ? 'bkt' : 'bkw';
    var teams = {};
    EGE.franchises.forSeason(b.year).forEach(function (f) { teams[f.id] = f; });

    /* a raised or pressed Win95 box with a hard black edge */
    function bevel(x, y, w, h, face, hi, lo) {
      return rect(x, y, w, h, INK) + rect(x + 2, y + 2, w - 4, h - 4, lo) + rect(x + 2, y + 2, w - 6, h - 6, hi) + rect(x + 4, y + 4, w - 8, h - 8, face);
    }
    function logo(t, x, y, w, h) {
      var f = teams[t.id];
      var file = EGE.logos.src(f.name, b.year);
      return file ? '<image href="' + file + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"/>'
        : text(x + w / 2, y + h / 2 + 6, Math.min(26, Math.round(w / 2.9)), '#26304a', f.abbr);
    }
    function link(t, body, cls) {
      var f = teams[t.id];
      var says = f.full + (t.wins === null ? '' : ', ' + t.wins + (t.wins === 1 ? ' win' : ' wins')) +
        (b.preview ? { open: '', in: ', in the playoffs', set: ', seed set' }[t.sure] : '');
      return '<a href="#team/' + EGE.franchises.code(t.id, b.year) + '" class="' + cls + '" aria-label="' + ui.esc(says) + '"><title>' + ui.esc(says) + '</title>' + body + '</a>';
    }

    /* one team in a series: seed, logo, games won */
    function plate(se, t, x, y, w, h) {
      var led = tall ? 24 : 32;
      var pad = 4;
      var lx = x + w - led - pad;
      if (!t) {
        return bevel(x, y, w, h, '#8f8f8f', '#666666', '#c4c4c4') + rect(x + 4, y + 4, w - 8, h - 8, 'url(#' + id + '-static)', 'opacity=".4"');
      }
      var lost = se.winner && se.winner !== t.id;
      var ghost = b.preview && t.sure === 'open';
      var set = !b.preview || t.sure === 'set';
      var sw = tall ? 13 : 20;
      var color = !se.winner ? LED.live : (lost ? LED.out : LED.on);
      var body = bevel(x, y, w, h, lost ? '#a9a9a9' : '#e6e6e6', lost ? '#cfcfcf' : '#ffffff', '#7c7c7c') +
        (b.preview && set ? rect(x + 4, y + 4, sw, h - 8, '#0b3d18') : '') +
        text(x + 4 + sw / 2, y + h / 2 + (tall ? 5 : 6), tall ? 13 : 16, b.preview && set ? LED.on : (lost ? '#5a5a5a' : '#3a3a3a'), String(t.seed), 'middle', true) +
        '<g class="bracket__logo' + (lost ? ' is-out' : '') + (ghost ? ' is-ghost' : '') + '">' + logo(t, x + 5 + sw, y + 5, w - led - sw - 12, h - 10) + '</g>' +
        rect(lx, y + 4, led, h - 8, '#0c0807') +
        '<g' + (se.started && !se.winner ? ' class="bracket__live"' : '') + '>' +
        digit(t.wins, lx + led / 2 - (tall ? 6 : 8), y + h / 2 - (tall ? 10 : 13), tall ? 12 : 16, tall ? 20 : 26, color) + '</g>' +
        '<rect class="bracket__ring" x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (w - 2) + '" height="' + (h - 2) + '"/>';
      return link(t, body, 'bracket__team');
    }
    /* a series: two plates and their hard shadow; x, y: top left */
    function series(se, x, y, w, h) {
      var a = se.teams[0];
      var z = se.teams[1];
      function one(t) { return t ? teams[t.id].full + (t.wins === null ? '' : ' ' + t.wins) : 'to be decided'; }
      return '<g role="group" aria-label="' + ui.esc(EGE.season.ROUND_NAMES[se.round] + ': ' + one(a) + ', ' + one(z)) + '">' +
        rect(x + 5, y + 5, w, 2 * h - 2, INK, 'opacity=".45"') + plate(se, a, x, y, w, h) + plate(se, z, x, y + h - 2, w, h) + '</g>';
    }

    /* the way from one series to the next: dark until somebody won it, and
       lit all the way for the champion */
    function wire(se, d) {
      var color = !se.winner ? DARK : (se.winner === b.champion ? LIT : ROAD);
      return { lit: se.winner && se.winner === b.champion, svg: '<path d="' + d + '" stroke="' + INK + '" stroke-width="' + (tall ? 8 : 12) + '"/><path d="' + d + '" stroke="' + color + '" stroke-width="' + (tall ? 4 : 6) + '"/>' };
    }
    function wires(list) {
      list.sort(function (p, q) { return (p.lit ? 1 : 0) - (q.lit ? 1 : 0); });
      return '<g fill="none" stroke-linecap="square">' + list.map(function (w) { return w.svg; }).join('') + '</g>';
    }

    /* the scoreboard over center court: the Finals */
    function scoreboard(se, x, y, w, h) {
      var big = tall ? 0.72 : 1;
      var pw = Math.round(118 * big);
      var ph = Math.round(92 * big);
      var top = y + Math.round(44 * big);
      var dw = Math.round(38 * big);
      var dh = Math.round(68 * big);
      function screen(t, sx) {
        if (!t) { return rect(sx, top, pw, ph, INK) + rect(sx + 3, top + 3, pw - 6, ph - 6, '#2a2f45') + rect(sx + 3, top + 3, pw - 6, ph - 6, 'url(#' + id + '-static)', 'class="bracket__static"'); }
        var lost = se.winner && se.winner !== t.id;
        return link(t, bevel(sx, top, pw, ph, lost ? '#a9a9a9' : '#f2f2f2', '#ffffff', '#7c7c7c') +
          '<g class="bracket__logo' + (lost ? ' is-out' : '') + '">' + logo(t, sx + 8, top + 8, pw - 16, ph - 16) + '</g>' +
          '<rect class="bracket__ring" x="' + (sx + 1) + '" y="' + (top + 1) + '" width="' + (pw - 2) + '" height="' + (ph - 2) + '"/>', 'bracket__team');
      }
      function wins(t, dx) {
        var color = !t || !se.winner ? LED.live : (se.winner === t.id ? LED.on : LED.out);
        return '<g' + (se.started && !se.winner ? ' class="bracket__live"' : '') + '>' + digit(t ? t.wins : null, dx, top + (ph - dh) / 2, dw, dh, color) + '</g>';
      }
      var side = Math.round(18 * big);
      var gap = (w - 2 * side - 2 * pw - 2 * dw) / 5;
      var bulbs = '';
      var step = tall ? 12 : 16;
      for (var bx = x + 10, k = 0; bx < x + w - 10; bx += step, k += 1) {
        bulbs += '<rect class="bracket__bulb' + (k % 2 ? ' is-odd' : '') + '" x="' + bx + '" y="' + (y + 6) + '" width="' + (tall ? 4 : 5) + '" height="' + (tall ? 4 : 5) + '"/>' +
          '<rect class="bracket__bulb' + (k % 2 ? '' : ' is-odd') + '" x="' + bx + '" y="' + (y + h - (tall ? 10 : 11)) + '" width="' + (tall ? 4 : 5) + '" height="' + (tall ? 4 : 5) + '"/>';
      }
      var foot = '';
      if (b.preview) {
        /* it loads as the season is played */
        var bars = 20;
        var full = Math.floor(b.done * bars + 1e-9);
        var fx = x + side;
        var fw = w - 2 * side - (tall ? 52 : 68);
        var fy = top + ph + Math.round(12 * big);
        var fh = tall ? 16 : 22;
        foot = rect(fx, fy, fw, fh, '#2b1f1c');
        for (var i = 0; i < full; i += 1) { foot += rect((fx + 3 + i * (fw - 4) / bars).toFixed(1), fy + 3, ((fw - 4) / bars - 2).toFixed(1), fh - 6, LED.live); }
        foot += text(x + w - side, fy + fh - (tall ? 3 : 4), tall ? 15 : 19, LED.live, Math.floor(b.done * 100 + 1e-9) + '%', 'end', true);
      }
      return rect(x + 7, y + 7, w, h, INK, 'opacity=".45"') + bevel(x, y, w, h, '#0c0807', '#8b93b0', '#363c55') + bulbs +
        text(x + w / 2, y + Math.round(33 * big), tall ? 17 : 23, LED.live, b.preview ? 'LOADING' : 'NBA FINALS') +
        '<g role="group" aria-label="' + ui.esc('NBA Finals: ' + se.teams.map(function (t) { return t ? teams[t.id].full + (t.wins === null ? '' : ' ' + t.wins) : 'to be decided'; }).join(', ')) + '">' +
        screen(se.teams[0], x + side) + wins(se.teams[0], x + side + pw + gap) +
        rect(x + w / 2 - 3, top + ph / 2 - 14 * big, 6, 6, LED.live) + rect(x + w / 2 - 3, top + ph / 2 + 8 * big, 6, 6, LED.live) +
        wins(se.teams[1], x + w - side - pw - gap - dw) + screen(se.teams[1], x + w - side - pw) + '</g>' + foot;
    }

    /* what the drawing is made of: planks, the noise of a screen with
       nothing on, and scanlines over all of it */
    function defs() {
      var woods = ['#c98a4a', '#c28243', '#d0934f', '#bd7c3e', '#cb8c4b', '#c48546'];
      var planks = '';
      for (var r = 0; r < 6; r += 1) {
        var cut = (r * 74) % 192;
        planks += rect(0, r * 12, 192, 12, woods[r]) + rect(cut, r * 12, 70, 12, woods[(r + 2) % 6]) + rect(0, r * 12 + 11, 192, 1, '#8f5828') +
          rect(cut, r * 12, 1, 12, '#8f5828') + rect((cut + 70) % 192, r * 12, 1, 12, '#8f5828') + rect((cut + 20) % 170, r * 12 + 4, 22, 1, '#b27337') + rect((cut + 100) % 150, r * 12 + 7, 34, 1, '#dba467');
      }
      function pattern(name, w, h, body) { return '<pattern id="' + id + '-' + name + '" width="' + w + '" height="' + h + '" patternUnits="userSpaceOnUse">' + body + '</pattern>'; }
      var noise = '';
      for (var n = 0; n < 64; n += 1) {
        var v = (n * 37 + (n >> 3) * 11 + n * n * 7) % 5;
        if (v < 2) { noise += rect((n % 8) * 3, (n >> 3) * 3, 3, 3, v ? '#ffffff' : '#000000', 'opacity="' + (v ? '.16' : '.22') + '"'); }
      }
      return '<defs>' + (tall ? '<pattern id="' + id + '-wood" width="72" height="192" patternUnits="userSpaceOnUse"><g transform="matrix(0 1 1 0 0 0)">' + planks + '</g></pattern>' : pattern('wood', 192, 72, planks)) +
        pattern('static', 24, 24, noise) +
        pattern('scan', 4, 4, rect(0, 0, 4, 1, '#000000', 'opacity=".13"')) + '</defs>';
    }

    return { id: id, defs: defs, series: series, wire: wire, wires: wires, scoreboard: scoreboard, logo: logo, link: link, teams: teams };
  }

  /* the floor: the wood, the lines, a painted key at each end. w is the long
     side; the tall one is the same floor turned, center court where the
     scoreboard is */
  function floor(id, w, h, tall, center) {
    var line = 'fill="none" stroke="#f7e3bd" stroke-width="' + (tall ? 3 : 4) + '" opacity=".75"';
    var L = tall ? h : w;
    var M = tall ? w : h;
    var mid = M / 2;
    var half = center || L / 2;
    var key = M * 0.17;
    var deep = L * 0.155;
    var inset = tall ? 7 : 12;
    var three = M * 0.36;
    function end() {
      return rect(inset, mid - key, deep, 2 * key, '#1d2f86', 'opacity=".85"') + '<rect x="' + inset + '" y="' + (mid - key) + '" width="' + deep + '" height="' + 2 * key + '" ' + line + '/>' +
        '<circle cx="' + (inset + deep) + '" cy="' + mid + '" r="' + key * 0.72 + '" ' + line + '/>' +
        '<path d="M' + inset + ' ' + (mid - three) + 'H' + (inset + deep * 0.35) + 'A' + three + ' ' + three + ' 0 0 1 ' + (inset + deep * 0.35) + ' ' + (mid + three) + 'H' + inset + '" ' + line + '/>';
    }
    var lines = end() + '<g transform="matrix(-1 0 0 1 ' + L + ' 0)">' + end() + '</g>' +
      '<rect x="' + inset + '" y="' + inset + '" width="' + (L - 2 * inset) + '" height="' + (M - 2 * inset) + '" ' + line + '/>' +
      '<path d="M' + half + ' ' + inset + 'V' + (M - inset) + '" ' + line + '/><circle cx="' + half + '" cy="' + mid + '" r="' + M * 0.19 + '" fill="#b3261c" opacity=".8"/><circle cx="' + half + '" cy="' + mid + '" r="' + M * 0.19 + '" ' + line + '/>' +
      '<circle cx="' + half + '" cy="' + mid + '" r="' + M * 0.07 + '" ' + line + '/>';
    return rect(0, 0, w, h, 'url(#' + id + '-wood)') + (tall ? '<g transform="matrix(0 1 1 0 0 0)">' + lines + '</g>' : lines);
  }

  /* confetti: little squares that fall, always the same ones */
  function confetti(x, y, w, h, n) {
    var colors = ['#ff3d6e', '#39ff6a', '#7fd8ff', '#ffd23a', '#ffffff', '#ff7a1a'];
    var rnd = EGE.rng('confetti');
    var out = '';
    for (var i = 0; i < n; i += 1) {
      out += '<rect class="bracket__bit" x="' + Math.round(x + rnd() * w) + '" y="' + Math.round(y + rnd() * h) + '" width="6" height="' + (i % 3 ? 6 : 4) + '" fill="' + colors[i % 6] + '" style="animation-delay:-' + (rnd() * 6).toFixed(1) + 's"/>';
    }
    return out;
  }

  /* a ribbon with folded ends */
  function ribbon(cx, y, w, h, size, words) {
    var l = cx - w / 2;
    var r = cx + w / 2;
    function tail(a, s) {
      return '<path d="M' + a + ' ' + (y + 8) + 'h' + -26 * s + 'l' + 10 * s + ' ' + h / 2 + 'l' + -10 * s + ' ' + h / 2 + 'h' + 40 * s + 'v' + -h + 'z" fill="#a31430" stroke="' + INK + '" stroke-width="3"/>';
    }
    return tail(l, 1) + tail(r, -1) + '<rect x="' + l + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="#e0234a" stroke="' + INK + '" stroke-width="3"/>' +
      rect(l + 3, y + 3, w - 6, 3, '#ff7a94') + text(cx, y + h / 2 + size * 0.34, size, '#ffffff', words);
  }

  function svg(b, tall, W, H, body, id) {
    return '<svg class="bracket__' + (tall ? 'tall' : 'wide') + '" viewBox="0 0 ' + W + ' ' + H + '" role="group" aria-label="' + EGE.timeline.seasonLabel(b.year) + (b.preview ? ' playoff preview' : ' playoffs') + '" shape-rendering="crispEdges">' +
      body + rect(0, 0, W, H, 'url(#' + id + '-scan)', 'pointer-events="none"') + '</svg>';
  }
  function pick(b, id) { return b.series.filter(function (s) { return s.id === id; })[0]; }

  /* side to side: 1200 x 660 */
  function wide(b) {
    var d = board(b, false);
    var W = 1200;
    var H = 660;
    var PW = 140;
    var PH = 46;
    var SH = 2 * PH - 2;
    var SBY = 24;
    var SB = b.preview ? 194 : 160;
    var cols = { 1: 24, 2: 200, 3: 376 };
    var rows = { 1: [96, 252, 408, 564], 2: [174, 486], 3: [330] };
    var roads = [];
    var boxes = '';
    ['E', 'W'].forEach(function (k) {
      function X(x) { return k === 'E' ? x : W - x; }
      [1, 2, 3].forEach(function (r) {
        rows[r].forEach(function (cy, i) {
          var se = pick(b, 'R' + r + k + (i + 1));
          boxes += d.series(se, k === 'E' ? cols[r] : W - cols[r] - PW, cy - SH / 2, PW, PH);
          if (r === 3) { roads.push(d.wire(se, 'M' + X(cols[3] + PW / 2) + ' ' + (cy - SH / 2) + 'V' + (SBY + SB - 4))); return; }
          var to = rows[r + 1][Math.floor(i / 2)] + (i % 2 ? PH / 2 - 1 : -PH / 2 + 1);
          roads.push(d.wire(se, 'M' + X(cols[r] + PW) + ' ' + cy + 'H' + X(cols[r] + PW + 18) + 'V' + to + 'H' + X(cols[r + 1])));
        });
      });
    });
    var fin = pick(b, 'R4F1');
    var champ = fin.winner && fin.teams.filter(function (t) { return t.id === fin.winner; })[0];
    var hang = rect(470, 0, 6, 30, INK) + rect(724, 0, 6, 30, INK);
    /* until there's a champion the trophy waits, and turns to gold from the
       bottom up as the season is played */
    var TY = b.preview ? 250 : 220;
    var plain = b.preview ? Math.round(TROPHY.length * (1 - b.done)) : 0;
    var center = champ
      ? confetti(400, 392, 400, 240, 34) + sprite(TROPHY, 547, 212, 5, GOLD) +
        '<g class="bracket__glint">' + rect(582, 222, 5, 25, '#ffffff') + rect(572, 232, 25, 5, '#ffffff') + '</g>' +
        d.link(champ, d.logo(champ, 485, 420, 230, 160), 'bracket__team bracket__champ') + ribbon(600, 594, 270, 42, 27, 'CHAMPIONS')
      : sprite(TROPHY.slice(0, plain), 516, TY, 8, STEEL) + sprite(TROPHY.slice(plain), 516, TY + 8 * plain, 8, GOLD);
    /* the scoreboard's light on center court, under everything else */
    var beams = champ ? '<g class="bracket__beams"><path d="M440 180L330 660H640L600 180z"/><path d="M760 180L870 660H560L600 180z"/></g>' : '';
    return svg(b, false, W, H, d.defs() + floor(d.id, W, H, false) + beams + d.wires(roads) + boxes + center + hang + d.scoreboard(fin, 395, SBY, 410, SB), d.id);
  }

  /* top to bottom, for phones: 380 wide, the champion on top */
  function tall(b) {
    var d = board(b, true);
    var W = 380;
    var PW = 86;
    var PH = 36;
    var SH = 2 * PH - 2;
    var fin = pick(b, 'R4F1');
    var champ = fin.winner && fin.teams.filter(function (t) { return t.id === fin.winner; })[0];
    var y0 = champ ? 196 : 16;
    var gap = 26;
    var SB = b.preview ? 142 : 118;
    var ys = { E: { 1: y0, 2: y0 + SH + gap, 3: y0 + 2 * (SH + gap) } };
    var by = ys.E[3] + SH + gap;
    ys.W = { 3: by + SB + gap, 2: by + SB + gap + SH + gap, 1: by + SB + gap + 2 * (SH + gap) };
    var H = ys.W[1] + SH + 18;
    var xs = { 1: [54, 144.5, 235.5, 326], 2: [99, 281], 3: [190] };
    var roads = [];
    var boxes = '';
    ['E', 'W'].forEach(function (k) {
      [1, 2, 3].forEach(function (r) {
        xs[r].forEach(function (cx, i) {
          var se = pick(b, 'R' + r + k + (i + 1));
          var y = ys[k][r];
          boxes += d.series(se, Math.round(cx - PW / 2), y, PW, PH);
          var out = k === 'E' ? y + SH : y;
          var turn = k === 'E' ? out + gap / 2 : out - gap / 2;
          var end = k === 'E' ? out + gap : out - gap;
          if (r === 3) { roads.push(d.wire(se, 'M' + cx + ' ' + out + 'V' + end)); return; }
          roads.push(d.wire(se, 'M' + cx + ' ' + out + 'V' + turn + 'H' + (xs[r + 1][Math.floor(i / 2)] + (i % 2 ? 16 : -16)) + 'V' + end));
        });
      });
    });
    var top = champ
      ? confetti(14, 0, 350, 160, 30) + sprite(TROPHY, 38, 8, 4, GOLD) +
        '<g class="bracket__glint">' + rect(66, 16, 4, 20, '#ffffff') + rect(58, 24, 20, 4, '#ffffff') + '</g>' +
        d.link(champ, d.logo(champ, 140, 14, 210, 122), 'bracket__team bracket__champ') + ribbon(190, 146, 230, 32, 22, 'CHAMPIONS')
      : '';
    return svg(b, true, W, H, d.defs() + floor(d.id, W, H, true, by + SB / 2) + d.wires(roads) + boxes + top + d.scoreboard(fin, 18, by, W - 36, SB), d.id);
  }

  /* what the looks mean, while it's a preview */
  function key() {
    return '<div class="bracket__key"><span><i class="bracket__chip bracket__chip--open"></i>If it ended today</span><span><i class="bracket__chip"></i>In the playoffs</span>' +
      '<span><i class="bracket__chip bracket__chip--set">1</i>Seed set</span></div>';
  }

  EGE.bracket = { draw: function (b) { return wide(b) + tall(b) + (b.preview ? key() : ''); } };
}());
