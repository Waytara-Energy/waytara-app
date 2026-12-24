-- The project's rule (checked by test:db): a public function that signed-in people may call is a thin
-- "language sql" wrapper that runs as the caller; the work happens in a private, security definer function.
-- These five were written as security definer functions in public. Their bodies move unchanged to private.
-- Also: the sample-site checks used by the row rules may be run by everyone (live already allowed it by default).

begin;

create or replace function private.sample_plug_in(p_charger uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ch record; n record; done boolean := false;
begin
  if not private.sees_samples() then return false; end if;
  select c.id, c.ocpp_id into ch from public.chargers c
   where c.id = p_charger and c.retired_at is null and c.down is null
     and c.ocpp_id like 'SAMPLE-%' and c.ocpp_id not like '%-OFF' and private.is_sample_site(c.site_id);
  if ch.id is null then return false; end if;
  -- not while somebody charges there
  if exists (select 1 from public.sessions s where s.charger_id = ch.id and s.status in ('pending', 'starting', 'charging', 'stopping')) then return false; end if;
  for n in select co.number from public.connectors co where co.charger_id = ch.id and co.status = 'available' loop
    perform public.hub_status(ch.ocpp_id, n.number, 'preparing');
    done := true;
  end loop;
  insert into private.sample_plugs (charger_id, until) values (ch.id, now() + interval '10 minutes')
  on conflict (charger_id) do update set until = excluded.until;
  return done or exists (select 1 from public.connectors co where co.charger_id = ch.id and co.status = 'preparing');
end $function$;

create or replace function public.sample_plug_in(p_charger uuid) returns boolean
language sql volatile set search_path = '' as $$ select private.sample_plug_in(p_charger => p_charger) $$;

revoke all on function private.sample_plug_in(uuid), public.sample_plug_in(uuid) from public, anon;
grant execute on function private.sample_plug_in(uuid), public.sample_plug_in(uuid) to authenticated;

create or replace function private.cancel_ask(p_ask uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  delete from public.access_asks where id = p_ask and user_id = auth.uid() and status = 'pending';
end $function$;

create or replace function public.cancel_ask(p_ask uuid) returns void
language sql volatile set search_path = '' as $$ select private.cancel_ask(p_ask => p_ask) $$;

revoke all on function private.cancel_ask(uuid), public.cancel_ask(uuid) from public, anon;
grant execute on function private.cancel_ask(uuid), public.cancel_ask(uuid) to authenticated;

create or replace function private.ask_access(p_charger uuid, p_kwh numeric, p_amount numeric DEFAULT NULL::numeric, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;

create or replace function public.ask_access(p_charger uuid, p_kwh numeric, p_amount numeric default null, p_note text default null) returns uuid
language sql volatile set search_path = '' as $$ select private.ask_access(p_charger => p_charger, p_kwh => p_kwh, p_amount => p_amount, p_note => p_note) $$;

revoke all on function private.ask_access(uuid, numeric, numeric, text), public.ask_access(uuid, numeric, numeric, text) from public, anon;
grant execute on function private.ask_access(uuid, numeric, numeric, text), public.ask_access(uuid, numeric, numeric, text) to authenticated;

create or replace function private.answer_ask(p_ask uuid, p_approve boolean, p_kwh numeric DEFAULT NULL::numeric, p_free boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;

create or replace function public.answer_ask(p_ask uuid, p_approve boolean, p_kwh numeric default null, p_free boolean default false) returns void
language sql volatile set search_path = '' as $$ select private.answer_ask(p_ask => p_ask, p_approve => p_approve, p_kwh => p_kwh, p_free => p_free) $$;

revoke all on function private.answer_ask(uuid, boolean, numeric, boolean), public.answer_ask(uuid, boolean, numeric, boolean) from public, anon;
grant execute on function private.answer_ask(uuid, boolean, numeric, boolean), public.answer_ask(uuid, boolean, numeric, boolean) to authenticated;

create or replace function private.private_charger(p_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c record; me uuid := auth.uid(); k text := lower(trim(p_key));
begin
  if me is null or k is null or k = '' then return null; end if;
  select ch.id, ch.name, ch.current, ch.power_kw, ch.price_per_kwh, s.id site_id, s.name site, s.area, s.lat, s.lng
    into c from public.chargers ch join public.sites s on s.id = ch.site_id
   where ch.retired_at is null and (ch.id::text = k or ch.code = k or ch.site_id::text = k)
   order by ch.is_public, ch.name limit 1;
  if c.id is null then return null; end if;
  if private.driver_sees_charger(c.id) then return jsonb_build_object('id', c.id, 'allowed', true); end if;
  if private.is_sample_site(c.site_id) and not private.sees_samples() then return null; end if;
  return jsonb_build_object('id', c.id, 'allowed', false, 'name', c.name, 'site', c.site, 'area', c.area,
    'current', c.current, 'kw', c.power_kw, 'price', c.price_per_kwh, 'lat', c.lat, 'lng', c.lng,
    'asked', (select jsonb_build_object('id', a.id, 'kwh', a.kwh, 'amount', a.amount, 'at', a.created_at) from public.access_asks a
               where a.charger_id = c.id and a.user_id = me and a.status = 'pending'),
    -- the answer to the last request of the past two hours: declined or expired (allowed ones see the charger)
    'last', (select a.status from public.access_asks a
              where a.charger_id = c.id and a.user_id = me and a.status in ('declined', 'expired') and a.answered_at > now() - interval '2 hours'
              order by a.answered_at desc limit 1));
end $function$;

create or replace function public.private_charger(p_key text) returns jsonb
language sql stable set search_path = '' as $$ select private.private_charger(p_key => p_key) $$;

revoke all on function private.private_charger(text), public.private_charger(text) from public, anon;
grant execute on function private.private_charger(text), public.private_charger(text) to authenticated;

grant execute on function private.is_sample_site(uuid), private.sees_samples() to anon, authenticated;

-- foreign keys of access_asks get an index each (the advisor's rule)
create index if not exists access_asks_entry_id_idx on public.access_asks (entry_id);
create index if not exists access_asks_answered_by_idx on public.access_asks (answered_by);

commit;
