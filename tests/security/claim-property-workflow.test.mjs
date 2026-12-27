import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("Owner Dashboard uses public property URL and the complete claim form, never an internal property ID", async () => {
  const owner = await read("../../owner-dashboard.html");
  for (const id of ["claimPropertyName", "claimPropertyUrl", "claimName", "claimEmail", "claimPhone", "claimAddress", "claimProofType", "claimProofFile", "claimMessage"]) {
    assert.match(owner, new RegExp('id="' + id + '"'));
  }
  assert.doesNotMatch(owner, /claimPropertyId|claimPropertyType/);
  assert.match(owner, /submit_owner_claim_request/);
  assert.match(owner, /claim-ownership-proofs/);
  assert.doesNotMatch(owner, /from\(["']claim_requests["']\)\s*\.insert/);
});

test("Public property details routes claims into the unified Owner Dashboard form", async () => {
  const property = await read("../../property-details.html");
  const owner = await read("../../owner-dashboard.html");
  assert.match(property, /claimPropertyButton/);
  assert.match(property, /studenthub_claim_prefill/);
  assert.match(property, /owner-dashboard\.html\?section=claim/);
  assert.match(owner, /studenthub_claim_prefill/);
  assert.match(owner, /claimPropertyUrl/);
  assert.match(owner, /claimProofFile/);
});

test("Admin claim decisions use one RPC for both approval and rejection", async () => {
  const admin = await read("../../admin/src/components/PlatformControlViews.tsx");
  assert.match(admin, /admin_review_claim_request/);
  assert.match(admin, /p_action:\s*action/);
  assert.match(admin, /createSignedUrl\(path, 300\)/);
  assert.doesNotMatch(admin, /admin_approve_claim_request/);
  assert.doesNotMatch(admin, /from\(['"]claim_requests['"]\)\.update/);
});

test("claim request types include claimant contact and private evidence metadata", async () => {
  const types = await read("../../admin/src/types.ts");
  for (const field of ["property_url", "owner_email", "owner_address", "proof_path", "proof_type"]) {
    assert.match(types, new RegExp(field));
  }
});

test("migration maps only supported singular property types and validates the StudentHubHelp URL", async () => {
  const migration = await read("../../supabase/migrations/20261227193000_claim_property_workflow.sql");
  assert.match(migration, /hostel.*tiffin.*library.*cafe.*bookstore/is);
  assert.ok(migration.includes("studenthubhelp\\.in"), "migration must escape the StudentHubHelp hostname in its URL validation");
  assert.match(migration, /No matching property was found/i);
  assert.match(migration, /owner_id is null/i);
});

test("ownership evidence is private, bounded, MIME-restricted, and owner/admin scoped", async () => {
  const migration = await read("../../supabase/migrations/20261227193000_claim_property_workflow.sql");
  assert.match(migration, /'claim-ownership-proofs',[\s\S]*?false[\s\S]*?10485760/i);
  assert.match(migration, /application\/pdf.*image\/jpeg.*image\/png/i);
  assert.match(migration, /claim_proof_owner_upload/i);
  assert.match(migration, /private\.is_active_owner\(\)/i);
  assert.match(migration, /or public\.is_admin\(\)/i);
  assert.match(migration, /Ownership proof is missing; approval is blocked/i);
});

test("legacy claim-review RPC entry points are revoked in favour of the unified review RPC", async () => {
  const migration = await read("../../supabase/migrations/20261227193000_claim_property_workflow.sql");
  assert.match(migration, /admin_review_claim_request/i);
  assert.match(migration, /revoke all on function public\.admin_approve_claim_request/i);
  assert.match(migration, /revoke all on function public\.approve_claim_request/i);
  assert.match(migration, /revoke all on function public\.reject_claim_request/i);
  assert.match(migration, /revoke all on function public\.process_owner_claim/i);
});

test("exposed claim RPCs are invoker wrappers and privileged implementations stay in the private schema", async () => {
  const migration = await read("../../supabase/migrations/20261227195500_claim_rpc_private_implementations.sql");
  assert.match(migration, /create or replace function private\.submit_owner_claim_request_impl/i);
  assert.match(migration, /create or replace function private\.admin_review_claim_request_impl/i);
  assert.match(migration, /create or replace function public\.submit_owner_claim_request[\s\S]*?security invoker/i);
  assert.match(migration, /create or replace function public\.admin_review_claim_request[\s\S]*?security invoker/i);
  assert.match(migration, /if auth\.uid\(\) is null/i);
  assert.match(migration, /if not public\.is_admin\(\)/i);
  assert.match(migration, /revoke insert,update,delete on public\.claim_requests from authenticated/i);
  assert.match(migration, /drop policy if exists owner_insert_own_claim_requests/i);
});

test("legacy property layout no longer inserts claims directly", async () => {
  const layout = await read("../../_layouts/property.html");
  assert.match(layout, /claimPropertyName/);
  assert.match(layout, /claimPropertyUrl/);
  assert.match(layout, /claimOwnerEmail/);
  assert.match(layout, /claimOwnerAddress/);
  assert.match(layout, /claimProofFile/);
  assert.match(layout, /submit_owner_claim_request/);
  assert.doesNotMatch(layout, /from\(['"]claim_requests['"]\)\s*\.insert/);
});

test("canonical generated property pages use the shared claim handoff and contain no direct claim table writes", async () => {
  const page = await read("../../properties/hostel/5-f-2-hostel-talwandi-kota-kota/index.html");
  assert.match(page, /claimPropertyButton/);
  assert.match(page, /studenthub_claim_prefill/);
  assert.doesNotMatch(page, /claim_requests/);
});

test("legacy property URLs resolve to active canonical listings or a safe finder fallback", async () => {
  const redirects = JSON.parse(await read("../../property-url-redirects.json"));
  assert.equal(redirects["/properties/hostel/rn-pg-relax-gurugram-imt-manesar-sikar/"].slug, "rn-pg-relax-gurugram-imt-manesar-gurugram");
  assert.equal(redirects["/properties/hostel/pg-in-imt-manesar-gurugram-imt-manesar-sikar/"].slug, "pg-in-imt-manesar-gurugram-imt-manesar-gurugram");
  assert.equal(redirects["/properties/hostel/ambawat-boys-pg-in-sector-31-gurugram-gurgaon-sector-31-sikar/"].slug, "ambawat-boys-pg-in-sector-31-gurugram-gurgaon-sector-31-gurugram");
  assert.equal(redirects["/properties/hostel/shree-om-residency-new-rajeev-gandhi-nagar-instrumentation-limited-colony-sikar/"].redirectTo, "/pg-finder.html");
  const generator = await read("../../scripts/generate-property-pages.mjs");
  assert.match(generator, /buildLegacyFinderRedirectHtml/);
});
