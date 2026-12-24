-- Three things from the 2026-12-24 test report.
-- 1. The site's owner or manager writes what drivers should know: the notice, the way in, up to 5 amenities and the opening hours.
--    WayTara does not know the site, so these are no longer staff-only.
-- 2. Peak and off-peak prices: a charger can have price bands (days and hours with their own ₹/kWh before GST). The band of
--    the moment the charge starts sets its price; the charger's usual price applies outside the bands.
-- 3. Receipt numbers in a series, as a GST invoice needs: <seller code>/<financial year>/<number>, e.g. WTO/26-27/000042,
--    one series per seller (the site's customer) per financial year (April to March), at most 16 characters. A number is
--    given only when a charge is settled with energy in it, so the series has no gaps. Test-mode charges get their own
--    series, <code>/TEST/<number>, as they are not sales.

begin;

-- ───────────── 1. Site details by the owner or manager ─────────────

create or replace function private.save_site_info(p_site uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_fac public.facility[]; v_notice text; v_note text;
begin
  if not exists (select 1 from public.sites where id = p_site) then perform private.fail('This site was not given to you.'); end if;
  if not private.can(p_site, 'price') then perform private.fail('Only the owner or manager changes the site''s details.'); end if;
  v_notice := nullif(btrim(p ->> 'update_text'), '');
  v_note := nullif(btrim(p ->> 'note'), '');
  if char_length(v_notice) > 140 then perform private.fail('Keep the notice to 140 letters.'); end if;
  if char_length(v_note) > 200 then perform private.fail('Keep the way in to 200 letters.'); end if;
  if p ? 'facilities' then
    begin
      v_fac := array(select distinct x::public.facility from jsonb_array_elements_text(coalesce(p -> 'facilities', '[]'::jsonb)) x);
    exception when invalid_text_representation then
      perform private.fail('One of the amenities is not known.');
    end;
    if cardinality(v_fac) > 5 then perform private.fail('Choose up to 5 amenities.'); end if;
  end if;
  if p ?| array['open_from', 'open_to'] and ((p ->> 'open_from') is null) <> ((p ->> 'open_to') is null) then
    perform private.fail('Give both the opening and the closing time.');
  end if;
  if p ?| array['weekend_from', 'weekend_to'] and ((p ->> 'weekend_from') is null) <> ((p ->> 'weekend_to') is null) then
    perform private.fail('Give both the weekend opening and closing time.');
  end if;
  if exists (select 1 from unnest(array[p ->> 'open_from', p ->> 'open_to', p ->> 'weekend_from', p ->> 'weekend_to']) t
              where t is not null and (t !~ '^\d+$' or t::integer > 1440)) then
    perform private.fail('Check the opening hours.');
  end if;
  update public.sites set
    update_text = case when p ? 'update_text' then v_notice else update_text end,
    note = case when p ? 'note' then v_note else note end,
    facilities = case when p ? 'facilities' then v_fac else facilities end,
    open_from = case when p ? 'open_from' then (p ->> 'open_from')::smallint else open_from end,
    open_to = case when p ? 'open_to' then (p ->> 'open_to')::smallint else open_to end,
    weekend_from = case when p ? 'weekend_from' then (p ->> 'weekend_from')::smallint else weekend_from end,
    weekend_to = case when p ? 'weekend_to' then (p ->> 'weekend_to')::smallint else weekend_to end,
    updated_at = now()
  where id = p_site;
end $$;

create or replace function public.save_site_info(p_site uuid, p jsonb) returns void
language sql volatile set search_path = '' as $$ select private.save_site_info(p_site => p_site, p => p) $$;

-- ───────────── 2. Peak and off-peak prices ─────────────

create table public.price_bands (
  id uuid primary key default gen_random_uuid(),
  charger_id uuid not null references public.chargers (id) on delete cascade,
  days public.offer_days not null default 'all',
  -- minutes after midnight, in 15-minute steps; from > to runs past midnight (23:00 to 06:00)
  hours_from smallint not null check (hours_from between 0 and 1425 and hours_from % 15 = 0),
  hours_to smallint not null check (hours_to between 15 and 1440 and hours_to % 15 = 0),
  -- ₹ per kWh before GST, like the charger's usual price
  price_per_kwh numeric(8,2) not null check (price_per_kwh between 1 and 100),
  created_at timestamptz not null default now(),
  check (hours_from <> hours_to)
);
create index on public.price_bands (charger_id);
alter table public.price_bands enable row level security;
-- whoever may see the charger sees its prices (the charger's own row rules decide)
create policy "with the charger" on public.price_bands for select to anon, authenticated
  using (exists (select 1 from public.chargers c where c.id = price_bands.charger_id));
grant select on public.price_bands to anon, authenticated;

-- The price per kWh before GST at this moment: the band it falls in, else the charger's usual price.
create or replace function private.band_price(c uuid, usual numeric, tz text) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select b.price_per_kwh from public.price_bands b
     where b.charger_id = c
       and (b.days = 'all' or (b.days = 'weekdays') = (extract(isodow from now() at time zone tz) <= 5))
       and private.in_window(b.hours_from, b.hours_to, private.minute_now(tz))
     limit 1), usual)
$$;

-- All the bands of a charger at once (the app saves the list as a whole). Bands may not overlap.
create or replace function private.set_price_bands(p_charger uuid, p_bands jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare ch record; b jsonb; m integer; d text;
begin
  select * into ch from public.chargers where id = p_charger and retired_at is null;
  if ch.id is null or not private.sees_charger(p_charger) then perform private.fail('This charger was not given to you.'); end if;
  if not private.can(ch.site_id, 'price') then perform private.fail('Only the owner or manager changes prices.'); end if;
  if jsonb_typeof(coalesce(p_bands, '[]'::jsonb)) <> 'array' then perform private.fail('Check the prices.'); end if;
  if jsonb_array_length(coalesce(p_bands, '[]'::jsonb)) > 6 then perform private.fail('Up to 6 price times per charger.'); end if;
  delete from public.price_bands where charger_id = p_charger;
  for b in select * from jsonb_array_elements(coalesce(p_bands, '[]'::jsonb)) loop
    if (b ->> 'price_per_kwh')::numeric is null or (b ->> 'price_per_kwh')::numeric not between 1 and 100 then
      perform private.fail('Each price is between ₹1 and ₹100 per kWh.');
    end if;
    if (b ->> 'hours_from')::integer % 15 <> 0 or (b ->> 'hours_to')::integer % 15 <> 0 then perform private.fail('Use times in steps of 15 minutes.'); end if;
    if (b ->> 'hours_from')::integer = (b ->> 'hours_to')::integer then perform private.fail('A price time needs a start and an end.'); end if;
    insert into public.price_bands (charger_id, days, hours_from, hours_to, price_per_kwh)
    values (p_charger, coalesce(b ->> 'days', 'all')::public.offer_days, (b ->> 'hours_from')::smallint, (b ->> 'hours_to')::smallint,
            round((b ->> 'price_per_kwh')::numeric, 2));
  end loop;
  -- no minute of a weekday or a weekend day may fall in two bands
  foreach d in array array['weekday', 'weekend'] loop
    for m in select generate_series(0, 1425, 15) loop
      if (select count(*) from public.price_bands x
           where x.charger_id = p_charger and (x.days = 'all' or (x.days = 'weekdays') = (d = 'weekday'))
             and private.in_window(x.hours_from, x.hours_to, m)) > 1 then
        perform private.fail('Two price times overlap. Change one of them.');
      end if;
    end loop;
  end loop;
end $$;

create or replace function public.set_price_bands(p_charger uuid, p_bands jsonb) returns void
language sql volatile set search_path = '' as $$ select private.set_price_bands(p_charger => p_charger, p_bands => p_bands) $$;

-- the quote (and so the start of a charge) uses the band of the moment
CREATE OR REPLACE FUNCTION private.quote(c uuid, u uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- peak and off-peak: the price band of this moment, else the usual price
  list := private.band_price(c, ch.price_per_kwh, tz); price := list;

  select * into e from public.access_entries
   where id = (select x.id from public.access_entries x
                where x.site_id = ch.site_id and x.removed_at is null and (x.valid_until is null or x.valid_until > now())
                  and x.phone = any (phones)
                  and (x.all_chargers and (x.unit_id is null or exists (select 1 from public.unit_chargers uc where uc.unit_id = x.unit_id and uc.charger_id = c))
                       or exists (select 1 from public.access_entry_chargers y where y.entry_id = x.id and y.charger_id = c))
                order by (x.phone = me_phone) desc limit 1);

  if not ch.is_public or s.listing <> 'public' then
    -- the site's own team (owner, manager, operator ...) charges here too, at the site's price, without being on the list
    if e.id is null and private.site_role(s.id) is null then return jsonb_build_object('can_charge', false, 'why_not', 'Only registered numbers charge here.'); end if;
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
end $function$;

-- ───────────── 3. Receipt numbers in a series ─────────────

-- The seller's short code on its receipts: 3 letters or digits, unique (WTO for WayTara Office).
alter table public.customers add column receipt_code text unique check (receipt_code ~ '^[A-Z0-9]{3}$');

create table private.receipt_series (
  customer_id uuid not null references public.customers (id) on delete cascade,
  -- '26-27' for April 2026 to March 2027; 'TEST' for test-mode charges
  year text not null,
  last integer not null default 0,
  primary key (customer_id, year)
);

-- The financial year of a moment, in India: '26-27' from 1 April 2026 to 31 March 2027.
create or replace function private.fy_of(t timestamptz) returns text
language sql immutable set search_path = '' as $$
  select to_char(y % 100, 'FM00') || '-' || to_char((y + 1) % 100, 'FM00')
    from (select extract(year from t at time zone 'Asia/Kolkata')::integer
                 - case when extract(month from t at time zone 'Asia/Kolkata') < 4 then 1 else 0 end y) x
$$;

-- The customer's code, made once from its name when it has none: the first letters of its words (Lakeview Mall: LML,
-- WayTara Office: WTO), then other letters or digits until one is free.
create or replace function private.receipt_code(cust uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v text; n text; w text[]; i integer := 0; ch constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  select receipt_code, name into v, n from public.customers where id = cust for update;
  if v is not null then return v; end if;
  w := array(select x from regexp_split_to_table(upper(regexp_replace(coalesce(n, ''), '[^A-Za-z0-9 ]', '', 'g')), '\s+') x where x <> '');
  if w[1] = 'WAYTARA' then
    v := 'WT' || coalesce(left(w[2], 1), 'X');
  else
    v := left(array_to_string(array(select left(x, 1) from unnest(w) x), '') || array_to_string(w, '') || 'XXX', 3);
  end if;
  while exists (select 1 from public.customers where receipt_code = v) loop
    i := i + 1;
    if i > 500 then perform private.fail('No free receipt code.'); end if;
    v := case when i <= 32 then left(v, 2) || substr(ch, i, 1)
              else left(v, 1) || substr(ch, 1 + floor(random() * 32)::integer, 1) || substr(ch, 1 + floor(random() * 32)::integer, 1) end;
  end loop;
  update public.customers set receipt_code = v where id = cust;
  return v;
end $$;

-- The next number of a seller's series; in the same transaction as the charge, so a rolled-back charge leaves no gap.
create or replace function private.next_receipt(cust uuid, yr text) returns text
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into private.receipt_series (customer_id, year, last) values (cust, yr, 1)
  on conflict (customer_id, year) do update set last = private.receipt_series.last + 1
  returning last into n;
  return private.receipt_code(cust) || '/' || yr || '/' || to_char(n, 'FM000000');
end $$;

-- When a charge is settled with energy in it, it gets the next receipt number of its seller.
create or replace function private.number_receipt() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cust uuid; old_no text := new.receipt_no;
begin
  if new.settled_at is null or old.settled_at is not null or coalesce(new.kwh, 0) <= 0 or new.receipt_no like '%/%' then return new; end if;
  select s.customer_id into cust from public.chargers c join public.sites s on s.id = c.site_id where c.id = new.charger_id;
  if cust is null then return new; end if;
  new.receipt_no := private.next_receipt(cust, case when new.is_test then 'TEST' else private.fy_of(coalesce(new.ended_at, now())) end);
  -- a wallet line already written with the first, random number
  update public.wallet_entries set note = replace(note, old_no, new.receipt_no) where session_id = new.id and note like '%' || old_no || '%';
  return new;
end $$;
create trigger number_receipt before update of settled_at on public.sessions for each row execute function private.number_receipt();

-- Wallet lines written while settling still carry the random number they read before it was replaced: they take the real one.
create or replace function private.wallet_receipt() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  if new.session_id is null or new.note is null then return new; end if;
  select receipt_no into v from public.sessions where id = new.session_id;
  if v like '%/%' then new.note := regexp_replace(new.note, '\m[0-9A-F]{8}\M', v); end if;
  return new;
end $$;
create trigger wallet_receipt before insert on public.wallet_entries for each row execute function private.wallet_receipt();

-- Charges settled before today get their numbers too, in the order they ended.
do $$
declare r record; v text;
begin
  for r in select se.id, se.receipt_no, se.is_test, se.ended_at, s.customer_id
             from public.sessions se join public.chargers c on c.id = se.charger_id join public.sites s on s.id = c.site_id
            where se.settled_at is not null and se.kwh > 0 and se.receipt_no not like '%/%'
            order by coalesce(se.ended_at, se.settled_at), se.id loop
    v := private.next_receipt(r.customer_id, case when r.is_test then 'TEST' else private.fy_of(coalesce(r.ended_at, now())) end);
    update public.sessions set receipt_no = v where id = r.id;
    update public.wallet_entries set note = replace(note, r.receipt_no, v) where session_id = r.id and note like '%' || r.receipt_no || '%';
  end loop;
end $$;

-- ───────────── Rights ─────────────

revoke all on function private.save_site_info(uuid, jsonb), private.set_price_bands(uuid, jsonb) from public, anon;
grant execute on function private.save_site_info(uuid, jsonb), private.set_price_bands(uuid, jsonb) to authenticated;
revoke all on function public.save_site_info(uuid, jsonb), public.set_price_bands(uuid, jsonb) from public, anon;
grant execute on function public.save_site_info(uuid, jsonb), public.set_price_bands(uuid, jsonb) to authenticated;
revoke all on function private.band_price(uuid, numeric, text), private.receipt_code(uuid), private.next_receipt(uuid, text),
  private.number_receipt(), private.wallet_receipt(), private.fy_of(timestamptz) from public, anon, authenticated;
grant execute on function private.band_price(uuid, numeric, text), private.fy_of(timestamptz) to authenticated, service_role;

commit;
