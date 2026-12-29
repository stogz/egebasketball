/* ==========================================================================
   EGE in the NBA: the parts of a player's page
   A card (#stogsdill) and the Player Dashboard (#me/...) are both made of
   these. Each part is a <template id="part-NAME"> in index.html:

     career     where he's been, recruiting, the draft; on your dashboard
                also your Rep, signing with a college and declaring
     log        each game's grade and pay
     contract   what he's worth and his XP salary
     sponsors   active deals; on your dashboard this season's offers
     streaks    the hot streaks burning; on your dashboard the ones to light
     schedule   every game; on your dashboard the ones ahead, where the
                dashed + opens the booster drawer
     drawer     that drawer (the dashboard only)

   var parts = EGE.playerParts(root, { id, mine, signal, onChange });
   parts.load().then(...)  draws whichever parts are under root. mine: it's
   your dashboard, so it shows what only you see and lets you decide.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var X = EGE.economy;
  var $ = function (id) { return document.getElementById(id); };
  var CFG = EGE.config;
  var T = EGE.timeline;
  var ST = EGE.streaks;

  function payText(pays, n) { return pays === 'xp' ? X.fmtXp(n) : X.fmtCash(n); }
  function seasons(n) { return n + (n === 1 ? ' season' : ' seasons'); }

  /* one sponsor deal or offer as a card */
  function dealHtml(d, offer) {
    var each = d.type === 'dynamic' ? ' each time' : ' if it happens';
    var perSeason = d.type === 'dynamic'
      ? 'About ' + Math.round(d.expectedHits) + ' times a season (' + Math.round(d.chance * 100) + '% of games)'
      : 'About a ' + Math.round(d.chance * 100) + '% chance a season';
    return '<div class="card-95 sponsor">' +
      '<span class="sponsor__head"><span class="card-95__name">' + ui.esc(d.sponsor) + '</span>' +
      '<span class="sponsor__pays sponsor__pays--' + d.pays + '">' + (d.pays === 'xp' ? 'PAYS XP' : 'PAYS CASH') + '</span></span>' +
      '<span class="sponsor__crit">' + ui.esc(d.text) + (d.type === 'static' ? ' (once a season)' : '') + '</span>' +
      '<span>' + payText(d.pays, d.perHit) + each + '. ' + perSeason + ', so about <b>' + payText(d.pays, d.expectedPerSeason) + '</b> a season.</span>' +
      '<span class="soft-95">' + (offer ? seasons(d.seasons) + ' · ' + payText(d.pays, d.bonus) + ' to sign'
        : seasons(d.seasonsLeft) + ' left · signed ' + d.signed + ' for ' + payText(d.pays, d.bonus)) + '</span>' +
      (offer ? '<span class="row" style="gap:8px"><button class="btn-95 btn-95--default" type="button" data-sign="' + d.sponsorId + '">Sign</button>' +
        '<button class="btn-95" type="button" data-decline="' + d.sponsorId + '">No thanks</button></span>' : '') +
      '</div>';
  }

  EGE.playerParts = function (root, opts) {
    var id = opts.id;
    var mine = opts.mine;
    var signal = opts.signal;
    var ctx = EGE.shell.ctx;
    var player = null;
    var drawerWeek = null;
    var lastSlot = null;

    ui.fillParts(root);
    function part(name) { return root.querySelector('[data-part="' + name + '"]'); }
    function has(name) { return !!part(name); }
    function on(name, fn) { if (mine && has(name)) { part(name).addEventListener('click', fn); } }

    function drawLog() {
      if (!has('log')) { return; }
      var played = player.schedule.filter(function (g) { return g.played; });
      if (!played.length) {
        $('log').innerHTML = '<tbody><tr><td>No games yet this season.</td></tr></tbody>';
        return;
      }
      $('log').innerHTML = '<thead><tr><th scope="col">WK</th><th scope="col">OPP</th><th scope="col">RESULT</th>' +
        ui.statHead() +
        '<th scope="col">GRADE</th><th scope="col" class="num">XP</th><th scope="col" class="num">CASH</th></tr></thead><tbody>' +
        played.slice().reverse().map(function (g) {
          var pay = g.pay || {};
          var grade = pay.grade
            ? '<span class="grade grade--' + pay.grade.key + '" title="Game Score ' + pay.gameScore + ', expected ' + pay.expected + ' in ' + g.box.min + ' minutes">' + pay.grade.label + '</span>'
            : '<span class="muted">' + (g.box && g.box.sec > 0 ? '—' : 'DNP') + '</span>';
          var fire = (g.streaks || []).map(function (x) { return ui.flame(x.tier, 12, ST.label(x)); }).join('');
          return '<tr><td class="nowrap">' + g.week + (fire ? ' ' + fire : '') + (g.booster ? ' <span class="sticker sticker--' + g.booster + ' sticker--xs" title="' + data.boosters[g.booster].name + '">' + data.boosters[g.booster].mult + '</span>' : '') + '</td><td>' + (g.home ? 'vs ' : '@ ') + ui.esc(g.opp) + '</td>' +
            '<td class="' + (g.result === 'W' ? 'win' : (g.result === 'L' ? 'loss' : '')) + '">' + g.result + ' ' + g.score + '</td>' +
            ui.statCells(g.box || {}) +
            '<td>' + grade + '</td><td class="num">' + (pay.xp || 0) + '</td><td class="num">' + X.fmtCash(pay.cash || 0) + '</td></tr>';
        }).join('') + '</tbody>';
    }

    /* --- career: the road, recruiting, the draft ------------------------------ */
    function fact(label, value) {
      return '<div class="fact"><span class="fact__label">' + label + '</span><span class="fact__value">' + ui.esc(value) + '</span></div>';
    }
    function stars(n) { return '★★★★★'.slice(0, n) + '<span class="muted">' + '★★★★★'.slice(n) + '</span>'; }

    /* Rep: on your own card, in high school */
    function drawRep() {
      $('rep-wrap').hidden = true;
      if (!mine) { return; }
      data.getRep(ctx.me).then(function (r) {
        if (!r || signal.aborted) { return; }
        var b = r.base;
        var parts = b.parts || {};
        var sign = function (x) { return (x >= 0 ? '+' : '') + (Math.round(x * 10) / 10); };
        var senior = r.history.filter(function (h) { return h.n && h.year === r.history[0].year + 1; });
        $('rep-wrap').hidden = false;
        $('rep-box').innerHTML =
          '<div class="rep-top"><span class="rep-num">' + r.rep + '</span><span class="rep-of">/ 100</span>' +
            '<span><span class="rep-tier">' + ui.esc(r.tier.label) + '</span>. ' + ui.esc(r.tier.note) + '</span></div>' +
          ui.repMeter(r.exact, r.nike) +
          '<p style="margin:0">' + ui.esc(ui.repNote(r)) + '</p>' +
          (b.per32 ? '<div class="rep-parts">' +
            '<span>Game score per 32: <b>' + b.per32 + '</b></span>' +
            '<span>Competition: <b>' + b.comp + '</b> average overall</span>' +
            '<span>What the junior year says you are: <b>' + b.demonstrated + '</b></span>' +
            '<span>From the court: <b>' + Math.round(parts.play) + '</b></span>' +
            '<span>Program: <b>' + sign(parts.exposure) + '</b></span>' +
            '<span>Winning (' + Math.round(b.winPct * 100) + '%): <b>' + sign(parts.winning) + '</b></span>' +
            (parts.state ? '<span>Place in the state: <b>' + sign(parts.state) + '</b></span>' : '') +
          '</div>' : '') +
          (senior.length ? '<div class="well table-wrap"><table class="table-95 table-95--compact"><thead><tr><th scope="col">SENIOR GAME</th><th scope="col">RESULT</th><th scope="col" class="num">PTS</th><th scope="col" class="num" title="The opponent\'s top eight, average overall">OPP. LEVEL</th><th scope="col" class="num">REP</th></tr></thead><tbody>' +
            senior.slice(-6).reverse().map(function (h) {
              var fire = h.streaks ? ' ' + h.streaks.map(function (x) { return ui.flame(x.tier, 12, ST.label(x)); }).join('') : '';
              return '<tr><td class="nowrap">Game ' + h.n + fire + '</td><td>' + (h.won ? 'W ' : 'L ') + h.score + '</td><td class="num">' + h.pts + '</td><td class="num">' + h.opp.toFixed(1) + '</td><td class="num">' + h.rep.toFixed(1) + '</td></tr>';
            }).join('') + '</tbody></table></div>' : '');
      }, function () { /* not yours */ });
    }

    /* the summer camp after the junior year: anyone sees where he went and
       how he played; the Rep it moved is on the Rep box, yours only */
    function drawCamp(c) {
      var cm = c.camp;
      var show = c.campOpens && (mine ? CFG.date >= c.campOpens : !!(cm && cm.grade));
      $('camp-wrap').hidden = !show;
      if (!show) { return; }
      var who = mine ? 'You' : player.first;
      var text;
      if (cm && cm.grade) {
        var a = cm.avg;
        text = (cm.sample ? 'The sample sent ' + (mine ? 'you' : 'him') + ' to the ' : who + ' went to the ') + '<b>' + ui.esc(cm.name) + '</b>: a <b>' + ui.esc(cm.grade.label.toLowerCase()) + '</b> week, ' +
          a.pts + ' pts, ' + a.reb + ' reb and ' + a.ast + ' ast a game' +
          (cm.offers.length ? ', and ' + cm.offers.map(function (o) { return ui.esc(o.name); }).join(', ') + ' offered on the spot.' : '.');
      } else if (cm && cm.name) {
        text = (mine ? 'You\'re' : player.first + ' is') + ' signed up for the <b>' + ui.esc(cm.name) + '</b>, ' + T.fmt(cm.dates.start, false) + ' to ' + T.fmt(cm.dates.end) + '.';
      } else {
        text = 'You haven\'t picked a summer camp yet. <a href="#camps">See the five camps ▸</a>';
      }
      $('camp-text').innerHTML = text;
    }

    function drawCareer(c) {
      if (!has('career')) { return; }
      var hs = c.highSchool;
      var col = c.college;
      var draftFact = c.drafted ? c.drafted.year + ' · Rd ' + c.drafted.round + ', No. ' + c.drafted.pick + ' · ' + c.drafted.team.abbr
        : (c.undrafted ? 'Undrafted (' + c.undrafted + ')' : (c.draft ? 'Eligible ' + c.draft.year : 'TBD'));
      $('career-facts').innerHTML = [
        fact('NOW', c.stage.label), fact('TEAM', c.team.name),
        fact('HIGH SCHOOL', hs.undecided ? 'Undecided' : hs.name + ', ' + hs.city + ', ' + hs.state), fact('CLASS OF', String(T.classOf)),
        fact('COLLEGE', col ? col.name + (col.sample ? ' (sample)' : '') : (CFG.year < T.classOf ? 'Undecided' : 'None')),
        fact('DRAFT', draftFact)
      ].join('');

      $('career-rank').hidden = !c.classRank;
      if (c.classRank) {
        $('career-rank').innerHTML = '<b>' + (CFG.year >= T.classOf ? 'Finished: ' : 'Class of ' + T.classOf + ': ') + '</b>' + ui.esc(ui.rankLine(c.classRank)) + ' and ' +
          ui.esc(c.classRank.position.text.replace(/^[AO]/, function (x) { return x.toLowerCase(); })) + ' at ' + c.classRank.pos + '. <a href="#rankings">Class rankings ▸</a>';
      }

      /* recruiting: offers in the senior year, signing in the signing periods */
      drawRep();
      drawCamp(c);
      var sg = c.signing;
      $('recruit-wrap').hidden = !c.offers;
      if (c.offers) {
        var signed = col && !col.sample;
        var note;
        if (signed) {
          note = (mine ? 'You signed' : 'He signed') + ' with <b>' + ui.esc(col.name) + '</b> (' + ui.esc(col.conf) + '). A letter of intent is binding, so that\'s where ' +
            (mine ? 'you\'ll' : 'he\'ll') + ' play in ' + T.seasonLabel(T.classOf) + '.';
        } else if (sg.before) {
          note = 'Scholarship offers so far. The early signing period opens ' + T.fmt(sg.early) + '; ' + (mine ? 'you' : 'he') + ' can sign a letter of intent from then until ' + T.fmt(sg.end) + '.';
        } else {
          note = 'The signing period is open until ' + T.fmt(sg.end) + '. ' + (mine ? 'Pick one: a letter of intent is binding.' : 'Only he can sign.') +
            ' Bigger programs mean better teammates and more of the country watching; the conference sets who you play every week. If you don\'t sign by then, the sample signs you with the top offer.';
        }
        $('recruit-note').innerHTML = note;
        $('recruit-offers').innerHTML = c.offers.map(function (o) {
          var chosen = signed && col.id === o.id;
          return '<div class="card-95 sponsor' + (chosen ? ' is-chosen' : '') + '"><span class="sponsor__head"><span class="card-95__name">' + ui.esc(o.name) + '</span>' +
            '<span class="stars" title="Program: ' + o.prestige + ' of 5">' + stars(o.prestige) + '</span></span>' +
            '<span class="sponsor__crit">' + ui.esc(o.conf) + '</span>' +
            '<span class="soft-95">Interest ' + o.interest + ' of 100</span>' +
            (mine && !signed && sg.open ? '<span class="row" style="gap:8px"><button class="btn-95 btn-95--default" type="button" data-commit="' + o.id + '">Sign</button></span>' : '') +
            (chosen ? '<span class="chip-live">SIGNED</span>' : '') + '</div>';
        }).join('');
      }

      /* the draft: eligibility, stock, declare or withdraw; or how it went */
      var d = c.draft;
      $('draft-wrap').hidden = !(d || c.drafted || c.undrafted);
      $('draft-actions').innerHTML = '';
      $('draft-facts').innerHTML = '';
      if (c.drafted || c.undrafted) {
        $('draft-head').textContent = 'The ' + (c.drafted ? c.drafted.year : c.undrafted) + ' draft';
        $('draft-text').innerHTML = c.drafted
          ? 'Taken No. ' + c.drafted.pick + ' overall (round ' + c.drafted.round + ') by the <b>' + ui.esc(c.drafted.team.full) + '</b>. ' +
            '<a href="#timeline/draft">See the whole draft ▸</a>'
          : 'Went undrafted. A free agent can sign with any team.';
      } else if (d) {
        $('draft-head').textContent = 'The ' + d.year + ' draft';
        $('draft-text').textContent = c.stage.level === 'hs'
          ? 'The first draft ' + (mine ? 'you' : 'he') + ' can enter, after one college season. A freshman can declare by the early-entry deadline and take his name back once.'
          : d.text;
        var f = [fact('DRAFT', T.fmt(d.draftDate))];
        if (d.status === 'early' || d.status === 'declared') {
          f.push(fact('DECLARE BY', T.fmt(d.earlyEntry)), fact('WITHDRAW BY', T.fmt(d.withdraw)));
        }
        if (c.stock) {
          f.push(fact('BOARD', 'No. ' + c.stock.rank + ' of ' + c.stock.of), fact('PROJECTED', c.stock.text),
            fact('RANGE', 'Picks ' + c.stock.range[0] + '-' + c.stock.range[1]));
        }
        $('draft-facts').innerHTML = f.join('');
        if (mine && d.canDeclare) {
          $('draft-actions').innerHTML = '<button class="btn-95 btn-95--default" type="button" data-declare="' + d.year + '">Declare for the ' + d.year + ' draft</button>' +
            '<span class="soft-95">' + (d.canReturn ? 'You can take it back once, by ' + T.fmt(d.withdraw) + '.' : 'This time it\'s for good.') + '</span>';
        } else if (mine && d.canWithdraw) {
          $('draft-actions').innerHTML = '<button class="btn-95" type="button" data-withdraw="' + d.year + '">Withdraw and go back to school</button>' +
            '<span class="soft-95">Only once. After that, declaring is for good.</span>';
        }
      }

      $('career-road').innerHTML = '<thead><tr><th scope="col">SEASON</th><th scope="col">LEVEL</th><th scope="col">TEAM</th><th scope="col" class="num">OVR</th></tr></thead><tbody>' +
        c.road.map(function (r) {
          var cls = r.now ? ' class="is-picking"' : (r.future || r.later ? ' class="is-past"' : '');
          return '<tr' + cls + '><td class="nowrap">' + ui.esc(r.season) + '</td><td>' + ui.esc(r.stage.label) + '</td><td' +
            (r.future ? '>' : ' title="' + ui.esc(r.team.name) + '">' + ui.esc(r.team.kind === 'nba' ? r.team.name : r.team.short)) +
            '</td><td class="num">' + (r.ovr == null ? '' : r.ovr) + '</td></tr>';
        }).join('') + '</tbody>';
    }
    on('career', function (e) {
      var commit = e.target.closest('[data-commit]');
      var declare = e.target.closest('[data-declare]');
      var withdraw = e.target.closest('[data-withdraw]');
      var btn = commit || declare || withdraw;
      if (!btn) { return; }
      btn.disabled = true;
      var job = commit ? data.commitCollege(ctx.me, commit.getAttribute('data-commit'))
        : declare ? data.declareForDraft(ctx.me, Number(declare.getAttribute('data-declare')))
          : data.withdrawFromDraft(ctx.me, Number(withdraw.getAttribute('data-withdraw')));
      job.then(function (res) {
        var msg = commit ? 'You signed with <b>' + ui.esc(res.college.name) + '</b>. See you in ' + T.seasonLabel(T.classOf) + '.'
          : declare ? 'You\'re in the ' + declare.getAttribute('data-declare') + ' draft.'
            : 'You\'re back in school for next season.';
        ui.toast('CAREER.EXE', msg, 'players');
        return reload();
      }, function (err) { btn.disabled = false; ui.toast('CAREER.EXE', ui.esc(err.message), 'players'); });
    });

    /* --- contract and XP salary ------------------------------------------------ */
    function drawContract() {
      if (!has('contract')) { return; }
      var p = player;
      var year = CFG.year;
      var worth = X.marketValue({ ovr: p.ovr, age: p.age, year: year, yearsInLeague: p.yearsInLeague });
      var max = X.maxContract(year, p.yearsInLeague);
      var min = X.vetMinimum(year);
      var c = p.contract;
      var amateur = p.phase !== 'nba';
      $('contract-note').hidden = !amateur;
      $('contract-note').textContent = 'No contract until the draft.';
      /* an amateur has nothing to sign yet: no salary table */
      $('contract-facts').hidden = amateur;
      $('salary-wrap').hidden = amateur;
      if (amateur) { return; }
      var facts = [
        ['TEAM', c ? c.team : p.team], ['YEARS', c ? c.years + (c.rookie ? ' (rookie scale)' : '') : (amateur ? 'None' : 'TBD')], ['SALARY', c ? X.fmtMillions(c.aav) + ' a season' : 'TBD'],
        ['XP SALARY', c ? X.fmtXp(c.xp) + ' a season' : 'TBD'],
        [amateur ? 'WORTH IF A PRO' : 'WORTH NOW', X.fmtMillions(worth) + ' a season'],
        ['CAP ' + CFG.season, X.fmtMillions(X.salaryCap(year))], ['MAX DEAL', X.fmtMillions(max)], ['VET MINIMUM', X.fmtMillions(min)]
      ];
      $('contract-facts').innerHTML = facts.map(function (f) {
        return '<div class="fact"><span class="fact__label">' + f[0] + '</span><span class="fact__value">' + ui.esc(f[1]) + '</span></div>';
      }).join('');
      var rows = [
        ['Rookie scale', 'Your first deal, whatever you\'re worth', X.salaryXP({ rookieScale: true })],
        ['At your worth', X.fmtMillions(worth), X.salaryXP({ aav: worth, market: worth })],
        ['10% under', X.fmtMillions(worth * 0.9), X.salaryXP({ aav: worth * 0.9, market: worth })],
        ['23% under', X.fmtMillions(worth * 0.77) + ' (like $23.0M when worth $30.0M)', X.salaryXP({ aav: worth * 0.77, market: worth })],
        ['40% under', X.fmtMillions(worth * 0.6), X.salaryXP({ aav: worth * 0.6, market: worth })],
        ['A max deal', 'Once your worth reaches the max', X.salaryXP({ aav: max, market: max, max: true })],
        ['Veteran minimum', 'When that\'s all you\'re worth', X.salaryXP({ aav: min, market: min, vetMin: true })]
      ];
      $('salary-table').innerHTML = '<thead><tr><th scope="col">IF YOU SIGN</th><th scope="col">FOR</th><th scope="col" class="num">XP EVERY OFFSEASON</th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><th scope="row">' + r[0] + '</th><td>' + ui.esc(r[1]) + '</td><td class="num">' + X.fmtXp(r[2]) + '</td></tr>';
        }).join('') + '</tbody>';
    }

    /* --- sponsors -------------------------------------------------------------------- */
    function drawSponsors(res) {
      if (!has('sponsors')) { return; }
      var offers = res && res.offers;
      var deals = player.deals;
      $('sponsors-closed').hidden = !(res && res.closed);
      $('sponsors-closed').textContent = (res && res.closed) || '';
      if (res && res.closed) {
        $('deal-count').textContent = '';
        $('deals').innerHTML = '';
        $('offers-wrap').hidden = true;
        return;
      }
      $('deal-count').textContent = deals.length + ' of ' + X.MAX_DEALS;
      $('deals').innerHTML = deals.length ? deals.map(function (d) { return dealHtml(d, false); }).join('')
        : '<p style="margin:0;color:#000">No sponsors yet.' + (mine ? ' Sign one of the offers below.' : '') + '</p>';
      $('offers-wrap').hidden = !mine;
      if (!mine || !offers) { return; }
      var full = deals.length >= X.MAX_DEALS;
      $('offers').innerHTML = offers.length ? offers.map(function (o) { return dealHtml(o, true); }).join('')
        : '<p style="margin:0;color:#000">No more offers this season. New ones come every season.</p>';
      if (full) { $('offers').querySelectorAll('[data-sign]').forEach(function (b) { b.disabled = true; b.title = 'You have three sponsors already'; }); }
    }
    on('sponsors', function (e) {
      var sign = e.target.closest('[data-sign]');
      var decline = e.target.closest('[data-decline]');
      if (sign) {
        sign.disabled = true;
        data.signSponsor(ctx.me, sign.getAttribute('data-sign')).then(function (res) {
          EGE.shell.refreshWallet(ctx.me);
          ui.toast('SPONSOR.EXE', 'Signed with <b>' + ui.esc(res.deal.sponsor) + '</b>. ' + payText(res.deal.pays, res.deal.bonus) + ' signing bonus is in your wallet.', 'cash');
          return reload();
        }, function (err) { sign.disabled = false; ui.toast('SPONSOR.EXE', ui.esc(err.message), 'cash'); });
      }
      if (decline) {
        data.declineSponsor(ctx.me, decline.getAttribute('data-decline')).then(reload);
      }
    });

    /* --- hot streaks ------------------------------------------------------------ */
    function drawStreaks(res) {
      if (!has('streaks')) { return; }
      var burning = player.streaks.burning;
      var show = mine ? !!res : burning.length > 0;
      $('streaks-head').hidden = !show;
      $('streaks-win').hidden = !show;
      if (!show) { return; }
      var done = mine ? res.lit.filter(function (l) { return l.status === 'done'; }).slice(0, 3) : [];
      $('streaks-burning').innerHTML = burning.concat(done).map(ui.streakLine).join('') ||
        '<p style="margin:0">Nothing burning right now.</p>';
      if (!mine) {
        $('streaks-note').textContent = '';
        $('streaks-owned').innerHTML = '';
        return;
      }
      var when = res.next ? (res.next.n === 1 ? 'the ' + res.next.season + ' opener' : 'game ' + res.next.n + ' of ' + (res.next.n + res.next.left - 1)) : '';
      $('streaks-note').innerHTML = !res.owned.length ? (res.lit.length ? 'No streaks left to light.'
        : EGE.camps && CFG.date <= EGE.camps.season().lastEnd ? 'No streaks to light yet. Your summer camp hands them out: <a href="#camps">see the five camps ▸</a>'
          : 'No streaks to light.')
        : (res.canLight ? 'Light one and it starts with your next game (' + when + '). Two can burn at once, never two of the same skill, and a streak ends with the season.'
          : ui.esc(res.why));
      $('streaks-owned').innerHTML = res.owned.map(function (s) {
        var off = !res.canLight || s.blocked;
        return '<div class="card-95 streak-card streak-card--' + s.tier + '">' +
          '<span class="streak-card__head">' + ui.flame(s.tier, 24, false) + '<span class="card-95__name">' + ui.esc(s.label) + '</span></span>' +
          '<span>' + ui.esc(s.text) + '.</span>' +
          '<span class="soft-95">' + 'From ' + ui.esc(s.source) + '</span>' +
          (s.short && res.canLight && !s.blocked ? '<span class="soft-95"><b>Only ' + s.short + ' games left this season: the other ' + (ST.tiers[s.tier].games - s.short) + ' would be lost.</b></span>' : '') +
          (s.blocked ? '<span class="soft-95">' + ui.esc(s.blocked) + '</span>' : '') +
          '<button class="btn-95' + (off ? '' : ' btn-95--default') + '" type="button" data-light="' + ui.esc(s.id) + '"' + (off ? ' disabled' : '') + '>Light it</button></div>';
      }).join('');
    }
    on('streaks', function (e) {
      var btn = e.target.closest('[data-light]');
      if (!btn) { return; }
      btn.disabled = true;
      data.lightStreak(ctx.me, btn.getAttribute('data-light')).then(function (l) {
        ui.toast('STREAKS.EXE', '<b>' + ui.esc(l.label) + '</b> is lit: ' + ui.esc(l.text) + ', starting with your next game.', 'hot-streak');
        return reload();
      }, function (err) { btn.disabled = false; ui.toast('STREAKS.EXE', ui.esc(err.message), 'hot-streak'); });
    });

    function sticker(kind) {
      return '<span class="sticker sticker--' + kind + '">' + data.boosters[kind].mult + '</span>';
    }

    function drawSchedule() {
      if (!has('schedule')) { return; }
      var limit = EGE.config.boosterLimit;
      $('booster-count').textContent = 'BOOSTERS ' + player.boostersPlaced + ' / ' + limit;
      var ahead = player.schedule.filter(function (g) { return !g.played; });
      var games = mine ? ahead : player.schedule;
      if (!games.length) {
        $('schedule').innerHTML = '<tbody><tr><td>No games left this season.</td></tr></tbody>';
        return;
      }
      $('schedule').innerHTML = '<thead><tr><th scope="col">WK</th><th scope="col">OPP</th><th scope="col">' + (mine ? 'WHEN' : 'RESULT') + '</th>' +
        (mine ? '' : '<th scope="col">LINE</th>') + '<th scope="col">STREAK</th><th scope="col">BOOSTER</th></tr></thead><tbody>' +
        games.map(function (g) {
          var cell = '<span class="muted">—</span>';
          if (g.booster && !g.played && mine) {
            cell = '<button class="peel" type="button" data-peel="' + g.week + '" aria-label="Peel the ' + g.booster + ' booster off week ' + g.week + '">' + sticker(g.booster) + '</button>';
          } else if (g.booster) {
            cell = sticker(g.booster);
          } else if (!g.played && mine) {
            cell = '<button class="slot" type="button" data-slot="' + g.week + '" aria-label="Add a booster to week ' + g.week + '"' +
              (player.boostersPlaced >= limit ? ' disabled title="Season limit reached"' : '') + '>+</button>';
          }
          var current = g.week === player.week ? ' class="is-picking"' : '';
          return '<tr' + current + '><td>' + g.week + '</td><td>' + (g.home ? 'vs ' : '@ ') + ui.esc(g.opp) + '</td>' +
            '<td' + (g.played ? ' class="' + (g.result === 'W' ? 'win' : (g.result === 'L' ? 'loss' : '')) + '"' : '') + '>' + (g.played ? g.result + ' ' + g.score : (g.week === player.week ? 'THIS WEEK' : 'Upcoming')) + '</td>' +
            (mine ? '' : '<td class="nowrap">' + (g.played ? ui.esc(ui.statText(g.box)) : '') + '</td>') +
            '<td><span class="streak-cell">' + (g.streaks || []).map(function (x) { return ui.flame(x.tier, 12, ST.label(x)); }).join('') + '</span></td>' +
            '<td style="padding-top:4px;padding-bottom:4px">' + cell + '</td></tr>';
        }).join('') + '</tbody>';
    }

    /* --- the sticker drawer ------------------------------------------------ */
    function openDrawer(week, from) {
      drawerWeek = week;
      lastSlot = from;
      data.getInventory(ctx.me).then(function (inv) {
        $('drawer-title').firstChild.nodeValue = 'BOOSTERS.EXE · WEEK ' + week + ' ';
        $('drawer-picks').innerHTML = ['holo', 'gold', 'silver'].map(function (k) {
          var n = inv.boosters[k] || 0;
          return '<button class="drawer__pick" type="button" data-pick="' + k + '"' + (n ? '' : ' disabled') + '>' +
            '<span class="sticker sticker--lg sticker--' + k + '">' + data.boosters[k].mult + '</span>' +
            data.boosters[k].name + '<span class="count-chip">× ' + n + '</span></button>';
        }).join('');
        $('drawer-note').innerHTML = EGE.icon('booster') + '<span>' + player.boostersPlaced + ' of ' + EGE.config.boosterLimit +
          ' placed this season. Out of stickers? <a href="#shop/boosters">Buy more</a>.</span>';
        $('drawer').hidden = false;
        var first = $('drawer-picks').querySelector('button:not(:disabled)') || $('drawer-close');
        first.focus();
      });
    }
    function closeDrawer() {
      $('drawer').hidden = true;
      if (lastSlot && document.body.contains(lastSlot)) { lastSlot.focus(); }
    }
    if (has('drawer')) {
      $('drawer-close').addEventListener('click', closeDrawer);
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('drawer').hidden) { closeDrawer(); } }, { signal: signal });
    }
    on('drawer', function (e) {
      var btn = e.target.closest('[data-pick]');
      if (!btn) { return; }
      data.placeBooster(ctx.me, drawerWeek, btn.getAttribute('data-pick')).then(function () {
        $('drawer').hidden = true;
        return reload();
      }, function (err) { ui.toast('BOOSTERS.EXE', ui.esc(err.message), 'booster'); });
    });
    on('schedule', function (e) {
      var slot = e.target.closest('[data-slot]');
      var peel = e.target.closest('[data-peel]');
      if (slot) { openDrawer(Number(slot.getAttribute('data-slot')), slot); }
      if (peel) {
        data.peelBooster(ctx.me, Number(peel.getAttribute('data-peel'))).then(reload, function (err) {
          ui.toast('BOOSTERS.EXE', ui.esc(err.message), 'booster');
        });
      }
    });

    /* everything again, after a change (and what the page adds: onChange) */
    function reload() {
      return Promise.all([data.getPlayer(id), mine ? data.getSponsors(ctx.me) : Promise.resolve(null), data.getCareer(id),
        mine ? data.getStreaks(ctx.me) : Promise.resolve(null)]).then(function (res) {
        if (signal.aborted) { return; }
        player = res[0];
        if (opts.onChange) { opts.onChange(player); }
        drawLog();
        drawContract();
        drawSponsors(res[1]);
        drawCareer(res[2]);
        drawStreaks(res[3]);
        drawSchedule();
      });
    }
    return { load: reload };
  };
}());
