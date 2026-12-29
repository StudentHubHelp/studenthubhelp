create or replace function public.admin_get_owner_360(p_owner_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_profile jsonb;
  v_auth jsonb;
  v_details jsonb;
  v_documents jsonb;
  v_verification_activity jsonb;
  v_properties jsonb;
  v_admin_activity jsonb;
begin
  if auth.uid() is null
     or not (public.is_director_admin() or public.is_admin()) then
    raise exception 'Not authorized to view owner profiles.'
      using errcode = '42501';
  end if;

  select to_jsonb(p) into v_profile
  from public.profiles p
  where p.id = p_owner_id
    and lower(coalesce(p.role, '')) = 'owner';

  if v_profile is null then
    raise exception 'Owner profile not found.'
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
  where u.id = p_owner_id;

  select to_jsonb(d) into v_details
  from public.owner_profile_details d
  where d.owner_id = p_owner_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id, 'owner_id', d.owner_id, 'document_type', d.document_type,
    'storage_path', d.storage_path, 'status', d.status, 'admin_note', d.admin_note,
    'submitted_at', d.submitted_at, 'reviewed_at', d.reviewed_at, 'reviewed_by', d.reviewed_by
  ) order by d.submitted_at desc), '[]'::jsonb)
  into v_documents
  from public.owner_verification_documents d where d.owner_id = p_owner_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'document_id', a.document_id, 'actor_id', a.actor_id,
    'previous_status', a.previous_status, 'new_status', a.new_status,
    'admin_note', a.admin_note, 'created_at', a.created_at
  ) order by a.created_at desc), '[]'::jsonb)
  into v_verification_activity
  from public.owner_verification_audit_logs a where a.owner_id = p_owner_id;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb)
  into v_properties
  from (
    select 'hostels'::text as property_table, h.id::text as id, h.name, h.category,
      h.area, h.city, h.address, h.phone, h.status, h.verified, h.image,
      h.slug, h.google_maps_url, h.created_at, h.updated_at
    from public.hostels h where h.owner_id = p_owner_id
    union all
    select 'tiffins'::text, t.id::text, t.name, t.category,
      t.area, t.city, t.address, t.phone, t.status, t.verified, t.image,
      t.slug, t.google_maps_url, t.created_at, t.updated_at
    from public.tiffins t where t.owner_id = p_owner_id
    union all
    select 'libraries'::text, l.id::text, l.name, l.category,
      l.area, l.city, l.address, l.phone, l.status, l.verified, l.image,
      l.slug, l.google_maps_url, l.created_at, l.updated_at
    from public.libraries l where l.owner_id = p_owner_id
    union all
    select 'cafes'::text, c.id::text, c.name, c.category,
      c.area, c.city, c.address, c.phone, c.status, c.verified, c.image,
      c.slug, c.google_maps_url, c.created_at, c.updated_at
    from public.cafes c where c.owner_id = p_owner_id
    union all
    select 'bookstores'::text, b.id::text, b.name, b.category,
      b.area, b.city, b.address, b.phone, b.status, b.verified, b.image,
      b.slug, b.google_maps_url, b.created_at, b.updated_at
    from public.bookstores b where b.owner_id = p_owner_id
  ) x;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'actor_id', l.actor_id, 'actor_email', l.actor_email,
    'action', l.action, 'entity_type', l.entity_type,
    'details', l.metadata, 'created_at', l.created_at
  ) order by l.created_at desc), '[]'::jsonb)
  into v_admin_activity
  from public.security_audit_log l
  where (
    l.entity_id = p_owner_id::text
    and lower(coalesce(l.entity_type, '')) in ('owner', 'profile', 'user')
  )
  or (
    lower(coalesce(l.entity_type, '')) = 'property'
    and l.entity_id in (
      select h.id::text from public.hostels h where h.owner_id = p_owner_id
      union all select t.id::text from public.tiffins t where t.owner_id = p_owner_id
      union all select x.id::text from public.libraries x where x.owner_id = p_owner_id
      union all select c.id::text from public.cafes c where c.owner_id = p_owner_id
      union all select b.id::text from public.bookstores b where b.owner_id = p_owner_id
    )
  );

  return jsonb_build_object(
    'profile', v_profile, 'auth', coalesce(v_auth, '{}'::jsonb),
    'details', coalesce(v_details, '{}'::jsonb), 'documents', v_documents,
    'verification_activity', v_verification_activity, 'properties', v_properties,
    'activity', v_admin_activity
  );
end;
$$;
revoke all on function public.admin_get_owner_360(uuid) from public, anon;
grant execute on function public.admin_get_owner_360(uuid) to authenticated;


create or replace function public.admin_set_owner_account_status(
  p_owner_id uuid,
  p_status text,
  p_admin_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous_status text;
  v_note text;
  v_actor_email text;
begin
  if auth.uid() is null
     or not (public.is_director_admin() or public.is_admin()) then
    raise exception 'Not authorized to change owner account status.'
      using errcode = '42501';
  end if;

  if p_status not in ('active', 'disabled') then
    raise exception 'Invalid owner account status.'
      using errcode = '22023';
  end if;

  select p.status into v_previous_status
  from public.profiles p
  where p.id = p_owner_id
    and lower(coalesce(p.role, '')) = 'owner'
  for update;

  if not found then
    raise exception 'Owner profile not found.'
      using errcode = 'P0002';
  end if;

  v_previous_status := coalesce(nullif(lower(v_previous_status), ''), 'active');
  v_note := nullif(left(trim(coalesce(p_admin_note, '')), 1200), '');

  if v_previous_status = p_status then
    return jsonb_build_object(
      'owner_id', p_owner_id,
      'previous_status', v_previous_status,
      'status', p_status,
      'changed', false
    );
  end if;

  update public.profiles
  set status = p_status
  where id = p_owner_id
    and lower(coalesce(role, '')) = 'owner';

  select u.email into v_actor_email
  from auth.users u
  where u.id = auth.uid();

  insert into public.security_audit_log (
    actor_id, actor_email, action, entity_type, entity_id, metadata
  ) values (
    auth.uid(),
    v_actor_email,
    'owner_account_status_changed',
    'owner',
    p_owner_id::text,
    jsonb_build_object(
      'previous_status', v_previous_status,
      'new_status', p_status,
      'admin_note', v_note
    )
  );

  return jsonb_build_object(
    'owner_id', p_owner_id,
    'previous_status', v_previous_status,
    'status', p_status,
    'changed', true
  );
end;
$$;

revoke all on function public.admin_set_owner_account_status(uuid, text, text) from public, anon;
grant execute on function public.admin_set_owner_account_status(uuid, text, text) to authenticated;
