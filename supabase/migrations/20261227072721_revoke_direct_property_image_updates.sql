-- All supported property-image uploads go through secure-property-image-upload.
-- That function uses service-role storage writes after caller and property authorization,
-- validates bytes, and writes unique WebP objects with upsert disabled.
-- Direct client UPDATE permissions would bypass that validation and are not used by
-- the Add Listing, Owner Dashboard, or Admin upload flows.

drop policy if exists owner_update_property_images_active_owner on storage.objects;
drop policy if exists master_admin_storage_update on storage.objects;
