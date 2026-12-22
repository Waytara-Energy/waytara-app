-- Notes from the legal advisor on the app's legal texts (charge.waytaraenergy.com/legal/...?review=<key>).
-- Each section of each text has one note, and each text one overall note (section '_overall'). Nobody reads or writes the table directly:
-- only the two functions below, and only with a review key whose SHA-256 is in private.legal_review_keys. The key itself is never stored
-- and is not in this repository; it is added on the server and given to the advisor as part of the link. WayTara staff can read the notes, too.

create table private.legal_review_keys (
  hash text primary key check (hash ~ '^[0-9a-f]{64}$'),
  -- who the link was given to, for our own record
  name text not null,
  created_at timestamptz not null default now()
);

create table public.legal_notes (
  doc text not null check (doc in ('terms', 'refunds', 'privacy', 'owners')),
  section text not null check (char_length(section) between 1 and 120),
  note text not null default '' check (char_length(note) <= 8000),
  updated_by text,
  updated_at timestamptz not null default now(),
  primary key (doc, section)
);
comment on table public.legal_notes is 'The legal advisor''s notes per section of the legal texts. Only through legal_notes_read / legal_note_save.';
alter table public.legal_notes enable row level security;
-- no row rules on purpose: the table is reached only through the functions below
revoke all on public.legal_notes from anon, authenticated;

create function private.legal_key_name(p_key text) returns text
language sql stable security definer set search_path = '' as $$
  select k.name from private.legal_review_keys k where k.hash = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex')
$$;
revoke all on function private.legal_key_name(text) from public;

create function public.legal_notes_read(p_key text)
returns table (doc text, section text, note text, updated_by text, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.legal_key_name(p_key) is null and not private.is_staff() then
    raise exception 'This review link is not valid.' using errcode = '42501';
  end if;
  return query select n.doc, n.section, n.note, n.updated_by, n.updated_at from public.legal_notes n order by n.doc, n.section;
end
$$;

create function public.legal_note_save(p_key text, p_doc text, p_section text, p_note text)
returns timestamptz
language plpgsql volatile security definer set search_path = '' as $$
declare
  who text := private.legal_key_name(p_key);
  at timestamptz;
begin
  if who is null then
    raise exception 'This review link is not valid.' using errcode = '42501';
  end if;
  insert into public.legal_notes as n (doc, section, note, updated_by, updated_at)
  values (p_doc, p_section, coalesce(p_note, ''), who, now())
  on conflict (doc, section) do update set note = excluded.note, updated_by = excluded.updated_by, updated_at = now()
  returning n.updated_at into at;
  return at;
end
$$;

revoke all on function public.legal_notes_read(text) from public;
revoke all on function public.legal_note_save(text, text, text, text) from public;
grant execute on function public.legal_notes_read(text) to anon, authenticated;
grant execute on function public.legal_note_save(text, text, text, text) to anon, authenticated;
