-- ==========================================================================
-- EGE in the NBA: the Neon database (project summer-frost-55284735)
-- Run this whole file in the Neon SQL editor (it can run again safely).
--
-- Accounts are Neon Auth (Better Auth). Each of the six logs in with a
-- made-up email, <player id>@ege-nba.invalid (the site never shows it and
-- nothing is ever emailed), so the login stays "pick yourself, then type
-- your password". The first person to set a password for a player claims
-- him; an admin frees a player again by deleting the Neon Auth user and
-- setting players.user_id to null.
--
-- The site reads with the Data API (PostgREST). Nobody writes a table
-- directly: every write goes through a function below, which checks who
-- you are (auth.uid() from the Neon Auth JWT).
-- ==========================================================================

-- --- the six -------------------------------------------------------------
create table if not exists public.players (
  id          text primary key,            -- stogsdill, stewart, ...
  name        text not null,
  user_id     uuid unique,                 -- neon_auth.user.id once claimed
  is_admin    boolean not null default false,
  claimed_at  timestamptz
);

insert into public.players (id, name, is_admin) values
  ('stogsdill', 'Sam Stogsdill', true),
  ('stewart',   'Jaykeb Stewart', false),
  ('parr',      'Andrew Parr', false),
  ('clark',     'Cooper Clark', false),
  ('hatch',     'Paxon Hatch', false),
  ('vitel',     'Isaac Vitel', false)
on conflict (id) do nothing;

-- --- each player's save: XP, cash, ratings bought, boosters, sponsors,
-- cards, streaks, camps, notifications read ... (the same object the site
-- kept in localStorage as ege.demo.v2 users[<id>]) -------------------------
create table if not exists public.saves (
  player_id   text primary key references public.players (id),
  state       jsonb not null default '{}'::jsonb,
  version     integer not null default 1,  -- bumps on every save, and a stale save is refused
  updated_at  timestamptz not null default now()
);

-- --- the league: the sim the admin publishes, one row a season
-- ('sim:1999': that season's games and its Discord posts, everyone reads
-- it) and the two weeks waiting on the admin ('sim-preview', admins only)
create table if not exists public.league_state (
  key         text primary key,
  state       jsonb not null default '{}'::jsonb,
  admin_only  boolean not null default false,
  version     integer not null default 0,
  updated_at  timestamptz not null default now()
);

insert into public.league_state (key, admin_only) values
  ('sim-preview', true), ('settings', false), ('week-preview', true), ('discord', true)
on conflict (key) do nothing;
-- 'settings': what the admin sets for everyone, { date: 'YYYY-MM-DD' }
-- 'hs:<year>': the six's published high-school games { weeks, games }
-- 'week-preview': the week the admin has played but not published (admins only)
-- 'discord': the webhook and the last 40 posts (admins only: the webhook is a secret)

-- --- who is asking -------------------------------------------------------
create or replace function public.me() returns text
language sql stable security definer set search_path = public as $$
  select id from public.players where user_id = auth.uid()
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.players where user_id = auth.uid()), false)
$$;

-- --- row-level security: everyone (logged in or not) reads; nobody writes
alter table public.players enable row level security;
alter table public.saves enable row level security;
alter table public.league_state enable row level security;

drop policy if exists players_read on public.players;
create policy players_read on public.players for select to anonymous, authenticated using (true);

drop policy if exists saves_read on public.saves;
create policy saves_read on public.saves for select to anonymous, authenticated using (true);

drop policy if exists league_read on public.league_state;
create policy league_read on public.league_state for select to anonymous, authenticated
  using (not admin_only or public.is_admin());

revoke all on public.players, public.saves, public.league_state from anonymous, authenticated;
-- user_id stays private: the site only needs to know whether a player is claimed
grant select (id, name, is_admin, claimed_at) on public.players to anonymous, authenticated;
grant select on public.saves, public.league_state to anonymous, authenticated;

-- --- claim a player: right after signing up as <id>@ege-nba.invalid ------
create or replace function public.claim_player(p_id text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if v_email <> p_id || '@ege-nba.invalid' then raise exception 'That login isn''t %.', p_id; end if;
  update public.players set user_id = auth.uid(), claimed_at = now()
   where id = p_id and (user_id is null or user_id = auth.uid());
  if not found then raise exception 'Someone already claimed %.', p_id; end if;
  return p_id;
end $$;

-- --- save your own player ---------------------------------------------------
-- p_version is the version you loaded (0 if you had none). Returns the new
-- version, or raises 'stale' if you saved from another tab or device since.
create or replace function public.save_player(p_state jsonb, p_version integer) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_me text := public.me();
  v_new integer;
begin
  if v_me is null then raise exception 'Log in first.'; end if;
  if jsonb_typeof(p_state) <> 'object' then raise exception 'A save is an object.'; end if;
  if octet_length(p_state::text) > 1048576 then raise exception 'That save is too big.'; end if;
  update public.saves set state = p_state, version = version + 1, updated_at = now()
   where player_id = v_me and version = p_version
   returning version into v_new;
  if v_new is null then
    if p_version = 0 and not exists (select 1 from public.saves where player_id = v_me) then
      insert into public.saves (player_id, state) values (v_me, p_state) returning version into v_new;
    else
      raise exception 'stale';
    end if;
  end if;
  return v_new;
end $$;

-- --- the admin saves the league -------------------------------------------
create or replace function public.save_league(p_key text, p_state jsonb, p_version integer) returns integer
language plpgsql security definer set search_path = public as $$
declare v_new integer;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if octet_length(p_state::text) > 8388608 then raise exception 'That league save is too big.'; end if;
  update public.league_state set state = p_state, version = version + 1, updated_at = now()
   where key = p_key and version = p_version
   returning version into v_new;
  if v_new is null then
    if p_version = 0 and p_key ~ '^(sim|hs):[0-9]{4}$' and not exists (select 1 from public.league_state where key = p_key) then
      insert into public.league_state (key, state, version) values (p_key, p_state, 1) returning version into v_new;
    else
      raise exception 'stale';
    end if;
  end if;
  return v_new;
end $$;

-- --- the admin portal (#admin) ---------------------------------------------
-- save anyone's player (XP, cash, Rep, ratings ...), same stale check
create or replace function public.admin_save_player(p_id text, p_state jsonb, p_version integer) returns integer
language plpgsql security definer set search_path = public as $$
declare v_new integer;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if not exists (select 1 from public.players where id = p_id) then raise exception 'No player %.', p_id; end if;
  if jsonb_typeof(p_state) <> 'object' then raise exception 'A save is an object.'; end if;
  update public.saves set state = p_state, version = version + 1, updated_at = now()
   where player_id = p_id and version = p_version
   returning version into v_new;
  if v_new is null then
    if p_version = 0 and not exists (select 1 from public.saves where player_id = p_id) then
      insert into public.saves (player_id, state) values (p_id, p_state) returning version into v_new;
    else
      raise exception 'stale';
    end if;
  end if;
  return v_new;
end $$;

-- free a player's login (forgotten password): his Neon Auth user is
-- deleted, his save stays, and the next password set for him claims him
create or replace function public.admin_release_player(p_id text) returns text
language plpgsql security definer set search_path = public, neon_auth as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if p_id = public.me() then raise exception 'Not your own login.'; end if;
  delete from neon_auth."user" where lower(email) = p_id || '@ege-nba.invalid';
  update public.players set user_id = null, claimed_at = null where id = p_id;
  return p_id;
end $$;

revoke all on function public.claim_player(text), public.save_player(jsonb, integer),
  public.save_league(text, jsonb, integer), public.admin_save_player(text, jsonb, integer),
  public.admin_release_player(text) from public, anonymous;
grant execute on function public.claim_player(text), public.save_player(jsonb, integer),
  public.save_league(text, jsonb, integer), public.admin_save_player(text, jsonb, integer),
  public.admin_release_player(text) to authenticated;
grant execute on function public.me(), public.is_admin() to anonymous, authenticated;

-- ==========================================================================
-- Version 2 (2026-12-21): logins that can't drop, saves that can't half-save
--
-- The site used to trade its login for a JWT every 15 minutes (/token). When
-- that failed it quietly carried on as a guest, so the admin could get
-- "Admins only." halfway through publishing a week, with some of the six
-- paid and others not. Now every call goes to the Data API with an
-- anonymous token, and these functions are handed the session token Neon
-- Auth gave at login. They look it up in neon_auth.session, so who you are
-- never depends on a token that runs out mid-click (and no third-party
-- cookie is needed, which Safari blocks). A session in use stays good:
-- seven days from the last day it was used.
--
--   ege_sync(session, have)      everything the site reads, in one read;
--                                a row comes back whole only if its
--                                version isn't the one you have
--   ege_commit(session, writes)  any number of saves at once, each with the
--                                version it was made from: all of them or
--                                none ('stale' if any moved meanwhile)
--   ege_claim / ege_release / ege_sign_out
--
-- Answers are JSON. Problems come back as { error: 'session' } (log in
-- again), { error: 'admin' }, { error: 'stale', stale: [...] } or
-- { error: 'bad', message } rather than as HTTP errors.
-- ==========================================================================

-- a commit's answer, kept a couple of days, so the same commit sent again
-- (its answer lost on the way) gets the same answer instead of 'stale'
create table if not exists public.ege_ops (
  id      text primary key,
  at      timestamptz not null default now(),
  result  jsonb not null
);
alter table public.ege_ops enable row level security;
revoke all on public.ege_ops from anonymous, authenticated;

-- who a session token belongs to (null: no such session, or it ran out)
create or replace function public.ege_user(p_session text) returns uuid
language sql stable security definer set search_path = public, neon_auth as $$
  select s."userId" from neon_auth.session s
   where p_session is not null and length(p_session) between 16 and 256
     and s.token = p_session and s."expiresAt" > now()
$$;

create or replace function public.ege_sync(p_session text default null, p_have jsonb default '{}'::jsonb)
returns jsonb
language plpgsql security definer set search_path = public, neon_auth as $$
declare
  v_uid uuid := public.ege_user(p_session);
  v_me text;
  v_admin boolean;
  v_hs jsonb := coalesce(p_have -> 'saves', '{}'::jsonb);
  v_hl jsonb := coalesce(p_have -> 'league', '{}'::jsonb);
begin
  if v_uid is not null then
    select p.id, p.is_admin into v_me, v_admin from public.players p where p.user_id = v_uid;
    if v_me is not null then
      update neon_auth.session set "expiresAt" = now() + interval '7 days', "updatedAt" = now()
       where token = p_session and "expiresAt" < now() + interval '6 days';
    end if;
  end if;
  v_admin := coalesce(v_admin, false);
  return jsonb_build_object(
    'signedIn', v_uid is not null,
    'me', v_me,
    'admin', v_admin,
    'players', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'admin', p.is_admin,
        'claimed', p.claimed_at is not null) order by p.id), '[]'::jsonb) from public.players p),
    'saves', (select coalesce(jsonb_object_agg(s.player_id, case when v_hs ->> s.player_id = s.version::text
        then jsonb_build_object('v', s.version) else jsonb_build_object('v', s.version, 'state', s.state) end), '{}'::jsonb)
      from public.saves s),
    'league', (select coalesce(jsonb_object_agg(l.key, case when v_hl ->> l.key = l.version::text
        then jsonb_build_object('v', l.version) else jsonb_build_object('v', l.version, 'state', l.state) end), '{}'::jsonb)
      from public.league_state l where not l.admin_only or v_admin)
  );
end $$;

-- p_writes: [{ t: 'save', id: <player id>, v: <version it was made from>, state },
--            { t: 'league', id: <key>, v, state }, ...]   (v 0: a row not there yet)
-- Yours, or anyone's if you're the admin; the league only by the admin.
create or replace function public.ege_commit(p_session text, p_writes jsonb, p_op text default null)
returns jsonb
language plpgsql security definer set search_path = public, neon_auth as $$
declare
  v_uid uuid := public.ege_user(p_session);
  v_me text;
  v_admin boolean;
  v_w jsonb;
  v_t text;
  v_id text;
  v_v integer;
  v_cur integer;
  v_new integer;
  v_seen text[] := '{}';
  v_stale jsonb := '[]'::jsonb;
  v_saves jsonb := '{}'::jsonb;
  v_league jsonb := '{}'::jsonb;
  v_done jsonb;
begin
  if v_uid is null then return jsonb_build_object('error', 'session'); end if;
  select p.id, p.is_admin into v_me, v_admin from public.players p where p.user_id = v_uid;
  if v_me is null then return jsonb_build_object('error', 'session'); end if;
  v_admin := coalesce(v_admin, false);
  if p_op is not null then
    if length(p_op) > 64 then return jsonb_build_object('error', 'bad', 'message', 'Bad request id.'); end if;
    select o.result into v_done from public.ege_ops o where o.id = p_op;
    if v_done is not null then return v_done; end if;
  end if;
  if jsonb_typeof(p_writes) is distinct from 'array' or jsonb_array_length(p_writes) not between 1 and 24 then
    return jsonb_build_object('error', 'bad', 'message', 'Nothing to save.');
  end if;

  -- check every write (and lock its row) before writing any
  for v_w in select e.value from jsonb_array_elements(p_writes) e loop
    v_t := v_w ->> 't';
    v_id := v_w ->> 'id';
    if v_id is null or jsonb_typeof(v_w -> 'v') is distinct from 'number' then
      return jsonb_build_object('error', 'bad', 'message', 'A save needs its id and version.');
    end if;
    if (v_t || ':' || v_id) = any (v_seen) then return jsonb_build_object('error', 'bad', 'message', 'The same row twice.'); end if;
    v_seen := v_seen || (v_t || ':' || v_id);
    if jsonb_typeof(v_w -> 'state') is distinct from 'object' then return jsonb_build_object('error', 'bad', 'message', 'A save is an object.'); end if;
    v_v := (v_w ->> 'v')::integer;
    v_cur := null;
    if v_t = 'save' then
      if v_id <> v_me and not v_admin then return jsonb_build_object('error', 'admin'); end if;
      if not exists (select 1 from public.players p where p.id = v_id) then
        return jsonb_build_object('error', 'bad', 'message', 'No player ' || v_id || '.');
      end if;
      if octet_length((v_w -> 'state')::text) > 1048576 then return jsonb_build_object('error', 'bad', 'message', 'That save is too big.'); end if;
      select s.version into v_cur from public.saves s where s.player_id = v_id for update;
    elsif v_t = 'league' then
      if not v_admin then return jsonb_build_object('error', 'admin'); end if;
      if octet_length((v_w -> 'state')::text) > 8388608 then return jsonb_build_object('error', 'bad', 'message', 'That league save is too big.'); end if;
      select l.version into v_cur from public.league_state l where l.key = v_id for update;
      if v_cur is null and v_id !~ '^(sim|hs):[0-9]{4}$' then
        return jsonb_build_object('error', 'bad', 'message', 'No league row ' || v_id || '.');
      end if;
    else
      return jsonb_build_object('error', 'bad', 'message', 'Unknown kind of save.');
    end if;
    if coalesce(v_cur, 0) <> v_v then
      v_stale := v_stale || jsonb_build_array(jsonb_build_object('t', v_t, 'id', v_id, 'v', coalesce(v_cur, 0)));
    end if;
  end loop;

  if jsonb_array_length(v_stale) > 0 then
    -- the same commit got in first (sent twice at once): that's its answer
    if p_op is not null then
      select o.result into v_done from public.ege_ops o where o.id = p_op;
      if v_done is not null then return v_done; end if;
    end if;
    return jsonb_build_object('error', 'stale', 'stale', v_stale);
  end if;

  for v_w in select e.value from jsonb_array_elements(p_writes) e loop
    v_t := v_w ->> 't';
    v_id := v_w ->> 'id';
    v_new := null;
    if v_t = 'save' then
      update public.saves set state = v_w -> 'state', version = version + 1, updated_at = now()
       where player_id = v_id returning version into v_new;
      if v_new is null then
        insert into public.saves (player_id, state, version) values (v_id, v_w -> 'state', 1)
          on conflict (player_id) do nothing returning version into v_new;
      end if;
      if v_new is null then raise exception 'stale'; end if;
      v_saves := v_saves || jsonb_build_object(v_id, v_new);
    else
      update public.league_state set state = v_w -> 'state', version = version + 1, updated_at = now()
       where key = v_id returning version into v_new;
      if v_new is null then
        insert into public.league_state (key, state, version) values (v_id, v_w -> 'state', 1)
          on conflict (key) do nothing returning version into v_new;
      end if;
      if v_new is null then raise exception 'stale'; end if;
      v_league := v_league || jsonb_build_object(v_id, v_new);
    end if;
  end loop;

  v_done := jsonb_build_object('ok', true, 'saves', v_saves, 'league', v_league);
  if p_op is not null then
    delete from public.ege_ops where at < now() - interval '2 days';
    insert into public.ege_ops (id, result) values (p_op, v_done) on conflict (id) do nothing;
  end if;
  return v_done;
end $$;

-- right after signing up (or in) as <id>@ege-nba.invalid
create or replace function public.ege_claim(p_session text, p_id text) returns jsonb
language plpgsql security definer set search_path = public, neon_auth as $$
declare
  v_uid uuid := public.ege_user(p_session);
  v_email text;
begin
  if v_uid is null then return jsonb_build_object('error', 'session'); end if;
  select lower(u.email) into v_email from neon_auth."user" u where u.id = v_uid;
  if v_email is distinct from (p_id || '@ege-nba.invalid') then
    return jsonb_build_object('error', 'bad', 'message', 'That login isn''t ' || coalesce(p_id, 'that player') || '.');
  end if;
  -- yours already, free, or held by a login that no longer exists
  update public.players p
     set claimed_at = case when p.user_id = v_uid then coalesce(p.claimed_at, now()) else now() end,
         user_id = v_uid
   where p.id = p_id
     and (p.user_id is null or p.user_id = v_uid
          or not exists (select 1 from neon_auth."user" u where u.id = p.user_id));
  if not found then
    return jsonb_build_object('error', 'bad', 'message', 'Someone already set a password for ' || p_id || '. Ask the admin to free the login.');
  end if;
  return jsonb_build_object('ok', true, 'me', p_id);
end $$;

-- the admin frees a player's login (forgotten password): his Neon Auth
-- user (and its sessions) go, his save stays, the next password claims him
create or replace function public.ege_release(p_session text, p_id text) returns jsonb
language plpgsql security definer set search_path = public, neon_auth as $$
declare
  v_uid uuid := public.ege_user(p_session);
  v_me text;
  v_admin boolean;
begin
  if v_uid is null then return jsonb_build_object('error', 'session'); end if;
  select p.id, p.is_admin into v_me, v_admin from public.players p where p.user_id = v_uid;
  if v_me is null then return jsonb_build_object('error', 'session'); end if;
  if not coalesce(v_admin, false) then return jsonb_build_object('error', 'admin'); end if;
  if p_id = v_me then return jsonb_build_object('error', 'bad', 'message', 'Not your own login.'); end if;
  if not exists (select 1 from public.players p where p.id = p_id) then
    return jsonb_build_object('error', 'bad', 'message', 'No player ' || coalesce(p_id, '') || '.');
  end if;
  delete from neon_auth."user" where lower(email) = p_id || '@ege-nba.invalid';
  update public.players set user_id = null, claimed_at = null where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- log out: the session is gone for good (no cookie needed)
create or replace function public.ege_sign_out(p_session text) returns jsonb
language plpgsql security definer set search_path = public, neon_auth as $$
begin
  if p_session is not null then delete from neon_auth.session where token = p_session; end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.ege_user(text) from public, anonymous, authenticated;
revoke all on function public.ege_sync(text, jsonb), public.ege_commit(text, jsonb, text),
  public.ege_claim(text, text), public.ege_release(text, text), public.ege_sign_out(text) from public;
grant execute on function public.ege_sync(text, jsonb), public.ege_commit(text, jsonb, text),
  public.ege_claim(text, text), public.ege_release(text, text), public.ege_sign_out(text) to anonymous, authenticated;

-- the Data API picks up new functions
notify pgrst, 'reload schema';
