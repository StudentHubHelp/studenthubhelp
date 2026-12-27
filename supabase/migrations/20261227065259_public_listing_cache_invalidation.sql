-- Versioned public listing cache invalidation.
-- Applied in production as migration 20261227065259; tracked here to keep
-- the repository migration history aligned with the live Supabase project.

create schema if not exists private;

create table if not exists private.public_listing_cache_versions (
  category text primary key check (category in ('hostel', 'tiffin', 'library', 'cafe', 'bookstore')),
  version bigint not null default 1 check (version > 0),
  updated_at timestamp with time zone not null default now()
);

alter table private.public_listing_cache_versions enable row level security;

revoke all on table private.public_listing_cache_versions
  from public, anon, authenticated, service_role;

insert into private.public_listing_cache_versions (category, version)
values
  ('hostel', 1),
  ('tiffin', 1),
  ('library', 1),
  ('cafe', 1),
  ('bookstore', 1)
on conflict (category) do nothing;

create or replace function private.bump_public_listing_cache_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  cache_category text;
begin
  cache_category := case tg_table_name
    when 'hostels' then 'hostel'
    when 'tiffins' then 'tiffin'
    when 'libraries' then 'library'
    when 'cafes' then 'cafe'
    when 'bookstores' then 'bookstore'
    else null
  end;

  if cache_category is null then
    raise exception 'Unsupported public listing cache table: %', tg_table_name;
  end if;

  insert into private.public_listing_cache_versions as current_version
    (category, version, updated_at)
  values (cache_category, 1, now())
  on conflict (category) do update
    set version = current_version.version + 1,
        updated_at = now();

  return null;
end;
$function$;

revoke all on function private.bump_public_listing_cache_version()
  from public, anon, authenticated, service_role;

drop trigger if exists trg_bump_public_listing_cache_version on public.hostels;
create trigger trg_bump_public_listing_cache_version
  after insert or update or delete on public.hostels
  for each statement execute function private.bump_public_listing_cache_version();

drop trigger if exists trg_bump_public_listing_cache_version on public.tiffins;
create trigger trg_bump_public_listing_cache_version
  after insert or update or delete on public.tiffins
  for each statement execute function private.bump_public_listing_cache_version();

drop trigger if exists trg_bump_public_listing_cache_version on public.libraries;
create trigger trg_bump_public_listing_cache_version
  after insert or update or delete on public.libraries
  for each statement execute function private.bump_public_listing_cache_version();

drop trigger if exists trg_bump_public_listing_cache_version on public.cafes;
create trigger trg_bump_public_listing_cache_version
  after insert or update or delete on public.cafes
  for each statement execute function private.bump_public_listing_cache_version();

drop trigger if exists trg_bump_public_listing_cache_version on public.bookstores;
create trigger trg_bump_public_listing_cache_version
  after insert or update or delete on public.bookstores
  for each statement execute function private.bump_public_listing_cache_version();

create or replace function public.get_public_listing_cache_versions()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(jsonb_object_agg(category, version), '{}'::jsonb)
  from private.public_listing_cache_versions;
$function$;

revoke all on function public.get_public_listing_cache_versions() from public;
grant execute on function public.get_public_listing_cache_versions()
  to anon, authenticated, service_role;
