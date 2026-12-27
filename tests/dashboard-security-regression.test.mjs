import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  activeRole,
  authorizeUploadScope
} from "../supabase/functions/secure-property-image-upload/authorization-guards.mjs";
import {
  MAX_IMAGE_BYTES,
  MAX_IMAGE_PIXELS,
  MAX_IMAGE_EDGE,
  detectAllowedImageMime,
  validateImageSignature,
  normalizePropertyTable,
  buildImageObjectPath
} from "../supabase/functions/secure-property-image-upload/image-guards.mjs";

const student = await readFile(new URL("../student-dashboard.html", import.meta.url), "utf8");
const owner = await readFile(new URL("../owner-dashboard.html", import.meta.url), "utf8");
const upload = await readFile(new URL("../supabase/functions/secure-property-image-upload/index.ts", import.meta.url), "utf8");
const bookingControl = await readFile(new URL("../js/booking-control.js", import.meta.url), "utf8");

test("upload authorization rejects inactive and non-owner accounts", () => {
  assert.equal(activeRole({ role: "owner", status: "active" }), "owner");
  assert.equal(activeRole({ role: "admin", status: "active" }), "admin");
  assert.equal(activeRole({ role: "owner", status: "disabled" }), null);
  assert.equal(activeRole({ role: "student", status: "active" }), null);
  assert.deepEqual(authorizeUploadScope("owner-gallery", "owner"), { allowed: true });
  assert.equal(authorizeUploadScope("owner-gallery", "admin").allowed, false);
  assert.equal(authorizeUploadScope("admin-media", "owner").allowed, false);
  assert.equal(authorizeUploadScope("admin-media", "admin").allowed, true);
  assert.equal(authorizeUploadScope("unknown", "owner").status, 400);
});

test("image guards validate binary signatures, mime declarations and resource limits", () => {
  const jpeg = new Uint8Array([0xff,0xd8,0xff,0x00]);
  const png = new Uint8Array([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
  const webp = new Uint8Array([0x52,0x49,0x46,0x46,0x00,0x00,0x00,0x00,0x57,0x45,0x42,0x50]);
  assert.equal(detectAllowedImageMime(jpeg), "image/jpeg");
  assert.equal(detectAllowedImageMime(png), "image/png");
  assert.equal(detectAllowedImageMime(webp), "image/webp");
  assert.equal(detectAllowedImageMime(new Uint8Array([1,2,3])), null);
  assert.equal(validateImageSignature(jpeg, "image/jpeg"), "image/jpeg");
  assert.throws(() => validateImageSignature(png, "image/jpeg"), /image_mime_mismatch/);
  assert.equal(MAX_IMAGE_BYTES, 10 * 1024 * 1024);
  assert.equal(MAX_IMAGE_PIXELS, 16_000_000);
  assert.equal(MAX_IMAGE_EDGE, 6_000);
});

test("upload paths whitelist property tables and prevent path traversal", () => {
  const user = "123e4567-e89b-12d3-a456-426614174000";
  const object = "123e4567-e89b-12d3-a456-426614174001";
  assert.equal(normalizePropertyTable("hostel"), "hostels");
  assert.equal(normalizePropertyTable("cafes"), "cafes");
  assert.equal(normalizePropertyTable("../../profiles"), null);
  assert.equal(buildImageObjectPath(user, "owner-gallery", "hostel", "PG_123", object), user + "/hostels/PG_123/" + object + ".webp");
  assert.equal(buildImageObjectPath(user, "listing", null, "", object), user + "/listing/" + object + ".webp");
  assert.throws(() => buildImageObjectPath(user, "owner-gallery", "hostels", "../profiles", object), /invalid_property_reference/);
  assert.throws(() => buildImageObjectPath("not-a-uuid", "listing", null, "", object), /invalid_user_id/);
});

test("secure image upload authenticates, authorizes ownership and re-encodes images", () => {
  for (const token of [
    "ALLOWED_ORIGINS", "auth.getUser()", "activeRole(profile)",
    "authorizeUploadScope(scope, role)", "property_not_owned",
    "validateImageSignature(inputBytes, file.type)", "Image.decode",
    "MAX_IMAGE_PIXELS", "MAX_IMAGE_EDGE", "encodeWebP",
    "upsert: false", "image/webp", "Cache-Control", "X-Content-Type-Options"
  ]) assert.ok(upload.includes(token), "Missing secure upload guard: " + token);
});

test("dashboard clients do not contain service-role secrets and enforce role checks", () => {
  for (const page of [student, owner]) {
    assert.ok(!/SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEYS|service_role/i.test(page));
  }
  assert.ok(student.includes('role!=="student"'));
  assert.ok(student.includes('role==="admin"'));
  assert.ok(student.includes('role==="owner"'));
  assert.ok(owner.includes('role !== "owner" || status !== "active"'));
  assert.ok(owner.includes('await db.auth.signOut()'));
});

test("student dashboard escapes rendered data and safely handles corrupt or unavailable local storage", () => {
  assert.ok(student.includes('function escapeHtml(v)'));
  assert.ok(student.includes('function safeStorageGet(key)'));
  assert.ok(student.includes('function safeStorageSet(key,value)'));
  assert.ok(student.includes('function parseStoredArray(raw)'));
  assert.ok(student.includes('function parseStoredObject(raw)'));
  assert.equal((student.match(/localStorage\./g) || []).length, 2, "Only the guarded storage wrappers may access localStorage directly");
  assert.ok(student.includes('safeStorageSet(studentStorageKey("preferences")'));
});

test("booking control fails closed when availability cannot be verified", () => {
  assert.ok(bookingControl.includes("from('booking_availability')"));
  assert.match(bookingControl, /catch \(error\)[\s\S]{0,220}return false/);
  assert.ok(bookingControl.includes("Bookings are temporarily unavailable"));
});
