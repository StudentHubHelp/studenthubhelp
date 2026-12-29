create or replace function private.assign_student_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  next_code_number bigint;
begin
  if tg_op = 'INSERT' then
    if lower(coalesce(new.role, '')) = 'student' then
      next_code_number := nextval('public.student_code_seq'::regclass);
      new.student_code := 'SH' || pg_catalog.lpad(
        next_code_number::text,
        greatest(6, pg_catalog.length(next_code_number::text)),
        '0'
      );
    else
      new.student_code := null;
    end if;
    return new;
  end if;

  if lower(coalesce(new.role, '')) = 'student'
     and (lower(coalesce(old.role, '')) <> 'student' or old.student_code is null) then
    next_code_number := nextval('public.student_code_seq'::regclass);
    new.student_code := 'SH' || pg_catalog.lpad(
      next_code_number::text,
      greatest(6, pg_catalog.length(next_code_number::text)),
      '0'
    );
  else
    new.student_code := old.student_code;
  end if;

  return new;
end;
$function$;

create or replace function private.prevent_student_id_self_change()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if old.student_code is not null
     and new.student_code is distinct from old.student_code then
    raise exception 'Student ID is permanent and cannot be changed.'
      using errcode = '42501';
  end if;

  if (select auth.uid()) = old.id
     and lower(coalesce(old.role, '')) = 'student'
     and new.student_id is distinct from old.student_id then
    raise exception 'Student ID is permanent and cannot be changed from the student profile.'
      using errcode = '42501';
  end if;

  return new;
end;
$function$;