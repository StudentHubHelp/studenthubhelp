-- Phase 3: account-scoped Student saved properties and comparison lists.

create table public.student_saved_properties (
  user_id uuid not null references auth.users(id) on delete cascade,
  property_table text not null check (property_table = any (array['hostels','tiffins','cafes','libraries','bookstores']::text[])),
  property_id text not null check (length(btrim(property_id)) > 0),
  created_at timestamptz not null default now(),
  primary key (user_id, property_table, property_id)
);

create index student_saved_properties_user_created_idx
  on public.student_saved_properties (user_id, created_at desc);

create table public.student_property_comparisons (
  user_id uuid not null references auth.users(id) on delete cascade,
  property_table text not null check (property_table = any (array['hostels','tiffins','cafes','libraries','bookstores']::text[])),
  property_id text not null check (length(btrim(property_id)) > 0),
  created_at timestamptz not null default now(),
  primary key (user_id, property_table, property_id)
);

create index student_property_comparisons_user_created_idx
  on public.student_property_comparisons (user_id, created_at desc);

alter table public.student_saved_properties enable row level security;
alter table public.student_property_comparisons enable row level security;

revoke all privileges on table public.student_saved_properties from anon, authenticated;
revoke all privileges on table public.student_property_comparisons from anon, authenticated;
grant select, insert, delete on table public.student_saved_properties to authenticated;
grant select, insert, delete on table public.student_property_comparisons to authenticated;

create policy student_saved_properties_select_own
  on public.student_saved_properties for select to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role,'')) = 'student'
        and lower(coalesce(p.status,'active')) = 'active'
    )
  );

create policy student_saved_properties_insert_own
  on public.student_saved_properties for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role,'')) = 'student'
        and lower(coalesce(p.status,'active')) = 'active'
    )
  );

create policy student_saved_properties_delete_own
  on public.student_saved_properties for delete to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role,'')) = 'student'
        and lower(coalesce(p.status,'active')) = 'active'
    )
  );

create policy student_property_comparisons_select_own
  on public.student_property_comparisons for select to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role,'')) = 'student'
        and lower(coalesce(p.status,'active')) = 'active'
    )
  );

create policy student_property_comparisons_insert_own
  on public.student_property_comparisons for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role,'')) = 'student'
        and lower(coalesce(p.status,'active')) = 'active'
    )
  );

create policy student_property_comparisons_delete_own
  on public.student_property_comparisons for delete to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role,'')) = 'student'
        and lower(coalesce(p.status,'active')) = 'active'
    )
  );

-- The trigger serializes inserts per student, then counts committed comparison
-- rows. This enforces the three-item limit even when multiple tabs race.
create or replace function private.enforce_student_compare_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_count integer;
begin
  if new.user_id is distinct from auth.uid() then
    raise exception 'Students may only manage their own comparison list'
      using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.user_id::text, 0)
  );

  select count(*) into existing_count
  from public.student_property_comparisons
  where user_id = new.user_id;

  if existing_count >= 3 then
    raise exception 'You can compare up to 3 properties'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function private.enforce_student_compare_limit() from public, anon, authenticated;

create trigger enforce_student_compare_limit_before_insert
  before insert on public.student_property_comparisons
  for each row execute function private.enforce_student_compare_limit();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'student_saved_properties'
    ) then
      alter publication supabase_realtime add table public.student_saved_properties;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'student_property_comparisons'
    ) then
      alter publication supabase_realtime add table public.student_property_comparisons;
    end if;
  end if;
end;
$$;
