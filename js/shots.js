/* ==========================================================================
   EGE '99: pictures of real players, from TheSportsDB (www.thesportsdb.com)
   The browser asks for a player the first time he comes up and remembers the
   answer for a month. Best first: the full-body one, the cutout (his upper
   body), then nba.com's headshot. TheSportsDB doesn't have everybody, and
   allows 30 questions a minute (two a player), so a page should wait until
   its player has settled before it asks.

     EGE.shots.of({ id, name, born, nbaId }).then(function (shot) { ... })
        shot.src    addresses to try, one after another: any can be missing
        shot.page   his page there (none: they don't have him), and
        shot.by     who took it and the licence, when it says to name him, and
        shot.from   where the picture is from

   Sam chose the site on 2026-12-30. Its terms: pictures that aren't marked
   Creative Commons haven't been cleared for reuse.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;
  var API = 'https://www.thesportsdb.com/api/v1/json/123/';       /* 123: their free key */
  var NBA = 'https://cdn.nba.com/headshots/nba/latest/260x190/';
  var KEY = 'ege.shots';
  var MONTH = 30 * 24 * 3600 * 1000;

  function known() {
    try { return JSON.parse(window.localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function remember(id, found) {
    var all = known();
    all[id] = Object.assign({ at: Date.now() }, found);
    try { window.localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* this visit only */ }
  }

  function ask(what) {
    return window.fetch(API + what, { signal: AbortSignal.timeout(5000) }).then(function (r) {
      if (!r.ok) { throw new Error('TheSportsDB: ' + r.status); }
      return r.json();
    });
  }
  function plain(name) { return String(name).normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase(); }
  function https(url) { return /^https:\/\//.test(url || '') ? url : ''; }

  /* the same name, a basketball player, and born when he was: there's a boxer
     called Kendall Gill */
  function look(p) {
    return ask('searchplayers.php?p=' + encodeURIComponent(p.name)).then(function (r) {
      var him = (r.player || []).filter(function (x) {
        var year = parseInt(x.dateBorn, 10);
        return x.strSport === 'Basketball' && plain(x.strPlayer) === plain(p.name) && !(p.born && year && Math.abs(year - p.born) > 1);
      })[0];
      if (!him) { return {}; }
      return ask('lookupplayer.php?id=' + encodeURIComponent(him.idPlayer)).then(function (l) {
        var x = (l.players || [])[0] || him;
        return { id: him.idPlayer, body: https(x.strRender), cutout: https(x.strCutout || him.strCutout),
          by: x.strCreativeCommons === 'Yes' ? x.strCreativeCommonsAttribution || '' : '' };
      });
    });
  }

  /* "By Erik Drost - https://www.flickr.com/..., CC BY 2.0, https://..." */
  function credit(text) {
    var parts = (text || '').split(/,\s+|\s+-\s+/);
    var link = function (s) { return /^https?:/.test(s); };
    return { by: parts.filter(function (s) { return s && !link(s); }).join(', '), from: https(parts.filter(link)[0]) };
  }

  function shot(p, found) {
    var src = [];
    [found.body, found.cutout].forEach(function (url) { if (url) { src.push(url + '/medium', url); } });
    return { page: src.length ? 'https://www.thesportsdb.com/player/' + found.id : '', by: credit(found.by).by, from: credit(found.by).from,
      src: src.concat(p.nbaId ? NBA + p.nbaId + '.png' : []) };
  }

  EGE.shots = {
    of: function (p) {
      var had = known()[p.id];
      if (had && Date.now() - had.at < MONTH) { return Promise.resolve(shot(p, had)); }
      return look(p).then(function (found) { remember(p.id, found); return shot(p, found); },
        function () { return shot(p, {}); });       /* no answer: ask again next time */
    }
  };
}());
