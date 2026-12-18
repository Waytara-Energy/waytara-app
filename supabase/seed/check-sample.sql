-- WayTara Charge: proof that no sample data is left. Every line must say 0.

select 'sample customers' as what, count(*) as left from public.customers where is_sample
union all select 'sample staff', count(*) from public.staff where is_sample
union all select 'sample profiles', count(*) from public.profiles where is_sample
union all select 'sample accounts', count(*) from auth.users where raw_user_meta_data ->> 'sample' = 'true'
union all select 'SAMPLE- chargers', count(*) from public.chargers where ocpp_id like 'SAMPLE-%'
union all select 'sample charges', count(*) from public.sessions where receipt_no in (select receipt_no from public.sessions s join public.chargers c on c.id = s.charger_id where c.ocpp_id like 'SAMPLE-%')
union all select 'sample payments', count(*) from public.payments where gateway_order_id like 'sample_%'
union all select 'sample payouts', count(*) from public.payouts where gateway_transfer_id like 'sample_%'
union all select 'sample hub job', count(*) from pg_proc where proname in ('sample_hub_tick', 'sample_id');
