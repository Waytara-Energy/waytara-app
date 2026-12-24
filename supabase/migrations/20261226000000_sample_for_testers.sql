-- Sample chargers are only for test accounts, and a pretend car plugs in for them.
-- 1. Sites of a sample customer (customers.is_sample) are seen only by test accounts (profiles.is_sample) and WayTara staff.
--    Real drivers, and visitors who are not signed in, never see them, so nobody drives to a station that does not exist.
-- 2. sample_plug_in: when a test account stands at a sample charger (the pay screen), a car "plugs in" at once,
--    so store reviewers can pay, start, watch and stop a charge. The pretend hub leaves that car in for 10 minutes.

create or replace function private.sees_samples()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_staff()
      or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_sample)
$$;

create or replace function private.is_sample_site(s uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sites si join public.customers cu on cu.id = si.customer_id where si.id = s and cu.is_sample)
$$;

create or replace function private.driver_sees_charger(c uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.chargers ch join public.sites s on s.id = ch.site_id
     where ch.id = c and ch.retired_at is null
       and ((ch.is_public and s.listing = 'public') or private.entry_for(c) is not null)
       and (not private.is_sample_site(s.id) or private.sees_samples())
  )
$$;

-- not signed in: no sample sites
drop policy if exists "public map" on public.sites;
create policy "public map" on public.sites for select to anon
  using (listing = 'public' and not private.is_sample_site(id));

drop policy if exists "public map" on public.chargers;
create policy "public map" on public.chargers for select to anon
  using (is_public and retired_at is null
         and exists (select 1 from public.sites s where s.id = chargers.site_id and s.listing = 'public')
         and not private.is_sample_site(site_id));

drop policy if exists "public map" on public.connectors;
create policy "public map" on public.connectors for select to anon
  using (exists (select 1 from public.chargers ch join public.sites s on s.id = ch.site_id
                  where ch.id = connectors.charger_id and ch.is_public and ch.retired_at is null and s.listing = 'public'
                    and not private.is_sample_site(s.id)));

drop policy if exists "public map" on public.reviews;
create policy "public map" on public.reviews for select to anon
  using (not hidden and exists (select 1 from public.chargers ch join public.sites s on s.id = ch.site_id
                                 where ch.id = reviews.charger_id and ch.is_public and s.listing = 'public'
                                   and not private.is_sample_site(s.id)));

drop policy if exists "public map" on public.site_photos;
create policy "public map" on public.site_photos for select to anon
  using (exists (select 1 from public.sites s where s.id = site_photos.site_id and s.listing = 'public'
                  and not private.is_sample_site(s.id)));

-- the pretend car
create table if not exists private.sample_plugs (
  charger_id uuid primary key references public.chargers (id) on delete cascade,
  until timestamptz not null
);

create or replace function public.sample_plug_in(p_charger uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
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
end $$;

revoke all on function public.sample_plug_in(uuid) from public, anon;
grant execute on function public.sample_plug_in(uuid) to authenticated;
