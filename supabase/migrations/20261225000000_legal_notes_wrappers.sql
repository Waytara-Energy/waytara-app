-- The two functions of the legal advisor's notes, the way all others are (see …1100_advisor.sql): the checked function lives in the schema
-- visitor (visitors may call it, the review key is asked inside), and public has a plain wrapper of the same name that runs as the caller.
-- The app calls the same names as before; who may call them does not change.

alter function public.legal_notes_read(text) set schema visitor;
alter function public.legal_note_save(text, text, text, text) set schema visitor;

create function public.legal_notes_read(p_key text)
returns table (doc text, section text, note text, updated_by text, updated_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from visitor.legal_notes_read(p_key) $$;

create function public.legal_note_save(p_key text, p_doc text, p_section text, p_note text)
returns timestamptz
language sql volatile security invoker set search_path = '' as $$ select visitor.legal_note_save(p_key, p_doc, p_section, p_note) $$;

revoke all on function public.legal_notes_read(text) from public;
revoke all on function public.legal_note_save(text, text, text, text) from public;
grant execute on function public.legal_notes_read(text) to anon, authenticated;
grant execute on function public.legal_note_save(text, text, text, text) to anon, authenticated;
