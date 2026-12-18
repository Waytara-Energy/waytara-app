-- WayTara Charge: what runs on the clock, live updates for the app, and file storage.
-- Each part checks that its Supabase piece is there, so the same files also load in the local test database.

-- ───────────── Clock (pg_cron) ─────────────

do $outer$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    raise notice 'pg_cron is not available here: jobs not scheduled';
    return;
  end if;
  create extension if not exists pg_cron;
  perform cron.schedule('charge-offline', '30 seconds', $$select private.mark_offline()$$);
  perform cron.schedule('charge-bookings', '* * * * *', $$select private.expire_bookings()$$);
  perform cron.schedule('charge-settle', '*/5 * * * *', $$select private.settle_due()$$);
  -- times are UTC: 00:30 IST is 19:00 UTC the day before
  perform cron.schedule('charge-payouts', '0 20 * * *', $$select private.make_payouts()$$);
  perform cron.schedule('charge-autopay', '30 4 * * *', $$select private.autopay_due()$$);
  perform cron.schedule('charge-bills', '30 19 1 * *', $$select private.issue_bills()$$);
  perform cron.schedule('charge-purge', '0 21 * * *', $$select private.purge_samples()$$);
end
$outer$;

-- ───────────── Live updates (Realtime) ─────────────
-- Realtime keeps the row rules: each person gets only the changes to rows they may read.

do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise notice 'supabase_realtime publication not found: live updates not set up';
    return;
  end if;
  foreach t in array array['chargers', 'connectors', 'sessions', 'bookings', 'notifications', 'access_requests', 'charger_commands'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ───────────── Files (Storage) ─────────────
-- site-photos: public pictures of a site, uploaded by WayTara staff.
-- report-files: pictures a driver adds to a report; only the driver, the site's owner/manager and staff see them.
-- receipts: PDFs made by the app's server; only the driver sees theirs (path: <user id>/<receipt>.pdf).

do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then
    raise notice 'storage schema not found: buckets not made';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
    ('site-photos', 'site-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
    ('report-files', 'report-files', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
    ('receipts', 'receipts', false, 1048576, array['application/pdf'])
  on conflict (id) do nothing;

  execute $p$create policy "site photos: staff upload" on storage.objects for insert to authenticated
            with check (bucket_id = 'site-photos' and private.is_staff())$p$;
  execute $p$create policy "site photos: staff change" on storage.objects for update to authenticated
            using (bucket_id = 'site-photos' and private.is_staff())$p$;
  execute $p$create policy "site photos: staff delete" on storage.objects for delete to authenticated
            using (bucket_id = 'site-photos' and private.is_staff())$p$;

  -- report files: <user id>/<report id>/<file>
  execute $p$create policy "report files: own upload" on storage.objects for insert to authenticated
            with check (bucket_id = 'report-files' and (storage.foldername(name))[1] = auth.uid()::text
                        and exists (select 1 from public.reports r where r.id::text = (storage.foldername(name))[2] and r.user_id = auth.uid()))$p$;
  execute $p$create policy "report files: read" on storage.objects for select to authenticated
            using (bucket_id = 'report-files' and exists (select 1 from public.reports r where r.id::text = (storage.foldername(name))[2]))$p$;

  execute $p$create policy "receipts: own" on storage.objects for select to authenticated
            using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
end $$;
