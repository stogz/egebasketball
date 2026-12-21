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
