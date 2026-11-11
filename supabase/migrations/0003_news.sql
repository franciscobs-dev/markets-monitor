-- Phase 2: news headlines and the state of each news source.

create table public.news_items (
  id text primary key,
  url text not null check (url ~ '^https?://'),
  title text not null,
  source text not null,
  published_at timestamptz not null,
  fetched_at timestamptz not null,
  regions text[] not null default '{}',
  asset_classes text[] not null default '{}',
  instrument_ids text[] not null default '{}'
);
create index news_items_published_at_idx on public.news_items (published_at desc);

-- Server-only.
create table public.news_sources (
  source_id text primary key,
  fetched_at timestamptz,
  failed_at timestamptz,
  item_count int not null default 0
);

alter table public.news_items enable row level security;
alter table public.news_sources enable row level security;

create policy "news: read" on public.news_items
  for select to authenticated using (true);
