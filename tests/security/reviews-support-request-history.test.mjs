import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const student = await readFile(new URL("../../student-dashboard.html", import.meta.url), "utf8");
const owner = await readFile(new URL("../../owner-dashboard.html", import.meta.url), "utf8");
const migration = await readFile(
  new URL("../../supabase/migrations/20261227180000_reviews_support_request_history.sql", import.meta.url),
  "utf8",
);

test("Student review eligibility and duplicate protection remain intact", () => {
  assert.match(migration, /reviews_one_per_student_property_idx/);
  assert.match(migration, /students_can_insert_own_booked_reviews/);
  assert.match(migration, /drop policy if exists reviews_owner_insert_owned_property/i);
  assert.match(migration, /drop policy if exists reviews_owner_update_owned_property/i);
  assert.match(student, /e\.code==="23505"\?"You have already submitted a review/);
  assert.match(student, /from\("reviews"\)\.insert/);
});

test("Owner replies are separate from Student reviews and restricted to owned published properties", () => {
  assert.match(migration, /create table public\.owner_review_responses/i);
  assert.match(migration, /private\.owner_owns_property\(property_id, property_table\)/i);
  assert.match(migration, /lower\(coalesce\(r\.status,''\)\) = 'published'/i);
  assert.match(migration, /revoke all privileges on table public\.owner_review_responses from anon, authenticated/i);
  assert.match(owner, /async function saveOwnerReviewResponse/);
  assert.match(owner, /from\("owner_review_responses"\)/);
  assert.doesNotMatch(owner, /function saveOwnerReview\(/);
  assert.doesNotMatch(owner, /onclick="saveOwnerReview\(\)"/);
  assert.match(student, /from\("owner_review_responses"\)/);
  assert.match(owner, /font-size:16px;[^`]*Write a helpful/);
  assert.match(owner, /color:#b45309;font-size:14px;" role="img" aria-label=/);
  assert.match(owner, /color:var\(--shh-brand-muted\);font-size:9px;">Submitted:/);
  assert.match(student, /role="img" aria-label="\$\{Math\.round\(rating\)\} out of 5 stars"/);
});

test("Student support requests and status transitions have private history", () => {
  assert.match(migration, /students_select_own_support_reports/i);
  assert.match(migration, /revoke all privileges on table public\.property_reports from anon/i);
  assert.match(migration, /create table public\.property_report_status_history/i);
  assert.match(migration, /trg_property_report_status_history/i);
  assert.match(migration, /property_report_status_history_reporter_select/i);
  assert.match(student, /async function loadSupportHistory/);
  assert.match(student, /from\("property_report_status_history"\)/);
  assert.match(student, /scheduleSupportHistoryRefresh/);
});

test("Processed listing requests are archived before the existing delete workflow removes them", () => {
  assert.match(migration, /create table public\.owner_listing_request_history/i);
  assert.match(migration, /before delete on public\.listing_requests/i);
  assert.match(migration, /pg_catalog\.to_jsonb\(old\)/i);
  assert.match(owner, /from\("owner_listing_request_history"\)/);
  assert.match(owner, /Processed Listing History/);
});

test("Claim and verification requests remain visible with admin notes; bookings are untouched", () => {
  assert.match(owner, /from\("claim_requests"\)/);
  assert.match(owner, /from\("verification_requests"\)/);
  assert.match(owner, /Admin note:/);
  assert.doesNotMatch(migration, /student_bookings/i);
});
