-- Push notifications for the phone app. The app tells the server its Expo push address (register_push); every 10 seconds the server sends,
-- through Expo's push service (Google's Firebase for Android, Apple for the iPhone):
-- 1. the new rows of public.notifications (charge started, finished, stopped; bookings; payments, refunds; answers), with a sound;
-- 2. silent updates of each running charge (kWh, power, offline, ended), which keep the live charging card on the lock screen up to date
--    while the app is closed. Only Android for now: the iPhone's Live Activity (Dynamic Island) needs Apple's own push, which comes later.
-- Without pg_net (the local test database) nothing is sent; private.push_due() still says what would be.

-- ───────────── Phones ─────────────

-- one phone at a time (see 20261222000000_one_phone.sql): a phone's address replaces the last phone's, so the old phone gets nothing more
create or replace function private.register_push(p_token text, p_platform public.app_platform) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform private.fail('Sign in first.'); end if;
  if coalesce(trim(p_token), '') = '' or char_length(p_token) > 300 then perform private.fail('That is not a push address.'); end if;
  if p_platform in ('ios', 'android') then
    delete from public.push_tokens where user_id = auth.uid() and platform in ('ios', 'android') and token <> p_token;
  end if;
  insert into public.push_tokens (user_id, platform, token) values (auth.uid(), p_platform, p_token)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, last_used_at = now();
end $$;
revoke all on function private.register_push(text, public.app_platform) from public, anon;
grant execute on function private.register_push(text, public.app_platform) to authenticated, service_role;

-- at sign-out: this phone gets no more of this person's notifications
create or replace function private.forget_push(p_token text) returns void
language sql volatile security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token and user_id = (select auth.uid())
$$;
revoke all on function private.forget_push(text) from public, anon;
grant execute on function private.forget_push(text) to authenticated, service_role;

create or replace function public.forget_push(p_token text) returns void
language sql volatile security invoker set search_path = '' as $$ select private.forget_push(p_token) $$;
revoke all on function public.forget_push(text) from public, anon;
grant execute on function public.forget_push(text) to authenticated, service_role;

-- ───────────── What is due ─────────────

-- what the live card last showed, per running charge, so only changes are sent
create table if not exists private.push_live (
  session_id uuid primary key references public.sessions (id) on delete cascade,
  status public.session_status not null,
  kwh numeric(10,3) not null,
  lost boolean not null,
  sent_at timestamptz not null default now()
);
-- Expo's answers name the phones that are gone (app removed): kept an hour, then those addresses are forgotten
create table if not exists private.push_sent (
  request_id bigint primary key,
  tokens text[] not null,
  sent_at timestamptz not null default now()
);
revoke all on private.push_live, private.push_sent from public, anon, authenticated;

-- the phone's notification group (Android channel), made by the app
create or replace function private.push_channel(k public.notice_kind) returns text
language sql immutable set search_path = '' as $$
  select case when k in ('charge_started', 'charge_finished', 'charge_stopped') then 'charging'
              when k in ('booking_reminder', 'booking_missed') then 'bookings'
              when k in ('payment', 'refund', 'payout') then 'money'
              else 'general' end
$$;

-- The messages to send now, in Expo's format. p_mark: count them as sent (notifications.pushed_at, push_live).
create or replace function private.push_due(p_mark boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  msgs jsonb := '[]';
  ids uuid[] := '{}';
  n record;
  s record;
  info jsonb;
begin
  -- 1. new notifications; older than 15 minutes they are no news any more, and stay in the app's list only
  for n in
    select * from public.notifications
     where pushed_at is null and created_at > now() - interval '15 minutes'
     order by created_at limit 300 for update skip locked
  loop
    ids := ids || n.id;
    msgs := msgs || coalesce((
      select jsonb_agg(jsonb_build_object('to', t.token, 'title', n.title, 'body', n.body, 'sound', 'default', 'priority', 'high',
                                          'channelId', private.push_channel(n.kind), 'data', n.data || jsonb_build_object('notice', n.id, 'kind', n.kind)))
        from public.push_tokens t where t.user_id = n.user_id and t.platform in ('ios', 'android')), '[]');
  end loop;
  if p_mark and cardinality(ids) > 0 then update public.notifications set pushed_at = now() where id = any (ids); end if;

  -- 2. the live card of each running charge, and its end
  for s in
    select se.id, se.user_id, se.status, se.kwh, se.power_kw, se.prepaid, se.price_per_kwh, se.pay_method, se.target_kwh, se.connection_lost,
           si.name as site, nullif(trim(coalesce(v.brand, '') || ' ' || coalesce(v.model, '')), '') as car, pl.session_id is not null as known, pl.status as was_status, pl.kwh as was_kwh, pl.lost as was_lost
      from public.sessions se
      join public.chargers ch on ch.id = se.charger_id
      join public.sites si on si.id = ch.site_id
      left join public.vehicles v on v.id = se.vehicle_id
      left join private.push_live pl on pl.session_id = se.id
     where se.user_id is not null and (se.status in ('pending', 'starting', 'charging', 'stopping') or pl.session_id is not null)
  loop
    if s.status in ('finished', 'failed') then
      info := jsonb_build_object('session', s.id, 'end', true);
      if p_mark then delete from private.push_live where session_id = s.id; end if;
    elsif s.known and s.was_status = s.status and s.was_kwh = s.kwh and s.was_lost = s.connection_lost then
      continue;
    else
      info := jsonb_build_object(
        'session', s.id, 'site', s.site, 'car', s.car, 'kwh', s.kwh, 'price', s.price_per_kwh, 'paid', s.prepaid, 'free', s.pay_method = 'free',
        'target', coalesce(s.target_kwh, case when s.prepaid > 0 and s.price_per_kwh > 0 then round(s.prepaid / s.price_per_kwh, 3) end),
        'kw', s.power_kw, 'lost', s.connection_lost, 'starting', s.status in ('pending', 'starting'));
      if p_mark then
        insert into private.push_live (session_id, status, kwh, lost) values (s.id, s.status, s.kwh, s.connection_lost)
        on conflict (session_id) do update set status = excluded.status, kwh = excluded.kwh, lost = excluded.lost, sent_at = now();
      end if;
    end if;
    -- silent (no title): the app's task redraws the card. Out of date after a minute; the end is kept longer
    msgs := msgs || coalesce((
      select jsonb_agg(jsonb_build_object('to', t.token, 'priority', 'high', 'ttl', case when info ? 'end' then 3600 else 60 end,
                                          'data', jsonb_build_object('live', info)))
        from public.push_tokens t where t.user_id = s.user_id and t.platform = 'android'), '[]');
  end loop;
  return msgs;
end $$;
revoke all on function private.push_due(boolean) from public, anon, authenticated;

-- ───────────── Sending ─────────────

create or replace function private.send_push() returns void
language plpgsql volatile security definer set search_path = '' as $$
declare msgs jsonb; chunk jsonb; tokens text[]; i int; rid bigint; r record;
begin
  if to_regproc('net.http_post') is null then return; end if;
  -- Expo's answers to earlier sends: a phone that no longer has the app is forgotten
  for r in execute 'select ps.request_id, ps.tokens, h.content from private.push_sent ps join net._http_response h on h.id = ps.request_id' loop
    begin
      delete from public.push_tokens where token in (
        select r.tokens[x.n] from jsonb_array_elements(r.content::jsonb -> 'data') with ordinality x(e, n)
         where x.e -> 'details' ->> 'error' = 'DeviceNotRegistered');
    exception when others then null; -- not Expo's usual answer: nothing to learn from it
    end;
    delete from private.push_sent where request_id = r.request_id;
  end loop;
  delete from private.push_sent where sent_at < now() - interval '1 hour';

  msgs := private.push_due(true);
  -- Expo takes up to 100 messages at a time
  for i in 0 .. jsonb_array_length(msgs) - 1 by 100 loop
    select jsonb_agg(e order by n), array_agg(e ->> 'to' order by n) into chunk, tokens
      from jsonb_array_elements(msgs) with ordinality x(e, n) where n > i and n <= i + 100;
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 10000)' into rid
      using 'https://exp.host/--/api/v2/push/send', chunk, '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb;
    insert into private.push_sent (request_id, tokens) values (rid, tokens);
  end loop;
end $$;
revoke all on function private.send_push() from public, anon, authenticated;

do $outer$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron is not here: push job not scheduled';
    return;
  end if;
  perform cron.schedule('charge-push', '10 seconds', $$select private.send_push()$$);
end
$outer$;
