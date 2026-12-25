-- Security test 2026-12-25: two tables still carried Supabase's default write grants for anon and authenticated. Row rules already refuse every
-- write (each table has only a read policy, and all changes go through checked functions), so this changes nothing for the app; it removes the
-- second line of defence gap so a future policy mistake cannot open them.
begin;
revoke insert, update, delete, truncate, references, trigger on public.price_bands from anon, authenticated;
revoke insert, update, delete, truncate, references, trigger on public.access_asks from anon, authenticated;
revoke all on public.price_bands from anon;
revoke all on public.access_asks from anon;
grant select on public.price_bands to anon, authenticated;
commit;
