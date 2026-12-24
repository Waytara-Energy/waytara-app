-- One call for the driver's map: the price (charger_quote) and the booked times (charger_taken) of every charger this
-- driver may see, keyed by charger id. The app used to ask twice for each charger; with 200+ chargers that took ~50 s.
create or replace function private.driver_quotes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(c.id, jsonb_build_object(
           'quote', private.charger_quote(p_charger => c.id),
           'taken', coalesce((select jsonb_agg(to_jsonb(t)) from private.charger_taken(p_charger => c.id) t), '[]'::jsonb))), '{}'::jsonb)
    from private.my_driver_chargers() c(id)
$$;

create or replace function public.driver_quotes() returns jsonb
language sql stable set search_path = '' as $$ select private.driver_quotes() $$;

revoke all on function public.driver_quotes() from public, anon;
grant execute on function public.driver_quotes() to authenticated;
