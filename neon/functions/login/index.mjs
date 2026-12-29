/* ==========================================================================
   EGE '99: the login server (a Neon Function, slug "login")

   Why it exists: the site is public, so nobody's email may ever reach the
   browser. The browser says which player and which password; this looks the
   email up in private.player_emails and does the talking to Neon Auth.
   The rules (who may set a password, how often an email goes out) are the
   private.login_* functions at the end of neon/schema.sql.

   POST { op: 'password', player, password, back }
     signs the player up and has Neon Auth email him a link that ends on
     `back`?player=<id>&key=<one-time key>. Answers { ok: true, mail }, mail
     being 'reset' or 'verify': how that email is worded (below).
   POST { op: 'open', player, key }
     the link was opened: from now on that password works. { ok: true }
   POST { op: 'login', player, password }
     answers { ok: true, token }: the session token js/neon.js keeps.
   A problem comes back as { error, message }: 'bad', 'wait', 'taken',
   'new', 'sent' (link not opened yet), 'old' (link), 'wrong' or 'down'.

   Which email goes out: Neon's own sender (auth@mail.myneon.app) can only
   send links worded "reset your password", so that is the default. With an
   email account of our own set up in Neon (Settings > Better Auth > Custom
   SMTP, verification by link), deploy with the config EMAIL=verify and it's
   Neon's "verify your email" instead. The key in the link is ours, so the
   rest is the same either way.

   No packages, so there's nothing to build: zip this file and deploy it
   (README, "Accounts and saves"). Neon sets DATABASE_URL and
   NEON_AUTH_BASE_URL by itself.
   ========================================================================== */

import { createHash, randomBytes } from 'node:crypto';

const SITE = 'https://stogz.github.io';
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const MIN = 8;     /* what Neon Auth takes: 8 to 128 characters */
const MAX = 128;

const hash = (key) => createHash('sha256').update(key).digest('hex');
const allowed = (origin) => origin === SITE || LOCAL.test(origin || '');

class Problem extends Error {
  constructor(error, message, status = 400) { super(message); this.error = error; this.status = status; }
}

/* one query over Neon's HTTPS endpoint (what @neondatabase/serverless uses) */
async function sql(query, params = []) {
  const url = process.env.DATABASE_URL;
  const host = new URL(url).hostname.replace(/^[^.]+\./, 'api.');
  const res = await fetch(`https://${host}/sql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Neon-Connection-String': url },
    body: JSON.stringify({ query, params }),
  });
  if (!res.ok) { throw new Error(`database ${res.status}: ${(await res.text()).slice(0, 300)}`); }
  return (await res.json()).rows;
}

/* one of the private.login_* functions that answer { ok } or { error, message } */
async function rule(name, ...args) {
  const [row] = await sql(`select private.${name}(${args.map((_, i) => '$' + (i + 1))}) as r`, args);
  if (row.r.error) { throw new Problem(row.r.error, row.r.message, row.r.error === 'wait' ? 429 : 400); }
  return row.r;
}

async function auth(path, body) {
  const res = await fetch(process.env.NEON_AUTH_BASE_URL.replace(/\/$/, '') + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: SITE },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { ok: res.ok, status: res.status, code: json?.code, message: json?.message, json };
}

const signOut = (token) => (token ? sql('select public.ege_sign_out($1)', [token]) : null);

async function setPassword({ player, password, back }) {
  if (password.length < MIN) { throw new Problem('bad', `Use at least ${MIN} characters.`); }
  let page;
  try { page = new URL(back); } catch { page = null; }
  if (!page || !allowed(page.origin)) { throw new Problem('bad', 'Set your password on the site itself.'); }
  const kind = process.env.EMAIL === 'verify' ? 'verify' : 'reset';
  const key = randomBytes(24).toString('base64url');
  const landing = `${page.origin}${page.pathname}?player=${player}&key=${key}`;

  const who = await rule('login_start', player, hash(key));
  try {
    const up = await auth('/sign-up/email', { email: who.email, password, name: who.name });
    if (!up.ok) {
      if (up.status === 400 && /password/i.test(up.message || '')) { throw new Problem('bad', up.message); }
      throw new Error(`sign-up ${up.status} ${up.code || ''}`);
    }
    /* signing up logs you in: not until the link is opened */
    await signOut(up.json?.token);
    const sent = kind === 'verify'
      ? await auth('/send-verification-email', { email: who.email, callbackURL: landing })
      : await auth('/request-password-reset', { email: who.email, redirectTo: landing });
    if (!sent.ok) { throw new Error(`email ${sent.status} ${sent.code || ''}`); }
  } catch (err) {
    await sql('select private.login_undo($1, $2)', [player, hash(key)]);
    if (err instanceof Problem) { throw err; }
    console.error('password:', err.message);
    throw new Problem('down', 'The email didn\'t go out, so nothing was saved. Try again in a minute.', 502);
  }
  return { ok: true, mail: kind };
}

async function openLink({ player, key }) {
  if (typeof key !== 'string' || !/^[\w-]{32}$/.test(key)) { throw new Problem('old', 'That link is broken. Open it from the email again.'); }
  await rule('login_open', player, hash(key));
  return { ok: true };
}

async function logIn({ player, password }) {
  const who = await rule('login_try', player);
  const sign = await auth('/sign-in/email', { email: who.email, password });
  if (sign.status === 401) {
    await sql('select private.login_wrong($1)', [player]);
    throw new Problem('wrong', 'Wrong password.', 401);
  }
  const token = sign.json?.token;
  if (!sign.ok || !token) { throw new Error(`sign-in ${sign.status} ${sign.code || ''}`); }
  const [row] = await sql('select public.ege_claim($1, $2) as r', [token, player]);
  if (!row.r.ok) {
    await signOut(token);
    throw new Problem('bad', row.r.message || 'That login didn\'t work. Try again.');
  }
  return { ok: true, token };
}

const OPS = { password: setPassword, open: openLink, login: logIn };

async function handle(request) {
  if (request.method !== 'POST') { throw new Problem('bad', 'POST only.', 405); }
  let body;
  try { body = await request.json(); } catch { body = null; }
  const op = body && Object.hasOwn(OPS, body.op) && OPS[body.op];
  if (!op || typeof body.player !== 'string' || !/^[a-z]{1,20}$/.test(body.player)) { throw new Problem('bad', 'Pick yourself first.'); }
  if (op !== openLink) {
    if (typeof body.password !== 'string' || !body.password) { throw new Problem('bad', 'Type your password.'); }
    if (body.password.length > MAX) { throw new Problem('bad', `Use at most ${MAX} characters.`); }
  }
  return op(body);
}

const login = {
  async fetch(request) {
    const origin = request.headers.get('origin');
    const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (allowed(origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
      headers['Access-Control-Allow-Headers'] = 'content-type';
      headers['Access-Control-Max-Age'] = '86400';
    }
    if (request.method === 'OPTIONS') { return new Response(null, { status: 204, headers }); }
    try {
      return new Response(JSON.stringify(await handle(request)), { headers });
    } catch (err) {
      const known = err instanceof Problem;
      if (!known) { console.error(err.message); }
      return new Response(JSON.stringify({
        error: known ? err.error : 'down',
        message: known ? err.message : 'The login server had a problem. Try again in a minute.',
      }), { status: known ? err.status : 500, headers });
    }
  },
};

export default login;
