-- 1. GST on top: a charger's ₹/kWh is the price before tax, and the site's GST (CGST + SGST, 18 % by default) is added to it.
-- 2. Charging is paid only from the wallet. Money comes in by adding it (UPI, card) or by AutoPay, and goes back into the wallet.
-- 3. AutoPay tops the wallet up when it runs low, instead of paying what a charge left unpaid.
-- 4. A booking is held for 10 minutes, not 5.
-- 5. A car left plugged in, not charging or done charging: its driver is told after 10 minutes, the site's team after 20.
-- 6. Money taken out of the wallet that the bank does not take comes back into the wallet.

-- ───────────── 1. GST on top ─────────────

/** An amount before tax, with the GST of a rate in % added. No rate: no GST. */
create or replace function private.with_gst(a numeric, r numeric) returns numeric
language sql immutable set search_path = '' as $$ select round(a * (1 + coalesce(r, 0) / 100), 2) $$;

comment on column public.chargers.price_per_kwh is '₹ per kWh before GST. The site''s gst_rate is added on top of it.';

-- ───────────── 4. A booking is held 10 minutes ─────────────

alter table public.settings alter column booking_hold_min set default 10;
update public.settings set booking_hold_min = 10, updated_at = now() where booking_hold_min = 5;

-- ───────────── 2. Paying only from the wallet ─────────────

create or replace function private.new_payment(p_purpose public.payment_purpose, p_amount numeric, p_charger uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; st record;
begin
  if auth.uid() is null then perform private.fail('Sign in first.'); end if;
  select * into st from public.settings;
  if p_purpose = 'topup' then
    if p_amount < st.min_topup then perform private.fail('Add at least ₹' || st.min_topup::int || '.'); end if;
    if private.wallet_balance(auth.uid()) + p_amount > st.max_wallet then perform private.fail('The wallet holds at most ₹' || st.max_wallet::int || '.'); end if;
  elsif p_purpose = 'charge' then
    perform private.fail('Charging is paid from your wallet. Add money to the wallet first.');
  else
    perform private.fail('Bills are paid to the site.');
  end if;
  insert into public.payments (user_id, purpose, amount) values (auth.uid(), p_purpose, round(p_amount, 2)) returning id into v;
  return v;
end $$;

-- What the wallet can pay: the balance less what running charges have set aside. AutoPay adds money; it no longer pays a charge itself.
create or replace function private.wallet_spendable(u uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select greatest(0, private.wallet_balance(u) - private.wallet_held(u))
$$;

create or replace function private.start_charge(
  p_charger uuid, p_connector smallint default 1, p_vehicle uuid default null, p_method public.pay_method default 'wallet',
  p_kwh numeric default null, p_amount numeric default null, p_payment uuid default null, p_booking uuid default null,
  p_source public.start_source default 'app'
) returns uuid language plpgsql security definer set search_path = '' as $$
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
    prepaid := coalesce(p_amount, case when p_kwh is not null then ceil(private.with_gst(p_kwh * (q ->> 'price')::numeric, (q ->> 'gst_rate')::numeric)) end);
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
end $$;

-- A meter reading. Stops the charge when the kWh asked for, or the money set aside (GST included), is used.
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
  v_cost := private.with_gst(greatest(0, k - se.free_kwh) * se.price_per_kwh, se.gst_rate);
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

-- The bill of a finished charge: the energy at the price before tax, plus GST, never more than was set aside.
-- sessions.cost is what the driver paid (GST included), sessions.gst_amount the GST in it.
create or replace function private.settle(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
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
end $$;

-- A charge paid by UPI before the change that was never started: the money goes into the wallet, not back to the bank.
create or replace function private.refund_unused() returns void
language plpgsql security definer set search_path = '' as $$
declare p record;
begin
  for p in select py.* from public.payments py
            where py.purpose = 'charge' and py.status = 'paid' and py.paid_at < now() - interval '2 hours'
              and not exists (select 1 from public.sessions s where s.payment_id = py.id)
              and not exists (select 1 from public.refunds r where r.payment_id = py.id)
              and not exists (select 1 from public.wallet_entries w where w.payment_id = py.id)
              for update skip locked loop
    insert into public.wallet_entries (user_id, kind, amount, payment_id, note) values (p.user_id, 'refund', p.amount, p.id, 'Not used for a charge');
    perform private.notify(p.user_id, 'refund', '₹' || trim(to_char(p.amount, 'FM9999990.00')) || ' is in your wallet',
      'The charge you paid for did not start.', jsonb_build_object('payment', p.id));
  end loop;
end $$;

-- ───────────── 6. Money that could not go back to the bank returns to the wallet ─────────────

create or replace function public.refund_done(p_refund uuid, p_gateway_refund_id text, p_arn text, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  update public.refunds set status = case when p_ok then 'done'::public.refund_status else 'failed' end,
         gateway_refund_id = coalesce(p_gateway_refund_id, gateway_refund_id), arn = p_arn, done_at = now()
   where id = p_refund and status = 'pending' returning * into r;
  if r.id is null then return; end if;
  if p_ok then
    perform private.notify(r.user_id, 'refund', '₹' || trim(to_char(r.amount, 'FM9999990.00')) || ' is on its way back',
      'Your bank can take up to 7 working days to show it.', jsonb_build_object('refund', r.id));
  elsif r.session_id is null and r.reason = 'Taken out of the wallet' then
    -- it had already left the wallet: put it back
    insert into public.wallet_entries (user_id, kind, amount, payment_id, note) values (r.user_id, 'refund', r.amount, r.payment_id, 'Your bank did not take it back');
    perform private.notify(r.user_id, 'refund', '₹' || trim(to_char(r.amount, 'FM9999990.00')) || ' is back in your wallet',
      'Your bank could not take the money back. Try again later, or call us.', jsonb_build_object('refund', r.id));
  end if;
end $$;

-- ───────────── 3. AutoPay tops the wallet up ─────────────

alter table public.mandates add column if not exists below_amount numeric(12,2) not null default 200 check (below_amount >= 0);
alter table public.mandates add column if not exists topup_amount numeric(12,2) not null default 500 check (topup_amount > 0);
comment on column public.mandates.below_amount is 'AutoPay adds money when what the wallet can spend drops under this.';
comment on column public.mandates.topup_amount is 'What AutoPay adds each time. limit_amount, approved in the UPI app, is at least this.';

-- The driver's choice: add ₹topup when the wallet drops under ₹below. Until the UPI app approves it, it waits as "pending".
create or replace function private.set_autopay(p_below numeric, p_topup numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); st record; m record; v uuid;
begin
  if u is null then perform private.fail('Sign in first.'); end if;
  select * into st from public.settings;
  if p_topup < st.min_topup or p_topup > 5000 then perform private.fail('AutoPay adds between ₹' || st.min_topup::int || ' and ₹5,000 at a time.'); end if;
  if p_below < 0 or p_below > 2000 then perform private.fail('Choose a balance between ₹0 and ₹2,000.'); end if;
  if p_below + p_topup > st.max_wallet then perform private.fail('The wallet holds at most ₹' || st.max_wallet::int || '.'); end if;
  select * into m from public.mandates where user_id = u and status in ('pending', 'active', 'refused') order by created_at desc limit 1 for update;
  if m.id is null then
    insert into public.mandates (user_id, status, limit_amount, below_amount, topup_amount) values (u, 'pending', p_topup, p_below, p_topup) returning id into v;
  else
    -- more than the UPI app approved needs a new approval
    update public.mandates set below_amount = p_below, topup_amount = p_topup,
           status = case when p_topup > limit_amount then 'pending' else status end,
           limit_amount = greatest(limit_amount, p_topup)
     where id = m.id returning id into v;
  end if;
  return v;
end $$;

create or replace function private.stop_autopay() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform private.fail('Sign in first.'); end if;
  update public.mandates set status = 'cancelled' where user_id = auth.uid() and status in ('pending', 'active', 'refused');
end $$;

create or replace function public.set_autopay(p_below numeric, p_topup numeric) returns uuid
language sql volatile set search_path = '' as $$ select private.set_autopay(p_below => p_below, p_topup => p_topup) $$;
create or replace function public.stop_autopay() returns void
language sql volatile set search_path = '' as $$ select private.stop_autopay() $$;
revoke all on function private.set_autopay(numeric, numeric), private.stop_autopay() from public, anon;
grant execute on function private.set_autopay(numeric, numeric), private.stop_autopay() to authenticated;
revoke all on function public.set_autopay(numeric, numeric), public.stop_autopay() from public, anon;
grant execute on function public.set_autopay(numeric, numeric), public.stop_autopay() to authenticated;

-- A top-up for each wallet that ran low, once a day at most. The payments service asks the bank for it
-- (UPI AutoPay tells the payer a day before it takes the money, so it is not instant).
create or replace function private.autopay_due() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer; top numeric := (select max_wallet from public.settings);
begin
  insert into public.payments (user_id, purpose, amount, method)
  select m.user_id, 'topup', m.topup_amount, 'autopay'
    from public.mandates m
   where m.status = 'active' and private.wallet_spendable(m.user_id) < m.below_amount
     and private.wallet_balance(m.user_id) + m.topup_amount <= top
     and not exists (select 1 from public.payments p where p.user_id = m.user_id and p.method = 'autopay'
                       and (p.status = 'created' or p.created_at > now() - interval '20 hours'));
  get diagnostics n = row_count;
  return n;
end $$;

do $outer$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('charge-autopay', '15 * * * *', $$select private.autopay_due()$$);
  end if;
end
$outer$;

-- The wallet as the app reads it, with the AutoPay choice.
drop view if exists public.my_wallet;
drop function if exists private.view_my_wallet();
create function private.view_my_wallet()
returns table (user_id uuid, balance numeric, held numeric, spendable numeric, autopay public.mandate_status, autopay_limit numeric,
               autopay_below numeric, autopay_topup numeric)
language sql stable security definer set search_path = '' as $$
  select auth.uid(), private.wallet_balance(auth.uid()), private.wallet_held(auth.uid()), private.wallet_spendable(auth.uid()),
         m.status, m.limit_amount, m.below_amount, m.topup_amount
    from (select 1) one
    left join lateral (select * from public.mandates where user_id = auth.uid() and status in ('pending', 'active', 'refused')
                        order by created_at desc limit 1) m on true
   where auth.uid() is not null
$$;
revoke all on function private.view_my_wallet() from public, anon;
grant execute on function private.view_my_wallet() to authenticated;
create view public.my_wallet with (security_invoker = true, security_barrier = true) as
  select user_id, balance, held, spendable, autopay, autopay_limit, autopay_below, autopay_topup from private.view_my_wallet();
revoke all on public.my_wallet from public, anon;
grant select on public.my_wallet to authenticated;

-- ───────────── The live card on the phone: the price with GST ─────────────

create or replace function private.push_due(p_mark boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  msgs jsonb := '[]';
  ids uuid[] := '{}';
  n record;
  s record;
  info jsonb;
begin
  -- 1. new notifications; older than 15 minutes they are no news any more, and stay in the app's list only
  for n in
    select * from public.notifications
     where pushed_at is null and created_at > now() - interval '15 minutes'
     order by created_at limit 300 for update skip locked
  loop
    ids := ids || n.id;
    msgs := msgs || coalesce((
      select jsonb_agg(jsonb_build_object('to', t.token, 'title', n.title, 'body', n.body, 'sound', 'default', 'priority', 'high',
                                          'channelId', private.push_channel(n.kind), 'data', n.data || jsonb_build_object('notice', n.id, 'kind', n.kind)))
        from public.push_tokens t where t.user_id = n.user_id and t.platform in ('ios', 'android')), '[]');
  end loop;
  if p_mark and cardinality(ids) > 0 then update public.notifications set pushed_at = now() where id = any (ids); end if;

  -- 2. the live card of each running charge, and its end
  for s in
    select se.id, se.user_id, se.status, se.kwh, se.power_kw, se.prepaid, se.price_per_kwh, se.gst_rate, se.pay_method, se.target_kwh, se.connection_lost,
           si.name as site, nullif(trim(coalesce(v.brand, '') || ' ' || coalesce(v.model, '')), '') as car, pl.session_id is not null as known, pl.status as was_status, pl.kwh as was_kwh, pl.lost as was_lost
      from public.sessions se
      join public.chargers ch on ch.id = se.charger_id
      join public.sites si on si.id = ch.site_id
      left join public.vehicles v on v.id = se.vehicle_id
      left join private.push_live pl on pl.session_id = se.id
     where se.user_id is not null and (se.status in ('pending', 'starting', 'charging', 'stopping') or pl.session_id is not null)
  loop
    if s.status in ('finished', 'failed') then
      info := jsonb_build_object('session', s.id, 'end', true);
      if p_mark then delete from private.push_live where session_id = s.id; end if;
    elsif s.known and s.was_status = s.status and s.was_kwh = s.kwh and s.was_lost = s.connection_lost then
      continue;
    else
      info := jsonb_build_object(
        'session', s.id, 'site', s.site, 'car', s.car, 'kwh', s.kwh, 'price', s.price_per_kwh, 'gst', s.gst_rate, 'paid', s.prepaid, 'free', s.pay_method = 'free',
        'target', coalesce(s.target_kwh, case when s.prepaid > 0 and s.price_per_kwh > 0 then round(s.prepaid / (s.price_per_kwh * (1 + coalesce(s.gst_rate, 0) / 100)), 3) end),
        'kw', s.power_kw, 'lost', s.connection_lost, 'starting', s.status in ('pending', 'starting'));
      if p_mark then
        insert into private.push_live (session_id, status, kwh, lost) values (s.id, s.status, s.kwh, s.connection_lost)
        on conflict (session_id) do update set status = excluded.status, kwh = excluded.kwh, lost = excluded.lost, sent_at = now();
      end if;
    end if;
    -- silent (no title): the app's task redraws the card. Out of date after a minute; the end is kept longer
    msgs := msgs || coalesce((
      select jsonb_agg(jsonb_build_object('to', t.token, 'priority', 'high', 'ttl', case when info ? 'end' then 3600 else 60 end,
                                          'data', jsonb_build_object('live', info)))
        from public.push_tokens t where t.user_id = s.user_id and t.platform = 'android'), '[]');
  end loop;
  return msgs;
end $$;

-- ───────────── 5. A car left plugged in ─────────────

-- since when a connector has had its status, and how far its reminders have gone (0 none, 1 driver told, 2 site's team told)
alter table public.connectors add column if not exists status_since timestamptz not null default now();
alter table public.connectors add column if not exists idle_told smallint not null default 0;
grant select (status_since) on public.connectors to anon, authenticated;

create or replace function public.hub_status(p_ocpp_id text, p_connector smallint, p_status public.charger_status, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare ch public.chargers := private.charger_by_ocpp(p_ocpp_id); agg public.charger_status;
begin
  if ch.id is null then return; end if;
  if p_connector > 0 then
    update public.connectors set status = p_status, plugged = p_status in ('preparing', 'suspended', 'finishing'),
           status_since = case when status is distinct from p_status then now() else status_since end,
           idle_told = case when status is distinct from p_status then 0 else idle_told end
     where charger_id = ch.id and number = p_connector;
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
      select x, 'charger_down', ch.name || ' has a fault', coalesce(p_error, 'The charger reported a fault.'), jsonb_build_object('charger', ch.id)
        from private.site_team_ids(ch.site_id) x;
    end if;
  end if;
end $$;

-- The people a site's charger problems go to: its owners, and its managers and operators.
create or replace function private.site_team_ids(p_site uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select o.user_id from public.customer_owners o join public.sites s on s.customer_id = o.customer_id
   where s.id = p_site and o.active and o.user_id is not null
  union
  select m.user_id from public.site_members m where m.site_id = p_site and m.active and m.user_id is not null and m.role in ('manager', 'operator')
$$;
revoke all on function private.site_team_ids(uuid) from public, anon, authenticated;

-- Each minute: a car plugged in that does not charge, or that is done and still plugged in.
-- After 10 minutes its driver is told (when the app knows who it is), after 20 the site's team. Not for sample sites.
create or replace function private.idle_cars() returns integer
language plpgsql security definer set search_path = '' as $$
declare cn record; se record; driver uuid; done boolean; n integer := 0; mins integer;
begin
  for cn in
    select c.*, ch.name as charger, ch.site_id, si.name as site
      from public.connectors c join public.chargers ch on ch.id = c.charger_id join public.sites si on si.id = ch.site_id
     where c.status in ('preparing', 'suspended', 'finishing') and c.idle_told < 2
       and c.status_since < now() - interval '10 minutes' and ch.down is null
       and not private.is_sample_site(ch.site_id)
     for update of c skip locked
  loop
    select * into se from public.sessions
     where charger_id = cn.charger_id and connector_no = cn.number and status in ('pending', 'starting', 'charging', 'stopping')
     order by created_at desc limit 1;
    -- plugged in and a charge on its way: not idle
    if cn.status = 'preparing' and se.id is not null then continue; end if;
    -- charging, but the car stopped taking power (SuspendedEV), or the charge ended (Finishing): done
    done := cn.status in ('suspended', 'finishing');
    if cn.status = 'suspended' and se.id is null then done := true; end if;
    driver := coalesce(se.user_id,
      (select s2.user_id from public.sessions s2 where s2.charger_id = cn.charger_id and s2.connector_no = cn.number
          and coalesce(s2.ended_at, s2.created_at) > cn.status_since - interval '15 minutes' order by s2.created_at desc limit 1),
      (select b.user_id from public.bookings b where b.charger_id = cn.charger_id and b.connector_no = cn.number
          and b.status in ('booked', 'started') and b.starts_at <= now() + interval '10 minutes' and b.ends_at > now() order by b.starts_at limit 1));
    mins := floor(extract(epoch from now() - cn.status_since) / 60);
    if cn.idle_told = 0 then
      if done then
        perform private.notify(driver, 'car_idle', 'Charging is done: please unplug',
          'Your car is still plugged in at ' || cn.charger || ', ' || cn.site || '. Others are waiting to charge.',
          jsonb_build_object('charger', cn.charger_id, 'session', se.id));
      else
        perform private.notify(driver, 'car_idle', 'Your car is plugged in but not charging',
          'At ' || cn.charger || ', ' || cn.site || '. Open the app to start, or unplug so others can charge.',
          jsonb_build_object('charger', cn.charger_id));
      end if;
      update public.connectors set idle_told = 1 where id = cn.id;
      n := n + 1;
    elsif cn.status_since < now() - interval '20 minutes' then
      insert into public.notifications (user_id, kind, title, body, data)
      select x, 'car_idle_site',
             case when done then 'A car is still plugged in after charging' else 'A car is plugged in but not charging' end,
             cn.charger || ', ' || cn.site || ': ' || case when done then 'charging ended ' else 'plugged in ' end || mins || ' minutes ago'
               || case when done then ' and the car is still there.' else ' without a charge.' end,
             jsonb_build_object('charger', cn.charger_id)
        from private.site_team_ids(cn.site_id) x;
      update public.connectors set idle_told = 2 where id = cn.id;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function private.idle_cars() from public, anon, authenticated;

create or replace function private.push_channel(k public.notice_kind) returns text
language sql immutable set search_path = '' as $$
  select case when k in ('charge_started', 'charge_finished', 'charge_stopped', 'car_idle') then 'charging'
              when k in ('booking_reminder', 'booking_missed') then 'bookings'
              when k in ('payment', 'refund', 'payout') then 'money'
              else 'general' end
$$;

do $outer$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('charge-idle', '* * * * *', $$select private.idle_cars()$$);
  end if;
end
$outer$;
