/* ==========================================================================
   EGE '99: Player Dashboard, Contracts. #me/contracts
   Your sponsorships, the decisions about contracts that are coming up, and
   what you're signed to and were before. On somebody else's
   the tab is there with nothing in it yet.

   Nobody has a past contract yet: the sim has no free agency for the six,
   so an NBA player is on the one the draft gave him.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var data = EGE.data;
  var esc = EGE.ui.esc;
  var X = EGE.economy;
  var T = EGE.timeline;

  function seasons(n) { return n + (n === 1 ? ' season' : ' seasons'); }

  /* --- current and past contracts ------------------------------------------ */

  function contracts(p) {
    var c = p.contract;
    return '<h3 class="label">Now</h3>' + (c
      ? '<dl class="facts"><div><dt>Team</dt><dd>' + esc(c.team) + '</dd></div><div><dt>Deal</dt><dd>' + (c.rookie ? 'Rookie contract' : 'Contract') + '</dd></div>' +
        '<div><dt>Left</dt><dd>' + seasons(c.years) + '</dd></div><div><dt>Salary</dt><dd>' + X.fmtMillions(c.aav) + ' a year</dd></div>' +
        '<div><dt>XP</dt><dd>' + X.fmtXp(c.xp) + ' a season</dd></div></dl>'
      : '<p class="empty">You\'re not under contract.</p>') +
      '<h3 class="label">Before</h3><p class="empty">No past contracts.</p>';
  }

  /* --- sponsorships ------------------------------------------------------------ */

  function pay(o, n) { return o.pays === 'xp' ? X.fmtXp(n) : X.fmtCash(n); }
  function deal(o, offer) {
    return '<li><div class="rows__main">' + esc(o.sponsor) + '<span class="rows__sub">' + esc(o.text) + ': ' + pay(o, o.perHit) + (o.type === 'dynamic' ? ' each time' : ' a season') + '</span>' +
      '<span class="rows__sub">' + (offer ? pay(o, o.bonus) + ' for signing, ' + seasons(o.seasons) : seasons(o.seasonsLeft) + ' left') + '</span></div>' +
      (offer ? '<span class="rows__do"><button class="buy" type="button" data-sign="' + esc(o.sponsorId) + '"><b>Sign</b></button>' +
        '<button class="buy" type="button" data-pass="' + esc(o.sponsorId) + '"><b>Pass</b></button></span>' : '') + '</li>';
  }
  function sponsors(s) {
    var list = function (name, all, offer) { return all.length ? '<h3 class="label">' + name + '</h3><ul class="rows">' + all.map(function (o) { return deal(o, offer); }).join('') + '</ul>' : ''; };
    if (s.closed && !s.deals.length) { return '<p class="empty">No sponsors yet. They start calling once you\'re in the NBA.</p>'; }
    return list('Signed, ' + s.deals.length + ' of ' + s.max, s.deals, false) + list('Offers', s.offers, true) ||
      '<p class="empty">No offers right now. New ones come every season.</p>';
  }

  /* --- decisions coming up: [when, what, more], the nearest first ------------------ */

  function decisions(c, p) {
    var out = [];
    var year = EGE.config.year;
    var today = EGE.config.date;
    if (c.level === 'hs' && !c.college && today <= c.signing.end) {
      out.push([c.signing.open ? 'Until ' + T.fmt(c.signing.end) : 'From ' + T.fmt(c.signing.early), 'Sign with a college', 'Where you play before the NBA. Schools make offers in your senior year.']);
    }
    if (c.level === 'hs' || c.level === 'college') {
      /* every draft he can still enter early, then the one he's in anyway */
      var last = T.classOf + T.collegeYears;
      var first = Math.max(T.firstDraft, year + 1);
      while (first < last && today > T.nba(first - 1).draft.earlyEntry) { first += 1; }
      var status = c.draft && c.draft.status;
      if (status === 'declared') {
        out.push([T.fmt(c.draft.draftDate), 'The ' + c.draft.year + ' NBA draft', 'You\'ve declared. The team that picks you gives you your first contract.']);
      } else if (first < last) {
        out.push(['By ' + T.fmt(T.nba(first - 1).draft.earlyEntry), 'Enter the ' + first + ' NBA draft, or stay in college', 'The draft gives you your first contract. You can wait until ' + last + ' at the latest.']);
      } else {
        out.push([T.fmt(T.nba(last - 1).draft.date), 'The ' + last + ' NBA draft', 'You\'re in it after four years of college. It gives you your first contract.']);
      }
    }
    if (p.contract) {
      out.push(['Summer ' + (year + p.contract.years), 'Free agency', 'Your contract with the ' + esc(p.contract.team) + ' runs out. Stay, or sign somewhere else.']);
    } else if (c.team.kind === 'fa') {
      out.push(['Now', 'Find a team', 'You\'re a free agent.']);
    }
    return '<ul class="rows">' + out.map(function (d) {
      return '<li><div class="rows__main"><span class="label">' + d[0] + '</span>' + d[1] + '<span class="rows__sub">' + d[2] + '</span></div></li>';
    }).join('') + '</ul>';
  }

  EGE.dashboard.contracts = function (box, me, mine, signal) {
    if (!mine) { box.innerHTML = '<p class="nothing">Nothing here yet.</p>'; return; }
    box.innerHTML = '<div class="pair">' +
      '<section class="widget" data-widget="me-sponsors" data-icon="cash" data-color="yellow" data-title="Sponsorships"><p class="say" data-say role="status"></p><div data-sponsors></div></section>' +
      '<div class="stack"><section class="widget" data-widget="me-decisions" data-icon="schedule" data-color="pink" data-title="Upcoming decisions"><div data-decisions></div></section>' +
      '<section class="widget" data-widget="me-contracts" data-icon="contract" data-color="purple" data-title="Contracts"><div data-contracts></div></section></div></div>';
    EGE.widgets.build(box);
    var $ = function (name) { return box.querySelector('[data-' + name + ']'); };

    function draw() {
      return Promise.all([data.getPlayer(me), data.getSponsors(me), data.getCareer(me)]).then(function (r) {
        if (signal.aborted) { return; }
        $('contracts').innerHTML = contracts(r[0]);
        $('sponsors').innerHTML = sponsors(r[1]);
        $('decisions').innerHTML = decisions(r[2], r[0]);
      });
    }

    $('sponsors').addEventListener('click', function (e) {
      var b = e.target.closest('.buy');
      if (!b) { return; }
      var sign = b.getAttribute('data-sign');
      b.disabled = true;
      (sign ? data.signSponsor(me, sign).then(function (r) { return 'You signed with ' + r.deal.sponsor + '. ' + pay(r.deal, r.deal.bonus) + ' for signing.'; })
        : data.declineSponsor(me, b.getAttribute('data-pass')).then(function () { return ''; })
      ).then(null, function (err) { return err.message; }).then(function (text) {
        return draw().then(function () { if (!signal.aborted) { $('say').textContent = text; } });
      });
    });

    draw();
  };
}());
