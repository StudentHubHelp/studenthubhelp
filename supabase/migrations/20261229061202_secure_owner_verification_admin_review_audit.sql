create table if not exists public.owner_verification_audit_logs (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.owner_verification_documents(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid not null references auth.users(id),
  previous_status text not null,
  new_status text not null,
  admin_note text,
  created_at timestamptz not null default now()
);

create index if not exists owner_verification_audit_document_created_idx
  on public.owner_verification_audit_logs(document_id, created_at desc);

alter table public.owner_verification_audit_logs enable row level security;
revoke all on table public.owner_verification_audit_logs from public, anon;
grant select on table public.owner_verification_audit_logs to authenticated;

drop policy if exists owner_verification_documents_admin_update on public.owner_verification_documents;
revoke update on table public.owner_verification_documents from authenticated;

drop policy if exists owner_verification_audit_admin_read on public.owner_verification_audit_logs;
create policy owner_verification_audit_admin_read
on public.owner_verification_audit_logs for select to authenticated
using (public.is_admin() or public.is_director_admin());

create or replace function public.admin_review_owner_verification_document(
  p_document_id uuid,
  p_status text,
  p_admin_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc public.owner_verification_documents%rowtype;
  v_note text;
begin
  if auth.uid() is null or not (public.is_admin() or public.is_director_admin()) then
    raise exception 'Administrator access required.'
      using errcode = '42501';
  end if;

  if p_status not in ('under_review','approved','rejected') then
    raise exception 'Invalid owner verification status.'
      using errcode = '22023';
  end if;

  select * into v_doc
  from public.owner_verification_documents
  where id = p_document_id
  for update;

  if not found then
    raise exception 'Owner verification document not found.'
      using errcode = 'P0002';
  end if;

  if v_doc.status in ('approved','rejected') then
    raise exception 'A final verification decision has already been recorded.'
      using errcode = '55000';
  end if;

  v_note := nullif(left(trim(coalesce(p_admin_note,'')), 1200), '');

  update public.owner_verification_documents
  set status = p_status,
      admin_note = v_note,
      reviewed_at = now(),
      reviewed_by = auth.uid()
  where id = p_document_id;

  insert into public.owner_verification_audit_logs (
    document_id, owner_id, actor_id, previous_status, new_status, admin_note
  ) values (
    v_doc.id, v_doc.owner_id, auth.uid(), v_doc.status, p_status, v_note
  );

  return jsonb_build_object(
    'id', v_doc.id,
    'owner_id', v_doc.owner_id,
    'status', p_status,
    'admin_note', v_note,
    'reviewed_at', now(),
    'reviewed_by', auth.uid()
  );
end;
$$;

revoke all on function public.admin_review_owner_verification_document(uuid,text,text) from public, anon;
grant execute on function public.admin_review_owner_verification_document(uuid,text,text) to authenticated;