import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Script } from "node:vm";

const owner = await readFile(new URL("../owner-dashboard.html", import.meta.url), "utf8");
const profile = await readFile(new URL("../js/owner-profile.js", import.meta.url), "utf8");
const css = await readFile(new URL("../css/owner-profile.css", import.meta.url), "utf8");
const foundation = await readFile(new URL("../supabase/migrations/20261229060148_owner_profile_foundation_and_private_media.sql", import.meta.url), "utf8");
const verification = await readFile(new URL("../supabase/migrations/20261229060228_owner_verification_documents_private_storage.sql", import.meta.url), "utf8");
const hardening = await readFile(new URL("../supabase/migrations/20261229060420_tighten_owner_profile_data_and_storage_grants.sql", import.meta.url), "utf8");
const mapCoordinates = await readFile(new URL("../supabase/migrations/20261229060914_add_owner_profile_map_coordinates.sql", import.meta.url), "utf8");
const adminReview = await readFile(new URL("../supabase/migrations/20261229061202_secure_owner_verification_admin_review_audit.sql", import.meta.url), "utf8");
const auditGrants = await readFile(new URL("../supabase/migrations/20261229061259_restrict_owner_verification_audit_log_writes.sql", import.meta.url), "utf8");
const ownerCodeGuard = await readFile(new URL("../supabase/migrations/20261229060703_enforce_server_generated_owner_code.sql", import.meta.url), "utf8");

test("owner profile uses one page with seven section cards and separate image identities", () => {
  assert.match(owner, /id="ownerProfileRoot"/);
  assert.match(owner, /owner-profile\.css/);
  assert.match(owner, /owner-profile\.js/);
  for (const section of ["Personal Information", "Business Information", "Contact Information", "Address & Location", "Verification & Documents", "Security & Account", "My Properties"]) {
    assert.ok(profile.includes(section), "Missing owner profile section: " + section);
  }
  assert.match(profile, /Profile Photo/);
  assert.match(profile, /Business Logo/);
  assert.match(profile, /data-action="remove-image"/);
  assert.match(profile, /async function removeImage/);
  assert.doesNotMatch(owner, /id="profileForm"/);
  assert.doesNotMatch(owner, /getElementById\("profileForm"\)/);
  assert.match(profile, /const readOnly = name === "owner_code" \|\| name === "email"/);
});

test("owner profile fields save only to the authenticated owner's profile and details record", () => {
  assert.match(profile, /from\("owner_profile_details"\)/);
  assert.match(profile, /\.eq\("owner_id", currentUser\.id\)/);
  assert.match(profile, /\.eq\("id", currentUser\.id\)/);
  assert.match(profile, /full_name/);
  assert.match(profile, /business_categories/);
  assert.match(profile, /address_line1/);
  assert.match(profile, /preferred_contact_method/);
  assert.match(profile, /profilePayload = \{ property: detailPayload\.business_name \|\| null \}/);
});

test("owner ID is server generated, unique, permanent and does not reuse the legacy public numeric ID", () => {
  assert.match(foundation, /create sequence if not exists public\.owner_code_seq/i);
  assert.match(foundation, /OWN' \|\| lpad\(r\.rn::text, 6, '0'\)/i);
  assert.match(foundation, /create unique index if not exists profiles_owner_code_unique/i);
  assert.match(foundation, /create or replace function private\.assign_owner_code/i);
  assert.match(foundation, /new\.owner_code := old\.owner_code/i);
  assert.match(foundation, /before insert or update of role, owner_code on public\.profiles/i);
  assert.doesNotMatch(foundation, /owner_id_public\s*=\s*'OWN/i);
});

test("owner profile images use private storage, signed URLs and owner folder isolation", () => {
  assert.match(foundation, /'owner-profile-media', 'owner-profile-media', false/i);
  assert.match(foundation, /private\.is_active_owner\(\)/i);
  assert.match(foundation, /storage\.foldername\(name\)/i);
  assert.match(hardening, /profile_photo_path like .*\/profile\/%/i);
  assert.match(hardening, /business_logo_path like .*\/business\/%/i);
  assert.match(profile, /const verification =/);
  assert.match(profile, /id="ownerVerificationUploadForm"/);
  assert.match(profile, /name="verification_file"/);
  assert.match(profile, /Submitted Documents/);
  assert.match(profile, /createSignedUrl\(path, seconds \|\| 900\)/);
  assert.match(profile, /signedUrl\(DOC_BUCKET, doc\.storage_path, 600\)/);
});

test("owner verification documents remain private and owner cannot self-approve or alter review status", () => {
  assert.match(verification, /owner-verification-documents', 'owner-verification-documents', false/i);
  assert.match(verification, /status in \('pending','under_review','approved','rejected'\)/i);
  assert.match(verification, /status = 'pending'/i);
  assert.match(hardening, /storage_path like .*\/documents\/%/i);
  assert.doesNotMatch(verification, /owner_verification_documents_owner_update/i);
});

test("contact security requires OTP for primary phone and Supabase confirmation for email changes", () => {
  assert.match(profile, /auth\.updateUser\(\{ phone: phone \}\)/);
  assert.match(profile, /auth\.verifyOtp\(\{ phone: pendingPhone, token: token, type: "phone_change" \}\)/);
  assert.match(profile, /auth\.updateUser\(\{ email: email \}\)/);
  assert.match(profile, /email_confirmed_at/);
});

test("profile UI is responsive, scoped and keeps all owner dashboard sections untouched", () => {
  for (const token of ["@media(max-width:760px)", "@media(max-width:430px)", "object-fit:cover", ".owner-profile-card", ".owner-profile-property-list"]) {
    assert.ok(css.includes(token), "Missing responsive profile styling: " + token);
  }
  for (const id of ["overview","properties","manage","gallery","bookings","availability","reviews","verification","add-listing","claim","requests","profile"]) {
    assert.ok(owner.includes('id="section-' + id + '"'), "Missing existing owner section: " + id);
  }
});

test("owner profile client script parses as valid JavaScript", () => {
  assert.doesNotThrow(() => new Script(profile));
});

test("owner ID insert values are server generated and cannot be client supplied", () => {
  assert.ok(ownerCodeGuard.includes("if tg_op = 'INSERT' then"));
  assert.ok(ownerCodeGuard.includes("new.owner_code := null;"));
  assert.ok(ownerCodeGuard.includes("new.owner_code := old.owner_code;"));
});

test("owner registered address supports validated optional map coordinates", () => {
  assert.ok(mapCoordinates.includes("add column if not exists latitude double precision"));
  assert.ok(mapCoordinates.includes("add column if not exists longitude double precision"));
  assert.ok(mapCoordinates.includes("latitude between -90 and 90"));
  assert.ok(mapCoordinates.includes("longitude between -180 and 180"));
  assert.ok(profile.includes('field("latitude", "Latitude"'));
  assert.ok(profile.includes('field("longitude", "Longitude"'));
});

test("owner verification review is admin-only, allowlisted and audit logged", () => {
  assert.ok(adminReview.includes("public.admin_review_owner_verification_document"));
  assert.ok(adminReview.includes("security definer"));
  assert.ok(adminReview.includes("public.is_admin() or public.is_director_admin()"));
  assert.ok(adminReview.includes("'under_review','approved','rejected'"));
  assert.ok(adminReview.includes("owner_verification_audit_logs"));
  assert.ok(adminReview.includes("revoke update on table public.owner_verification_documents from authenticated"));
  assert.ok(adminReview.includes("revoke all on function public.admin_review_owner_verification_document(uuid,text,text) from public, anon"));
});

test("owner verification audit log cannot be written directly by authenticated clients", () => {
  assert.ok(auditGrants.includes("revoke all on table public.owner_verification_audit_logs from public, anon, authenticated"));
  assert.ok(auditGrants.includes("grant select on table public.owner_verification_audit_logs to authenticated"));
});
