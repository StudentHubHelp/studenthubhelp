-- Enforce server-side, byte-verified image uploads for the public property-images bucket.
-- The Edge Function uses the service role only after validating the caller's active role
-- and (for owner gallery uploads) verifying ownership of the target property.

drop policy if exists owner_upload_property_images_active_owner on storage.objects;
drop policy if exists master_admin_storage_insert on storage.objects;

do $$
declare
  updated_buckets integer;
begin
  update storage.buckets
  set file_size_limit = 10485760,
      allowed_mime_types = array['image/webp']::text[]
  where id = 'property-images';

  get diagnostics updated_buckets = row_count;
  if updated_buckets <> 1 then
    raise exception 'Expected exactly one Supabase Storage bucket named property-images; found %', updated_buckets;
  end if;
end
$$;
