-- "Notify me" (user's report, 2026-12-25): a driver asks to be told when a charger that is in use, or under maintenance, can be
-- used again. The ask lasts 12 hours, up to 10 chargers at a time. When the charger turns available and nobody keeps it down,
-- each driver who asked gets one notification (sent to the phone like the others, see 20261223000000_push.sql) and the ask ends.
-- Also: about how many minutes until each charger in use is free, for everyone who may see it (only the minutes, never who charges).

create table if not exists public.charger_watches (
  user_id uuid not null references public.profiles (id) on delete cascade,
  charger_id uuid not null references public.chargers (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, charger_id)
);
create index if not exists charger_watches_charger_idx on public.charger_watches (charger_id);
alter table public.charger_watches enable row level security;
revoke all on public.charger_watches from public, anon, authenticated;
grant select on public.charger_watches to authenticated;
drop policy if exists charger_watches_own on public.charger_watches;
create policy charger_watches_own on public.charger_watches for select to authenticated using (user_id = (select auth.uid()));

-- turn the alert on or off; answers whether it is on
create or replace function private.watch_charger(p_charger uuid, p_on boolean) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform private.fail('Sign in first.'); end if;
  if not coalesce(p_on, true) then
    delete from public.charger_watches where user_id = auth.uid() and charger_id = p_charger;
    return false;
  end if;
  if not private.driver_sees_charger(p_charger) then perform private.fail('This charger is not open to you.'); end if;
  delete from public.charger_watches where user_id = auth.uid() and created_at < now() - interval '12 hours';
  if (select count(*) from public.charger_watches where user_id = auth.uid() and charger_id <> p_charger) >= 10 then
    perform private.fail('You can follow up to 10 chargers at a time.');
  end if;
  insert into public.charger_watches (user_id, charger_id) values (auth.uid(), p_charger)
  on conflict (user_id, charger_id) do update set created_at = now();
  return true;
end $$;
revoke all on function private.watch_charger(uuid, boolean) from public, anon;
grant execute on function private.watch_charger(uuid, boolean) to authenticated, service_role;

create or replace function public.watch_charger(p_charger uuid, p_on boolean default true) returns boolean
language sql volatile security invoker set search_path = '' as $$ select private.watch_charger(p_charger, p_on) $$;
revoke all on function public.watch_charger(uuid, boolean) from public, anon;
grant execute on function public.watch_charger(uuid, boolean) to authenticated, service_role;

-- the chargers this driver asked about, still open
create or replace function public.my_watches() returns setof uuid
language sql stable security invoker set search_path = '' as $$
  select charger_id from public.charger_watches
   where user_id = (select auth.uid()) and created_at > now() - interval '12 hours'
   order by created_at
$$;
revoke all on function public.my_watches() from public, anon;
grant execute on function public.my_watches() to authenticated, service_role;

-- about how many minutes until each charger in use is free: what is left of the kWh asked for (or paid for) at the power now
create or replace function visitor.chargers_free_in() returns table (charger_id uuid, minutes integer)
language sql stable security definer set search_path = '' as $$
  select x.charger_id, min(x.m)::integer
    from (
      select s.charger_id,
             ceil(greatest(0.0, coalesce(s.target_kwh, case when s.price_per_kwh > 0 and s.prepaid > 0
                                                         then s.prepaid / (s.price_per_kwh * (1 + coalesce(s.gst_rate, 0) / 100)) end) - s.kwh)
                  / nullif(coalesce(nullif(s.power_kw, 0), c.power_kw), 0) * 60) as m
        from public.sessions s join public.chargers c on c.id = s.charger_id
       where s.status in ('starting', 'charging') and c.retired_at is null
         and private.driver_sees_charger(s.charger_id)
    ) x
   where x.m is not null
   group by x.charger_id
$$;
revoke all on function visitor.chargers_free_in() from public;
grant execute on function visitor.chargers_free_in() to anon, authenticated, service_role;

create or replace function public.chargers_free_in() returns table (charger_id uuid, minutes integer)
language sql stable security invoker set search_path = '' as $$
  select charger_id, least(600, greatest(1, minutes)) from visitor.chargers_free_in()
$$;
revoke all on function public.chargers_free_in() from public;
grant execute on function public.chargers_free_in() to anon, authenticated, service_role;

-- the charger turned available and nobody keeps it down: everyone who asked is told once, and the asks end
create or replace function private.tell_watchers() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
begin
  if new.status = 'available' and new.down is null and new.retired_at is null
     and (old.status is distinct from 'available' or old.down is not null) then
    insert into public.notifications (user_id, kind, title, body, data)
    select w.user_id, 'charger_free', coalesce(s.name, 'A charger') || ' is free',
           new.name || ' can be used now. Open the app to charge.', jsonb_build_object('charger', new.id)
      from public.charger_watches w join public.sites s on s.id = new.site_id
     where w.charger_id = new.id and w.created_at > now() - interval '12 hours';
    delete from public.charger_watches where charger_id = new.id;
  end if;
  return new;
end $$;
revoke all on function private.tell_watchers() from public, anon, authenticated;

drop trigger if exists chargers_tell_watchers on public.chargers;
create trigger chargers_tell_watchers after update of status, down on public.chargers
  for each row execute function private.tell_watchers();

notify pgrst, 'reload schema';
