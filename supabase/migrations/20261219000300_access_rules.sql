-- WayTara Charge: who may see what.
-- The rules are the ones tested in the management design (apps/app/src/data/manage.ts):
--   owner      everything at the customer's sites (set by WayTara admin)
--   manager    everything at the site except the team
--   operator   the chargers given (or all): start, stop, maintenance; their people and units; no money
--   viewer     everything at the site, read only, phone numbers hidden
--   unit_admin only their unit: its chargers, its people, its offers, its use and bill
--   drivers    public chargers, and private ones where their number (or their family owner's) is on a list
-- Reads use row security. Every write that matters goes through a function in 20261219000400_actions.sql.

-- ───────────── Helper checks ─────────────

create or replace function private.my_phone() returns text
language sql stable security definer set search_path = '' as $$
  select phone from public.profiles where id = auth.uid()
$$;

create or replace function private.staff_role() returns public.staff_role
language sql stable security definer set search_path = '' as $$
  select role from public.staff where user_id = auth.uid() and active
$$;

create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = auth.uid() and active)
$$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = auth.uid() and active and role = 'admin')
$$;

create or replace function private.owns_customer(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.customer_owners o where o.customer_id = c and o.user_id = auth.uid() and o.active)
$$;

-- The signed-in person's seat at a site: their role, unit and whether they have every charger. No row: no role there.
create or replace function private.seat(s uuid)
returns table (role public.member_role, unit_id uuid, all_chargers boolean, member_id uuid)
language sql stable security definer set search_path = '' as $$
  select 'owner'::public.member_role, null::uuid, true, null::uuid
    from public.sites x where x.id = s and private.owns_customer(x.customer_id)
  union all
  select m.role, m.unit_id, m.all_chargers, m.id
    from public.site_members m
   where m.site_id = s and m.user_id = auth.uid() and m.active
     and not exists (select 1 from public.sites x where x.id = s and private.owns_customer(x.customer_id))
  limit 1
$$;

create or replace function private.site_role(s uuid) returns public.member_role
language sql stable security definer set search_path = '' as $$ select role from private.seat(s) $$;

-- What a role may do. "view" is any role. Staff: admin everything, engineer and support run and look.
create or replace function private.can(s uuid, what text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare r public.member_role; st public.staff_role := private.staff_role();
begin
  if st = 'admin' then return true; end if;
  if st is not null and what in ('view', 'operate') then return true; end if;
  r := private.site_role(s);
  if r is null then return false; end if;
  return case what
    when 'view'    then true
    when 'operate' then r in ('owner', 'manager', 'operator')
    when 'people'  then r in ('owner', 'manager', 'unit_admin')
    when 'offers'  then r in ('owner', 'manager', 'unit_admin')
    when 'price'   then r in ('owner', 'manager')
    when 'units'   then r in ('owner', 'manager')
    when 'money'   then r in ('owner', 'manager')
    when 'ratings' then r in ('owner', 'manager', 'operator', 'viewer')
    when 'team'    then r = 'owner'
    else false end;
end $$;

-- The chargers the signed-in person has at a site as a team member. Null: every charger of the site; empty: none.
create or replace function private.my_chargers(s uuid) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
declare st record;
begin
  if private.is_staff() then return null; end if;
  select * into st from private.seat(s);
  if st.role is null then return '{}'; end if;
  if st.role = 'unit_admin' then
    return coalesce((select array_agg(charger_id) from public.unit_chargers where unit_id = st.unit_id), '{}');
  end if;
  if st.all_chargers then return null; end if;
  return coalesce((select array_agg(charger_id) from public.site_member_chargers where member_id = st.member_id), '{}');
end $$;

-- A charger as a team member sees it.
create or replace function private.sees_charger(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.chargers ch
     where ch.id = c
       and (private.is_staff()
            or (private.site_role(ch.site_id) is not null
                and (private.my_chargers(ch.site_id) is null or c = any (private.my_chargers(ch.site_id)))))
  )
$$;

-- The site numbers a driver's charging rights come from: their own, and the family owner's they charge for.
create or replace function private.my_phones() returns text[]
language sql stable security definer set search_path = '' as $$
  select array_remove(array[private.my_phone()] || coalesce((
    select array_agg(o.phone) from public.family_members f join public.profiles o on o.id = f.owner_id
     where f.user_id = auth.uid() and f.active and o.phone is not null), '{}'), null)
$$;

-- The site's list entry that covers this driver at this charger, if any (not removed, not run out of time).
create or replace function private.entry_for(c uuid, phones text[] default null) returns uuid
language sql stable security definer set search_path = '' as $$
  select e.id from public.access_entries e join public.chargers ch on ch.site_id = e.site_id
   where ch.id = c and e.removed_at is null and (e.valid_until is null or e.valid_until > now())
     and e.phone = any (coalesce(phones, private.my_phones()))
     and (e.all_chargers and (e.unit_id is null or exists (select 1 from public.unit_chargers u where u.unit_id = e.unit_id and u.charger_id = c))
          or exists (select 1 from public.access_entry_chargers x where x.entry_id = e.id and x.charger_id = c))
   order by (e.phone = private.my_phone()) desc
   limit 1
$$;

-- A charger as a driver sees it: on the map, or private and on their list.
create or replace function private.driver_sees_charger(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.chargers ch join public.sites s on s.id = ch.site_id
     where ch.id = c and ch.retired_at is null
       and ((ch.is_public and s.listing = 'public') or private.entry_for(c) is not null)
  )
$$;

create or replace function private.sees_site(s uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_staff() or private.site_role(s) is not null
      or exists (select 1 from public.chargers ch where ch.site_id = s and private.driver_sees_charger(ch.id))
$$;

-- A unit as the team sees it: unit admins only their own; operators the units on their chargers.
create or replace function private.sees_unit(u uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare un record; st record; mine uuid[];
begin
  select * into un from public.units where id = u;
  if un is null then return false; end if;
  if private.is_staff() then return true; end if;
  select * into st from private.seat(un.site_id);
  if st.role is null then return false; end if;
  if st.role = 'unit_admin' then return st.unit_id = u; end if;
  mine := private.my_chargers(un.site_id);
  return mine is null or exists (select 1 from public.unit_chargers x where x.unit_id = u and x.charger_id = any (mine));
end $$;

-- A number on a site's list as the team sees it.
create or replace function private.sees_entry(e uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare en record; st record; mine uuid[];
begin
  select * into en from public.access_entries where id = e;
  if en is null then return false; end if;
  if private.is_staff() then return true; end if;
  select * into st from private.seat(en.site_id);
  if st.role is null then return false; end if;
  if st.role = 'unit_admin' then return en.unit_id = st.unit_id; end if;
  mine := private.my_chargers(en.site_id);
  if mine is null then return true; end if;
  if not en.all_chargers then
    return exists (select 1 from public.access_entry_chargers x where x.entry_id = e and x.charger_id = any (mine));
  end if;
  if en.unit_id is not null then
    return exists (select 1 from public.unit_chargers x where x.unit_id = en.unit_id and x.charger_id = any (mine));
  end if;
  return cardinality(mine) > 0;
end $$;

-- An offer as the team sees it: unit admins only their unit's.
create or replace function private.sees_offer(o uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.offers f
     where f.id = o
       and (private.is_staff()
            or (private.site_role(f.site_id) is not null
                and (private.site_role(f.site_id) <> 'unit_admin'
                     or f.unit_id = (select unit_id from private.seat(f.site_id)))))
  )
$$;

-- An offer a driver may see on a charger: running, and for everyone or for them.
create or replace function private.driver_sees_offer(o uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.offers f
     where f.id = o and f.active and (f.valid_until is null or f.valid_until > now())
       and exists (select 1 from public.chargers ch where ch.site_id = f.site_id and private.driver_sees_charger(ch.id))
       and (f.audience = 'everyone'
            or exists (select 1 from public.access_entries e
                        where e.site_id = f.site_id and e.removed_at is null and e.phone = any (private.my_phones())
                          and ((f.audience = 'unit' and e.unit_id = f.audience_unit_id) or (f.audience = 'kind' and e.kind = f.audience_kind))))
  )
$$;

-- A list entry for the signed-in number (or the family owner's number they charge on).
create or replace function private.is_my_entry(e uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.access_entries x where x.id = e and x.removed_at is null and x.phone = any (private.my_phones()))
$$;
create or replace function private.is_my_own_entry(e uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.access_entries x where x.id = e and x.phone = private.my_phone())
$$;

create or replace function private.mask_phone(p text) returns text
language sql immutable set search_path = '' as $$ select case when p is null then null else '+91 ••••• ' || right(p, 5) end $$;

-- ───────────── Row security ─────────────

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create policy "own or staff" on public.profiles for select to authenticated using (id = auth.uid() or private.is_staff());
create policy "own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "own or staff" on public.staff for select to authenticated using (user_id = auth.uid() or private.is_staff());

create policy "staff, owners, team" on public.customers for select to authenticated using (
  private.is_staff() or private.owns_customer(id)
  or exists (select 1 from public.sites s where s.customer_id = customers.id and private.site_role(s.id) is not null));

create policy "staff and owners" on public.customer_owners for select to authenticated using (
  private.is_staff() or private.owns_customer(customer_id) or user_id = auth.uid());

create policy "visible" on public.sites for select to authenticated using (private.sees_site(id));
create policy "public map" on public.sites for select to anon using (listing = 'public');
create policy "visible" on public.site_photos for select to authenticated using (private.sees_site(site_id));
create policy "public map" on public.site_photos for select to anon using (exists (select 1 from public.sites s where s.id = site_id and s.listing = 'public'));

create policy "team" on public.units for select to authenticated using (private.sees_unit(id));
create policy "team" on public.unit_chargers for select to authenticated using (private.sees_unit(unit_id));

create policy "team or driver" on public.chargers for select to authenticated using (private.sees_charger(id) or private.driver_sees_charger(id));
create policy "public map" on public.chargers for select to anon using (
  is_public and retired_at is null and exists (select 1 from public.sites s where s.id = site_id and s.listing = 'public'));
create policy "team or driver" on public.connectors for select to authenticated using (private.sees_charger(charger_id) or private.driver_sees_charger(charger_id));
create policy "public map" on public.connectors for select to anon using (
  exists (select 1 from public.chargers ch join public.sites s on s.id = ch.site_id
           where ch.id = charger_id and ch.is_public and ch.retired_at is null and s.listing = 'public'));

-- The team page is the owner's (and staff's); everyone sees their own seat.
create policy "owner, staff, self" on public.site_members for select to authenticated using (
  user_id = auth.uid() or private.can(site_id, 'team'));
create policy "owner, staff, self" on public.site_member_chargers for select to authenticated using (
  exists (select 1 from public.site_members m where m.id = member_id and (m.user_id = auth.uid() or private.can(m.site_id, 'team'))));

create policy "team" on public.charger_events for select to authenticated using (private.sees_charger(charger_id));
create policy "team" on public.charger_commands for select to authenticated using (private.sees_charger(charger_id) or requested_by = auth.uid());

create policy "team or self" on public.access_entries for select to authenticated using (
  private.sees_entry(id) or (removed_at is null and phone = any (private.my_phones())));
create policy "team or self" on public.access_entry_chargers for select to authenticated using (
  private.sees_entry(entry_id) or private.is_my_entry(entry_id));
create policy "team or self" on public.access_requests for select to authenticated using (
  private.sees_entry(entry_id) or private.is_my_own_entry(entry_id));

create policy "team or driver" on public.offers for select to authenticated using (private.sees_offer(id) or private.driver_sees_offer(id));

create policy "anyone" on public.car_models for select to anon, authenticated using (active or private.is_staff());

create policy "own" on public.vehicles for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "owner or member" on public.family_members for select to authenticated using (owner_id = auth.uid() or user_id = auth.uid());
create policy "owner: insert" on public.family_members for insert to authenticated with check (owner_id = auth.uid());
create policy "owner: update" on public.family_members for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owner: delete" on public.family_members for delete to authenticated using (owner_id = auth.uid());
create policy "own: select" on public.rfid_cards for select to authenticated using (user_id = auth.uid() or private.is_staff());
create policy "own: update" on public.rfid_cards for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own" on public.push_tokens for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own: select" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "own: update" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own or team" on public.bookings for select to authenticated using (user_id = auth.uid() or private.sees_charger(charger_id));

-- A driver's charges: their own, and those of the people charging on their family account.
-- The site's team reads charges through site_sessions, which hides numbers and money from roles that may not see them.
create policy "own, family or staff" on public.sessions for select to authenticated using (
  user_id = auth.uid()
  or exists (select 1 from public.family_members f where f.id = family_member_id and f.owner_id = auth.uid())
  or private.is_staff());
create policy "own or team" on public.session_samples for select to authenticated using (
  exists (select 1 from public.sessions s where s.id = session_id
           and (s.user_id = auth.uid() or private.sees_charger(s.charger_id))));

create policy "own or staff" on public.payments for select to authenticated using (user_id = auth.uid() or private.is_staff());
create policy "own or staff" on public.refunds for select to authenticated using (user_id = auth.uid() or private.is_staff());
create policy "own or staff" on public.wallet_entries for select to authenticated using (user_id = auth.uid() or private.is_staff());
create policy "own or staff" on public.wallet_holds for select to authenticated using (user_id = auth.uid() or private.is_staff());
create policy "own or staff" on public.mandates for select to authenticated using (user_id = auth.uid() or private.is_staff());

create policy "money or own unit" on public.bills for select to authenticated using (
  private.can(site_id, 'money')
  or (unit_id is not null and unit_id = (select unit_id from private.seat(site_id)))
  or (access_entry_id is not null and private.is_my_own_entry(access_entry_id)));
create policy "money" on public.payouts for select to authenticated using (
  private.is_staff() or private.owns_customer(customer_id) or (site_id is not null and private.can(site_id, 'money')));

create policy "anyone" on public.settings for select to anon, authenticated using (true);

create policy "visible" on public.reviews for select to authenticated using (
  user_id = auth.uid()
  or (not hidden and private.driver_sees_charger(charger_id))
  or exists (select 1 from public.chargers ch where ch.id = charger_id and private.can(ch.site_id, 'ratings') and private.sees_charger(ch.id)));
create policy "public map" on public.reviews for select to anon using (
  not hidden and exists (select 1 from public.chargers ch join public.sites s on s.id = ch.site_id
                          where ch.id = charger_id and ch.is_public and s.listing = 'public'));

create policy "own, site or staff" on public.reports for select to authenticated using (
  user_id = auth.uid()
  or exists (select 1 from public.chargers ch where ch.id = charger_id and private.can(ch.site_id, 'ratings') and private.sees_charger(ch.id)));
create policy "with the report" on public.report_messages for select to authenticated using (
  exists (select 1 from public.reports r where r.id = report_id
           and (r.user_id = auth.uid()
                or exists (select 1 from public.chargers ch where ch.id = r.charger_id and private.can(ch.site_id, 'ratings') and private.sees_charger(ch.id)))));

create policy "staff or owner" on public.audit_log for select to authenticated using (
  private.is_staff() or (site_id is not null and private.can(site_id, 'team')));

-- ───────────── Grants ─────────────
-- Nothing by default; then only what the app reads, and the few tables a driver changes directly.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
-- Postgres lets everyone run new functions unless this is taken away for the whole database, not only per schema
alter default privileges revoke execute on functions from public;
alter default privileges in schema private revoke execute on functions from public, anon, authenticated;

grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to authenticated;
-- the numbers on a site's list are read through site_people (masked for those who may not see them)
revoke select on public.access_entries from authenticated;
grant select (id, site_id, unit_id, user_id, name, kind, all_chargers, price_rule, price_value, day_kwh, month_kwh, extra_kwh,
              hours_from, hours_to, valid_until, after_limit, paused, created_at, updated_at, removed_at)
  on public.access_entries to authenticated;
revoke select on public.audit_log from authenticated;
grant select (id, at, actor, table_name, row_id, site_id, action) on public.audit_log to authenticated;

grant select on public.sites, public.site_photos, public.chargers, public.connectors, public.car_models, public.settings, public.reviews to anon;

grant update (name, email, limit_day, limit_week, limit_month, tap) on public.profiles to authenticated;
grant insert, update, delete on public.vehicles, public.push_tokens to authenticated;
grant insert (owner_id, phone, name, day_kwh, week_kwh, month_kwh, hours_from, hours_to, carry, active),
      update (name, day_kwh, week_kwh, month_kwh, hours_from, hours_to, carry, extra_kwh, active), delete on public.family_members to authenticated;
grant update (label, active) on public.rfid_cards to authenticated;
grant update (read_at) on public.notifications to authenticated;

grant execute on function private.my_phone(), private.staff_role(), private.is_staff(), private.is_admin(), private.owns_customer(uuid),
  private.seat(uuid), private.site_role(uuid), private.can(uuid, text), private.my_chargers(uuid), private.sees_charger(uuid),
  private.my_phones(), private.entry_for(uuid, text[]), private.driver_sees_charger(uuid), private.sees_site(uuid), private.sees_unit(uuid),
  private.sees_entry(uuid), private.sees_offer(uuid), private.driver_sees_offer(uuid), private.mask_phone(text), private.phone_ok(text),
  private.is_my_entry(uuid), private.is_my_own_entry(uuid)
  to anon, authenticated;

-- ───────────── Linking numbers to accounts ─────────────

-- When a number signs in for the first time, its profile is made and every place it was added by number is linked to it.
create or replace function private.link_phone(uid uuid, p text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p is null then return; end if;
  update public.staff set user_id = uid where phone = p and user_id is distinct from uid;
  update public.customer_owners set user_id = uid where phone = p and user_id is distinct from uid;
  update public.site_members set user_id = uid where phone = p and user_id is distinct from uid;
  update public.access_entries set user_id = uid where phone = p and user_id is distinct from uid;
  update public.family_members set user_id = uid where phone = p and user_id is distinct from uid;
end $$;

create or replace function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p text := case when new.phone is null or new.phone = '' then null
                       when left(new.phone, 1) = '+' then new.phone else '+' || new.phone end;
begin
  insert into public.profiles (id, phone) values (new.id, p)
  on conflict (id) do update set phone = excluded.phone;
  perform private.link_phone(new.id, p);
  return new;
end $$;
create trigger on_new_user after insert or update of phone on auth.users for each row execute function private.on_new_user();

-- A number added later is linked at once if it already signed in.
create or replace function private.link_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null then
    new.user_id := (select id from public.profiles where phone = new.phone);
  end if;
  return new;
end $$;
create trigger link_row before insert or update of phone on public.staff for each row execute function private.link_row();
create trigger link_row before insert or update of phone on public.customer_owners for each row execute function private.link_row();
create trigger link_row before insert or update of phone on public.site_members for each row execute function private.link_row();
create trigger link_row before insert or update of phone on public.access_entries for each row execute function private.link_row();
create trigger link_row before insert or update of phone on public.family_members for each row execute function private.link_row();

-- ───────────── Keeping things consistent ─────────────

create or replace function private.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
do $$ declare t text; begin
  for t in select c.table_name from information_schema.columns c
            where c.table_schema = 'public' and c.column_name = 'updated_at'
              and c.table_name in (select tablename from pg_tables where schemaname = 'public') loop
    execute format('create trigger touch before update on public.%I for each row execute function private.touch()', t);
  end loop;
end $$;

-- Real customers, sites and chargers are never deleted (only closed or retired); sample ones may be.
create or replace function private.guard_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sample boolean;
begin
  if current_setting('charge.allow_delete', true) = 'on' then return old; end if;
  if tg_table_name = 'customers' then
    sample := (to_jsonb(old) ->> 'is_sample')::boolean;
  elsif tg_table_name = 'sites' then
    sample := (select is_sample from public.customers where id = (to_jsonb(old) ->> 'customer_id')::uuid);
  else
    sample := (select c.is_sample from public.sites s join public.customers c on c.id = s.customer_id where s.id = (to_jsonb(old) ->> 'site_id')::uuid);
  end if;
  if coalesce(sample, true) then return old; end if;
  raise exception 'A real % is never deleted: close or retire it instead.', rtrim(tg_table_name, 's') using errcode = 'P0001';
end $$;
create trigger guard_delete before delete on public.customers for each row execute function private.guard_delete();
create trigger guard_delete before delete on public.sites for each row execute function private.guard_delete();
create trigger guard_delete before delete on public.chargers for each row execute function private.guard_delete();

-- Links inside one site only.
create or replace function private.same_site() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a uuid; b uuid;
begin
  if tg_table_name = 'unit_chargers' then
    a := (select site_id from public.units where id = new.unit_id);
    b := (select site_id from public.chargers where id = new.charger_id);
  elsif tg_table_name = 'site_member_chargers' then
    a := (select site_id from public.site_members where id = new.member_id);
    b := (select site_id from public.chargers where id = new.charger_id);
  elsif tg_table_name = 'access_entry_chargers' then
    a := (select site_id from public.access_entries where id = new.entry_id);
    b := (select site_id from public.chargers where id = new.charger_id);
  elsif tg_table_name = 'site_members' then
    a := new.site_id; b := coalesce((select site_id from public.units where id = new.unit_id), new.site_id);
  elsif tg_table_name = 'access_entries' then
    a := new.site_id; b := coalesce((select site_id from public.units where id = new.unit_id), new.site_id);
  elsif tg_table_name = 'offers' then
    a := new.site_id;
    b := coalesce((select site_id from public.units where id = coalesce(new.unit_id, new.audience_unit_id)), new.site_id);
  end if;
  if a is distinct from b then raise exception 'That belongs to another site.' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger same_site before insert or update on public.unit_chargers for each row execute function private.same_site();
create trigger same_site before insert or update on public.site_member_chargers for each row execute function private.same_site();
create trigger same_site before insert or update on public.access_entry_chargers for each row execute function private.same_site();
create trigger same_site before insert or update on public.site_members for each row execute function private.same_site();
create trigger same_site before insert or update on public.access_entries for each row execute function private.same_site();
create trigger same_site before insert or update on public.offers for each row execute function private.same_site();

-- At most three people on a family account.
create or replace function private.family_max() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.family_members where owner_id = new.owner_id and active and id <> new.id) >= 3 then
    raise exception 'A family account has room for three people.' using errcode = 'P0001';
  end if;
  if new.phone = (select phone from public.profiles where id = new.owner_id) then
    raise exception 'That is your own number.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger family_max before insert or update on public.family_members for each row when (new.active) execute function private.family_max();

-- ───────────── Audit log ─────────────

create or replace function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(coalesce(new, old)); s uuid;
begin
  s := case
    when r ? 'site_id' then (r ->> 'site_id')::uuid
    when tg_table_name = 'sites' then (r ->> 'id')::uuid
    else null end;
  insert into public.audit_log (actor, table_name, row_id, site_id, action, old, new)
  values (auth.uid(), tg_table_name, r ->> 'id', s, lower(tg_op),
          case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['customers', 'customer_owners', 'sites', 'units', 'unit_chargers', 'site_members', 'chargers',
                           'access_entries', 'offers', 'bills', 'payouts', 'refunds', 'settings', 'staff'] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function private.audit()', t);
  end loop;
end $$;
