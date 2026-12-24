/* ==========================================================================
   EGE in the NBA: the playoff bracket, drawn (PLAYOFFS.EXE on Teams).
     EGE.bracket.draw(b)   b: data.bracket(year); returns HTML

   Little Win95 windows on the site's dark desk: the East comes in from the
   left and the West from the right (like the standings above it), to the
   Finals in the middle and the champion's window under them. A row is a
   team: its seed, its logo that season and the games it won. The winner's
   games are in navy like a picked row, the loser's row is gray, and the
   champion's road is yellow.
   Until the playoffs start it's a preview: a logo is gray while its team
   could still miss them, in color once it's in, and its seed turns navy
   once it can't change (season.js picture()). A LOADING window counts how
   much of the season is played.

   All of it is SVG, twice: a wide one, and a tall one for phones with the
   East coming down and the West coming up (css/style.css section 28 shows
   one of them).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;

  /* the site's own colors (css/style.css :root) */
  var GRAY = '#c0c0c0';
  var NAVY = '#000080';
  var LINE = { open: '#2c3a6b', won: '#8a96c4', champ: '#ffd23a' };
  var FRAME = 3;

  function rect(x, y, w, h, fill) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '"/>'; }
  function text(x, y, size, fill, words, anchor) {
    return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" fill="' + fill + '" text-anchor="' + (anchor || 'middle') + '">' + ui.esc(words) + '</text>';
  }
  /* a raised gray frame around x, y, w, h */
  function frame(x, y, w, h) {
    var f = FRAME;
    return rect(x - f, y - f, w + 2 * f, h + 2 * f, '#0a0a0a') + rect(x - f, y - f, w + 2 * f - 1, h + 2 * f - 1, '#ffffff') + rect(x - f + 1, y - f + 1, w + 2 * f - 2, h + 2 * f - 2, GRAY);
  }

  /* everything one drawing needs. s: its sizes */
  function kit(b, s) {
    var teams = {};
    EGE.franchises.forSeason(b.year).forEach(function (f) { teams[f.id] = f; });

    function logo(t, x, y, w, h, cls) {
      var f = teams[t.id];
      var file = EGE.logos.src(f.name, b.year);
      return '<g class="bracket__logo' + (cls || '') + '">' + (file ? '<image href="' + file + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"/>'
        : text(x + w / 2, y + h / 2 + 6, Math.min(26, Math.round(h * 0.55)), '#26304a', f.abbr)) + '</g>';
    }
    function link(t, x, y, w, h, body) {
      var f = teams[t.id];
      var says = f.full + (t.wins === null ? '' : ', ' + t.wins + (t.wins === 1 ? ' win' : ' wins')) +
        (b.preview ? { open: '', in: ', in the playoffs', set: ', seed set' }[t.sure] || '' : '');
      return '<a href="#team/' + EGE.franchises.code(t.id, b.year) + '" class="bracket__team" aria-label="' + ui.esc(says) + '"><title>' + ui.esc(says) + '</title>' + body +
        '<rect class="bracket__ring" x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (w - 2) + '" height="' + (h - 2) + '"/></a>';
    }

    /* one team: seed, logo, games won. c: its sizes, { h, seed, wins, digit } */
    function row(se, t, x, y, w, c) {
      if (!t) { return rect(x, y, w, c.h, '#a8a8a8'); }
      var lost = se.winner && se.winner !== t.id;
      var won = se.winner === t.id;
      var set = b.preview && t.sure === 'set';
      var mid = y + c.h / 2;
      return link(t, x, y, w, c.h, rect(x, y, w, c.h, lost ? '#d4d4d4' : '#ffffff') +
        (set ? rect(x, y, c.seed, c.h, NAVY) : '') +
        text(x + c.seed / 2, mid + s.small * 0.36, s.small, set ? '#ffffff' : '#5a5a5a', String(t.seed)) +
        logo(t, x + c.seed + 3, y + 3, w - c.seed - (b.preview ? c.seed : c.wins) - 6, c.h - 6, lost ? ' is-out' : (b.preview && t.sure === 'open' ? ' is-open' : '')) +
        (t.wins === null ? '' : rect(x + w - c.wins, y, c.wins, c.h, won ? NAVY : (lost ? GRAY : '#efefef')) +
          text(x + w - c.wins / 2 + 1, mid + c.digit * 0.36, c.digit, won ? '#ffffff' : '#3a3a3a', String(t.wins))));
    }
    function names(se) {
      return EGE.season.ROUND_NAMES[se.round] + ': ' + se.teams.map(function (t) { return t ? teams[t.id].full + (t.wins === null ? '' : ' ' + t.wins) : 'to be decided'; }).join(', ');
    }
    function rows(se, x, y, w, c) {
      return '<g role="group" aria-label="' + ui.esc(names(se)) + '">' + row(se, se.teams[0], x, y, w, c) + row(se, se.teams[1], x, y + c.h + 1, w, c) + rect(x, y + c.h, w, 1, '#808080') + '</g>';
    }

    /* a series; x, y: its top left corner, without the frame */
    function series(se, x, y) { return frame(x, y, s.w, 2 * s.row.h + 1) + rows(se, x, y, s.w, s.row); }

    /* a window with a title bar around whatever body(x, y) draws */
    function win(x, y, w, h, title, body) {
      return frame(x, y, w, h + s.bar) + rect(x, y, w, s.bar, 'url(#' + s.id + '-bar)') + text(x + 8, y + s.bar / 2 + s.title * 0.36, s.title, '#ffffff', title, 'start') + body(x, y + s.bar);
    }
    function finals(se, x, y, w) {
      return win(x, y, w, 2 * s.final.h + 1, 'NBA FINALS', function (bx, by) { return rows(se, bx, by, w, s.final); });
    }
    /* next to the Finals: whoever won it all, or how far the season is */
    function side(se, x, y, w, h) {
      if (b.preview) {
        return win(x, y, w, h, 'LOADING', function (bx, by) {
          var pw = w - 16 - s.pct;
          var ph = 20;
          var py = by + (h - ph) / 2;
          var n = Math.floor((pw - 6) / 9);
          var out = rect(bx + 8, py, pw, ph, '#ffffff') + rect(bx + 8, py, pw, 2, '#808080') + rect(bx + 8, py, 2, ph, '#808080');
          for (var i = 0; i < Math.floor(b.done * n + 1e-9); i += 1) { out += rect(bx + 12 + i * 9, py + 4, 7, ph - 7, NAVY); }
          return out + text(bx + w - 8, py + ph / 2 + s.small * 0.36, s.small, '#000000', Math.floor(b.done * 100 + 1e-9) + '%', 'end');
        });
      }
      var champ = se.winner && se.teams.filter(function (t) { return t.id === se.winner; })[0];
      return champ ? win(x, y, w, h, 'CHAMPIONS', function (bx, by) { return link(champ, bx, by, w, h, rect(bx, by, w, h, '#ffffff') + logo(champ, bx + 8, by + 8, w - 16, h - 16)); }) : '';
    }

    /* the way from one series to the next */
    var roads = [];
    function road(se, d) { roads.push({ on: se.winner && se.winner === b.champion, color: !se.winner ? LINE.open : (se.winner === b.champion ? LINE.champ : LINE.won), d: d }); }
    function drawRoads() {
      return '<g fill="none" stroke-width="' + s.line + '" stroke-linecap="square">' + roads.sort(function (p, q) { return (p.on ? 1 : 0) - (q.on ? 1 : 0); })
        .map(function (r) { return '<path d="' + r.d + '" stroke="' + r.color + '"/>'; }).join('') + '</g>';
    }
    function find(id) { return b.series.filter(function (se) { return se.id === id; })[0]; }

    function svg(cls, w, h, body) {
      return '<svg class="' + cls + '" viewBox="0 0 ' + w + ' ' + h + '" role="group" aria-label="' + EGE.timeline.seasonLabel(b.year) + (b.preview ? ' playoff preview' : ' playoffs') + '" shape-rendering="crispEdges">' +
        '<defs><linearGradient id="' + s.id + '-bar"><stop offset="0" stop-color="#000080"/><stop offset="1" stop-color="#1084d0"/></linearGradient></defs>' + drawRoads() + body + '</svg>';
    }
    return { series: series, finals: finals, side: side, road: road, find: find, svg: svg };
  }

  /* side to side, 1200 wide */
  function wide(b) {
    var s = { id: 'bkw', w: 136, row: { h: 38, seed: 22, wins: 32, digit: 22 }, final: { h: 48, seed: 24, wins: 42, digit: 30 }, bar: 24, title: 14, small: 14, line: 4, pct: 50 };
    var k = kit(b, s);
    var W = 1200;
    var H = 448;
    var SH = 2 * s.row.h + 1;
    var cols = { 1: 22, 2: 188, 3: 354 };
    var rows = { 1: [62, 170, 278, 386], 2: [116, 332], 3: [224] };
    var FW = 176;
    var fx = W / 2 - FW / 2;
    var fin = k.find('R4F1');
    var fh = s.bar + 2 * s.final.h + 1;
    var sideH = b.preview ? 44 : 112;
    var fy = fin.winner || b.preview ? Math.round((H - fh - 20 - s.bar - sideH) / 2) : Math.round((H - fh) / 2);
    var boxes = '';
    ['E', 'W'].forEach(function (c) {
      function X(x) { return c === 'E' ? x : W - x; }
      [1, 2, 3].forEach(function (r) {
        rows[r].forEach(function (cy, i) {
          var se = k.find('R' + r + c + (i + 1));
          boxes += k.series(se, c === 'E' ? cols[r] : W - cols[r] - s.w, cy - SH / 2);
          var to = r === 3 ? fy + s.bar + (c === 'E' ? 0.5 : 1.5) * s.final.h : rows[r + 1][Math.floor(i / 2)] + (i % 2 ? 0.5 : -0.5) * s.row.h;
          k.road(se, 'M' + X(cols[r] + s.w) + ' ' + cy + 'H' + X(cols[r] + s.w + 15) + 'V' + to + 'H' + X(r === 3 ? fx : cols[r + 1]));
        });
      });
    });
    return k.svg('bracket__wide', W, H, boxes + k.finals(fin, fx, fy, FW) + k.side(fin, fx, fy + fh + 20, FW, sideH));
  }

  /* top to bottom, 380 wide, for phones */
  function tall(b) {
    var s = { id: 'bkt', w: 82, row: { h: 33, seed: 15, wins: 21, digit: 18 }, final: { h: 42, seed: 18, wins: 34, digit: 26 }, bar: 22, title: 13, small: 13, line: 3, pct: 44 };
    var k = kit(b, s);
    var W = 380;
    var SH = 2 * s.row.h + 1;
    var gap = 28;
    var fh = s.bar + 2 * s.final.h + 1;
    var ys = { E: { 1: 14, 2: 14 + SH + gap, 3: 14 + 2 * (SH + gap) } };
    var fy = ys.E[3] + SH + gap;
    ys.W = { 3: fy + fh + gap, 2: fy + fh + gap + SH + gap, 1: fy + fh + gap + 2 * (SH + gap) };
    var H = ys.W[1] + SH + 14;
    var xs = { 1: [52, 144, 236, 328], 2: [98, 282], 3: [190] };
    var fin = k.find('R4F1');
    var both = fin.winner || b.preview;
    var FW = 162;
    var fx = both ? 18 : (W - FW) / 2;
    var boxes = '';
    ['E', 'W'].forEach(function (c) {
      var down = c === 'E';
      [1, 2, 3].forEach(function (r) {
        xs[r].forEach(function (cx, i) {
          var se = k.find('R' + r + c + (i + 1));
          var y = ys[c][r];
          boxes += k.series(se, cx - s.w / 2, y);
          var from = down ? y + SH : y;
          var to = r === 3 ? fx + FW / 2 : xs[r + 1][Math.floor(i / 2)] + (i % 2 ? 18 : -18);
          k.road(se, 'M' + cx + ' ' + from + 'V' + (from + (down ? gap / 2 : -gap / 2)) + 'H' + to + 'V' + (from + (down ? gap : -gap)));
        });
      });
    });
    return k.svg('bracket__tall', W, H, boxes + k.finals(fin, fx, fy, FW) + k.side(fin, 198, fy, 164, 2 * s.final.h + 1));
  }

  /* what the looks mean, while it's a preview */
  function key() {
    return '<div class="bracket__key"><span><i class="bracket__chip bracket__chip--open"></i>If it ended today</span><span><i class="bracket__chip"></i>In the playoffs</span>' +
      '<span><i class="bracket__chip bracket__chip--set">1</i>Seed set</span></div>';
  }

  EGE.bracket = { draw: function (b) { return wide(b) + tall(b) + (b.preview ? key() : ''); } };
}());
