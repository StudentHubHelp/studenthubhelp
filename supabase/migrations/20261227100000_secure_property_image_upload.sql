-- Enforce server-side, byte-verified image uploads for the public property-images bucket.
-- The Edge Function uses the service role only after validating the caller's active role
-- and (for owner gallery uploads) verifying ownership of the target property.

drop policy if exists owner_upload_property_images_active_owner on storage.objects;
drop policy if exists master_admin_storage_insert on storage.objects;

update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array['image/webp']::text[]
where id = 'property-images';

do $$
begin
  if not found then
    raise exception 'Expected Supabase Storage bucket property-images to exist';
  end if;
end
$$;
