-- While booking is paused, prevent students from repurposing an existing row
-- to simulate a new booking. Keep the dashboard's "Student Left" action working.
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
    if tg_op = 'INSERT' then
      raise exception 'Bookings are temporarily unavailable. Please contact StudentHubHelp.'
        using errcode = 'P0001';
    end if;

    if auth.uid() is not null and auth.uid() = old.student_id then
      if (to_jsonb(new) - array['status', 'left_date'])
           is distinct from
         (to_jsonb(old) - array['status', 'left_date'])
         or lower(coalesce(new.status, '')) <> 'completed'
         or new.left_date is null then
        raise exception 'New booking changes are paused. Existing bookings can still be marked completed.'
          using errcode = 'P0001';
      end if;
    end if;
  end if;

  return new;
end;
$function$;

revoke all on function private.reject_new_booking_when_paused() from public, anon, authenticated;

drop trigger if exists trg_booking_pause_guard on public.student_bookings;
create trigger trg_booking_pause_guard
before insert or update on public.student_bookings
for each row
execute function private.reject_new_booking_when_paused();
