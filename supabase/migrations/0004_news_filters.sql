-- Indexes for filtering headlines by region, asset class and instrument.
create index news_items_regions_idx on public.news_items using gin (regions);
create index news_items_asset_classes_idx on public.news_items using gin (asset_classes);
create index news_items_instrument_ids_idx on public.news_items using gin (instrument_ids);
