import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const component = await readFile(new URL("../admin/src/components/OwnerManagementView.tsx", import.meta.url), "utf8");
const app = await readFile(new URL("../admin/src/App.tsx", import.meta.url), "utf8");
const modal = await readFile(new URL("../admin/src/components/Owner360ProfileModal.tsx", import.meta.url), "utf8");
const reviewPanel = await readFile(new URL("../admin/src/components/OwnerVerificationReviewPanel.tsx", import.meta.url), "utf8");
const notesPanel = await readFile(new URL("../admin/src/components/OwnerAdminNotesPanel.tsx", import.meta.url), "utf8");
const ownerEditPanel = await readFile(new URL("../admin/src/components/Owner360EditModal.tsx", import.meta.url), "utf8");
const advancedPropertyModal = await readFile(new URL("../admin/src/components/AdvancedPropertyModal.tsx", import.meta.url), "utf8");
const ownerUpdateMigration = await readFile(new URL("../supabase/migrations/20261229100000_admin_update_owner_360_profile_with_audit.sql", import.meta.url), "utf8");
const notesMigration = await readFile(new URL("../supabase/migrations/20261229081836_owner_admin_notes_private_rpc.sql", import.meta.url), "utf8");
const smokeWorkflow = await readFile(new URL("../.github/workflows/dashboard-pro-smoke.yml", import.meta.url), "utf8");
const loader = await readFile(new URL("../admin/src/lib/supabase.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261229081128_admin_owner_360_secure_read.sql", import.meta.url), "utf8");
const statusMigration = await readFile(new URL("../supabase/migrations/20261229081658_admin_owner_account_security_activity.sql", import.meta.url), "utf8");
const statusGuardMigration = await readFile(new URL("../supabase/migrations/20261229081800_harden_owner_status_input.sql", import.meta.url), "utf8");

test("Admin Owner directory is a separate view and keeps Student directory routing intact", () => {
  assert.match(app, /OwnerManagementView/);
  assert.match(app, /currentTab === 'owners'/);
  assert.match(app, /currentTab ===[\s\S]*?'students'/);
  assert.match(component, /Owner ID/);
  assert.match(component, /Business/);
});

test("Owner directory reads profile details and verification through existing admin RLS", () => {
  assert.match(component, /from\('owner_profile_details'\)\.select\('\*'\)/);
  assert.match(component, /from\('owner_verification_documents'\)\.select\('owner_id,status'\)/);
  assert.match(component, /createSignedUrl\(value, 15 \* 60\)/);
  assert.match(component, /owner-profile-media/);
});

test("Owner listing counts use exact owner_id links and never phone matching", () => {
  assert.match(component, /String\(property\.owner_id \|\| ''\) === String\(owner\.id\)/);
  assert.doesNotMatch(component, /normalizePhone|phone.*===.*phone/i);
});

test("Owner directory supports ID, name, business, contact, city, category, status and verification filters", () => {
  for (const field of ["owner.owner_code", "owner.full_name", "owner.details?.business_name", "owner.phone", "owner.email", "cityFilter", "categoryFilter", "statusFilter", "verificationFilter"]) {
    assert.ok(component.includes(field), "Missing owner directory search/filter field: " + field);
  }
});


test("Owner 360 opens from the dedicated Owner directory and renders identity and business overview", () => {
  assert.match(app, /handleOpenOwner360/);
  assert.match(app, /fetchAdminOwner360Profile/);
  assert.match(modal, /Owner 360° Profile/);
  assert.match(modal, /Personal identity/);
  assert.match(modal, /Business identity/);
  assert.match(modal, /Linked property summary/);
  assert.match(modal, /Profile Photo|profile_photo_url/);
  assert.match(modal, /business_logo_url/);
});

test("Owner 360 reads private profile media through short-lived signed URLs", () => {
  assert.match(loader, /admin_get_owner_360/);
  assert.match(loader, /owner-profile-media/);
  assert.match(loader, /createSignedUrl\(value, 15 \* 60\)/);
});

test("Owner 360 backend is admin-only, read-only and uses exact owner_id property links", () => {
  assert.match(migration, /public\.is_director_admin\(\) or public\.is_admin\(\)/);
  assert.match(migration, /set search_path = ''/);
  assert.match(migration, /revoke all on function public\.admin_get_owner_360\(uuid\) from public, anon/i);
  assert.match(migration, /grant execute on function public\.admin_get_owner_360\(uuid\) to authenticated/i);
  assert.match(migration, /where h\.owner_id = p_owner_id/);
  assert.match(migration, /where t\.owner_id = p_owner_id/);
  assert.match(migration, /where l\.owner_id = p_owner_id/);
  assert.match(migration, /where c\.owner_id = p_owner_id/);
  assert.match(migration, /where b\.owner_id = p_owner_id/);
  assert.doesNotMatch(modal, /password/i);
});


test("Owner 360 includes personal, business, contact and registered address sections", () => {
  for (const field of ["Personal information", "Date of birth", "Gender", "About owner", "Business information", "Established year", "Business description", "Address & location", "Address line 1", "PIN code", "Latitude", "Longitude", "Preferred contact", "Alternate phone", "WhatsApp"]) {
    assert.ok(modal.includes(field), "Missing Owner 360 detail: " + field);
  }
});

test("Owner verification panel supports preview, audit trail and reviewed decisions", () => {
  assert.match(modal, /OwnerVerificationReviewPanel/);
  assert.match(reviewPanel, /Preview private document/);
  assert.match(reviewPanel, /Reject & request re-upload/);
  assert.match(reviewPanel, /Verification audit history/);
  assert.match(reviewPanel, /Mark under review/);
  assert.match(reviewPanel, /onReviewDocument\(id, status, note\)/);
});

test("Owner verification panel supports private preview and audited review decisions", () => {
  assert.match(modal, /OwnerVerificationReviewPanel/);
  assert.match(loader, /owner-verification-documents/);
  assert.match(loader, /createSignedUrl\(path, 15 \* 60\)/);
  assert.match(loader, /admin_review_owner_verification_document/);
  assert.match(app, /handleReviewOwnerDocument/);
  assert.match(reviewPanel, /Preview private document/);
  assert.match(reviewPanel, /Reject & request re-upload/);
  assert.match(reviewPanel, /Verification audit history/);
  assert.match(reviewPanel, /Mark under review/);
});


test("Owner 360 lists exact linked properties and supports public, map and Admin management links", () => {
  assert.match(modal, /Owner properties/);
  assert.match(modal, /properties\/.*publicType/);
  assert.match(modal, /View listing/);
  assert.match(modal, /google_maps_url/);
  assert.match(modal, /onOpenProperty\(property\)/);
  assert.match(app, /fetchAdminOwnerPropertyForEdit/);
  assert.match(migration, /where h\.owner_id = p_owner_id/);
});


test("Owner account security actions use an Admin-only audited RPC", () => {
  assert.match(loader, /admin_set_owner_account_status/);
  assert.match(app, /handleSetOwnerAccountStatus/);
  assert.match(app, /window\.confirm/);
  assert.match(modal, /Suspend owner/);
  assert.match(modal, /Reactivate owner/);
  assert.match(modal, /Activity history/);
  assert.match(statusMigration, /create or replace function public\.admin_set_owner_account_status/);
  assert.match(statusMigration, /security_audit_log/);
  assert.match(statusMigration, /revoke all on function public\.admin_set_owner_account_status/);
  assert.match(statusGuardMigration, /p_status is null or p_status not in/);
});

test("Owner Admin notes are private, audited and support follow-ups and editing", () => {
  assert.match(loader, /admin_list_owner_notes/);
  assert.match(loader, /admin_save_owner_note/);
  assert.match(modal, /OwnerAdminNotesPanel/);
  assert.match(app, /handleSaveOwnerNote/);
  assert.match(notesPanel, /Internal note/);
  assert.match(notesPanel, /Follow-up/);
  assert.match(notesPanel, /Support remark/);
  assert.match(notesPanel, /Pin this note/);
  assert.match(notesPanel, /Edit/);
  assert.match(notesMigration, /alter table public\.owner_admin_notes enable row level security/);
  assert.match(notesMigration, /revoke all on table public\.owner_admin_notes from anon, authenticated/);
  assert.match(notesMigration, /public\.is_admin\(\) or public\.is_director_admin\(\)/);
  assert.match(notesMigration, /security_audit_log/);
});

test("Production verification checks the deployed Admin Owner 360 bundle and key panels", () => {
  assert.match(smokeWorkflow, /https:\/\/studenthubhelp\.in\/admin\//);
  assert.match(smokeWorkflow, /Owner 360/);
  assert.match(smokeWorkflow, /Owner properties/);
  assert.match(smokeWorkflow, /Admin notes/);
  assert.match(smokeWorkflow, /Reject & request re-upload/);
  assert.match(smokeWorkflow, /admin_bundle_owner360/);
});

test("Owner 360 Manage loads the exact linked property by owner, table and ID", () => {
  assert.match(loader, /fetchAdminOwnerPropertyForEdit/);
  assert.match(loader, /allowedTables: PropertyType\[\] = \['hostels', 'tiffins', 'libraries', 'cafes', 'bookstores'\]/);
  assert.match(loader, /\.eq\('id', propertyId\)/);
  assert.match(loader, /\.eq\('owner_id', ownerId\)/);
  assert.match(app, /fetchAdminOwnerPropertyForEdit\(/);
  assert.doesNotMatch(app, /This linked property is not available in the current Admin property dataset/);
  assert.match(modal, /onClick=\{\(\) => onOpenProperty\(property\)\}/);
  assert.match(app, /resultTable = String\(\(result as any\)\._source_table/);
  assert.match(app, /readOnlyFields=\{owner360Target/);
  assert.match(app, /readOnlyFields=\{owner360Target \? \['owner_id'\]/);
  assert.match(advancedPropertyModal, /readOnlyFields\.includes\(field\)/);
  assert.match(advancedPropertyModal, /property-editor-spatial-overlay fixed inset-0 z-\[900\]/);
});

test("Owner 360 Edit Owner saves approved fields through a protected RPC", () => {
  assert.match(modal, /Edit Owner/);
  assert.match(modal, /Owner360EditModal/);
  assert.match(app, /handleSaveOwner360Edit/);
  assert.match(loader, /admin_update_owner_360/);
  assert.match(ownerEditPanel, /Personal & contact/);
  assert.match(ownerEditPanel, /Business identity/);
  assert.match(ownerEditPanel, /Address & map location/);
  assert.match(ownerEditPanel, /Owner ID, login email, role, account status, verification decisions and credentials cannot be changed/);
  assert.match(ownerUpdateMigration, /public\.is_director_admin\(\) or public\.is_admin\(\)/);
  assert.match(ownerUpdateMigration, /'full_name','phone','address','property'/);
  assert.match(ownerUpdateMigration, /'date_of_birth'.*'business_name'/s);
  assert.match(ownerUpdateMigration, /owner_profile_updated/);
  assert.match(ownerUpdateMigration, /revoke all on function public\.admin_update_owner_360\(uuid,jsonb,jsonb\) from public, anon/);
});
