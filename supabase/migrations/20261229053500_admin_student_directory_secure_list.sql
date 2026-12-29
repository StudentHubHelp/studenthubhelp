create or replace function public.admin_list_student_directory()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_students jsonb;
begin
  if auth.uid() is null
     or not (public.is_director_admin() or public.is_admin()) then
    raise exception 'Not authorized to view the student directory.'
      using errcode = '42501';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'full_name', p.full_name,
        'email', p.email,
        'phone', p.phone,
        'address', p.address,
        'role', p.role,
        'status', p.status,
        'student_id', p.student_id,
        'student_code', p.student_code,
        'created_at', p.created_at,
        'updated_at', p.updated_at,
        'details', case when d.user_id is null then '{}'::jsonb else to_jsonb(d) end
      )
      order by p.created_at desc nulls last
    ),
    '[]'::jsonb
  )
  into v_students
  from public.profiles p
  left join public.student_profile_details d on d.user_id = p.id
  where lower(coalesce(p.role, '')) = 'student';

  return v_students;
end;
$function$;

revoke all on function public.admin_list_student_directory() from public, anon;
grant execute on function public.admin_list_student_directory() to authenticated;