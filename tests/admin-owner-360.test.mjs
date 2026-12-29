import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const component = await readFile(new URL("../admin/src/components/OwnerManagementView.tsx", import.meta.url), "utf8");
const app = await readFile(new URL("../admin/src/App.tsx", import.meta.url), "utf8");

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
