-- Two reads the app needs that the row rules rightly do not give a driver directly.

-- The times a charger is taken, so the app can say "Booked from 6 pm" and stop a charge before it. Nothing says who booked it.
create or replace function public.charger_taken(p_charger uuid)
returns table (starts_at timestamptz, ends_at timestamptz, kept_by_site boolean, mine boolean)
language sql stable security definer set search_path = '' as $$
  select b.starts_at, b.ends_at, b.kind = 'site_hold', b.user_id is not distinct from auth.uid() and b.user_id is not null
    from public.bookings b
   where b.charger_id = p_charger
     and b.status in ('booked', 'started')
     and b.ends_at > now()
     and b.starts_at < now() + interval '8 days'
     and (private.driver_sees_charger(p_charger) or private.sees_charger(p_charger))
   order by b.starts_at
$$;

-- What drivers wrote about a site, with the first name only, newest first.
create or replace function public.site_reviews(p_site uuid, p_limit int default 30)
returns table (stars smallint, text text, reply text, created_at timestamptz, name text)
language sql stable security definer set search_path = '' as $$
  select r.stars, r.text, r.reply, r.created_at, coalesce(nullif(split_part(trim(p.name), ' ', 1), ''), 'A driver')
    from public.reviews r
    join public.chargers c on c.id = r.charger_id
    left join public.profiles p on p.id = r.user_id
   where c.site_id = p_site and not r.hidden and r.text is not null and r.text <> ''
     and exists (select 1 from public.sites s where s.id = p_site and s.listing = 'public')
   order by r.created_at desc
   limit least(greatest(coalesce(p_limit, 30), 1), 100)
$$;

revoke all on function public.charger_taken(uuid) from public;
revoke all on function public.site_reviews(uuid, int) from public;
grant execute on function public.charger_taken(uuid) to authenticated;
grant execute on function public.site_reviews(uuid, int) to anon, authenticated;
