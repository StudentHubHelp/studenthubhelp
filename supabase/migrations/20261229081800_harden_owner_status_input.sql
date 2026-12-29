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

  if p_status is null or p_status not in ('active', 'disabled') then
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
