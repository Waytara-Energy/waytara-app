-- Stop on time (plan of 2026-12-25): the hub stops a charge at its stop point itself, at once, instead of waiting for
-- this database to see a reading and ask it to stop (up to ~37 s late, ~0.6 kWh extra at 60 kW).
-- 1. the start request the hub picks up carries the kWh at which to stop (the asked kWh, or what the money set aside buys)
-- 2. the hub tells us why it stopped: 'target' (the stop point), 'full' (the car stopped taking power for 3 min),
--    'no_start' (no energy 3 min after the start); the receipt shows the reason
-- 3. a charger that stays silent for 2 hours during a charge: the charge is billed by its last reading
-- 4. a site's owner or manager says whether the site is registered for GST: registered = 18%, not registered = 0%

-- ───────────── 1. The stop point ─────────────

-- kWh after which the charge must stop: the kWh asked for, what the money set aside buys at the price with GST
-- (plus any free kWh), or a free charge's kWh limit, to the Wh. Null = no limit (the car decides).
create or replace function private.stop_kwh(p_session uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select least(
      s.target_kwh,
      case when s.pay_method <> 'free' and s.prepaid > 0 and s.price_per_kwh > 0
           then s.free_kwh + round(s.prepaid / (s.price_per_kwh * (1 + coalesce(s.gst_rate, 0) / 100)), 3) end,
      case when s.pay_method = 'free' and s.free_kwh > 0 and s.access_entry_id is not null then s.free_kwh end)
  from public.sessions s where s.id = p_session
$$;

-- the hub's queue: a start request now also says where to stop
create or replace function public.hub_take_commands(p_ocpp_id text) returns setof public.charger_commands
language sql security definer set search_path = '' as $$
  update public.charger_commands c set status = 'sent',
         params = case when c.kind = 'start' and c.session_id is not null
                       then coalesce(c.params, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object('stop_kwh', private.stop_kwh(c.session_id)))
                       else c.params end
   where c.id in (select x.id from public.charger_commands x join public.chargers ch on ch.id = x.charger_id
                   where ch.ocpp_id = p_ocpp_id and x.status = 'queued' order by x.created_at for update skip locked)
  returning c.*
$$;

-- ───────────── 2. Why it stopped ─────────────

create or replace function public.hub_session_stop(p_ocpp_id text, p_transaction_id integer, p_meter_stop_wh bigint,
                                                   p_at timestamp with time zone default now(), p_reason text default null)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare ch public.chargers := private.charger_by_ocpp(p_ocpp_id); se record; why public.stop_reason;
begin
  if ch.id is null then return; end if;
  select * into se from public.sessions where charger_id = ch.id and ocpp_transaction_id = p_transaction_id for update;
  if se.id is null or se.status in ('finished', 'failed') then return; end if;
  -- a car that is full stops drawing power and is then unplugged: that is "full", not a problem
  why := coalesce(se.stop_reason,
    case when se.soc >= 98 then 'full'
         else case p_reason
           -- the hub's own reasons
           when 'target' then case when se.pay_method = 'free' then 'limit' else 'paid_used' end
           when 'full' then 'full' when 'no_start' then 'no_start'
           -- the charger's (OCPP 1.6 StopTransaction)
           when 'EVDisconnected' then 'unplugged' when 'PowerLoss' then 'power' when 'EmergencyStop' then 'fault' when 'HardReset' then 'fault'
           when 'Local' then 'driver' when 'Remote' then 'driver' else 'other' end end::public.stop_reason);
  update public.sessions set status = 'finished', ended_at = p_at, meter_stop_wh = p_meter_stop_wh,
         kwh = greatest(0, (p_meter_stop_wh - coalesce(meter_start_wh, p_meter_stop_wh)) / 1000.0), stop_reason = why
   where id = se.id;
  update public.charger_commands set status = 'done', done_at = now() where session_id = se.id and kind = 'stop' and status in ('queued', 'sent');
  if se.booking_id is not null then update public.bookings set status = 'done' where id = se.booking_id; end if;
  perform private.settle(se.id);
  perform private.notify(se.user_id, case when why in ('power', 'fault', 'unplugged', 'other') then 'charge_stopped'::public.notice_kind else 'charge_finished' end,
    'Charge finished at ' || ch.name,
    (select trim(to_char(kwh, 'FM999990.00')) || ' kWh · ₹' || trim(to_char(cost, 'FM9999990.00')) from public.sessions where id = se.id),
    jsonb_build_object('session', se.id));
end $function$;

-- ───────────── 3. A charger silent for 2 hours during a charge ─────────────

create or replace function private.settle_due() returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select id from public.sessions where status = 'pending' and created_at < now() - interval '3 minutes' loop
    update public.sessions set status = 'failed', ended_at = now(), stop_reason = 'no_start' where id = r.id;
    update public.charger_commands set status = 'failed', result = 'no answer', done_at = now() where session_id = r.id and status in ('queued', 'sent');
    perform private.settle(r.id); n := n + 1;
  end loop;
  -- the charger keeps its own record and normally sends it when it is back; after 2 hours of silence we bill the last reading
  for r in select s.id, s.started_at, (select max(x.at) from public.session_samples x where x.session_id = s.id) as last_at
             from public.sessions s join public.chargers ch on ch.id = s.charger_id
            where s.status in ('charging', 'stopping') and s.connection_lost
              and (ch.last_heard_at is null or ch.last_heard_at < now() - interval '2 hours') loop
    update public.sessions set status = 'finished', ended_at = coalesce(r.last_at, r.started_at, now()),
           meter_stop_wh = coalesce(meter_start_wh, 0) + round(kwh * 1000)::bigint, stop_reason = coalesce(stop_reason, 'power')
     where id = r.id;
    update public.charger_commands set status = 'failed', result = 'charger silent', done_at = now()
     where session_id = r.id and status in ('queued', 'sent');
    update public.bookings set status = 'done' where session_id = r.id and status = 'started';
    perform private.settle(r.id); n := n + 1;
  end loop;
  for r in select id from public.sessions where status in ('finished', 'failed') and settled_at is null loop
    perform private.settle(r.id); n := n + 1;
  end loop;
  return n;
end $$;

-- ───────────── 4. GST registered or not ─────────────

-- p_gstin = the site's GST number (registered, 18%), or null (not registered: no GST shown or collected, 0%)
create or replace function private.set_site_gst(p_site uuid, p_gstin text) returns void
language plpgsql security definer set search_path = '' as $$
declare g text := upper(nullif(trim(p_gstin), ''));
begin
  if not exists (select 1 from public.sites where id = p_site) then perform private.fail('This site was not given to you.'); end if;
  if not private.can(p_site, 'price') then perform private.fail('Only the owner or manager changes the site''s GST.'); end if;
  if g is not null and g !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$' then
    perform private.fail('Check the GST number: 15 letters and digits, like 33AAAAA0000A1Z5.');
  end if;
  update public.sites set seller_gstin = g, gst_rate = case when g is null then 0 else 18 end, updated_at = now() where id = p_site;
end $$;

create or replace function public.set_site_gst(p_site uuid, p_gstin text) returns void
language sql volatile set search_path = '' as $$ select private.set_site_gst(p_site => p_site, p_gstin => p_gstin) $$;

revoke all on function private.stop_kwh(uuid) from public, anon, authenticated;
revoke all on function private.set_site_gst(uuid, text) from public, anon;
grant execute on function private.set_site_gst(uuid, text) to authenticated;
revoke all on function public.set_site_gst(uuid, text) from public, anon;
grant execute on function public.set_site_gst(uuid, text) to authenticated;
