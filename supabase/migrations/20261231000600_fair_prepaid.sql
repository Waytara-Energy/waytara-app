-- Test charge 2026-12-25 (WTC/TEST/000006): the driver asked for 1 kWh, the app showed Pay ₹11.80 (₹10 + 18% GST),
-- but the server set aside ₹12 (rounded up to whole rupees) and billed 1.012 kWh = ₹11.94, because the charger stopped
-- 12 Wh late. Two fixes, so the driver pays at most what the app showed:
-- 1. the amount set aside for a kWh charge is the exact price with GST (to the paisa), not rounded up
-- 2. a kWh charge bills at most the kWh asked for; the few Wh after it are not billed
-- 3. billed kWh have two decimals, rounded down, so price × kWh on the receipt is its amount

CREATE OR REPLACE FUNCTION private.start_charge(p_charger uuid, p_connector smallint DEFAULT 1, p_vehicle uuid DEFAULT NULL::uuid, p_method pay_method DEFAULT 'wallet'::pay_method, p_kwh numeric DEFAULT NULL::numeric, p_amount numeric DEFAULT NULL::numeric, p_payment uuid DEFAULT NULL::uuid, p_booking uuid DEFAULT NULL::uuid, p_source start_source DEFAULT 'app'::start_source)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u uuid := auth.uid(); me record; q jsonb; ch record; why text; v uuid; prepaid numeric := 0; hold_user uuid;
  b record; free numeric; test boolean; target numeric := p_kwh; settings record;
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
  elsif p_method in ('wallet', 'family') then
    hold_user := case when p_method = 'family' then (select owner_id from public.family_members where id = (q ->> 'family_member_id')::uuid) else u end;
    if hold_user is null then perform private.fail('You do not charge on a family account here.'); end if;
    -- the kWh asked for, at the price with GST
    prepaid := coalesce(p_amount, case when p_kwh is not null then round(private.with_gst(p_kwh * (q ->> 'price')::numeric, (q ->> 'gst_rate')::numeric), 2) end);
    if prepaid is null or prepaid < 10 then perform private.fail('Choose an amount of at least ₹10.'); end if;
    if not test and private.wallet_spendable(hold_user) < prepaid then perform private.fail('Not enough in the wallet. Add money first.'); end if;
  else
    perform private.fail('Charging is paid from your wallet. Add money to the wallet first.');
  end if;

  insert into public.sessions (charger_id, connector_no, user_id, phone, vehicle_id, access_entry_id, family_member_id, offer_id, booking_id,
                               source, status, pay_method, prepaid, target_kwh, price_per_kwh, list_price, free_kwh, gst_rate, is_test)
  values (p_charger, p_connector, u, me.phone, p_vehicle, (q ->> 'entry_id')::uuid, (q ->> 'family_member_id')::uuid, (q ->> 'offer_id')::uuid, p_booking,
          p_source, 'pending', p_method, prepaid, target, (q ->> 'price')::numeric,
          (q ->> 'list_price')::numeric, coalesce(free, 0), (q ->> 'gst_rate')::numeric, test)
  returning id into v;
  update public.sessions set id_tag = private.id_tag(v) where id = v;
  if hold_user is not null and not test then
    insert into public.wallet_holds (user_id, session_id, amount) values (hold_user, v, prepaid);
  end if;
  insert into public.charger_commands (charger_id, connector_no, kind, params, session_id, requested_by)
  values (p_charger, p_connector, 'start', jsonb_build_object('id_tag', private.id_tag(v)), v, u);
  return v;
end $function$;

CREATE OR REPLACE FUNCTION private.settle(p_session uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  se record; v_site uuid; v_tz text; v_free numeric; v_priced numeric; v_cost numeric := 0; v_gst numeric := 0; v_rate numeric; v_offer numeric := 0; v_back numeric := 0;
  v_hold_user uuid; v_offer_kind public.offer_kind; v_offer_unit uuid; v_entry_unit uuid; v_entry_rule public.price_rule;
  v_month date; v_energy numeric := 0;
begin
  select * into se from public.sessions where id = p_session for update;
  if se.id is null or se.settled_at is not null or se.status not in ('finished', 'failed') then return; end if;
  select ch.site_id, st.timezone into v_site, v_tz from public.chargers ch join public.sites st on st.id = ch.site_id where ch.id = se.charger_id;
  v_free := least(se.kwh, se.free_kwh);
  v_priced := greatest(0, se.kwh - v_free);
  -- the charger stops a few seconds after the asked kWh: those few Wh are not billed, so the driver never pays more than the amount shown
  if se.target_kwh is not null and se.pay_method <> 'free' then v_priced := least(v_priced, greatest(0, se.target_kwh - v_free)); end if;
  -- billed kWh have two decimals, rounded down: the receipt's price × kWh then gives its amount exactly
  v_priced := floor(v_priced * 100) / 100;
  -- free with no kWh limit (a list price of "free" without limits, or a charge the site's team started)
  if se.pay_method = 'free' and (se.source = 'team' or (se.free_kwh = 0 and se.access_entry_id is not null)) then
    v_free := se.kwh; v_priced := 0;
  end if;
  v_rate := coalesce(se.gst_rate, 0);
  v_cost := round(v_priced * se.price_per_kwh, 2);
  v_gst := round(v_cost * v_rate / 100, 2);
  v_cost := v_cost + v_gst;
  -- a charge is stopped when the money set aside is used, so never more than that
  if se.pay_method in ('wallet', 'family', 'upi', 'card', 'netbanking', 'autopay') and se.prepaid > 0 and v_cost > se.prepaid then
    v_cost := se.prepaid;
    v_gst := case when v_rate = 0 then 0 else round(v_cost - v_cost / (1 + v_rate / 100), 2) end;
  end if;
  if se.offer_id is not null then
    select kind, unit_id into v_offer_kind, v_offer_unit from public.offers where id = se.offer_id;
    v_offer := round(greatest(0, coalesce(se.list_price - se.price_per_kwh, 0)) * v_priced
                     + case when v_offer_kind = 'free_kwh' then v_free * coalesce(se.list_price, 0) else 0 end, 2);
  end if;

  update public.sessions set cost = v_cost, offer_amount = v_offer, gst_amount = v_gst, settled_at = now() where id = p_session;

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
    -- charges paid by UPI before the wallet-only change: what was not used goes back into the wallet
    v_back := se.prepaid - v_cost;
    if v_back > 0 then
      insert into public.wallet_entries (user_id, kind, amount, session_id, note) values (se.user_id, 'refund', v_back, p_session, 'Not used, charge ' || se.receipt_no);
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
end $function$;
