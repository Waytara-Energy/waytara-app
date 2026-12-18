-- WayTara Charge: remove all sample data. Run once before real customers use the server, then run check-sample.sql.
-- Real customers, sites and chargers are never touched: only rows marked is_sample, and what hangs off them.

begin;

do $outer$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'charge-sample-hub') then perform cron.unschedule('charge-sample-hub'); end if;
  end if;
end $outer$;
drop function if exists private.sample_hub_tick();

create temp table gone_users on commit drop as select id from public.profiles where is_sample;
create temp table gone_sites on commit drop as
  select s.id from public.sites s join public.customers c on c.id = s.customer_id where c.is_sample;

-- a sample person's money and reports that are not tied to a sample charger
delete from public.payments where user_id in (select id from gone_users);
delete from public.reports where user_id in (select id from gone_users);
-- sample numbers that a real site put on its list stay on that list; only the link to the sample account goes (by the foreign key)

delete from public.audit_log where site_id in (select id from gone_sites) or actor in (select id from gone_users);

-- customers take their owners, sites, units, chargers, team, lists, offers, charges, bookings, bills and payouts with them
delete from public.customers where is_sample;
delete from public.staff where is_sample;
-- the accounts take their profiles, cars, family, wallet, notices and push tokens with them
delete from auth.users where id in (select id from gone_users);

drop function if exists private.sample_id(text);

commit;
