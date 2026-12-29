create table if not exists public.owner_admin_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  author_id uuid not null references auth.users(id),
  note text not null check (char_length(trim(note)) between 1 and 2000),
  note_type text not null default 'internal' check (note_type in ('internal','follow_up','support')),
  follow_up_at timestamptz,
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.owner_admin_notes enable row level security;
revoke all on table public.owner_admin_notes from anon, authenticated;

create or replace function public.admin_list_owner_notes(p_owner_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_notes jsonb;
begin
  if auth.uid() is null or not (public.is_admin() or public.is_director_admin()) then
    raise exception 'Administrator access required.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = p_owner_id and lower(coalesce(p.role, '')) = 'owner'
  ) then
    raise exception 'Owner profile not found.'
      using errcode = 'P0002';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'owner_id', n.owner_id,
    'author_id', n.author_id,
    'author_email', u.email,
    'note', n.note,
    'note_type', n.note_type,
    'follow_up_at', n.follow_up_at,
    'is_pinned', n.is_pinned,
    'created_at', n.created_at,
    'updated_at', n.updated_at
  ) order by n.is_pinned desc, n.created_at desc), '[]'::jsonb)
  into v_notes
  from public.owner_admin_notes n
  left join auth.users u on u.id = n.author_id
  where n.owner_id = p_owner_id;

  return v_notes;
end;
$$;

create or replace function public.admin_save_owner_note(
  p_owner_id uuid,
  p_note text,
  p_note_type text default 'internal',
  p_follow_up_at timestamptz default null,
  p_is_pinned boolean default false,
  p_note_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note_id uuid;
  v_action text;
  v_actor_email text;
  v_note_type text;
begin
  if auth.uid() is null or not (public.is_admin() or public.is_director_admin()) then
    raise exception 'Administrator access required.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = p_owner_id and lower(coalesce(p.role, '')) = 'owner'
  ) then
    raise exception 'Owner profile not found.'
      using errcode = 'P0002';
  end if;

  if p_note is null or char_length(trim(p_note)) < 1 or char_length(trim(p_note)) > 2000 then
    raise exception 'Note must contain between 1 and 2000 characters.'
      using errcode = '22023';
  end if;

  v_note_type := coalesce(nullif(trim(p_note_type), ''), 'internal');
  if v_note_type not in ('internal','follow_up','support') then
    raise exception 'Invalid Admin note type.'
      using errcode = '22023';
  end if;

  if p_note_id is null then
    insert into public.owner_admin_notes (
      owner_id, author_id, note, note_type, follow_up_at, is_pinned
    ) values (
      p_owner_id, auth.uid(), trim(p_note), v_note_type, p_follow_up_at, coalesce(p_is_pinned, false)
    )
    returning id into v_note_id;
    v_action := 'owner_admin_note_created';
  else
    update public.owner_admin_notes
    set note = trim(p_note),
        note_type = v_note_type,
        follow_up_at = p_follow_up_at,
        is_pinned = coalesce(p_is_pinned, false),
        updated_at = now()
    where id = p_note_id and owner_id = p_owner_id
    returning id into v_note_id;
    if v_note_id is null then
      raise exception 'Owner Admin note not found.'
        using errcode = 'P0002';
    end if;
    v_action := 'owner_admin_note_updated';
  end if;

  select u.email into v_actor_email from auth.users u where u.id = auth.uid();

  insert into public.security_audit_log (
    actor_id, actor_email, action, entity_type, entity_id, metadata
  ) values (
    auth.uid(), v_actor_email, v_action, 'owner', p_owner_id::text,
    jsonb_build_object('note_id', v_note_id, 'note_type', v_note_type, 'follow_up_at', p_follow_up_at, 'is_pinned', coalesce(p_is_pinned, false))
  );

  return jsonb_build_object('id', v_note_id, 'owner_id', p_owner_id, 'note_type', v_note_type, 'is_pinned', coalesce(p_is_pinned, false));
end;
$$;

revoke all on function public.admin_list_owner_notes(uuid) from public, anon;
grant execute on function public.admin_list_owner_notes(uuid) to authenticated;
revoke all on function public.admin_save_owner_note(uuid, text, text, timestamptz, boolean, uuid) from public, anon;
grant execute on function public.admin_save_owner_note(uuid, text, text, timestamptz, boolean, uuid) to authenticated;
