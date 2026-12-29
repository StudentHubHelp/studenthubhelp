create or replace function public.admin_get_student_360(p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_profile jsonb;
  v_auth jsonb;
  v_details jsonb;
  v_preferences jsonb;
  v_bookings jsonb;
  v_reviews jsonb;
  v_reports jsonb;
  v_saved jsonb;
  v_comparisons jsonb;
  v_activity jsonb;
begin
  if auth.uid() is null
     or not (public.is_director_admin() or public.is_admin()) then
    raise exception 'Not authorized to view student profiles.'
      using errcode = '42501';
  end if;

  select to_jsonb(p) into v_profile
  from public.profiles p
  where p.id = p_student_id
    and lower(coalesce(p.role, '')) = 'student';

  if v_profile is null then
    raise exception 'Student profile not found.'
      using errcode = 'P0002';
  end if;

  select jsonb_build_object(
    'email_confirmed_at', u.email_confirmed_at,
    'phone_confirmed_at', u.phone_confirmed_at,
    'last_sign_in_at', u.last_sign_in_at,
    'created_at', u.created_at,
    'app_provider', coalesce(u.raw_app_meta_data->>'provider', 'email')
  ) into v_auth
  from auth.users u
  where u.id = p_student_id;

  select to_jsonb(d) into v_details
  from public.student_profile_details d
  where d.user_id = p_student_id;

  select to_jsonb(sp) into v_preferences
  from public.student_preferences sp
  where sp.user_id = p_student_id;

  select coalesce(jsonb_agg(to_jsonb(b) order by b.created_at desc), '[]'::jsonb)
    into v_bookings
  from public.student_bookings b
  where b.student_id = p_student_id;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb)
    into v_reviews
  from public.reviews r
  where r.student_id = p_student_id or r.user_id = p_student_id;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb)
    into v_reports
  from public.property_reports r
  where r.reporter_id = p_student_id;

  select coalesce(jsonb_agg(to_jsonb(s) order by s.created_at desc), '[]'::jsonb)
    into v_saved
  from public.student_saved_properties s
  where s.user_id = p_student_id;

  select coalesce(jsonb_agg(to_jsonb(c) order by c.created_at desc), '[]'::jsonb)
    into v_comparisons
  from public.student_property_comparisons c
  where c.user_id = p_student_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', l.id,
        'admin_id', l.admin_id,
        'action', l.action,
        'entity_type', l.entity_type,
        'details', l.details,
        'created_at', l.created_at
      ) order by l.created_at desc
    ),
    '[]'::jsonb
  )
  into v_activity
  from public.admin_activity_logs l
  where l.entity_id = p_student_id::text
    and lower(coalesce(l.entity_type, '')) in ('student', 'profile', 'user');

  return jsonb_build_object(
    'profile', v_profile,
    'auth', coalesce(v_auth, '{}'::jsonb),
    'details', coalesce(v_details, '{}'::jsonb),
    'preferences', coalesce(v_preferences, '{}'::jsonb),
    'bookings', v_bookings,
    'reviews', v_reviews,
    'reports', v_reports,
    'saved_properties', v_saved,
    'comparisons', v_comparisons,
    'activity', v_activity
  );
end;
$function$;

revoke all on function public.admin_get_student_360(uuid) from public, anon;
grant execute on function public.admin_get_student_360(uuid) to authenticated;