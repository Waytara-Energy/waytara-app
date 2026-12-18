-- What the management screens read, beyond the team views of 20261219000400: which sites a person runs and how, the ratings with
-- first names, and the offer a charge used.

-- The signed-in person's seats: one row per site where they are owner or in the team. chargers null: every charger of the site.
create or replace function public.my_seats()
returns table (site_id uuid, role public.member_role, unit_id uuid, chargers uuid[])
language sql stable security definer set search_path = '' as $$
  select s.id, st.role, st.unit_id, private.my_chargers(s.id)
    from public.sites s
    cross join lateral private.seat(s.id) st
   where st.role is not null
   order by s.name
$$;

-- A site's ratings for its team (the ratings right): first name only, hidden ones too, only for the chargers they were given.
create or replace function public.team_reviews(p_site uuid, p_limit int default 100)
returns table (id uuid, charger_id uuid, stars smallint, text text, reply text, hidden boolean, name text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.charger_id, r.stars, r.text, r.reply, r.hidden,
         coalesce(nullif(split_part(trim(p.name), ' ', 1), ''), 'A driver'), r.created_at
    from public.reviews r
    join public.chargers ch on ch.id = r.charger_id
    left join public.profiles p on p.id = r.user_id
   where ch.site_id = p_site and private.can(p_site, 'ratings') and private.sees_charger(ch.id)
   order by r.created_at desc
   limit least(greatest(coalesce(p_limit, 100), 1), 500)
$$;

-- The offer a charge used, so a site sees how often each offer was taken. Added at the end: the view keeps its other columns.
create or replace view public.site_sessions with (security_barrier) as
  select se.id, se.receipt_no, se.charger_id, ch.site_id, se.connector_no, se.status, se.source, se.pay_method,
         coalesce(e.name, p.name) as who,
         case when private.can(ch.site_id, 'people') or private.is_staff() then se.phone else private.mask_phone(se.phone) end as phone,
         concat_ws(' ', v.brand, v.model) as car, e.unit_id, se.access_entry_id,
         se.started_at, se.ended_at, se.kwh, se.power_kw, se.soc, se.stop_reason, se.started_by is not null as by_team,
         case when private.can(ch.site_id, 'money') or private.site_role(ch.site_id) = 'unit_admin' then se.cost end as cost,
         case when private.can(ch.site_id, 'money') or private.site_role(ch.site_id) = 'unit_admin' then se.offer_amount end as offer_amount,
         case when private.can(ch.site_id, 'money') then se.refund_amount end as refund_amount,
         se.is_test, se.offer_id
    from public.sessions se join public.chargers ch on ch.id = se.charger_id
    left join public.access_entries e on e.id = se.access_entry_id
    left join public.profiles p on p.id = se.user_id
    left join public.vehicles v on v.id = se.vehicle_id
   where private.sees_charger(se.charger_id)
     and (private.site_role(ch.site_id) is distinct from 'unit_admin' or e.unit_id = (select unit_id from private.seat(ch.site_id)));

-- "Restart the charger" from the charger page (operate right): an order for the hub, like start and stop.
create or replace function public.restart_charger(p_charger uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not private.sees_charger(p_charger) or not private.can(private.site_of_charger(p_charger), 'operate') then
    perform private.fail('This charger was not given to you.');
  end if;
  if exists (select 1 from public.charger_commands where charger_id = p_charger and kind = 'restart' and status in ('queued', 'sent')
              and created_at > now() - interval '5 minutes') then
    perform private.fail('A restart was sent a moment ago. Give it a few minutes.');
  end if;
  insert into public.charger_commands (charger_id, kind, params, requested_by) values (p_charger, 'restart', '{"type": "Soft"}', auth.uid()) returning id into v;
  insert into public.charger_events (charger_id, kind, detail, by_user) values (p_charger, 'restart', '{}', auth.uid());
  return v;
end $$;

-- The driver map: the chargers this person may charge at as a driver. A team member also reads their site's private chargers (to run them), but
-- those belong on the map only when their number is on the list too.
create or replace function public.my_driver_chargers() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.chargers c where c.retired_at is null and auth.uid() is not null and private.driver_sees_charger(c.id)
$$;

revoke all on function public.my_seats(), public.team_reviews(uuid, int), public.restart_charger(uuid), public.my_driver_chargers() from public;
grant execute on function public.my_seats(), public.team_reviews(uuid, int), public.restart_charger(uuid), public.my_driver_chargers() to authenticated;
grant select on public.site_sessions to authenticated;
