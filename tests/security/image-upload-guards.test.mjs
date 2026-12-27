import test from "node:test";
import { readBoundedBody } from "../../supabase/functions/secure-property-image-upload/request-body.mjs";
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

import { readFile } from "node:fs/promises";

const readRepoFile = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("Edge Function authenticates users and authorizes active owner/admin uploads", async () => {
  const source = await readRepoFile("../../supabase/functions/secure-property-image-upload/index.ts");
  assert.match(source, /auth\.getUser\(\)/);
  assert.match(source, /activeRole\(profile\)/);
  assert.match(source, /authorizeUploadScope\(scope, role\)/);
  assert.match(source, /\.eq\("owner_id", user\.id\)/);
});

test("server decodes with pixel limits and always re-encodes to WebP", async () => {
  const source = await readRepoFile("../../supabase/functions/secure-property-image-upload/index.ts");
  assert.match(source, /MAX_IMAGE_BYTES/);
  assert.match(source, /Image\.decode\(inputBytes, \{ maxPixels: MAX_IMAGE_PIXELS, threads: 1 \}\)/);
  assert.match(source, /encodeWebP\(\{ quality: 82/);
  assert.match(source, /contentType: "image\/webp"/);
  assert.match(source, /crypto\.randomUUID\(\)/);
});

test("all known browser upload routes use the secure Edge Function, not direct Storage uploads", async () => {
  const paths = [
    "../../add-listing.html",
    "../../owner-dashboard.html",
    "../../admin/src/components/AdvancedPropertyModal.tsx",
    "../../admin/src/components/PlatformControlViews.tsx",
  ];
  for (const path of paths) {
    const source = await readRepoFile(path);
    assert.match(source, /secure-property-image-upload/, path);
    assert.doesNotMatch(source, /storage\.from\(["']property-images["']\)\.upload/, path);
  }
});

test("migration disables direct authenticated inserts and limits bucket uploads to WebP", async () => {
  const migration = await readRepoFile("../../supabase/migrations/20261227063853_secure_property_image_upload.sql");
  assert.match(migration, /drop policy if exists owner_upload_property_images_active_owner/i);
  assert.match(migration, /drop policy if exists master_admin_storage_insert/i);
  assert.match(migration, /file_size_limit = 10485760/);
  assert.match(migration, /allowed_mime_types = array\['image\/webp'\]/);
});


test("follow-up migration removes owner and admin direct Storage UPDATE bypasses", async () => {
  const migration = await readRepoFile("../../supabase/migrations/20261227072721_revoke_direct_property_image_updates.sql");
  assert.match(migration, /drop policy if exists owner_update_property_images_active_owner/i);
  assert.match(migration, /drop policy if exists master_admin_storage_update/i);
});


test("multipart request body is bounded even when Content-Length is absent", async () => {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(600));
      controller.enqueue(new Uint8Array(400));
      controller.close();
    },
  });
  const body = await readBoundedBody(stream, 1024);
  assert.equal(body.byteLength, 1000);
});

test("oversized streamed upload bodies are cancelled before multipart parsing", async () => {
  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(800));
      controller.enqueue(new Uint8Array(300));
    },
    cancel() { cancelled = true; },
  });
  await assert.rejects(() => readBoundedBody(stream, 1024), /request_body_too_large/);
  assert.equal(cancelled, true);
});

test("request body limits reject invalid configuration and allow an empty body", async () => {
  await assert.rejects(() => readBoundedBody(null, 0), /maxBytes/);
  const empty = await readBoundedBody(null, 1024);
  assert.equal(empty.byteLength, 0);
});


test("Edge Function enforces the streamed request-body limit before multipart parsing", async () => {
  const source = await readRepoFile("../../supabase/functions/secure-property-image-upload/index.ts");
  assert.match(source, /readBoundedBody\(req\.body, MAX_MULTIPART_BODY_BYTES\)/);
  assert.match(source, /body: requestBody/);
  assert.doesNotMatch(source, /form = await req\.formData\(\)/);
  assert.ok(source.indexOf("auth.getUser()") < source.indexOf("readBoundedBody(req.body"), "authenticate before buffering request body");
});


test("active profile role parsing accepts only active owners and admins", async () => {
  const { activeRole } = await import("../../supabase/functions/secure-property-image-upload/authorization-guards.mjs");
  assert.equal(activeRole({ role: "owner", status: "active" }), "owner");
  assert.equal(activeRole({ role: "ADMIN", status: "ACTIVE" }), "admin");
  assert.equal(activeRole({ role: "owner", status: "suspended" }), null);
  assert.equal(activeRole({ role: "student", status: "active" }), null);
  assert.equal(activeRole(null), null);
});

test("upload scope authorization enforces least-privilege owner/admin access", async () => {
  const { authorizeUploadScope } = await import("../../supabase/functions/secure-property-image-upload/authorization-guards.mjs");
  assert.deepEqual(authorizeUploadScope("owner-gallery", "owner"), { allowed: true });
  assert.deepEqual(authorizeUploadScope("owner-gallery", "admin"), { allowed: false, status: 403, error: "owner_access_required" });
  assert.deepEqual(authorizeUploadScope("admin-media", "admin"), { allowed: true });
  assert.deepEqual(authorizeUploadScope("admin-property", "admin"), { allowed: true });
  assert.deepEqual(authorizeUploadScope("admin-media", "owner"), { allowed: false, status: 403, error: "admin_access_required" });
  assert.deepEqual(authorizeUploadScope("listing", "owner"), { allowed: true });
  assert.deepEqual(authorizeUploadScope("listing", "admin"), { allowed: true });
  assert.deepEqual(authorizeUploadScope("listing", null), { allowed: false, status: 403, error: "active_owner_or_admin_required" });
  assert.deepEqual(authorizeUploadScope("unknown-scope", "admin"), { allowed: false, status: 400, error: "invalid_upload_scope" });
});
