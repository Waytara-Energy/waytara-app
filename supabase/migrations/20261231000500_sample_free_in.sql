-- Minutes until free in the sample world (user's request, 2026-12-25: "I can't see Free in 25 min anywhere"). The sample chargers
-- never run a charge for someone else, only a pretend car plugged in, so they had no minutes. Now each such sample charger counts
-- down from 2 hours to 5 minutes, a minute at a time, and starts again. Only sample sites (seen by test accounts and reviewers);
-- real chargers keep the minutes of the charge that really runs.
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
      union all
      -- the sample world: a pretend car plugged in leaves in 5 to 120 minutes, counting down
      select c.id, 5 + (((abs(hashtext(c.id::text))::bigint - floor(extract(epoch from now()) / 60)::bigint) % 116) + 116) % 116
        from public.chargers c join public.connectors co on co.charger_id = c.id
       where co.status = 'preparing' and c.retired_at is null and private.is_sample_site(c.site_id)
         and not exists (select 1 from public.sessions s where s.charger_id = c.id and s.status in ('starting', 'charging'))
         and private.driver_sees_charger(c.id)
    ) x
   where x.m is not null
   group by x.charger_id
$$;
revoke all on function visitor.chargers_free_in() from public;
grant execute on function visitor.chargers_free_in() to anon, authenticated, service_role;
notify pgrst, 'reload schema';
