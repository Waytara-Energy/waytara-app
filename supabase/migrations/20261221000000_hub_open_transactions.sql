-- The hub asks which charges started from the app are still running, so it can still copy and stop them after it restarts.
create or replace function public.hub_open_transactions(p_ocpp_id text) returns integer[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(s.ocpp_transaction_id order by s.started_at), '{}')
    from public.sessions s
   where s.charger_id = (private.charger_by_ocpp(p_ocpp_id)).id
     and s.ocpp_transaction_id is not null
     and s.ended_at is null
     and s.status not in ('finished', 'failed')
$$;
revoke execute on function public.hub_open_transactions(text) from public, anon, authenticated;
grant execute on function public.hub_open_transactions(text) to charge_hub, service_role;
