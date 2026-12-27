-- Enforce one active Student/Owner Auth session across all authenticated database access.
-- Supabase Auth's auth.sessions table is the source of truth. A newly signed-in
-- Student/Owner invalidates all other sessions; restrictive RLS checks reject
-- already-issued JWTs as soon as their session row is removed.

create or replace function private.is_current_student_owner_session()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid;
  v_role text;
  v_status text;
  v_session_id text;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    return false;
  end if;

  select lower(coalesce(p.role, '')), lower(coalesce(p.status, 'active'))
    into v_role, v_status
  from public.profiles p
  where p.id = v_user_id;

  -- Allow profile bootstrap and roles outside the Student/Owner dashboard scope.
  if not found or v_role is null or v_role not in ('student', 'owner') then
    return true;
  end if;

  if v_status <> 'active' then
    return false;
  end if;

  v_session_id := auth.jwt() ->> 'session_id';
  if v_session_id is null or v_session_id = '' then
    return false;
  end if;

  return exists (
    select 1
    from auth.sessions s
    where s.id::text = v_session_id
      and s.user_id = v_user_id
  );
end;
$function$;

revoke all on function private.is_current_student_owner_session() from public, anon;
grant execute on function private.is_current_student_owner_session() to authenticated;

create or replace function private.is_active_owner()
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role, '')) = 'owner'
        and lower(coalesce(p.status, 'active')) = 'active'
    )
    and private.is_current_student_owner_session();
$function$;

create or replace function public.validate_dashboard_session()
returns boolean
language sql
stable
security invoker
set search_path to ''
as $function$
  select private.is_current_student_owner_session();
$function$;

revoke all on function public.validate_dashboard_session() from public, anon;
grant execute on function public.validate_dashboard_session() to authenticated;

do $policy$
declare
  t record;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and c.relrowsecurity
  loop
    execute format(
      'drop policy if exists sh_single_session_guard on public.%I',
      t.relname
    );
    execute format(
      'create policy sh_single_session_guard on public.%I as restrictive for all to authenticated using ((select private.is_current_student_owner_session())) with check ((select private.is_current_student_owner_session()))',
      t.relname
    );
  end loop;
end;
$policy$;

-- Claim proof files are private and uploaded directly from the Owner dashboard.
-- Apply the same revoked-session check only to that bucket; other Storage flows
-- (including Admin media) retain their existing authorization policies.
drop policy if exists sh_claim_proof_single_session_guard on storage.objects;
create policy sh_claim_proof_single_session_guard
on storage.objects
as restrictive
for all
to authenticated
using (
  bucket_id <> 'claim-ownership-proofs'
  or (select private.is_current_student_owner_session())
)
with check (
  bucket_id <> 'claim-ownership-proofs'
  or (select private.is_current_student_owner_session())
);
