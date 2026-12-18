-- WayTara Charge: the Supabase advisor's points, fixed. Nobody gets to see or do anything new; the same checks run, from a place the API
-- cannot reach on its own.
--
-- 1. Views: the management views ran as their owner, with their checks inside. Their query now lives in a private function (same checks),
--    and the view in public runs as the person asking (security_invoker).
-- 2. Actions: every checked function people call moves to the private schema, and public keeps a plain wrapper of the same name and
--    arguments that runs as the caller. The API, the app and the tests call the same names as before. The few that visitors (not signed in)
--    may call go to their own schema, visitor, so visitors never need the private schema.
-- 3. Row rules ask "who is signed in?" once per query, not once per row: auth.uid() becomes (select auth.uid()).
-- 4. Every foreign key gets an index, for deletes and joins.
-- Each part looks at what is there, so running it twice changes nothing.

-- ───────────── 1. Views ─────────────
do $$
declare v record; cols text; q text; fn text; ro boolean; rs boolean;
begin
  perform set_config('search_path', '', true); -- pg_get_viewdef then writes every name in full
  for v in
    select c.oid, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'v' and not ('security_invoker=true' = any (coalesce(c.reloptions, '{}')))
  loop
    select string_agg(format('%I %s', a.attname, format_type(a.atttypid, a.atttypmod)), ', ' order by a.attnum) into cols
      from pg_attribute a where a.attrelid = v.oid and a.attnum > 0 and not a.attisdropped;
    q := rtrim(pg_get_viewdef(v.oid), E'; \n');
    fn := 'view_' || v.relname;
    ro := has_table_privilege('authenticated', v.oid, 'select');
    rs := has_table_privilege('service_role', v.oid, 'select');
    execute format('create or replace function private.%I() returns table (%s) language sql stable security definer set search_path = '''' as $f$%s$f$', fn, cols, q);
    execute format('revoke all on function private.%I() from public, anon', fn);
    execute format('grant execute on function private.%I() to authenticated, service_role', fn);
    execute format('drop view public.%I', v.relname);
    execute format('create view public.%I with (security_invoker = true, security_barrier = true) as select * from private.%I()', v.relname, fn);
    execute format('revoke all on public.%I from public, anon, authenticated', v.relname);
    if ro then execute format('grant select on public.%I to authenticated', v.relname); end if;
    if rs then execute format('grant select on public.%I to service_role', v.relname); end if;
  end loop;
end $$;

-- ───────────── 2. Actions ─────────────
create schema if not exists visitor;
revoke all on schema visitor from public;
grant usage on schema visitor to anon, authenticated, service_role;

do $$
declare f record; call text; body text; vol text; who text; home text;
begin
  for f in
    select p.oid, p.proname, pg_get_function_arguments(p.oid) args, pg_get_function_identity_arguments(p.oid) ident,
           pg_get_function_result(p.oid) res, p.proretset, p.prorettype, p.provolatile, p.proargnames, p.proargmodes, p.pronargs,
           has_function_privilege('anon', p.oid, 'execute') a, has_function_privilege('authenticated', p.oid, 'execute') u,
           has_function_privilege('service_role', p.oid, 'execute') s
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef
       and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
  loop
    -- the input arguments by name, in order (no modes: all are input)
    select coalesce(string_agg(format('%1$I => %1$I', nm), ', ' order by i), '') into call
      from unnest(f.proargnames, coalesce(f.proargmodes, array_fill('i'::"char", array[coalesce(array_length(f.proargnames, 1), 0)])))
           with ordinality as x(nm, md, i)
     where md in ('i', 'b', 'v');
    home := case when f.a then 'visitor' else 'private' end;
    body := case when f.proretset or f.res like 'TABLE(%' then format('select * from %I.%I(%s)', home, f.proname, call)
                 else format('select %I.%I(%s)', home, f.proname, call) end;
    vol := case f.provolatile when 'i' then 'immutable' when 's' then 'stable' else 'volatile' end;
    execute format('alter function public.%I(%s) set schema %I', f.proname, f.ident, home);
    execute format('create function public.%I(%s) returns %s language sql %s security invoker set search_path = '''' as $w$%s$w$',
                   f.proname, f.args, f.res, vol, body);
    execute format('revoke all on function public.%I(%s) from public, anon, authenticated', f.proname, f.ident);
    who := concat_ws(', ', case when f.a then 'anon' end, case when f.u then 'authenticated' end, case when f.s then 'service_role' end);
    if who <> '' then execute format('grant execute on function public.%I(%s) to %s', f.proname, f.ident, who); end if;
  end loop;
end $$;

-- ───────────── 3. Row rules: who is signed in, once per query ─────────────
do $$
declare p record; q text; c text; sql text;
begin
  for p in select * from pg_policies where schemaname = 'public' and (qual ~ 'auth\.uid\(\)' or with_check ~ 'auth\.uid\(\)') loop
    q := regexp_replace(p.qual, '(?<!SELECT )auth\.uid\(\)', '(select auth.uid())', 'g');
    c := regexp_replace(p.with_check, '(?<!SELECT )auth\.uid\(\)', '(select auth.uid())', 'g');
    if q is not distinct from p.qual and c is not distinct from p.with_check then continue; end if;
    sql := format('alter policy %I on public.%I', p.policyname, p.tablename);
    if q is not null then sql := sql || format(' using (%s)', q); end if;
    if c is not null then sql := sql || format(' with check (%s)', c); end if;
    execute sql;
  end loop;
end $$;

-- ───────────── 4. An index for every foreign key ─────────────
do $$
declare k record; cols text; nm text;
begin
  for k in
    select c.conrelid, t.relname, c.conkey from pg_constraint c join pg_class t on t.oid = c.conrelid join pg_namespace n on n.oid = t.relnamespace
     where c.contype = 'f' and n.nspname in ('public', 'private')
       and not exists (select 1 from pg_index i where i.indrelid = c.conrelid
                         and (string_to_array(i.indkey::text, ' ')::int2[])[1:array_length(c.conkey, 1)] = c.conkey)
  loop
    select string_agg(quote_ident(a.attname), ', ' order by x.i), string_agg(a.attname, '_' order by x.i) into cols, nm
      from unnest(k.conkey) with ordinality x(n, i) join pg_attribute a on a.attrelid = k.conrelid and a.attnum = x.n;
    execute format('create index if not exists %I on %s (%s)', left(k.relname || '_' || nm || '_fk', 63), k.conrelid::regclass, cols);
  end loop;
end $$;
