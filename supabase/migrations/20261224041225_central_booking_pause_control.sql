-- Central booking pause control.
-- Reuses the existing public.system_settings.booking_enabled row.
-- Public clients can read only the booking flag through a security-invoker view.

drop policy if exists booking_availability_public_read on public.system_settings;
create policy booking_availability_public_read
on public.system_settings
for select
to anon, authenticated
using (key = 'booking_enabled');

create or replace view public.booking_availability
with (security_invoker = true)
as
select value as booking_enabled
from public.system_settings
where key = 'booking_enabled';

revoke all on table public.booking_availability from public;
grant select on table public.booking_availability to anon, authenticated;

-- Enforce the pause inside Postgres so direct REST/Supabase inserts cannot bypass the UI.
create or replace function private.reject_new_booking_when_paused()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_enabled text;
begin
  select s.value
    into v_enabled
  from public.system_settings s
  where s.key = 'booking_enabled';

  if lower(coalesce(v_enabled, 'false')) not in ('true', '1', 'yes', 'on') then
    raise exception 'Bookings are temporarily unavailable. Please contact StudentHubHelp.'
      using errcode = 'P0001';
  end if;

  return new;
end;
$function$;

revoke all on function private.reject_new_booking_when_paused() from public, anon, authenticated;

drop trigger if exists trg_booking_pause_guard on public.student_bookings;
create trigger trg_booking_pause_guard
before insert on public.student_bookings
for each row
execute function private.reject_new_booking_when_paused();
