-- The charger hub's own sign-in, and "Check connection" on the charger page.
--
-- 1. charge_hub: a role that can only call the hub_* functions (charger status, meter readings, start and stop reports, the queue of
--    requests). The hub signs in with a token for this role instead of the all-powerful service key.
-- 2. A "check" request: the hub asks the charger to report its status and writes back how long it took to answer ("Answered in 0.4 s").

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'charge_hub') then create role charge_hub nologin noinherit; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then grant charge_hub to authenticator; end if;
end $$;
grant usage on schema public to charge_hub;
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'hub\_%' loop
    execute format('grant execute on function %s to charge_hub', f.sig);
  end loop;
end $$;

alter type public.command_kind add value if not exists 'check';

create or replace function private.check_charger(p_charger uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not private.sees_charger(p_charger) then perform private.fail('This charger was not given to you.'); end if;
  if exists (select 1 from public.charger_commands where charger_id = p_charger and kind = 'check' and status in ('queued', 'sent')
              and created_at > now() - interval '20 seconds') then
    perform private.fail('A check is on its way. Give it a few seconds.');
  end if;
  insert into public.charger_commands (charger_id, connector_no, kind, params, requested_by)
  values (p_charger, 1, 'check', '{}', auth.uid()) returning id into v;
  return v;
end $$;
revoke all on function private.check_charger(uuid) from public, anon;
grant execute on function private.check_charger(uuid) to authenticated, service_role;

create or replace function public.check_charger(p_charger uuid) returns uuid
language sql volatile security invoker set search_path = '' as $$ select private.check_charger(p_charger) $$;
revoke all on function public.check_charger(uuid) from public, anon;
grant execute on function public.check_charger(uuid) to authenticated, service_role;
