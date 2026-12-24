-- The owner and team of a site can charge at its private chargers: before, the price check counted only the numbers on
-- Who may charge, so the WayTara Office owner saw "No price yet" and "only for numbers the site has registered" on ZEV Point.
-- They pay the site's usual price; adding their number to the list (e.g. Free) still gives them that rule instead.

CREATE OR REPLACE FUNCTION private.quote(c uuid, u uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  ch record; s record; me_phone text; phones text[]; e record; fam record; f record; tz text; m integer;
  list numeric; price numeric; free numeric := 0; rule text := 'usual'; offer uuid; bill boolean := false; left_kwh numeric;
  day_left numeric; month_left numeric; unit_left numeric; p numeric; dow integer;
begin
  select * into ch from public.chargers where id = c;
  select * into s from public.sites where id = ch.site_id;
  tz := s.timezone; m := private.minute_now(tz); dow := extract(isodow from now() at time zone tz);
  me_phone := (select phone from public.profiles where id = u);
  -- family: charging on the account of the person who added this number
  select fm.*, o.phone as owner_phone into fam from public.family_members fm join public.profiles o on o.id = fm.owner_id
   where fm.user_id = u and fm.active limit 1;
  phones := array_remove(array[me_phone, fam.owner_phone], null);
  list := ch.price_per_kwh; price := list;

  select * into e from public.access_entries
   where id = (select x.id from public.access_entries x
                where x.site_id = ch.site_id and x.removed_at is null and (x.valid_until is null or x.valid_until > now())
                  and x.phone = any (phones)
                  and (x.all_chargers and (x.unit_id is null or exists (select 1 from public.unit_chargers uc where uc.unit_id = x.unit_id and uc.charger_id = c))
                       or exists (select 1 from public.access_entry_chargers y where y.entry_id = x.id and y.charger_id = c))
                order by (x.phone = me_phone) desc limit 1);

  if not ch.is_public or s.listing <> 'public' then
    -- the site's own team (owner, manager, operator ...) charges here too, at the site's price, without being on the list
    if e.id is null and private.site_role(s.id) is null then return jsonb_build_object('can_charge', false, 'why_not', 'Only registered numbers charge here.'); end if;
  end if;

  if e.id is not null and not e.paused and private.in_window(e.hours_from, e.hours_to, m) then
    day_left := case when e.day_kwh is null then null else greatest(0, e.day_kwh - private.entry_used(e.id, private.day_start(tz))) end;
    month_left := case when e.month_kwh is null then null else greatest(0, e.month_kwh - private.entry_used(e.id, private.month_start(tz))) end;
    unit_left := case when e.unit_id is null then null
                      else (select case when un.monthly_cap_kwh is null then null else greatest(0, un.monthly_cap_kwh - private.unit_used(un.id)) end
                              from public.units un where un.id = e.unit_id) end;
    left_kwh := (select min(x) from unnest(array[day_left, month_left, unit_left]) x);
    if left_kwh is not null then left_kwh := left_kwh + e.extra_kwh; end if;
    if left_kwh is null or left_kwh > 0 then
      rule := e.price_rule::text;
      case e.price_rule
        when 'free' then price := coalesce(list, 0); free := left_kwh;
        when 'usual' then price := list;
        when 'percent_off' then price := round(list * (100 - e.price_value) / 100, 2);
        when 'own_price' then price := e.price_value;
        when 'monthly_bill' then price := e.price_value; bill := true;
      end case;
      if e.price_rule <> 'free' and left_kwh is not null then free := 0; end if;
    elsif e.after_limit = 'stop' then
      return jsonb_build_object('can_charge', false, 'why_not', 'Your kWh here are used for now. You can ask the site for more.',
                                'entry_id', e.id, 'ask', true);
    elsif not ch.is_public or s.listing <> 'public' then
      if list is null then return jsonb_build_object('can_charge', false, 'why_not', 'Your kWh here are used for now.', 'entry_id', e.id, 'ask', true); end if;
    end if;
  elsif e.id is not null and (not ch.is_public or s.listing <> 'public') then
    return jsonb_build_object('can_charge', false, 'why_not',
      case when e.paused then 'The site has paused your number.' else 'Not in the hours the site gave you.' end);
  end if;

  -- the best running offer, if it beats the list's price (offers and list prices do not add up)
  if rule in ('usual', 'percent_off', 'own_price') or (rule = 'free' and free is not null and free <= 0) then
    for f in select * from public.offers o
              where o.site_id = s.id and o.active and (o.valid_until is null or o.valid_until > now())
                and (o.days = 'all' or (o.days = 'weekdays' and dow <= 5) or (o.days = 'weekends' and dow >= 6))
                and private.in_window(o.hours_from, o.hours_to, m)
                and (o.unit_id is null or exists (select 1 from public.unit_chargers uc where uc.unit_id = o.unit_id and uc.charger_id = c))
                and (o.audience = 'everyone' or (e.id is not null and ((o.audience = 'unit' and e.unit_id = o.audience_unit_id) or (o.audience = 'kind' and e.kind = o.audience_kind))))
    loop
      if f.kind = 'free_kwh' and list is not null then
        p := f.value - coalesce((select sum(least(se.kwh, se.free_kwh)) from public.sessions se
                                  where se.offer_id = f.id and se.user_id = u and se.started_at >= private.day_start(tz)), 0);
        if f.daily_cap_kwh is not null then p := least(p, f.daily_cap_kwh); end if;
        if p > coalesce(free, 0) then free := p; offer := f.id; rule := 'offer'; end if;
      else
        p := case when f.kind = 'percent_off' then round(list * (100 - f.value) / 100, 2) else f.value end;
        if list is not null and p < coalesce(price, list) then price := p; offer := f.id; rule := 'offer'; end if;
      end if;
    end loop;
  end if;

  if coalesce(price, 0) <= 0 and coalesce(free, 0) <= 0 and rule <> 'free' then
    return jsonb_build_object('can_charge', false, 'why_not', 'The site has not set a price yet.');
  end if;

  -- a family member's own limits on the owner's account
  if fam.id is not null and e.id is not null and e.phone = fam.owner_phone then
    if not private.in_window(fam.hours_from, fam.hours_to, m) then
      return jsonb_build_object('can_charge', false, 'why_not', 'Not in the hours your family account allows.');
    end if;
    p := (select min(x) from unnest(array[
            fam.day_kwh - private.family_used(fam.id, private.day_start(tz)),
            fam.week_kwh - private.family_used(fam.id, date_trunc('week', now() at time zone tz) at time zone tz),
            fam.month_kwh - private.family_used(fam.id, private.month_start(tz))]) x);
    if p is not null and p + fam.extra_kwh <= 0 then
      return jsonb_build_object('can_charge', false, 'why_not', 'Your limit on the family account is used.');
    end if;
    if p is not null and free is not null then free := least(free, p + fam.extra_kwh); end if;
  end if;

  return jsonb_build_object(
    'can_charge', true, 'price', coalesce(price, 0), 'list_price', list, 'free_kwh', case when rule = 'free' then free else nullif(free, 0) end,
    'rule', rule, 'entry_id', e.id, 'family_member_id', case when e.phone = fam.owner_phone then fam.id end,
    'offer_id', offer, 'monthly_bill', bill, 'gst_rate', s.gst_rate, 'test', s.test_mode);
end $function$;
