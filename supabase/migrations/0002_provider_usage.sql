-- Adds `p_n` to a provider's request count in a single statement, so that
-- concurrent server instances never lose an increment.
create function public.add_provider_usage(p_provider text, p_n int, p_now timestamptz)
  returns void
  language sql
  set search_path = ''
as $$
  insert into public.provider_usage as u (provider, day, count, minute, minute_count)
  values (p_provider, (p_now at time zone 'utc')::date, p_n, date_trunc('minute', p_now), p_n)
  on conflict (provider, day) do update set
    count = u.count + excluded.count,
    minute_count = case when u.minute = excluded.minute then u.minute_count else 0 end + excluded.minute_count,
    minute = excluded.minute;
$$;

revoke execute on function public.add_provider_usage(text, int, timestamptz) from public, anon, authenticated;
grant execute on function public.add_provider_usage(text, int, timestamptz) to service_role;
