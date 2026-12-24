-- The Student Dashboard's existing "Student Left" action uses completed.
-- Permit that existing status without changing any stored booking rows.
alter table public.student_bookings
  drop constraint if exists student_bookings_status_check;

alter table public.student_bookings
  add constraint student_bookings_status_check
  check (
    lower(coalesce(status, '')) = any (
      array['pending', 'active', 'rejected', 'cancelled', 'completed']::text[]
    )
  );
