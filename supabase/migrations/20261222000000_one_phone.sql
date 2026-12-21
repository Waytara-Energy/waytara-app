-- One phone at a time. Right after someone signs in on a phone, the app calls claim_phone: the sign-in of the phone they used before is
-- ended on the server (its session goes, and its refresh token with it), so that phone is signed out the next time it opens or asks the
-- server. Sign-ins on the website are not counted and are left alone.
create table if not exists private.phone_sign_ins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  session_id uuid not null,
  phone_name text not null default '',
  signed_in_at timestamptz not null default now()
);
revoke all on private.phone_sign_ins from public, anon, authenticated;

create or replace function private.claim_phone(p_name text default '') returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  s uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  was uuid;
begin
  if u is null or s is null then perform private.fail('Sign in first.'); end if;
  select session_id into was from private.phone_sign_ins where user_id = u for update;
  if was is not null and was <> s then delete from auth.sessions where id = was and user_id = u; end if;
  insert into private.phone_sign_ins (user_id, session_id, phone_name) values (u, s, left(coalesce(p_name, ''), 80))
  on conflict (user_id) do update set session_id = excluded.session_id, phone_name = excluded.phone_name, signed_in_at = now();
end $$;
revoke all on function private.claim_phone(text) from public, anon;
grant execute on function private.claim_phone(text) to authenticated, service_role;

create or replace function public.claim_phone(p_name text default '') returns void
language sql volatile security invoker set search_path = '' as $$ select private.claim_phone(p_name) $$;
revoke all on function public.claim_phone(text) from public, anon;
grant execute on function public.claim_phone(text) to authenticated, service_role;
