-- "Request access" at a private charger.
-- A driver whose number is not on a private charger's list scans (or taps) it: the app says it is private and offers to find the
-- nearest charger or to ask for access, for an amount in ₹ or kWh. The site's owner, managers (and the unit admin of the charger's
-- unit) are told and answer in the app: Allow (the driver pays the charger's price), Allow free, or No. Allowed, the number is put
-- on the list for that charger with that many kWh, for 7 days.

create table public.access_asks (
  id uuid primary key default gen_random_uuid(),
  charger_id uuid not null references public.chargers (id) on delete cascade,
  site_id uuid not null references public.sites (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  phone text not null,
  name text not null check (char_length(name) between 1 and 80),
  kwh numeric(10,3) not null check (kwh > 0 and kwh <= 200),
  -- what the driver typed when they asked in ₹ (kwh is worked out from the charger's price)
  amount numeric(10,2) check (amount > 0),
  note text check (char_length(note) <= 200),
  status public.request_status not null default 'pending',
  free boolean,
  entry_id uuid references public.access_entries (id) on delete set null,
  answered_by uuid references public.profiles (id) on delete set null,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index access_asks_one_open on public.access_asks (charger_id, user_id) where status = 'pending';
create index on public.access_asks (site_id) where status = 'pending';
create index on public.access_asks (user_id);

alter table public.access_asks enable row level security;
create policy "mine or team" on public.access_asks for select to authenticated
  using (user_id = (select auth.uid()) or private.can(site_id, 'people'));
grant select on public.access_asks to authenticated;

/** A scanned code (a charger's id or 6-digit code, or a site's id) that this driver cannot see: just enough to say it is private. */
create or replace function public.private_charger(p_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c record; me uuid := auth.uid(); k text := lower(trim(p_key));
begin
  if me is null or k is null or k = '' then return null; end if;
  select ch.id, ch.name, ch.current, ch.power_kw, ch.price_per_kwh, s.id site_id, s.name site, s.area
    into c from public.chargers ch join public.sites s on s.id = ch.site_id
   where ch.retired_at is null and (ch.id::text = k or ch.code = k or ch.site_id::text = k)
   order by ch.is_public, ch.name limit 1;
  if c.id is null then return null; end if;
  if private.driver_sees_charger(c.id) then return jsonb_build_object('id', c.id, 'allowed', true); end if;
  if private.is_sample_site(c.site_id) and not private.sees_samples() then return null; end if;
  return jsonb_build_object('id', c.id, 'allowed', false, 'name', c.name, 'site', c.site, 'area', c.area,
    'current', c.current, 'kw', c.power_kw, 'price', c.price_per_kwh,
    'asked', (select jsonb_build_object('kwh', a.kwh, 'amount', a.amount, 'at', a.created_at) from public.access_asks a
               where a.charger_id = c.id and a.user_id = me and a.status = 'pending'));
end $$;

create or replace function public.ask_access(p_charger uuid, p_kwh numeric, p_amount numeric default null, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c record; v uuid; who text; ph text := private.my_phone();
begin
  if me is null or ph is null then perform private.fail('Sign in first.'); end if;
  select ch.id, ch.name, ch.site_id, s.name site into c from public.chargers ch join public.sites s on s.id = ch.site_id
   where ch.id = p_charger and ch.retired_at is null;
  if c.id is null or (private.is_sample_site(c.site_id) and not private.sees_samples()) then perform private.fail('We do not know this charger.'); end if;
  if private.driver_sees_charger(c.id) then perform private.fail('You may charge here already.'); end if;
  if p_kwh is null or p_kwh <= 0 or p_kwh > 200 then perform private.fail('Ask for 1 to 200 kWh.'); end if;
  if exists (select 1 from public.access_asks where charger_id = c.id and user_id = me and status = 'pending') then
    perform private.fail('You have asked already. The owner answers in the app.');
  end if;
  who := coalesce(nullif(trim((select name from public.profiles where id = me)), ''), 'A driver');
  insert into public.access_asks (charger_id, site_id, user_id, phone, name, kwh, amount, note)
  values (c.id, c.site_id, me, ph, left(who, 80), round(p_kwh, 3), p_amount, nullif(left(trim(coalesce(p_note, '')), 200), ''))
  returning id into v;
  -- everyone at the site who may answer: owners, managers, and the unit admin of a unit with this charger
  insert into public.notifications (user_id, kind, title, body, data)
  select x.uid, 'access_request', who || ' asks to charge at ' || c.name,
         trim(to_char(p_kwh, 'FM999990.##')) || ' kWh at ' || c.site || '. Answer in Who may charge.',
         jsonb_build_object('ask', v, 'site', c.site_id)
    from (select o.user_id uid from public.customer_owners o join public.sites s on s.customer_id = o.customer_id
           where s.id = c.site_id and o.active and o.user_id is not null
          union
          select m.user_id from public.site_members m
           where m.site_id = c.site_id and m.active and m.user_id is not null
             and (m.role = 'manager'
                  or (m.role = 'unit_admin' and exists (select 1 from public.unit_chargers uc where uc.unit_id = m.unit_id and uc.charger_id = c.id)))) x;
  return v;
end $$;

create or replace function public.answer_ask(p_ask uuid, p_approve boolean, p_kwh numeric default null, p_free boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare r record; e record; k numeric; ch text; si text; eid uuid;
begin
  select * into r from public.access_asks where id = p_ask and status = 'pending';
  if r.id is null then perform private.fail('This was answered already.'); end if;
  if not private.can(r.site_id, 'people') then perform private.fail('Not one of yours.'); end if;
  select name into ch from public.chargers where id = r.charger_id;
  select name into si from public.sites where id = r.site_id;
  if p_approve then
    k := coalesce(p_kwh, r.kwh);
    if k <= 0 or k > 200 then perform private.fail('Give 1 to 200 kWh.'); end if;
    select * into e from public.access_entries where site_id = r.site_id and phone = r.phone and removed_at is null;
    if e.id is not null then
      -- already on this site's list (for other chargers): this charger and these kWh are added
      update public.access_entries set extra_kwh = extra_kwh + k, paused = false,
             valid_until = case when valid_until is null then null else greatest(valid_until, now() + interval '7 days') end,
             updated_at = now()
       where id = e.id;
      if not e.all_chargers then
        insert into public.access_entry_chargers (entry_id, charger_id) values (e.id, r.charger_id) on conflict do nothing;
      end if;
      eid := e.id;
    else
      insert into public.access_entries (site_id, phone, name, kind, all_chargers, price_rule, month_kwh, valid_until, after_limit, created_by)
      values (r.site_id, r.phone, r.name, 'guest', false, case when p_free then 'free' else 'usual' end::public.price_rule, k,
              now() + interval '7 days', 'stop', auth.uid())
      returning id into eid;
      insert into public.access_entry_chargers (entry_id, charger_id) values (eid, r.charger_id);
    end if;
  end if;
  update public.access_asks set status = case when p_approve then 'approved' else 'declined' end::public.request_status,
         free = case when p_approve then p_free end, entry_id = eid, answered_by = auth.uid(), answered_at = now()
   where id = p_ask;
  perform private.notify(r.user_id, 'access_answer',
    case when p_approve then 'You may charge at ' || si else 'No access at ' || si || ' this time' end,
    case when p_approve then trim(to_char(k, 'FM999990.##')) || ' kWh on ' || ch || case when p_free then ', free' else '' end || ', for 7 days.'
         else 'Find another charger near you in the app.' end,
    jsonb_build_object('site', r.site_id, 'charger', r.charger_id));
end $$;

revoke all on function public.private_charger(text) from public, anon;
revoke all on function public.ask_access(uuid, numeric, numeric, text) from public, anon;
revoke all on function public.answer_ask(uuid, boolean, numeric, boolean) from public, anon;
grant execute on function public.private_charger(text) to authenticated;
grant execute on function public.ask_access(uuid, numeric, numeric, text) to authenticated;
grant execute on function public.answer_ask(uuid, boolean, numeric, boolean) to authenticated;
