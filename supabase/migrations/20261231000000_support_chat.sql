-- WayTara Charge: the support chat. A message can carry photos or PDFs (in the private report-files store, under
-- <driver>/<report>/), a message can be only a photo, and when the driver ends a chat they can rate it (or skip).
-- Nothing else changes: the same people write on the same reports.

alter table public.report_messages add column if not exists files text[] not null default '{}';
alter table public.report_messages drop constraint if exists report_messages_text_check;
alter table public.report_messages add constraint report_messages_text_check
  check (char_length(text) <= 2000 and (char_length(text) >= 1 or cardinality(files) > 0));
alter table public.report_messages drop constraint if exists report_messages_files_check;
alter table public.report_messages add constraint report_messages_files_check check (cardinality(files) <= 5);

alter table public.reports
  add column if not exists rating smallint check (rating between 1 and 5),
  add column if not exists rating_text text check (char_length(rating_text) <= 1000),
  add column if not exists rated_at timestamptz;

-- photos from the phone (HEIC on iPhones) and PDFs, up to 10 MB
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    update storage.buckets set file_size_limit = 10485760,
           allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']
     where id = 'report-files';
  end if;
end $$;

-- A message on a report, now with files. The files must be in the writer's own folder for this report.
drop function if exists public.report_reply(uuid, text, boolean);
drop function if exists private.report_reply(uuid, text, boolean);
create or replace function private.report_reply(p_report uuid, p_text text, p_close boolean default false, p_files text[] default '{}')
returns void language plpgsql security definer set search_path = '' as $$
declare r record; side text; t text := trim(coalesce(p_text, '')); f text[] := coalesce(p_files, '{}');
begin
  select * into r from public.reports where id = p_report;
  if r is null then perform private.fail('No such report.'); end if;
  side := case when private.is_staff() then 'waytara'
               when r.user_id = auth.uid() then 'driver'
               when private.can(private.site_of_charger(r.charger_id), 'price') then 'site' end;
  if side is null then perform private.fail('Not one of yours.'); end if;
  if r.status = 'closed' and not p_close and side = 'driver' then perform private.fail('This chat is closed. Start a new one in Support.'); end if;
  if cardinality(f) > 5 then perform private.fail('Send at most 5 files at a time.'); end if;
  if exists (select 1 from unnest(f) x where x not like auth.uid()::text || '/' || p_report::text || '/%') then
    perform private.fail('That file is not part of this chat.');
  end if;
  if t = '' and cardinality(f) = 0 then perform private.fail('Write a message first.'); end if;
  insert into public.report_messages (report_id, author, side, text, files) values (p_report, auth.uid(), side, t, f);
  update public.reports set
    status = case when p_close then 'closed'::public.report_status when side = 'driver' then 'open' else 'answered' end,
    seen = side = 'driver', closed_at = case when p_close then now() end
  where id = p_report;
  if side <> 'driver' then
    perform private.notify(r.user_id, 'report_answer', 'WayTara support answered ' || r.no,
                           left(coalesce(nullif(t, ''), 'Sent you a file'), 120), jsonb_build_object('report', p_report));
  end if;
end $$;
create or replace function public.report_reply(p_report uuid, p_text text, p_close boolean default false, p_files text[] default '{}')
returns void language sql volatile set search_path = '' as $$
  select private.report_reply(p_report => p_report, p_text => p_text, p_close => p_close, p_files => p_files) $$;

-- How the driver found the help, once the chat is closed: 1 to 5 stars and a few words.
create or replace function private.rate_report(p_report uuid, p_stars integer, p_text text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_stars not between 1 and 5 then perform private.fail('Choose 1 to 5 stars.'); end if;
  update public.reports set rating = p_stars, rating_text = nullif(left(trim(coalesce(p_text, '')), 1000), ''), rated_at = now()
   where id = p_report and user_id = auth.uid() and status = 'closed';
  if not found then perform private.fail('Rate a chat of yours after it is closed.'); end if;
end $$;
create or replace function public.rate_report(p_report uuid, p_stars integer, p_text text default null) returns void
language sql volatile set search_path = '' as $$ select private.rate_report(p_report => p_report, p_stars => p_stars, p_text => p_text) $$;

revoke all on function private.report_reply(uuid, text, boolean, text[]), private.rate_report(uuid, integer, text) from public, anon;
grant execute on function private.report_reply(uuid, text, boolean, text[]), private.rate_report(uuid, integer, text) to authenticated;
revoke all on function public.report_reply(uuid, text, boolean, text[]), public.rate_report(uuid, integer, text) from public, anon;
grant execute on function public.report_reply(uuid, text, boolean, text[]), public.rate_report(uuid, integer, text) to authenticated;
