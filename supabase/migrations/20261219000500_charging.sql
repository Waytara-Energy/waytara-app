-- WayTara Charge: prices, charging, the hub, money after a charge, wallet, bookings, bills and payouts.
-- The hub (OCPP) calls the hub_* functions with its own login; nobody else may.

-- ───────────── Small helpers ─────────────

create or replace function private.minute_now(tz text) returns integer
language sql stable set search_path = '' as $$
  select extract(hour from now() at time zone tz)::int * 60 + extract(minute from now() at time zone tz)::int
$$;

-- from < to: the same day; from > to: over midnight; from = to (and not null): closed.
create or replace function private.in_window(f smallint, t smallint, m integer) returns boolean
language sql immutable set search_path = '' as $$
  select case when f is null then true when f = t then (f = 0 and t = 1440) when f < t then m >= f and m < t else m >= f or m < t end
$$;

create or replace function private.charger_open(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when ch.open_from is not null then private.in_window(ch.open_from, ch.open_to, private.minute_now(s.timezone))
    when extract(isodow from now() at time zone s.timezone) >= 6 and s.weekend_from is not null
      then private.in_window(s.weekend_from, s.weekend_to, private.minute_now(s.timezone))
    else private.in_window(s.open_from, s.open_to, private.minute_now(s.timezone)) end
  from public.chargers ch join public.sites s on s.id = ch.site_id where ch.id = c
$$;

create or replace function private.wallet_balance(u uuid) returns numeric
language sql stable security definer set search_path = '' as $$ select coalesce(sum(amount), 0) from public.wallet_entries where user_id = u $$;
create or replace function private.wallet_held(u uuid) returns numeric
language sql stable security definer set search_path = '' as $$ select coalesce(sum(amount), 0) from public.wallet_holds where user_id = u and released_at is null $$;
-- What can be spent now: the wallet less what is set aside, and on AutoPay up to its limit below zero.
create or replace function private.wallet_spendable(u uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select greatest(0, private.wallet_balance(u) - private.wallet_held(u)
         + coalesce((select limit_amount from public.mandates where user_id = u and status = 'active'), 0))
$$;

-- kWh a family member used on the owner's account since a moment.
create or replace function private.family_used(f uuid, since timestamptz) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(kwh), 0) from public.sessions
   where family_member_id = f and coalesce(started_at, created_at) >= since and status in ('charging', 'stopping', 'finished')
$$;

-- kWh a unit's people used this month, against its cap.
create or replace function private.unit_used(u uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(se.kwh), 0) from public.sessions se join public.access_entries e on e.id = se.access_entry_id
   join public.units un on un.id = e.unit_id join public.sites s on s.id = un.site_id
   where e.unit_id = u and coalesce(se.started_at, se.created_at) >= private.month_start(s.timezone) and se.status in ('charging', 'stopping', 'finished')
$$;

-- ───────────── The price for one driver at one charger, now ─────────────
-- Returns: price (₹/kWh to pay), list_price, free_kwh (kWh free first; null: no end), rule (how), entry_id, family_member_id, offer_id,
-- monthly_bill (paid on the site's bill), can_charge, why_not, gst_rate, test.

create or replace function private.quote(c uuid, u uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  ch record; s record; me_phone text; phones text[]; e record; fam record; f record; tz text; m integer;
  list numeric; price numeric; free numeric := 0; rule text := 'usual'; offer uuid; bill boolean := false; left_kwh numeric;
  day_left numeric; month_left numeric; unit_left numeric; p numeric; dow integer;
begin
  select * into ch from public.chargers where id = c;
  select * into s from public.sites where id = ch.site_id;
  tz := s.timezone; m := private.minute_now(tz); dow := extract(isodow from now() at time zone tz);
  me_phone := (select phone from public.profiles where id = u);
  -- family: charging on the account of the person who added this number
  select fm.*, o.phone as owner_phone into fam from public.family_members fm join public.profiles o on o.id = fm.owner_id
   where fm.user_id = u and fm.active limit 1;
  phones := array_remove(array[me_phone, fam.owner_phone], null);
  list := ch.price_per_kwh; price := list;

  select * into e from public.access_entries
   where id = (select x.id from public.access_entries x
                where x.site_id = ch.site_id and x.removed_at is null and (x.valid_until is null or x.valid_until > now())
                  and x.phone = any (phones)
                  and (x.all_chargers and (x.unit_id is null or exists (select 1 from public.unit_chargers uc where uc.unit_id = x.unit_id and uc.charger_id = c))
                       or exists (select 1 from public.access_entry_chargers y where y.entry_id = x.id and y.charger_id = c))
                order by (x.phone = me_phone) desc limit 1);

  if not ch.is_public or s.listing <> 'public' then
    if e.id is null then return jsonb_build_object('can_charge', false, 'why_not', 'Only registered numbers charge here.'); end if;
  end if;

  if e.id is not null and not e.paused and private.in_window(e.hours_from, e.hours_to, m) then
    day_left := case when e.day_kwh is null then null else greatest(0, e.day_kwh - private.entry_used(e.id, private.day_start(tz))) end;
    month_left := case when e.month_kwh is null then null else greatest(0, e.month_kwh - private.entry_used(e.id, private.month_start(tz))) end;
    unit_left := case when e.unit_id is null then null
                      else (select case when un.monthly_cap_kwh is null then null else greatest(0, un.monthly_cap_kwh - private.unit_used(un.id)) end
                              from public.units un where un.id = e.unit_id) end;
    left_kwh := (select min(x) from unnest(array[day_left, month_left, unit_left]) x);
    if left_kwh is not null then left_kwh := left_kwh + e.extra_kwh; end if;
    if left_kwh is null or left_kwh > 0 then
      rule := e.price_rule::text;
      case e.price_rule
        when 'free' then price := coalesce(list, 0); free := left_kwh;
        when 'usual' then price := list;
        when 'percent_off' then price := round(list * (100 - e.price_value) / 100, 2);
        when 'own_price' then price := e.price_value;
        when 'monthly_bill' then price := e.price_value; bill := true;
      end case;
      if e.price_rule <> 'free' and left_kwh is not null then free := 0; end if;
    elsif e.after_limit = 'stop' then
      return jsonb_build_object('can_charge', false, 'why_not', 'Your kWh here are used for now. You can ask the site for more.',
                                'entry_id', e.id, 'ask', true);
    elsif not ch.is_public or s.listing <> 'public' then
      if list is null then return jsonb_build_object('can_charge', false, 'why_not', 'Your kWh here are used for now.', 'entry_id', e.id, 'ask', true); end if;
    end if;
  elsif e.id is not null and (not ch.is_public or s.listing <> 'public') then
    return jsonb_build_object('can_charge', false, 'why_not',
      case when e.paused then 'The site has paused your number.' else 'Not in the hours the site gave you.' end);
  end if;

  -- the best running offer, if it beats the list's price (offers and list prices do not add up)
  if rule in ('usual', 'percent_off', 'own_price') or (rule = 'free' and free is not null and free <= 0) then
    for f in select * from public.offers o
              where o.site_id = s.id and o.active and (o.valid_until is null or o.valid_until > now())
                and (o.days = 'all' or (o.days = 'weekdays' and dow <= 5) or (o.days = 'weekends' and dow >= 6))
                and private.in_window(o.hours_from, o.hours_to, m)
                and (o.unit_id is null or exists (select 1 from public.unit_chargers uc where uc.unit_id = o.unit_id and uc.charger_id = c))
                and (o.audience = 'everyone' or (e.id is not null and ((o.audience = 'unit' and e.unit_id = o.audience_unit_id) or (o.audience = 'kind' and e.kind = o.audience_kind))))
    loop
      if f.kind = 'free_kwh' and list is not null then
        p := f.value - coalesce((select sum(least(se.kwh, se.free_kwh)) from public.sessions se
                                  where se.offer_id = f.id and se.user_id = u and se.started_at >= private.day_start(tz)), 0);
        if f.daily_cap_kwh is not null then p := least(p, f.daily_cap_kwh); end if;
        if p > coalesce(free, 0) then free := p; offer := f.id; rule := 'offer'; end if;
      else
        p := case when f.kind = 'percent_off' then round(list * (100 - f.value) / 100, 2) else f.value end;
        if list is not null and p < coalesce(price, list) then price := p; offer := f.id; rule := 'offer'; end if;
      end if;
    end loop;
  end if;

  if coalesce(price, 0) <= 0 and coalesce(free, 0) <= 0 and rule <> 'free' then
    return jsonb_build_object('can_charge', false, 'why_not', 'The site has not set a price yet.');
  end if;

  -- a family member's own limits on the owner's account
  if fam.id is not null and e.id is not null and e.phone = fam.owner_phone then
    if not private.in_window(fam.hours_from, fam.hours_to, m) then
      return jsonb_build_object('can_charge', false, 'why_not', 'Not in the hours your family account allows.');
    end if;
    p := (select min(x) from unnest(array[
            fam.day_kwh - private.family_used(fam.id, private.day_start(tz)),
            fam.week_kwh - private.family_used(fam.id, date_trunc('week', now() at time zone tz) at time zone tz),
            fam.month_kwh - private.family_used(fam.id, private.month_start(tz))]) x);
    if p is not null and p + fam.extra_kwh <= 0 then
      return jsonb_build_object('can_charge', false, 'why_not', 'Your limit on the family account is used.');
    end if;
    if p is not null and free is not null then free := least(free, p + fam.extra_kwh); end if;
  end if;

  return jsonb_build_object(
    'can_charge', true, 'price', coalesce(price, 0), 'list_price', list, 'free_kwh', case when rule = 'free' then free else nullif(free, 0) end,
    'rule', rule, 'entry_id', e.id, 'family_member_id', case when e.phone = fam.owner_phone then fam.id end,
    'offer_id', offer, 'monthly_bill', bill, 'gst_rate', s.gst_rate, 'test', s.test_mode);
end $$;

create or replace function public.charger_quote(p_charger uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.driver_sees_charger(p_charger) then perform private.fail('This charger is for registered numbers only.'); end if;
  return private.quote(p_charger, auth.uid()) || jsonb_build_object('open', private.charger_open(p_charger),
    'spendable', private.wallet_spendable(auth.uid()));
end $$;

-- Chargers a driver may see near a point, nearest first. Runs with the driver's own rights.
create or replace function public.chargers_near(p_lat double precision, p_lng double precision, p_km double precision default 25)
returns table (id uuid, site_id uuid, site_name text, area text, name text, code text, lat double precision, lng double precision, km double precision,
               current public.current_type, power_kw numeric, price_per_kwh numeric, status public.charger_status, down public.down_reason,
               back_text text, booking_enabled boolean, is_public boolean, facilities public.facility[], update_text text)
language sql stable set search_path = '' as $$
  select ch.id, s.id, s.name, s.area, ch.name, ch.code, s.lat, s.lng,
         2 * 6371 * asin(sqrt(power(sin(radians(s.lat - p_lat) / 2), 2) + cos(radians(p_lat)) * cos(radians(s.lat)) * power(sin(radians(s.lng - p_lng) / 2), 2))) as km,
         ch.current, ch.power_kw, ch.price_per_kwh, ch.status, ch.down, ch.back_text, ch.booking_enabled, ch.is_public, s.facilities, s.update_text
    from public.chargers ch join public.sites s on s.id = ch.site_id
   where ch.retired_at is null
     and 2 * 6371 * asin(sqrt(power(sin(radians(s.lat - p_lat) / 2), 2) + cos(radians(p_lat)) * cos(radians(s.lat)) * power(sin(radians(s.lng - p_lng) / 2), 2))) <= p_km
   order by km limit 200
$$;

-- ───────────── Starting and stopping ─────────────

create or replace function private.id_tag(s uuid) returns text
language sql immutable set search_path = '' as $$ select upper(substr(replace(s::text, '-', ''), 1, 20)) $$;

create or replace function private.charger_ready(c uuid, conn smallint) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when ch.id is null or ch.retired_at is not null then 'No such charger.'
    when ch.down = 'maintenance' then 'The charger is under maintenance.'
    when ch.down = 'broken' then 'The charger is out of service.'
    when ch.status = 'offline' then 'The charger is offline.'
    when ch.status in ('faulted', 'unavailable') then 'The charger has a fault.'
    when cn.id is null then 'No such connector.'
    when cn.status in ('charging', 'suspended', 'finishing', 'faulted', 'unavailable', 'offline') then 'That connector is in use.'
    when exists (select 1 from public.sessions se where se.charger_id = c and se.connector_no = conn and se.status in ('pending', 'starting', 'charging', 'stopping'))
      then 'That connector is in use.'
    when not private.charger_open(c) then 'The site is closed now.'
  end
  from public.chargers ch left join public.connectors cn on cn.charger_id = ch.id and cn.number = conn where ch.id = c
$$;

-- p_method: free, wallet, monthly_bill, family (no payment page), or upi, card, netbanking with p_payment already paid.
-- p_kwh: stop at this many kWh (null: until full, or until the money is used). p_amount: for the wallet, how much to set aside.
create or replace function public.start_charge(
  p_charger uuid, p_connector smallint default 1, p_vehicle uuid default null, p_method public.pay_method default 'wallet',
  p_kwh numeric default null, p_amount numeric default null, p_payment uuid default null, p_booking uuid default null,
  p_source public.start_source default 'app'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); me record; q jsonb; ch record; why text; v uuid; prepaid numeric := 0; pay record; hold_user uuid;
  b record; fam record; free numeric; test boolean; target numeric := p_kwh; settings record;
begin
  if u is null then perform private.fail('Sign in first.'); end if;
  select * into me from public.profiles where id = u;
  if me.name is null then perform private.fail('Add your name first: it goes on the receipt.'); end if;
  if not private.driver_sees_charger(p_charger) then perform private.fail('This charger is for registered numbers only.'); end if;
  if exists (select 1 from public.sessions where user_id = u and status in ('pending', 'starting', 'charging', 'stopping')) then
    perform private.fail('You are charging already. Stop that charge first.');
  end if;
  why := private.charger_ready(p_charger, p_connector);
  if why is not null then perform private.fail(why); end if;
  select * into ch from public.chargers where id = p_charger;
  select * into settings from public.settings;
  -- someone else's booking now
  select * into b from public.bookings bk
   where bk.charger_id = p_charger and bk.connector_no = p_connector and bk.status = 'booked'
     and now() >= bk.starts_at - make_interval(mins => settings.booking_early_min) and now() < bk.ends_at
   order by bk.starts_at limit 1;
  if b.id is not null and (b.user_id is distinct from u) then perform private.fail('Someone has booked this charger now.'); end if;
  if b.id is not null then p_booking := b.id; p_source := 'booking'; end if;

  q := private.quote(p_charger, u);
  if not (q ->> 'can_charge')::boolean then perform private.fail(q ->> 'why_not'); end if;
  test := (q ->> 'test')::boolean;
  free := (q ->> 'free_kwh')::numeric;

  if p_method = 'free' then
    if not ((q ->> 'rule' = 'free' and (free is null or free > 0)) or (q ->> 'rule' = 'offer' and coalesce(free, 0) > 0)) then
      perform private.fail('You have no free kWh here now.');
    end if;
    if free is not null then target := least(coalesce(target, free), free); end if;
  elsif p_method = 'monthly_bill' then
    if not (q ->> 'monthly_bill')::boolean then perform private.fail('This site does not bill you monthly.'); end if;
  elsif p_method in ('wallet', 'family', 'autopay') then
    hold_user := case when p_method = 'family' then (select owner_id from public.family_members where id = (q ->> 'family_member_id')::uuid) else u end;
    if hold_user is null then perform private.fail('You do not charge on a family account here.'); end if;
    prepaid := coalesce(p_amount, case when p_kwh is not null then ceil(p_kwh * (q ->> 'price')::numeric) end);
    if prepaid is null or prepaid < 10 then perform private.fail('Choose an amount of at least ₹10.'); end if;
    if not test and private.wallet_spendable(hold_user) < prepaid then perform private.fail('Not enough in the wallet. Add money first.'); end if;
  elsif p_method in ('upi', 'card', 'netbanking') then
    if test then prepaid := coalesce(p_amount, 0);
    else
      select * into pay from public.payments where id = p_payment and user_id = u and purpose = 'charge' and status = 'paid'
         and not exists (select 1 from public.sessions where payment_id = p_payment);
      if pay.id is null then perform private.fail('The payment is not complete yet.'); end if;
      prepaid := pay.amount;
    end if;
  else
    perform private.fail('Choose how to pay.');
  end if;

  insert into public.sessions (charger_id, connector_no, user_id, phone, vehicle_id, access_entry_id, family_member_id, offer_id, booking_id,
                               source, status, pay_method, prepaid, payment_id, target_kwh, price_per_kwh, list_price, free_kwh, gst_rate, is_test)
  values (p_charger, p_connector, u, me.phone, p_vehicle, (q ->> 'entry_id')::uuid, (q ->> 'family_member_id')::uuid, (q ->> 'offer_id')::uuid, p_booking,
          p_source, 'pending', p_method, prepaid, case when test then null else p_payment end, target, (q ->> 'price')::numeric,
          (q ->> 'list_price')::numeric, coalesce(free, 0), (q ->> 'gst_rate')::numeric, test)
  returning id into v;
  update public.sessions set id_tag = private.id_tag(v) where id = v;
  if hold_user is not null and not test then
    insert into public.wallet_holds (user_id, session_id, amount) values (hold_user, v, prepaid);
  end if;
  insert into public.charger_commands (charger_id, connector_no, kind, params, session_id, requested_by)
  values (p_charger, p_connector, 'start', jsonb_build_object('id_tag', private.id_tag(v)), v, u);
  return v;
end $$;

-- A charge started by the site's team for a guest or a walk-in: free, on the site.
create or replace function public.team_start(p_charger uuid, p_connector smallint default 1, p_kwh numeric default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; why text; s uuid := private.site_of_charger(p_charger);
begin
  if not private.sees_charger(p_charger) or not private.can(s, 'operate') then perform private.fail('This charger was not given to you.'); end if;
  why := private.charger_ready(p_charger, p_connector);
  if why is not null then perform private.fail(why); end if;
  insert into public.sessions (charger_id, connector_no, source, started_by, status, pay_method, target_kwh, is_test)
  values (p_charger, p_connector, 'team', auth.uid(), 'pending', 'free', p_kwh, (select test_mode from public.sites where id = s))
  returning id into v;
  update public.sessions set id_tag = private.id_tag(v) where id = v;
  insert into public.charger_commands (charger_id, connector_no, kind, params, session_id, requested_by)
  values (p_charger, p_connector, 'start', jsonb_build_object('id_tag', private.id_tag(v)), v, auth.uid());
  return v;
end $$;

create or replace function public.stop_charge(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare se record; team boolean;
begin
  select * into se from public.sessions where id = p_session;
  if se.id is null then perform private.fail('No such charge.'); end if;
  team := private.sees_charger(se.charger_id) and private.can(private.site_of_charger(se.charger_id), 'operate');
  if se.user_id is distinct from auth.uid() and not team
     and not exists (select 1 from public.family_members f where f.id = se.family_member_id and f.owner_id = auth.uid()) then
    perform private.fail('This charge is not yours.');
  end if;
  if se.status not in ('pending', 'starting', 'charging') then perform private.fail('This charge has ended.'); end if;
  if se.status = 'pending' then
    -- the charger never started it: nothing to stop, money goes back
    update public.sessions set status = 'failed', ended_at = now(), stop_reason = 'no_start', stopped_by = auth.uid() where id = p_session;
    update public.charger_commands set status = 'failed', result = 'called off', done_at = now() where session_id = p_session and status = 'queued';
    perform private.settle(p_session);
    return;
  end if;
  update public.sessions set status = 'stopping', stopped_by = auth.uid(),
         stop_reason = case when se.user_id = auth.uid() then 'driver'::public.stop_reason else 'team' end
   where id = p_session;
  insert into public.charger_commands (charger_id, connector_no, kind, params, session_id, requested_by)
  values (se.charger_id, se.connector_no, 'stop', jsonb_build_object('transaction_id', se.ocpp_transaction_id), p_session, auth.uid());
end $$;

-- ───────────── Settling a charge ─────────────
-- After the charger's last reading: what it cost, what goes back, and who pays what.

-- Bills: a unit pays the site each month for its people's free kWh (at the charger's price), for what its people charge on a
-- monthly-bill price, and for its own offers. A monthly-bill person without a unit gets a bill of their own.
create or replace function private.settle(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  se record; v_site uuid; v_tz text; v_free numeric; v_priced numeric; v_cost numeric := 0; v_offer numeric := 0; v_back numeric := 0;
  v_hold_user uuid; v_offer_kind public.offer_kind; v_offer_unit uuid; v_entry_unit uuid; v_entry_rule public.price_rule;
  v_month date; v_energy numeric := 0;
begin
  select * into se from public.sessions where id = p_session for update;
  if se.id is null or se.settled_at is not null or se.status not in ('finished', 'failed') then return; end if;
  select ch.site_id, st.timezone into v_site, v_tz from public.chargers ch join public.sites st on st.id = ch.site_id where ch.id = se.charger_id;
  v_free := least(se.kwh, se.free_kwh);
  v_priced := greatest(0, se.kwh - v_free);
  -- free with no kWh limit (a list price of "free" without limits, or a charge the site's team started)
  if se.pay_method = 'free' and (se.source = 'team' or (se.free_kwh = 0 and se.access_entry_id is not null)) then
    v_free := se.kwh; v_priced := 0;
  end if;
  v_cost := round(v_priced * se.price_per_kwh, 2);
  -- a charge is stopped when the money paid is used, so never more than that
  if se.pay_method in ('wallet', 'family', 'upi', 'card', 'netbanking', 'autopay') and se.prepaid > 0 then v_cost := least(v_cost, se.prepaid); end if;
  if se.offer_id is not null then
    select kind, unit_id into v_offer_kind, v_offer_unit from public.offers where id = se.offer_id;
    v_offer := round(greatest(0, coalesce(se.list_price - se.price_per_kwh, 0)) * v_priced
                     + case when v_offer_kind = 'free_kwh' then v_free * coalesce(se.list_price, 0) else 0 end, 2);
  end if;

  update public.sessions set cost = v_cost, offer_amount = v_offer,
         gst_amount = case when coalesce(se.gst_rate, 0) = 0 then 0 else round(v_cost - v_cost / (1 + se.gst_rate / 100), 2) end,
         settled_at = now()
   where id = p_session;

  -- test mode: no money moves
  if se.is_test then
    update public.wallet_holds set released_at = now() where session_id = p_session and released_at is null;
    return;
  end if;

  if se.pay_method in ('wallet', 'family', 'autopay') then
    update public.wallet_holds set released_at = now() where session_id = p_session and released_at is null returning user_id into v_hold_user;
    if v_cost > 0 then
      insert into public.wallet_entries (user_id, kind, amount, session_id, note)
      values (coalesce(v_hold_user, se.user_id), 'charge', -v_cost, p_session, 'Charge ' || se.receipt_no);
    end if;
  elsif se.pay_method in ('upi', 'card', 'netbanking') and se.payment_id is not null then
    v_back := se.prepaid - v_cost;
    if v_back > 0 then
      insert into public.refunds (payment_id, session_id, user_id, amount, reason) values (se.payment_id, p_session, se.user_id, v_back, 'Not used');
      update public.sessions set refund_amount = v_back where id = p_session;
    end if;
  end if;

  if se.kwh <= 0 then return; end if;
  v_month := date_trunc('month', coalesce(se.started_at, se.created_at) at time zone v_tz)::date;
  select unit_id, price_rule into v_entry_unit, v_entry_rule from public.access_entries where id = se.access_entry_id;

  if v_entry_unit is not null then
    v_energy := case when se.pay_method = 'monthly_bill' then v_cost
                     when se.pay_method = 'free' then round(v_free * coalesce(se.list_price, 0), 2) else 0 end;
    insert into public.bills (site_id, unit_id, month, kwh, energy_amount, offers_amount, amount)
    values (v_site, v_entry_unit, v_month, se.kwh, v_energy, case when v_offer_unit = v_entry_unit then v_offer else 0 end,
            v_energy + case when v_offer_unit = v_entry_unit then v_offer else 0 end)
    on conflict (unit_id, month) where unit_id is not null do update set
      kwh = public.bills.kwh + excluded.kwh, energy_amount = public.bills.energy_amount + excluded.energy_amount,
      offers_amount = public.bills.offers_amount + excluded.offers_amount, amount = public.bills.amount + excluded.amount;
  elsif se.pay_method = 'monthly_bill' and se.access_entry_id is not null then
    insert into public.bills (site_id, access_entry_id, month, kwh, energy_amount, amount)
    values (v_site, se.access_entry_id, v_month, se.kwh, v_cost, v_cost)
    on conflict (access_entry_id, month) where access_entry_id is not null do update set
      kwh = public.bills.kwh + excluded.kwh, energy_amount = public.bills.energy_amount + excluded.energy_amount, amount = public.bills.amount + excluded.amount;
  end if;

  -- a unit's offer used by someone outside the unit: the unit pays the discount
  if v_offer_unit is not null and v_offer > 0 and v_offer_unit is distinct from v_entry_unit then
    insert into public.bills (site_id, unit_id, month, kwh, offers_amount, amount)
    values (v_site, v_offer_unit, v_month, 0, v_offer, v_offer)
    on conflict (unit_id, month) where unit_id is not null do update set
      offers_amount = public.bills.offers_amount + excluded.offers_amount, amount = public.bills.amount + excluded.amount;
  end if;
end $$;

-- ───────────── The hub ─────────────

create or replace function private.charger_by_ocpp(p text) returns public.chargers
language sql stable security definer set search_path = '' as $$ select * from public.chargers where ocpp_id = p and retired_at is null $$;

create or replace function public.hub_charger_auth(p_ocpp_id text, p_password text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chargers ch join private.charger_secrets k on k.charger_id = ch.id
                  where ch.ocpp_id = p_ocpp_id and ch.retired_at is null and k.password_hash = extensions.crypt(p_password, k.password_hash))
$$;

create or replace function public.hub_heartbeat(p_ocpp_id text, p_firmware text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare ch public.chargers := private.charger_by_ocpp(p_ocpp_id);
begin
  if ch.id is null then return; end if;
  update public.chargers set last_heard_at = now(), firmware = coalesce(p_firmware, firmware),
         status = case when status = 'offline' then 'available' else status end
   where id = ch.id;
  update public.connectors set status = 'available' where charger_id = ch.id and status = 'offline';
  update public.sessions set connection_lost = false where charger_id = ch.id and connection_lost;
  if ch.status = 'offline' then insert into public.charger_events (charger_id, kind) values (ch.id, 'online'); end if;
end $$;

-- StatusNotification. Connector 0 is the charger itself.
create or replace function public.hub_status(p_ocpp_id text, p_connector smallint, p_status public.charger_status, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare ch public.chargers := private.charger_by_ocpp(p_ocpp_id); agg public.charger_status;
begin
  if ch.id is null then return; end if;
  if p_connector > 0 then
    update public.connectors set status = p_status, plugged = p_status in ('preparing', 'suspended', 'finishing') where charger_id = ch.id and number = p_connector;
  end if;
  select case
    when p_connector = 0 and p_status in ('faulted', 'unavailable') then p_status
    when bool_or(status = 'charging') then 'charging'
    when bool_or(status = 'faulted') then 'faulted'
    when bool_and(status = 'unavailable') then 'unavailable'
    when bool_or(status in ('preparing', 'suspended', 'finishing')) then 'preparing'
    when bool_or(status = 'reserved') then 'reserved'
    else 'available' end into agg
  from public.connectors where charger_id = ch.id;
  update public.chargers set status = agg, error_code = nullif(p_error, 'NoError'), last_heard_at = now() where id = ch.id;
  if agg is distinct from ch.status then
    insert into public.charger_events (charger_id, kind, detail) values (ch.id, 'status', jsonb_build_object('from', ch.status, 'to', agg, 'connector', p_connector, 'error', p_error));
    if agg = 'faulted' then
      insert into public.notifications (user_id, kind, title, body, data)
      select x.uid, 'charger_down', ch.name || ' has a fault', coalesce(p_error, 'The charger reported a fault.'), jsonb_build_object('charger', ch.id)
        from (select o.user_id uid from public.customer_owners o join public.sites s on s.customer_id = o.customer_id
               where s.id = ch.site_id and o.active and o.user_id is not null
              union select m.user_id from public.site_members m where m.site_id = ch.site_id and m.active and m.user_id is not null
                and m.role in ('manager', 'operator')) x;
    end if;
  end if;
end $$;

-- Authorize: a charge the app asked for (its id tag), or a known card.
create or replace function public.hub_authorize(p_ocpp_id text, p_id_tag text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sessions se join public.chargers ch on ch.id = se.charger_id
                  where ch.ocpp_id = p_ocpp_id and se.id_tag = p_id_tag and se.status in ('pending', 'starting'))
$$;

create or replace function public.hub_session_start(p_ocpp_id text, p_connector smallint, p_transaction_id integer, p_meter_start_wh bigint,
                                                    p_id_tag text, p_at timestamptz default now()) returns uuid
language plpgsql security definer set search_path = '' as $$
declare ch public.chargers := private.charger_by_ocpp(p_ocpp_id); se record;
begin
  if ch.id is null then return null; end if;
  select * into se from public.sessions where charger_id = ch.id and id_tag = p_id_tag and status in ('pending', 'starting') for update;
  if se.id is null then
    -- started at the charger without the app (offline list, free mode): kept for the records, stopped at once
    insert into public.sessions (charger_id, connector_no, source, status, pay_method, ocpp_transaction_id, id_tag, meter_start_wh, started_at, is_test)
    values (ch.id, p_connector, 'rfid', 'stopping', 'free', p_transaction_id, p_id_tag, p_meter_start_wh, p_at, true)
    returning * into se;
    update public.sessions set stop_reason = 'other' where id = se.id;
    insert into public.charger_commands (charger_id, connector_no, kind, params, session_id)
    values (ch.id, p_connector, 'stop', jsonb_build_object('transaction_id', p_transaction_id), se.id);
    insert into public.charger_events (charger_id, kind, detail) values (ch.id, 'unknown_start', jsonb_build_object('id_tag', p_id_tag));
    return se.id;
  end if;
  update public.sessions set status = 'charging', connector_no = p_connector, ocpp_transaction_id = p_transaction_id,
         meter_start_wh = p_meter_start_wh, started_at = p_at
   where id = se.id;
  update public.charger_commands set status = 'done', done_at = now() where session_id = se.id and kind = 'start' and status in ('queued', 'sent');
  if se.booking_id is not null then update public.bookings set status = 'started', session_id = se.id where id = se.booking_id; end if;
  perform private.notify(se.user_id, 'charge_started', 'Charging at ' || ch.name, 'You can follow it in the app.', jsonb_build_object('session', se.id));
  return se.id;
end $$;

-- A meter reading. Stops the charge when the kWh asked for, or the money paid, is used.
create or replace function public.hub_sample(p_ocpp_id text, p_transaction_id integer, p_at timestamptz, p_energy_wh bigint,
                                             p_power_kw numeric default null, p_soc smallint default null,
                                             p_voltage numeric default null, p_current numeric default null) returns void
language plpgsql security definer set search_path = '' as $$
declare ch public.chargers := private.charger_by_ocpp(p_ocpp_id); se record; k numeric; v_cost numeric; why public.stop_reason;
begin
  if ch.id is null then return; end if;
  select * into se from public.sessions where charger_id = ch.id and ocpp_transaction_id = p_transaction_id for update;
  if se.id is null then return; end if;
  k := greatest(0, (p_energy_wh - coalesce(se.meter_start_wh, p_energy_wh)) / 1000.0);
  insert into public.session_samples (session_id, at, power_kw, energy_kwh, soc, voltage, current_a)
  values (se.id, p_at, p_power_kw, k, p_soc, p_voltage, p_current) on conflict do nothing;
  update public.sessions set kwh = k, power_kw = p_power_kw, soc = coalesce(p_soc, soc) where id = se.id;
  if se.status <> 'charging' then return; end if;
  v_cost := greatest(0, k - se.free_kwh) * se.price_per_kwh;
  why := case
    when se.target_kwh is not null and k >= se.target_kwh then case when se.pay_method = 'free' then 'limit' else 'paid_used' end
    when se.prepaid > 0 and v_cost >= se.prepaid then 'paid_used'
    when se.pay_method = 'free' and se.free_kwh > 0 and k >= se.free_kwh and se.access_entry_id is not null then 'limit'
  end;
  if why is not null then
    update public.sessions set status = 'stopping', stop_reason = why where id = se.id;
    insert into public.charger_commands (charger_id, connector_no, kind, params, session_id)
    values (ch.id, se.connector_no, 'stop', jsonb_build_object('transaction_id', p_transaction_id), se.id);
  end if;
end $$;

-- StopTransaction. p_reason is OCPP's (Local, Remote, EVDisconnected, PowerLoss, EmergencyStop, Other, ...).
create or replace function public.hub_session_stop(p_ocpp_id text, p_transaction_id integer, p_meter_stop_wh bigint, p_at timestamptz default now(),
                                                   p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare ch public.chargers := private.charger_by_ocpp(p_ocpp_id); se record; why public.stop_reason;
begin
  if ch.id is null then return; end if;
  select * into se from public.sessions where charger_id = ch.id and ocpp_transaction_id = p_transaction_id for update;
  if se.id is null or se.status in ('finished', 'failed') then return; end if;
  -- a car that is full stops drawing power and is then unplugged: that is "full", not a problem
  why := coalesce(se.stop_reason,
    case when se.soc >= 98 then 'full'
         else case p_reason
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
    (select trim(to_char(kwh, 'FM999990.0')) || ' kWh · ₹' || trim(to_char(cost, 'FM9999990.00')) from public.sessions where id = se.id),
    jsonb_build_object('session', se.id));
end $$;

-- The hub takes the waiting orders for a charger.
create or replace function public.hub_take_commands(p_ocpp_id text) returns setof public.charger_commands
language sql security definer set search_path = '' as $$
  update public.charger_commands c set status = 'sent'
   where c.id in (select x.id from public.charger_commands x join public.chargers ch on ch.id = x.charger_id
                   where ch.ocpp_id = p_ocpp_id and x.status = 'queued' order by x.created_at for update skip locked)
  returning c.*
$$;

create or replace function public.hub_command_result(p_command uuid, p_ok boolean, p_result text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  update public.charger_commands set status = case when p_ok then 'done'::public.command_status else 'failed' end, result = p_result, done_at = now()
   where id = p_command returning * into c;
  -- a start the charger refused: the charge never began, the money goes back
  if not p_ok and c.kind = 'start' and c.session_id is not null then
    update public.sessions set status = 'failed', ended_at = now(), stop_reason = 'no_start' where id = c.session_id and status in ('pending', 'starting');
    perform private.settle(c.session_id);
    perform private.notify((select user_id from public.sessions where id = c.session_id), 'charge_stopped', 'The charge did not start',
      'Nothing was taken. Please try again or use another charger.', jsonb_build_object('session', c.session_id));
  end if;
end $$;

-- ───────────── Wallet and payments ─────────────

create or replace view public.my_wallet with (security_barrier) as
  select auth.uid() as user_id, private.wallet_balance(auth.uid()) as balance, private.wallet_held(auth.uid()) as held,
         private.wallet_spendable(auth.uid()) as spendable,
         (select status from public.mandates where user_id = auth.uid() and status in ('pending', 'active', 'refused') limit 1) as autopay,
         (select limit_amount from public.mandates where user_id = auth.uid() and status in ('pending', 'active', 'refused') limit 1) as autopay_limit
   where auth.uid() is not null;
grant select on public.my_wallet to authenticated;

-- A payment to make with the gateway. The app's server creates the gateway order and sets gateway_order_id.
create or replace function public.new_payment(p_purpose public.payment_purpose, p_amount numeric, p_charger uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; st record;
begin
  if auth.uid() is null then perform private.fail('Sign in first.'); end if;
  select * into st from public.settings;
  if p_purpose = 'topup' then
    if p_amount < st.min_topup then perform private.fail('Add at least ₹' || st.min_topup::int || '.'); end if;
    if private.wallet_balance(auth.uid()) + p_amount > st.max_wallet then perform private.fail('The wallet holds at most ₹' || st.max_wallet::int || '.'); end if;
  elsif p_purpose = 'charge' then
    if p_charger is null or not private.driver_sees_charger(p_charger) then perform private.fail('Choose a charger first.'); end if;
    if p_amount < 10 then perform private.fail('Choose an amount of at least ₹10.'); end if;
  else
    perform private.fail('Bills are paid to the site.');
  end if;
  insert into public.payments (user_id, purpose, amount) values (auth.uid(), p_purpose, round(p_amount, 2)) returning id into v;
  return v;
end $$;

-- Called by the app's server for the gateway's message (webhook). Safe to call twice for one event.
create or replace function public.payment_paid(p_payment uuid, p_gateway_payment_id text, p_method public.pay_method, p_utr text,
                                               p_event_id text, p_payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare p record;
begin
  insert into private.payment_events (payment_id, gateway_event_id, kind, payload) values (p_payment, p_event_id, 'paid', p_payload)
  on conflict (gateway_event_id) do nothing;
  if not found then return; end if;
  select * into p from public.payments where id = p_payment for update;
  if p.id is null or p.status = 'paid' then return; end if;
  update public.payments set status = 'paid', gateway_payment_id = p_gateway_payment_id, method = p_method, utr = p_utr, paid_at = now()
   where id = p_payment;
  if p.purpose = 'topup' then
    insert into public.wallet_entries (user_id, kind, amount, payment_id, note)
    values (p.user_id, case when p_method = 'autopay' then 'autopay'::public.wallet_kind else 'topup' end, p.amount, p.id, 'Added');
    update public.mandates set status = 'active' where user_id = p.user_id and status = 'refused' and private.wallet_balance(p.user_id) >= 0;
  end if;
  perform private.notify(p.user_id, 'payment', 'Payment received', '₹' || trim(to_char(p.amount, 'FM9999990.00')), jsonb_build_object('payment', p.id));
end $$;

create or replace function public.payment_failed(p_payment uuid, p_event_id text, p_payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.payment_events (payment_id, gateway_event_id, kind, payload) values (p_payment, p_event_id, 'failed', p_payload)
  on conflict (gateway_event_id) do nothing;
  update public.payments set status = 'failed' where id = p_payment and status = 'created';
  -- an AutoPay the bank refused: no more charging on AutoPay until the wallet is filled up
  update public.mandates m set status = 'refused' from public.payments p
   where p.id = p_payment and p.method = 'autopay' and m.user_id = p.user_id and m.status = 'active';
end $$;

create or replace function public.refund_done(p_refund uuid, p_gateway_refund_id text, p_arn text, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  update public.refunds set status = case when p_ok then 'done'::public.refund_status else 'failed' end,
         gateway_refund_id = coalesce(p_gateway_refund_id, gateway_refund_id), arn = p_arn, done_at = now()
   where id = p_refund and status = 'pending' returning * into r;
  if r.id is not null and p_ok then
    perform private.notify(r.user_id, 'refund', '₹' || trim(to_char(r.amount, 'FM9999990.00')) || ' is on its way back',
      'Your bank can take up to 7 working days to show it.', jsonb_build_object('refund', r.id));
  end if;
end $$;

-- Taking money out of the wallet: refunded to the payments it came from, newest first.
create or replace function public.withdraw(p_amount numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); left_amt numeric := p_amount; p record; can numeric;
begin
  if u is null then perform private.fail('Sign in first.'); end if;
  if p_amount <= 0 or p_amount > private.wallet_balance(u) - private.wallet_held(u) then perform private.fail('More than you can take out now.'); end if;
  for p in select py.*, py.amount - coalesce((select sum(amount) from public.refunds r where r.payment_id = py.id), 0) as open
             from public.payments py
            where py.user_id = u and py.purpose = 'topup' and py.status = 'paid' and py.paid_at > now() - interval '180 days'
            order by py.paid_at desc loop
    exit when left_amt <= 0;
    can := least(p.open, left_amt);
    if can > 0 then
      insert into public.refunds (payment_id, user_id, amount, reason) values (p.id, u, can, 'Taken out of the wallet');
      left_amt := left_amt - can;
    end if;
  end loop;
  if left_amt > 0 then perform private.fail('Only money added in the last 180 days can go back to your bank.'); end if;
  insert into public.wallet_entries (user_id, kind, amount, note) values (u, 'withdrawal', -p_amount, 'Back to your bank');
end $$;

-- ───────────── Bookings ─────────────

create or replace function public.book(p_charger uuid, p_starts timestamptz, p_minutes integer, p_vehicle uuid default null, p_connector smallint default 1)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid; ch record; st record;
begin
  if auth.uid() is null then perform private.fail('Sign in first.'); end if;
  select * into ch from public.chargers where id = p_charger and retired_at is null;
  select * into st from public.settings;
  if ch.id is null or not private.driver_sees_charger(p_charger) then perform private.fail('This charger is for registered numbers only.'); end if;
  if not ch.booking_enabled then perform private.fail('This charger does not take bookings.'); end if;
  if p_minutes not in (30, 60, 120, 180, 240, 360) then perform private.fail('Choose a length from the list.'); end if;
  if p_starts < now() - interval '1 minute' or p_starts > now() + make_interval(days => st.booking_days) then
    perform private.fail('Book up to ' || st.booking_days || ' days ahead.');
  end if;
  if exists (select 1 from public.bookings where user_id = auth.uid() and status = 'booked'
              and tstzrange(starts_at, ends_at) && tstzrange(p_starts, p_starts + make_interval(mins => p_minutes))) then
    perform private.fail('You have a booking at that time already.');
  end if;
  begin
    insert into public.bookings (charger_id, connector_no, user_id, vehicle_id, starts_at, ends_at, created_by)
    values (p_charger, p_connector, auth.uid(), p_vehicle, p_starts, p_starts + make_interval(mins => p_minutes), auth.uid()) returning id into v;
  exception when exclusion_violation then perform private.fail('That time is taken. Choose another.');
  end;
  return v;
end $$;

create or replace function public.cancel_booking(p_booking uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b record; team boolean;
begin
  select * into b from public.bookings where id = p_booking and status = 'booked';
  if b.id is null then perform private.fail('This booking is not open.'); end if;
  team := private.sees_charger(b.charger_id) and private.can(private.site_of_charger(b.charger_id), 'operate');
  if b.user_id is distinct from auth.uid() and not team then perform private.fail('This booking is not yours.'); end if;
  update public.bookings set status = 'cancelled', cancelled_by = auth.uid(), cancel_reason = p_reason where id = p_booking;
  if team and b.user_id is distinct from auth.uid() then
    perform private.notify(b.user_id, 'booking_missed', 'Your booking was cancelled by the site', coalesce(p_reason, 'Please book another time.'),
      jsonb_build_object('booking', p_booking));
  end if;
end $$;

-- ───────────── Jobs the clock runs ─────────────

-- Bookings where the car did not start within the hold time.
create or replace function private.expire_bookings() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer; hold smallint := (select booking_hold_min from public.settings);
begin
  with gone as (
    update public.bookings set status = 'missed' where status = 'booked' and now() > starts_at + make_interval(mins => hold) returning *
  )
  insert into public.notifications (user_id, kind, title, body, data)
  select user_id, 'booking_missed', 'Your booking was let go', 'The car did not start within ' || hold || ' minutes.', jsonb_build_object('booking', id)
    from gone where user_id is not null;
  get diagnostics n = row_count;
  update public.bookings set status = 'done' where status = 'booked' and kind = 'site_hold' and ends_at < now();
  -- someone else's charge where a booking begins now: stopped, and told why
  with clash as (
    select se.* from public.sessions se join public.bookings b on b.charger_id = se.charger_id and b.connector_no = se.connector_no
     where se.status = 'charging' and b.status = 'booked' and b.starts_at <= now() and b.starts_at > now() - interval '2 minutes'
       and b.user_id is distinct from se.user_id
  ), stopped as (
    update public.sessions s set status = 'stopping', stop_reason = 'booking' from clash where s.id = clash.id returning s.*
  )
  insert into public.charger_commands (charger_id, connector_no, kind, params, session_id)
  select charger_id, connector_no, 'stop', jsonb_build_object('transaction_id', ocpp_transaction_id), id from stopped;
  return n;
end $$;

-- Chargers the hub has not heard from.
create or replace function private.mark_offline() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer; secs smallint := (select offline_after_s from public.settings);
begin
  with off as (
    update public.chargers set status = 'offline'
     where status <> 'offline' and retired_at is null and (last_heard_at is null or last_heard_at < now() - make_interval(secs => secs))
    returning id
  ), conn as (update public.connectors set status = 'offline' where charger_id in (select id from off) returning 1),
     lost as (update public.sessions set connection_lost = true where charger_id in (select id from off) and status = 'charging' returning 1)
  insert into public.charger_events (charger_id, kind) select id, 'offline' from off;
  get diagnostics n = row_count;
  return n;
end $$;

-- Charges that ended but were not settled (a missed hub message), and starts the charger never took.
create or replace function private.settle_due() returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select id from public.sessions where status = 'pending' and created_at < now() - interval '3 minutes' loop
    update public.sessions set status = 'failed', ended_at = now(), stop_reason = 'no_start' where id = r.id;
    update public.charger_commands set status = 'failed', result = 'no answer', done_at = now() where session_id = r.id and status in ('queued', 'sent');
    perform private.settle(r.id); n := n + 1;
  end loop;
  for r in select id from public.sessions where status in ('finished', 'failed') and settled_at is null loop
    perform private.settle(r.id); n := n + 1;
  end loop;
  return n;
end $$;

-- The 1st of the month: last month's bills are issued.
create or replace function private.issue_bills() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.bills set status = 'issued', issued_at = now()
   where status = 'open' and month < date_trunc('month', now() at time zone 'Asia/Kolkata')::date;
  get diagnostics n = row_count;
  return n;
end $$;

-- Each day: yesterday's money per site, less refunds, the gateway's fee and WayTara's fee.
create or replace function private.make_payouts(p_day date default (now() at time zone 'Asia/Kolkata')::date - 1) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer; st record;
begin
  select * into st from public.settings;
  insert into public.payouts (customer_id, site_id, period_from, period_to, gross, refunds, gateway_fee, platform_fee, net, scheduled_for)
  select s.customer_id, s.id, p_day, p_day, x.gross, x.refunds,
         round(x.gross * st.gateway_fee_pct / 100, 2), round(x.gross * st.platform_fee_pct / 100, 2),
         x.gross - round(x.gross * st.gateway_fee_pct / 100, 2) - round(x.gross * st.platform_fee_pct / 100, 2),
         (p_day + 1)::timestamp at time zone 'Asia/Kolkata' + interval '11 hours'
    from public.sites s
    join lateral (
      select coalesce(sum(se.cost), 0) as gross, coalesce(sum(se.refund_amount), 0) as refunds
        from public.sessions se join public.chargers ch on ch.id = se.charger_id
       where ch.site_id = s.id and not se.is_test and se.pay_method in ('wallet', 'upi', 'card', 'netbanking', 'family', 'autopay')
         and (se.ended_at at time zone s.timezone)::date = p_day and se.settled_at is not null
    ) x on x.gross > 0
   where not exists (select 1 from public.payouts p where p.site_id = s.id and p.period_from = p_day);
  get diagnostics n = row_count;
  return n;
end $$;

-- AutoPay: what the wallet owes below zero is collected the next day.
create or replace function private.autopay_due() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.payments (user_id, purpose, amount, method)
  select m.user_id, 'topup', -private.wallet_balance(m.user_id), 'autopay'
    from public.mandates m
   where m.status = 'active' and private.wallet_balance(m.user_id) < 0
     and not exists (select 1 from public.payments p where p.user_id = m.user_id and p.method = 'autopay' and p.status = 'created');
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function private.purge_samples() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.session_samples where at < now() - make_interval(days => (select sample_keep_days from public.settings));
  get diagnostics n = row_count;
  delete from public.charger_events where at < now() - interval '400 days';
  delete from public.notifications where created_at < now() - interval '180 days' and read_at is not null;
  return n;
end $$;

-- ───────────── Who may call what ─────────────

grant execute on function public.charger_quote(uuid), public.chargers_near(double precision, double precision, double precision),
  public.start_charge(uuid, smallint, uuid, public.pay_method, numeric, numeric, uuid, uuid, public.start_source),
  public.team_start(uuid, smallint, numeric), public.stop_charge(uuid), public.new_payment(public.payment_purpose, numeric, uuid),
  public.withdraw(numeric), public.book(uuid, timestamptz, integer, uuid, smallint), public.cancel_booking(uuid, text)
to authenticated;
grant execute on function public.chargers_near(double precision, double precision, double precision) to anon;
grant execute on function private.minute_now(text), private.in_window(smallint, smallint, integer), private.charger_open(uuid),
  private.wallet_balance(uuid), private.wallet_held(uuid), private.wallet_spendable(uuid), private.id_tag(uuid) to authenticated;

-- The hub and the app's server (webhooks) only.
revoke execute on function public.hub_charger_auth(text, text), public.hub_heartbeat(text, text),
  public.hub_status(text, smallint, public.charger_status, text), public.hub_authorize(text, text),
  public.hub_session_start(text, smallint, integer, bigint, text, timestamptz),
  public.hub_sample(text, integer, timestamptz, bigint, numeric, smallint, numeric, numeric),
  public.hub_session_stop(text, integer, bigint, timestamptz, text), public.hub_take_commands(text), public.hub_command_result(uuid, boolean, text),
  public.payment_paid(uuid, text, public.pay_method, text, text, jsonb), public.payment_failed(uuid, text, jsonb),
  public.refund_done(uuid, text, text, boolean)
from public, anon, authenticated;
grant execute on function public.hub_charger_auth(text, text), public.hub_heartbeat(text, text),
  public.hub_status(text, smallint, public.charger_status, text), public.hub_authorize(text, text),
  public.hub_session_start(text, smallint, integer, bigint, text, timestamptz),
  public.hub_sample(text, integer, timestamptz, bigint, numeric, smallint, numeric, numeric),
  public.hub_session_stop(text, integer, bigint, timestamptz, text), public.hub_take_commands(text), public.hub_command_result(uuid, boolean, text),
  public.payment_paid(uuid, text, public.pay_method, text, text, jsonb), public.payment_failed(uuid, text, jsonb),
  public.refund_done(uuid, text, text, boolean)
to service_role;
