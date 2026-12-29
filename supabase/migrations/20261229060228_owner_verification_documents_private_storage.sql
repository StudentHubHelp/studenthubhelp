create table if not exists public.owner_verification_documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  document_type text not null,
  storage_path text not null unique,
  status text not null default 'pending',
  admin_note text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  constraint owner_verification_document_type_check check (document_type in ('identity','address','business_registration','other')),
  constraint owner_verification_document_status_check check (status in ('pending','under_review','approved','rejected'))
);

create index if not exists owner_verification_documents_owner_submitted_idx
  on public.owner_verification_documents(owner_id, submitted_at desc);

alter table public.owner_verification_documents enable row level security;

drop policy if exists owner_verification_documents_owner_read on public.owner_verification_documents;
create policy owner_verification_documents_owner_read
on public.owner_verification_documents for select to authenticated
using (owner_id = (select auth.uid()) and private.is_active_owner());

drop policy if exists owner_verification_documents_owner_insert on public.owner_verification_documents;
create policy owner_verification_documents_owner_insert
on public.owner_verification_documents for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and private.is_active_owner()
  and status = 'pending'
  and reviewed_at is null
  and reviewed_by is null
  and admin_note is null
);

drop policy if exists owner_verification_documents_admin_read on public.owner_verification_documents;
create policy owner_verification_documents_admin_read
on public.owner_verification_documents for select to authenticated
using (is_admin() or is_director_admin());

drop policy if exists owner_verification_documents_admin_update on public.owner_verification_documents;
create policy owner_verification_documents_admin_update
on public.owner_verification_documents for update to authenticated
using (is_admin() or is_director_admin())
with check (is_admin() or is_director_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('owner-verification-documents', 'owner-verification-documents', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = false, file_size_limit = 10485760, allowed_mime_types = array['application/pdf','image/jpeg','image/png','image/webp'];

drop policy if exists owner_verification_docs_owner_read on storage.objects;
create policy owner_verification_docs_owner_read
on storage.objects for select to authenticated
using (
  bucket_id = 'owner-verification-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and private.is_active_owner()
);

drop policy if exists owner_verification_docs_owner_upload on storage.objects;
create policy owner_verification_docs_owner_upload
on storage.objects for insert to authenticated
with check (
  bucket_id = 'owner-verification-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and private.is_active_owner()
  and (storage.foldername(name))[2] = 'documents'
);

drop policy if exists owner_verification_docs_admin_read on storage.objects;
create policy owner_verification_docs_admin_read
on storage.objects for select to authenticated
using (bucket_id = 'owner-verification-documents' and (is_admin() or is_director_admin()));