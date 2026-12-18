-- WayTara Charge: tables.
-- Phone numbers are stored as +91XXXXXXXXXX. People are added by number before they ever sign in; the row is linked to
-- their account (user_id) when that number signs in.
-- Money is in rupees with paise (numeric 12,2), energy in kWh (numeric 10,3), hours of the day in minutes after midnight.
-- is_sample marks the test data; supabase/seed/remove-sample.sql removes it before going live.

create or replace function private.phone_ok(p text) returns boolean
language sql immutable set search_path = '' as $$ select p ~ '^\+91[6-9][0-9]{9}$' $$;

-- ───────────── People ─────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  phone text unique check (phone is null or private.phone_ok(phone)),
  name text check (char_length(name) <= 80),
  email text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- the driver's own kWh limits (null: none)
  limit_day numeric(10,3) check (limit_day > 0),
  limit_week numeric(10,3) check (limit_week > 0),
  limit_month numeric(10,3) check (limit_month > 0),
  -- holding the phone to a charger: what to start
  tap jsonb not null default '{"on": false, "how": "amount", "amount": 200, "units": 10, "most": 1000, "start": "unlock"}',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is 'One row per signed-in phone number. Drivers, owners, team members and staff alike.';

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (private.phone_ok(phone)),
  user_id uuid unique references public.profiles (id) on delete set null,
  name text not null,
  role public.staff_role not null,
  active boolean not null default true,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

-- ───────────── Customers, sites, units ─────────────

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  legal_name text,
  gstin text check (gstin is null or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  billing_address text,
  email text,
  phone text check (phone is null or private.phone_ok(phone)),
  status public.customer_status not null default 'onboarding',
  -- the customer in the admin site (Supabase Cloud) this one was set up from
  cloud_customer_id uuid unique,
  is_sample boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- The owner: set by WayTara admin only. A customer can have more than one.
create table public.customer_owners (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  phone text not null check (private.phone_ok(phone)),
  user_id uuid references public.profiles (id) on delete set null,
  name text not null,
  active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (customer_id, phone)
);

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  kind public.site_kind not null,
  address text not null,
  area text not null,
  city text not null default 'Chennai',
  state text not null default 'Tamil Nadu',
  pincode text check (pincode is null or pincode ~ '^[1-9][0-9]{5}$'),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  timezone text not null default 'Asia/Kolkata',
  -- minutes after midnight; null: open all day. Weekend: Saturday and Sunday, when different.
  open_from smallint check (open_from between 0 and 1440),
  open_to smallint check (open_to between 0 and 1440),
  weekend_from smallint check (weekend_from between 0 and 1440),
  weekend_to smallint check (weekend_to between 0 and 1440),
  facilities public.facility[] not null default '{}',
  -- something drivers should know before they come ("Parking costs ₹40 an hour")
  update_text text check (char_length(update_text) <= 140),
  note text check (char_length(note) <= 200),
  listing public.listing not null default 'private',
  -- who sells the energy, for the receipt; GST charged in % (null: the seller charges none)
  seller_name text,
  seller_gstin text,
  gst_rate numeric(4,2) default 18 check (gst_rate is null or gst_rate between 0 and 28),
  -- test mode: charging works, no money is taken
  test_mode boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((open_from is null) = (open_to is null)),
  check ((weekend_from is null) = (weekend_to is null))
);
create index on public.sites (customer_id);

create table public.site_photos (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  path text not null,
  position smallint not null default 0,
  created_at timestamptz not null default now()
);
create index on public.site_photos (site_id, position);

create table public.units (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  kind public.unit_kind not null,
  name text not null check (char_length(name) between 1 and 80),
  -- kWh a month for all its people together; null: no cap
  monthly_cap_kwh numeric(10,3) check (monthly_cap_kwh > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, name)
);

-- ───────────── Chargers ─────────────

create table public.chargers (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  -- the number printed under the QR code
  code text not null unique check (code ~ '^[0-9]{4,8}$'),
  name text not null check (char_length(name) between 1 and 40),
  -- the charge point id the charger uses to connect to the hub
  ocpp_id text not null unique check (ocpp_id ~ '^[A-Za-z0-9._-]{3,48}$'),
  make text,
  model text,
  serial_no text,
  firmware text,
  current public.current_type not null,
  power_kw numeric(6,2) not null check (power_kw > 0 and power_kw <= 400),
  mount public.mount_type,
  -- ₹ per kWh before GST is added? No: the price drivers see, GST included. Null: no price set, nobody can pay here.
  price_per_kwh numeric(8,2) check (price_per_kwh > 0 and price_per_kwh <= 100),
  booking_enabled boolean not null default false,
  is_public boolean not null default false,
  -- null: the site's hours
  open_from smallint check (open_from between 0 and 1440),
  open_to smallint check (open_to between 0 and 1440),
  status public.charger_status not null default 'offline',
  down public.down_reason,
  down_note text check (char_length(down_note) <= 140),
  -- when it works again, as the site wrote it ("Back on Saturday, 10 am")
  back_text text check (char_length(back_text) <= 80),
  error_code text,
  last_heard_at timestamptz,
  retired_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((open_from is null) = (open_to is null))
);
create index on public.chargers (site_id);

create table public.connectors (
  id uuid primary key default gen_random_uuid(),
  charger_id uuid not null references public.chargers (id) on delete cascade,
  number smallint not null check (number between 1 and 8),
  type public.connector_type not null,
  max_kw numeric(6,2) check (max_kw > 0),
  status public.charger_status not null default 'offline',
  -- a car is plugged in while nothing charges
  plugged boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (charger_id, number)
);

-- What the hub uses to let a charger in. Only the hub's login and staff functions read it.
create table private.charger_secrets (
  charger_id uuid primary key references public.chargers (id) on delete cascade,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table public.unit_chargers (
  unit_id uuid not null references public.units (id) on delete cascade,
  charger_id uuid not null references public.chargers (id) on delete cascade,
  primary key (unit_id, charger_id)
);
create index on public.unit_chargers (charger_id);

-- The owner's team at one site. Owners are in customer_owners, so "owner" is never stored here.
create table public.site_members (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  phone text not null check (private.phone_ok(phone)),
  user_id uuid references public.profiles (id) on delete set null,
  name text not null,
  role public.member_role not null check (role <> 'owner'),
  unit_id uuid references public.units (id) on delete cascade,
  -- false: only the chargers in site_member_chargers (operators); unit admins always get their unit's chargers
  all_chargers boolean not null default true,
  active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, phone),
  check ((role = 'unit_admin') = (unit_id is not null))
);
create index on public.site_members (user_id);
create index on public.site_members (phone);

create table public.site_member_chargers (
  member_id uuid not null references public.site_members (id) on delete cascade,
  charger_id uuid not null references public.chargers (id) on delete cascade,
  primary key (member_id, charger_id)
);

create table public.charger_events (
  id bigint generated always as identity primary key,
  charger_id uuid not null references public.chargers (id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null,
  detail jsonb not null default '{}',
  by_user uuid references public.profiles (id) on delete set null
);
create index on public.charger_events (charger_id, at desc);

-- Orders for the hub: start, stop, restart. The hub takes them, sends them to the charger and writes the result.
create table public.charger_commands (
  id uuid primary key default gen_random_uuid(),
  charger_id uuid not null references public.chargers (id) on delete cascade,
  connector_no smallint not null default 1,
  kind public.command_kind not null,
  params jsonb not null default '{}',
  session_id uuid,
  status public.command_status not null default 'queued',
  result text,
  requested_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index on public.charger_commands (charger_id) where status in ('queued', 'sent');

-- ───────────── Who may charge, offers ─────────────

create table public.access_entries (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  -- the unit the number belongs to (a store's employee, a flat's resident); null: the site itself
  unit_id uuid references public.units (id) on delete cascade,
  phone text not null check (private.phone_ok(phone)),
  user_id uuid references public.profiles (id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  kind public.person_kind not null,
  -- false: only the chargers in access_entry_chargers
  all_chargers boolean not null default true,
  price_rule public.price_rule not null default 'free',
  -- percent for percent_off, ₹/kWh for own_price and monthly_bill
  price_value numeric(8,2),
  day_kwh numeric(10,3) check (day_kwh > 0),
  month_kwh numeric(10,3) check (month_kwh > 0),
  -- one-off kWh on top of the limits, given when the person asked for more; used after a limit is reached
  extra_kwh numeric(10,3) not null default 0 check (extra_kwh >= 0),
  hours_from smallint check (hours_from between 0 and 1440),
  hours_to smallint check (hours_to between 0 and 1440),
  valid_until timestamptz,
  after_limit public.after_limit not null default 'charger_price',
  paused boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  removed_at timestamptz,
  check ((hours_from is null) = (hours_to is null)),
  check (case price_rule
           when 'percent_off' then price_value between 1 and 99
           when 'own_price' then price_value > 0 and price_value <= 100
           when 'monthly_bill' then price_value > 0 and price_value <= 100
           else price_value is null end)
);
create unique index access_entries_one_per_site on public.access_entries (site_id, phone) where removed_at is null;
create index on public.access_entries (phone) where removed_at is null;
create index on public.access_entries (user_id) where removed_at is null;
create index on public.access_entries (unit_id);

create table public.access_entry_chargers (
  entry_id uuid not null references public.access_entries (id) on delete cascade,
  charger_id uuid not null references public.chargers (id) on delete cascade,
  primary key (entry_id, charger_id)
);
create index on public.access_entry_chargers (charger_id);

-- "Asks for 10 kWh more": a person on the list whose limit is used.
create table public.access_requests (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.access_entries (id) on delete cascade,
  kwh numeric(10,3) not null check (kwh > 0 and kwh <= 200),
  note text check (char_length(note) <= 200),
  status public.request_status not null default 'pending',
  answered_by uuid references public.profiles (id) on delete set null,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index access_requests_one_open on public.access_requests (entry_id) where status = 'pending';

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  -- the unit that made it and pays for it; null: the site
  unit_id uuid references public.units (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 60),
  kind public.offer_kind not null,
  value numeric(8,2) not null,
  audience public.offer_audience not null default 'everyone',
  audience_unit_id uuid references public.units (id) on delete cascade,
  audience_kind public.person_kind,
  days public.offer_days not null default 'all',
  hours_from smallint check (hours_from between 0 and 1440),
  hours_to smallint check (hours_to between 0 and 1440),
  valid_until timestamptz,
  -- kWh per person per day; null: no cap
  daily_cap_kwh numeric(10,3) check (daily_cap_kwh > 0),
  active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((hours_from is null) = (hours_to is null)),
  check ((audience = 'unit') = (audience_unit_id is not null)),
  check ((audience = 'kind') = (audience_kind is not null)),
  check (case kind when 'percent_off' then value between 1 and 99 when 'fixed_price' then value > 0 and value <= 100 else value > 0 and value <= 200 end)
);
create index on public.offers (site_id) where active;

-- ───────────── Drivers ─────────────

-- The cars sold in India, kept by WayTara staff.
create table public.car_models (
  id uuid primary key default gen_random_uuid(),
  brand text not null,
  model text not null,
  variant text not null default '',
  battery_kwh numeric(6,2),
  range_km integer,
  connectors public.connector_type[] not null default '{}',
  active boolean not null default true,
  unique (brand, model, variant)
);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  model_id uuid references public.car_models (id) on delete set null,
  brand text not null,
  model text not null,
  variant text,
  battery_kwh numeric(6,2),
  plate text check (plate is null or plate ~ '^[A-Z0-9 -]{4,13}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.vehicles (user_id);
create unique index vehicles_one_default on public.vehicles (user_id) where is_default;

-- Up to three people who charge on a driver's account, with their own limits.
create table public.family_members (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  phone text not null check (private.phone_ok(phone)),
  user_id uuid references public.profiles (id) on delete set null,
  name text not null,
  day_kwh numeric(10,3) check (day_kwh > 0),
  week_kwh numeric(10,3) check (week_kwh > 0),
  month_kwh numeric(10,3) check (month_kwh > 0),
  hours_from smallint check (hours_from between 0 and 1440),
  hours_to smallint check (hours_to between 0 and 1440),
  -- kWh not used on a day count for the next days, until Sunday
  carry boolean not null default false,
  extra_kwh numeric(10,3) not null default 0 check (extra_kwh >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (owner_id, phone),
  check ((hours_from is null) = (hours_to is null))
);
create index on public.family_members (phone) where active;

create table public.rfid_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  uid_hash text not null unique,
  label text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform public.app_platform not null,
  token text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index on public.push_tokens (user_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.notice_kind not null,
  title text not null,
  body text not null,
  data jsonb not null default '{}',
  pushed_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);
create index on public.notifications (created_at) where pushed_at is null;

-- ───────────── Charging ─────────────

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  charger_id uuid not null references public.chargers (id) on delete cascade,
  connector_no smallint not null default 1,
  kind public.booking_kind not null default 'driver',
  user_id uuid references public.profiles (id) on delete cascade,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.booking_status not null default 'booked',
  session_id uuid,
  cancelled_by uuid references public.profiles (id) on delete set null,
  cancel_reason text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '6 hours'),
  check ((kind = 'driver') = (user_id is not null)),
  -- no two bookings on one connector at the same time
  constraint bookings_no_overlap exclude using gist (
    charger_id with =, connector_no with =, tstzrange(starts_at, ends_at) with &&
  ) where (status in ('booked', 'started'))
);
create index on public.bookings (user_id, starts_at desc);
create index on public.bookings (starts_at) where status = 'booked';

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  -- short number for the receipt
  receipt_no text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  charger_id uuid not null references public.chargers (id) on delete cascade,
  connector_no smallint not null default 1,
  user_id uuid references public.profiles (id) on delete set null,
  phone text,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  access_entry_id uuid references public.access_entries (id) on delete set null,
  family_member_id uuid references public.family_members (id) on delete set null,
  offer_id uuid references public.offers (id) on delete set null,
  booking_id uuid references public.bookings (id) on delete set null,
  source public.start_source not null default 'app',
  started_by uuid references public.profiles (id) on delete set null,
  stopped_by uuid references public.profiles (id) on delete set null,
  status public.session_status not null default 'pending',
  pay_method public.pay_method not null,
  -- paid before the start (UPI or card), or set aside in the wallet
  prepaid numeric(12,2) not null default 0 check (prepaid >= 0),
  payment_id uuid,
  -- kWh to stop at; null: until the car is full (or the prepaid money is used)
  target_kwh numeric(10,3) check (target_kwh > 0),
  -- prices fixed when the charge starts
  price_per_kwh numeric(8,2) not null default 0,
  list_price numeric(8,2),
  -- kWh free of charge under the site's list or an offer
  free_kwh numeric(10,3) not null default 0,
  gst_rate numeric(4,2),
  ocpp_transaction_id integer,
  id_tag text,
  meter_start_wh bigint,
  meter_stop_wh bigint,
  kwh numeric(10,3) not null default 0,
  cost numeric(12,2) not null default 0,
  gst_amount numeric(12,2) not null default 0,
  -- of the cost, what the offer's maker pays (a unit's offer goes on its bill)
  offer_amount numeric(12,2) not null default 0,
  refund_amount numeric(12,2) not null default 0,
  power_kw numeric(7,2),
  soc smallint check (soc between 0 and 100),
  connection_lost boolean not null default false,
  started_at timestamptz,
  ended_at timestamptz,
  stop_reason public.stop_reason,
  settled_at timestamptz,
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  unique (charger_id, ocpp_transaction_id)
);
create index on public.sessions (user_id, created_at desc);
create index on public.sessions (charger_id, created_at desc);
create index on public.sessions (access_entry_id, started_at) where access_entry_id is not null;
create index on public.sessions (family_member_id, started_at) where family_member_id is not null;
create unique index sessions_one_running_per_connector on public.sessions (charger_id, connector_no) where status in ('pending', 'starting', 'charging', 'stopping');
create index on public.sessions (ended_at) where status = 'finished' and settled_at is null;

alter table public.bookings add constraint bookings_session_fk foreign key (session_id) references public.sessions (id) on delete set null;
alter table public.charger_commands add constraint charger_commands_session_fk foreign key (session_id) references public.sessions (id) on delete cascade;

create table public.session_samples (
  session_id uuid not null references public.sessions (id) on delete cascade,
  at timestamptz not null,
  power_kw numeric(7,2),
  energy_kwh numeric(10,3),
  soc smallint,
  voltage numeric(7,2),
  current_a numeric(7,2),
  primary key (session_id, at)
);

-- ───────────── Money ─────────────

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  purpose public.payment_purpose not null,
  session_id uuid references public.sessions (id) on delete set null,
  amount numeric(12,2) not null check (amount > 0 and amount <= 100000),
  method public.pay_method,
  status public.payment_status not null default 'created',
  gateway text not null default 'cashfree',
  gateway_order_id text unique,
  gateway_payment_id text,
  utr text,
  is_test boolean not null default false,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.payments (user_id, created_at desc);
alter table public.sessions add constraint sessions_payment_fk foreign key (payment_id) references public.payments (id) on delete set null;

-- Everything the payment gateway told us, kept as it came.
create table private.payment_events (
  id bigint generated always as identity primary key,
  payment_id uuid references public.payments (id) on delete cascade,
  gateway_event_id text unique,
  kind text not null,
  payload jsonb not null,
  received_at timestamptz not null default now()
);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid references public.payments (id) on delete cascade,
  session_id uuid references public.sessions (id) on delete set null,
  user_id uuid references public.profiles (id) on delete set null,
  amount numeric(12,2) not null check (amount > 0),
  status public.refund_status not null default 'pending',
  gateway_refund_id text unique,
  arn text,
  reason text,
  created_at timestamptz not null default now(),
  done_at timestamptz
);

-- The wallet as a ledger: the balance is the sum. A hold sets money aside for a running charge.
create table public.wallet_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.wallet_kind not null,
  amount numeric(12,2) not null check (amount <> 0),
  session_id uuid references public.sessions (id) on delete set null,
  payment_id uuid references public.payments (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index on public.wallet_entries (user_id, created_at desc);

create table public.wallet_holds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  session_id uuid not null unique references public.sessions (id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  released_at timestamptz
);
create index on public.wallet_holds (user_id) where released_at is null;

-- UPI AutoPay: charging goes on when the wallet is empty, up to the limit approved in the UPI app.
create table public.mandates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  status public.mandate_status not null default 'pending',
  limit_amount numeric(12,2) not null check (limit_amount between 100 and 15000),
  app text,
  gateway_subscription_id text unique,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index mandates_one_live on public.mandates (user_id) where status in ('pending', 'active', 'refused');

-- Once a month: a unit's use (its people and its offers), or a person on a monthly-bill price.
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  unit_id uuid references public.units (id) on delete cascade,
  access_entry_id uuid references public.access_entries (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  kwh numeric(10,3) not null default 0,
  energy_amount numeric(12,2) not null default 0,
  offers_amount numeric(12,2) not null default 0,
  amount numeric(12,2) not null default 0,
  status public.bill_status not null default 'open',
  issued_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  check (num_nonnulls(unit_id, access_entry_id) = 1)
);
create unique index bills_unit_month on public.bills (unit_id, month) where unit_id is not null;
create unique index bills_entry_month on public.bills (access_entry_id, month) where access_entry_id is not null;

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  site_id uuid references public.sites (id) on delete cascade,
  period_from date not null,
  period_to date not null,
  gross numeric(12,2) not null default 0,
  refunds numeric(12,2) not null default 0,
  gateway_fee numeric(12,2) not null default 0,
  platform_fee numeric(12,2) not null default 0,
  net numeric(12,2) not null default 0,
  status public.payout_status not null default 'scheduled',
  gateway_transfer_id text unique,
  scheduled_for timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  check (period_to >= period_from)
);
create index on public.payouts (customer_id, period_from desc);

-- One row: WayTara's numbers. Staff change them.
create table public.settings (
  id boolean primary key default true check (id),
  platform_fee_pct numeric(5,2) not null default 0 check (platform_fee_pct between 0 and 30),
  gateway_fee_pct numeric(5,2) not null default 1.8 check (gateway_fee_pct between 0 and 5),
  booking_hold_min smallint not null default 5,
  booking_early_min smallint not null default 10,
  booking_days smallint not null default 7,
  sample_keep_days smallint not null default 90,
  offline_after_s smallint not null default 120,
  min_topup numeric(12,2) not null default 100,
  max_wallet numeric(12,2) not null default 10000,
  updated_at timestamptz not null default now()
);
insert into public.settings default values;

-- ───────────── Feedback ─────────────

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  session_id uuid unique references public.sessions (id) on delete set null,
  charger_id uuid not null references public.chargers (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  stars smallint not null check (stars between 1 and 5),
  text text check (char_length(text) <= 500),
  reply text check (char_length(reply) <= 500),
  replied_by uuid references public.profiles (id) on delete set null,
  replied_at timestamptz,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.reviews (charger_id, created_at desc);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  no text not null unique default 'R' || upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  user_id uuid references public.profiles (id) on delete set null,
  charger_id uuid references public.chargers (id) on delete cascade,
  session_id uuid references public.sessions (id) on delete set null,
  problem public.report_problem not null,
  status public.report_status not null default 'open',
  -- the driver has read the last answer
  seen boolean not null default true,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index on public.reports (user_id, created_at desc);
create index on public.reports (charger_id, created_at desc);

create table public.report_messages (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  author uuid references public.profiles (id) on delete set null,
  -- from the driver, from WayTara, or from the site
  side text not null check (side in ('driver', 'waytara', 'site')),
  text text not null check (char_length(text) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index on public.report_messages (report_id, created_at);

-- ───────────── Records ─────────────

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  table_name text not null,
  row_id text,
  site_id uuid,
  action text not null,
  old jsonb,
  new jsonb
);
create index on public.audit_log (site_id, at desc);
create index on public.audit_log (at desc);
