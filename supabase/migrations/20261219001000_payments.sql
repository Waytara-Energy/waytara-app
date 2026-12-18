-- WayTara Charge: paying with Cashfree. The payments function (supabase/functions/payments) makes the orders and takes Cashfree's messages;
-- this file is what the database needs for it.

-- A charge's payment remembers its charger, so the app finds the paid amount that is not used yet when the driver comes back to start.
alter table public.payments add column if not exists charger_id uuid references public.chargers (id) on delete set null;
create index if not exists payments_unused on public.payments (user_id, charger_id) where purpose = 'charge' and status = 'paid';

create or replace function public.new_payment(p_purpose public.payment_purpose, p_amount numeric, p_charger uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; st record;
begin
  if auth.uid() is null then perform private.fail('Sign in first.'); end if;
  select * into st from public.settings;
  if p_purpose = 'topup' then
    if p_amount < st.min_topup then perform private.fail('Add at least ₹' || st.min_topup::int || '.'); end if;
    if private.wallet_balance(auth.uid()) + p_amount > st.max_wallet then perform private.fail('The wallet holds at most ₹' || st.max_wallet::int || '.'); end if;
  elsif p_purpose = 'charge' then
    if p_charger is null or not private.driver_sees_charger(p_charger) then perform private.fail('Choose a charger first.'); end if;
    if p_amount < 10 then perform private.fail('Choose an amount of at least ₹10.'); end if;
  else
    perform private.fail('Bills are paid to the site.');
  end if;
  insert into public.payments (user_id, purpose, amount, charger_id)
  values (auth.uid(), p_purpose, round(p_amount, 2), case when p_purpose = 'charge' then p_charger end) returning id into v;
  return v;
end $$;

-- The paid amount for this charger that no charge has used yet (one at a time).
create or replace function public.my_unused_payment(p_charger uuid) returns table (id uuid, amount numeric, method public.pay_method, paid_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.amount, p.method, p.paid_at from public.payments p
   where p.user_id = auth.uid() and p.charger_id = p_charger and p.purpose = 'charge' and p.status = 'paid'
     and not exists (select 1 from public.sessions s where s.payment_id = p.id)
     and not exists (select 1 from public.refunds r where r.payment_id = p.id)
   order by p.paid_at desc limit 1
$$;

-- A paid charge the driver did not start within 2 hours goes back to them, all of it.
create or replace function private.refund_unused() returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.refunds (payment_id, user_id, amount, reason)
  select p.id, p.user_id, p.amount, 'Not started' from public.payments p
   where p.purpose = 'charge' and p.status = 'paid' and p.paid_at < now() - interval '2 hours'
     and not exists (select 1 from public.sessions s where s.payment_id = p.id)
     and not exists (select 1 from public.refunds r where r.payment_id = p.id);
end $$;

-- The refunds still to send to Cashfree, for the payments function (service role only).
create or replace function public.refunds_to_send(p_limit int default 20)
returns table (id uuid, amount numeric, reason text, order_id text, payment_id uuid)
language sql stable security definer set search_path = '' as $$
  select r.id, r.amount, r.reason, p.gateway_order_id, p.id from public.refunds r join public.payments p on p.id = r.payment_id
   where r.status = 'pending' and p.gateway_order_id is not null
   order by r.created_at limit greatest(1, least(coalesce(p_limit, 20), 100))
$$;

-- What Cashfree said when the refund was asked for: its refund number; the end comes later (webhook or the next check).
create or replace function public.refund_sent(p_refund uuid, p_gateway_refund_id text) returns void
language sql security definer set search_path = '' as $$
  update public.refunds set gateway_refund_id = coalesce(gateway_refund_id, p_gateway_refund_id) where id = p_refund and status = 'pending'
$$;

-- The payments function sets these once the order is made (service role only).
create or replace function public.payment_ordered(p_payment uuid, p_order_id text, p_test boolean) returns void
language sql security definer set search_path = '' as $$
  update public.payments set gateway_order_id = p_order_id, is_test = p_test where id = p_payment and gateway_order_id is null
$$;

revoke all on function public.my_unused_payment(uuid), private.refund_unused(), public.refunds_to_send(int), public.refund_sent(uuid, text),
  public.payment_ordered(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.my_unused_payment(uuid) to authenticated;
grant execute on function public.refunds_to_send(int), public.refund_sent(uuid, text), public.payment_ordered(uuid, text, boolean) to service_role;

-- Every minute: hand refunds over, and ask the payments function to send them. Its address and the key it wants are kept in Vault on the
-- server ('payments_url', 'payments_key'); without them (or without pg_net, as in the local test database) nothing is sent.
create or replace function private.send_refunds() returns void
language plpgsql security definer set search_path = '' as $$
declare url text; key text;
begin
  perform private.refund_unused();
  if not exists (select 1 from public.refunds r join public.payments p on p.id = r.payment_id where r.status = 'pending' and p.gateway_order_id is not null) then
    return;
  end if;
  if to_regclass('vault.decrypted_secrets') is null or to_regproc('net.http_post') is null then return; end if;
  execute $q$select (select decrypted_secret from vault.decrypted_secrets where name = 'payments_url'),
                    (select decrypted_secret from vault.decrypted_secrets where name = 'payments_key')$q$ into url, key;
  if url is null or key is null then return; end if;
  execute 'select net.http_post(url := $1, headers := $2, body := $3, timeout_milliseconds := 30000)'
    using url || '/refunds', jsonb_build_object('Authorization', 'Bearer ' || key, 'Content-Type', 'application/json'), '{}'::jsonb;
end $$;
revoke all on function private.send_refunds() from public, anon, authenticated;

do $outer$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron is not here: refunds job not scheduled';
    return;
  end if;
  perform cron.schedule('charge-refunds', '* * * * *', $$select private.send_refunds()$$);
end
$outer$;
