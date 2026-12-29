create or replace function public.admin_update_owner_360(
  p_owner_id uuid,
  p_profile_patch jsonb default '{}'::jsonb,
  p_details_patch jsonb default '{}'::jsonb
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_profile_fields text[]; v_detail_fields text[]; v_actor_email text;
begin
  if auth.uid() is null or not (public.is_director_admin() or public.is_admin()) then
    raise exception 'Not authorized to update owner profiles.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id=p_owner_id and lower(coalesce(p.role,''))='owner') then
    raise exception 'Owner profile not found.' using errcode = 'P0002';
  end if;
  if jsonb_typeof(coalesce(p_profile_patch,'{}'::jsonb)) <> 'object' or jsonb_typeof(coalesce(p_details_patch,'{}'::jsonb)) <> 'object' then
    raise exception 'Profile patches must be JSON objects.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_object_keys(coalesce(p_profile_patch,'{}'::jsonb)) x(k) where k not in ('full_name','phone','address','property')) then
    raise exception 'Unsupported owner profile field.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_object_keys(coalesce(p_details_patch,'{}'::jsonb)) x(k) where k not in (
    'date_of_birth','gender','bio','business_name','business_type','business_categories','business_description',
    'established_year','website','alternate_phone','alternate_email','whatsapp_number','preferred_contact_method',
    'address_line1','address_line2','city','state','pincode','country','latitude','longitude'
  )) then raise exception 'Unsupported owner detail field.' using errcode = '22023'; end if;
  if coalesce(p_profile_patch,'{}'::jsonb)='{}'::jsonb and coalesce(p_details_patch,'{}'::jsonb)='{}'::jsonb then
    raise exception 'No owner profile changes supplied.' using errcode = '22023';
  end if;
  if p_details_patch ? 'business_categories' and jsonb_typeof(p_details_patch->'business_categories') <> 'array' then
    raise exception 'Business categories must be an array.' using errcode = '22023';
  end if;
  if coalesce(p_profile_patch,'{}'::jsonb) <> '{}'::jsonb then
    update public.profiles set
      full_name=case when p_profile_patch?'full_name' then nullif(btrim(p_profile_patch->>'full_name'),'') else full_name end,
      phone=case when p_profile_patch?'phone' then nullif(btrim(p_profile_patch->>'phone'),'') else phone end,
      address=case when p_profile_patch?'address' then nullif(btrim(p_profile_patch->>'address'),'') else address end,
      property=case when p_profile_patch?'property' then nullif(btrim(p_profile_patch->>'property'),'') else property end
    where id=p_owner_id and lower(coalesce(role,''))='owner';
  end if;
  if coalesce(p_details_patch,'{}'::jsonb) <> '{}'::jsonb then
    insert into public.owner_profile_details(owner_id) values(p_owner_id) on conflict(owner_id) do nothing;
    update public.owner_profile_details set
      date_of_birth=case when p_details_patch?'date_of_birth' then nullif(p_details_patch->>'date_of_birth','')::date else date_of_birth end,
      gender=case when p_details_patch?'gender' then nullif(btrim(p_details_patch->>'gender'),'') else gender end,
      bio=case when p_details_patch?'bio' then nullif(btrim(p_details_patch->>'bio'),'') else bio end,
      business_name=case when p_details_patch?'business_name' then nullif(btrim(p_details_patch->>'business_name'),'') else business_name end,
      business_type=case when p_details_patch?'business_type' then nullif(btrim(p_details_patch->>'business_type'),'') else business_type end,
      business_categories=case when p_details_patch?'business_categories' then array(select jsonb_array_elements_text(p_details_patch->'business_categories')) else business_categories end,
      business_description=case when p_details_patch?'business_description' then nullif(btrim(p_details_patch->>'business_description'),'') else business_description end,
      established_year=case when p_details_patch?'established_year' then nullif(p_details_patch->>'established_year','')::smallint else established_year end,
      website=case when p_details_patch?'website' then nullif(btrim(p_details_patch->>'website'),'') else website end,
      alternate_phone=case when p_details_patch?'alternate_phone' then nullif(btrim(p_details_patch->>'alternate_phone'),'') else alternate_phone end,
      alternate_email=case when p_details_patch?'alternate_email' then nullif(btrim(p_details_patch->>'alternate_email'),'') else alternate_email end,
      whatsapp_number=case when p_details_patch?'whatsapp_number' then nullif(btrim(p_details_patch->>'whatsapp_number'),'') else whatsapp_number end,
      preferred_contact_method=case when p_details_patch?'preferred_contact_method' then coalesce(nullif(p_details_patch->>'preferred_contact_method',''),'phone') else preferred_contact_method end,
      address_line1=case when p_details_patch?'address_line1' then nullif(btrim(p_details_patch->>'address_line1'),'') else address_line1 end,
      address_line2=case when p_details_patch?'address_line2' then nullif(btrim(p_details_patch->>'address_line2'),'') else address_line2 end,
      city=case when p_details_patch?'city' then nullif(btrim(p_details_patch->>'city'),'') else city end,
      state=case when p_details_patch?'state' then nullif(btrim(p_details_patch->>'state'),'') else state end,
      pincode=case when p_details_patch?'pincode' then nullif(btrim(p_details_patch->>'pincode'),'') else pincode end,
      country=case when p_details_patch?'country' then coalesce(nullif(btrim(p_details_patch->>'country'),''),'India') else country end,
      latitude=case when p_details_patch?'latitude' then nullif(p_details_patch->>'latitude','')::double precision else latitude end,
      longitude=case when p_details_patch?'longitude' then nullif(p_details_patch->>'longitude','')::double precision else longitude end,
      updated_at=now()
    where owner_id=p_owner_id;
  end if;
  select coalesce(array_agg(k),'{}'::text[]) into v_profile_fields from jsonb_object_keys(coalesce(p_profile_patch,'{}'::jsonb)) x(k);
  select coalesce(array_agg(k),'{}'::text[]) into v_detail_fields from jsonb_object_keys(coalesce(p_details_patch,'{}'::jsonb)) x(k);
  select u.email into v_actor_email from auth.users u where u.id=auth.uid();
  insert into public.admin_activity_logs(admin_id,action,entity_type,entity_id,details)
  values(auth.uid(),'owner_profile_updated','owner',p_owner_id::text,jsonb_build_object('profile_fields',v_profile_fields,'owner_detail_fields',v_detail_fields));
  insert into public.security_audit_log(actor_id,actor_email,action,entity_type,entity_id,metadata)
  values(auth.uid(),v_actor_email,'owner_profile_updated','owner',p_owner_id::text,jsonb_build_object('profile_fields',v_profile_fields,'owner_detail_fields',v_detail_fields));
  return jsonb_build_object('success',true,'owner_id',p_owner_id);
end;
$$;
revoke all on function public.admin_update_owner_360(uuid,jsonb,jsonb) from public, anon;
grant execute on function public.admin_update_owner_360(uuid,jsonb,jsonb) to authenticated;
