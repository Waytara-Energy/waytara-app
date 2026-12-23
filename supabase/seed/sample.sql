-- WayTara Charge: sample data for testing. Everything here is made up and marked is_sample.
-- The same sites, people and numbers as the management design in the app (apps/mobile/src/data/manage.ts).
-- Remove it all with remove-sample.sql before real customers use the server; check-sample.sql proves nothing is left.
--
-- Sign in with these test numbers (Supabase test OTP numbers, code 123456):
--   99999 00001  Test driver (on WayTara Office's list, has a wallet, a family member and cars)
--   99999 00010  Sanjay R: owner of Lakeview Mall, Marina Heights and Palm Court; viewer at WayTara Office
--   99999 00011  Kavya S: manager at Lakeview Mall          99999 00012  Ravi T: operator for three mall chargers
--   99999 00013  Deepa G: viewer at Lakeview Mall            99999 00030  Divya M: Brew Lane Café's admin (a store)
--   99999 00103  Naveen K: Flat 4B's admin at Marina Heights 99999 00090  WayTara admin (staff)
--   99999 00091  WayTara engineer                            99999 00092  WayTara support

begin;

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
  (pg_temp.sid('c-waytara'), 'WayTara Office (sample)', 'WayTara Energy (sample)', '33WAYTA1234R1Z9', 'Luz Church Road, Mylapore, Chennai 600004', 'office@waytara.example', pg_temp.ph('wt-owner'), 'active', true);

insert into public.customer_owners (customer_id, phone, name) values
  (pg_temp.sid('c-lakeview'), pg_temp.ph('sanjay'), 'Sanjay R'),
  (pg_temp.sid('c-marina'), pg_temp.ph('sanjay'), 'Sanjay R'),
  (pg_temp.sid('c-palm'), pg_temp.ph('sanjay'), 'Sanjay R'),
  (pg_temp.sid('c-waytara'), pg_temp.ph('wt-owner'), 'WayTara Office admin');

-- ───────────── Sites ─────────────

insert into public.sites (id, customer_id, name, kind, address, area, pincode, lat, lng, open_from, open_to, facilities, update_text, listing,
                          seller_name, seller_gstin, gst_rate, test_mode) values
  (pg_temp.sid('lakeview'), pg_temp.sid('c-lakeview'), 'Lakeview Mall', 'mall', '100 Feet Road, Vadapalani, Chennai', 'Vadapalani', '600026', 13.0505, 80.2121,
   600, 1380, '{restroom,cafe,shop,food,wifi,parking,cctv,wheelchair}', 'Chargers are on level B2. Parking is ₹40 an hour.', 'public',
   'Lakeview Retail Pvt Ltd', '33ABCDE1234F1Z5', 18, true),
  (pg_temp.sid('marina'), pg_temp.sid('c-marina'), 'Marina Heights Apartments', 'apartment', 'Santhome High Road, Santhome, Chennai', 'Santhome', '600004', 13.0337, 80.2785,
   null, null, '{parking,cctv,security}', 'Visitors: tell the gate you are here to charge.', 'public',
   'Marina Heights Residents'' Welfare Association', null, null, true),
  (pg_temp.sid('palm'), pg_temp.sid('c-palm'), 'Palm Court Hotel', 'hotel', 'GST Road, Guindy, Chennai', 'Guindy', '600032', 13.0067, 80.2206,
   null, null, '{restroom,cafe,food,wifi,parking,cctv,security}', null, 'public',
   'Palm Court Hospitality LLP', '33PQRSX6789L1Z2', 18, true),
  (pg_temp.sid('waytara'), pg_temp.sid('c-waytara'), 'WayTara Office (sample)', 'office', 'Luz Church Road, Mylapore, Chennai', 'Mylapore', '600004', 13.0339, 80.2697,
   null, null, '{restroom,wifi,parking,drinking_water,cctv}', null, 'public',
   'WayTara Energy (sample)', '33WAYTA1234R1Z9', 18, true);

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
  ('tm-eng', 'w1'), ('tm-sales', 'w1'), ('tm-sales', 'w2')) x(u, c);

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
       case when h.method in ('upi', 'card') then ceil(h.kwh * h.price / 100) * 100 when h.method = 'wallet' then ceil(h.kwh * h.price) else 0 end,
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

-- UPI and card charges were paid before they started; what was not used goes back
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
    ('live-h1', 'h1', 'g204', 'g1', 'booking', 'free', 0, 21, 21, 30, 12.3, 41, 58, 18),
    ('live-w2', 'w2', 'visitor', null, 'app', 'wallet', 300, 20, 20, 0, 5.4, 27, 41, 12)
  ) x(k, c, u, e, src, m, pre, price, list, free, kwh, kw, soc, mins)
  join public.chargers ch on ch.id = pg_temp.sid(x.c) join public.sites s on s.id = ch.site_id;
update public.sessions set id_tag = private.id_tag(id) where id_tag is null;
insert into public.wallet_holds (user_id, session_id, amount) values (pg_temp.sid('visitor'), pg_temp.sid('live-w2'), 300);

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
  (pg_temp.sid('w2'), pg_temp.sid('test'), 4, 'Quick and the guard showed me where to park.', null, null, null, now() - interval '6 days');

insert into public.reports (id, user_id, charger_id, problem, status, seen, created_at, closed_at) values
  (pg_temp.sid('t1'), pg_temp.sid('ganesh'), pg_temp.sid('m4'), 'stop', 'open', true, now() - interval '200 minutes', null),
  (pg_temp.sid('t2'), pg_temp.sid('nisha'), pg_temp.sid('m2'), 'start', 'answered', false, now() - interval '4 days', null),
  (pg_temp.sid('t3'), pg_temp.sid('test'), pg_temp.sid('w2'), 'amount', 'closed', true, now() - interval '8 days', now() - interval '7 days');
insert into public.report_messages (report_id, author, side, text, created_at) values
  (pg_temp.sid('t1'), pg_temp.sid('ganesh'), 'driver', 'The charger stopped by itself after 10 minutes.', now() - interval '200 minutes'),
  (pg_temp.sid('t2'), pg_temp.sid('nisha'), 'driver', 'I paid but the charge did not start.', now() - interval '4 days'),
  (pg_temp.sid('t2'), pg_temp.sid('kavya'), 'site', 'Sorry about that. The money went back the same day.', now() - interval '4 days' + interval '3 hours'),
  (pg_temp.sid('t3'), pg_temp.sid('test'), 'driver', 'I was charged for more kWh than the screen showed.', now() - interval '8 days'),
  (pg_temp.sid('t3'), pg_temp.sid('s-support'), 'waytara', 'We checked the charger''s meter: the screen rounds down. The amount was right.', now() - interval '7 days');

-- ───────────── Notices and the charger log ─────────────

insert into public.notifications (user_id, kind, title, body, data, read_at, created_at) values
  (pg_temp.sid('test'), 'access_given', 'You may charge at WayTara Office (sample)', 'Your number was added. The chargers are in the app.', '{}', now() - interval '30 days', now() - interval '35 days'),
  (pg_temp.sid('test'), 'charge_finished', 'Charge finished at Gate DC', '18.4 kWh · ₹368.00', '{}', null, now() - interval '6 days'),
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
declare c record; se record; n record; t integer; m bigint; e numeric; last_at timestamptz;
  plugged_ids text[] := array['SAMPLE-LV-DC1', 'SAMPLE-LV-AC4', 'SAMPLE-MH-BAY2', 'SAMPLE-PC-DC', 'SAMPLE-WT-DC', 'SAMPLE-LV-SK1'];
begin
  for c in select ch.id, ch.ocpp_id from public.chargers ch where ch.ocpp_id like 'SAMPLE-%' and ch.ocpp_id <> 'SAMPLE-LV-AC6' and ch.retired_at is null loop
    perform public.hub_heartbeat(c.ocpp_id);
    if c.ocpp_id = any(plugged_ids) then
      for n in select co.number from public.connectors co where co.charger_id = c.id and co.status = 'available' loop
        perform public.hub_status(c.ocpp_id, n.number, 'preparing');
      end loop;
    else
      -- a car that was "plugged in" before goes away, unless it is charging
      for n in select co.number from public.connectors co where co.charger_id = c.id and co.status in ('preparing', 'finishing') loop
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
    e := se.kwh + coalesce(se.power_kw, se.max_kw * 0.8) * extract(epoch from now() - last_at) / 3600;
    perform public.hub_sample(se.ocpp_id, se.ocpp_transaction_id, now(), se.meter_start_wh + (e * 1000)::bigint,
                              coalesce(se.power_kw, round(se.max_kw * 0.8, 1)), least(100, coalesce(se.soc, 30) + 1)::smallint);
    if coalesce(se.soc, 30) + 1 >= 100 then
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
    perform cron.schedule('charge-sample-hub', '30 seconds', $$select private.sample_hub_tick()$$);
  end if;
end $outer$;

commit;
