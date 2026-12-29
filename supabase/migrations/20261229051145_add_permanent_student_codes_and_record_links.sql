create sequence if not exists public.student_code_seq
  as bigint start with 1 increment by 1 minvalue 1 no maxvalue cache 1;

alter table public.profiles add column if not exists student_code text;
alter table public.student_bookings add column if not exists student_code text;
alter table public.property_reports add column if not exists reporter_student_code text;

create unique index if not exists profiles_student_code_unique_idx
  on public.profiles (student_code) where student_code is not null;

alter table public.profiles drop constraint if exists profiles_student_code_format_check;
alter table public.profiles add constraint profiles_student_code_format_check
  check (student_code is null or student_code ~ '^SH[0-9]{6,}$');

with numbered_students as (
  select id, row_number() over (order by created_at asc nulls last, id asc) as seq_no
  from public.profiles
  where lower(coalesce(role, '')) = 'student' and student_code is null
)
update public.profiles p
set student_code = 'SH' || pg_catalog.lpad(numbered_students.seq_no::text, 6, '0')
from numbered_students
where p.id = numbered_students.id;

select pg_catalog.setval(
  'public.student_code_seq'::regclass,
  coalesce((select max(substring(student_code from 3)::bigint) from public.profiles where student_code ~ '^SH[0-9]{6,}$'), 1),
  exists(select 1 from public.profiles where student_code ~ '^SH[0-9]{6,}$')
);

create or replace function private.assign_student_code()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare next_code_number bigint;
begin
  if lower(coalesce(new.role, '')) = 'student' then
    if tg_op = 'INSERT' then
      next_code_number := nextval('public.student_code_seq'::regclass);
      new.student_code := 'SH' || pg_catalog.lpad(next_code_number::text, greatest(6, pg_catalog.length(next_code_number::text)), '0');
    elsif old.role is distinct from new.role or new.student_code is null then
      next_code_number := nextval('public.student_code_seq'::regclass);
      new.student_code := 'SH' || pg_catalog.lpad(next_code_number::text, greatest(6, pg_catalog.length(next_code_number::text)), '0');
    end if;
  elsif tg_op = 'INSERT' then
    new.student_code := null;
  end if;
  return new;
end;
$function$;

create or replace function private.prevent_student_id_self_change()
returns trigger language plpgsql set search_path = ''
as $function$
begin
  if (select auth.uid()) = old.id
     and lower(coalesce(old.role, '')) = 'student'
     and (new.student_id is distinct from old.student_id or new.student_code is distinct from old.student_code) then
    raise exception 'Student ID is permanent and cannot be changed from the student profile.'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

create or replace function private.sync_student_booking_code()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  select p.student_code into new.student_code
  from public.profiles p
  where p.id = new.student_id and lower(coalesce(p.role, '')) = 'student';
  return new;
end;
$function$;

create or replace function private.sync_property_report_student_code()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  select p.student_code into new.reporter_student_code
  from public.profiles p
  where p.id = new.reporter_id and lower(coalesce(p.role, '')) = 'student';
  return new;
end;
$function$;

drop trigger if exists zz_assign_student_code on public.profiles;
create trigger zz_assign_student_code before insert or update on public.profiles
for each row execute function private.assign_student_code();

drop trigger if exists zz_sync_student_booking_code on public.student_bookings;
create trigger zz_sync_student_booking_code before insert or update on public.student_bookings
for each row execute function private.sync_student_booking_code();

drop trigger if exists zz_sync_property_report_student_code on public.property_reports;
create trigger zz_sync_property_report_student_code before insert or update on public.property_reports
for each row execute function private.sync_property_report_student_code();

update public.student_bookings b set student_code = p.student_code
from public.profiles p where p.id = b.student_id and b.student_code is distinct from p.student_code;

update public.property_reports r set reporter_student_code = p.student_code
from public.profiles p where p.id = r.reporter_id and lower(coalesce(p.role, '')) = 'student'
and r.reporter_student_code is distinct from p.student_code;

revoke all on sequence public.student_code_seq from public, anon, authenticated;
revoke all on function private.assign_student_code() from public, anon, authenticated;
revoke all on function private.sync_student_booking_code() from public, anon, authenticated;
revoke all on function private.sync_property_report_student_code() from public, anon, authenticated;
