-- The owner and team of a site see their own private chargers on the driver map too
-- (before, only numbers on a charger's allowed list did, so a new private charger showed to nobody).
create or replace function private.driver_sees_charger(c uuid)
 returns boolean
 language sql
 stable security definer
 set search_path to ''
as $function$
  select exists (
    select 1 from public.chargers ch join public.sites s on s.id = ch.site_id
     where ch.id = c and ch.retired_at is null
       and ((ch.is_public and s.listing = 'public') or private.entry_for(c) is not null or private.site_role(s.id) is not null)
       and (not private.is_sample_site(s.id) or private.sees_samples())
  )
$function$;
notify pgrst, 'reload schema';
