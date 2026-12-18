-- WayTara Charge: what people do. Every function checks who is asking before it changes anything.
-- Errors are plain sentences (code P0001) that the app shows as they are.

create or replace function private.fail(msg text) returns void
language plpgsql volatile set search_path = '' as $$ begin raise exception '%', msg using errcode = 'P0001'; end $$;

-- +91 and ten digits, from what was typed ("98400 12345", "+91 98400 12345", "098400 12345").
create or replace function private.norm_phone(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare d text := regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g');
begin
  if length(d) = 12 and left(d, 2) = '91' then d := right(d, 10);
  elsif length(d) = 11 and left(d, 1) = '0' then d := right(d, 10); end if;
  if d !~ '^[6-9][0-9]{9}$' then perform private.fail('A 10-digit Indian mobile number.'); end if;
  return '+91' || d;
end $$;

create or replace function private.site_of_charger(c uuid) returns uuid
language sql stable security definer set search_path = '' as $$ select site_id from public.chargers where id = c $$;

-- Start of today and of this month in the site's time.
create or replace function private.day_start(tz text default 'Asia/Kolkata') returns timestamptz
language sql stable set search_path = '' as $$ select date_trunc('day', now() at time zone tz) at time zone tz $$;
create or replace function private.month_start(tz text default 'Asia/Kolkata') returns timestamptz
language sql stable set search_path = '' as $$ select date_trunc('month', now() at time zone tz) at time zone tz $$;

-- kWh charged under a list entry since a moment.
create or replace function private.entry_used(e uuid, since timestamptz) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(kwh), 0) from public.sessions
   where access_entry_id = e and coalesce(started_at, created_at) >= since and status in ('charging', 'stopping', 'finished')
$$;

create or replace function private.notify(uid uuid, k public.notice_kind, t text, b text, d jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, title, body, data) select uid, k, t, b, d where uid is not null
$$;

-- ═════════════ WayTara staff ═════════════

create or replace function public.staff_save_customer(
  p_id uuid, p_name text, p_legal_name text default null, p_gstin text default null, p_billing_address text default null,
  p_email text default null, p_phone text default null, p_status public.customer_status default 'onboarding', p_cloud_customer_id uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not private.is_admin() then perform private.fail('Only WayTara admin sets up customers.'); end if;
  if p_id is null then
    insert into public.customers (name, legal_name, gstin, billing_address, email, phone, status, cloud_customer_id, created_by)
    values (trim(p_name), p_legal_name, upper(nullif(trim(p_gstin), '')), p_billing_address, p_email,
            case when p_phone is null then null else private.norm_phone(p_phone) end, p_status, p_cloud_customer_id, auth.uid())
    returning id into v;
  else
    update public.customers set name = trim(p_name), legal_name = p_legal_name, gstin = upper(nullif(trim(p_gstin), '')),
           billing_address = p_billing_address, email = p_email,
           phone = case when p_phone is null then null else private.norm_phone(p_phone) end,
           status = p_status, cloud_customer_id = coalesce(p_cloud_customer_id, cloud_customer_id)
     where id = p_id returning id into v;
    if v is null then perform private.fail('No such customer.'); end if;
  end if;
  return v;
end $$;

-- The owner role: WayTara admin only.
create or replace function public.staff_set_owner(p_customer uuid, p_phone text, p_name text, p_active boolean default true)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid; ph text := private.norm_phone(p_phone); uid uuid;
begin
  if not private.is_admin() then perform private.fail('Only WayTara admin gives the owner role.'); end if;
  if not exists (select 1 from public.customers where id = p_customer) then perform private.fail('No such customer.'); end if;
  insert into public.customer_owners (customer_id, phone, name, active, created_by)
  values (p_customer, ph, trim(p_name), p_active, auth.uid())
  on conflict (customer_id, phone) do update set name = excluded.name, active = excluded.active
  returning id, user_id into v, uid;
  if p_active then
    perform private.notify(uid, 'team_added', 'You manage your chargers here',
      'WayTara made you the owner. Switch to management in the app.', jsonb_build_object('customer', p_customer));
  end if;
  return v;
end $$;

create or replace function public.staff_save_site(
  p_id uuid, p_customer uuid, p_name text, p_kind public.site_kind, p_address text, p_area text, p_lat double precision, p_lng double precision,
  p_city text default 'Chennai', p_pincode text default null, p_seller_name text default null, p_seller_gstin text default null,
  p_gst_rate numeric default 18, p_test_mode boolean default true
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not private.is_admin() then perform private.fail('Only WayTara admin sets up sites.'); end if;
  if p_id is null then
    insert into public.sites (customer_id, name, kind, address, area, city, pincode, lat, lng, seller_name, seller_gstin, gst_rate, test_mode)
    values (p_customer, trim(p_name), p_kind, p_address, p_area, p_city, p_pincode, p_lat, p_lng, p_seller_name, p_seller_gstin, p_gst_rate, p_test_mode)
    returning id into v;
  else
    update public.sites set name = trim(p_name), kind = p_kind, address = p_address, area = p_area, city = p_city, pincode = p_pincode,
           lat = p_lat, lng = p_lng, seller_name = p_seller_name, seller_gstin = p_seller_gstin, gst_rate = p_gst_rate, test_mode = p_test_mode
     where id = p_id returning id into v;
    if v is null then perform private.fail('No such site.'); end if;
  end if;
  return v;
end $$;

-- Drivers find a site on the map only after WayTara has checked its papers.
create or replace function public.staff_set_listing(p_site uuid, p_listing public.listing) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then perform private.fail('Only WayTara admin puts a site on the map.'); end if;
  update public.sites set listing = p_listing where id = p_site;
end $$;

-- p_connectors: [{"number": 1, "type": "ccs2", "max_kw": 60}, ...]
create or replace function public.staff_save_charger(
  p_id uuid, p_site uuid, p_code text, p_name text, p_ocpp_id text, p_current public.current_type, p_power_kw numeric,
  p_connectors jsonb, p_make text default null, p_model text default null, p_serial text default null,
  p_mount public.mount_type default null, p_price numeric default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid; c jsonb;
begin
  if private.staff_role() not in ('admin', 'engineer') or private.staff_role() is null then
    perform private.fail('Only WayTara admin or engineers set up chargers.');
  end if;
  if jsonb_typeof(p_connectors) <> 'array' or jsonb_array_length(p_connectors) = 0 then perform private.fail('Give the charger at least one connector.'); end if;
  if p_id is null then
    insert into public.chargers (site_id, code, name, ocpp_id, current, power_kw, make, model, serial_no, mount, price_per_kwh)
    values (p_site, p_code, trim(p_name), p_ocpp_id, p_current, p_power_kw, p_make, p_model, p_serial, p_mount, p_price)
    returning id into v;
  else
    update public.chargers set code = p_code, name = trim(p_name), ocpp_id = p_ocpp_id, current = p_current, power_kw = p_power_kw,
           make = p_make, model = p_model, serial_no = p_serial, mount = p_mount, price_per_kwh = coalesce(p_price, price_per_kwh)
     where id = p_id and site_id = p_site returning id into v;
    if v is null then perform private.fail('No such charger at this site.'); end if;
  end if;
  for c in select * from jsonb_array_elements(p_connectors) loop
    insert into public.connectors (charger_id, number, type, max_kw)
    values (v, (c ->> 'number')::smallint, (c ->> 'type')::public.connector_type, (c ->> 'max_kw')::numeric)
    on conflict (charger_id, number) do update set type = excluded.type, max_kw = excluded.max_kw;
  end loop;
  delete from public.connectors where charger_id = v
     and number not in (select (x ->> 'number')::smallint from jsonb_array_elements(p_connectors) x);
  return v;
end $$;

-- The password the charger uses with the hub. Shown once to the installer, stored only as a hash.
create or replace function public.staff_set_charger_secret(p_charger uuid, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.staff_role() not in ('admin', 'engineer') or private.staff_role() is null then perform private.fail('Only WayTara staff set this.'); end if;
  if length(p_password) < 16 then perform private.fail('Use at least 16 characters.'); end if;
  insert into private.charger_secrets (charger_id, password_hash) values (p_charger, extensions.crypt(p_password, extensions.gen_salt('bf')))
  on conflict (charger_id) do update set password_hash = excluded.password_hash, created_at = now();
end $$;

create or replace function public.staff_retire_charger(p_charger uuid, p_retire boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then perform private.fail('Only WayTara admin retires a charger.'); end if;
  update public.chargers set retired_at = case when p_retire then now() end, is_public = is_public and not p_retire where id = p_charger;
end $$;

create or replace function public.staff_save_staff(p_phone text, p_name text, p_role public.staff_role, p_active boolean default true)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid; ph text := private.norm_phone(p_phone);
begin
  if not private.is_admin() then perform private.fail('Only WayTara admin adds staff.'); end if;
  if not p_active and ph = private.my_phone() then perform private.fail('You cannot switch yourself off.'); end if;
  insert into public.staff (phone, name, role, active) values (ph, trim(p_name), p_role, p_active)
  on conflict (phone) do update set name = excluded.name, role = excluded.role, active = excluded.active returning id into v;
  return v;
end $$;

create or replace function public.staff_update_settings(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then perform private.fail('Only WayTara admin changes these.'); end if;
  update public.settings set
    platform_fee_pct = coalesce((p ->> 'platform_fee_pct')::numeric, platform_fee_pct),
    gateway_fee_pct = coalesce((p ->> 'gateway_fee_pct')::numeric, gateway_fee_pct),
    booking_hold_min = coalesce((p ->> 'booking_hold_min')::smallint, booking_hold_min),
    booking_early_min = coalesce((p ->> 'booking_early_min')::smallint, booking_early_min),
    booking_days = coalesce((p ->> 'booking_days')::smallint, booking_days),
    sample_keep_days = coalesce((p ->> 'sample_keep_days')::smallint, sample_keep_days),
    offline_after_s = coalesce((p ->> 'offline_after_s')::smallint, offline_after_s),
    min_topup = coalesce((p ->> 'min_topup')::numeric, min_topup),
    max_wallet = coalesce((p ->> 'max_wallet')::numeric, max_wallet);
end $$;

create or replace function public.staff_hide_review(p_review uuid, p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() then perform private.fail('Only WayTara staff hide a rating.'); end if;
  update public.reviews set hidden = p_hidden where id = p_review;
end $$;

-- ═════════════ The owner's team ═════════════

-- Given by the owner (or WayTara admin). p_chargers: null = every charger of the site (not for unit admins: they get their unit's).
create or replace function public.save_team_member(
  p_site uuid, p_id uuid, p_phone text, p_name text, p_role public.member_role, p_unit uuid default null,
  p_chargers uuid[] default null, p_active boolean default true
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid; ph text := private.norm_phone(p_phone); uid uuid; fresh boolean := p_id is null;
begin
  if not private.can(p_site, 'team') then perform private.fail('Only the owner gives access to the team.'); end if;
  if p_role = 'owner' then perform private.fail('WayTara admin sets owners.'); end if;
  if p_role = 'unit_admin' and p_unit is null then perform private.fail('Choose the store, flat or room they look after.'); end if;
  if p_role <> 'unit_admin' then p_unit := null; end if;
  if exists (select 1 from public.customer_owners o join public.sites s on s.customer_id = o.customer_id
              where s.id = p_site and o.phone = ph and o.active) then
    perform private.fail('That number is an owner already.');
  end if;
  if p_id is null then
    if exists (select 1 from public.site_members where site_id = p_site and phone = ph) then
      perform private.fail('That number is in the team already.');
    end if;
    insert into public.site_members (site_id, phone, name, role, unit_id, all_chargers, active, created_by)
    values (p_site, ph, trim(p_name), p_role, p_unit, p_role = 'unit_admin' or p_chargers is null, p_active, auth.uid())
    returning id, user_id into v, uid;
  else
    update public.site_members set phone = ph, name = trim(p_name), role = p_role, unit_id = p_unit,
           all_chargers = p_role = 'unit_admin' or p_chargers is null, active = p_active
     where id = p_id and site_id = p_site returning id, user_id into v, uid;
    if v is null then perform private.fail('No such team member.'); end if;
  end if;
  delete from public.site_member_chargers where member_id = v;
  if p_role <> 'unit_admin' and p_chargers is not null then
    if cardinality(p_chargers) = 0 then perform private.fail('Give them at least one charger.'); end if;
    insert into public.site_member_chargers (member_id, charger_id) select v, unnest(p_chargers);
  end if;
  if fresh and p_active then
    perform private.notify(uid, 'team_added', 'You have been added to a team',
      (select name from public.sites where id = p_site) || ' added you. Switch to management in the app.', jsonb_build_object('site', p_site));
  end if;
  return v;
end $$;

create or replace function public.remove_team_member(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := (select site_id from public.site_members where id = p_id);
begin
  if s is null or not private.can(s, 'team') then perform private.fail('Only the owner changes the team.'); end if;
  delete from public.site_members where id = p_id;
end $$;

-- A store, flat or room with its chargers and monthly cap. Its admin can only be given by the owner.
create or replace function public.save_unit(
  p_site uuid, p_id uuid, p_kind public.unit_kind, p_name text, p_chargers uuid[], p_cap numeric default null,
  p_admin_phone text default null, p_admin_name text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not private.can(p_site, 'units') then perform private.fail('Only the owner or manager changes stores and flats.'); end if;
  if p_chargers is null or cardinality(p_chargers) = 0 then perform private.fail('Give it at least one charger.'); end if;
  if p_id is null then
    insert into public.units (site_id, kind, name, monthly_cap_kwh) values (p_site, p_kind, trim(p_name), p_cap) returning id into v;
  else
    update public.units set kind = p_kind, name = trim(p_name), monthly_cap_kwh = p_cap, active = true
     where id = p_id and site_id = p_site returning id into v;
    if v is null then perform private.fail('No such store or flat.'); end if;
  end if;
  delete from public.unit_chargers where unit_id = v and charger_id <> all (p_chargers);
  insert into public.unit_chargers (unit_id, charger_id) select v, unnest(p_chargers) on conflict do nothing;
  if p_admin_phone is not null then
    if not private.can(p_site, 'team') then perform private.fail('Only the owner gives a store or flat its admin.'); end if;
    update public.site_members set active = false where unit_id = v and phone <> private.norm_phone(p_admin_phone);
    perform public.save_team_member(p_site, (select id from public.site_members where site_id = p_site and phone = private.norm_phone(p_admin_phone)),
                                    p_admin_phone, coalesce(p_admin_name, p_name), 'unit_admin', v, null, true);
  end if;
  return v;
end $$;

-- Removing a unit keeps its history: it is switched off, its admin loses access and its people are paused.
create or replace function public.remove_unit(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := (select site_id from public.units where id = p_id);
begin
  if s is null or not private.can(s, 'units') then perform private.fail('Only the owner or manager removes a store or flat.'); end if;
  update public.units set active = false where id = p_id;
  update public.site_members set active = false where unit_id = p_id;
  update public.access_entries set paused = true where unit_id = p_id and removed_at is null;
  update public.offers set active = false where unit_id = p_id;
  delete from public.unit_chargers where unit_id = p_id;
end $$;

-- ═════════════ Who may charge ═════════════

-- p_chargers: null = every charger the person may be given (the unit's, for a unit's person). p_valid_until null: no end.
create or replace function public.save_access_entry(
  p_site uuid, p_id uuid, p_phone text, p_name text, p_kind public.person_kind, p_unit uuid default null, p_chargers uuid[] default null,
  p_price_rule public.price_rule default 'free', p_price_value numeric default null, p_day_kwh numeric default null, p_month_kwh numeric default null,
  p_hours_from smallint default null, p_hours_to smallint default null, p_valid_until timestamptz default null,
  p_after_limit public.after_limit default 'charger_price', p_paused boolean default false
) returns uuid language plpgsql security definer set search_path = '' as $$
declare st record; v uuid; cur record; ph text := private.norm_phone(p_phone); pool uuid[]; mine uuid[]; uid uuid;
begin
  if not private.can(p_site, 'people') then perform private.fail('You cannot change who may charge here.'); end if;
  select * into st from private.seat(p_site);
  if st.role = 'unit_admin' then p_unit := st.unit_id; end if;
  if p_id is not null then
    select * into cur from public.access_entries where id = p_id and site_id = p_site and removed_at is null;
    if cur.id is null or not private.sees_entry(p_id) then perform private.fail('Not one of yours.'); end if;
  end if;
  if p_unit is not null and not exists (select 1 from public.units where id = p_unit and site_id = p_site and active) then
    perform private.fail('No such store or flat.');
  end if;
  -- the chargers this person may be given: the editor's, and only the unit's for a unit's person
  mine := private.my_chargers(p_site);
  pool := array(select ch.id from public.chargers ch
                 where ch.site_id = p_site and ch.retired_at is null
                   and (mine is null or ch.id = any (mine))
                   and (p_unit is null or exists (select 1 from public.unit_chargers u where u.unit_id = p_unit and u.charger_id = ch.id)));
  if p_chargers is not null then
    if cardinality(p_chargers) = 0 then perform private.fail('Give them at least one charger.'); end if;
    if exists (select 1 from unnest(p_chargers) c where c <> all (pool)) then perform private.fail('That charger is not yours to give.'); end if;
  elsif mine is not null and st.role <> 'unit_admin' then
    p_chargers := pool;
  end if;
  if p_price_rule in ('free', 'usual') then p_price_value := null; end if;
  if p_valid_until is not null and p_valid_until <= now() then perform private.fail('The end date has passed.'); end if;
  if exists (select 1 from public.access_entries where site_id = p_site and phone = ph and removed_at is null and id is distinct from p_id) then
    perform private.fail('This number is on the list already.');
  end if;
  if p_id is null then
    insert into public.access_entries (site_id, unit_id, phone, name, kind, all_chargers, price_rule, price_value, day_kwh, month_kwh,
                                       hours_from, hours_to, valid_until, after_limit, paused, created_by)
    values (p_site, p_unit, ph, trim(p_name), p_kind, p_chargers is null, p_price_rule, p_price_value, p_day_kwh, p_month_kwh,
            p_hours_from, p_hours_to, p_valid_until, p_after_limit, p_paused, auth.uid())
    returning id, user_id into v, uid;
    perform private.notify(uid, 'access_given', 'You may charge at ' || (select name from public.sites where id = p_site),
      'Your number was added. The chargers are in the app.', jsonb_build_object('site', p_site));
  else
    update public.access_entries set unit_id = p_unit, phone = ph, name = trim(p_name), kind = p_kind, all_chargers = p_chargers is null,
           price_rule = p_price_rule, price_value = p_price_value, day_kwh = p_day_kwh, month_kwh = p_month_kwh,
           hours_from = p_hours_from, hours_to = p_hours_to, valid_until = p_valid_until, after_limit = p_after_limit, paused = p_paused
     where id = p_id returning id into v;
  end if;
  delete from public.access_entry_chargers where entry_id = v;
  if p_chargers is not null then insert into public.access_entry_chargers (entry_id, charger_id) select v, unnest(p_chargers); end if;
  return v;
end $$;

create or replace function public.remove_access_entry(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := (select site_id from public.access_entries where id = p_id and removed_at is null);
begin
  if s is null or not private.can(s, 'people') or not private.sees_entry(p_id) then perform private.fail('Not one of yours.'); end if;
  update public.access_entries set removed_at = now() where id = p_id;
  update public.access_requests set status = 'declined', answered_by = auth.uid(), answered_at = now() where entry_id = p_id and status = 'pending';
end $$;

-- A person whose limit is used asks for more.
create or replace function public.request_more(p_entry uuid, p_kwh numeric, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; e record;
begin
  select * into e from public.access_entries where id = p_entry and removed_at is null;
  if e is null or e.phone <> private.my_phone() then perform private.fail('This is not your number''s place.'); end if;
  if exists (select 1 from public.access_requests where entry_id = p_entry and status = 'pending') then
    perform private.fail('You have asked already. The site answers in the app.');
  end if;
  insert into public.access_requests (entry_id, kwh, note) values (p_entry, p_kwh, p_note) returning id into v;
  -- tell everyone at the site who may answer
  insert into public.notifications (user_id, kind, title, body, data)
  select x.uid, 'access_request', e.name || ' asks for ' || trim(to_char(p_kwh, 'FM999990.##')) || ' kWh more', 'Their limit is used.',
         jsonb_build_object('request', v, 'site', e.site_id)
    from (select o.user_id uid from public.customer_owners o join public.sites s on s.customer_id = o.customer_id
           where s.id = e.site_id and o.active and o.user_id is not null
          union
          select m.user_id from public.site_members m
           where m.site_id = e.site_id and m.active and m.user_id is not null
             and (m.role = 'manager' or (m.role = 'unit_admin' and m.unit_id = e.unit_id))) x;
  return v;
end $$;

create or replace function public.answer_request(p_request uuid, p_approve boolean, p_kwh numeric default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r record; e record;
begin
  select * into r from public.access_requests where id = p_request and status = 'pending';
  if r is null then perform private.fail('This was answered already.'); end if;
  select * into e from public.access_entries where id = r.entry_id;
  if not private.can(e.site_id, 'people') or not private.sees_entry(e.id) then perform private.fail('Not one of yours.'); end if;
  update public.access_requests set status = case when p_approve then 'approved'::public.request_status else 'declined' end,
         answered_by = auth.uid(), answered_at = now() where id = p_request;
  if p_approve then
    update public.access_entries set extra_kwh = extra_kwh + coalesce(p_kwh, r.kwh) where id = e.id;
  end if;
  perform private.notify(e.user_id, 'access_answer',
    case when p_approve then 'You got ' || trim(to_char(coalesce(p_kwh, r.kwh), 'FM999990.##')) || ' kWh more' else 'No more kWh this time' end,
    (select name from public.sites where id = e.site_id), jsonb_build_object('site', e.site_id));
end $$;

-- ═════════════ Offers ═════════════

create or replace function public.save_offer(
  p_site uuid, p_id uuid, p_title text, p_kind public.offer_kind, p_value numeric,
  p_audience public.offer_audience default 'everyone', p_audience_unit uuid default null, p_audience_kind public.person_kind default null,
  p_days public.offer_days default 'all', p_hours_from smallint default null, p_hours_to smallint default null,
  p_valid_until timestamptz default null, p_daily_cap numeric default null, p_active boolean default true
) returns uuid language plpgsql security definer set search_path = '' as $$
declare st record; v uuid; u uuid;
begin
  if not private.can(p_site, 'offers') then perform private.fail('You cannot make offers here.'); end if;
  select * into st from private.seat(p_site);
  if p_id is not null and not private.sees_offer(p_id) then perform private.fail('Not one of yours.'); end if;
  -- a unit's offer is for everyone on its own chargers, and its unit pays for it
  if st.role = 'unit_admin' then
    u := st.unit_id; p_audience := 'everyone'; p_audience_unit := null; p_audience_kind := null;
    if p_id is not null and (select unit_id from public.offers where id = p_id) is distinct from u then perform private.fail('Only the one who made this offer can change it.'); end if;
  else
    u := case when p_id is null then null else (select unit_id from public.offers where id = p_id) end;
  end if;
  if p_audience <> 'unit' then p_audience_unit := null; end if;
  if p_audience <> 'kind' then p_audience_kind := null; end if;
  if p_id is null then
    insert into public.offers (site_id, unit_id, title, kind, value, audience, audience_unit_id, audience_kind, days, hours_from, hours_to,
                               valid_until, daily_cap_kwh, active, created_by)
    values (p_site, u, trim(p_title), p_kind, p_value, p_audience, p_audience_unit, p_audience_kind, p_days, p_hours_from, p_hours_to,
            p_valid_until, p_daily_cap, p_active, auth.uid())
    returning id into v;
  else
    update public.offers set title = trim(p_title), kind = p_kind, value = p_value, audience = p_audience, audience_unit_id = p_audience_unit,
           audience_kind = p_audience_kind, days = p_days, hours_from = p_hours_from, hours_to = p_hours_to, valid_until = p_valid_until,
           daily_cap_kwh = p_daily_cap, active = p_active
     where id = p_id and site_id = p_site returning id into v;
  end if;
  return v;
end $$;

create or replace function public.remove_offer(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := (select site_id from public.offers where id = p_id);
begin
  if s is null or not private.can(s, 'offers') or not private.sees_offer(p_id) then perform private.fail('Not one of yours.'); end if;
  if private.site_role(s) = 'unit_admin' and (select unit_id from public.offers where id = p_id) is distinct from (select unit_id from private.seat(s)) then
    perform private.fail('Only the one who made this offer can change it.');
  end if;
  -- an offer that was used stays for the records, switched off
  if exists (select 1 from public.sessions where offer_id = p_id) then update public.offers set active = false where id = p_id;
  else delete from public.offers where id = p_id; end if;
end $$;

-- ═════════════ Chargers, as the site runs them ═════════════

-- p: any of price_per_kwh, booking_enabled, is_public, open_from, open_to (price right); down, down_note, back_text (operate right).
create or replace function public.set_charger(p_charger uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ch record; s record; review boolean := false;
begin
  select * into ch from public.chargers where id = p_charger and retired_at is null;
  if ch is null or not private.sees_charger(p_charger) then perform private.fail('This charger was not given to you.'); end if;
  if (p ?| array['price_per_kwh', 'booking_enabled', 'is_public', 'open_from', 'open_to']) and not private.can(ch.site_id, 'price') then
    perform private.fail('Only the owner or manager changes these.');
  end if;
  if (p ?| array['down', 'down_note', 'back_text']) and not private.can(ch.site_id, 'operate') then
    perform private.fail('You can see these, not change them.');
  end if;
  if p ? 'price_per_kwh' and (p ->> 'price_per_kwh')::numeric not between 1 and 100 then perform private.fail('Between ₹1 and ₹100 per kWh.'); end if;
  if (p ->> 'down') is not null and ch.status = 'charging' and not coalesce((p ->> 'end_charge')::boolean, false) then
    perform private.fail('A car is charging. Stop the charge first.');
  end if;
  update public.chargers set
    price_per_kwh = case when p ? 'price_per_kwh' then (p ->> 'price_per_kwh')::numeric else price_per_kwh end,
    booking_enabled = case when p ? 'booking_enabled' then (p ->> 'booking_enabled')::boolean else booking_enabled end,
    is_public = case when p ? 'is_public' then (p ->> 'is_public')::boolean else is_public end,
    open_from = case when p ? 'open_from' then (p ->> 'open_from')::smallint else open_from end,
    open_to = case when p ? 'open_to' then (p ->> 'open_to')::smallint else open_to end,
    down = case when p ? 'down' then (p ->> 'down')::public.down_reason else down end,
    down_note = case when p ? 'down_note' then p ->> 'down_note' else down_note end,
    back_text = case when p ? 'back_text' then p ->> 'back_text' else back_text end
  where id = p_charger;
  insert into public.charger_events (charger_id, kind, detail, by_user) values (p_charger, 'settings', p, auth.uid());
  -- going public: WayTara checks the site's papers first
  if coalesce((p ->> 'is_public')::boolean, false) then
    select * into s from public.sites where id = ch.site_id;
    if s.listing = 'private' then update public.sites set listing = 'pending_review' where id = s.id; review := true;
    elsif s.listing = 'pending_review' then review := true; end if;
  end if;
  return jsonb_build_object('pending_review', review);
end $$;

-- Hours the site keeps a charger for itself.
create or replace function public.hold_charger(p_charger uuid, p_starts timestamptz, p_minutes integer, p_connector smallint default 1)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not private.sees_charger(p_charger) or not private.can(private.site_of_charger(p_charger), 'operate') then
    perform private.fail('This charger was not given to you.');
  end if;
  begin
    insert into public.bookings (charger_id, connector_no, kind, starts_at, ends_at, created_by)
    values (p_charger, p_connector, 'site_hold', p_starts, p_starts + make_interval(mins => p_minutes), auth.uid()) returning id into v;
  exception when exclusion_violation then perform private.fail('Someone has booked that time.');
  end;
  return v;
end $$;

create or replace function public.reply_review(p_review uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := (select ch.site_id from public.reviews r join public.chargers ch on ch.id = r.charger_id where r.id = p_review);
begin
  if s is null or not private.can(s, 'price') then perform private.fail('Only the owner or manager answers ratings.'); end if;
  update public.reviews set reply = nullif(trim(p_text), ''), replied_by = auth.uid(), replied_at = now() where id = p_review;
end $$;

-- ═════════════ Drivers ═════════════

create or replace function public.register_push(p_token text, p_platform public.app_platform) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform private.fail('Sign in first.'); end if;
  insert into public.push_tokens (user_id, platform, token) values (auth.uid(), p_platform, p_token)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, last_used_at = now();
end $$;

create or replace function public.mark_read(p_ids uuid[] default null) returns void
language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids))
$$;

create or replace function public.add_review(p_session uuid, p_stars smallint, p_text text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s record; v uuid;
begin
  select * into s from public.sessions where id = p_session and user_id = auth.uid() and status = 'finished';
  if s is null then perform private.fail('Rate a charge of yours after it ends.'); end if;
  insert into public.reviews (session_id, charger_id, user_id, stars, text) values (p_session, s.charger_id, auth.uid(), p_stars, nullif(trim(p_text), ''))
  on conflict (session_id) do update set stars = excluded.stars, text = excluded.text returning id into v;
  return v;
end $$;

create or replace function public.report_problem(p_problem public.report_problem, p_text text, p_charger uuid default null, p_session uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if auth.uid() is null then perform private.fail('Sign in first.'); end if;
  if p_problem = 'other' and char_length(trim(coalesce(p_text, ''))) < 10 then perform private.fail('Tell us a little more.'); end if;
  if p_session is not null then
    select charger_id into p_charger from public.sessions where id = p_session and user_id = auth.uid();
    if p_charger is null then perform private.fail('That charge is not yours.'); end if;
  end if;
  insert into public.reports (user_id, charger_id, session_id, problem) values (auth.uid(), p_charger, p_session, p_problem) returning id into v;
  if nullif(trim(p_text), '') is not null then
    insert into public.report_messages (report_id, author, side, text) values (v, auth.uid(), 'driver', trim(p_text));
  end if;
  return v;
end $$;

-- A message on a report: from the driver who made it, the site (owner or manager), or WayTara staff.
create or replace function public.report_reply(p_report uuid, p_text text, p_close boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare r record; side text;
begin
  select * into r from public.reports where id = p_report;
  if r is null then perform private.fail('No such report.'); end if;
  side := case when private.is_staff() then 'waytara'
               when r.user_id = auth.uid() then 'driver'
               when private.can(private.site_of_charger(r.charger_id), 'price') then 'site' end;
  if side is null then perform private.fail('Not one of yours.'); end if;
  insert into public.report_messages (report_id, author, side, text) values (p_report, auth.uid(), side, trim(p_text));
  update public.reports set
    status = case when p_close then 'closed'::public.report_status when side = 'driver' then 'open' else 'answered' end,
    seen = side = 'driver', closed_at = case when p_close then now() end
  where id = p_report;
  if side <> 'driver' then
    perform private.notify(r.user_id, 'report_answer', 'Your report ' || r.no || ' was answered', left(trim(p_text), 120), jsonb_build_object('report', p_report));
  end if;
end $$;

-- ═════════════ What the management screens read ═════════════
-- These views do their own checks (they run with the owner's rights so they can show names), so each row is filtered here.

create or replace view public.site_people with (security_barrier) as
  select e.id, e.site_id, e.unit_id, e.name, e.kind,
         case when private.can(e.site_id, 'people') or private.is_staff() then e.phone else private.mask_phone(e.phone) end as phone,
         e.all_chargers,
         array(select x.charger_id from public.access_entry_chargers x where x.entry_id = e.id) as chargers,
         e.price_rule, e.price_value, e.day_kwh, e.month_kwh, e.extra_kwh, e.hours_from, e.hours_to, e.valid_until, e.after_limit, e.paused,
         private.entry_used(e.id, private.day_start(s.timezone)) as used_today,
         private.entry_used(e.id, private.month_start(s.timezone)) as used_month,
         (select r.kwh from public.access_requests r where r.entry_id = e.id and r.status = 'pending') as asks_kwh,
         (select r.id from public.access_requests r where r.entry_id = e.id and r.status = 'pending') as ask_id,
         e.user_id is not null as signed_up, e.created_at
    from public.access_entries e join public.sites s on s.id = e.site_id
   where e.removed_at is null and private.sees_entry(e.id);

create or replace view public.site_team with (security_barrier) as
  select o.id, s.id as site_id, o.name, o.phone, 'owner'::public.member_role as role, null::uuid as unit_id, true as all_chargers,
         '{}'::uuid[] as chargers, o.active, o.user_id is not null as signed_up
    from public.customer_owners o join public.sites s on s.customer_id = o.customer_id
   where private.can(s.id, 'team')
  union all
  select m.id, m.site_id, m.name, m.phone, m.role, m.unit_id, m.all_chargers,
         array(select x.charger_id from public.site_member_chargers x where x.member_id = m.id), m.active, m.user_id is not null
    from public.site_members m
   where private.can(m.site_id, 'team');

create or replace view public.site_bookings with (security_barrier) as
  select b.id, b.charger_id, ch.site_id, b.connector_no, b.kind, b.starts_at, b.ends_at, b.status,
         p.name as who, concat_ws(' ', v.brand, v.model) as car
    from public.bookings b join public.chargers ch on ch.id = b.charger_id
    left join public.profiles p on p.id = b.user_id
    left join public.vehicles v on v.id = b.vehicle_id
   where private.sees_charger(b.charger_id);

-- Charges as the site sees them. A unit admin sees only its own people's; money only with the money right (or the unit's own).
create or replace view public.site_sessions with (security_barrier) as
  select se.id, se.receipt_no, se.charger_id, ch.site_id, se.connector_no, se.status, se.source, se.pay_method,
         coalesce(e.name, p.name) as who,
         case when private.can(ch.site_id, 'people') or private.is_staff() then se.phone else private.mask_phone(se.phone) end as phone,
         concat_ws(' ', v.brand, v.model) as car, e.unit_id, se.access_entry_id,
         se.started_at, se.ended_at, se.kwh, se.power_kw, se.soc, se.stop_reason, se.started_by is not null as by_team,
         case when private.can(ch.site_id, 'money') or private.site_role(ch.site_id) = 'unit_admin' then se.cost end as cost,
         case when private.can(ch.site_id, 'money') or private.site_role(ch.site_id) = 'unit_admin' then se.offer_amount end as offer_amount,
         case when private.can(ch.site_id, 'money') then se.refund_amount end as refund_amount,
         se.is_test
    from public.sessions se join public.chargers ch on ch.id = se.charger_id
    left join public.access_entries e on e.id = se.access_entry_id
    left join public.profiles p on p.id = se.user_id
    left join public.vehicles v on v.id = se.vehicle_id
   where private.sees_charger(se.charger_id)
     and (private.site_role(ch.site_id) is distinct from 'unit_admin' or e.unit_id = (select unit_id from private.seat(ch.site_id)));

create or replace view public.charger_ratings with (security_barrier) as
  select r.charger_id, round(avg(r.stars), 1) as avg, count(*) as count,
         count(*) filter (where stars = 5) as s5, count(*) filter (where stars = 4) as s4, count(*) filter (where stars = 3) as s3,
         count(*) filter (where stars = 2) as s2, count(*) filter (where stars = 1) as s1
    from public.reviews r
   where not r.hidden and (private.driver_sees_charger(r.charger_id) or private.sees_charger(r.charger_id))
   group by r.charger_id;

grant select on public.site_people, public.site_team, public.site_bookings, public.site_sessions, public.charger_ratings to authenticated;

grant execute on function
  public.staff_save_customer(uuid, text, text, text, text, text, text, public.customer_status, uuid),
  public.staff_set_owner(uuid, text, text, boolean),
  public.staff_save_site(uuid, uuid, text, public.site_kind, text, text, double precision, double precision, text, text, text, text, numeric, boolean),
  public.staff_set_listing(uuid, public.listing),
  public.staff_save_charger(uuid, uuid, text, text, text, public.current_type, numeric, jsonb, text, text, text, public.mount_type, numeric),
  public.staff_set_charger_secret(uuid, text), public.staff_retire_charger(uuid, boolean),
  public.staff_save_staff(text, text, public.staff_role, boolean), public.staff_update_settings(jsonb), public.staff_hide_review(uuid, boolean),
  public.save_team_member(uuid, uuid, text, text, public.member_role, uuid, uuid[], boolean), public.remove_team_member(uuid),
  public.save_unit(uuid, uuid, public.unit_kind, text, uuid[], numeric, text, text), public.remove_unit(uuid),
  public.save_access_entry(uuid, uuid, text, text, public.person_kind, uuid, uuid[], public.price_rule, numeric, numeric, numeric, smallint, smallint, timestamptz, public.after_limit, boolean),
  public.remove_access_entry(uuid), public.request_more(uuid, numeric, text), public.answer_request(uuid, boolean, numeric),
  public.save_offer(uuid, uuid, text, public.offer_kind, numeric, public.offer_audience, uuid, public.person_kind, public.offer_days, smallint, smallint, timestamptz, numeric, boolean),
  public.remove_offer(uuid), public.set_charger(uuid, jsonb), public.hold_charger(uuid, timestamptz, integer, smallint),
  public.reply_review(uuid, text), public.register_push(text, public.app_platform), public.mark_read(uuid[]),
  public.add_review(uuid, smallint, text), public.report_problem(public.report_problem, text, uuid, uuid), public.report_reply(uuid, text, boolean)
to authenticated;
grant execute on function private.fail(text), private.norm_phone(text), private.site_of_charger(uuid), private.day_start(text), private.month_start(text),
  private.entry_used(uuid, timestamptz) to authenticated;
