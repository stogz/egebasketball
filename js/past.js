/* ==========================================================================
   EGE in the NBA: the season before the sim. The real 1996-97 season
   (js/season-1996.js, built by tools/build-1996.js), in the shapes the
   team pages use, so #team/chi97 and #teams/97 look like any other year.
   It has no front offices or contracts: those start with 1997-98.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var D = EGE.season1996;
  if (!D) { return; }
  var F = EGE.franchises;

  function franchise(id) { return F.forSeason(D.year).filter(function (f) { return f.id === id; })[0]; }

  /* the final standings, as data.listStandings gives them */
  function standings() {
    var cities = {};
    F.forSeason(D.year).forEach(function (f) { cities[f.city] = (cities[f.city] || 0) + 1; });
    function rows(conf) {
      var list = F.finish1996[conf];
      return list.map(function (r, i) {
        var f = franchise(r[0]);
        return { rank: i + 1, id: f.id, team: cities[f.city] > 1 ? f.city.replace('Los Angeles', 'LA') + ' ' + f.name : f.city, full: f.full, abbr: f.abbr,
          w: r[1], l: r[2], pct: (r[1] / (r[1] + r[2])).toFixed(3).replace(/^0/, ''),
          gb: i === 0 ? '—' : ((list[0][1] - r[1] + r[2] - list[0][2]) / 2).toFixed(1) };
      });
    }
    return { east: rows('East'), west: rows('West'), playoffLine: 8, playInLine: 0, games: 82, of: 82, real: true };
  }

  /* a player: ratings are two digits each, in the order of js/attributes.js */
  function player(p) {
    var ratings = {};
    EGE.attributes.list.forEach(function (a, i) { ratings[a.key] = Number(p[7].substr(i * 2, 2)); });
    var b = D.bios[p[0]];
    return { id: p[0], name: p[1], pos: p[2], age: p[3], ovr: p[4], nbaId: p[5], pos2: p[6], ratings: ratings, real: true,
      bio: b ? { height: b[0], weight: b[1], college: b[2], country: b[3], draftYear: b[4], pick: b[5] } : EGE.real.player(p[0]) };
  }

  /* a team that season: roster, and the five who started most, PG to C */
  function team(id) {
    var t = D.teams[id];
    if (!t) { return null; }
    var f = franchise(id);
    var roster = t.players.map(player);
    return { id: id, city: f.city, name: f.name, full: f.full, abbr: f.abbr, conf: f.conf, theme: f.theme, past: true, roster: roster,
      five: t.five.map(function (pid) { return roster.filter(function (p) { return p.id === pid; })[0]; }) };
  }

  /* its players' totals and its ratings, as data.simTeam gives them */
  function stats(id) {
    var t = D.teams[id];
    if (!t) { return null; }
    var players = {};
    function part(v) {
      if (!v) { return null; }
      var o = {};
      D.keys.forEach(function (k, i) { o[k] = v[i]; });
      return o;
    }
    t.players.forEach(function (p) { players[p[0]] = { rs: part(p[8]), po: part(p[9]) }; });
    return { players: players, rating: { off: t.rating[0], def: t.rating[1] } };
  }

  /* everything a player did that season, one entry a team: [{ team, rs, po }] */
  function lines(pid) {
    var out = [];
    Object.keys(D.teams).forEach(function (id) {
      if (!D.teams[id].players.some(function (p) { return p[0] === pid; })) { return; }
      var s = stats(id).players[pid];
      out.push({ team: franchise(id).abbr, rs: s.rs, po: s.po });
    });
    return out;
  }

  /* the real 1997 playoffs, a round at a time: each series' winner and the
     games it lost on the way */
  var PLAYOFFS = [
    { chi: 0, atl: 2, nyk: 0, mia: 2, uta: 0, lal: 1, hou: 0, okc: 2 },
    { chi: 1, mia: 3, uta: 1, hou: 3 },
    { chi: 1, uta: 2 },
    { chi: 2 }
  ];
  /* as data.bracket gives them */
  function bracket() {
    var S = EGE.season;
    var seeds = {};
    ['East', 'West'].forEach(function (c) { seeds[c] = F.finish1996[c].slice(0, 8).map(function (r) { return r[0]; }); });
    return S.tree(D.year, seeds, function (id, round, ids) {
      var winner = ids.filter(function (t) { return PLAYOFFS[round - 1][t] !== undefined; })[0];
      var wins = {};
      ids.forEach(function (t) { wins[t] = t === winner ? Math.ceil(S.bestOf(D.year, round) / 2) : PLAYOFFS[round - 1][winner]; });
      return { wins: wins, winner: winner };
    });
  }

  EGE.past = { year: D.year, standings: standings, team: team, stats: stats, lines: lines, bracket: bracket };
}());
