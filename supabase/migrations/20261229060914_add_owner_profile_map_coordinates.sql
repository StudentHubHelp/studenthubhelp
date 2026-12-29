alter table public.owner_profile_details
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

alter table public.owner_profile_details
  drop constraint if exists owner_profile_latitude_check,
  drop constraint if exists owner_profile_longitude_check;

alter table public.owner_profile_details
  add constraint owner_profile_latitude_check
    check (latitude is null or latitude between -90 and 90),
  add constraint owner_profile_longitude_check
    check (longitude is null or longitude between -180 and 180);