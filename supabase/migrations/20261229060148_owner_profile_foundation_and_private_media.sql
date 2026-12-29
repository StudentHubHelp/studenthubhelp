create sequence if not exists public.owner_code_seq start with 1 increment by 1;

alter table public.profiles
  add column if not exists owner_code text;

with ranked as (
  select id, row_number() over (order by created_at nulls first, id) as rn
  from public.profiles
  where lower(coalesce(role,'')) = 'owner'
    and owner_code is null
)
update public.profiles p
set owner_code = 'OWN' || lpad(r.rn::text, 6, '0')
from ranked r
where p.id = r.id;

select setval(
  'public.owner_code_seq',
  greatest((select count(*) from public.profiles where lower(coalesce(role,''))='owner'), 1),
  (select count(*) > 0 from public.profiles where lower(coalesce(role,''))='owner')
);

alter table public.profiles
  drop constraint if exists profiles_owner_code_format_check;
alter table public.profiles
  add constraint profiles_owner_code_format_check
  check (owner_code is null or owner_code ~ '^OWN[0-9]{6,}$');
create unique index if not exists profiles_owner_code_unique
  on public.profiles(owner_code)
  where owner_code is not null;

create or replace function private.assign_owner_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.owner_code is distinct from old.owner_code then
      new.owner_code := old.owner_code;
    end if;
  end if;

  if lower(coalesce(new.role,'')) = 'owner' and new.owner_code is null then
    new.owner_code := 'OWN' || lpad(nextval('public.owner_code_seq')::text, 6, '0');
  end if;

  return new;
end;
$$;

revoke all on function private.assign_owner_code() from public, anon, authenticated;
drop trigger if exists profiles_assign_owner_code on public.profiles;
create trigger profiles_assign_owner_code
before insert or update of role, owner_code on public.profiles
for each row execute function private.assign_owner_code();

create table if not exists public.owner_profile_details (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  date_of_birth date,
  gender text,
  bio text,
  business_name text,
  business_type text,
  business_categories text[] not null default '{}',
  business_description text,
  established_year smallint,
  website text,
  alternate_phone text,
  alternate_email text,
  whatsapp_number text,
  preferred_contact_method text not null default 'phone',
  address_line1 text,
  address_line2 text,
  city text,
  state text,
  pincode text,
  country text not null default 'India',
  profile_photo_path text,
  business_logo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint owner_profile_dob_check check (date_of_birth is null or date_of_birth <= current_date),
  constraint owner_profile_established_year_check check (established_year is null or established_year between 1800 and 2200),
  constraint owner_profile_contact_method_check check (preferred_contact_method in ('phone','email','whatsapp'))
);

alter table public.owner_profile_details enable row level security;

drop policy if exists owner_profile_details_select_own on public.owner_profile_details;
create policy owner_profile_details_select_own
on public.owner_profile_details for select to authenticated
using (owner_id = (select auth.uid()) and private.is_active_owner());

drop policy if exists owner_profile_details_insert_own on public.owner_profile_details;
create policy owner_profile_details_insert_own
on public.owner_profile_details for insert to authenticated
with check (owner_id = (select auth.uid()) and private.is_active_owner());

drop policy if exists owner_profile_details_update_own on public.owner_profile_details;
create policy owner_profile_details_update_own
on public.owner_profile_details for update to authenticated
using (owner_id = (select auth.uid()) and private.is_active_owner())
with check (owner_id = (select auth.uid()) and private.is_active_owner());

drop policy if exists owner_profile_details_admin_read on public.owner_profile_details;
create policy owner_profile_details_admin_read
on public.owner_profile_details for select to authenticated
using (is_admin() or is_director_admin());

drop policy if exists owner_profile_details_admin_update on public.owner_profile_details;
create policy owner_profile_details_admin_update
on public.owner_profile_details for update to authenticated
using (is_admin() or is_director_admin())
with check (is_admin() or is_director_admin());

create or replace function private.touch_owner_profile_details()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.touch_owner_profile_details() from public, anon, authenticated;
drop trigger if exists owner_profile_details_touch_updated_at on public.owner_profile_details;
create trigger owner_profile_details_touch_updated_at
before update on public.owner_profile_details
for each row execute function private.touch_owner_profile_details();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('owner-profile-media', 'owner-profile-media', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists owner_profile_media_read_own on storage.objects;
create policy owner_profile_media_read_own
on storage.objects for select to authenticated
using (
  bucket_id = 'owner-profile-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and private.is_active_owner()
);

drop policy if exists owner_profile_media_upload_own on storage.objects;
create policy owner_profile_media_upload_own
on storage.objects for insert to authenticated
with check (
  bucket_id = 'owner-profile-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and private.is_active_owner()
  and (storage.foldername(name))[2] in ('profile','business')
);

drop policy if exists owner_profile_media_update_own on storage.objects;
create policy owner_profile_media_update_own
on storage.objects for update to authenticated
using (
  bucket_id = 'owner-profile-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and private.is_active_owner()
  and (storage.foldername(name))[2] in ('profile','business')
)
with check (
  bucket_id = 'owner-profile-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and private.is_active_owner()
  and (storage.foldername(name))[2] in ('profile','business')
);

drop policy if exists owner_profile_media_delete_own on storage.objects;
create policy owner_profile_media_delete_own
on storage.objects for delete to authenticated
using (
  bucket_id = 'owner-profile-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and private.is_active_owner()
  and (storage.foldername(name))[2] in ('profile','business')
);

drop policy if exists owner_profile_media_admin_read on storage.objects;
create policy owner_profile_media_admin_read
on storage.objects for select to authenticated
using (bucket_id = 'owner-profile-media' and (is_admin() or is_director_admin()));