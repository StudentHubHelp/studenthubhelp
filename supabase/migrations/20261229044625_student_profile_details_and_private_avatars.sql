-- StudentHubHelp: isolated student profile details and private avatar storage.
-- Existing shared profiles records remain intact; student-only optional fields
-- live in a dedicated table to avoid changing Owner/Admin profile semantics.

create unique index if not exists profiles_student_id_unique_idx
  on public.profiles (student_id)
  where student_id is not null;

create or replace function private.prevent_student_id_self_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) = old.id
     and lower(coalesce(old.role, '')) = 'student'
     and new.student_id is distinct from old.student_id then
    raise exception 'Student ID is permanent and cannot be changed from the student profile.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_prevent_student_id_self_change on public.profiles;
create trigger profiles_prevent_student_id_self_change
before update of student_id on public.profiles
for each row execute function private.prevent_student_id_self_change();

revoke all privileges on table public.profiles from anon;

create table if not exists public.student_profile_details (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  gender text,
  date_of_birth date,
  current_city text,
  current_state text,
  college_institute text,
  course text,
  education_level text,
  current_year text,
  coaching_institute text,
  study_stream text,
  preferred_study_city text,
  preferred_area text,
  accommodation_preference text,
  hostel_pg_preference text,
  food_preference text,
  study_space_preference text,
  avatar_path text,
  bio text,
  interests text[] not null default '{}'::text[],
  preferred_study_environment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint student_profile_details_dob_not_future
    check (date_of_birth is null or date_of_birth <= current_date)
);

create index if not exists student_profile_details_preferred_city_idx
  on public.student_profile_details (preferred_study_city)
  where preferred_study_city is not null;

alter table public.student_profile_details enable row level security;

drop policy if exists student_profile_details_select_own on public.student_profile_details;
create policy student_profile_details_select_own
  on public.student_profile_details
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role, '')) = 'student'
    )
  );

drop policy if exists student_profile_details_insert_own on public.student_profile_details;
create policy student_profile_details_insert_own
  on public.student_profile_details
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role, '')) = 'student'
    )
  );

drop policy if exists student_profile_details_update_own on public.student_profile_details;
create policy student_profile_details_update_own
  on public.student_profile_details
  for update to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role, '')) = 'student'
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role, '')) = 'student'
    )
  );

grant select, insert, update on table public.student_profile_details to authenticated;
grant all privileges on table public.student_profile_details to service_role;
revoke all privileges on table public.student_profile_details from anon;

create or replace function public.set_student_profile_details_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists student_profile_details_set_updated_at on public.student_profile_details;
create trigger student_profile_details_set_updated_at
before update on public.student_profile_details
for each row execute function public.set_student_profile_details_updated_at();

revoke all on function public.set_student_profile_details_updated_at() from public, anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'student-avatars',
  'student-avatars',
  false,
  3145728,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set name = excluded.name,
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists student_avatars_read_own on storage.objects;
create policy student_avatars_read_own
  on storage.objects
  for select to authenticated
  using (
    bucket_id = 'student-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists student_avatars_upload_own on storage.objects;
create policy student_avatars_upload_own
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'student-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists student_avatars_update_own on storage.objects;
create policy student_avatars_update_own
  on storage.objects
  for update to authenticated
  using (
    bucket_id = 'student-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'student-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists student_avatars_delete_own on storage.objects;
create policy student_avatars_delete_own
  on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'student-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
