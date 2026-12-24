-- Any signed-in driver may review a place they can see, without a finished charge there.
-- One review per driver per place: a second one from the same driver replaces the first.
-- Reviews tied to a charge (add_review) are unchanged.

create or replace function private.add_site_review(p_charger uuid, p_stars smallint, p_text text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; site uuid;
begin
  if auth.uid() is null then perform private.fail('Sign in to write a review.'); end if;
  if p_stars is null or p_stars < 1 or p_stars > 5 then perform private.fail('Pick 1 to 5 stars.'); end if;
  if length(coalesce(p_text, '')) > 500 then perform private.fail('Keep the review under 500 letters.'); end if;
  select c.site_id into site from public.chargers c where c.id = p_charger;
  if site is null or not private.driver_sees_charger(p_charger) then perform private.fail('This charger is not open to you.'); end if;
  select r.id into v
    from public.reviews r join public.chargers c on c.id = r.charger_id
   where r.user_id = auth.uid() and r.session_id is null and c.site_id = site
   limit 1;
  if v is null then
    insert into public.reviews (charger_id, user_id, stars, text) values (p_charger, auth.uid(), p_stars, nullif(trim(p_text), '')) returning id into v;
  else
    update public.reviews set charger_id = p_charger, stars = p_stars, text = nullif(trim(p_text), ''), created_at = now() where id = v;
  end if;
  return v;
end $$;

create or replace function public.add_site_review(p_charger uuid, p_stars smallint, p_text text default null) returns uuid
language sql set search_path = '' as $$ select private.add_site_review(p_charger => p_charger, p_stars => p_stars, p_text => p_text) $$;

revoke all on function private.add_site_review(uuid, smallint, text), public.add_site_review(uuid, smallint, text) from public, anon;
grant execute on function private.add_site_review(uuid, smallint, text), public.add_site_review(uuid, smallint, text) to authenticated;
