-- WayTara Charge: sample data for testing. Everything here is made up and marked is_sample.
-- The same sites, people and numbers as the management design in the app (apps/mobile/src/data/manage.ts).
-- Remove it all with remove-sample.sql before real customers use the server; check-sample.sql proves nothing is left.
--
-- Sign in with these test numbers (Supabase test OTP numbers; the code is in the server's auth settings, never in this repo):
--   99999 00001  Test driver (on WayTara Office's list, has a wallet, a family member and cars)
--   99999 00010  Sanjay R: owner of Lakeview Mall, Marina Heights and Palm Court; viewer at WayTara Office
--   99999 00011  Kavya S: manager at Lakeview Mall          99999 00012  Ravi T: operator for three mall chargers
--   99999 00013  Deepa G: viewer at Lakeview Mall            99999 00030  Divya M: Brew Lane Café's admin (a store)
--   99999 00103  Naveen K: Flat 4B's admin at Marina Heights 99999 00090  WayTara admin (staff)
--   99999 00091  WayTara engineer                            99999 00092  WayTara support
--   Tamil Nadu network (75 sites in all 38 districts and on the highways):
--   99999 00411  Kavitha L: owner of WayTara Charge Network (Chennai, central and north TN)
--   99999 00406  Ganesh P: owner of Kovai EV Hub (west TN)    99999 00408  Suresh K: manager at Brookefields Mall only
--   99999 00407  Anitha S: owner of Southern Highway Chargers 99999 00409  Nisha V: operator for 2 chargers at Mattuthavani
--   99999 00410  Rohit M: owner of Sea Breeze Resort (one site)

begin;

-- the 3 empty accounts made on 2026-12-24 before this seed: the seed makes them again with their roles
delete from public.customer_owners where phone = '+919999900300';
delete from public.staff where phone = '+919999900090';
delete from auth.users where phone in ('919999900001', '919999900090', '919999900300');

create or replace function private.sample_id(k text) returns uuid
language sql immutable set search_path = '' as $$ select md5('waytara-sample:' || k)::uuid $$;

-- ───────────── People ─────────────
-- account = false: on a list but has not signed in yet

create temp table sample_people (k text primary key, phone text not null, name text not null, account boolean not null default true) on commit drop;
insert into sample_people (k, phone, name, account) values
  ('s-admin', '9999900090', 'WayTara admin', true), ('s-eng', '9999900091', 'WayTara engineer', true), ('s-support', '9999900092', 'WayTara support', true),
  ('sanjay', '9999900010', 'Sanjay R', true), ('wt-owner', '9999900300', 'WayTara Office admin', true),
  ('kavya', '9999900011', 'Kavya S', true), ('ravi', '9999900012', 'Ravi T', true), ('deepa', '9999900013', 'Deepa G', true),
  ('divya', '9999900030', 'Divya M', true), ('imran', '9999900040', 'Imran K', true), ('rekha', '9999900050', 'Rekha P', true),
  ('arvind', '9999900060', 'Arvind N', true), ('assoc', '9999900108', 'Residents'' association', true),
  ('ashok', '9999900101', 'Ashok V', true), ('gayathri', '9999900102', 'Gayathri S', true), ('naveen', '9999900103', 'Naveen K', true),
  ('shalini', '9999900104', 'Shalini R', false), ('frontdesk', '9999900200', 'Front desk', true), ('events', '9999900203', 'Events team', true),
  ('valet', '9999900206', 'Valet desk', true), ('arun', '9999900302', 'Arun', true), ('priya', '9999900303', 'Priya', true),
  ('meena', '9999900031', 'Meena R', true), ('joseph', '9999900032', 'Joseph A', true), ('lakshmi', '9999900033', 'Lakshmi V', true),
  ('sowmya', '9999900061', 'Sowmya J', true), ('harish', '9999900062', 'Harish B', false), ('security', '9999900070', 'Security desk', true),
  ('lalitha', '9999900105', 'Lalitha V', true), ('mohan', '9999900106', 'Mohan', true), ('kiran', '9999900107', 'Kiran', true),
  ('g204', '9999900201', 'Room 204 guest', true), ('g311', '9999900202', 'Room 311 guest', false), ('wedding', '9999900204', 'Wedding guests', false),
  ('duty', '9999900205', 'Duty manager', true),
  ('test', '9999900001', 'Test driver', true), ('anu', '9999900002', 'Anu', true), ('karthik', '9999900021', 'Karthik S', true),
  ('visitor', '9999900301', 'Visitor', true), ('priyan', '9999900401', 'Priya N', true), ('rahul', '9999900402', 'Rahul T', true),
  ('fathima', '9999900403', 'Fathima Z', true), ('vignesh', '9999900404', 'Vignesh R', true), ('ananya', '9999900405', 'Ananya B', true),
  ('ganesh', '9999900406', 'Ganesh P', true), ('anitha', '9999900407', 'Anitha S', true), ('suresh', '9999900408', 'Suresh K', true),
  ('nisha', '9999900409', 'Nisha V', true), ('rohit', '9999900410', 'Rohit M', true), ('kavitha', '9999900411', 'Kavitha L', true);

insert into auth.users (id, instance_id, aud, role, phone, phone_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change, phone_change, phone_change_token,
                        email_change_token_current, reauthentication_token)
select private.sample_id(k), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '91' || phone, now() - interval '40 days',
       '{"provider": "phone", "providers": ["phone"]}', '{"sample": true}', now() - interval '40 days', now(), '', '', '', '', '', '', '', ''
  from sample_people where account;

update public.profiles p set name = s.name, is_sample = true from sample_people s where p.id = private.sample_id(s.k);
update public.profiles set email = 'test.driver@example.com' where id = private.sample_id('test');

create or replace function pg_temp.ph(k text) returns text language sql as $$ select '+91' || phone from sample_people where sample_people.k = ph.k $$;
create or replace function pg_temp.sid(k text) returns uuid language sql as $$ select private.sample_id(k) $$;
create or replace function pg_temp.hn(t text) returns bigint language sql as $$ select abs(hashtext(t)::bigint) $$;

insert into public.staff (phone, name, role, is_sample) values
  (pg_temp.ph('s-admin'), 'WayTara admin', 'admin', true),
  (pg_temp.ph('s-eng'), 'WayTara engineer', 'engineer', true),
  (pg_temp.ph('s-support'), 'WayTara support', 'support', true);

-- ───────────── Customers and their owners (set by WayTara admin) ─────────────

insert into public.customers (id, name, legal_name, gstin, billing_address, email, phone, status, is_sample) values
  (pg_temp.sid('c-lakeview'), 'Lakeview Mall', 'Lakeview Retail Pvt Ltd', '33ABCDE1234F1Z5', '100 Feet Road, Vadapalani, Chennai 600026', 'accounts@lakeview.example', pg_temp.ph('sanjay'), 'active', true),
  (pg_temp.sid('c-marina'), 'Marina Heights Apartments', 'Marina Heights Residents'' Welfare Association', null, 'Santhome High Road, Santhome, Chennai 600004', 'rwa@marina.example', pg_temp.ph('sanjay'), 'active', true),
  (pg_temp.sid('c-palm'), 'Palm Court Hotel', 'Palm Court Hospitality LLP', '33PQRSX6789L1Z2', 'GST Road, Guindy, Chennai 600032', 'gm@palmcourt.example', pg_temp.ph('sanjay'), 'active', true),
  (pg_temp.sid('c-waytara'), 'WayTara Office (sample)', 'WayTara Energy (sample)', '33WAYTA1234R1Z9', 'Luz Church Road, Mylapore, Chennai 600004', 'office@waytara.example', pg_temp.ph('wt-owner'), 'active', true)
on conflict (id) do nothing;

insert into public.customer_owners (customer_id, phone, name) values
  (pg_temp.sid('c-lakeview'), pg_temp.ph('sanjay'), 'Sanjay R'),
  (pg_temp.sid('c-marina'), pg_temp.ph('sanjay'), 'Sanjay R'),
  (pg_temp.sid('c-palm'), pg_temp.ph('sanjay'), 'Sanjay R'),
  (pg_temp.sid('c-waytara'), pg_temp.ph('wt-owner'), 'WayTara Office admin');

-- ───────────── Sites ─────────────

insert into public.sites (id, customer_id, name, kind, address, area, pincode, lat, lng, open_from, open_to, facilities, update_text, listing,
                          seller_name, seller_gstin, gst_rate, test_mode) values
  (pg_temp.sid('lakeview'), pg_temp.sid('c-lakeview'), 'Lakeview Mall', 'mall', '100 Feet Road, Vadapalani, Chennai', 'Vadapalani', '600026', 13.050499, 80.212121,
   600, 1380, '{restroom,cafe,shop,food,wifi,parking,cctv,wheelchair}', 'Chargers are on level B2. Parking is ₹40 an hour.', 'public',
   'Lakeview Retail Pvt Ltd', '33ABCDE1234F1Z5', 18, true),
  (pg_temp.sid('marina'), pg_temp.sid('c-marina'), 'Marina Heights Apartments', 'apartment', 'Santhome High Road, Santhome, Chennai', 'Santhome', '600004', 13.033697, 80.278389,
   null, null, '{parking,cctv,security}', 'Visitors: tell the gate you are here to charge.', 'public',
   'Marina Heights Residents'' Welfare Association', null, null, true),
  (pg_temp.sid('palm'), pg_temp.sid('c-palm'), 'Palm Court Hotel', 'hotel', 'GST Road, Guindy, Chennai', 'Guindy', '600032', 13.006664, 80.220621,
   null, null, '{restroom,cafe,food,wifi,parking,cctv,security}', null, 'public',
   'Palm Court Hospitality LLP', '33PQRSX6789L1Z2', 18, true),
  (pg_temp.sid('waytara'), pg_temp.sid('c-waytara'), 'WayTara Office (sample)', 'office', 'Luz Church Road, Mylapore, Chennai', 'Mylapore', '600004', 13.043382, 80.264897,
   null, null, '{restroom,wifi,parking,drinking_water,cctv}', null, 'public',
   'WayTara Energy (sample)', '33WAYTA1234R1Z9', 18, true)
on conflict (id) do nothing;

-- ───────────── Chargers ─────────────

create temp table sample_chargers (k text, site text, code text, name text, ocpp text, cur public.current_type, kw numeric, price numeric,
  booking boolean, pub boolean, open_from smallint, open_to smallint, status public.charger_status, down public.down_reason, down_note text,
  back_text text, err text, make text, model text) on commit drop;
insert into sample_chargers values
  ('m1', 'lakeview', '410101', 'B2 · DC 1', 'SAMPLE-LV-DC1', 'dc', 60, 22, true, true, null, null, 'charging', null, null, null, null, 'Exicom', 'Harmony Boost 60'),
  ('m2', 'lakeview', '410102', 'B2 · DC 2', 'SAMPLE-LV-DC2', 'dc', 60, 22, true, true, null, null, 'available', null, null, null, null, 'Exicom', 'Harmony Boost 60'),
  ('m3', 'lakeview', '410103', 'B2 · AC 3', 'SAMPLE-LV-AC3', 'ac', 22, 16, true, true, null, null, 'available', null, null, null, null, 'Delta', 'AC Max 22'),
  ('m4', 'lakeview', '410104', 'B2 · AC 4', 'SAMPLE-LV-AC4', 'ac', 22, 16, false, true, null, null, 'faulted', null, null, null, 'GroundFailure', 'Delta', 'AC Max 22'),
  ('m5', 'lakeview', '410105', 'B2 · AC 5', 'SAMPLE-LV-AC5', 'ac', 22, 16, false, true, null, null, 'charging', null, null, null, null, 'Delta', 'AC Max 22'),
  ('m6', 'lakeview', '410106', 'B2 · AC 6', 'SAMPLE-LV-AC6', 'ac', 22, 16, false, false, null, null, 'offline', null, null, null, null, 'Delta', 'AC Max 22'),
  ('a1', 'marina', '420101', 'Bay 1', 'SAMPLE-MH-BAY1', 'ac', 7.4, 12, false, false, null, null, 'charging', null, null, null, null, 'Tata Power', 'EZ Home 7.4'),
  ('a2', 'marina', '420102', 'Bay 2', 'SAMPLE-MH-BAY2', 'ac', 7.4, 12, false, false, null, null, 'available', null, null, null, null, 'Tata Power', 'EZ Home 7.4'),
  ('a3', 'marina', '420103', 'Bay 3', 'SAMPLE-MH-BAY3', 'ac', 7.4, 12, false, false, null, null, 'available', 'maintenance', 'Turned off by Sanjay R for cleaning', 'Back tomorrow, 10 am', null, 'Tata Power', 'EZ Home 7.4'),
  ('a4', 'marina', '420104', 'Visitors', 'SAMPLE-MH-VIS', 'ac', 22, 18, true, true, 420, 1320, 'available', null, null, null, null, 'Delta', 'AC Max 22'),
  ('h1', 'palm', '430101', 'Porch · DC', 'SAMPLE-PC-DC', 'dc', 60, 21, true, true, null, null, 'charging', null, null, null, null, 'Statiq', 'Fast 60'),
  ('h2', 'palm', '430102', 'Basement · AC 1', 'SAMPLE-PC-AC1', 'ac', 22, 17, false, true, null, null, 'available', null, null, null, null, 'Statiq', 'AC 22'),
  ('h3', 'palm', '430103', 'Basement · AC 2', 'SAMPLE-PC-AC2', 'ac', 22, 17, false, false, null, null, 'available', null, null, null, null, 'Statiq', 'AC 22'),
  ('w1', 'waytara', '440101', 'ZEV Point', 'SAMPLE-WT-AC', 'ac', 7.4, 15, false, false, null, null, 'available', null, null, null, null, 'ZEV', 'Point 7.4'),
  ('w2', 'waytara', '440102', 'Gate DC', 'SAMPLE-WT-DC', 'dc', 30, 20, true, true, null, null, 'charging', null, null, null, null, 'Exicom', 'Harmony Boost 30');
-- On the live server WayTara Office is the real site: its real ZEV Point charger (the id of w1) stays as it is,
-- and there is no sample Gate DC. A fresh database (the tests) has no real ZEV Point, so it gets both sample ones.
delete from sample_chargers where k in ('w1', 'w2') and exists (select 1 from public.chargers where id = pg_temp.sid('w1'));

insert into public.chargers (id, site_id, code, name, ocpp_id, make, model, serial_no, firmware, current, power_kw, mount, price_per_kwh, booking_enabled,
                             is_public, open_from, open_to, status, down, down_note, back_text, error_code, last_heard_at)
select pg_temp.sid(k), pg_temp.sid(site), code, name, ocpp, make, model, 'SN-' || code, '1.0.0', cur, kw,
       case when cur = 'dc' then 'stand'::public.mount_type else 'wall' end, price, booking, pub, open_from, open_to, status, down, down_note, back_text, err,
       case when status = 'offline' then now() - interval '40 minutes' else now() end
  from sample_chargers;

insert into public.connectors (charger_id, number, type, max_kw, status, plugged)
select pg_temp.sid(k), 1, case when cur = 'dc' then 'ccs2'::public.connector_type else 'type2' end, kw, status, status = 'charging' from sample_chargers;

-- the hub's password for each sample charger (the simulator uses it)
insert into private.charger_secrets (charger_id, password_hash)
select pg_temp.sid(k), extensions.crypt('sample-charger-' || code, extensions.gen_salt('bf')) from sample_chargers;

-- ───────────── Stores, flats, rooms and teams ─────────────

insert into public.units (id, site_id, kind, name, monthly_cap_kwh) values
  (pg_temp.sid('u-cafe'), pg_temp.sid('lakeview'), 'store', 'Brew Lane Café', 300),
  (pg_temp.sid('u-trend'), pg_temp.sid('lakeview'), 'store', 'TrendHub Fashion', 200),
  (pg_temp.sid('u-cine'), pg_temp.sid('lakeview'), 'store', 'Starline Cinemas', null),
  (pg_temp.sid('u-nimbus'), pg_temp.sid('lakeview'), 'office', 'Nimbus Tech, level 5', 600),
  (pg_temp.sid('f1a'), pg_temp.sid('marina'), 'flat', 'Flat 1A', 150),
  (pg_temp.sid('f2c'), pg_temp.sid('marina'), 'flat', 'Flat 2C', 150),
  (pg_temp.sid('f4b'), pg_temp.sid('marina'), 'flat', 'Flat 4B', 120),
  (pg_temp.sid('f5d'), pg_temp.sid('marina'), 'flat', 'Flat 5D', null),
  (pg_temp.sid('r204'), pg_temp.sid('palm'), 'room', 'Room 204', 30),
  (pg_temp.sid('r311'), pg_temp.sid('palm'), 'room', 'Room 311', 30),
  (pg_temp.sid('rban'), pg_temp.sid('palm'), 'team', 'Banquet: Sharma wedding', 200),
  (pg_temp.sid('tm-eng'), pg_temp.sid('waytara'), 'team', 'Engineering', 250),
  (pg_temp.sid('tm-sales'), pg_temp.sid('waytara'), 'team', 'Sales', 150);

insert into public.unit_chargers (unit_id, charger_id)
select pg_temp.sid(u), pg_temp.sid(c) from (values
  ('u-cafe', 'm5'), ('u-cafe', 'm6'), ('u-trend', 'm4'), ('u-cine', 'm3'), ('u-cine', 'm4'), ('u-nimbus', 'm4'), ('u-nimbus', 'm5'), ('u-nimbus', 'm6'),
  ('f1a', 'a1'), ('f2c', 'a2'), ('f4b', 'a2'), ('f4b', 'a3'), ('f5d', 'a3'),
  ('r204', 'h1'), ('r204', 'h2'), ('r204', 'h3'), ('r311', 'h2'), ('r311', 'h3'), ('rban', 'h1'), ('rban', 'h2'),
  ('tm-eng', 'w1'), ('tm-sales', 'w1')) x(u, c)
-- w1 is the real ZEV Point: only on the live server, not in a fresh database
where exists (select 1 from public.chargers ch where ch.id = pg_temp.sid(c));

insert into public.site_members (id, site_id, phone, name, role, unit_id, all_chargers) values
  (pg_temp.sid('t-kavya'), pg_temp.sid('lakeview'), pg_temp.ph('kavya'), 'Kavya S', 'manager', null, true),
  (pg_temp.sid('t-ravi'), pg_temp.sid('lakeview'), pg_temp.ph('ravi'), 'Ravi T', 'operator', null, false),
  (pg_temp.sid('t-deepa'), pg_temp.sid('lakeview'), pg_temp.ph('deepa'), 'Deepa G', 'viewer', null, true),
  (pg_temp.sid('t-divya'), pg_temp.sid('lakeview'), pg_temp.ph('divya'), 'Divya M', 'unit_admin', pg_temp.sid('u-cafe'), true),
  (pg_temp.sid('t-imran'), pg_temp.sid('lakeview'), pg_temp.ph('imran'), 'Imran K', 'unit_admin', pg_temp.sid('u-trend'), true),
  (pg_temp.sid('t-rekha'), pg_temp.sid('lakeview'), pg_temp.ph('rekha'), 'Rekha P', 'unit_admin', pg_temp.sid('u-cine'), true),
  (pg_temp.sid('t-arvind'), pg_temp.sid('lakeview'), pg_temp.ph('arvind'), 'Arvind N', 'unit_admin', pg_temp.sid('u-nimbus'), true),
  (pg_temp.sid('t-assoc'), pg_temp.sid('marina'), pg_temp.ph('assoc'), 'Residents'' association', 'manager', null, true),
  (pg_temp.sid('t-ashok'), pg_temp.sid('marina'), pg_temp.ph('ashok'), 'Ashok V', 'unit_admin', pg_temp.sid('f1a'), true),
  (pg_temp.sid('t-gayathri'), pg_temp.sid('marina'), pg_temp.ph('gayathri'), 'Gayathri S', 'unit_admin', pg_temp.sid('f2c'), true),
  (pg_temp.sid('t-naveen'), pg_temp.sid('marina'), pg_temp.ph('naveen'), 'Naveen K', 'unit_admin', pg_temp.sid('f4b'), true),
  (pg_temp.sid('t-shalini'), pg_temp.sid('marina'), pg_temp.ph('shalini'), 'Shalini R', 'unit_admin', pg_temp.sid('f5d'), true),
  (pg_temp.sid('t-desk'), pg_temp.sid('palm'), pg_temp.ph('frontdesk'), 'Front desk', 'manager', null, true),
  (pg_temp.sid('t-events'), pg_temp.sid('palm'), pg_temp.ph('events'), 'Events team', 'unit_admin', pg_temp.sid('rban'), true),
  (pg_temp.sid('t-valet'), pg_temp.sid('palm'), pg_temp.ph('valet'), 'Valet desk', 'operator', null, false),
  (pg_temp.sid('t-arun'), pg_temp.sid('waytara'), pg_temp.ph('arun'), 'Arun', 'unit_admin', pg_temp.sid('tm-eng'), true),
  (pg_temp.sid('t-priya'), pg_temp.sid('waytara'), pg_temp.ph('priya'), 'Priya', 'unit_admin', pg_temp.sid('tm-sales'), true),
  (pg_temp.sid('t-sanjay-wt'), pg_temp.sid('waytara'), pg_temp.ph('sanjay'), 'Sanjay R', 'viewer', null, true);

insert into public.site_member_chargers (member_id, charger_id)
select pg_temp.sid(m), pg_temp.sid(c) from (values ('t-ravi', 'm1'), ('t-ravi', 'm2'), ('t-ravi', 'm3'), ('t-valet', 'h1')) x(m, c);

-- ───────────── Who may charge ─────────────

insert into public.access_entries (id, site_id, unit_id, phone, name, kind, all_chargers, price_rule, price_value, day_kwh, month_kwh,
                                   hours_from, hours_to, valid_until, after_limit, paused, created_at) values
  (pg_temp.sid('p1'), pg_temp.sid('lakeview'), pg_temp.sid('u-cafe'), pg_temp.ph('meena'), 'Meena R', 'employee', true, 'free', null, 10, 120, 480, 1380, null, 'stop', false, now() - interval '35 days'),
  (pg_temp.sid('p2'), pg_temp.sid('lakeview'), pg_temp.sid('u-cafe'), pg_temp.ph('joseph'), 'Joseph A', 'employee', true, 'free', null, 10, 120, null, null, null, 'stop', false, now() - interval '35 days'),
  (pg_temp.sid('p3'), pg_temp.sid('lakeview'), pg_temp.sid('u-cafe'), pg_temp.ph('lakshmi'), 'Lakshmi V', 'customer', true, 'percent_off', 25, 15, null, null, null, now() + interval '30 days', 'charger_price', false, now() - interval '10 days'),
  (pg_temp.sid('p4'), pg_temp.sid('lakeview'), pg_temp.sid('u-trend'), pg_temp.ph('imran'), 'Imran K', 'employee', true, 'own_price', 12, null, 150, null, null, null, 'stop', false, now() - interval '35 days'),
  (pg_temp.sid('p5'), pg_temp.sid('lakeview'), pg_temp.sid('u-cine'), pg_temp.ph('rekha'), 'Rekha P', 'employee', true, 'free', null, 20, null, null, null, null, 'stop', false, now() - interval '35 days'),
  (pg_temp.sid('p6'), pg_temp.sid('lakeview'), pg_temp.sid('u-nimbus'), pg_temp.ph('arvind'), 'Arvind N', 'employee', true, 'monthly_bill', 14, null, 200, null, null, null, 'stop', false, now() - interval '35 days'),
  (pg_temp.sid('p7'), pg_temp.sid('lakeview'), pg_temp.sid('u-nimbus'), pg_temp.ph('sowmya'), 'Sowmya J', 'employee', true, 'monthly_bill', 14, null, 200, null, null, null, 'stop', false, now() - interval '35 days'),
  (pg_temp.sid('p8'), pg_temp.sid('lakeview'), pg_temp.sid('u-nimbus'), pg_temp.ph('harish'), 'Harish B', 'employee', true, 'monthly_bill', 14, null, 200, null, null, null, 'stop', true, now() - interval '35 days'),
  (pg_temp.sid('p9'), pg_temp.sid('lakeview'), null, pg_temp.ph('security'), 'Security desk', 'staff', false, 'free', null, 5, null, null, null, null, 'stop', false, now() - interval '35 days'),
  (pg_temp.sid('q1'), pg_temp.sid('marina'), pg_temp.sid('f1a'), pg_temp.ph('ashok'), 'Ashok V', 'resident', true, 'monthly_bill', 9, null, null, null, null, null, 'stop', false, now() - interval '35 days'),
  (pg_temp.sid('q2'), pg_temp.sid('marina'), pg_temp.sid('f1a'), pg_temp.ph('lalitha'), 'Lalitha V', 'family', true, 'monthly_bill', 9, 8, null, null, null, null, 'stop', false, now() - interval '35 days'),
  (pg_temp.sid('q3'), pg_temp.sid('marina'), pg_temp.sid('f4b'), pg_temp.ph('naveen'), 'Naveen K', 'resident', true, 'monthly_bill', 9, null, null, null, null, null, 'stop', false, now() - interval '35 days'),
  (pg_temp.sid('q4'), pg_temp.sid('marina'), pg_temp.sid('f4b'), pg_temp.ph('mohan'), 'Mohan (driver)', 'staff', true, 'monthly_bill', 9, 15, null, 360, 1260, null, 'stop', false, now() - interval '35 days'),
  (pg_temp.sid('q5'), pg_temp.sid('marina'), pg_temp.sid('f4b'), pg_temp.ph('kiran'), 'Kiran (guest of 4B)', 'guest', true, 'free', null, 10, null, null, null, now() + interval '2 days', 'stop', false, now() - interval '1 day'),
  (pg_temp.sid('q6'), pg_temp.sid('marina'), pg_temp.sid('f2c'), pg_temp.ph('gayathri'), 'Gayathri S', 'resident', true, 'monthly_bill', 9, null, null, null, null, null, 'stop', false, now() - interval '35 days'),
  (pg_temp.sid('g1'), pg_temp.sid('palm'), pg_temp.sid('r204'), pg_temp.ph('g204'), 'Room 204 guest', 'guest', true, 'free', null, null, 30, null, null, now() + interval '2 days', 'stop', false, now() - interval '1 day'),
  (pg_temp.sid('g2'), pg_temp.sid('palm'), pg_temp.sid('r311'), pg_temp.ph('g311'), 'Room 311 guest', 'guest', true, 'free', null, null, 30, null, null, now() + interval '6 hours', 'stop', false, now() - interval '3 hours'),
  (pg_temp.sid('g3'), pg_temp.sid('palm'), pg_temp.sid('rban'), pg_temp.ph('wedding'), 'Wedding guests (list)', 'visitor', true, 'percent_off', 50, 20, null, null, null, now() + interval '1 day', 'charger_price', false, now() - interval '2 days'),
  (pg_temp.sid('g4'), pg_temp.sid('palm'), null, pg_temp.ph('duty'), 'Duty manager', 'staff', false, 'free', null, 8, null, null, null, null, 'stop', false, now() - interval '35 days'),
  (pg_temp.sid('e1'), pg_temp.sid('waytara'), pg_temp.sid('tm-eng'), pg_temp.ph('arun'), 'Arun', 'employee', true, 'free', null, 10, null, null, null, null, 'stop', false, now() - interval '35 days'),
  (pg_temp.sid('e2'), pg_temp.sid('waytara'), pg_temp.sid('tm-sales'), pg_temp.ph('priya'), 'Priya', 'employee', true, 'free', null, 10, null, null, null, null, 'stop', false, now() - interval '35 days'),
  (pg_temp.sid('e3'), pg_temp.sid('waytara'), pg_temp.sid('tm-eng'), pg_temp.ph('test'), 'Test number', 'employee', true, 'free', null, 10, null, null, null, null, 'stop', false, now() - interval '35 days');

insert into public.access_entry_chargers (entry_id, charger_id) values (pg_temp.sid('p9'), pg_temp.sid('m6')), (pg_temp.sid('g4'), pg_temp.sid('h3'));

insert into public.access_requests (entry_id, kwh, note, created_at) values (pg_temp.sid('p5'), 10, 'Late show tonight, need a little more.', now() - interval '20 minutes');

-- ───────────── Offers ─────────────

insert into public.offers (id, site_id, unit_id, title, kind, value, audience, audience_unit_id, audience_kind, days, hours_from, hours_to, valid_until, daily_cap_kwh, active) values
  (pg_temp.sid('o1'), pg_temp.sid('lakeview'), null, 'Weekday shoppers', 'percent_off', 20, 'everyone', null, null, 'weekdays', 660, 1020, null, null, true),
  (pg_temp.sid('o2'), pg_temp.sid('lakeview'), pg_temp.sid('u-cafe'), 'Café customers, first 5 kWh free', 'free_kwh', 5, 'unit', pg_temp.sid('u-cafe'), null, 'all', null, null, now() + interval '12 days', 5, true),
  (pg_temp.sid('o3'), pg_temp.sid('lakeview'), pg_temp.sid('u-cine'), 'After the late show', 'fixed_price', 14, 'unit', pg_temp.sid('u-cine'), null, 'all', 1260, 1380, null, null, true),
  (pg_temp.sid('o4'), pg_temp.sid('lakeview'), null, 'Diwali week', 'percent_off', 30, 'everyone', null, null, 'all', null, null, now() - interval '1 day', null, false),
  (pg_temp.sid('o5'), pg_temp.sid('marina'), null, 'Residents'' visitors, 10 kWh free', 'free_kwh', 10, 'kind', null, 'guest', 'weekends', null, null, null, 10, true),
  (pg_temp.sid('o6'), pg_temp.sid('palm'), null, 'Restaurant guests', 'percent_off', 15, 'everyone', null, null, 'all', 720, 1380, null, null, true);

-- ───────────── Drivers' own things ─────────────

insert into public.vehicles (user_id, brand, model, variant, battery_kwh, plate, is_default)
select pg_temp.sid(u), b, m, v, k, pl, d from (values
  ('test', 'Tata', 'Nexon EV', 'Empowered+ 45', 45.0, 'TN 09 AB 1234', true), ('test', 'MG', 'Windsor EV', 'Essence Pro', 52.9, 'TN 07 CD 5678', false),
  ('karthik', 'Tata', 'Nexon EV', 'Creative 45', 45.0, 'TN 10 EF 2468', true), ('meena', 'MG', 'Windsor EV', 'Exclusive', 38.0, null, true),
  ('ashok', 'Tata', 'Tiago EV', 'XZ+ Long Range', 24.0, null, true), ('g204', 'BMW', 'iX1', 'eDrive20L', 66.4, null, true),
  ('visitor', 'Tata', 'Curvv EV', 'Accomplished 55', 55.0, null, true), ('priyan', 'Hyundai', 'Creta Electric', 'Excellence LR', 51.4, null, true),
  ('rahul', 'BYD', 'Atto 3', 'Superior', 60.5, null, true), ('fathima', 'Tata', 'Punch EV', 'Empowered+ LR', 35.0, null, true),
  ('vignesh', 'Mahindra', 'BE 6', 'Pack Three', 79.0, null, true), ('ananya', 'Volvo', 'EX40', 'Twin Motor', 78.0, null, true),
  ('kiran', 'Kia', 'EV6', 'GT Line AWD', 84.0, null, true)) x(u, b, m, v, k, pl, d);

insert into public.family_members (owner_id, phone, name, day_kwh, week_kwh, month_kwh, carry)
values (pg_temp.sid('test'), pg_temp.ph('anu'), 'Anu', 8, null, 120, true);

-- the test driver's wallet: ₹1,000 added ten days ago
insert into public.payments (id, user_id, purpose, amount, method, status, gateway_order_id, gateway_payment_id, utr, is_test, paid_at, created_at)
values (pg_temp.sid('pay-topup'), pg_temp.sid('test'), 'topup', 1000, 'upi', 'paid', 'sample_order_topup', 'sample_pay_topup', 'SAMPLE000001', true,
        now() - interval '10 days', now() - interval '10 days');
insert into public.wallet_entries (user_id, kind, amount, payment_id, note, created_at)
values (pg_temp.sid('test'), 'topup', 1000, pg_temp.sid('pay-topup'), 'Added', now() - interval '10 days');

-- the other drivers each added ₹2,000 a month ago, so their charges below come out of the wallet
insert into public.wallet_entries (user_id, kind, amount, note, created_at)
select pg_temp.sid(k), 'topup', 2000, 'Added', now() - interval '31 days' from sample_people
 where k in ('karthik', 'visitor', 'priyan', 'rahul', 'fathima', 'vignesh', 'ananya', 'ganesh', 'anitha', 'suresh', 'nisha', 'rohit', 'kavitha', 'imran', 'lakshmi');

-- ───────────── The last 30 days of charges ─────────────
-- Public chargers: drivers pay by UPI, card or wallet. Private ones: the people on each list, on their list's terms.

create temp table sample_history on commit drop as
with drivers as (
  select row_number() over (order by k) - 1 as n, k from sample_people
   where k in ('karthik', 'visitor', 'priyan', 'rahul', 'fathima', 'vignesh', 'ananya', 'ganesh', 'anitha', 'suresh', 'nisha', 'rohit', 'kavitha', 'test')
), slots as (
  select c.k ck, c.kw, c.cur, c.price, d, s, pg_temp.hn((c.k || ':' || d || ':' || s)) h
    from sample_chargers c cross join generate_series(1, 30) d cross join generate_series(1, 4) s
   where c.pub and c.k not in ('m6')
)
select pg_temp.sid(ck) charger_id, ck, pg_temp.sid(dr.k) user_id, pg_temp.ph(dr.k) phone, null::uuid entry_id,
       (case h % 3 when 0 then 'upi' when 1 then 'wallet' else 'card' end)::public.pay_method method,
       price, price list_price,
       round(case when cur = 'dc' then 12 + (h % 26) else 5 + (h % 14) end + (h % 10) / 10.0, 3) kwh,
       date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' - make_interval(days => d)
         + make_interval(mins => (600 + (s - 1) * 190 + (h % 90))::int) started_at,
       kw
  from slots join drivers dr on dr.n = (slots.h / 7) % (select count(*) from drivers)
 where h % 5 < case when cur = 'dc' then 3 else 2 end;

insert into sample_history
select pg_temp.sid(uc.charger) charger_id, uc.charger ck, e.user_id, e.phone, e.id,
       (case e.price_rule when 'free' then 'free' when 'monthly_bill' then 'monthly_bill' when 'own_price' then 'wallet' else 'upi' end)::public.pay_method,
       case e.price_rule when 'free' then c.price when 'percent_off' then round(c.price * (100 - e.price_value) / 100, 2) else coalesce(e.price_value, c.price) end,
       c.price,
       round(least(coalesce(e.day_kwh, 30), 4 + pg_temp.hn((e.id::text || d)) % 12) + 0.3, 3),
       date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' - make_interval(days => d)
         + make_interval(mins => (540 + pg_temp.hn((e.id::text || d)) % 600)::int),
       c.kw
  from public.access_entries e
  join lateral (select x.charger_id from public.unit_chargers x where x.unit_id = e.unit_id
                union all select y.charger_id from public.access_entry_chargers y where y.entry_id = e.id limit 1) uc0 on true
  join lateral (select k charger from sample_chargers where pg_temp.sid(k) = uc0.charger_id) uc on true
  join sample_chargers c on c.k = uc.charger
  cross join generate_series(1, 30) d
 where e.site_id in (pg_temp.sid('lakeview'), pg_temp.sid('marina'), pg_temp.sid('palm'), pg_temp.sid('waytara'))
   and e.user_id is not null and e.created_at < now() - make_interval(days => d)
   and pg_temp.hn((e.id::text || ':' || d)) % 3 = 0;

insert into public.sessions (charger_id, connector_no, user_id, phone, access_entry_id, source, status, pay_method, prepaid, price_per_kwh, list_price,
                             gst_rate, ocpp_transaction_id, id_tag, meter_start_wh, meter_stop_wh, kwh, power_kw, soc, started_at, ended_at, stop_reason,
                             is_test, created_at)
select h.charger_id, 1, h.user_id, h.phone, h.entry_id, 'app', 'finished', h.method,
       case when h.method in ('upi', 'card') then ceil(private.with_gst(h.kwh * h.price, s.gst_rate) / 100) * 100 when h.method = 'wallet' then ceil(private.with_gst(h.kwh * h.price, s.gst_rate)) else 0 end,
       h.price, h.list_price, s.gst_rate,
       row_number() over (partition by h.charger_id order by h.started_at), null,
       1000000 + (sum(h.kwh * 1000) over (partition by h.charger_id order by h.started_at) - h.kwh * 1000)::bigint,
       1000000 + (sum(h.kwh * 1000) over (partition by h.charger_id order by h.started_at))::bigint,
       h.kwh, round(h.kw * 0.8, 1), least(100, 40 + (h.kwh % 50)::int)::smallint,
       h.started_at, h.started_at + make_interval(mins => greatest(15, (h.kwh / (h.kw * 0.8) * 60)::int)),
       (case pg_temp.hn((h.charger_id::text || h.started_at::text)) % 4 when 0 then 'driver' when 1 then 'full' when 2 then 'paid_used' else 'unplugged' end)::public.stop_reason,
       false, h.started_at
  from sample_history h join public.chargers ch on ch.id = h.charger_id join public.sites s on s.id = ch.site_id;

update public.sessions set id_tag = private.id_tag(id) where id_tag is null;

-- UPI and card charges (before charging was paid only from the wallet) were paid before they started; what was not used went into the wallet
insert into public.payments (user_id, purpose, session_id, amount, method, status, gateway_order_id, gateway_payment_id, utr, paid_at, created_at)
select user_id, 'charge', id, prepaid, pay_method, 'paid', 'sample_order_' || receipt_no, 'sample_pay_' || receipt_no,
       'SAMPLE' || upper(substr(md5(id::text), 1, 6)), started_at - interval '1 minute', started_at - interval '2 minutes'
  from public.sessions where pay_method in ('upi', 'card') and prepaid > 0 and status = 'finished';
update public.sessions s set payment_id = p.id from public.payments p where p.session_id = s.id and s.payment_id is null;

-- wallet charges had money set aside while they ran
insert into public.wallet_holds (user_id, session_id, amount, created_at)
select user_id, id, prepaid, started_at from public.sessions where pay_method = 'wallet' and prepaid > 0 and status = 'finished';

-- settle each one as the server does after a real charge: cost, GST, refund, wallet, unit bills
do $$ declare r record; begin
  for r in select id from public.sessions where status = 'finished' and settled_at is null order by started_at loop
    perform private.settle(r.id);
  end loop;
end $$;
update public.wallet_entries w set created_at = s.ended_at from public.sessions s where w.session_id = s.id;

-- drivers top up before their wallet runs low, as a real driver would: a top-up an hour before any wallet charge that would leave less than ₹200
do $$ declare r record; bal numeric := 0; who uuid := null; need numeric; pid uuid; begin
  for r in select user_id, amount, created_at from public.wallet_entries where user_id in (select id from public.profiles where is_sample) order by user_id, created_at, id loop
    if who is distinct from r.user_id then who := r.user_id; bal := 0; end if;
    if r.amount < 0 and bal + r.amount < 200 then
      need := ceil((200 - (bal + r.amount)) / 500) * 500;
      pid := gen_random_uuid();
      insert into public.payments (id, user_id, purpose, amount, method, status, gateway_order_id, gateway_payment_id, utr, is_test, paid_at, created_at)
      values (pid, r.user_id, 'topup', need, 'upi', 'paid', 'sample_order_' || pid, 'sample_pay_' || pid, 'SAMPLE' || upper(substr(md5(pid::text), 1, 6)), true,
              r.created_at - interval '1 hour', r.created_at - interval '1 hour');
      insert into public.wallet_entries (user_id, kind, amount, payment_id, note, created_at)
      values (r.user_id, 'topup', need, pid, 'Added', r.created_at - interval '1 hour');
      bal := bal + need;
    end if;
    bal := bal + r.amount;
  end loop;
end $$;
update public.refunds r set status = 'done', done_at = s.ended_at + interval '2 hours', arn = 'SAMPLEARN' || upper(substr(md5(r.id::text), 1, 8)),
       created_at = s.ended_at
  from public.sessions s where r.session_id = s.id;
update public.sessions set settled_at = ended_at where status = 'finished';

-- last month's bills are issued; the day-by-day payouts, all paid except today's
select private.issue_bills();
do $$ declare d date; begin
  for d in select generate_series((now() at time zone 'Asia/Kolkata')::date - 30, (now() at time zone 'Asia/Kolkata')::date - 1, interval '1 day')::date loop
    perform private.make_payouts(d);
  end loop;
end $$;
update public.payouts set status = 'paid', paid_at = scheduled_for, gateway_transfer_id = 'sample_transfer_' || substr(md5(id::text), 1, 10)
 where scheduled_for < now();

-- ───────────── Right now ─────────────
-- Five charges running, the bookings on the screens, and a few things waiting for someone.

insert into public.payments (id, user_id, purpose, amount, method, status, gateway_order_id, gateway_payment_id, utr, is_test, paid_at, created_at)
values (pg_temp.sid('pay-karthik'), pg_temp.sid('karthik'), 'charge', 1000, 'upi', 'paid', 'sample_order_live1', 'sample_pay_live1', 'SAMPLE000002', true,
        now() - interval '27 minutes', now() - interval '27 minutes');

insert into public.sessions (id, charger_id, connector_no, user_id, phone, vehicle_id, access_entry_id, source, status, pay_method, prepaid, payment_id,
                             price_per_kwh, list_price, free_kwh, gst_rate, ocpp_transaction_id, meter_start_wh, kwh, power_kw, soc, started_at, is_test, created_at)
select pg_temp.sid(x.k), pg_temp.sid(x.c), 1, pg_temp.sid(x.u), pg_temp.ph(x.u),
       (select id from public.vehicles v where v.user_id = pg_temp.sid(x.u) and v.is_default), case when x.e is null then null else pg_temp.sid(x.e) end,
       x.src::public.start_source, 'charging', x.m::public.pay_method, x.pre,
       case when x.k = 'live-m1' then pg_temp.sid('pay-karthik') end,
       x.price, x.list, x.free, s.gst_rate,
       coalesce((select max(ocpp_transaction_id) from public.sessions o where o.charger_id = pg_temp.sid(x.c)), 0) + 1,
       coalesce((select max(meter_stop_wh) from public.sessions o where o.charger_id = pg_temp.sid(x.c)), 1000000),
       x.kwh, x.kw, x.soc, now() - make_interval(mins => x.mins), true, now() - make_interval(mins => x.mins)
  from (values
    ('live-m1', 'm1', 'karthik', null, 'app', 'upi', 1000, 22, 22, 0, 20.8, 48, 62, 26),
    ('live-m5', 'm5', 'meena', 'p1', 'app', 'free', 0, 16, 16, 0, 7.7, 7.2, 55, 64),
    ('live-a1', 'a1', 'ashok', 'q1', 'app', 'monthly_bill', 0, 9, 12, 0, 5.2, 3.3, 48, 95),
    ('live-h1', 'h1', 'g204', 'g1', 'booking', 'free', 0, 21, 21, 30, 12.3, 41, 58, 18)
  ) x(k, c, u, e, src, m, pre, price, list, free, kwh, kw, soc, mins)
  join public.chargers ch on ch.id = pg_temp.sid(x.c) join public.sites s on s.id = ch.site_id;
update public.sessions set id_tag = private.id_tag(id) where id_tag is null;

insert into public.session_samples (session_id, at, power_kw, energy_kwh, soc)
select s.id, s.started_at + make_interval(mins => g), s.power_kw, round(s.kwh * g / extract(epoch from now() - s.started_at) * 60, 3),
       (s.soc - (s.kwh * (1 - g / (extract(epoch from now() - s.started_at) / 60))) / 0.6)::smallint
  from public.sessions s cross join generate_series(0, 120, 2) g
 where s.status = 'charging' and s.is_test and s.started_at + make_interval(mins => g) < now();
update public.session_samples set soc = greatest(5, least(100, soc));

insert into public.bookings (id, charger_id, connector_no, user_id, vehicle_id, starts_at, ends_at, status, session_id, created_by, created_at)
select pg_temp.sid(x.k), pg_temp.sid(x.c), 1, pg_temp.sid(x.u), (select id from public.vehicles v where v.user_id = pg_temp.sid(x.u) and v.is_default),
       x.at, x.at + make_interval(mins => x.mins), x.st::public.booking_status,
       case when x.k = 'b4' then pg_temp.sid('live-m1') end, pg_temp.sid(x.u), now() - interval '1 day'
  from (values
    ('b1', 'm3', 'priyan', now() + interval '25 minutes', 60, 'booked'),
    ('b2', 'm1', 'rahul', now() + interval '140 minutes', 45, 'booked'),
    ('b3', 'm2', 'fathima', date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' + interval '1 day 11 hours 30 minutes', 60, 'booked'),
    ('b4', 'm1', 'karthik', now() - interval '30 minutes', 60, 'started'),
    ('b5', 'm2', 'vignesh', now() - interval '150 minutes', 30, 'missed'),
    ('b6', 'a4', 'kiran', date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' + interval '1 day 9 hours', 90, 'booked'),
    ('b7', 'h1', 'ananya', now() + interval '90 minutes', 45, 'booked')
  ) x(k, c, u, at, mins, st);
update public.sessions set booking_id = pg_temp.sid('b4') where id = pg_temp.sid('live-m1');

-- ───────────── Feedback ─────────────

insert into public.reviews (charger_id, user_id, stars, text, reply, replied_by, replied_at, created_at) values
  (pg_temp.sid('m1'), pg_temp.sid('priyan'), 5, 'Easy to find on B2, charged while we watched a film.', null, null, null, now() - interval '10 hours'),
  (pg_temp.sid('m2'), pg_temp.sid('rahul'), 4, 'Good speed. Signs to the chargers could be bigger.', 'Thank you. New signs go up this week.', pg_temp.sid('kavya'), now() - interval '1 day', now() - interval '2 days'),
  (pg_temp.sid('m4'), pg_temp.sid('suresh'), 2, 'AC 4 was not working.', null, null, null, now() - interval '3 days'),
  (pg_temp.sid('h1'), pg_temp.sid('ananya'), 5, 'Charged during dinner, the valet plugged it in.', null, null, null, now() - interval '5 days'),
  (pg_temp.sid('h2'), pg_temp.sid('test'), 4, 'Quick and the guard showed me where to park.', null, null, null, now() - interval '6 days');

insert into public.reports (id, user_id, charger_id, problem, status, seen, created_at, closed_at) values
  (pg_temp.sid('t1'), pg_temp.sid('ganesh'), pg_temp.sid('m4'), 'stop', 'open', true, now() - interval '200 minutes', null),
  (pg_temp.sid('t2'), pg_temp.sid('nisha'), pg_temp.sid('m2'), 'start', 'answered', false, now() - interval '4 days', null),
  (pg_temp.sid('t3'), pg_temp.sid('test'), pg_temp.sid('h2'), 'amount', 'closed', true, now() - interval '8 days', now() - interval '7 days');
insert into public.report_messages (report_id, author, side, text, created_at) values
  (pg_temp.sid('t1'), pg_temp.sid('ganesh'), 'driver', 'The charger stopped by itself after 10 minutes.', now() - interval '200 minutes'),
  (pg_temp.sid('t2'), pg_temp.sid('nisha'), 'driver', 'I paid but the charge did not start.', now() - interval '4 days'),
  (pg_temp.sid('t2'), pg_temp.sid('kavya'), 'site', 'Sorry about that. The money went back the same day.', now() - interval '4 days' + interval '3 hours'),
  (pg_temp.sid('t3'), pg_temp.sid('test'), 'driver', 'I was charged for more kWh than the screen showed.', now() - interval '8 days'),
  (pg_temp.sid('t3'), pg_temp.sid('s-support'), 'waytara', 'We checked the charger''s meter: the screen rounds down. The amount was right.', now() - interval '7 days');

-- ───────────── Notices and the charger log ─────────────

insert into public.notifications (user_id, kind, title, body, data, read_at, created_at) values
  (pg_temp.sid('test'), 'access_given', 'You may charge at WayTara Office', 'Your number was added. The chargers are in the app.', '{}', now() - interval '30 days', now() - interval '35 days'),
  (pg_temp.sid('test'), 'charge_finished', 'Charge finished at Palm Court Hotel', '18.4 kWh · ₹368.00', '{}', null, now() - interval '6 days'),
  (pg_temp.sid('test'), 'report_answer', 'Your report was answered', 'We checked the charger''s meter: the screen rounds down.', '{}', null, now() - interval '7 days'),
  (pg_temp.sid('sanjay'), 'access_request', 'Rekha P asks for 10 kWh more', 'Their limit is used.', jsonb_build_object('site', pg_temp.sid('lakeview')), null, now() - interval '20 minutes'),
  (pg_temp.sid('sanjay'), 'charger_down', 'B2 · AC 4 has a fault', 'GroundFailure', jsonb_build_object('charger', pg_temp.sid('m4')), null, now() - interval '3 hours'),
  (pg_temp.sid('kavya'), 'charger_down', 'B2 · AC 4 has a fault', 'GroundFailure', jsonb_build_object('charger', pg_temp.sid('m4')), null, now() - interval '3 hours');

insert into public.charger_events (charger_id, at, kind, detail, by_user) values
  (pg_temp.sid('m4'), now() - interval '3 hours', 'status', '{"from": "available", "to": "faulted", "connector": 1, "error": "GroundFailure"}', null),
  (pg_temp.sid('m6'), now() - interval '40 minutes', 'offline', '{}', null),
  (pg_temp.sid('a3'), now() - interval '5 hours', 'settings', '{"down": "maintenance", "down_note": "Turned off by Sanjay R for cleaning"}', pg_temp.sid('sanjay'));

-- ───────────── A pretend hub for the sample chargers ─────────────
-- Until the simulator is connected, this answers start and stop orders for SAMPLE- chargers, reports their meters and keeps them
-- online (except B2 · AC 6, which shows an offline charger). A pretend car stays plugged in at every free sample charger, so Start works
-- there at once, from the app or the website; only real chargers (ZEV Point) wait for a real car. Removed with the sample data.

-- the pretend hub: only a few chargers have a car in them (one or two a place); the rest are free
create or replace function private.sample_hub_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare c record; se record; n record; t integer; m bigint; e numeric; soc integer; last_at timestamptz;
  plugged_ids text[] := array['SAMPLE-LV-DC1', 'SAMPLE-LV-AC4', 'SAMPLE-MH-BAY2', 'SAMPLE-PC-DC', 'SAMPLE-LV-SK1', 'SAMPLE-TN-CH-EA-1', 'SAMPLE-TN-CH-ECR-2', 'SAMPLE-TN-CH-PORUR-2', 'SAMPLE-TN-TRY-CBS-1', 'SAMPLE-TN-TRY-CHATHIRAM-1', 'SAMPLE-TN-TNJ-TEMPLE-1', 'SAMPLE-TN-TVR-2', 'SAMPLE-TN-NGP-2', 'SAMPLE-TN-CUD-1', 'SAMPLE-TN-VPM-2', 'SAMPLE-TN-KKR-3', 'SAMPLE-TN-TVM-3', 'SAMPLE-TN-VLR-CMC-2', 'SAMPLE-TN-VLR-FORT-2', 'SAMPLE-TN-PDK-3', 'SAMPLE-TN-CBE-BROOKEFIELDS-1', 'SAMPLE-TN-SLM-MALL-1', 'SAMPLE-TN-NMK-2', 'SAMPLE-TN-DPI-2', 'SAMPLE-TN-DPI-3', 'SAMPLE-TN-TVL-BUS-1', 'SAMPLE-TN-VNR-2', 'SAMPLE-TN-HW-AMBUR-1'];
begin
  for c in select ch.id, ch.ocpp_id from public.chargers ch where ch.ocpp_id like 'SAMPLE-%' and ch.ocpp_id <> 'SAMPLE-LV-AC6' and ch.ocpp_id not like '%-OFF' and ch.retired_at is null loop
    perform public.hub_heartbeat(c.ocpp_id);
    if c.ocpp_id = any(plugged_ids) then
      for n in select co.number from public.connectors co where co.charger_id = c.id and co.status = 'available' loop
        perform public.hub_status(c.ocpp_id, n.number, 'preparing');
      end loop;
    else
      -- a car that was "plugged in" before goes away, unless it is charging
      -- unless a test account just stood at it (sample_plug_in): that pretend car stays for 10 minutes
      for n in select co.number from public.connectors co where co.charger_id = c.id and co.status in ('preparing', 'finishing')
                 and not exists (select 1 from private.sample_plugs sp where sp.charger_id = c.id and sp.until > now()) loop
        perform public.hub_status(c.ocpp_id, n.number, 'available');
      end loop;
    end if;
  end loop;

  for c in select cmd.*, ch.ocpp_id from public.charger_commands cmd join public.chargers ch on ch.id = cmd.charger_id
            where cmd.status in ('queued', 'sent') and ch.ocpp_id like 'SAMPLE-%' order by cmd.created_at loop
    if c.kind = 'start' then
      if (select status from public.connectors where charger_id = c.charger_id and number = c.connector_no) in ('faulted', 'offline', 'unavailable') then
        perform public.hub_command_result(c.id, false, 'Rejected');
        continue;
      end if;
      update public.sessions set status = 'starting' where id = c.session_id and status = 'pending';
      t := coalesce((select max(ocpp_transaction_id) from public.sessions where charger_id = c.charger_id), 0) + 1;
      m := coalesce((select max(coalesce(meter_stop_wh, meter_start_wh + (kwh * 1000)::bigint)) from public.sessions where charger_id = c.charger_id), 1000000);
      perform public.hub_status(c.ocpp_id, c.connector_no, 'charging');
      perform public.hub_session_start(c.ocpp_id, c.connector_no, t, m, c.params ->> 'id_tag', now());
    elsif c.kind = 'stop' then
      select * into se from public.sessions where id = c.session_id;
      if se.ocpp_transaction_id is not null then
        perform public.hub_session_stop(c.ocpp_id, se.ocpp_transaction_id, se.meter_start_wh + (se.kwh * 1000)::bigint, now(), 'Remote');
      end if;
      perform public.hub_status(c.ocpp_id, c.connector_no, case when c.ocpp_id = any(plugged_ids) then 'preparing' else 'available' end::public.charger_status);
      update public.charger_commands set status = 'done', done_at = now() where id = c.id and status <> 'done';
    else
      perform public.hub_command_result(c.id, true, 'Accepted');
    end if;
  end loop;

  for se in select s.*, ch.ocpp_id, ch.power_kw max_kw from public.sessions s join public.chargers ch on ch.id = s.charger_id
             where s.status = 'charging' and ch.ocpp_id like 'SAMPLE-%' loop
    last_at := coalesce((select max(at) from public.session_samples where session_id = se.id), se.started_at);
    -- like a real charger with the hub's stop on time: it never runs past the stop point
    e := least(se.kwh + coalesce(se.power_kw, se.max_kw * 0.8) * extract(epoch from now() - last_at) / 3600,
               coalesce(private.stop_kwh(se.id), 1e9));
    -- the battery climbs 1% every 30 s, however often the tick runs
    soc := least(100, greatest(coalesce(se.soc, 30), 30 + floor(extract(epoch from now() - se.started_at) / 30)::integer));
    perform public.hub_sample(se.ocpp_id, se.ocpp_transaction_id, now(), se.meter_start_wh + (e * 1000)::bigint,
                              coalesce(se.power_kw, round(se.max_kw * 0.8, 1)), soc::smallint);
    if e >= coalesce(private.stop_kwh(se.id), 1e9) then
      perform public.hub_session_stop(se.ocpp_id, se.ocpp_transaction_id, se.meter_start_wh + (e * 1000)::bigint, now(), 'target');
      perform public.hub_status(se.ocpp_id, se.connector_no, case when se.ocpp_id = any(plugged_ids) then 'preparing' else 'available' end::public.charger_status);
    elsif soc >= 100 then
      perform public.hub_session_stop(se.ocpp_id, se.ocpp_transaction_id, se.meter_start_wh + (e * 1000)::bigint, now(), 'EVDisconnected');
      perform public.hub_status(se.ocpp_id, se.connector_no, case when se.ocpp_id = any(plugged_ids) then 'preparing' else 'available' end::public.charger_status);
    end if;
  end loop;
end $$;

-- smart sockets: a plain 3-pin socket, 16 A, about 3.3 kW, its own price; kWh are measured like any charger
insert into public.chargers (id, site_id, code, name, ocpp_id, make, model, serial_no, firmware, current, power_kw, mount, price_per_kwh, booking_enabled, is_public, status)
select private.sample_id(x.k), s.id, x.code, x.name, x.ocpp, 'WayTara', 'Smart Socket 16A', 'SN-' || x.code, '1.0.0', 'ac', 3.3, 'wall', x.price, false, true, 'available'
from (values ('m7', private.sample_id('lakeview'), '410107', 'B2 · Socket 1', 'SAMPLE-LV-SK1', 10.00),
             ('a5', private.sample_id('marina'), '420105', 'Visitors · Socket', 'SAMPLE-MH-SK1', 9.00)) x(k, site, code, name, ocpp, price)
join public.sites s on s.id = x.site
on conflict do nothing;
insert into public.connectors (charger_id, number, type, max_kw, status, plugged)
select c.id, 1, 'socket_16a', 3.3, 'available', false from public.chargers c where c.ocpp_id in ('SAMPLE-LV-SK1', 'SAMPLE-MH-SK1')
on conflict do nothing;


do $outer$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('charge-sample-hub', '5 seconds', $$select private.sample_hub_tick()$$);
  end if;
end $outer$;


-- ═════════════ Tamil Nadu network (added 2026-12-24) ═════════════
-- 75 sites in all 38 districts and on the main highways; 4 owners (multi-site and single-site), a manager and an operator.
-- Pins: Ola Maps geocoding of each landmark where it matched, else the landmark's known position.
insert into public.customers (id, name, legal_name, gstin, billing_address, email, phone, status, is_sample) values
  (pg_temp.sid('c-tn-net'), 'WayTara Charge Network', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 'Chennai 600004', 'network@waytara.example', pg_temp.ph('kavitha'), 'active', true),
  (pg_temp.sid('c-tn-kovai'), 'Kovai EV Hub', 'Kovai EV Hub Pvt Ltd (sample)', '33KOVAI5678K1Z2', 'Avinashi Road, Coimbatore 641018', 'hello@kovaiev.example', pg_temp.ph('ganesh'), 'active', true),
  (pg_temp.sid('c-tn-south'), 'Southern Highway Chargers', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 'Bypass Road, Madurai 625010', 'ops@southhwy.example', pg_temp.ph('anitha'), 'active', true),
  (pg_temp.sid('c-tn-resort'), 'Sea Breeze Resort', 'Sea Breeze Hospitality Pvt Ltd (sample)', '33SEABR3456R1Z4', 'ECR, Mahabalipuram 603104', 'stay@seabreeze.example', pg_temp.ph('rohit'), 'active', true);
insert into public.customer_owners (customer_id, phone, name) values
  (pg_temp.sid('c-tn-net'), pg_temp.ph('kavitha'), 'Kavitha L'),
  (pg_temp.sid('c-tn-kovai'), pg_temp.ph('ganesh'), 'Ganesh P'),
  (pg_temp.sid('c-tn-south'), pg_temp.ph('anitha'), 'Anitha S'),
  (pg_temp.sid('c-tn-resort'), pg_temp.ph('rohit'), 'Rohit M');
insert into public.sites (id, customer_id, name, kind, address, area, pincode, lat, lng, open_from, open_to, facilities, update_text, listing,
                          seller_name, seller_gstin, gst_rate, test_mode) values
  (pg_temp.sid('tn:ch-phoenix'), pg_temp.sid('c-tn-net'), 'Phoenix Marketcity', 'mall', 'Velachery, Chennai, Tamil Nadu', 'Velachery', '600042', 12.990535, 80.216278, 600, 1320, '{restroom,cafe,food,shop,wifi,parking,cctv,wheelchair}', 'Chargers are on basement level P1, near lift lobby C.', 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:ch-ea'), pg_temp.sid('c-tn-net'), 'Express Avenue Mall', 'mall', 'Royapettah, Chennai, Tamil Nadu', 'Royapettah', '600014', 13.059190, 80.264055, 600, 1320, '{restroom,cafe,food,shop,wifi,parking,cctv,wheelchair}', 'Basement 2, EV bays next to ramp B.', 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:ch-vr'), pg_temp.sid('c-tn-net'), 'VR Chennai', 'mall', 'Anna Nagar, Chennai, Tamil Nadu', 'Anna Nagar', '600040', 13.080228, 80.196655, 600, 1320, '{restroom,cafe,food,shop,wifi,parking,cctv}', 'Level B1, follow the green EV signs.', 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:ch-airport'), pg_temp.sid('c-tn-net'), 'Chennai Airport Car Park', 'public', 'Meenambakkam, Chennai, Tamil Nadu', 'Meenambakkam', '600027', 12.986030, 80.164618, null, null, '{restroom,food,parking,cctv,security,wheelchair}', 'Multi-level car park, level 1. Parking is charged separately.', 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:ch-tidel'), pg_temp.sid('c-tn-net'), 'Tidel Park', 'it_park', 'Taramani, Chennai, Tamil Nadu', 'Taramani', '600113', 12.989185, 80.248592, null, null, '{restroom,cafe,food,parking,cctv,security}', 'Visitor parking, gate 2.', 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:ch-dlf'), pg_temp.sid('c-tn-net'), 'DLF Cybercity', 'it_park', 'Manapakkam, Chennai, Tamil Nadu', 'Manapakkam', '600089', 13.021706, 80.174481, null, null, '{restroom,cafe,food,parking,cctv,security}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:ch-omr'), pg_temp.sid('c-tn-net'), 'OMR Charging Hub', 'public', 'Sholinganallur, Chennai, Tamil Nadu', 'Sholinganallur', '600119', 12.900999, 80.227900, null, null, '{restroom,cafe,parking,cctv}', 'Next to the Sholinganallur signal, service road.', 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:ch-ecr'), pg_temp.sid('c-tn-net'), 'ECR Food Court', 'restaurant', 'Neelankarai, Chennai, Tamil Nadu', 'Neelankarai', '600115', 12.946087, 80.249210, 420, 1380, '{restroom,food,cafe,parking,drinking_water}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:ch-tnagar'), pg_temp.sid('c-tn-net'), 'Pondy Bazaar Parking', 'public', 'T. Nagar, Chennai, Tamil Nadu', 'T. Nagar', '600017', 13.041799, 80.234107, 540, 1290, '{parking,cctv,shop,food}', 'Multi-level parking, ground floor.', 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:ch-central'), pg_temp.sid('c-tn-net'), 'Chennai Central Parking', 'public', 'Park Town, Chennai, Tamil Nadu', 'Park Town', '600003', 13.082599, 80.270690, null, null, '{restroom,food,parking,cctv,security,wheelchair}', 'East gate car park.', 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:ch-cmbt'), pg_temp.sid('c-tn-net'), 'Koyambedu Bus Terminus', 'public', 'Koyambedu, Chennai, Tamil Nadu', 'Koyambedu', '600107', 13.066598, 80.206493, null, null, '{restroom,food,parking,cctv,drinking_water}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:ch-besant'), pg_temp.sid('c-tn-net'), 'Besant Nagar Beach Parking', 'public', 'Besant Nagar, Chennai, Tamil Nadu', 'Besant Nagar', '600090', 12.998622, 80.270812, 360, 1320, '{food,cafe,parking,drinking_water}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:ch-porur'), pg_temp.sid('c-tn-net'), 'Porur Junction', 'public', 'Porur, Chennai, Tamil Nadu', 'Porur', '600116', 13.034581, 80.155925, null, null, '{restroom,cafe,parking,cctv}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:ch-tambaram'), pg_temp.sid('c-tn-net'), 'Tambaram Station Parking', 'public', 'Tambaram, Chennai, Tamil Nadu', 'Tambaram', '600045', 12.925943, 80.117777, null, null, '{restroom,food,parking,cctv}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:try-cbs'), pg_temp.sid('c-tn-net'), 'Trichy Central Bus Stand', 'public', 'Cantonment, Tiruchirappalli, Tamil Nadu', 'Cantonment', '620001', 10.796642, 78.680641, null, null, '{restroom,food,parking,drinking_water}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:try-chathiram'), pg_temp.sid('c-tn-net'), 'Chathiram Bus Stand', 'public', 'Chathiram, Tiruchirappalli, Tamil Nadu', 'Chathiram', '620002', 10.832743, 78.692940, null, null, '{restroom,food,parking}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:try-airport'), pg_temp.sid('c-tn-net'), 'Trichy Airport', 'public', 'Airport, Tiruchirappalli, Tamil Nadu', 'Airport', '620007', 10.766466, 78.710144, null, null, '{restroom,cafe,parking,cctv,security}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:tnj-temple'), pg_temp.sid('c-tn-net'), 'Big Temple Parking', 'public', 'Thanjavur, Tamil Nadu', 'Thanjavur', '613001', 10.783682, 79.132408, 360, 1260, '{restroom,food,parking,drinking_water}', 'Tourist bus and car park, south side.', 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:tnj-bus'), pg_temp.sid('c-tn-net'), 'Thanjavur New Bus Stand', 'public', 'Thanjavur, Tamil Nadu', 'Thanjavur', '613005', 10.759933, 79.105911, null, null, '{restroom,food,parking}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:tvr'), pg_temp.sid('c-tn-net'), 'Tiruvarur Town', 'public', 'Tiruvarur, Tamil Nadu', 'Tiruvarur', '610001', 10.766075, 79.634399, null, null, '{restroom,food,parking}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:ngp'), pg_temp.sid('c-tn-net'), 'Velankanni Parking', 'public', 'Velankanni, Nagapattinam, Tamil Nadu', 'Velankanni', '611111', 10.680264, 79.850765, null, null, '{restroom,food,parking,drinking_water}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:mdt'), pg_temp.sid('c-tn-net'), 'Mayiladuthurai Town', 'public', 'Mayiladuthurai, Tamil Nadu', 'Mayiladuthurai', '609001', 11.099160, 79.651588, null, null, '{restroom,food,parking}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:pmb'), pg_temp.sid('c-tn-net'), 'Perambalur Bypass', 'public', 'Perambalur, Tamil Nadu', 'Perambalur', '621212', 11.235270, 78.881916, null, null, '{restroom,food,parking}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:ari'), pg_temp.sid('c-tn-net'), 'Ariyalur Town', 'public', 'Ariyalur, Tamil Nadu', 'Ariyalur', '621704', 11.136250, 79.077315, null, null, '{restroom,parking}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:cud'), pg_temp.sid('c-tn-net'), 'Cuddalore Silver Beach', 'public', 'Cuddalore, Tamil Nadu', 'Cuddalore', '607001', 11.739544, 79.785671, 360, 1320, '{food,parking,drinking_water}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:vpm'), pg_temp.sid('c-tn-net'), 'Villupuram Town', 'public', 'Villupuram, Tamil Nadu', 'Villupuram', '605602', 11.930287, 79.481598, null, null, '{restroom,food,parking}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:kkr'), pg_temp.sid('c-tn-net'), 'Kallakurichi Town', 'public', 'Kallakurichi, Tamil Nadu', 'Kallakurichi', '606202', 11.738631, 78.965001, null, null, '{restroom,parking}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:tvm'), pg_temp.sid('c-tn-net'), 'Annamalaiyar Temple Parking', 'public', 'Tiruvannamalai, Tamil Nadu', 'Tiruvannamalai', '606601', 12.231050, 79.069769, 300, 1320, '{restroom,food,parking,drinking_water}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:vlr-cmc'), pg_temp.sid('c-tn-net'), 'CMC Hospital Parking', 'hospital', 'Vellore, Tamil Nadu', 'Vellore', '632004', 12.924304, 79.135514, null, null, '{restroom,food,cafe,parking,cctv,security,wheelchair}', 'Visitor car park, Ida Scudder Road.', 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:vlr-fort'), pg_temp.sid('c-tn-net'), 'Vellore Fort Parking', 'public', 'Vellore, Tamil Nadu', 'Vellore', '632004', 12.920642, 79.133121, 480, 1200, '{restroom,parking}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:rpt'), pg_temp.sid('c-tn-net'), 'Ranipet SIPCOT', 'public', 'Ranipet, Tamil Nadu', 'Ranipet', '632403', 12.955528, 79.302329, null, null, '{restroom,food,parking}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:tpt'), pg_temp.sid('c-tn-net'), 'Tirupathur Town', 'public', 'Tirupathur, Tamil Nadu', 'Tirupathur', '635601', 12.497064, 78.568823, null, null, '{restroom,parking}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:kpm'), pg_temp.sid('c-tn-net'), 'Kanchipuram Temple Parking', 'public', 'Kanchipuram, Tamil Nadu', 'Kanchipuram', '631501', 12.848601, 79.700031, 360, 1260, '{restroom,food,parking}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:cgl'), pg_temp.sid('c-tn-net'), 'Mahindra World City', 'it_park', 'Chengalpattu, Tamil Nadu', 'Chengalpattu', '603004', 12.737123, 80.014458, null, null, '{restroom,cafe,food,parking,cctv,security}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:tlr'), pg_temp.sid('c-tn-net'), 'Tiruvallur Town', 'public', 'Tiruvallur, Tamil Nadu', 'Tiruvallur', '602001', 13.127543, 79.910564, null, null, '{restroom,parking}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:pdk'), pg_temp.sid('c-tn-net'), 'Pudukkottai Town', 'public', 'Pudukkottai, Tamil Nadu', 'Pudukkottai', '622001', 10.377654, 78.814018, null, null, '{restroom,food,parking}', null, 'public', 'WayTara Charge Network (sample)', '33WTCNW1234N1Z1', 18, true),
  (pg_temp.sid('tn:cbe-brookefields'), pg_temp.sid('c-tn-kovai'), 'Brookefields Mall', 'mall', 'R.S. Puram, Coimbatore, Tamil Nadu', 'R.S. Puram', '641001', 11.008445, 76.959516, 600, 1320, '{restroom,cafe,food,shop,wifi,parking,cctv,wheelchair}', 'Basement 1, EV corner near exit 2.', 'public', 'Kovai EV Hub Pvt Ltd (sample)', '33KOVAI5678K1Z2', 18, true),
  (pg_temp.sid('tn:cbe-prozone'), pg_temp.sid('c-tn-kovai'), 'Prozone Mall', 'mall', 'Saravanampatti, Coimbatore, Tamil Nadu', 'Saravanampatti', '641035', 11.055793, 76.993512, 600, 1320, '{restroom,cafe,food,shop,parking,cctv}', null, 'public', 'Kovai EV Hub Pvt Ltd (sample)', '33KOVAI5678K1Z2', 18, true),
  (pg_temp.sid('tn:cbe-airport'), pg_temp.sid('c-tn-kovai'), 'Coimbatore Airport', 'public', 'Peelamedu, Coimbatore, Tamil Nadu', 'Peelamedu', '641014', 11.032385, 77.041130, null, null, '{restroom,cafe,parking,cctv,security}', null, 'public', 'Kovai EV Hub Pvt Ltd (sample)', '33KOVAI5678K1Z2', 18, true),
  (pg_temp.sid('tn:tpr'), pg_temp.sid('c-tn-kovai'), 'Tiruppur Old Bus Stand', 'public', 'Tiruppur, Tamil Nadu', 'Tiruppur', '641601', 11.100166, 77.348592, null, null, '{restroom,food,parking}', null, 'public', 'Kovai EV Hub Pvt Ltd (sample)', '33KOVAI5678K1Z2', 18, true),
  (pg_temp.sid('tn:erd'), pg_temp.sid('c-tn-kovai'), 'Erode Central Bus Stand', 'public', 'Erode, Tamil Nadu', 'Erode', '638001', 11.347751, 77.719914, null, null, '{restroom,food,parking}', null, 'public', 'Kovai EV Hub Pvt Ltd (sample)', '33KOVAI5678K1Z2', 18, true),
  (pg_temp.sid('tn:ooty'), pg_temp.sid('c-tn-kovai'), 'Ooty Botanical Garden Parking', 'public', 'Ooty, The Nilgiris, Tamil Nadu', 'Ooty', '643001', 11.410201, 76.695200, 420, 1140, '{restroom,food,parking,drinking_water}', 'Hill station: charge before the climb back.', 'public', 'Kovai EV Hub Pvt Ltd (sample)', '33KOVAI5678K1Z2', 18, true),
  (pg_temp.sid('tn:slm-bus'), pg_temp.sid('c-tn-kovai'), 'Salem New Bus Stand', 'public', 'Salem, Tamil Nadu', 'Salem', '636004', 11.673719, 78.128205, null, null, '{restroom,food,parking}', null, 'public', 'Kovai EV Hub Pvt Ltd (sample)', '33KOVAI5678K1Z2', 18, true),
  (pg_temp.sid('tn:slm-mall'), pg_temp.sid('c-tn-kovai'), 'Salem Junction Car Park', 'public', 'Suramangalam, Salem, Tamil Nadu', 'Suramangalam', '636005', 11.671148, 78.113944, null, null, '{restroom,parking,cctv}', null, 'public', 'Kovai EV Hub Pvt Ltd (sample)', '33KOVAI5678K1Z2', 18, true),
  (pg_temp.sid('tn:nmk'), pg_temp.sid('c-tn-kovai'), 'Namakkal Fort Road', 'public', 'Namakkal, Tamil Nadu', 'Namakkal', '637001', 11.220290, 78.164474, null, null, '{restroom,food,parking}', null, 'public', 'Kovai EV Hub Pvt Ltd (sample)', '33KOVAI5678K1Z2', 18, true),
  (pg_temp.sid('tn:krr'), pg_temp.sid('c-tn-kovai'), 'Karur Bus Stand', 'public', 'Karur, Tamil Nadu', 'Karur', '639001', 10.959933, 78.075037, null, null, '{restroom,food,parking}', null, 'public', 'Kovai EV Hub Pvt Ltd (sample)', '33KOVAI5678K1Z2', 18, true),
  (pg_temp.sid('tn:dpi'), pg_temp.sid('c-tn-kovai'), 'Dharmapuri Town', 'public', 'Dharmapuri, Tamil Nadu', 'Dharmapuri', '636701', 12.133412, 78.162358, null, null, '{restroom,parking}', null, 'public', 'Kovai EV Hub Pvt Ltd (sample)', '33KOVAI5678K1Z2', 18, true),
  (pg_temp.sid('tn:kgi'), pg_temp.sid('c-tn-kovai'), 'Krishnagiri Town', 'public', 'Krishnagiri, Tamil Nadu', 'Krishnagiri', '635001', 12.529158, 78.217894, null, null, '{restroom,food,parking}', null, 'public', 'Kovai EV Hub Pvt Ltd (sample)', '33KOVAI5678K1Z2', 18, true),
  (pg_temp.sid('tn:hosur'), pg_temp.sid('c-tn-kovai'), 'Hosur Highway Plaza', 'public', 'Hosur, Krishnagiri, Tamil Nadu', 'Hosur', '635109', 12.719993, 77.847786, null, null, '{restroom,food,cafe,parking,cctv}', 'Last fast charger before Bengaluru.', 'public', 'Kovai EV Hub Pvt Ltd (sample)', '33KOVAI5678K1Z2', 18, true),
  (pg_temp.sid('tn:mdu-bus'), pg_temp.sid('c-tn-south'), 'Mattuthavani Bus Stand', 'public', 'Mattuthavani, Madurai, Tamil Nadu', 'Mattuthavani', '625007', 9.944610, 78.156277, null, null, '{restroom,food,parking,drinking_water}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:mdu-junction'), pg_temp.sid('c-tn-south'), 'Madurai Junction Parking', 'public', 'Madurai, Tamil Nadu', 'Madurai', '625001', 9.920339, 78.109596, null, null, '{restroom,food,parking,cctv,security}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:mdu-airport'), pg_temp.sid('c-tn-south'), 'Madurai Airport', 'public', 'Avaniyapuram, Madurai, Tamil Nadu', 'Avaniyapuram', '625022', 9.834659, 78.093719, null, null, '{restroom,cafe,parking,cctv}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:dgl'), pg_temp.sid('c-tn-south'), 'Dindigul Bus Stand', 'public', 'Dindigul, Tamil Nadu', 'Dindigul', '624001', 10.362411, 77.969235, null, null, '{restroom,food,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:tvl'), pg_temp.sid('c-tn-south'), 'Tirunelveli Junction', 'public', 'Tirunelveli, Tamil Nadu', 'Tirunelveli', '627001', 8.731260, 77.708537, null, null, '{restroom,food,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:tvl-bus'), pg_temp.sid('c-tn-south'), 'Vannarpettai Bus Stand', 'public', 'Palayamkottai, Tirunelveli, Tamil Nadu', 'Palayamkottai', '627003', 8.703211, 77.727648, null, null, '{restroom,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:tut'), pg_temp.sid('c-tn-south'), 'Thoothukudi Beach Road', 'public', 'Thoothukudi, Tamil Nadu', 'Thoothukudi', '628001', 8.810415, 78.137543, null, null, '{restroom,food,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:ngl'), pg_temp.sid('c-tn-south'), 'Nagercoil Vadasery', 'public', 'Nagercoil, Kanniyakumari, Tamil Nadu', 'Nagercoil', '629001', 8.191274, 77.428541, null, null, '{restroom,food,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:kny'), pg_temp.sid('c-tn-south'), 'Kanyakumari Sunset Point', 'public', 'Kanyakumari, Kanniyakumari, Tamil Nadu', 'Kanyakumari', '629702', 8.088299, 77.538426, 330, 1260, '{restroom,food,parking,drinking_water}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:vnr'), pg_temp.sid('c-tn-south'), 'Sivakasi Town', 'public', 'Sivakasi, Virudhunagar, Tamil Nadu', 'Sivakasi', '626123', 9.447153, 77.802131, null, null, '{restroom,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:theni'), pg_temp.sid('c-tn-south'), 'Theni Bus Stand', 'public', 'Theni, Tamil Nadu', 'Theni', '625531', 10.010400, 77.476806, null, null, '{restroom,food,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:tks'), pg_temp.sid('c-tn-south'), 'Courtallam Falls Parking', 'public', 'Courtallam, Tenkasi, Tamil Nadu', 'Courtallam', '627802', 8.930674, 77.270319, 360, 1200, '{restroom,food,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:rmd'), pg_temp.sid('c-tn-south'), 'Rameswaram Temple Parking', 'public', 'Rameswaram, Ramanathapuram, Tamil Nadu', 'Rameswaram', '623526', 9.289115, 79.317202, 300, 1260, '{restroom,food,parking,drinking_water}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:kkd'), pg_temp.sid('c-tn-south'), 'Karaikudi Town', 'public', 'Karaikudi, Sivaganga, Tamil Nadu', 'Karaikudi', '630001', 10.073180, 78.783355, null, null, '{restroom,food,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:hw-vikravandi'), pg_temp.sid('c-tn-south'), 'Vikravandi Toll Food Plaza', 'restaurant', 'Vikravandi (NH 32), Villupuram, Tamil Nadu', 'Vikravandi (NH 32)', '605652', 12.024321, 79.537763, null, null, '{restroom,food,cafe,parking,drinking_water}', 'Chennai to Trichy side, food court parking.', 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:hw-madhuranthakam'), pg_temp.sid('c-tn-south'), 'Madhuranthakam Highway Stop', 'restaurant', 'Madhuranthakam (NH 32), Chengalpattu, Tamil Nadu', 'Madhuranthakam (NH 32)', '603306', 12.477407, 79.859091, null, null, '{restroom,food,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:hw-ulundurpet'), pg_temp.sid('c-tn-south'), 'Ulundurpet Food Plaza', 'restaurant', 'Ulundurpet (NH 38), Kallakurichi, Tamil Nadu', 'Ulundurpet (NH 38)', '606107', 11.689192, 79.290568, null, null, '{restroom,food,cafe,parking}', 'Half-way between Chennai and Trichy.', 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:hw-sriperumbudur'), pg_temp.sid('c-tn-south'), 'Sriperumbudur Highway Plaza', 'restaurant', 'Sriperumbudur (NH 48), Kanchipuram, Tamil Nadu', 'Sriperumbudur (NH 48)', '602105', 12.962834, 79.945067, null, null, '{restroom,food,cafe,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:hw-walajapet'), pg_temp.sid('c-tn-south'), 'Walajapet Toll Food Court', 'restaurant', 'Walajapet (NH 48), Ranipet, Tamil Nadu', 'Walajapet (NH 48)', '632513', 12.910886, 79.401141, null, null, '{restroom,food,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:hw-ambur'), pg_temp.sid('c-tn-south'), 'Ambur Biryani Stop', 'restaurant', 'Ambur (NH 48), Tirupathur, Tamil Nadu', 'Ambur (NH 48)', '635802', 12.782800, 78.719800, 600, 1380, '{restroom,food,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:hw-perundurai'), pg_temp.sid('c-tn-south'), 'Perundurai Highway Stop', 'restaurant', 'Perundurai (NH 544), Erode, Tamil Nadu', 'Perundurai (NH 544)', '638052', 11.276034, 77.581581, null, null, '{restroom,food,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:hw-avinashi'), pg_temp.sid('c-tn-south'), 'Avinashi Food Court', 'restaurant', 'Avinashi (NH 544), Tiruppur, Tamil Nadu', 'Avinashi (NH 544)', '641654', 11.192469, 77.268784, null, null, '{restroom,food,cafe,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:hw-viralimalai'), pg_temp.sid('c-tn-south'), 'Viralimalai Highway Stop', 'restaurant', 'Viralimalai (NH 38), Pudukkottai, Tamil Nadu', 'Viralimalai (NH 38)', '621316', 10.603796, 78.544184, null, null, '{restroom,food,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:hw-melur'), pg_temp.sid('c-tn-south'), 'Melur Bypass', 'public', 'Melur (NH 38), Madurai, Tamil Nadu', 'Melur (NH 38)', '625106', 10.035503, 78.338889, null, null, '{restroom,parking}', null, 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:hw-kovilpatti'), pg_temp.sid('c-tn-south'), 'Kovilpatti Highway Stop', 'restaurant', 'Kovilpatti (NH 44), Thoothukudi, Tamil Nadu', 'Kovilpatti (NH 44)', '628501', 9.175589, 77.868422, null, null, '{restroom,food,parking}', 'Famous for kadalai mittai: take a box home.', 'public', 'Southern Highway Chargers LLP (sample)', '33SHCLL9012S1Z3', 18, true),
  (pg_temp.sid('tn:sea-breeze'), pg_temp.sid('c-tn-resort'), 'Sea Breeze Resort', 'hotel', 'Mahabalipuram (ECR), Chengalpattu, Tamil Nadu', 'Mahabalipuram (ECR)', '603104', 12.618956, 80.198288, null, null, '{restroom,cafe,food,wifi,parking,cctv,security}', 'Guests: the AC chargers are in the resort car park; the fast charger at the gate is open to all.', 'public', 'Sea Breeze Hospitality Pvt Ltd (sample)', '33SEABR3456R1Z4', 18, true);
insert into public.chargers (id, site_id, code, name, ocpp_id, make, model, serial_no, firmware, current, power_kw, mount, price_per_kwh, booking_enabled,
                             is_public, open_from, open_to, status, down, down_note, back_text, error_code, last_heard_at) values
  (pg_temp.sid('tn:ch-phoenix-1'), pg_temp.sid('tn:ch-phoenix'), '500101', 'DC 1', 'SAMPLE-TN-CH-PHOENIX-1', 'Exicom', 'Harmony Boost 60', 'SN-500101', '1.0.0', 'dc', 60, 'stand', 23, true, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-phoenix-2'), pg_temp.sid('tn:ch-phoenix'), '500102', 'DC 2', 'SAMPLE-TN-CH-PHOENIX-2', 'Exicom', 'Harmony Boost 60', 'SN-500102', '1.0.0', 'dc', 60, 'stand', 21, true, true, 600, 1320, 'available', 'maintenance', 'Turned off for servicing', 'Back in about 2 hours', null, now()),
  (pg_temp.sid('tn:ch-phoenix-3'), pg_temp.sid('tn:ch-phoenix'), '500103', 'AC 1', 'SAMPLE-TN-CH-PHOENIX-3', 'Delta', 'AC Max 22', 'SN-500103', '1.0.0', 'ac', 22, 'wall', 16, false, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-phoenix-4'), pg_temp.sid('tn:ch-phoenix'), '500104', 'AC 2', 'SAMPLE-TN-CH-PHOENIX-4', 'Delta', 'AC Max 22', 'SN-500104', '1.0.0', 'ac', 22, 'wall', 16, false, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-phoenix-5'), pg_temp.sid('tn:ch-phoenix'), '500105', 'Socket 1', 'SAMPLE-TN-CH-PHOENIX-5', 'WayTara', 'Smart Socket 16A', 'SN-500105', '1.0.0', 'ac', 3.3, 'wall', 9, false, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-ea-1'), pg_temp.sid('tn:ch-ea'), '500106', 'DC 1', 'SAMPLE-TN-CH-EA-1', 'Exicom', 'Harmony Boost 60', 'SN-500106', '1.0.0', 'dc', 60, 'stand', 21, true, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-ea-2'), pg_temp.sid('tn:ch-ea'), '500107', 'DC 2', 'SAMPLE-TN-CH-EA-2', 'Exicom', 'Harmony Boost 60', 'SN-500107', '1.0.0', 'dc', 60, 'stand', 22, true, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-ea-3'), pg_temp.sid('tn:ch-ea'), '500108', 'AC 1', 'SAMPLE-TN-CH-EA-3-OFF', 'Delta', 'AC Max 22', 'SN-500108', '1.0.0', 'ac', 22, 'wall', 18, false, true, 600, 1320, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:ch-ea-4'), pg_temp.sid('tn:ch-ea'), '500109', 'AC 2', 'SAMPLE-TN-CH-EA-4', 'Delta', 'AC Max 22', 'SN-500109', '1.0.0', 'ac', 22, 'wall', 16, false, true, 600, 1320, 'available', 'maintenance', 'Turned off for servicing', 'Back tomorrow, 10 am', null, now()),
  (pg_temp.sid('tn:ch-ea-5'), pg_temp.sid('tn:ch-ea'), '500110', 'Socket 1', 'SAMPLE-TN-CH-EA-5', 'WayTara', 'Smart Socket 16A', 'SN-500110', '1.0.0', 'ac', 3.3, 'wall', 10, false, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-vr-1'), pg_temp.sid('tn:ch-vr'), '500111', 'DC 1', 'SAMPLE-TN-CH-VR-1', 'Exicom', 'Harmony Boost 60', 'SN-500111', '1.0.0', 'dc', 60, 'stand', 21, true, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-vr-2'), pg_temp.sid('tn:ch-vr'), '500112', 'DC 2', 'SAMPLE-TN-CH-VR-2', 'Exicom', 'Harmony Boost 60', 'SN-500112', '1.0.0', 'dc', 60, 'stand', 23, true, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-vr-3'), pg_temp.sid('tn:ch-vr'), '500113', 'AC 1', 'SAMPLE-TN-CH-VR-3', 'Delta', 'AC Max 22', 'SN-500113', '1.0.0', 'ac', 22, 'wall', 18, false, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-vr-4'), pg_temp.sid('tn:ch-vr'), '500114', 'AC 2', 'SAMPLE-TN-CH-VR-4', 'Delta', 'AC Max 22', 'SN-500114', '1.0.0', 'ac', 22, 'wall', 17, false, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-vr-5'), pg_temp.sid('tn:ch-vr'), '500115', 'Socket 1', 'SAMPLE-TN-CH-VR-5', 'WayTara', 'Smart Socket 16A', 'SN-500115', '1.0.0', 'ac', 3.3, 'wall', 10, false, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-airport-1'), pg_temp.sid('tn:ch-airport'), '500116', 'DC 1', 'SAMPLE-TN-CH-AIRPORT-1', 'Delta', 'DC City 120', 'SN-500116', '1.0.0', 'dc', 120, 'stand', 25, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-airport-2'), pg_temp.sid('tn:ch-airport'), '500117', 'DC 2', 'SAMPLE-TN-CH-AIRPORT-2', 'Exicom', 'Harmony Boost 60', 'SN-500117', '1.0.0', 'dc', 60, 'stand', 21, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-airport-3'), pg_temp.sid('tn:ch-airport'), '500118', 'AC 1', 'SAMPLE-TN-CH-AIRPORT-3', 'Delta', 'AC Max 22', 'SN-500118', '1.0.0', 'ac', 22, 'wall', 16, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-airport-4'), pg_temp.sid('tn:ch-airport'), '500119', 'AC 2', 'SAMPLE-TN-CH-AIRPORT-4', 'Delta', 'AC Max 22', 'SN-500119', '1.0.0', 'ac', 22, 'wall', 16, false, true, null, null, 'available', 'maintenance', 'Turned off for servicing', 'Back tomorrow, 10 am', null, now()),
  (pg_temp.sid('tn:ch-tidel-1'), pg_temp.sid('tn:ch-tidel'), '500120', 'DC 1', 'SAMPLE-TN-CH-TIDEL-1', 'Tata Power', 'EZ Charge 30', 'SN-500120', '1.0.0', 'dc', 30, 'stand', 21, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-tidel-2'), pg_temp.sid('tn:ch-tidel'), '500121', 'AC 1 · staff only', 'SAMPLE-TN-CH-TIDEL-2', 'Delta', 'AC Max 22', 'SN-500121', '1.0.0', 'ac', 22, 'wall', 17, false, false, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-tidel-3'), pg_temp.sid('tn:ch-tidel'), '500122', 'AC 2', 'SAMPLE-TN-CH-TIDEL-3', 'Tata Power', 'EZ Home 7.4', 'SN-500122', '1.0.0', 'ac', 7.4, 'wall', 14, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-dlf-1'), pg_temp.sid('tn:ch-dlf'), '500123', 'DC 1', 'SAMPLE-TN-CH-DLF-1', 'Tata Power', 'EZ Charge 30', 'SN-500123', '1.0.0', 'dc', 30, 'stand', 20, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-dlf-2'), pg_temp.sid('tn:ch-dlf'), '500124', 'AC 1 · staff only', 'SAMPLE-TN-CH-DLF-2-OFF', 'Delta', 'AC Max 22', 'SN-500124', '1.0.0', 'ac', 22, 'wall', 17, false, false, null, null, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:ch-dlf-3'), pg_temp.sid('tn:ch-dlf'), '500125', 'AC 2', 'SAMPLE-TN-CH-DLF-3', 'Tata Power', 'EZ Home 7.4', 'SN-500125', '1.0.0', 'ac', 7.4, 'wall', 15, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-omr-1'), pg_temp.sid('tn:ch-omr'), '500126', 'DC 1', 'SAMPLE-TN-CH-OMR-1', 'Exicom', 'Harmony Boost 60', 'SN-500126', '1.0.0', 'dc', 60, 'stand', 21, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-omr-2'), pg_temp.sid('tn:ch-omr'), '500127', 'DC 2', 'SAMPLE-TN-CH-OMR-2', 'Statiq', 'Dual Gun 50', 'SN-500127', '1.0.0', 'dc', 50, 'stand', 21, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-omr-3'), pg_temp.sid('tn:ch-omr'), '500128', 'AC 1', 'SAMPLE-TN-CH-OMR-3', 'Delta', 'AC Max 22', 'SN-500128', '1.0.0', 'ac', 22, 'wall', 16, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-ecr-1'), pg_temp.sid('tn:ch-ecr'), '500129', 'DC 1', 'SAMPLE-TN-CH-ECR-1', 'Tata Power', 'EZ Charge 30', 'SN-500129', '1.0.0', 'dc', 30, 'stand', 21, false, true, 420, 1380, 'available', 'maintenance', 'Turned off for servicing', 'Back by 6 pm today', null, now()),
  (pg_temp.sid('tn:ch-ecr-2'), pg_temp.sid('tn:ch-ecr'), '500130', 'AC 1', 'SAMPLE-TN-CH-ECR-2', 'Delta', 'AC Max 22', 'SN-500130', '1.0.0', 'ac', 22, 'wall', 18, false, true, 420, 1380, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-ecr-3'), pg_temp.sid('tn:ch-ecr'), '500131', 'Socket 1', 'SAMPLE-TN-CH-ECR-3', 'WayTara', 'Smart Socket 16A', 'SN-500131', '1.0.0', 'ac', 3.3, 'wall', 10, false, true, 420, 1380, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-tnagar-1'), pg_temp.sid('tn:ch-tnagar'), '500132', 'DC 1', 'SAMPLE-TN-CH-TNAGAR-1', 'Tata Power', 'EZ Charge 30', 'SN-500132', '1.0.0', 'dc', 30, 'stand', 20, false, true, 540, 1290, 'available', 'broken', 'Out of service', 'The owner knows about it: back by Friday', null, now()),
  (pg_temp.sid('tn:ch-tnagar-2'), pg_temp.sid('tn:ch-tnagar'), '500133', 'AC 1', 'SAMPLE-TN-CH-TNAGAR-2', 'Delta', 'AC Max 22', 'SN-500133', '1.0.0', 'ac', 22, 'wall', 18, false, true, 540, 1290, 'available', 'broken', 'Out of service', 'Cable damaged: back next week', null, now()),
  (pg_temp.sid('tn:ch-central-1'), pg_temp.sid('tn:ch-central'), '500134', 'DC 1', 'SAMPLE-TN-CH-CENTRAL-1', 'Exicom', 'Harmony Boost 60', 'SN-500134', '1.0.0', 'dc', 60, 'stand', 22, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-central-2'), pg_temp.sid('tn:ch-central'), '500135', 'DC 2', 'SAMPLE-TN-CH-CENTRAL-2', 'Statiq', 'Dual Gun 50', 'SN-500135', '1.0.0', 'dc', 50, 'stand', 20, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-central-3'), pg_temp.sid('tn:ch-central'), '500136', 'AC 1', 'SAMPLE-TN-CH-CENTRAL-3', 'Delta', 'AC Max 22', 'SN-500136', '1.0.0', 'ac', 22, 'wall', 16, false, true, null, null, 'available', 'maintenance', 'Turned off for servicing', 'Back by 6 pm today', null, now()),
  (pg_temp.sid('tn:ch-cmbt-1'), pg_temp.sid('tn:ch-cmbt'), '500137', 'DC 1', 'SAMPLE-TN-CH-CMBT-1', 'Tata Power', 'EZ Charge 30', 'SN-500137', '1.0.0', 'dc', 30, 'stand', 21, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-cmbt-2'), pg_temp.sid('tn:ch-cmbt'), '500138', 'AC 1', 'SAMPLE-TN-CH-CMBT-2', 'Delta', 'AC Max 22', 'SN-500138', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-besant-1'), pg_temp.sid('tn:ch-besant'), '500139', 'DC 1', 'SAMPLE-TN-CH-BESANT-1', 'Tata Power', 'EZ Charge 30', 'SN-500139', '1.0.0', 'dc', 30, 'stand', 21, false, true, 360, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-besant-2'), pg_temp.sid('tn:ch-besant'), '500140', 'AC 1', 'SAMPLE-TN-CH-BESANT-2', 'Delta', 'AC Max 22', 'SN-500140', '1.0.0', 'ac', 22, 'wall', 17, false, true, 360, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-porur-1'), pg_temp.sid('tn:ch-porur'), '500141', 'DC 1', 'SAMPLE-TN-CH-PORUR-1', 'Tata Power', 'EZ Charge 30', 'SN-500141', '1.0.0', 'dc', 30, 'stand', 20, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-porur-2'), pg_temp.sid('tn:ch-porur'), '500142', 'AC 1', 'SAMPLE-TN-CH-PORUR-2', 'Delta', 'AC Max 22', 'SN-500142', '1.0.0', 'ac', 22, 'wall', 16, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-tambaram-1'), pg_temp.sid('tn:ch-tambaram'), '500143', 'DC 1', 'SAMPLE-TN-CH-TAMBARAM-1', 'Tata Power', 'EZ Charge 30', 'SN-500143', '1.0.0', 'dc', 30, 'stand', 21, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ch-tambaram-2'), pg_temp.sid('tn:ch-tambaram'), '500144', 'AC 1', 'SAMPLE-TN-CH-TAMBARAM-2', 'Delta', 'AC Max 22', 'SN-500144', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', 'maintenance', 'Turned off for servicing', 'Back in about 2 hours', null, now()),
  (pg_temp.sid('tn:try-cbs-1'), pg_temp.sid('tn:try-cbs'), '500145', 'DC 1', 'SAMPLE-TN-TRY-CBS-1', 'Exicom', 'Harmony Boost 60', 'SN-500145', '1.0.0', 'dc', 60, 'stand', 21, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:try-cbs-2'), pg_temp.sid('tn:try-cbs'), '500146', 'AC 1', 'SAMPLE-TN-TRY-CBS-2', 'Delta', 'AC Max 22', 'SN-500146', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:try-cbs-3'), pg_temp.sid('tn:try-cbs'), '500147', 'AC 2', 'SAMPLE-TN-TRY-CBS-3', 'Tata Power', 'EZ Home 7.4', 'SN-500147', '1.0.0', 'ac', 7.4, 'wall', 13, false, true, null, null, 'available', 'maintenance', 'Turned off for servicing', 'Back tomorrow, 10 am', null, now()),
  (pg_temp.sid('tn:try-chathiram-1'), pg_temp.sid('tn:try-chathiram'), '500148', 'DC 1', 'SAMPLE-TN-TRY-CHATHIRAM-1', 'Servotech', 'Bharat DC-001 15', 'SN-500148', '1.0.0', 'dc', 15, 'stand', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:try-chathiram-2'), pg_temp.sid('tn:try-chathiram'), '500149', 'AC 1', 'SAMPLE-TN-TRY-CHATHIRAM-2', 'Delta', 'AC Max 22', 'SN-500149', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:try-airport-1'), pg_temp.sid('tn:try-airport'), '500150', 'DC 1', 'SAMPLE-TN-TRY-AIRPORT-1-OFF', 'Servotech', 'Bharat DC-001 15', 'SN-500150', '1.0.0', 'dc', 15, 'stand', 15, false, true, null, null, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:try-airport-2'), pg_temp.sid('tn:try-airport'), '500151', 'AC 1', 'SAMPLE-TN-TRY-AIRPORT-2', 'Delta', 'AC Max 22', 'SN-500151', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tnj-temple-1'), pg_temp.sid('tn:tnj-temple'), '500152', 'DC 1', 'SAMPLE-TN-TNJ-TEMPLE-1', 'Tata Power', 'EZ Charge 30', 'SN-500152', '1.0.0', 'dc', 30, 'stand', 19, false, true, 360, 1260, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tnj-temple-2'), pg_temp.sid('tn:tnj-temple'), '500153', 'AC 1', 'SAMPLE-TN-TNJ-TEMPLE-2', 'Delta', 'AC Max 22', 'SN-500153', '1.0.0', 'ac', 22, 'wall', 16, false, true, 360, 1260, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tnj-temple-3'), pg_temp.sid('tn:tnj-temple'), '500154', 'Socket 1', 'SAMPLE-TN-TNJ-TEMPLE-3', 'WayTara', 'Smart Socket 16A', 'SN-500154', '1.0.0', 'ac', 3.3, 'wall', 10, false, true, 360, 1260, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tnj-bus-1'), pg_temp.sid('tn:tnj-bus'), '500155', 'DC 1', 'SAMPLE-TN-TNJ-BUS-1', 'Servotech', 'Bharat DC-001 15', 'SN-500155', '1.0.0', 'dc', 15, 'stand', 16, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tnj-bus-2'), pg_temp.sid('tn:tnj-bus'), '500156', 'AC 1', 'SAMPLE-TN-TNJ-BUS-2', 'Delta', 'AC Max 22', 'SN-500156', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tvr-1'), pg_temp.sid('tn:tvr'), '500157', 'DC 1', 'SAMPLE-TN-TVR-1', 'Tata Power', 'EZ Charge 30', 'SN-500157', '1.0.0', 'dc', 30, 'stand', 19, false, true, null, null, 'faulted', null, null, null, 'OverCurrentFailure', now()),
  (pg_temp.sid('tn:tvr-2'), pg_temp.sid('tn:tvr'), '500158', 'AC 1', 'SAMPLE-TN-TVR-2', 'Delta', 'AC Max 22', 'SN-500158', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tvr-3'), pg_temp.sid('tn:tvr'), '500159', 'Socket 1', 'SAMPLE-TN-TVR-3', 'WayTara', 'Smart Socket 16A', 'SN-500159', '1.0.0', 'ac', 3.3, 'wall', 10, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ngp-1'), pg_temp.sid('tn:ngp'), '500160', 'DC 1', 'SAMPLE-TN-NGP-1', 'Exicom', 'Harmony Boost 60', 'SN-500160', '1.0.0', 'dc', 60, 'stand', 23, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ngp-2'), pg_temp.sid('tn:ngp'), '500161', 'AC 1', 'SAMPLE-TN-NGP-2', 'Delta', 'AC Max 22', 'SN-500161', '1.0.0', 'ac', 22, 'wall', 16, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ngp-3'), pg_temp.sid('tn:ngp'), '500162', 'AC 2', 'SAMPLE-TN-NGP-3', 'Tata Power', 'EZ Home 7.4', 'SN-500162', '1.0.0', 'ac', 7.4, 'wall', 15, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:mdt-1'), pg_temp.sid('tn:mdt'), '500163', 'DC 1', 'SAMPLE-TN-MDT-1', 'Exicom', 'Harmony Boost 60', 'SN-500163', '1.0.0', 'dc', 60, 'stand', 22, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:mdt-2'), pg_temp.sid('tn:mdt'), '500164', 'AC 1', 'SAMPLE-TN-MDT-2', 'Delta', 'AC Max 22', 'SN-500164', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:mdt-3'), pg_temp.sid('tn:mdt'), '500165', 'AC 2', 'SAMPLE-TN-MDT-3', 'Tata Power', 'EZ Home 7.4', 'SN-500165', '1.0.0', 'ac', 7.4, 'wall', 14, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:pmb-1'), pg_temp.sid('tn:pmb'), '500166', 'DC 1', 'SAMPLE-TN-PMB-1', 'Tata Power', 'EZ Charge 30', 'SN-500166', '1.0.0', 'dc', 30, 'stand', 19, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:pmb-2'), pg_temp.sid('tn:pmb'), '500167', 'AC 1', 'SAMPLE-TN-PMB-2-OFF', 'Delta', 'AC Max 22', 'SN-500167', '1.0.0', 'ac', 22, 'wall', 16, false, true, null, null, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:pmb-3'), pg_temp.sid('tn:pmb'), '500168', 'Socket 1', 'SAMPLE-TN-PMB-3', 'WayTara', 'Smart Socket 16A', 'SN-500168', '1.0.0', 'ac', 3.3, 'wall', 9, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ari-1'), pg_temp.sid('tn:ari'), '500169', 'DC 1', 'SAMPLE-TN-ARI-1-OFF', 'Tata Power', 'EZ Charge 30', 'SN-500169', '1.0.0', 'dc', 30, 'stand', 21, false, true, null, null, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:ari-2'), pg_temp.sid('tn:ari'), '500170', 'AC 1', 'SAMPLE-TN-ARI-2', 'Delta', 'AC Max 22', 'SN-500170', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ari-3'), pg_temp.sid('tn:ari'), '500171', 'Socket 1', 'SAMPLE-TN-ARI-3', 'WayTara', 'Smart Socket 16A', 'SN-500171', '1.0.0', 'ac', 3.3, 'wall', 9, false, true, null, null, 'available', 'broken', 'Out of service', 'A part is on order: back in 3 days', null, now()),
  (pg_temp.sid('tn:cud-1'), pg_temp.sid('tn:cud'), '500172', 'DC 1', 'SAMPLE-TN-CUD-1', 'Exicom', 'Harmony Boost 60', 'SN-500172', '1.0.0', 'dc', 60, 'stand', 23, true, true, 360, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:cud-2'), pg_temp.sid('tn:cud'), '500173', 'AC 1', 'SAMPLE-TN-CUD-2', 'Delta', 'AC Max 22', 'SN-500173', '1.0.0', 'ac', 22, 'wall', 16, false, true, 360, 1320, 'available', 'maintenance', 'Turned off for servicing', 'Back by 6 pm today', null, now()),
  (pg_temp.sid('tn:cud-3'), pg_temp.sid('tn:cud'), '500174', 'AC 2', 'SAMPLE-TN-CUD-3', 'Tata Power', 'EZ Home 7.4', 'SN-500174', '1.0.0', 'ac', 7.4, 'wall', 13, false, true, 360, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:vpm-1'), pg_temp.sid('tn:vpm'), '500175', 'DC 1', 'SAMPLE-TN-VPM-1', 'Exicom', 'Harmony Boost 60', 'SN-500175', '1.0.0', 'dc', 60, 'stand', 23, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:vpm-2'), pg_temp.sid('tn:vpm'), '500176', 'AC 1', 'SAMPLE-TN-VPM-2', 'Delta', 'AC Max 22', 'SN-500176', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:vpm-3'), pg_temp.sid('tn:vpm'), '500177', 'AC 2', 'SAMPLE-TN-VPM-3', 'Tata Power', 'EZ Home 7.4', 'SN-500177', '1.0.0', 'ac', 7.4, 'wall', 13, false, true, null, null, 'available', 'maintenance', 'Turned off for servicing', 'Back on Monday, 9 am', null, now()),
  (pg_temp.sid('tn:kkr-1'), pg_temp.sid('tn:kkr'), '500178', 'DC 1', 'SAMPLE-TN-KKR-1', 'Tata Power', 'EZ Charge 30', 'SN-500178', '1.0.0', 'dc', 30, 'stand', 21, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:kkr-2'), pg_temp.sid('tn:kkr'), '500179', 'AC 1', 'SAMPLE-TN-KKR-2', 'Delta', 'AC Max 22', 'SN-500179', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:kkr-3'), pg_temp.sid('tn:kkr'), '500180', 'Socket 1', 'SAMPLE-TN-KKR-3', 'WayTara', 'Smart Socket 16A', 'SN-500180', '1.0.0', 'ac', 3.3, 'wall', 10, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tvm-1'), pg_temp.sid('tn:tvm'), '500181', 'DC 1', 'SAMPLE-TN-TVM-1-OFF', 'Exicom', 'Harmony Boost 60', 'SN-500181', '1.0.0', 'dc', 60, 'stand', 22, true, true, 300, 1320, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:tvm-2'), pg_temp.sid('tn:tvm'), '500182', 'AC 1', 'SAMPLE-TN-TVM-2', 'Delta', 'AC Max 22', 'SN-500182', '1.0.0', 'ac', 22, 'wall', 18, false, true, 300, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tvm-3'), pg_temp.sid('tn:tvm'), '500183', 'AC 2', 'SAMPLE-TN-TVM-3', 'Tata Power', 'EZ Home 7.4', 'SN-500183', '1.0.0', 'ac', 7.4, 'wall', 13, false, true, 300, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:vlr-cmc-1'), pg_temp.sid('tn:vlr-cmc'), '500184', 'DC 1', 'SAMPLE-TN-VLR-CMC-1-OFF', 'Tata Power', 'EZ Charge 30', 'SN-500184', '1.0.0', 'dc', 30, 'stand', 19, false, true, null, null, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:vlr-cmc-2'), pg_temp.sid('tn:vlr-cmc'), '500185', 'AC 1', 'SAMPLE-TN-VLR-CMC-2', 'Delta', 'AC Max 22', 'SN-500185', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:vlr-cmc-3'), pg_temp.sid('tn:vlr-cmc'), '500186', 'AC 2 · staff only', 'SAMPLE-TN-VLR-CMC-3', 'Delta', 'AC Max 22', 'SN-500186', '1.0.0', 'ac', 22, 'wall', 16, false, false, null, null, 'faulted', null, null, null, 'OverCurrentFailure', now()),
  (pg_temp.sid('tn:vlr-fort-1'), pg_temp.sid('tn:vlr-fort'), '500187', 'DC 1', 'SAMPLE-TN-VLR-FORT-1', 'Servotech', 'Bharat DC-001 15', 'SN-500187', '1.0.0', 'dc', 15, 'stand', 16, false, true, 480, 1200, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:vlr-fort-2'), pg_temp.sid('tn:vlr-fort'), '500188', 'AC 1', 'SAMPLE-TN-VLR-FORT-2', 'Delta', 'AC Max 22', 'SN-500188', '1.0.0', 'ac', 22, 'wall', 18, false, true, 480, 1200, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:rpt-1'), pg_temp.sid('tn:rpt'), '500189', 'DC 1', 'SAMPLE-TN-RPT-1', 'Tata Power', 'EZ Charge 30', 'SN-500189', '1.0.0', 'dc', 30, 'stand', 19, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:rpt-2'), pg_temp.sid('tn:rpt'), '500190', 'AC 1', 'SAMPLE-TN-RPT-2', 'Delta', 'AC Max 22', 'SN-500190', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:rpt-3'), pg_temp.sid('tn:rpt'), '500191', 'Socket 1', 'SAMPLE-TN-RPT-3', 'WayTara', 'Smart Socket 16A', 'SN-500191', '1.0.0', 'ac', 3.3, 'wall', 10, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tpt-1'), pg_temp.sid('tn:tpt'), '500192', 'DC 1', 'SAMPLE-TN-TPT-1', 'Exicom', 'Harmony Boost 60', 'SN-500192', '1.0.0', 'dc', 60, 'stand', 22, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tpt-2'), pg_temp.sid('tn:tpt'), '500193', 'AC 1', 'SAMPLE-TN-TPT-2', 'Delta', 'AC Max 22', 'SN-500193', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tpt-3'), pg_temp.sid('tn:tpt'), '500194', 'AC 2', 'SAMPLE-TN-TPT-3', 'Tata Power', 'EZ Home 7.4', 'SN-500194', '1.0.0', 'ac', 7.4, 'wall', 15, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:kpm-1'), pg_temp.sid('tn:kpm'), '500195', 'DC 1', 'SAMPLE-TN-KPM-1', 'Tata Power', 'EZ Charge 30', 'SN-500195', '1.0.0', 'dc', 30, 'stand', 20, false, true, 360, 1260, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:kpm-2'), pg_temp.sid('tn:kpm'), '500196', 'AC 1', 'SAMPLE-TN-KPM-2', 'Delta', 'AC Max 22', 'SN-500196', '1.0.0', 'ac', 22, 'wall', 16, false, true, 360, 1260, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:kpm-3'), pg_temp.sid('tn:kpm'), '500197', 'Socket 1', 'SAMPLE-TN-KPM-3', 'WayTara', 'Smart Socket 16A', 'SN-500197', '1.0.0', 'ac', 3.3, 'wall', 9, false, true, 360, 1260, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:cgl-1'), pg_temp.sid('tn:cgl'), '500198', 'DC 1', 'SAMPLE-TN-CGL-1', 'Tata Power', 'EZ Charge 30', 'SN-500198', '1.0.0', 'dc', 30, 'stand', 21, false, true, null, null, 'faulted', null, null, null, 'GroundFailure', now()),
  (pg_temp.sid('tn:cgl-2'), pg_temp.sid('tn:cgl'), '500199', 'AC 1 · staff only', 'SAMPLE-TN-CGL-2', 'Delta', 'AC Max 22', 'SN-500199', '1.0.0', 'ac', 22, 'wall', 17, false, false, null, null, 'available', 'broken', 'Out of service', 'The owner knows about it: back by Friday', null, now()),
  (pg_temp.sid('tn:cgl-3'), pg_temp.sid('tn:cgl'), '500200', 'AC 2', 'SAMPLE-TN-CGL-3', 'Tata Power', 'EZ Home 7.4', 'SN-500200', '1.0.0', 'ac', 7.4, 'wall', 13, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tlr-1'), pg_temp.sid('tn:tlr'), '500201', 'DC 1', 'SAMPLE-TN-TLR-1', 'Tata Power', 'EZ Charge 30', 'SN-500201', '1.0.0', 'dc', 30, 'stand', 20, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tlr-2'), pg_temp.sid('tn:tlr'), '500202', 'AC 1', 'SAMPLE-TN-TLR-2', 'Delta', 'AC Max 22', 'SN-500202', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tlr-3'), pg_temp.sid('tn:tlr'), '500203', 'Socket 1', 'SAMPLE-TN-TLR-3', 'WayTara', 'Smart Socket 16A', 'SN-500203', '1.0.0', 'ac', 3.3, 'wall', 10, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:pdk-1'), pg_temp.sid('tn:pdk'), '500204', 'DC 1', 'SAMPLE-TN-PDK-1', 'Exicom', 'Harmony Boost 60', 'SN-500204', '1.0.0', 'dc', 60, 'stand', 22, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:pdk-2'), pg_temp.sid('tn:pdk'), '500205', 'AC 1', 'SAMPLE-TN-PDK-2', 'Delta', 'AC Max 22', 'SN-500205', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:pdk-3'), pg_temp.sid('tn:pdk'), '500206', 'AC 2', 'SAMPLE-TN-PDK-3', 'Tata Power', 'EZ Home 7.4', 'SN-500206', '1.0.0', 'ac', 7.4, 'wall', 14, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:cbe-brookefields-1'), pg_temp.sid('tn:cbe-brookefields'), '500207', 'DC 1', 'SAMPLE-TN-CBE-BROOKEFIELDS-1', 'Exicom', 'Harmony Boost 60', 'SN-500207', '1.0.0', 'dc', 60, 'stand', 22, true, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:cbe-brookefields-2'), pg_temp.sid('tn:cbe-brookefields'), '500208', 'AC 1', 'SAMPLE-TN-CBE-BROOKEFIELDS-2', 'Delta', 'AC Max 22', 'SN-500208', '1.0.0', 'ac', 22, 'wall', 16, false, true, 600, 1320, 'available', 'maintenance', 'Turned off for servicing', 'Back tomorrow, 10 am', null, now()),
  (pg_temp.sid('tn:cbe-brookefields-3'), pg_temp.sid('tn:cbe-brookefields'), '500209', 'Socket 1', 'SAMPLE-TN-CBE-BROOKEFIELDS-3', 'WayTara', 'Smart Socket 16A', 'SN-500209', '1.0.0', 'ac', 3.3, 'wall', 9, false, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:cbe-prozone-1'), pg_temp.sid('tn:cbe-prozone'), '500210', 'DC 1', 'SAMPLE-TN-CBE-PROZONE-1', 'Exicom', 'Harmony Boost 60', 'SN-500210', '1.0.0', 'dc', 60, 'stand', 22, true, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:cbe-prozone-2'), pg_temp.sid('tn:cbe-prozone'), '500211', 'AC 1', 'SAMPLE-TN-CBE-PROZONE-2', 'Delta', 'AC Max 22', 'SN-500211', '1.0.0', 'ac', 22, 'wall', 16, false, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:cbe-prozone-3'), pg_temp.sid('tn:cbe-prozone'), '500212', 'Socket 1', 'SAMPLE-TN-CBE-PROZONE-3', 'WayTara', 'Smart Socket 16A', 'SN-500212', '1.0.0', 'ac', 3.3, 'wall', 10, false, true, 600, 1320, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:cbe-airport-1'), pg_temp.sid('tn:cbe-airport'), '500213', 'DC 1', 'SAMPLE-TN-CBE-AIRPORT-1', 'Servotech', 'Bharat DC-001 15', 'SN-500213', '1.0.0', 'dc', 15, 'stand', 15, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:cbe-airport-2'), pg_temp.sid('tn:cbe-airport'), '500214', 'AC 1', 'SAMPLE-TN-CBE-AIRPORT-2-OFF', 'Delta', 'AC Max 22', 'SN-500214', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:tpr-1'), pg_temp.sid('tn:tpr'), '500215', 'DC 1', 'SAMPLE-TN-TPR-1', 'Exicom', 'Harmony Boost 60', 'SN-500215', '1.0.0', 'dc', 60, 'stand', 22, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tpr-2'), pg_temp.sid('tn:tpr'), '500216', 'AC 1', 'SAMPLE-TN-TPR-2', 'Delta', 'AC Max 22', 'SN-500216', '1.0.0', 'ac', 22, 'wall', 16, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tpr-3'), pg_temp.sid('tn:tpr'), '500217', 'AC 2', 'SAMPLE-TN-TPR-3', 'Tata Power', 'EZ Home 7.4', 'SN-500217', '1.0.0', 'ac', 7.4, 'wall', 14, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:erd-1'), pg_temp.sid('tn:erd'), '500218', 'DC 1', 'SAMPLE-TN-ERD-1', 'Tata Power', 'EZ Charge 30', 'SN-500218', '1.0.0', 'dc', 30, 'stand', 20, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:erd-2'), pg_temp.sid('tn:erd'), '500219', 'AC 1', 'SAMPLE-TN-ERD-2', 'Delta', 'AC Max 22', 'SN-500219', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:erd-3'), pg_temp.sid('tn:erd'), '500220', 'Socket 1', 'SAMPLE-TN-ERD-3', 'WayTara', 'Smart Socket 16A', 'SN-500220', '1.0.0', 'ac', 3.3, 'wall', 10, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ooty-1'), pg_temp.sid('tn:ooty'), '500221', 'DC 1', 'SAMPLE-TN-OOTY-1-OFF', 'Exicom', 'Harmony Boost 60', 'SN-500221', '1.0.0', 'dc', 60, 'stand', 21, true, true, 420, 1140, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:ooty-2'), pg_temp.sid('tn:ooty'), '500222', 'AC 1', 'SAMPLE-TN-OOTY-2', 'Delta', 'AC Max 22', 'SN-500222', '1.0.0', 'ac', 22, 'wall', 16, false, true, 420, 1140, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ooty-3'), pg_temp.sid('tn:ooty'), '500223', 'AC 2', 'SAMPLE-TN-OOTY-3', 'Tata Power', 'EZ Home 7.4', 'SN-500223', '1.0.0', 'ac', 7.4, 'wall', 13, false, true, 420, 1140, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:slm-bus-1'), pg_temp.sid('tn:slm-bus'), '500224', 'DC 1', 'SAMPLE-TN-SLM-BUS-1', 'Tata Power', 'EZ Charge 30', 'SN-500224', '1.0.0', 'dc', 30, 'stand', 19, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:slm-bus-2'), pg_temp.sid('tn:slm-bus'), '500225', 'AC 1', 'SAMPLE-TN-SLM-BUS-2', 'Delta', 'AC Max 22', 'SN-500225', '1.0.0', 'ac', 22, 'wall', 16, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:slm-bus-3'), pg_temp.sid('tn:slm-bus'), '500226', 'Socket 1', 'SAMPLE-TN-SLM-BUS-3', 'WayTara', 'Smart Socket 16A', 'SN-500226', '1.0.0', 'ac', 3.3, 'wall', 9, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:slm-mall-1'), pg_temp.sid('tn:slm-mall'), '500227', 'DC 1', 'SAMPLE-TN-SLM-MALL-1', 'Servotech', 'Bharat DC-001 15', 'SN-500227', '1.0.0', 'dc', 15, 'stand', 15, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:slm-mall-2'), pg_temp.sid('tn:slm-mall'), '500228', 'AC 1', 'SAMPLE-TN-SLM-MALL-2', 'Delta', 'AC Max 22', 'SN-500228', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:nmk-1'), pg_temp.sid('tn:nmk'), '500229', 'DC 1', 'SAMPLE-TN-NMK-1', 'Tata Power', 'EZ Charge 30', 'SN-500229', '1.0.0', 'dc', 30, 'stand', 20, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:nmk-2'), pg_temp.sid('tn:nmk'), '500230', 'AC 1', 'SAMPLE-TN-NMK-2', 'Delta', 'AC Max 22', 'SN-500230', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:nmk-3'), pg_temp.sid('tn:nmk'), '500231', 'Socket 1', 'SAMPLE-TN-NMK-3', 'WayTara', 'Smart Socket 16A', 'SN-500231', '1.0.0', 'ac', 3.3, 'wall', 9, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:krr-1'), pg_temp.sid('tn:krr'), '500232', 'DC 1', 'SAMPLE-TN-KRR-1', 'Exicom', 'Harmony Boost 60', 'SN-500232', '1.0.0', 'dc', 60, 'stand', 21, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:krr-2'), pg_temp.sid('tn:krr'), '500233', 'AC 1', 'SAMPLE-TN-KRR-2', 'Delta', 'AC Max 22', 'SN-500233', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:krr-3'), pg_temp.sid('tn:krr'), '500234', 'AC 2', 'SAMPLE-TN-KRR-3', 'Tata Power', 'EZ Home 7.4', 'SN-500234', '1.0.0', 'ac', 7.4, 'wall', 13, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:dpi-1'), pg_temp.sid('tn:dpi'), '500235', 'DC 1', 'SAMPLE-TN-DPI-1', 'Exicom', 'Harmony Boost 60', 'SN-500235', '1.0.0', 'dc', 60, 'stand', 22, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:dpi-2'), pg_temp.sid('tn:dpi'), '500236', 'AC 1', 'SAMPLE-TN-DPI-2', 'Delta', 'AC Max 22', 'SN-500236', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:dpi-3'), pg_temp.sid('tn:dpi'), '500237', 'AC 2', 'SAMPLE-TN-DPI-3', 'Tata Power', 'EZ Home 7.4', 'SN-500237', '1.0.0', 'ac', 7.4, 'wall', 14, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:kgi-1'), pg_temp.sid('tn:kgi'), '500238', 'DC 1', 'SAMPLE-TN-KGI-1', 'Exicom', 'Harmony Boost 60', 'SN-500238', '1.0.0', 'dc', 60, 'stand', 22, true, true, null, null, 'available', 'maintenance', 'Turned off for servicing', 'Back in about 2 hours', null, now()),
  (pg_temp.sid('tn:kgi-2'), pg_temp.sid('tn:kgi'), '500239', 'AC 1', 'SAMPLE-TN-KGI-2-OFF', 'Delta', 'AC Max 22', 'SN-500239', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:kgi-3'), pg_temp.sid('tn:kgi'), '500240', 'AC 2', 'SAMPLE-TN-KGI-3', 'Tata Power', 'EZ Home 7.4', 'SN-500240', '1.0.0', 'ac', 7.4, 'wall', 13, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hosur-1'), pg_temp.sid('tn:hosur'), '500241', 'DC 1', 'SAMPLE-TN-HOSUR-1', 'Servotech', 'Bharat DC-001 15', 'SN-500241', '1.0.0', 'dc', 15, 'stand', 16, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hosur-2'), pg_temp.sid('tn:hosur'), '500242', 'AC 1', 'SAMPLE-TN-HOSUR-2', 'Delta', 'AC Max 22', 'SN-500242', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:mdu-bus-1'), pg_temp.sid('tn:mdu-bus'), '500243', 'DC 1', 'SAMPLE-TN-MDU-BUS-1', 'Exicom', 'Harmony Boost 60', 'SN-500243', '1.0.0', 'dc', 60, 'stand', 21, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:mdu-bus-2'), pg_temp.sid('tn:mdu-bus'), '500244', 'AC 1', 'SAMPLE-TN-MDU-BUS-2', 'Delta', 'AC Max 22', 'SN-500244', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:mdu-bus-3'), pg_temp.sid('tn:mdu-bus'), '500245', 'AC 2', 'SAMPLE-TN-MDU-BUS-3', 'Tata Power', 'EZ Home 7.4', 'SN-500245', '1.0.0', 'ac', 7.4, 'wall', 14, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:mdu-junction-1'), pg_temp.sid('tn:mdu-junction'), '500246', 'DC 1', 'SAMPLE-TN-MDU-JUNCTION-1-OFF', 'Servotech', 'Bharat DC-001 15', 'SN-500246', '1.0.0', 'dc', 15, 'stand', 15, false, true, null, null, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:mdu-junction-2'), pg_temp.sid('tn:mdu-junction'), '500247', 'AC 1', 'SAMPLE-TN-MDU-JUNCTION-2', 'Delta', 'AC Max 22', 'SN-500247', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', 'broken', 'Out of service', 'Cable damaged: back next week', null, now()),
  (pg_temp.sid('tn:mdu-airport-1'), pg_temp.sid('tn:mdu-airport'), '500248', 'DC 1', 'SAMPLE-TN-MDU-AIRPORT-1', 'Servotech', 'Bharat DC-001 15', 'SN-500248', '1.0.0', 'dc', 15, 'stand', 15, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:mdu-airport-2'), pg_temp.sid('tn:mdu-airport'), '500249', 'AC 1', 'SAMPLE-TN-MDU-AIRPORT-2', 'Delta', 'AC Max 22', 'SN-500249', '1.0.0', 'ac', 22, 'wall', 16, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:dgl-1'), pg_temp.sid('tn:dgl'), '500250', 'DC 1', 'SAMPLE-TN-DGL-1', 'Exicom', 'Harmony Boost 60', 'SN-500250', '1.0.0', 'dc', 60, 'stand', 21, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:dgl-2'), pg_temp.sid('tn:dgl'), '500251', 'AC 1', 'SAMPLE-TN-DGL-2', 'Delta', 'AC Max 22', 'SN-500251', '1.0.0', 'ac', 22, 'wall', 16, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:dgl-3'), pg_temp.sid('tn:dgl'), '500252', 'AC 2', 'SAMPLE-TN-DGL-3', 'Tata Power', 'EZ Home 7.4', 'SN-500252', '1.0.0', 'ac', 7.4, 'wall', 14, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tvl-1'), pg_temp.sid('tn:tvl'), '500253', 'DC 1', 'SAMPLE-TN-TVL-1', 'Tata Power', 'EZ Charge 30', 'SN-500253', '1.0.0', 'dc', 30, 'stand', 19, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tvl-2'), pg_temp.sid('tn:tvl'), '500254', 'AC 1', 'SAMPLE-TN-TVL-2', 'Delta', 'AC Max 22', 'SN-500254', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tvl-3'), pg_temp.sid('tn:tvl'), '500255', 'Socket 1', 'SAMPLE-TN-TVL-3', 'WayTara', 'Smart Socket 16A', 'SN-500255', '1.0.0', 'ac', 3.3, 'wall', 9, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tvl-bus-1'), pg_temp.sid('tn:tvl-bus'), '500256', 'DC 1', 'SAMPLE-TN-TVL-BUS-1', 'Servotech', 'Bharat DC-001 15', 'SN-500256', '1.0.0', 'dc', 15, 'stand', 16, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tvl-bus-2'), pg_temp.sid('tn:tvl-bus'), '500257', 'AC 1', 'SAMPLE-TN-TVL-BUS-2', 'Delta', 'AC Max 22', 'SN-500257', '1.0.0', 'ac', 22, 'wall', 16, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tut-1'), pg_temp.sid('tn:tut'), '500258', 'DC 1', 'SAMPLE-TN-TUT-1', 'Exicom', 'Harmony Boost 60', 'SN-500258', '1.0.0', 'dc', 60, 'stand', 21, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tut-2'), pg_temp.sid('tn:tut'), '500259', 'AC 1', 'SAMPLE-TN-TUT-2', 'Delta', 'AC Max 22', 'SN-500259', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tut-3'), pg_temp.sid('tn:tut'), '500260', 'AC 2', 'SAMPLE-TN-TUT-3', 'Tata Power', 'EZ Home 7.4', 'SN-500260', '1.0.0', 'ac', 7.4, 'wall', 14, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ngl-1'), pg_temp.sid('tn:ngl'), '500261', 'DC 1', 'SAMPLE-TN-NGL-1', 'Exicom', 'Harmony Boost 60', 'SN-500261', '1.0.0', 'dc', 60, 'stand', 23, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ngl-2'), pg_temp.sid('tn:ngl'), '500262', 'AC 1', 'SAMPLE-TN-NGL-2', 'Delta', 'AC Max 22', 'SN-500262', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:ngl-3'), pg_temp.sid('tn:ngl'), '500263', 'AC 2', 'SAMPLE-TN-NGL-3', 'Tata Power', 'EZ Home 7.4', 'SN-500263', '1.0.0', 'ac', 7.4, 'wall', 14, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:kny-1'), pg_temp.sid('tn:kny'), '500264', 'DC 1', 'SAMPLE-TN-KNY-1', 'Servotech', 'Bharat DC-001 15', 'SN-500264', '1.0.0', 'dc', 15, 'stand', 17, false, true, 330, 1260, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:kny-2'), pg_temp.sid('tn:kny'), '500265', 'AC 1', 'SAMPLE-TN-KNY-2-OFF', 'Delta', 'AC Max 22', 'SN-500265', '1.0.0', 'ac', 22, 'wall', 16, false, true, 330, 1260, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:vnr-1'), pg_temp.sid('tn:vnr'), '500266', 'DC 1', 'SAMPLE-TN-VNR-1', 'Tata Power', 'EZ Charge 30', 'SN-500266', '1.0.0', 'dc', 30, 'stand', 21, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:vnr-2'), pg_temp.sid('tn:vnr'), '500267', 'AC 1', 'SAMPLE-TN-VNR-2', 'Delta', 'AC Max 22', 'SN-500267', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:vnr-3'), pg_temp.sid('tn:vnr'), '500268', 'Socket 1', 'SAMPLE-TN-VNR-3', 'WayTara', 'Smart Socket 16A', 'SN-500268', '1.0.0', 'ac', 3.3, 'wall', 9, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:theni-1'), pg_temp.sid('tn:theni'), '500269', 'DC 1', 'SAMPLE-TN-THENI-1', 'Tata Power', 'EZ Charge 30', 'SN-500269', '1.0.0', 'dc', 30, 'stand', 20, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:theni-2'), pg_temp.sid('tn:theni'), '500270', 'AC 1', 'SAMPLE-TN-THENI-2', 'Delta', 'AC Max 22', 'SN-500270', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:theni-3'), pg_temp.sid('tn:theni'), '500271', 'Socket 1', 'SAMPLE-TN-THENI-3', 'WayTara', 'Smart Socket 16A', 'SN-500271', '1.0.0', 'ac', 3.3, 'wall', 10, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tks-1'), pg_temp.sid('tn:tks'), '500272', 'DC 1', 'SAMPLE-TN-TKS-1', 'Exicom', 'Harmony Boost 60', 'SN-500272', '1.0.0', 'dc', 60, 'stand', 22, true, true, 360, 1200, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tks-2'), pg_temp.sid('tn:tks'), '500273', 'AC 1', 'SAMPLE-TN-TKS-2', 'Delta', 'AC Max 22', 'SN-500273', '1.0.0', 'ac', 22, 'wall', 16, false, true, 360, 1200, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:tks-3'), pg_temp.sid('tn:tks'), '500274', 'AC 2', 'SAMPLE-TN-TKS-3', 'Tata Power', 'EZ Home 7.4', 'SN-500274', '1.0.0', 'ac', 7.4, 'wall', 14, false, true, 360, 1200, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:rmd-1'), pg_temp.sid('tn:rmd'), '500275', 'DC 1', 'SAMPLE-TN-RMD-1-OFF', 'Tata Power', 'EZ Charge 30', 'SN-500275', '1.0.0', 'dc', 30, 'stand', 19, false, true, 300, 1260, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:rmd-2'), pg_temp.sid('tn:rmd'), '500276', 'AC 1', 'SAMPLE-TN-RMD-2', 'Delta', 'AC Max 22', 'SN-500276', '1.0.0', 'ac', 22, 'wall', 17, false, true, 300, 1260, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:rmd-3'), pg_temp.sid('tn:rmd'), '500277', 'Socket 1', 'SAMPLE-TN-RMD-3', 'WayTara', 'Smart Socket 16A', 'SN-500277', '1.0.0', 'ac', 3.3, 'wall', 9, false, true, 300, 1260, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:kkd-1'), pg_temp.sid('tn:kkd'), '500278', 'DC 1', 'SAMPLE-TN-KKD-1', 'Exicom', 'Harmony Boost 60', 'SN-500278', '1.0.0', 'dc', 60, 'stand', 21, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:kkd-2'), pg_temp.sid('tn:kkd'), '500279', 'AC 1', 'SAMPLE-TN-KKD-2', 'Delta', 'AC Max 22', 'SN-500279', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:kkd-3'), pg_temp.sid('tn:kkd'), '500280', 'AC 2', 'SAMPLE-TN-KKD-3-OFF', 'Tata Power', 'EZ Home 7.4', 'SN-500280', '1.0.0', 'ac', 7.4, 'wall', 15, false, true, null, null, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:hw-vikravandi-1'), pg_temp.sid('tn:hw-vikravandi'), '500281', 'DC 1', 'SAMPLE-TN-HW-VIKRAVANDI-1', 'Exicom', 'Harmony Boost 60', 'SN-500281', '1.0.0', 'dc', 60, 'stand', 22, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-vikravandi-2'), pg_temp.sid('tn:hw-vikravandi'), '500282', 'DC 2', 'SAMPLE-TN-HW-VIKRAVANDI-2', 'Exicom', 'Harmony Boost 60', 'SN-500282', '1.0.0', 'dc', 60, 'stand', 21, true, true, null, null, 'available', 'broken', 'Out of service', 'A part is on order: back in 3 days', null, now()),
  (pg_temp.sid('tn:hw-vikravandi-3'), pg_temp.sid('tn:hw-vikravandi'), '500283', 'AC 1', 'SAMPLE-TN-HW-VIKRAVANDI-3', 'Delta', 'AC Max 22', 'SN-500283', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-madhuranthakam-1'), pg_temp.sid('tn:hw-madhuranthakam'), '500284', 'DC 1', 'SAMPLE-TN-HW-MADHURANTHAKAM-1', 'Exicom', 'Harmony Boost 60', 'SN-500284', '1.0.0', 'dc', 60, 'stand', 23, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-madhuranthakam-2'), pg_temp.sid('tn:hw-madhuranthakam'), '500285', 'DC 2', 'SAMPLE-TN-HW-MADHURANTHAKAM-2-OFF', 'Exicom', 'Harmony Boost 60', 'SN-500285', '1.0.0', 'dc', 60, 'stand', 22, true, true, null, null, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:hw-madhuranthakam-3'), pg_temp.sid('tn:hw-madhuranthakam'), '500286', 'AC 1', 'SAMPLE-TN-HW-MADHURANTHAKAM-3', 'Delta', 'AC Max 22', 'SN-500286', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-ulundurpet-1'), pg_temp.sid('tn:hw-ulundurpet'), '500287', 'DC 1', 'SAMPLE-TN-HW-ULUNDURPET-1-OFF', 'Exicom', 'Harmony Boost 60', 'SN-500287', '1.0.0', 'dc', 60, 'stand', 21, true, true, null, null, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:hw-ulundurpet-2'), pg_temp.sid('tn:hw-ulundurpet'), '500288', 'DC 2', 'SAMPLE-TN-HW-ULUNDURPET-2', 'Exicom', 'Harmony Boost 60', 'SN-500288', '1.0.0', 'dc', 60, 'stand', 21, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-ulundurpet-3'), pg_temp.sid('tn:hw-ulundurpet'), '500289', 'AC 1', 'SAMPLE-TN-HW-ULUNDURPET-3', 'Delta', 'AC Max 22', 'SN-500289', '1.0.0', 'ac', 22, 'wall', 17, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-sriperumbudur-1'), pg_temp.sid('tn:hw-sriperumbudur'), '500290', 'DC 1', 'SAMPLE-TN-HW-SRIPERUMBUDUR-1', 'Exicom', 'Harmony Boost 60', 'SN-500290', '1.0.0', 'dc', 60, 'stand', 23, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-sriperumbudur-2'), pg_temp.sid('tn:hw-sriperumbudur'), '500291', 'DC 2', 'SAMPLE-TN-HW-SRIPERUMBUDUR-2', 'Exicom', 'Harmony Boost 60', 'SN-500291', '1.0.0', 'dc', 60, 'stand', 21, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-sriperumbudur-3'), pg_temp.sid('tn:hw-sriperumbudur'), '500292', 'AC 1', 'SAMPLE-TN-HW-SRIPERUMBUDUR-3', 'Delta', 'AC Max 22', 'SN-500292', '1.0.0', 'ac', 22, 'wall', 16, false, true, null, null, 'available', 'maintenance', 'Turned off for servicing', 'Back on Monday, 9 am', null, now()),
  (pg_temp.sid('tn:hw-walajapet-1'), pg_temp.sid('tn:hw-walajapet'), '500293', 'DC 1', 'SAMPLE-TN-HW-WALAJAPET-1', 'Exicom', 'Harmony Boost 60', 'SN-500293', '1.0.0', 'dc', 60, 'stand', 21, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-walajapet-2'), pg_temp.sid('tn:hw-walajapet'), '500294', 'DC 2', 'SAMPLE-TN-HW-WALAJAPET-2', 'Exicom', 'Harmony Boost 60', 'SN-500294', '1.0.0', 'dc', 60, 'stand', 21, true, true, null, null, 'available', 'maintenance', 'Turned off for servicing', 'Back by 6 pm today', null, now()),
  (pg_temp.sid('tn:hw-walajapet-3'), pg_temp.sid('tn:hw-walajapet'), '500295', 'AC 1', 'SAMPLE-TN-HW-WALAJAPET-3', 'Delta', 'AC Max 22', 'SN-500295', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-ambur-1'), pg_temp.sid('tn:hw-ambur'), '500296', 'DC 1', 'SAMPLE-TN-HW-AMBUR-1', 'Exicom', 'Harmony Boost 60', 'SN-500296', '1.0.0', 'dc', 60, 'stand', 23, true, true, 600, 1380, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-ambur-2'), pg_temp.sid('tn:hw-ambur'), '500297', 'DC 2', 'SAMPLE-TN-HW-AMBUR-2', 'Exicom', 'Harmony Boost 60', 'SN-500297', '1.0.0', 'dc', 60, 'stand', 23, true, true, 600, 1380, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-ambur-3'), pg_temp.sid('tn:hw-ambur'), '500298', 'AC 1', 'SAMPLE-TN-HW-AMBUR-3', 'Delta', 'AC Max 22', 'SN-500298', '1.0.0', 'ac', 22, 'wall', 18, false, true, 600, 1380, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-perundurai-1'), pg_temp.sid('tn:hw-perundurai'), '500299', 'DC 1', 'SAMPLE-TN-HW-PERUNDURAI-1', 'Exicom', 'Harmony Boost 60', 'SN-500299', '1.0.0', 'dc', 60, 'stand', 22, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-perundurai-2'), pg_temp.sid('tn:hw-perundurai'), '500300', 'DC 2', 'SAMPLE-TN-HW-PERUNDURAI-2', 'Exicom', 'Harmony Boost 60', 'SN-500300', '1.0.0', 'dc', 60, 'stand', 22, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-perundurai-3'), pg_temp.sid('tn:hw-perundurai'), '500301', 'AC 1', 'SAMPLE-TN-HW-PERUNDURAI-3', 'Delta', 'AC Max 22', 'SN-500301', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-avinashi-1'), pg_temp.sid('tn:hw-avinashi'), '500302', 'DC 1', 'SAMPLE-TN-HW-AVINASHI-1-OFF', 'Exicom', 'Harmony Boost 60', 'SN-500302', '1.0.0', 'dc', 60, 'stand', 21, true, true, null, null, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:hw-avinashi-2'), pg_temp.sid('tn:hw-avinashi'), '500303', 'DC 2', 'SAMPLE-TN-HW-AVINASHI-2', 'Exicom', 'Harmony Boost 60', 'SN-500303', '1.0.0', 'dc', 60, 'stand', 23, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-avinashi-3'), pg_temp.sid('tn:hw-avinashi'), '500304', 'AC 1', 'SAMPLE-TN-HW-AVINASHI-3', 'Delta', 'AC Max 22', 'SN-500304', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-viralimalai-1'), pg_temp.sid('tn:hw-viralimalai'), '500305', 'DC 1', 'SAMPLE-TN-HW-VIRALIMALAI-1', 'Exicom', 'Harmony Boost 60', 'SN-500305', '1.0.0', 'dc', 60, 'stand', 22, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-viralimalai-2'), pg_temp.sid('tn:hw-viralimalai'), '500306', 'DC 2', 'SAMPLE-TN-HW-VIRALIMALAI-2', 'Exicom', 'Harmony Boost 60', 'SN-500306', '1.0.0', 'dc', 60, 'stand', 23, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-viralimalai-3'), pg_temp.sid('tn:hw-viralimalai'), '500307', 'AC 1', 'SAMPLE-TN-HW-VIRALIMALAI-3-OFF', 'Delta', 'AC Max 22', 'SN-500307', '1.0.0', 'ac', 22, 'wall', 16, false, true, null, null, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:hw-melur-1'), pg_temp.sid('tn:hw-melur'), '500308', 'DC 1', 'SAMPLE-TN-HW-MELUR-1-OFF', 'Servotech', 'Bharat DC-001 15', 'SN-500308', '1.0.0', 'dc', 15, 'stand', 15, false, true, null, null, 'offline', null, null, null, null, now() - interval '2 hours'),
  (pg_temp.sid('tn:hw-melur-2'), pg_temp.sid('tn:hw-melur'), '500309', 'AC 1', 'SAMPLE-TN-HW-MELUR-2', 'Delta', 'AC Max 22', 'SN-500309', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-kovilpatti-1'), pg_temp.sid('tn:hw-kovilpatti'), '500310', 'DC 1', 'SAMPLE-TN-HW-KOVILPATTI-1', 'Exicom', 'Harmony Boost 60', 'SN-500310', '1.0.0', 'dc', 60, 'stand', 22, true, true, null, null, 'available', 'broken', 'Out of service', 'The owner knows about it: back by Friday', null, now()),
  (pg_temp.sid('tn:hw-kovilpatti-2'), pg_temp.sid('tn:hw-kovilpatti'), '500311', 'DC 2', 'SAMPLE-TN-HW-KOVILPATTI-2', 'Exicom', 'Harmony Boost 60', 'SN-500311', '1.0.0', 'dc', 60, 'stand', 23, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:hw-kovilpatti-3'), pg_temp.sid('tn:hw-kovilpatti'), '500312', 'AC 1', 'SAMPLE-TN-HW-KOVILPATTI-3', 'Delta', 'AC Max 22', 'SN-500312', '1.0.0', 'ac', 22, 'wall', 18, false, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:sea-breeze-1'), pg_temp.sid('tn:sea-breeze'), '500313', 'DC 1', 'SAMPLE-TN-SEA-BREEZE-1', 'Exicom', 'Harmony Boost 60', 'SN-500313', '1.0.0', 'dc', 60, 'stand', 21, true, true, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:sea-breeze-2'), pg_temp.sid('tn:sea-breeze'), '500314', 'AC 1 · guests only', 'SAMPLE-TN-SEA-BREEZE-2', 'Tata Power', 'EZ Home 7.4', 'SN-500314', '1.0.0', 'ac', 7.4, 'wall', 14, false, false, null, null, 'available', null, null, null, null, now()),
  (pg_temp.sid('tn:sea-breeze-3'), pg_temp.sid('tn:sea-breeze'), '500315', 'AC 2 · guests only', 'SAMPLE-TN-SEA-BREEZE-3', 'Tata Power', 'EZ Home 7.4', 'SN-500315', '1.0.0', 'ac', 7.4, 'wall', 13, false, false, null, null, 'available', null, null, null, null, now());
insert into public.connectors (charger_id, number, type, max_kw, status, plugged) values
  (pg_temp.sid('tn:ch-phoenix-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:ch-phoenix-2'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:ch-phoenix-3'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:ch-phoenix-4'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:ch-phoenix-5'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:ch-ea-1'), 1, 'ccs2', 60, 'preparing', true),
  (pg_temp.sid('tn:ch-ea-2'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:ch-ea-3'), 1, 'type2', 22, 'offline', false),
  (pg_temp.sid('tn:ch-ea-4'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:ch-ea-5'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:ch-vr-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:ch-vr-2'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:ch-vr-3'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:ch-vr-4'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:ch-vr-5'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:ch-airport-1'), 1, 'ccs2', 120, 'available', false),
  (pg_temp.sid('tn:ch-airport-2'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:ch-airport-3'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:ch-airport-4'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:ch-tidel-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:ch-tidel-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:ch-tidel-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:ch-dlf-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:ch-dlf-2'), 1, 'type2', 22, 'offline', false),
  (pg_temp.sid('tn:ch-dlf-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:ch-omr-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:ch-omr-2'), 1, 'chademo', 50, 'available', false),
  (pg_temp.sid('tn:ch-omr-3'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:ch-ecr-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:ch-ecr-2'), 1, 'type2', 22, 'preparing', true),
  (pg_temp.sid('tn:ch-ecr-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:ch-tnagar-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:ch-tnagar-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:ch-central-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:ch-central-2'), 1, 'chademo', 50, 'available', false),
  (pg_temp.sid('tn:ch-central-3'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:ch-cmbt-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:ch-cmbt-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:ch-besant-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:ch-besant-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:ch-porur-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:ch-porur-2'), 1, 'type2', 22, 'preparing', true),
  (pg_temp.sid('tn:ch-tambaram-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:ch-tambaram-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:try-cbs-1'), 1, 'ccs2', 60, 'preparing', true),
  (pg_temp.sid('tn:try-cbs-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:try-cbs-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:try-chathiram-1'), 1, 'bharat_dc001', 15, 'preparing', true),
  (pg_temp.sid('tn:try-chathiram-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:try-airport-1'), 1, 'bharat_dc001', 15, 'offline', false),
  (pg_temp.sid('tn:try-airport-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:tnj-temple-1'), 1, 'ccs2', 30, 'preparing', true),
  (pg_temp.sid('tn:tnj-temple-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:tnj-temple-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:tnj-bus-1'), 1, 'bharat_dc001', 15, 'available', false),
  (pg_temp.sid('tn:tnj-bus-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:tvr-1'), 1, 'ccs2', 30, 'faulted', false),
  (pg_temp.sid('tn:tvr-2'), 1, 'type2', 22, 'preparing', true),
  (pg_temp.sid('tn:tvr-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:ngp-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:ngp-2'), 1, 'type2', 22, 'preparing', true),
  (pg_temp.sid('tn:ngp-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:mdt-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:mdt-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:mdt-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:pmb-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:pmb-2'), 1, 'type2', 22, 'offline', false),
  (pg_temp.sid('tn:pmb-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:ari-1'), 1, 'ccs2', 30, 'offline', false),
  (pg_temp.sid('tn:ari-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:ari-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:cud-1'), 1, 'ccs2', 60, 'preparing', true),
  (pg_temp.sid('tn:cud-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:cud-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:vpm-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:vpm-2'), 1, 'type2', 22, 'preparing', true),
  (pg_temp.sid('tn:vpm-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:kkr-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:kkr-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:kkr-3'), 1, 'socket_16a', 3.3, 'preparing', true),
  (pg_temp.sid('tn:tvm-1'), 1, 'ccs2', 60, 'offline', false),
  (pg_temp.sid('tn:tvm-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:tvm-3'), 1, 'type2', 7.4, 'preparing', true),
  (pg_temp.sid('tn:vlr-cmc-1'), 1, 'ccs2', 30, 'offline', false),
  (pg_temp.sid('tn:vlr-cmc-2'), 1, 'type2', 22, 'preparing', true),
  (pg_temp.sid('tn:vlr-cmc-3'), 1, 'type2', 22, 'faulted', false),
  (pg_temp.sid('tn:vlr-fort-1'), 1, 'bharat_dc001', 15, 'available', false),
  (pg_temp.sid('tn:vlr-fort-2'), 1, 'type2', 22, 'preparing', true),
  (pg_temp.sid('tn:rpt-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:rpt-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:rpt-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:tpt-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:tpt-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:tpt-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:kpm-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:kpm-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:kpm-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:cgl-1'), 1, 'ccs2', 30, 'faulted', false),
  (pg_temp.sid('tn:cgl-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:cgl-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:tlr-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:tlr-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:tlr-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:pdk-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:pdk-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:pdk-3'), 1, 'type2', 7.4, 'preparing', true),
  (pg_temp.sid('tn:cbe-brookefields-1'), 1, 'ccs2', 60, 'preparing', true),
  (pg_temp.sid('tn:cbe-brookefields-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:cbe-brookefields-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:cbe-prozone-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:cbe-prozone-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:cbe-prozone-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:cbe-airport-1'), 1, 'bharat_dc001', 15, 'available', false),
  (pg_temp.sid('tn:cbe-airport-2'), 1, 'type2', 22, 'offline', false),
  (pg_temp.sid('tn:tpr-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:tpr-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:tpr-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:erd-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:erd-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:erd-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:ooty-1'), 1, 'ccs2', 60, 'offline', false),
  (pg_temp.sid('tn:ooty-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:ooty-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:slm-bus-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:slm-bus-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:slm-bus-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:slm-mall-1'), 1, 'bharat_dc001', 15, 'preparing', true),
  (pg_temp.sid('tn:slm-mall-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:nmk-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:nmk-2'), 1, 'type2', 22, 'preparing', true),
  (pg_temp.sid('tn:nmk-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:krr-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:krr-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:krr-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:dpi-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:dpi-2'), 1, 'type2', 22, 'preparing', true),
  (pg_temp.sid('tn:dpi-3'), 1, 'type2', 7.4, 'preparing', true),
  (pg_temp.sid('tn:kgi-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:kgi-2'), 1, 'type2', 22, 'offline', false),
  (pg_temp.sid('tn:kgi-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:hosur-1'), 1, 'bharat_dc001', 15, 'available', false),
  (pg_temp.sid('tn:hosur-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:mdu-bus-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:mdu-bus-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:mdu-bus-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:mdu-junction-1'), 1, 'bharat_dc001', 15, 'offline', false),
  (pg_temp.sid('tn:mdu-junction-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:mdu-airport-1'), 1, 'bharat_dc001', 15, 'available', false),
  (pg_temp.sid('tn:mdu-airport-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:dgl-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:dgl-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:dgl-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:tvl-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:tvl-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:tvl-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:tvl-bus-1'), 1, 'bharat_dc001', 15, 'preparing', true),
  (pg_temp.sid('tn:tvl-bus-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:tut-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:tut-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:tut-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:ngl-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:ngl-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:ngl-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:kny-1'), 1, 'bharat_dc001', 15, 'available', false),
  (pg_temp.sid('tn:kny-2'), 1, 'type2', 22, 'offline', false),
  (pg_temp.sid('tn:vnr-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:vnr-2'), 1, 'type2', 22, 'preparing', true),
  (pg_temp.sid('tn:vnr-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:theni-1'), 1, 'ccs2', 30, 'available', false),
  (pg_temp.sid('tn:theni-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:theni-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:tks-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:tks-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:tks-3'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:rmd-1'), 1, 'ccs2', 30, 'offline', false),
  (pg_temp.sid('tn:rmd-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:rmd-3'), 1, 'socket_16a', 3.3, 'available', false),
  (pg_temp.sid('tn:kkd-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:kkd-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:kkd-3'), 1, 'type2', 7.4, 'offline', false),
  (pg_temp.sid('tn:hw-vikravandi-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:hw-vikravandi-2'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:hw-vikravandi-3'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:hw-madhuranthakam-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:hw-madhuranthakam-2'), 1, 'ccs2', 60, 'offline', false),
  (pg_temp.sid('tn:hw-madhuranthakam-3'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:hw-ulundurpet-1'), 1, 'ccs2', 60, 'offline', false),
  (pg_temp.sid('tn:hw-ulundurpet-2'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:hw-ulundurpet-3'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:hw-sriperumbudur-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:hw-sriperumbudur-2'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:hw-sriperumbudur-3'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:hw-walajapet-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:hw-walajapet-2'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:hw-walajapet-3'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:hw-ambur-1'), 1, 'ccs2', 60, 'preparing', true),
  (pg_temp.sid('tn:hw-ambur-2'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:hw-ambur-3'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:hw-perundurai-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:hw-perundurai-2'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:hw-perundurai-3'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:hw-avinashi-1'), 1, 'ccs2', 60, 'offline', false),
  (pg_temp.sid('tn:hw-avinashi-2'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:hw-avinashi-3'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:hw-viralimalai-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:hw-viralimalai-2'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:hw-viralimalai-3'), 1, 'type2', 22, 'offline', false),
  (pg_temp.sid('tn:hw-melur-1'), 1, 'bharat_dc001', 15, 'offline', false),
  (pg_temp.sid('tn:hw-melur-2'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:hw-kovilpatti-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:hw-kovilpatti-2'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:hw-kovilpatti-3'), 1, 'type2', 22, 'available', false),
  (pg_temp.sid('tn:sea-breeze-1'), 1, 'ccs2', 60, 'available', false),
  (pg_temp.sid('tn:sea-breeze-2'), 1, 'type2', 7.4, 'available', false),
  (pg_temp.sid('tn:sea-breeze-3'), 1, 'type2', 7.4, 'available', false);
insert into private.charger_secrets (charger_id, password_hash) values
  (pg_temp.sid('tn:ch-phoenix-1'), extensions.crypt('sample-charger-500101', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-phoenix-2'), extensions.crypt('sample-charger-500102', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-phoenix-3'), extensions.crypt('sample-charger-500103', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-phoenix-4'), extensions.crypt('sample-charger-500104', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-phoenix-5'), extensions.crypt('sample-charger-500105', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-ea-1'), extensions.crypt('sample-charger-500106', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-ea-2'), extensions.crypt('sample-charger-500107', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-ea-3'), extensions.crypt('sample-charger-500108', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-ea-4'), extensions.crypt('sample-charger-500109', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-ea-5'), extensions.crypt('sample-charger-500110', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-vr-1'), extensions.crypt('sample-charger-500111', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-vr-2'), extensions.crypt('sample-charger-500112', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-vr-3'), extensions.crypt('sample-charger-500113', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-vr-4'), extensions.crypt('sample-charger-500114', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-vr-5'), extensions.crypt('sample-charger-500115', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-airport-1'), extensions.crypt('sample-charger-500116', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-airport-2'), extensions.crypt('sample-charger-500117', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-airport-3'), extensions.crypt('sample-charger-500118', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-airport-4'), extensions.crypt('sample-charger-500119', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-tidel-1'), extensions.crypt('sample-charger-500120', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-tidel-2'), extensions.crypt('sample-charger-500121', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-tidel-3'), extensions.crypt('sample-charger-500122', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-dlf-1'), extensions.crypt('sample-charger-500123', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-dlf-2'), extensions.crypt('sample-charger-500124', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-dlf-3'), extensions.crypt('sample-charger-500125', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-omr-1'), extensions.crypt('sample-charger-500126', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-omr-2'), extensions.crypt('sample-charger-500127', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-omr-3'), extensions.crypt('sample-charger-500128', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-ecr-1'), extensions.crypt('sample-charger-500129', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-ecr-2'), extensions.crypt('sample-charger-500130', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-ecr-3'), extensions.crypt('sample-charger-500131', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-tnagar-1'), extensions.crypt('sample-charger-500132', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-tnagar-2'), extensions.crypt('sample-charger-500133', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-central-1'), extensions.crypt('sample-charger-500134', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-central-2'), extensions.crypt('sample-charger-500135', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-central-3'), extensions.crypt('sample-charger-500136', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-cmbt-1'), extensions.crypt('sample-charger-500137', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-cmbt-2'), extensions.crypt('sample-charger-500138', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-besant-1'), extensions.crypt('sample-charger-500139', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-besant-2'), extensions.crypt('sample-charger-500140', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-porur-1'), extensions.crypt('sample-charger-500141', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-porur-2'), extensions.crypt('sample-charger-500142', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-tambaram-1'), extensions.crypt('sample-charger-500143', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ch-tambaram-2'), extensions.crypt('sample-charger-500144', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:try-cbs-1'), extensions.crypt('sample-charger-500145', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:try-cbs-2'), extensions.crypt('sample-charger-500146', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:try-cbs-3'), extensions.crypt('sample-charger-500147', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:try-chathiram-1'), extensions.crypt('sample-charger-500148', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:try-chathiram-2'), extensions.crypt('sample-charger-500149', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:try-airport-1'), extensions.crypt('sample-charger-500150', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:try-airport-2'), extensions.crypt('sample-charger-500151', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tnj-temple-1'), extensions.crypt('sample-charger-500152', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tnj-temple-2'), extensions.crypt('sample-charger-500153', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tnj-temple-3'), extensions.crypt('sample-charger-500154', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tnj-bus-1'), extensions.crypt('sample-charger-500155', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tnj-bus-2'), extensions.crypt('sample-charger-500156', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tvr-1'), extensions.crypt('sample-charger-500157', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tvr-2'), extensions.crypt('sample-charger-500158', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tvr-3'), extensions.crypt('sample-charger-500159', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ngp-1'), extensions.crypt('sample-charger-500160', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ngp-2'), extensions.crypt('sample-charger-500161', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ngp-3'), extensions.crypt('sample-charger-500162', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:mdt-1'), extensions.crypt('sample-charger-500163', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:mdt-2'), extensions.crypt('sample-charger-500164', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:mdt-3'), extensions.crypt('sample-charger-500165', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:pmb-1'), extensions.crypt('sample-charger-500166', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:pmb-2'), extensions.crypt('sample-charger-500167', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:pmb-3'), extensions.crypt('sample-charger-500168', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ari-1'), extensions.crypt('sample-charger-500169', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ari-2'), extensions.crypt('sample-charger-500170', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ari-3'), extensions.crypt('sample-charger-500171', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:cud-1'), extensions.crypt('sample-charger-500172', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:cud-2'), extensions.crypt('sample-charger-500173', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:cud-3'), extensions.crypt('sample-charger-500174', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:vpm-1'), extensions.crypt('sample-charger-500175', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:vpm-2'), extensions.crypt('sample-charger-500176', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:vpm-3'), extensions.crypt('sample-charger-500177', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:kkr-1'), extensions.crypt('sample-charger-500178', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:kkr-2'), extensions.crypt('sample-charger-500179', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:kkr-3'), extensions.crypt('sample-charger-500180', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tvm-1'), extensions.crypt('sample-charger-500181', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tvm-2'), extensions.crypt('sample-charger-500182', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tvm-3'), extensions.crypt('sample-charger-500183', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:vlr-cmc-1'), extensions.crypt('sample-charger-500184', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:vlr-cmc-2'), extensions.crypt('sample-charger-500185', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:vlr-cmc-3'), extensions.crypt('sample-charger-500186', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:vlr-fort-1'), extensions.crypt('sample-charger-500187', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:vlr-fort-2'), extensions.crypt('sample-charger-500188', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:rpt-1'), extensions.crypt('sample-charger-500189', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:rpt-2'), extensions.crypt('sample-charger-500190', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:rpt-3'), extensions.crypt('sample-charger-500191', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tpt-1'), extensions.crypt('sample-charger-500192', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tpt-2'), extensions.crypt('sample-charger-500193', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tpt-3'), extensions.crypt('sample-charger-500194', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:kpm-1'), extensions.crypt('sample-charger-500195', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:kpm-2'), extensions.crypt('sample-charger-500196', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:kpm-3'), extensions.crypt('sample-charger-500197', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:cgl-1'), extensions.crypt('sample-charger-500198', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:cgl-2'), extensions.crypt('sample-charger-500199', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:cgl-3'), extensions.crypt('sample-charger-500200', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tlr-1'), extensions.crypt('sample-charger-500201', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tlr-2'), extensions.crypt('sample-charger-500202', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tlr-3'), extensions.crypt('sample-charger-500203', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:pdk-1'), extensions.crypt('sample-charger-500204', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:pdk-2'), extensions.crypt('sample-charger-500205', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:pdk-3'), extensions.crypt('sample-charger-500206', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:cbe-brookefields-1'), extensions.crypt('sample-charger-500207', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:cbe-brookefields-2'), extensions.crypt('sample-charger-500208', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:cbe-brookefields-3'), extensions.crypt('sample-charger-500209', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:cbe-prozone-1'), extensions.crypt('sample-charger-500210', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:cbe-prozone-2'), extensions.crypt('sample-charger-500211', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:cbe-prozone-3'), extensions.crypt('sample-charger-500212', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:cbe-airport-1'), extensions.crypt('sample-charger-500213', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:cbe-airport-2'), extensions.crypt('sample-charger-500214', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tpr-1'), extensions.crypt('sample-charger-500215', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tpr-2'), extensions.crypt('sample-charger-500216', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tpr-3'), extensions.crypt('sample-charger-500217', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:erd-1'), extensions.crypt('sample-charger-500218', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:erd-2'), extensions.crypt('sample-charger-500219', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:erd-3'), extensions.crypt('sample-charger-500220', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ooty-1'), extensions.crypt('sample-charger-500221', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ooty-2'), extensions.crypt('sample-charger-500222', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ooty-3'), extensions.crypt('sample-charger-500223', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:slm-bus-1'), extensions.crypt('sample-charger-500224', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:slm-bus-2'), extensions.crypt('sample-charger-500225', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:slm-bus-3'), extensions.crypt('sample-charger-500226', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:slm-mall-1'), extensions.crypt('sample-charger-500227', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:slm-mall-2'), extensions.crypt('sample-charger-500228', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:nmk-1'), extensions.crypt('sample-charger-500229', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:nmk-2'), extensions.crypt('sample-charger-500230', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:nmk-3'), extensions.crypt('sample-charger-500231', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:krr-1'), extensions.crypt('sample-charger-500232', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:krr-2'), extensions.crypt('sample-charger-500233', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:krr-3'), extensions.crypt('sample-charger-500234', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:dpi-1'), extensions.crypt('sample-charger-500235', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:dpi-2'), extensions.crypt('sample-charger-500236', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:dpi-3'), extensions.crypt('sample-charger-500237', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:kgi-1'), extensions.crypt('sample-charger-500238', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:kgi-2'), extensions.crypt('sample-charger-500239', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:kgi-3'), extensions.crypt('sample-charger-500240', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hosur-1'), extensions.crypt('sample-charger-500241', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hosur-2'), extensions.crypt('sample-charger-500242', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:mdu-bus-1'), extensions.crypt('sample-charger-500243', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:mdu-bus-2'), extensions.crypt('sample-charger-500244', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:mdu-bus-3'), extensions.crypt('sample-charger-500245', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:mdu-junction-1'), extensions.crypt('sample-charger-500246', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:mdu-junction-2'), extensions.crypt('sample-charger-500247', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:mdu-airport-1'), extensions.crypt('sample-charger-500248', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:mdu-airport-2'), extensions.crypt('sample-charger-500249', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:dgl-1'), extensions.crypt('sample-charger-500250', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:dgl-2'), extensions.crypt('sample-charger-500251', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:dgl-3'), extensions.crypt('sample-charger-500252', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tvl-1'), extensions.crypt('sample-charger-500253', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tvl-2'), extensions.crypt('sample-charger-500254', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tvl-3'), extensions.crypt('sample-charger-500255', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tvl-bus-1'), extensions.crypt('sample-charger-500256', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tvl-bus-2'), extensions.crypt('sample-charger-500257', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tut-1'), extensions.crypt('sample-charger-500258', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tut-2'), extensions.crypt('sample-charger-500259', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tut-3'), extensions.crypt('sample-charger-500260', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ngl-1'), extensions.crypt('sample-charger-500261', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ngl-2'), extensions.crypt('sample-charger-500262', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:ngl-3'), extensions.crypt('sample-charger-500263', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:kny-1'), extensions.crypt('sample-charger-500264', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:kny-2'), extensions.crypt('sample-charger-500265', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:vnr-1'), extensions.crypt('sample-charger-500266', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:vnr-2'), extensions.crypt('sample-charger-500267', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:vnr-3'), extensions.crypt('sample-charger-500268', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:theni-1'), extensions.crypt('sample-charger-500269', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:theni-2'), extensions.crypt('sample-charger-500270', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:theni-3'), extensions.crypt('sample-charger-500271', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tks-1'), extensions.crypt('sample-charger-500272', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tks-2'), extensions.crypt('sample-charger-500273', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:tks-3'), extensions.crypt('sample-charger-500274', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:rmd-1'), extensions.crypt('sample-charger-500275', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:rmd-2'), extensions.crypt('sample-charger-500276', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:rmd-3'), extensions.crypt('sample-charger-500277', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:kkd-1'), extensions.crypt('sample-charger-500278', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:kkd-2'), extensions.crypt('sample-charger-500279', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:kkd-3'), extensions.crypt('sample-charger-500280', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-vikravandi-1'), extensions.crypt('sample-charger-500281', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-vikravandi-2'), extensions.crypt('sample-charger-500282', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-vikravandi-3'), extensions.crypt('sample-charger-500283', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-madhuranthakam-1'), extensions.crypt('sample-charger-500284', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-madhuranthakam-2'), extensions.crypt('sample-charger-500285', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-madhuranthakam-3'), extensions.crypt('sample-charger-500286', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-ulundurpet-1'), extensions.crypt('sample-charger-500287', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-ulundurpet-2'), extensions.crypt('sample-charger-500288', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-ulundurpet-3'), extensions.crypt('sample-charger-500289', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-sriperumbudur-1'), extensions.crypt('sample-charger-500290', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-sriperumbudur-2'), extensions.crypt('sample-charger-500291', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-sriperumbudur-3'), extensions.crypt('sample-charger-500292', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-walajapet-1'), extensions.crypt('sample-charger-500293', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-walajapet-2'), extensions.crypt('sample-charger-500294', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-walajapet-3'), extensions.crypt('sample-charger-500295', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-ambur-1'), extensions.crypt('sample-charger-500296', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-ambur-2'), extensions.crypt('sample-charger-500297', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-ambur-3'), extensions.crypt('sample-charger-500298', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-perundurai-1'), extensions.crypt('sample-charger-500299', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-perundurai-2'), extensions.crypt('sample-charger-500300', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-perundurai-3'), extensions.crypt('sample-charger-500301', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-avinashi-1'), extensions.crypt('sample-charger-500302', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-avinashi-2'), extensions.crypt('sample-charger-500303', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-avinashi-3'), extensions.crypt('sample-charger-500304', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-viralimalai-1'), extensions.crypt('sample-charger-500305', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-viralimalai-2'), extensions.crypt('sample-charger-500306', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-viralimalai-3'), extensions.crypt('sample-charger-500307', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-melur-1'), extensions.crypt('sample-charger-500308', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-melur-2'), extensions.crypt('sample-charger-500309', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-kovilpatti-1'), extensions.crypt('sample-charger-500310', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-kovilpatti-2'), extensions.crypt('sample-charger-500311', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:hw-kovilpatti-3'), extensions.crypt('sample-charger-500312', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:sea-breeze-1'), extensions.crypt('sample-charger-500313', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:sea-breeze-2'), extensions.crypt('sample-charger-500314', extensions.gen_salt('bf'))),
  (pg_temp.sid('tn:sea-breeze-3'), extensions.crypt('sample-charger-500315', extensions.gen_salt('bf')));
insert into public.site_members (id, site_id, phone, name, role, unit_id, all_chargers) values
  (pg_temp.sid('tn-t-suresh'), pg_temp.sid('tn:cbe-brookefields'), pg_temp.ph('suresh'), 'Suresh K', 'manager', null, true),
  (pg_temp.sid('tn-t-nisha'), pg_temp.sid('tn:mdu-bus'), pg_temp.ph('nisha'), 'Nisha V', 'operator', null, false);
insert into public.site_member_chargers (member_id, charger_id) values
  (pg_temp.sid('tn-t-nisha'), pg_temp.sid('tn:mdu-bus-1')),
  (pg_temp.sid('tn-t-nisha'), pg_temp.sid('tn:mdu-bus-2'));
insert into public.units (id, site_id, kind, name, monthly_cap_kwh) values
  (pg_temp.sid('tn-u-tidel'), pg_temp.sid('tn:ch-tidel'), 'office', 'Tidel Park tenants', 500),
  (pg_temp.sid('tn-u-villa12'), pg_temp.sid('tn:sea-breeze'), 'room', 'Villa 12', 40),
  (pg_temp.sid('tn-u-villa14'), pg_temp.sid('tn:sea-breeze'), 'room', 'Villa 14', 40);
insert into public.unit_chargers (unit_id, charger_id) values
  (pg_temp.sid('tn-u-tidel'), pg_temp.sid('tn:ch-tidel-2')),
  (pg_temp.sid('tn-u-villa12'), pg_temp.sid('tn:sea-breeze-2')),
  (pg_temp.sid('tn-u-villa12'), pg_temp.sid('tn:sea-breeze-3')),
  (pg_temp.sid('tn-u-villa14'), pg_temp.sid('tn:sea-breeze-2')),
  (pg_temp.sid('tn-u-villa14'), pg_temp.sid('tn:sea-breeze-3'));
insert into public.access_entries (id, site_id, unit_id, phone, name, kind, all_chargers, price_rule, price_value, day_kwh, month_kwh,
                                   hours_from, hours_to, valid_until, after_limit, paused, created_at) values
  (pg_temp.sid('tn-e1'), pg_temp.sid('tn:ch-tidel'), pg_temp.sid('tn-u-tidel'), pg_temp.ph('vignesh'), 'Vignesh R', 'employee', true, 'free', null, 10, 150, 480, 1260, null, 'stop', false, now() - interval '20 days'),
  (pg_temp.sid('tn-e2'), pg_temp.sid('tn:sea-breeze'), pg_temp.sid('tn-u-villa12'), pg_temp.ph('visitor'), 'Villa 12 guest', 'guest', true, 'free', null, 20, null, null, null, now() + interval '3 days', 'stop', false, now() - interval '1 day'),
  (pg_temp.sid('tn-e3'), pg_temp.sid('tn:sea-breeze'), pg_temp.sid('tn-u-villa14'), pg_temp.ph('priyan'), 'Villa 14 guest', 'guest', true, 'percent_off', 50, 15, null, null, null, now() + interval '2 days', 'charger_price', false, now() - interval '6 hours');
insert into public.offers (id, site_id, unit_id, title, kind, value, audience, audience_unit_id, audience_kind, days, hours_from, hours_to, valid_until, daily_cap_kwh, active) values
  (pg_temp.sid('tn-o0'), pg_temp.sid('tn:ch-phoenix'), null, 'Weekday shoppers, 20% off', 'percent_off', 20, 'everyone', null, null, 'weekdays', 660, 1020, null, null, true),
  (pg_temp.sid('tn-o1'), pg_temp.sid('tn:ch-ea'), null, 'Movie night: ₹15/kWh', 'fixed_price', 15, 'everyone', null, null, 'all', 1140, 1320, null, null, true),
  (pg_temp.sid('tn-o2'), pg_temp.sid('tn:ch-vr'), null, 'First 5 kWh free', 'free_kwh', 5, 'everyone', null, null, 'all', null, null, null, 5, true),
  (pg_temp.sid('tn-o3'), pg_temp.sid('tn:ch-airport'), null, 'Early flyers, 25% off', 'percent_off', 25, 'everyone', null, null, 'all', 300, 540, null, null, true),
  (pg_temp.sid('tn-o4'), pg_temp.sid('tn:ch-ecr'), null, 'Weekend breakfast, 15% off', 'percent_off', 15, 'everyone', null, null, 'weekends', 420, 660, null, null, true),
  (pg_temp.sid('tn-o5'), pg_temp.sid('tn:cbe-brookefields'), null, 'Shop and charge, 10% off', 'percent_off', 10, 'everyone', null, null, 'all', null, null, null, null, true),
  (pg_temp.sid('tn-o6'), pg_temp.sid('tn:ooty'), null, 'Hill climb top-up: 3 kWh free', 'free_kwh', 3, 'everyone', null, null, 'all', null, null, null, 3, true),
  (pg_temp.sid('tn-o7'), pg_temp.sid('tn:mdu-junction'), null, 'Night trains: ₹16/kWh', 'fixed_price', 16, 'everyone', null, null, 'all', 1260, 1440, null, null, true),
  (pg_temp.sid('tn-o8'), pg_temp.sid('tn:hw-vikravandi'), null, 'Highway travellers, 10% off', 'percent_off', 10, 'everyone', null, null, 'all', null, null, null, null, true),
  (pg_temp.sid('tn-o9'), pg_temp.sid('tn:hw-ulundurpet'), null, 'Lunch break, 20% off', 'percent_off', 20, 'everyone', null, null, 'all', 720, 900, null, null, true),
  (pg_temp.sid('tn-o10'), pg_temp.sid('tn:kny'), null, 'Sunset special, 15% off', 'percent_off', 15, 'everyone', null, null, 'all', 1020, 1170, null, null, true),
  (pg_temp.sid('tn-o11'), pg_temp.sid('tn:sea-breeze'), null, 'Dinner guests, 30% off', 'percent_off', 30, 'everyone', null, null, 'all', 1140, 1380, null, null, true);
insert into public.reviews (charger_id, user_id, stars, text, reply, replied_by, replied_at, created_at) values
  (pg_temp.sid('tn:ch-phoenix-1'), pg_temp.sid('karthik'), 5, 'Charged while we had lunch. Perfect.', null, null, null, now() - interval '17 days'),
  (pg_temp.sid('tn:ch-phoenix-2'), pg_temp.sid('vignesh'), 4, 'Worked well. Parking signs could be clearer.', null, null, null, now() - interval '18 days'),
  (pg_temp.sid('tn:ch-phoenix-3'), pg_temp.sid('fathima'), 5, 'Fast and easy, will come again.', null, null, null, now() - interval '19 days'),
  (pg_temp.sid('tn:ch-ea-1'), pg_temp.sid('ananya'), 5, 'Clean place, the charger worked first time.', null, null, null, now() - interval '14 days'),
  (pg_temp.sid('tn:ch-ea-2'), pg_temp.sid('ganesh'), 5, 'Good speed and the staff helped me park.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '2 days', now() - interval '15 days'),
  (pg_temp.sid('tn:ch-ea-3'), pg_temp.sid('test'), 5, 'Fast and easy, will come again.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '3 days', now() - interval '16 days'),
  (pg_temp.sid('tn:ch-vr-1'), pg_temp.sid('vignesh'), 5, 'Clean place, the charger worked first time.', null, null, null, now() - interval '20 days'),
  (pg_temp.sid('tn:ch-airport-1'), pg_temp.sid('karthik'), 5, 'Charged while we had lunch. Perfect.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '1 days', now() - interval '18 days'),
  (pg_temp.sid('tn:ch-airport-2'), pg_temp.sid('vignesh'), 5, 'Good speed and the staff helped me park.', null, null, null, now() - interval '19 days'),
  (pg_temp.sid('tn:ch-tidel-1'), pg_temp.sid('visitor'), 5, 'Good speed and the staff helped me park.', null, null, null, now() - interval '12 days'),
  (pg_temp.sid('tn:ch-dlf-1'), pg_temp.sid('kavitha'), 4, 'Good charger, a little crowded in the evening.', null, null, null, now() - interval '14 days'),
  (pg_temp.sid('tn:ch-dlf-3'), pg_temp.sid('karthik'), 4, 'Good charger, a little crowded in the evening.', null, null, null, now() - interval '15 days'),
  (pg_temp.sid('tn:ch-omr-1'), pg_temp.sid('priyan'), 4, 'Easy to find with the app pin.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '1 days', now() - interval '7 days'),
  (pg_temp.sid('tn:ch-ecr-1'), pg_temp.sid('fathima'), 4, 'Easy to find with the app pin.', null, null, null, now() - interval '8 days'),
  (pg_temp.sid('tn:ch-ecr-2'), pg_temp.sid('anitha'), 5, 'Good speed and the staff helped me park.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '2 days', now() - interval '9 days'),
  (pg_temp.sid('tn:ch-tnagar-1'), pg_temp.sid('fathima'), 2, 'One charger was not working when I came.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '1 days', now() - interval '17 days'),
  (pg_temp.sid('tn:ch-cmbt-1'), pg_temp.sid('rahul'), 5, 'Charged while we had lunch. Perfect.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '1 days', now() - interval '10 days'),
  (pg_temp.sid('tn:ch-porur-1'), pg_temp.sid('anitha'), 4, 'Good charger, a little crowded in the evening.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '1 days', now() - interval '8 days'),
  (pg_temp.sid('tn:ch-porur-2'), pg_temp.sid('priyan'), 3, 'OK, but no shade at the bays.', null, null, null, now() - interval '9 days'),
  (pg_temp.sid('tn:ch-tambaram-1'), pg_temp.sid('visitor'), 5, 'Charged while we had lunch. Perfect.', null, null, null, now() - interval '16 days'),
  (pg_temp.sid('tn:ch-tambaram-2'), pg_temp.sid('kavitha'), 4, 'Worked well. Parking signs could be clearer.', null, null, null, now() - interval '17 days'),
  (pg_temp.sid('tn:ch-tambaram-1'), pg_temp.sid('karthik'), 4, 'Worked well. Parking signs could be clearer.', null, null, null, now() - interval '18 days'),
  (pg_temp.sid('tn:try-cbs-1'), pg_temp.sid('rahul'), 3, 'Charged fine but took a while to start.', null, null, null, now() - interval '8 days'),
  (pg_temp.sid('tn:try-chathiram-1'), pg_temp.sid('fathima'), 3, 'Charged fine but took a while to start.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '1 days', now() - interval '14 days'),
  (pg_temp.sid('tn:try-chathiram-2'), pg_temp.sid('anitha'), 3, 'Charged fine but took a while to start.', null, null, null, now() - interval '15 days'),
  (pg_temp.sid('tn:try-chathiram-1'), pg_temp.sid('priyan'), 4, 'Easy to find with the app pin.', null, null, null, now() - interval '16 days'),
  (pg_temp.sid('tn:try-airport-1'), pg_temp.sid('test'), 4, 'Worked well. Parking signs could be clearer.', null, null, null, now() - interval '7 days'),
  (pg_temp.sid('tn:tnj-temple-1'), pg_temp.sid('ganesh'), 3, 'OK, but no shade at the bays.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '1 days', now() - interval '15 days'),
  (pg_temp.sid('tn:tvr-1'), pg_temp.sid('anitha'), 5, 'Clean place, the charger worked first time.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '1 days', now() - interval '5 days'),
  (pg_temp.sid('tn:tvr-2'), pg_temp.sid('priyan'), 4, 'Easy to find with the app pin.', null, null, null, now() - interval '6 days'),
  (pg_temp.sid('tn:tvr-3'), pg_temp.sid('ananya'), 5, 'Charged while we had lunch. Perfect.', null, null, null, now() - interval '7 days'),
  (pg_temp.sid('tn:ngp-1'), pg_temp.sid('vignesh'), 4, 'Worked well. Parking signs could be clearer.', null, null, null, now() - interval '14 days'),
  (pg_temp.sid('tn:ngp-2'), pg_temp.sid('fathima'), 3, 'OK, but no shade at the bays.', null, null, null, now() - interval '15 days'),
  (pg_temp.sid('tn:pmb-1'), pg_temp.sid('anitha'), 4, 'Easy to find with the app pin.', null, null, null, now() - interval '13 days'),
  (pg_temp.sid('tn:ari-1'), pg_temp.sid('anitha'), 3, 'OK, but no shade at the bays.', null, null, null, now() - interval '19 days'),
  (pg_temp.sid('tn:vpm-1'), pg_temp.sid('karthik'), 5, 'Fast and easy, will come again.', null, null, null, now() - interval '16 days'),
  (pg_temp.sid('tn:tvm-1'), pg_temp.sid('rahul'), 3, 'OK, but no shade at the bays.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '1 days', now() - interval '4 days'),
  (pg_temp.sid('tn:vlr-fort-1'), pg_temp.sid('priyan'), 3, 'OK, but no shade at the bays.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '1 days', now() - interval '8 days'),
  (pg_temp.sid('tn:tpt-1'), pg_temp.sid('test'), 5, 'Clean place, the charger worked first time.', null, null, null, now() - interval '4 days'),
  (pg_temp.sid('tn:tpt-2'), pg_temp.sid('rahul'), 5, 'Good speed and the staff helped me park.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '2 days', now() - interval '5 days'),
  (pg_temp.sid('tn:cgl-1'), pg_temp.sid('ananya'), 5, 'Clean place, the charger worked first time.', null, null, null, now() - interval '10 days'),
  (pg_temp.sid('tn:cgl-3'), pg_temp.sid('ganesh'), 4, 'Worked well. Parking signs could be clearer.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '2 days', now() - interval '11 days'),
  (pg_temp.sid('tn:cgl-1'), pg_temp.sid('test'), 5, 'Fast and easy, will come again.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '3 days', now() - interval '12 days'),
  (pg_temp.sid('tn:tlr-1'), pg_temp.sid('kavitha'), 3, 'Charged fine but took a while to start.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '1 days', now() - interval '21 days'),
  (pg_temp.sid('tn:tlr-2'), pg_temp.sid('karthik'), 4, 'Easy to find with the app pin.', null, null, null, now() - interval '22 days'),
  (pg_temp.sid('tn:tlr-3'), pg_temp.sid('vignesh'), 5, 'Good speed and the staff helped me park.', 'Thank you for charging with us.', pg_temp.sid('kavitha'), now() - interval '3 days', now() - interval '23 days'),
  (pg_temp.sid('tn:pdk-1'), pg_temp.sid('anitha'), 5, 'Good speed and the staff helped me park.', null, null, null, now() - interval '4 days'),
  (pg_temp.sid('tn:pdk-2'), pg_temp.sid('priyan'), 3, 'OK, but no shade at the bays.', null, null, null, now() - interval '5 days'),
  (pg_temp.sid('tn:cbe-brookefields-1'), pg_temp.sid('anitha'), 5, 'Fast and easy, will come again.', null, null, null, now() - interval '7 days'),
  (pg_temp.sid('tn:cbe-brookefields-2'), pg_temp.sid('priyan'), 5, 'Clean place, the charger worked first time.', null, null, null, now() - interval '8 days'),
  (pg_temp.sid('tn:cbe-prozone-1'), pg_temp.sid('anitha'), 4, 'Worked well. Parking signs could be clearer.', 'Thank you for charging with us.', pg_temp.sid('ganesh'), now() - interval '1 days', now() - interval '12 days'),
  (pg_temp.sid('tn:cbe-prozone-2'), pg_temp.sid('priyan'), 5, 'Good speed and the staff helped me park.', 'Thank you for charging with us.', pg_temp.sid('ganesh'), now() - interval '2 days', now() - interval '13 days'),
  (pg_temp.sid('tn:tpr-1'), pg_temp.sid('anitha'), 5, 'Fast and easy, will come again.', null, null, null, now() - interval '10 days'),
  (pg_temp.sid('tn:tpr-2'), pg_temp.sid('priyan'), 3, 'OK, but no shade at the bays.', null, null, null, now() - interval '11 days'),
  (pg_temp.sid('tn:erd-1'), pg_temp.sid('rahul'), 5, 'Clean place, the charger worked first time.', null, null, null, now() - interval '15 days'),
  (pg_temp.sid('tn:ooty-1'), pg_temp.sid('ganesh'), 4, 'Good charger, a little crowded in the evening.', 'Thank you for charging with us.', pg_temp.sid('ganesh'), now() - interval '1 days', now() - interval '8 days'),
  (pg_temp.sid('tn:ooty-2'), pg_temp.sid('test'), 4, 'Good charger, a little crowded in the evening.', null, null, null, now() - interval '9 days'),
  (pg_temp.sid('tn:krr-1'), pg_temp.sid('visitor'), 5, 'Charged while we had lunch. Perfect.', null, null, null, now() - interval '6 days'),
  (pg_temp.sid('tn:kgi-1'), pg_temp.sid('ganesh'), 3, 'Charged fine but took a while to start.', 'Thank you for charging with us.', pg_temp.sid('ganesh'), now() - interval '1 days', now() - interval '20 days'),
  (pg_temp.sid('tn:kgi-2'), pg_temp.sid('test'), 5, 'Charged while we had lunch. Perfect.', null, null, null, now() - interval '21 days'),
  (pg_temp.sid('tn:hosur-1'), pg_temp.sid('anitha'), 4, 'Easy to find with the app pin.', null, null, null, now() - interval '21 days'),
  (pg_temp.sid('tn:hosur-2'), pg_temp.sid('priyan'), 4, 'Easy to find with the app pin.', 'Thank you for charging with us.', pg_temp.sid('ganesh'), now() - interval '2 days', now() - interval '22 days'),
  (pg_temp.sid('tn:mdu-bus-1'), pg_temp.sid('kavitha'), 3, 'Charged fine but took a while to start.', null, null, null, now() - interval '8 days'),
  (pg_temp.sid('tn:mdu-junction-1'), pg_temp.sid('karthik'), 3, 'Charged fine but took a while to start.', null, null, null, now() - interval '3 days'),
  (pg_temp.sid('tn:mdu-junction-2'), pg_temp.sid('vignesh'), 2, 'One charger was not working when I came.', null, null, null, now() - interval '4 days'),
  (pg_temp.sid('tn:mdu-airport-1'), pg_temp.sid('anitha'), 5, 'Charged while we had lunch. Perfect.', null, null, null, now() - interval '3 days'),
  (pg_temp.sid('tn:mdu-airport-2'), pg_temp.sid('priyan'), 4, 'Easy to find with the app pin.', null, null, null, now() - interval '4 days'),
  (pg_temp.sid('tn:tvl-1'), pg_temp.sid('visitor'), 5, 'Clean place, the charger worked first time.', 'Thank you for charging with us.', pg_temp.sid('anitha'), now() - interval '1 days', now() - interval '13 days'),
  (pg_temp.sid('tn:tut-1'), pg_temp.sid('ananya'), 4, 'Easy to find with the app pin.', null, null, null, now() - interval '2 days'),
  (pg_temp.sid('tn:tut-2'), pg_temp.sid('ganesh'), 5, 'Charged while we had lunch. Perfect.', null, null, null, now() - interval '3 days'),
  (pg_temp.sid('tn:tut-3'), pg_temp.sid('test'), 5, 'Charged while we had lunch. Perfect.', 'Thank you for charging with us.', pg_temp.sid('anitha'), now() - interval '3 days', now() - interval '4 days'),
  (pg_temp.sid('tn:ngl-1'), pg_temp.sid('test'), 5, 'Good speed and the staff helped me park.', null, null, null, now() - interval '10 days'),
  (pg_temp.sid('tn:ngl-2'), pg_temp.sid('rahul'), 5, 'Fast and easy, will come again.', null, null, null, now() - interval '11 days'),
  (pg_temp.sid('tn:ngl-3'), pg_temp.sid('visitor'), 5, 'Clean place, the charger worked first time.', 'Thank you for charging with us.', pg_temp.sid('anitha'), now() - interval '3 days', now() - interval '12 days'),
  (pg_temp.sid('tn:kny-1'), pg_temp.sid('visitor'), 5, 'Fast and easy, will come again.', 'Thank you for charging with us.', pg_temp.sid('anitha'), now() - interval '1 days', now() - interval '13 days'),
  (pg_temp.sid('tn:kny-2'), pg_temp.sid('kavitha'), 3, 'OK, but no shade at the bays.', null, null, null, now() - interval '14 days'),
  (pg_temp.sid('tn:kny-1'), pg_temp.sid('karthik'), 5, 'Good speed and the staff helped me park.', 'Thank you for charging with us.', pg_temp.sid('anitha'), now() - interval '3 days', now() - interval '15 days'),
  (pg_temp.sid('tn:tks-1'), pg_temp.sid('test'), 5, 'Fast and easy, will come again.', null, null, null, now() - interval '10 days'),
  (pg_temp.sid('tn:rmd-1'), pg_temp.sid('test'), 4, 'Good charger, a little crowded in the evening.', null, null, null, now() - interval '3 days'),
  (pg_temp.sid('tn:kkd-1'), pg_temp.sid('ananya'), 4, 'Easy to find with the app pin.', 'Thank you for charging with us.', pg_temp.sid('anitha'), now() - interval '1 days', now() - interval '10 days'),
  (pg_temp.sid('tn:hw-madhuranthakam-1'), pg_temp.sid('rahul'), 5, 'Good speed and the staff helped me park.', null, null, null, now() - interval '8 days'),
  (pg_temp.sid('tn:hw-madhuranthakam-2'), pg_temp.sid('visitor'), 3, 'Charged fine but took a while to start.', null, null, null, now() - interval '9 days'),
  (pg_temp.sid('tn:hw-madhuranthakam-3'), pg_temp.sid('kavitha'), 4, 'Good charger, a little crowded in the evening.', null, null, null, now() - interval '10 days'),
  (pg_temp.sid('tn:hw-ulundurpet-1'), pg_temp.sid('ganesh'), 5, 'Charged while we had lunch. Perfect.', null, null, null, now() - interval '20 days'),
  (pg_temp.sid('tn:hw-ulundurpet-2'), pg_temp.sid('test'), 4, 'Good charger, a little crowded in the evening.', 'Thank you for charging with us.', pg_temp.sid('anitha'), now() - interval '2 days', now() - interval '21 days'),
  (pg_temp.sid('tn:hw-sriperumbudur-1'), pg_temp.sid('kavitha'), 3, 'OK, but no shade at the bays.', null, null, null, now() - interval '19 days'),
  (pg_temp.sid('tn:hw-walajapet-1'), pg_temp.sid('rahul'), 5, 'Charged while we had lunch. Perfect.', 'Thank you for charging with us.', pg_temp.sid('anitha'), now() - interval '1 days', now() - interval '15 days'),
  (pg_temp.sid('tn:hw-walajapet-2'), pg_temp.sid('visitor'), 3, 'Charged fine but took a while to start.', null, null, null, now() - interval '16 days'),
  (pg_temp.sid('tn:hw-ambur-1'), pg_temp.sid('visitor'), 5, 'Charged while we had lunch. Perfect.', null, null, null, now() - interval '12 days'),
  (pg_temp.sid('tn:hw-ambur-2'), pg_temp.sid('kavitha'), 5, 'Fast and easy, will come again.', null, null, null, now() - interval '13 days'),
  (pg_temp.sid('tn:hw-perundurai-1'), pg_temp.sid('vignesh'), 4, 'Easy to find with the app pin.', 'Thank you for charging with us.', pg_temp.sid('anitha'), now() - interval '1 days', now() - interval '12 days'),
  (pg_temp.sid('tn:hw-avinashi-1'), pg_temp.sid('vignesh'), 5, 'Fast and easy, will come again.', null, null, null, now() - interval '16 days'),
  (pg_temp.sid('tn:hw-avinashi-2'), pg_temp.sid('fathima'), 5, 'Fast and easy, will come again.', 'Thank you for charging with us.', pg_temp.sid('anitha'), now() - interval '2 days', now() - interval '17 days'),
  (pg_temp.sid('tn:hw-avinashi-3'), pg_temp.sid('anitha'), 4, 'Worked well. Parking signs could be clearer.', null, null, null, now() - interval '18 days'),
  (pg_temp.sid('tn:hw-viralimalai-1'), pg_temp.sid('test'), 4, 'Worked well. Parking signs could be clearer.', null, null, null, now() - interval '17 days'),
  (pg_temp.sid('tn:hw-viralimalai-2'), pg_temp.sid('rahul'), 4, 'Good charger, a little crowded in the evening.', 'Thank you for charging with us.', pg_temp.sid('anitha'), now() - interval '2 days', now() - interval '18 days'),
  (pg_temp.sid('tn:hw-viralimalai-3'), pg_temp.sid('visitor'), 4, 'Worked well. Parking signs could be clearer.', null, null, null, now() - interval '19 days'),
  (pg_temp.sid('tn:hw-melur-1'), pg_temp.sid('karthik'), 4, 'Good charger, a little crowded in the evening.', 'Thank you for charging with us.', pg_temp.sid('anitha'), now() - interval '1 days', now() - interval '15 days'),
  (pg_temp.sid('tn:hw-kovilpatti-1'), pg_temp.sid('karthik'), 2, 'One charger was not working when I came.', null, null, null, now() - interval '18 days'),
  (pg_temp.sid('tn:sea-breeze-1'), pg_temp.sid('karthik'), 4, 'Easy to find with the app pin.', 'Thank you for charging with us.', pg_temp.sid('rohit'), now() - interval '1 days', now() - interval '20 days');
insert into public.bookings (id, charger_id, connector_no, user_id, vehicle_id, starts_at, ends_at, status, session_id, created_by, created_at)
select pg_temp.sid(x.k), pg_temp.sid(x.c), 1, pg_temp.sid(x.u), (select id from public.vehicles v where v.user_id = pg_temp.sid(x.u) and v.is_default),
       x.at, x.at + make_interval(mins => x.mins), 'booked', null, pg_temp.sid(x.u), now() - interval '3 hours'
  from (values
    ('tn-b0', 'tn:ch-phoenix-1', 'test', now() + interval '1 day 2 hours', 60),
    ('tn-b1', 'tn:ch-vr-2', 'karthik', now() + interval '5 hours', 45),
    ('tn-b2', 'tn:ch-central-1', 'rahul', now() + interval '2 days', 60)
  ) x(k, c, u, at, mins);
insert into public.family_members (owner_id, phone, name, day_kwh, week_kwh, month_kwh, carry)
values (pg_temp.sid('priyan'), pg_temp.ph('fathima'), 'Fathima Z', 10, 40, 120, false);
update public.profiles set limit_day = 25, limit_week = 120, limit_month = 400 where id = pg_temp.sid('test');
update public.profiles set limit_month = 250 where id = pg_temp.sid('karthik');
insert into public.charger_events (charger_id, at, kind, detail, by_user) values
  (pg_temp.sid('tn:ch-phoenix-2'), now() - interval '5 hours', 'settings', '{"down": "maintenance"}', pg_temp.sid('kavitha')),
  (pg_temp.sid('tn:ch-ea-3'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:ch-ea-4'), now() - interval '5 hours', 'settings', '{"down": "maintenance"}', pg_temp.sid('kavitha')),
  (pg_temp.sid('tn:ch-airport-4'), now() - interval '5 hours', 'settings', '{"down": "maintenance"}', pg_temp.sid('kavitha')),
  (pg_temp.sid('tn:ch-dlf-2'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:ch-ecr-1'), now() - interval '5 hours', 'settings', '{"down": "maintenance"}', pg_temp.sid('kavitha')),
  (pg_temp.sid('tn:ch-tnagar-1'), now() - interval '5 hours', 'settings', '{"down": "broken"}', pg_temp.sid('kavitha')),
  (pg_temp.sid('tn:ch-tnagar-2'), now() - interval '5 hours', 'settings', '{"down": "broken"}', pg_temp.sid('kavitha')),
  (pg_temp.sid('tn:ch-central-3'), now() - interval '5 hours', 'settings', '{"down": "maintenance"}', pg_temp.sid('kavitha')),
  (pg_temp.sid('tn:ch-tambaram-2'), now() - interval '5 hours', 'settings', '{"down": "maintenance"}', pg_temp.sid('kavitha')),
  (pg_temp.sid('tn:try-cbs-3'), now() - interval '5 hours', 'settings', '{"down": "maintenance"}', pg_temp.sid('kavitha')),
  (pg_temp.sid('tn:try-airport-1'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:tvr-1'), now() - interval '2 hours', 'status', '{"from": "available", "to": "faulted", "connector": 1, "error": "OverCurrentFailure"}', null),
  (pg_temp.sid('tn:pmb-2'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:ari-1'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:ari-3'), now() - interval '5 hours', 'settings', '{"down": "broken"}', pg_temp.sid('kavitha')),
  (pg_temp.sid('tn:cud-2'), now() - interval '5 hours', 'settings', '{"down": "maintenance"}', pg_temp.sid('kavitha')),
  (pg_temp.sid('tn:vpm-3'), now() - interval '5 hours', 'settings', '{"down": "maintenance"}', pg_temp.sid('kavitha')),
  (pg_temp.sid('tn:tvm-1'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:vlr-cmc-1'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:vlr-cmc-3'), now() - interval '2 hours', 'status', '{"from": "available", "to": "faulted", "connector": 1, "error": "OverCurrentFailure"}', null),
  (pg_temp.sid('tn:cgl-1'), now() - interval '2 hours', 'status', '{"from": "available", "to": "faulted", "connector": 1, "error": "GroundFailure"}', null),
  (pg_temp.sid('tn:cgl-2'), now() - interval '5 hours', 'settings', '{"down": "broken"}', pg_temp.sid('kavitha')),
  (pg_temp.sid('tn:cbe-brookefields-2'), now() - interval '5 hours', 'settings', '{"down": "maintenance"}', pg_temp.sid('ganesh')),
  (pg_temp.sid('tn:cbe-airport-2'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:ooty-1'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:kgi-1'), now() - interval '5 hours', 'settings', '{"down": "maintenance"}', pg_temp.sid('ganesh')),
  (pg_temp.sid('tn:kgi-2'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:mdu-junction-1'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:mdu-junction-2'), now() - interval '5 hours', 'settings', '{"down": "broken"}', pg_temp.sid('anitha')),
  (pg_temp.sid('tn:kny-2'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:rmd-1'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:kkd-3'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:hw-vikravandi-2'), now() - interval '5 hours', 'settings', '{"down": "broken"}', pg_temp.sid('anitha')),
  (pg_temp.sid('tn:hw-madhuranthakam-2'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:hw-ulundurpet-1'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:hw-sriperumbudur-3'), now() - interval '5 hours', 'settings', '{"down": "maintenance"}', pg_temp.sid('anitha')),
  (pg_temp.sid('tn:hw-walajapet-2'), now() - interval '5 hours', 'settings', '{"down": "maintenance"}', pg_temp.sid('anitha')),
  (pg_temp.sid('tn:hw-avinashi-1'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:hw-viralimalai-3'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:hw-melur-1'), now() - interval '2 hours', 'offline', '{}', null),
  (pg_temp.sid('tn:hw-kovilpatti-1'), now() - interval '5 hours', 'settings', '{"down": "broken"}', pg_temp.sid('anitha'));
insert into public.notifications (user_id, kind, title, body, data, read_at, created_at) values
  (pg_temp.sid('kavitha'), 'charger_down', 'DC 1 has a fault', 'OverCurrentFailure', jsonb_build_object('charger', pg_temp.sid('tn:tvr-1')), null, now() - interval '2 hours'),
  (pg_temp.sid('visitor'), 'access_given', 'You may charge at Sea Breeze Resort', 'Villa 12: 20 kWh a day, free, for 3 days.', '{}', null, now() - interval '1 day');

-- WayTara Office is a real site with the real ZEV Point charger: no sample team, units or access there,
-- so no test account (or store reviewer) can start or manage the real charger
-- (only where the real ZEV Point is there: a fresh test database keeps the sample office)
delete from public.access_entries where site_id = pg_temp.sid('waytara') and exists (select 1 from public.chargers where id = pg_temp.sid('w1') and ocpp_id not like 'SAMPLE-%');
delete from public.site_members where site_id = pg_temp.sid('waytara') and exists (select 1 from public.chargers where id = pg_temp.sid('w1') and ocpp_id not like 'SAMPLE-%');
delete from public.units where site_id = pg_temp.sid('waytara') and exists (select 1 from public.chargers where id = pg_temp.sid('w1') and ocpp_id not like 'SAMPLE-%');

commit;
