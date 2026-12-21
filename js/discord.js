/* ==========================================================================
   EGE in the NBA: Discord posts (EGE.discord)
   Publishing a week (#admin) or two NBA weeks (#sim) builds a post; this
   sends it to the league's Discord channel through a webhook, straight
   from the admin's browser, and keeps the last 40 posts with whether they
   went out, so one that didn't can be sent again from #admin.

   The webhook URL is a secret (anyone with it can post in the channel), so
   it never goes in this public repo: the admin pastes it into #admin and
   it's kept in league_state 'discord', which only admins can read
   (neon/schema.sql). In sample mode it's kept in this browser.

   Make one in Discord: channel settings > Integrations > Webhooks > New
   Webhook > Copy Webhook URL.
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};
  var N = EGE.neon;
  var KEY = 'ege.discord.v1';
  var KEEP = 40;
  var HOOK = /^https:\/\/(?:ptb\.|canary\.)?(?:discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/;

  function live() { return !!(N && N.live); }
  function read() {
    if (live()) { return N.leagueState('discord') || {}; }
    try { return JSON.parse(window.localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  /* change the row: fn(row) edits it. Live, as one save on the newest copy
     (js/neon.js transact: fn runs again if it changed meanwhile) */
  function update(fn) {
    if (live()) {
      return N.transact(function () {
        var row = read();
        var out = fn(row);
        N.saveLeague('discord', row);
        return out;
      });
    }
    var row = read();
    var out = fn(row);
    try { window.localStorage.setItem(KEY, JSON.stringify(row)); } catch (e) { /* this visit only */ }
    return Promise.resolve(out);
  }
  function isAdmin() { return !!(EGE.auth && EGE.auth.isAdmin()); }

  /* one message at a time, in order; Discord asks for a pause when it's busy */
  function sendAll(url, messages) {
    var i = 0;
    function next() {
      if (i >= messages.length) { return Promise.resolve(true); }
      var body = JSON.stringify({ content: messages[i], allowed_mentions: { parse: [] }, username: 'EGE in the NBA' });
      return window.fetch(url + '?wait=true', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body }).then(function (res) {
        if (res.status === 429) {
          return res.json().catch(function () { return {}; }).then(function (j) {
            return new Promise(function (r) { setTimeout(r, Math.min(10000, ((j && j.retry_after) || 1) * 1000)); }).then(next);
          });
        }
        if (!res.ok) { throw new Error('Discord said ' + res.status + '.'); }
        i += 1;
        return next();
      });
    }
    return next();
  }

  EGE.discord = {
    /* is a webhook saved (admins only see it) */
    status: function () {
      var row = read();
      return { hooked: !!row.webhook, hint: row.webhook ? row.webhook.replace(/\/[\w-]+$/, '/…') : '', posts: (row.posts || []).slice() };
    },
    setWebhook: function (url) {
      if (!isAdmin()) { return Promise.reject(new Error('Admins only.')); }
      url = String(url || '').trim();
      if (url && !HOOK.test(url)) { return Promise.reject(new Error('That isn\'t a Discord webhook URL (https://discord.com/api/webhooks/...).')); }
      return update(function (row) { row.webhook = url || null; return true; });
    },
    /* keep the post, then send it. Resolves { sent, error } (never rejects on Discord's side) */
    post: function (label, messages) {
      if (!isAdmin()) { return Promise.reject(new Error('Admins only.')); }
      var entry = { id: Date.now().toString(36), label: label, messages: messages, at: new Date().toISOString(), sent: null, error: null };
      return update(function (row) {
        row.posts = [entry].concat((row.posts || []).filter(function (p) { return p.id !== entry.id; })).slice(0, KEEP);
        return true;
      }).then(function () { return EGE.discord.send(entry.id); });
    },
    /* send a kept post (again) */
    send: function (id) {
      if (!isAdmin()) { return Promise.reject(new Error('Admins only.')); }
      var row = read();
      var entry = (row.posts || []).filter(function (p) { return p.id === id; })[0];
      if (!entry) { return Promise.reject(new Error('No such post.')); }
      /* how it went, kept with the post (a "Post again" button needs it) */
      function mark(sent, error) {
        return update(function (fresh) {
          fresh.posts = (fresh.posts || []).map(function (p) { return p.id === id ? Object.assign({}, p, { sent: sent, error: error }) : p; });
          return true;
        }).then(function () { return { sent: !!sent, error: error }; }, function () { return { sent: !!sent, error: error }; });
      }
      if (!row.webhook) { return mark(null, 'No webhook saved yet.'); }
      return sendAll(row.webhook, entry.messages).then(function () {
        return mark(new Date().toISOString(), null);
      }, function (err) {
        return mark(null, err.message === 'Failed to fetch' ? 'Couldn\'t reach Discord.' : err.message);
      });
    },
    /* a test message, to check the webhook */
    test: function () {
      var row = read();
      if (!row.webhook) { return Promise.reject(new Error('Save a webhook first.')); }
      return sendAll(row.webhook, ['🏀 EGE in the NBA is connected. Weekly results will post here.']);
    }
  };
}());
