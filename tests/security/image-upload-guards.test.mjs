import test from "node:test";
import assert from "node:assert/strict";
import {
  buildImageObjectPath,
  detectAllowedImageMime,
  normalizePropertyTable,
  validateImageSignature,
} from "../../supabase/functions/secure-property-image-upload/image-guards.mjs";

const userId = "11111111-2222-4333-8444-555555555555";
const objectId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

test("detects JPEG, PNG and WebP from bytes rather than trusting the filename", () => {
  assert.equal(detectAllowedImageMime(Uint8Array.from([0xff, 0xd8, 0xff, 0x00])), "image/jpeg");
  assert.equal(detectAllowedImageMime(Uint8Array.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a])), "image/png");
  assert.equal(detectAllowedImageMime(Uint8Array.from([0x52,0x49,0x46,0x46,0,0,0,0,0x57,0x45,0x42,0x50])), "image/webp");
  assert.equal(detectAllowedImageMime(new TextEncoder().encode("<svg></svg>")), null);
});

test("rejects MIME spoofing and unsupported signatures", () => {
  assert.throws(
    () => validateImageSignature(Uint8Array.from([0xff,0xd8,0xff]), "image/png"),
    /image_mime_mismatch/,
  );
  assert.throws(
    () => validateImageSignature(new TextEncoder().encode("<html>"), "image/jpeg"),
    /unsupported_image_type/,
  );
});

test("normalizes only the five supported property tables", () => {
  assert.equal(normalizePropertyTable("Hostel"), "hostels");
  assert.equal(normalizePropertyTable("bookstores"), "bookstores");
  assert.equal(normalizePropertyTable("../../profiles"), null);
});

test("builds UUID-only WebP paths and rejects path traversal", () => {
  assert.equal(
    buildImageObjectPath(userId, "owner-gallery", "hostels", "42", objectId),
    `${userId}/hostels/42/${objectId}.webp`,
  );
  assert.equal(
    buildImageObjectPath(userId, "admin-media", "cafe", "8", objectId),
    `${userId}/admin/cafes/8/${objectId}.webp`,
  );
  assert.equal(
    buildImageObjectPath(userId, "listing", null, null, objectId),
    `${userId}/listing/${objectId}.webp`,
  );
  assert.throws(() => buildImageObjectPath(userId, "owner-gallery", "hostels", "../other", objectId), /invalid_property_reference/);
  assert.throws(() => buildImageObjectPath(userId, "listing", null, null, "not-random"), /invalid_object_id/);
});
