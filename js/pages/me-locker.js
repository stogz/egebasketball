/* ==========================================================================
   EGE '99: Player Dashboard, Locker. #me/locker
   A career in jerseys: a wall of lockers, and an open one with the jersey in
   it for every team he has played for, in order. The shut ones are for what's
   next.

   The jerseys are pictures Sam makes. Until a team has one, a plain jersey in
   the player's colour with the team's name on it hangs there. To put one in:
   save it as img/jerseys/<player>-<team>.webp, the team's full name in small
   letters with dashes (stogsdill-morgan-park-high-school.webp), front of the
   jersey, clear background, taller than wide (800 x 1000), and add that name
   to PICTURES.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var esc = EGE.ui.esc;
  var PICTURES = [];
  var WALL = 6;        /* lockers in a row on a computer (css/style.css) */

  /* the teams so far: [{ name, called, from, to, now }], a season's first year each */
  function teams(c) {
    var out = [];
    c.road.filter(function (y) { return (y.past || y.now) && /^(hs|college|nba)$/.test(y.stage.level); }).forEach(function (y) {
      var last = out[out.length - 1];
      if (!last || last.name !== y.team.name) {
        last = { name: y.team.name, called: y.stage.level === 'hs' ? EGE.schools.called(c.highSchool) : y.team.name, on: y.stage.level === 'hs' ? y.team.short : y.team.name, from: y.year };
        out.push(last);
      }
      last.to = y.year;
      last.now = y.now;
    });
    return out;
  }

  /* a team's name on one line or two, as even as they get */
  function lines(name) {
    var words = name.split(' ');
    var best = [name];
    for (var i = 1; i < words.length; i += 1) {
      var two = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      if (longest(two) < longest(best)) { best = two; }
    }
    return best;
  }
  function longest(list) { return Math.max.apply(null, list.map(function (l) { return l.length; })); }

  function jersey(who, t) {
    var file = who + '-' + t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (PICTURES.indexOf(file) !== -1) { return '<img class="locker__jersey" src="img/jerseys/' + file + '.webp" alt="' + esc(t.called) + ' jersey" loading="lazy">'; }
    var text = lines(t.on);
    var size = Math.min(17, 124 / longest(text));
    return '<svg class="locker__jersey" viewBox="0 0 100 120" role="img" aria-label="' + esc(t.called) + ' jersey">' +
      '<path class="jersey__cloth" d="M27 3h12c1 22 21 22 22 0h12c0 22 6 34 18 39v75H9V42c12-5 18-17 18-39z"/>' +
      '<path class="jersey__trim" d="M39 3c1 22 21 22 22 0M27 3c0 22-6 34-18 39M73 3c0 22 6 34 18 39M9 112h82"/>' +
      text.map(function (l, i) { return '<text x="50" y="' + (text.length > 1 ? 58 + i * (size + 1) : 64) + '" font-size="' + size + '">' + esc(l) + '</text>'; }).join('') + '</svg>';
  }

  function open(who, t) {
    return '<li class="locker"><div class="locker__in">' + jersey(who, t) + '</div>' +
      '<p class="locker__plate">' + esc(t.called) + '<small>' + (t.now ? 'Since ' + t.from : t.from + '–' + String(t.to + 1).slice(2)) + '</small></p></li>';
  }
  function shut(label) {
    return '<li class="locker locker--shut"' + (label ? '' : ' aria-hidden="true"') + '><div class="locker__in"></div><p class="locker__plate">' + label + '</p></li>';
  }

  EGE.dashboard.locker = function (box, id, mine, signal) {
    var six = EGE.sample.players.filter(function (p) { return p.id === id; })[0];
    box.innerHTML = '<section class="widget" data-widget="me-locker" data-icon="jersey" data-color="' + six.color + '" data-title="Locker room"><ul class="lockers" data-lockers></ul></section>';
    EGE.widgets.build(box);
    EGE.data.getCareer(id).then(function (c) {
      if (signal.aborted) { return; }
      var worn = teams(c);
      var next = c.level === 'hs' ? ['College', 'NBA'] : c.level === 'college' ? ['NBA'] : [];
      while ((worn.length + next.length) % WALL) { next.push(''); }
      box.querySelector('[data-lockers]').innerHTML = worn.map(function (t) { return open(id, t); }).join('') + next.map(shut).join('');
    });
  };
}());
