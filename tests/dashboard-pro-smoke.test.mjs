import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const student = await readFile(new URL("../student-dashboard.html", import.meta.url), "utf8");
const owner = await readFile(new URL("../owner-dashboard.html", import.meta.url), "utf8");
const design = await readFile(new URL("../dashboard-pro.css", import.meta.url), "utf8");
const studentIdMigration = await readFile(new URL("../supabase/migrations/20261229051145_add_permanent_student_codes_and_record_links.sql", import.meta.url), "utf8");
const studentIdGuardMigration = await readFile(new URL("../supabase/migrations/20261229051500_guard_student_code_profile_updates.sql", import.meta.url), "utf8");
const studentIdPermanenceMigration = await readFile(new URL("../supabase/migrations/20261229052000_enforce_student_code_permanence_for_all_updates.sql", import.meta.url), "utf8");

test("both dashboards load the shared Dashboard Pro stylesheet", () => {
  assert.match(student, /href=["']dashboard-pro\.css["']/);
  assert.match(owner, /href=["']dashboard-pro\.css["']/);
});

test("student dashboard preserves its current screen inventory", () => {
  for (const id of ["overview","explore","saved","compare","profile","bookings","reviews","notifications","support"]) {
    assert.match(student, new RegExp(`id=[\"']section-${id}[\"']`));
  }
});

test("owner dashboard preserves its current screen inventory", () => {
  for (const id of ["overview","properties","manage","gallery","bookings","availability","reviews","verification","add-listing","claim","requests","profile"]) {
    assert.match(owner, new RegExp("id=[\\\"']section-" + id + "[\\\"']"));
  }
});

test("student auth, role routing, bookings pause, reviews and support remain wired", () => {
  for (const token of ['auth.getSession()', 'role==="admin"', 'role==="owner"', 'student_bookings', 'reviews', 'property_reports', 'refreshStudentBookingPause', 'onAuthStateChange']) {
    assert.ok(student.includes(token), `Missing student workflow token: ${token}`);
  }
});

test("owner auth, role/status routing, property, gallery and verification workflows remain wired", () => {
  for (const token of ['auth.getSession()', 'role === "admin"', 'role === "student"', 'loadProperties', 'uploadGalleryFiles', 'verification_requests', 'property_views', 'refreshOwnerBookingPause']) {
    assert.ok(owner.includes(token), `Missing owner workflow token: ${token}`);
  }
});

test("shared design is dashboard-scoped and responsive/accessibility aware", () => {
  assert.ok(design.includes("body.student-dashboard"));
  assert.ok(design.includes("body.owner-dashboard"));
  assert.ok(design.includes("@keyframes dpSectionIn"));
  assert.ok(design.includes("@keyframes dpGlow"));
  assert.ok(design.includes("@keyframes dpPulse"));
  assert.ok(design.includes("@media(max-width:767px)"));
  assert.ok(design.includes("prefers-reduced-motion"));
  assert.ok(design.includes("focus-visible"));
});

test("student and owner dashboard titles remain descriptive and private", () => {
  assert.ok(student.includes("<title>Student Dashboard | StudentHubHelp</title>"));
  assert.ok(owner.includes("<title>Owner Dashboard | StudentHubHelp</title>"));
  assert.ok(student.includes('<meta name="robots" content="noindex,nofollow,noarchive">'));
  assert.ok(owner.includes('<meta name="robots" content="noindex,nofollow,noarchive">'));
  assert.doesNotMatch(student.split("<title>")[1]?.split("</title>")[0] || "", /best/i);
  assert.doesNotMatch(owner.split("<title>")[1]?.split("</title>")[0] || "", /best/i);
});


test("student dashboard displays the permanent SH student code in both profile locations", () => {
  assert.match(student, /id=["']topStudentCode["']/);
  assert.match(student, /student_id,student_code,created_at/);
  assert.match(student, /profileStudentId.*Student ID:/);
  assert.match(student, /topStudentCode.*Student ID:/);
  assert.match(student, /currentProfile\?\.student_code/);
});

test("student bookings and support requests carry the server-linked student code", () => {
  assert.match(student, /Student ID: \$\{escapeHtml\(currentProfile\?\.student_code/);
  assert.match(student, /Student ID: \$\{currentProfile\?\.student_code/);
  assert.match(student, /studentCode:currentProfile\?\.student_code/);
});

test("student code migration protects uniqueness, permanence and server-side generation", () => {
  assert.match(studentIdMigration, /create sequence if not exists public\.student_code_seq/i);
  assert.match(studentIdMigration, /profiles_student_code_unique_idx/i);
  assert.match(studentIdMigration, /create or replace function private\.assign_student_code/i);
  assert.match(studentIdMigration, /create trigger zz_assign_student_code/i);
  assert.match(studentIdMigration, /new\.student_code is distinct from old\.student_code/i);
  assert.match(studentIdMigration, /create trigger zz_sync_student_booking_code/i);
  assert.match(studentIdMigration, /create trigger zz_sync_property_report_student_code/i);
  assert.match(studentIdMigration, /revoke all on sequence public\.student_code_seq from public, anon, authenticated/i);
});


test("student ID immutability trigger also fires when only student_code is updated", () => {
  assert.match(studentIdGuardMigration, /before update of student_id, student_code on public\.profiles/i);
  assert.match(studentIdGuardMigration, /execute function private\.prevent_student_id_self_change/i);
});


test("student codes remain immutable for every profile writer after assignment", () => {
  assert.match(studentIdPermanenceMigration, /old\.student_code is not null[\s\S]*new\.student_code is distinct from old\.student_code/i);
  assert.match(studentIdPermanenceMigration, /new\.student_code := old\.student_code/i);
  assert.match(studentIdPermanenceMigration, /old\.student_code is null/i);
});
