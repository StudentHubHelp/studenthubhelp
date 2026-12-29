revoke all on sequence public.owner_code_seq from public, anon, authenticated;
revoke all on table public.owner_profile_details from public, anon;
grant select, insert, update on table public.owner_profile_details to authenticated;
revoke all on table public.owner_verification_documents from public, anon;
grant select, insert, update on table public.owner_verification_documents to authenticated;

drop policy if exists owner_profile_details_insert_own on public.owner_profile_details;
create policy owner_profile_details_insert_own
on public.owner_profile_details for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and private.is_active_owner()
  and (profile_photo_path is null or profile_photo_path like ((select auth.uid())::text || '/profile/%'))
  and (business_logo_path is null or business_logo_path like ((select auth.uid())::text || '/business/%'))
);

drop policy if exists owner_profile_details_update_own on public.owner_profile_details;
create policy owner_profile_details_update_own
on public.owner_profile_details for update to authenticated
using (owner_id = (select auth.uid()) and private.is_active_owner())
with check (
  owner_id = (select auth.uid())
  and private.is_active_owner()
  and (profile_photo_path is null or profile_photo_path like ((select auth.uid())::text || '/profile/%'))
  and (business_logo_path is null or business_logo_path like ((select auth.uid())::text || '/business/%'))
);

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
  and storage_path like ((select auth.uid())::text || '/documents/%')
);