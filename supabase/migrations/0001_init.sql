-- Phase 1 schema. Every table has RLS enabled; tables without policies are
-- reachable only with the service role key.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  locale text not null default 'pt' check (locale in ('pt', 'en')),
  theme text not null default 'dark' check (theme in ('dark', 'light'))
);

create table public.instruments (
  id text primary key,
  name text not null,
  asset_class text not null check (asset_class in ('index', 'forex', 'commodity', 'rate', 'crypto')),
  country text,
  currency text not null,
  exchange text,
  symbols jsonb not null,
  position int not null default 0
);

create table public.watchlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  position int not null default 0
);
create index watchlists_user_id_idx on public.watchlists (user_id);

create table public.watchlist_items (
  watchlist_id uuid not null references public.watchlists (id) on delete cascade,
  instrument_id text not null references public.instruments (id) on delete cascade,
  position int not null default 0,
  primary key (watchlist_id, instrument_id)
);

create table public.layouts (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  prefs jsonb not null default '{}'::jsonb
);

-- Server-only tables.
create table public.quote_cache (
  instrument_id text primary key,
  quote jsonb not null,
  fetched_at timestamptz not null
);

create table public.provider_usage (
  provider text not null,
  day date not null,
  count int not null default 0,
  minute timestamptz,
  minute_count int not null default 0,
  primary key (provider, day)
);

alter table public.profiles enable row level security;
alter table public.instruments enable row level security;
alter table public.watchlists enable row level security;
alter table public.watchlist_items enable row level security;
alter table public.layouts enable row level security;
alter table public.quote_cache enable row level security;
alter table public.provider_usage enable row level security;

create policy "own profile: read" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "own profile: update" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "catalog: read" on public.instruments
  for select to authenticated using (true);

create policy "own watchlists" on public.watchlists
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "items of own watchlists" on public.watchlist_items
  for all to authenticated
  using (exists (select 1 from public.watchlists w where w.id = watchlist_id and w.user_id = (select auth.uid())))
  with check (exists (select 1 from public.watchlists w where w.id = watchlist_id and w.user_id = (select auth.uid())));

create policy "own layout" on public.layouts
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- A new user gets a profile and a first watchlist.
create function public.handle_new_user() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.watchlists (user_id, name, position) values (new.id, 'Principal', 0);
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- A user always keeps at least one watchlist. Deleting the user itself still
-- cascades: by then the auth.users row is gone.
create function public.keep_last_watchlist() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from auth.users u where u.id = old.user_id)
     and (select count(*) from public.watchlists w where w.user_id = old.user_id) <= 1 then
    raise exception 'cannot delete the last watchlist' using errcode = 'P0001';
  end if;
  return old;
end;
$$;
revoke execute on function public.keep_last_watchlist() from public, anon, authenticated;

create trigger keep_last_watchlist
  before delete on public.watchlists
  for each row execute function public.keep_last_watchlist();
