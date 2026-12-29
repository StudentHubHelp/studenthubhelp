create or replace function public.admin_update_student_360(
  p_student_id uuid,
  p_profile_patch jsonb default '{}'::jsonb,
  p_details_patch jsonb default '{}'::jsonb,
  p_preferences_patch jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_profile_fields text[];
  v_detail_fields text[];
  v_preference_fields text[];
begin
  if auth.uid() is null
     or not (public.is_director_admin() or public.is_admin()) then
    raise exception 'Not authorized to update student profiles.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = p_student_id and lower(coalesce(p.role, '')) = 'student'
  ) then
    raise exception 'Student profile not found.'
      using errcode = 'P0002';
  end if;

  if exists (
    select 1 from jsonb_object_keys(coalesce(p_profile_patch, '{}'::jsonb)) k
    where k not in ('full_name', 'phone', 'address')
  ) then
    raise exception 'Unsupported profile field.'
      using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_object_keys(coalesce(p_details_patch, '{}'::jsonb)) k
    where k not in (
      'gender','date_of_birth','current_city','current_state','college_institute',
      'course','education_level','current_year','coaching_institute','study_stream',
      'preferred_study_city','preferred_area','accommodation_preference',
      'hostel_pg_preference','food_preference','study_space_preference',
      'preferred_study_environment','bio','interests'
    )
  ) then
    raise exception 'Unsupported student detail field.'
      using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_object_keys(coalesce(p_preferences_patch, '{}'::jsonb)) k
    where k not in ('preferred_type','preferred_area','preferred_budget')
  ) then
    raise exception 'Unsupported student preference field.'
      using errcode = '22023';
  end if;

  if coalesce(p_profile_patch, '{}'::jsonb) = '{}'::jsonb
     and coalesce(p_details_patch, '{}'::jsonb) = '{}'::jsonb
     and coalesce(p_preferences_patch, '{}'::jsonb) = '{}'::jsonb then
    raise exception 'No profile changes supplied.'
      using errcode = '22023';
  end if;

  if coalesce(p_profile_patch, '{}'::jsonb) <> '{}'::jsonb then
    update public.profiles
    set full_name = case when p_profile_patch ? 'full_name' then nullif(btrim(p_profile_patch->>'full_name'), '') else full_name end,
        phone = case when p_profile_patch ? 'phone' then nullif(btrim(p_profile_patch->>'phone'), '') else phone end,
        address = case when p_profile_patch ? 'address' then nullif(btrim(p_profile_patch->>'address'), '') else address end
    where id = p_student_id and lower(coalesce(role, '')) = 'student';
  end if;

  if coalesce(p_details_patch, '{}'::jsonb) <> '{}'::jsonb then
    insert into public.student_profile_details (
      user_id, gender, date_of_birth, current_city, current_state,
      college_institute, course, education_level, current_year,
      coaching_institute, study_stream, preferred_study_city, preferred_area,
      accommodation_preference, hostel_pg_preference, food_preference,
      study_space_preference, preferred_study_environment, bio, interests
    )
    values (
      p_student_id,
      p_details_patch->>'gender',
      nullif(p_details_patch->>'date_of_birth','')::date,
      p_details_patch->>'current_city',
      p_details_patch->>'current_state',
      p_details_patch->>'college_institute',
      p_details_patch->>'course',
      p_details_patch->>'education_level',
      p_details_patch->>'current_year',
      p_details_patch->>'coaching_institute',
      p_details_patch->>'study_stream',
      p_details_patch->>'preferred_study_city',
      p_details_patch->>'preferred_area',
      p_details_patch->>'accommodation_preference',
      p_details_patch->>'hostel_pg_preference',
      p_details_patch->>'food_preference',
      p_details_patch->>'study_space_preference',
      p_details_patch->>'preferred_study_environment',
      p_details_patch->>'bio',
      case when p_details_patch ? 'interests' then array(select jsonb_array_elements_text(p_details_patch->'interests')) else '{}'::text[] end
    )
    on conflict (user_id) do update set
      gender = case when p_details_patch ? 'gender' then excluded.gender else student_profile_details.gender end,
      date_of_birth = case when p_details_patch ? 'date_of_birth' then excluded.date_of_birth else student_profile_details.date_of_birth end,
      current_city = case when p_details_patch ? 'current_city' then excluded.current_city else student_profile_details.current_city end,
      current_state = case when p_details_patch ? 'current_state' then excluded.current_state else student_profile_details.current_state end,
      college_institute = case when p_details_patch ? 'college_institute' then excluded.college_institute else student_profile_details.college_institute end,
      course = case when p_details_patch ? 'course' then excluded.course else student_profile_details.course end,
      education_level = case when p_details_patch ? 'education_level' then excluded.education_level else student_profile_details.education_level end,
      current_year = case when p_details_patch ? 'current_year' then excluded.current_year else student_profile_details.current_year end,
      coaching_institute = case when p_details_patch ? 'coaching_institute' then excluded.coaching_institute else student_profile_details.coaching_institute end,
      study_stream = case when p_details_patch ? 'study_stream' then excluded.study_stream else student_profile_details.study_stream end,
      preferred_study_city = case when p_details_patch ? 'preferred_study_city' then excluded.preferred_study_city else student_profile_details.preferred_study_city end,
      preferred_area = case when p_details_patch ? 'preferred_area' then excluded.preferred_area else student_profile_details.preferred_area end,
      accommodation_preference = case when p_details_patch ? 'accommodation_preference' then excluded.accommodation_preference else student_profile_details.accommodation_preference end,
      hostel_pg_preference = case when p_details_patch ? 'hostel_pg_preference' then excluded.hostel_pg_preference else student_profile_details.hostel_pg_preference end,
      food_preference = case when p_details_patch ? 'food_preference' then excluded.food_preference else student_profile_details.food_preference end,
      study_space_preference = case when p_details_patch ? 'study_space_preference' then excluded.study_space_preference else student_profile_details.study_space_preference end,
      preferred_study_environment = case when p_details_patch ? 'preferred_study_environment' then excluded.preferred_study_environment else student_profile_details.preferred_study_environment end,
      bio = case when p_details_patch ? 'bio' then excluded.bio else student_profile_details.bio end,
      interests = case when p_details_patch ? 'interests' then excluded.interests else student_profile_details.interests end,
      updated_at = now();
  end if;

  if coalesce(p_preferences_patch, '{}'::jsonb) <> '{}'::jsonb then
    insert into public.student_preferences (user_id, preferred_type, preferred_area, preferred_budget)
    values (
      p_student_id,
      p_preferences_patch->>'preferred_type',
      p_preferences_patch->>'preferred_area',
      nullif(p_preferences_patch->>'preferred_budget','')::numeric
    )
    on conflict (user_id) do update set
      preferred_type = case when p_preferences_patch ? 'preferred_type' then excluded.preferred_type else student_preferences.preferred_type end,
      preferred_area = case when p_preferences_patch ? 'preferred_area' then excluded.preferred_area else student_preferences.preferred_area end,
      preferred_budget = case when p_preferences_patch ? 'preferred_budget' then excluded.preferred_budget else student_preferences.preferred_budget end,
      updated_at = now();
  end if;

  select coalesce(array_agg(k), '{}'::text[]) into v_profile_fields from jsonb_object_keys(coalesce(p_profile_patch, '{}'::jsonb)) k;
  select coalesce(array_agg(k), '{}'::text[]) into v_detail_fields from jsonb_object_keys(coalesce(p_details_patch, '{}'::jsonb)) k;
  select coalesce(array_agg(k), '{}'::text[]) into v_preference_fields from jsonb_object_keys(coalesce(p_preferences_patch, '{}'::jsonb)) k;

  insert into public.admin_activity_logs (admin_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    'student_profile_updated',
    'student',
    p_student_id::text,
    jsonb_build_object(
      'profile_fields', v_profile_fields,
      'student_detail_fields', v_detail_fields,
      'preference_fields', v_preference_fields
    )
  );

  return public.admin_get_student_360(p_student_id);
end;
$function$;

revoke all on function public.admin_update_student_360(uuid,jsonb,jsonb,jsonb) from public, anon;
grant execute on function public.admin_update_student_360(uuid,jsonb,jsonb,jsonb) to authenticated;