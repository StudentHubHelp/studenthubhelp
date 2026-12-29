CREATE OR REPLACE FUNCTION public.admin_update_owner_360(p_owner_id uuid, p_profile_patch jsonb DEFAULT '{}'::jsonb, p_details_patch jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_profile_fields text[];
  v_detail_fields text[];
  v_actor_email text;
begin
  if auth.uid() is null
     or not (public.is_director_admin() or public.is_admin()) then
    raise exception 'Not authorized to update owner profiles.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = p_owner_id and lower(coalesce(p.role, '')) = 'owner'
  ) then
    raise exception 'Owner profile not found.' using errcode = 'P0002';
  end if;

  if jsonb_typeof(coalesce(p_profile_patch, '{}'::jsonb)) <> 'object'
     or jsonb_typeof(coalesce(p_details_patch, '{}'::jsonb)) <> 'object' then
    raise exception 'Profile patches must be JSON objects.' using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_object_keys(coalesce(p_profile_patch, '{}'::jsonb)) as x(k)
    where k not in ('full_name','phone','address','property')
  ) then
    raise exception 'Unsupported owner profile field.' using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_object_keys(coalesce(p_details_patch, '{}'::jsonb)) as x(k)
    where k not in (
      'date_of_birth','gender','bio','business_name','business_type','business_categories',
      'business_description','established_year','website','alternate_phone','alternate_email',
      'whatsapp_number','preferred_contact_method','address_line1','address_line2','city',
      'state','pincode','country','latitude','longitude'
    )
  ) then
    raise exception 'Unsupported owner detail field.' using errcode = '22023';
  end if;

  if coalesce(p_profile_patch, '{}'::jsonb) = '{}'::jsonb
     and coalesce(p_details_patch, '{}'::jsonb) = '{}'::jsonb then
    raise exception 'No owner profile changes supplied.' using errcode = '22023';
  end if;

  if p_profile_patch ? 'full_name' and length(trim(coalesce(p_profile_patch->>'full_name',''))) > 120 then
    raise exception 'Owner name must be 120 characters or fewer.' using errcode = '22023';
  end if;
  if p_profile_patch ? 'phone' and length(trim(coalesce(p_profile_patch->>'phone',''))) > 32 then
    raise exception 'Phone must be 32 characters or fewer.' using errcode = '22023';
  end if;
  if p_details_patch ? 'business_categories'
     and jsonb_typeof(p_details_patch->'business_categories') <> 'array' then
    raise exception 'Business categories must be an array.' using errcode = '22023';
  end if;

  if coalesce(p_profile_patch, '{}'::jsonb) <> '{}'::jsonb then
    update public.profiles
    set full_name = case when p_profile_patch ? 'full_name' then nullif(btrim(p_profile_patch->>'full_name'), '') else full_name end,
        phone = case when p_profile_patch ? 'phone' then nullif(btrim(p_profile_patch->>'phone'), '') else phone end,
        address = case when p_profile_patch ? 'address' then nullif(btrim(p_profile_patch->>'address'), '') else address end,
        property = case when p_profile_patch ? 'property' then nullif(btrim(p_profile_patch->>'property'), '') else property end
    where id = p_owner_id and lower(coalesce(role, '')) = 'owner';
  end if;

  if coalesce(p_details_patch, '{}'::jsonb) <> '{}'::jsonb then
    insert into public.owner_profile_details (
      owner_id, date_of_birth, gender, bio, business_name, business_type, business_categories,
      business_description, established_year, website, alternate_phone, alternate_email,
      whatsapp_number, preferred_contact_method, address_line1, address_line2, city, state,
      pincode, country, latitude, longitude
    ) values (
      p_owner_id,
      nullif(p_details_patch->>'date_of_birth','')::date,
      nullif(btrim(p_details_patch->>'gender'),''),
      nullif(btrim(p_details_patch->>'bio'),''),
      nullif(btrim(p_details_patch->>'business_name'),''),
      nullif(btrim(p_details_patch->>'business_type'),''),
      case when p_details_patch ? 'business_categories' then array(select jsonb_array_elements_text(p_details_patch->'business_categories')) else '{}'::text[] end,
      nullif(btrim(p_details_patch->>'business_description'),''),
      nullif(p_details_patch->>'established_year','')::smallint,
      nullif(btrim(p_details_patch->>'website'),''),
      nullif(btrim(p_details_patch->>'alternate_phone'),''),
      nullif(btrim(p_details_patch->>'alternate_email'),''),
      nullif(btrim(p_details_patch->>'whatsapp_number'),''),
      coalesce(nullif(p_details_patch->>'preferred_contact_method',''),'phone'),
      nullif(btrim(p_details_patch->>'address_line1'),''),
      nullif(btrim(p_details_patch->>'address_line2'),''),
      nullif(btrim(p_details_patch->>'city'),''),
      nullif(btrim(p_details_patch->>'state'),''),
      nullif(btrim(p_details_patch->>'pincode'),''),
      coalesce(nullif(btrim(p_details_patch->>'country'),''),'India'),
      nullif(p_details_patch->>'latitude','')::double precision,
      nullif(p_details_patch->>'longitude','')::double precision
    )
    on conflict (owner_id) do update set
      date_of_birth = case when p_details_patch ? 'date_of_birth' then excluded.date_of_birth else owner_profile_details.date_of_birth end,
      gender = case when p_details_patch ? 'gender' then excluded.gender else owner_profile_details.gender end,
      bio = case when p_details_patch ? 'bio' then excluded.bio else owner_profile_details.bio end,
      business_name = case when p_details_patch ? 'business_name' then excluded.business_name else owner_profile_details.business_name end,
      business_type = case when p_details_patch ? 'business_type' then excluded.business_type else owner_profile_details.business_type end,
      business_categories = case when p_details_patch ? 'business_categories' then excluded.business_categories else owner_profile_details.business_categories end,
      business_description = case when p_details_patch ? 'business_description' then excluded.business_description else owner_profile_details.business_description end,
      established_year = case when p_details_patch ? 'established_year' then excluded.established_year else owner_profile_details.established_year end,
      website = case when p_details_patch ? 'website' then excluded.website else owner_profile_details.website end,
      alternate_phone = case when p_details_patch ? 'alternate_phone' then excluded.alternate_phone else owner_profile_details.alternate_phone end,
      alternate_email = case when p_details_patch ? 'alternate_email' then excluded.alternate_email else owner_profile_details.alternate_email end,
      whatsapp_number = case when p_details_patch ? 'whatsapp_number' then excluded.whatsapp_number else owner_profile_details.whatsapp_number end,
      preferred_contact_method = case when p_details_patch ? 'preferred_contact_method' then excluded.preferred_contact_method else owner_profile_details.preferred_contact_method end,
      address_line1 = case when p_details_patch ? 'address_line1' then excluded.address_line1 else owner_profile_details.address_line1 end,
      address_line2 = case when p_details_patch ? 'address_line2' then excluded.address_line2 else owner_profile_details.address_line2 end,
      city = case when p_details_patch ? 'city' then excluded.city else owner_profile_details.city end,
      state = case when p_details_patch ? 'state' then excluded.state else owner_profile_details.state end,
      pincode = case when p_details_patch ? 'pincode' then excluded.pincode else owner_profile_details.pincode end,
      country = case when p_details_patch ? 'country' then excluded.country else owner_profile_details.country end,
      latitude = case when p_details_patch ? 'latitude' then excluded.latitude else owner_profile_details.latitude end,
      longitude = case when p_details_patch ? 'longitude' then excluded.longitude else owner_profile_details.longitude end,
      updated_at = now();
  end if;

  select coalesce(array_agg(k), '{}'::text[]) into v_profile_fields
  from jsonb_object_keys(coalesce(p_profile_patch, '{}'::jsonb)) as x(k);
  select coalesce(array_agg(k), '{}'::text[]) into v_detail_fields
  from jsonb_object_keys(coalesce(p_details_patch, '{}'::jsonb)) as x(k);

  select u.email into v_actor_email from auth.users u where u.id = auth.uid();

  insert into public.admin_activity_logs (admin_id, action, entity_type, entity_id, details)
  values (
    auth.uid(), 'owner_profile_updated', 'owner', p_owner_id::text,
    jsonb_build_object('profile_fields', v_profile_fields, 'owner_detail_fields', v_detail_fields)
  );

  insert into public.security_audit_log (actor_id, actor_email, action, entity_type, entity_id, metadata)
  values (
    auth.uid(), v_actor_email, 'owner_profile_updated', 'owner', p_owner_id::text,
    jsonb_build_object('profile_fields', v_profile_fields, 'owner_detail_fields', v_detail_fields)
  );

  return jsonb_build_object('success', true, 'owner_id', p_owner_id);
end;
$function$
;

revoke all on function public.admin_update_owner_360(uuid,jsonb,jsonb) from public, anon;
grant execute on function public.admin_update_owner_360(uuid,jsonb,jsonb) to authenticated;
