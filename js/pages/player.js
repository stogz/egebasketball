/* ==========================================================================
   EGE in the NBA: a player's card. #stogsdill
   On your own card, the dashed + on an upcoming game opens the booster
   drawer. Stickers on unplayed games can be peeled off; played ones stay.
   Game log: each game's grade and pay. Contract: worth and XP salary.
   Career: where he's been and what's next. On your own card that's where
   you sign with a college (senior year) and declare for the draft.
   Sponsors: active deals, and on your own card this season's offers.
   Hot streaks: the ones burning (anyone sees those, on the schedule too),
   and on your own card the ones you have, to light.
   Headshots: drop a picture at img/headshots/<id>.png (3:4, e.g. 600x800)
   and add the id to headshots in js/config.js.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var ui = EGE.ui;
  var data = EGE.data;
  var A = EGE.attributes;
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

  EGE.view('player', { title: 'Player', tab: 'players', mount: function (ctx, arg, signal) {
    var id = arg;
    var mine = id === ctx.me;
    var player = null;
    var drawerWeek = null;
    var lastSlot = null;

    /* tabs */
    var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab-95'));
    tabs.forEach(function (t) {
      t.addEventListener('click', function () {
        tabs.forEach(function (o) {
          o.setAttribute('aria-selected', String(o === t));
          $(o.getAttribute('aria-controls')).hidden = o !== t;
        });
      });
    });
    $('awards-icon').innerHTML = EGE.icon('league', 36);

    function drawCard() {
      var p = player;
      document.title = p.name + ' · EGE in the NBA';
      EGE.shell.markTab(mine ? '' : 'players', p.last);
      $('path').textContent = 'C:\\EGE\\PLAYERS\\' + p.last.toUpperCase() + '.EXE';
      $('first').textContent = p.first.toUpperCase();
      $('last').textContent = p.last;
      $('jersey').textContent = '#' + p.jersey;
      $('team').textContent = p.teamShort;
      $('team').title = p.team;
      $('pos').textContent = 'POS ' + p.pos;
      $('ovr').textContent = p.ovr;
      $('ovr-tier').textContent = p.tier.toUpperCase() + ' TIER';
      $('trend').textContent = p.trend == null ? '' : (p.trend > 0 ? '▲ +' + p.trend + ' this season' : (p.trend < 0 ? '▼ ' + p.trend + ' this season' : '— even this season'));
      $('trend').className = 'ovr-orb__trend' + (p.trend < 0 ? ' loss' : '');

      /* headshot: a picture if there is one, the dashed slot if not */
      $('headshot').innerHTML = '<div class="headshot headshot--empty" role="img" aria-label="No photo yet"></div>';
      if ((EGE.config.headshots || []).indexOf(p.id) !== -1) {
        var img = new Image();
        img.className = 'headshot';
        img.alt = p.name;
        img.onload = function () { $('headshot').replaceChildren(img); };
        img.src = 'img/headshots/' + p.id + '.png';
      }

      var facts = [['HEIGHT', p.height], ['FROM', p.from], ['CONF', p.conference], ['EXP', p.experience], ['DRAFT', p.draft],
        ['LEVEL', p.level], ['BEST FIT', p.bestPos], ['ARCHETYPE', p.archetype]];
      /* nobody has given a weight yet */
      if (p.weight !== 'TBD') { facts.splice(1, 0, ['WEIGHT', p.weight]); }
      if (p.injury) { facts.push(['STATUS', '<span class="loss">' + ui.esc(p.injury) + '</span>']); }
      $('facts').innerHTML = facts.map(function (f) {
        return '<div class="fact"><span class="fact__label">' + f[0] + '</span><span class="fact__value">' + (f[0] === 'STATUS' ? f[1] : ui.esc(f[1])) + '</span></div>';
      }).join('');

      var s = p.stats;
      $('gp').textContent = s.gp + ' GP · ' + s.min.toFixed(1) + ' MIN';
      $('averages').innerHTML = [['PTS', s.pts], ['REB', s.reb], ['AST', s.ast], ['STL', s.stl], ['BLK', s.blk], ['FG%', s.fg], ['3P%', s.tp]]
        .map(function (x) {
          return '<div class="cell stat"><span class="lbl" style="font-size:18px">' + x[0] + '</span><span class="stat__value">' + (s.gp && x[1] != null ? x[1].toFixed(1) : '—') + '</span></div>';
        }).join('');

      function bar(label, n, about) {
        var b = A.band(n);
        return '<span class="lbl" style="font-size:17px"' + (about ? ' title="' + ui.esc(about) + '"' : '') + '>' + label + '</span>' +
          '<span class="bar"><span class="bar__fill" style="width:' + n + '%"></span></span>' +
          '<span class="ratings__num band--' + b.key + '" title="' + ui.esc(b.label + ': ' + b.blurb) + '">' + n + '</span>';
      }
      $('ratings').innerHTML = A.groups.map(function (g) { return bar(g.label, A.groupAverage(p.ratings, g.key)); }).join('');
      /* a burning streak shows on its ratings (the overall doesn't move) */
      var hotTier = {};
      p.streaks.burning.forEach(function (l) { ST.skill[l.skill].attrs.forEach(function (k) { hotTier[k] = l.tier; }); });
      $('all-ratings').innerHTML = A.groups.map(function (g) {
        return '<span class="ratings__group">' + ui.esc(g.label.toUpperCase()) + (g.trainingOnly ? ' · TRAINING ONLY' : '') + '</span>' +
          g.items.map(function (a) {
            var plus = p.streaks.boosts[a.key] || 0;
            var n = plus ? Math.min(99, p.ratings[a.key] + plus) : p.ratings[a.key];
            var label = plus ? '<span class="rating-boost">' + a.label + ' ' + ui.flame(hotTier[a.key], 12, p.ratings[a.key] + ' + ' + plus + ' while the streak burns') + '</span>' : a.label;
            return bar(label, n, a.about) + '<span class="ratings__band band--' + A.band(n).key + '">' + A.band(n).label.toUpperCase() + '</span>';
          }).join('');
      }).join('');

      /* overall at each position; the best one is the overall */
      $('pos-strip').innerHTML = A.positions.map(function (pos) {
        var best = pos === p.bestPos;
        return '<span class="cell pos-strip__cell' + (best ? ' is-best' : '') + '" title="' + A.positionNames[pos] + (best ? ' (best fit)' : '') + '">' +
          '<span class="pixel">' + pos + '</span><span class="pos-strip__num">' + p.ovrByPos[pos] + '</span></span>';
      }).join('') + '<span class="pos-strip__arch soft">Fits as: ' + p.archetypes.map(function (a) {
        return ui.esc(a.label) + ' <span class="muted">' + a.score + '</span>';
      }).join(' · ') + '</span>';
      $('buy-link').hidden = !mine;
    }

    function drawLog() {
      var played = player.schedule.filter(function (g) { return g.played; });
      $('log').innerHTML = '<thead><tr><th scope="col">WK</th><th scope="col">OPP</th><th scope="col">RESULT</th>' +
        ui.statHead() +
        '<th scope="col">GRADE</th><th scope="col" class="num">XP</th><th scope="col" class="num">CASH</th></tr></thead><tbody>' +
        played.slice().reverse().map(function (g) {
          var pay = g.pay || {};
          var grade = pay.grade
            ? '<span class="grade grade--' + pay.grade.key + '" title="Game Score ' + pay.gameScore + ', expected ' + pay.expected + ' in ' + g.box.min + ' minutes">' + pay.grade.label + '</span>'
            : '<span class="muted">' + (g.box && g.box.sec > 0 ? '—' : 'DNP') + '</span>';
          var fire = (g.streaks || []).map(function (x) { return ui.flame(x.tier, 12, ST.label(x)); }).join('');
          return '<tr><td class="nowrap">' + g.week + (fire ? ' ' + fire : '') + '</td><td>' + (g.home ? 'vs ' : '@ ') + ui.esc(g.opp) + '</td>' +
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
    $('tab-career').addEventListener('click', function (e) {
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
    $('tab-sponsors').addEventListener('click', function (e) {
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
    $('streaks-owned').addEventListener('click', function (e) {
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
      var limit = EGE.config.boosterLimit;
      $('booster-count').textContent = 'BOOSTERS ' + player.boostersPlaced + ' / ' + limit;
      $('schedule').innerHTML = '<thead><tr><th scope="col">WK</th><th scope="col">OPP</th><th scope="col">RESULT</th>' +
        '<th scope="col">LINE</th><th scope="col">STREAK</th><th scope="col">BOOSTER</th></tr></thead><tbody>' +
        player.schedule.map(function (g) {
          var cell = '';
          if (g.booster && !g.played && mine) {
            cell = '<button class="peel" type="button" data-peel="' + g.week + '" aria-label="Peel the ' + g.booster + ' booster off week ' + g.week + '">' + sticker(g.booster) + '</button>';
          } else if (g.booster) {
            cell = sticker(g.booster);
          } else if (!g.played && mine) {
            cell = '<button class="slot" type="button" data-slot="' + g.week + '" aria-label="Add a booster to week ' + g.week + '"' +
              (player.boostersPlaced >= limit ? ' disabled title="Season limit reached"' : '') + '>+</button>';
          } else {
            cell = '<span class="muted">—</span>';
          }
          var current = g.week === player.week ? ' class="is-picking"' : '';
          return '<tr' + current + '><td>' + g.week + '</td><td>' + (g.home ? 'vs ' : '@ ') + ui.esc(g.opp) + '</td>' +
            '<td' + (g.played ? ' class="' + (g.result === 'W' ? 'win' : (g.result === 'L' ? 'loss' : '')) + '"' : '') + '>' + (g.played ? g.result + ' ' + g.score : (g.week === player.week ? 'THIS WEEK' : 'Upcoming')) + '</td>' +
            '<td class="nowrap">' + (g.played ? ui.esc(ui.statText(g.box)) : '') + '</td>' +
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
          ' placed this season. Out of stickers? <a href="#shop/boosters">Buy more in the shop</a>.</span>';
        $('drawer').hidden = false;
        var first = $('drawer-picks').querySelector('button:not(:disabled)') || $('drawer-close');
        first.focus();
      });
    }
    function closeDrawer() {
      $('drawer').hidden = true;
      if (lastSlot && document.body.contains(lastSlot)) { lastSlot.focus(); }
    }
    $('drawer-close').addEventListener('click', closeDrawer);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('drawer').hidden) { closeDrawer(); } }, { signal: signal });
    $('drawer-picks').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-pick]');
      if (!btn) { return; }
      data.placeBooster(ctx.me, drawerWeek, btn.getAttribute('data-pick')).then(function () {
        $('drawer').hidden = true;
        return reload();
      }, function (err) { ui.toast('BOOSTERS.EXE', ui.esc(err.message), 'booster'); });
    });
    $('schedule').addEventListener('click', function (e) {
      var slot = e.target.closest('[data-slot]');
      var peel = e.target.closest('[data-peel]');
      if (slot) { openDrawer(Number(slot.getAttribute('data-slot')), slot); }
      if (peel) {
        data.peelBooster(ctx.me, Number(peel.getAttribute('data-peel'))).then(reload, function (err) {
          ui.toast('BOOSTERS.EXE', ui.esc(err.message), 'booster');
        });
      }
    });

    function reload() {
      return Promise.all([data.getPlayer(id), mine ? data.getSponsors(ctx.me) : Promise.resolve(null), data.getCareer(id),
        mine ? data.getStreaks(ctx.me) : Promise.resolve(null)]).then(function (res) {
        player = res[0];
        drawCard();
        drawLog();
        drawContract();
        drawSponsors(res[1]);
        drawCareer(res[2]);
        drawStreaks(res[3]);
        drawSchedule();
      }, function () {
        $('player').innerHTML = '<section class="window"><div class="titlebar">ERROR.EXE</div><div class="dialog__body"><p style="margin:0">' +
          'There is no page or player called "' + ui.esc(id) + '". <a href="#players">See all players</a>.</p></div></section>';
      });
    }
    reload();
  } });
}());
