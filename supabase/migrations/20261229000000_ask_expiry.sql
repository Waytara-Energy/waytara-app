-- Request access, part 2: a request the owner does not answer runs out after 30 minutes (the driver is told), the driver can take
-- a request back, and the lookup gives the charger's place for the map and the id of the waiting request.

alter type public.request_status add value if not exists 'expired';

begin;

create or replace function public.private_charger(p_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c record; me uuid := auth.uid(); k text := lower(trim(p_key));
begin
  if me is null or k is null or k = '' then return null; end if;
  select ch.id, ch.name, ch.current, ch.power_kw, ch.price_per_kwh, s.id site_id, s.name site, s.area, s.lat, s.lng
    into c from public.chargers ch join public.sites s on s.id = ch.site_id
   where ch.retired_at is null and (ch.id::text = k or ch.code = k or ch.site_id::text = k)
   order by ch.is_public, ch.name limit 1;
  if c.id is null then return null; end if;
  if private.driver_sees_charger(c.id) then return jsonb_build_object('id', c.id, 'allowed', true); end if;
  if private.is_sample_site(c.site_id) and not private.sees_samples() then return null; end if;
  return jsonb_build_object('id', c.id, 'allowed', false, 'name', c.name, 'site', c.site, 'area', c.area,
    'current', c.current, 'kw', c.power_kw, 'price', c.price_per_kwh, 'lat', c.lat, 'lng', c.lng,
    'asked', (select jsonb_build_object('id', a.id, 'kwh', a.kwh, 'amount', a.amount, 'at', a.created_at) from public.access_asks a
               where a.charger_id = c.id and a.user_id = me and a.status = 'pending'),
    -- the answer to the last request of the past two hours: declined or expired (allowed ones see the charger)
    'last', (select a.status from public.access_asks a
              where a.charger_id = c.id and a.user_id = me and a.status in ('declined', 'expired') and a.answered_at > now() - interval '2 hours'
              order by a.answered_at desc limit 1));
end $$;

/** The driver takes back a request that is still waiting. */
create or replace function public.cancel_ask(p_ask uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  delete from public.access_asks where id = p_ask and user_id = auth.uid() and status = 'pending';
end $$;

/** Requests not answered within 30 minutes run out; the driver is told, so they can look for another charger. */
create or replace function private.expire_asks() returns void
language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  for a in
    update public.access_asks x set status = 'expired', answered_at = now()
     where x.status = 'pending' and x.created_at < now() - interval '30 minutes'
    returning x.id, x.user_id, x.site_id, x.charger_id
  loop
    insert into public.notifications (user_id, kind, title, body, data)
    values (a.user_id, 'access_answer', 'No answer from ' || coalesce((select name from public.sites where id = a.site_id), 'the owner'),
            'Your request ran out after 30 minutes. Try a charger nearby, or ask again.',
            jsonb_build_object('ask', a.id, 'site', a.site_id, 'charger', a.charger_id, 'expired', true));
  end loop;
end $$;

revoke all on function public.cancel_ask(uuid) from public, anon;
grant execute on function public.cancel_ask(uuid) to authenticated;
revoke all on function private.expire_asks() from public, anon, authenticated;

do $outer$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron is not here: ask expiry job not scheduled';
    return;
  end if;
  perform cron.schedule('charge-asks', '* * * * *', $$select private.expire_asks()$$);
end
$outer$;

commit;
