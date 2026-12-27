# Secure property image uploads

## Upload contract

All supported upload entry points use the Supabase Edge Function `secure-property-image-upload`:

- Add Listing
- Owner Dashboard gallery
- Admin Media & Gallery
- Admin Advanced Property Modal

The function requires a valid Supabase user JWT, checks the user's active profile role, and verifies property ownership for owner-gallery uploads. Admin-only upload scopes require an active admin profile. The service-role key remains server-side and is used only after authorization.

## File validation and processing

- Accept only JPEG, PNG, and WebP signatures.
- Compare any declared browser MIME type with the detected byte signature; reject mismatches.
- Reject empty files and input files larger than 10 MiB.
- Decode the image with a 16-million-pixel ceiling and a 6,000-pixel maximum edge.
- Resize the longest edge to at most 1,800 pixels.
- Re-encode every accepted upload to WebP (quality 82); never fall back to original bytes.
- Generate UUID object names; original filenames are not used.
- Store only `image/webp` objects, with a 10 MiB bucket limit and one-year immutable-style cache lifetime.

## Storage access

The existing `property-images` bucket remains public because listing images are public assets. Existing objects and URLs are not rewritten. Authenticated direct INSERT and UPDATE permissions are removed so clients cannot bypass byte-level validation; the Edge Function performs uploads with the service role only after its own authorization checks. Public SELECT remains enabled. Owner/admin DELETE policies remain available for existing gallery-removal flows.

## Applied migration tracking

The production Storage policy/bucket migration is recorded in Supabase as version `20261227063853`; the repository migration filename uses the same version to prevent CLI history drift.

## Rollout order

1. Merge the frontend and Edge Function changes through GitHub after CI passes.
2. Deploy the Edge Function with JWT verification enabled.
3. Apply the additive Storage configuration/policy migration.
4. Test owner, admin, unauthorized, oversized, MIME-spoofed, malformed, and valid-image uploads.
5. Verify existing public image URLs and gallery records remain accessible.

The upload migration changes bucket upload configuration and two Storage INSERT policies. A follow-up migration removes two direct Storage UPDATE policies. Neither migration alters property tables, gallery schema, admin roles, or existing stored objects.
