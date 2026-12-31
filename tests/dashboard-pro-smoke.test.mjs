import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const student = await readFile(new URL("../student-dashboard.html", import.meta.url), "utf8");
const owner = await readFile(new URL("../owner-dashboard.html", import.meta.url), "utf8");
const design = await readFile(new URL("../dashboard-pro.css", import.meta.url), "utf8");
const studentIdMigration = await readFile(new URL("../supabase/migrations/20261229051145_add_permanent_student_codes_and_record_links.sql", import.meta.url), "utf8");
const studentIdGuardMigration = await readFile(new URL("../supabase/migrations/20261229051409_guard_student_code_profile_updates.sql", import.meta.url), "utf8");
const studentIdPermanenceMigration = await readFile(new URL("../supabase/migrations/20261229051454_enforce_student_code_permanence_for_all_updates.sql", import.meta.url), "utf8");
const adminStudentReadMigration = await readFile(new URL("../supabase/migrations/20261229053000_admin_student_360_secure_read.sql", import.meta.url), "utf8");
const adminStudentDirectoryMigration = await readFile(new URL("../supabase/migrations/20261229053500_admin_student_directory_secure_list.sql", import.meta.url), "utf8");
const adminStudentEditMigration = await readFile(new URL("../supabase/migrations/20261229054000_admin_update_student_360_profile_with_audit.sql", import.meta.url), "utf8");
const adminStudentFixMigration = await readFile(new URL("../supabase/migrations/20261229054100_fix_admin_update_student_360_return_payload.sql", import.meta.url), "utf8");
const adminModal = await readFile(new URL("../admin/src/components/UserProfileModal.tsx", import.meta.url), "utf8");
const adminAvatarPreview = await readFile(new URL("../admin/src/components/StudentAvatarPreview.tsx", import.meta.url), "utf8");
const adminUsers = await readFile(new URL("../admin/src/components/UserManagementView.tsx", import.meta.url), "utf8");
const adminApp = await readFile(new URL("../admin/src/App.tsx", import.meta.url), "utf8");
const adminSupabase = await readFile(new URL("../admin/src/lib/supabase.ts", import.meta.url), "utf8");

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


test("Student 360 read RPC is restricted to authenticated admins and keeps avatars private", () => {
  assert.match(adminStudentReadMigration, /security definer/i);
  assert.match(adminStudentReadMigration, /public\.is_director_admin\(\) or public\.is_admin\(\)/i);
  assert.match(adminStudentReadMigration, /revoke all on function public\.admin_get_student_360\(uuid\) from public, anon/i);
  assert.match(adminStudentReadMigration, /bucket_id = 'student-avatars'/i);
  assert.match(adminStudentReadMigration, /create policy admin_read_student_avatars/i);
});

test("admin student directory returns permanent IDs and secure profile photo paths", () => {
  assert.match(adminStudentDirectoryMigration, /student_code/);
  assert.match(adminStudentDirectoryMigration, /student_profile_details/);
  assert.match(adminUsers, /u\.student_code/);
  assert.match(adminUsers, /u\.avatar_url/);
  assert.match(adminUsers, /ID pending/);
  assert.match(adminUsers, /Filter by name, Student ID/);
  assert.match(adminSupabase, /createSignedUrl\(avatarPath, 15 \* 60\)/);
});

test("Student 360 profile uses exact student relationships and displays complete details", () => {
  assert.match(adminModal, /String\(b\.student_id\) === String\(user\.id\)/);
  assert.match(adminModal, /String\(r\.student_id \|\| r\.user_id\) === String\(user\.id\)/);
  for (const field of ["college_institute","coaching_institute","preferred_study_city","preferred_budget","email_confirmed_at","phone_confirmed_at","studentReports","saved_properties","comparisons","studentActivity"]) {
    assert.ok(adminModal.includes(field), `Missing Student 360 field: ${field}`);
  }
  assert.match(adminModal, /student360Profile\?\.avatar_url/);
  assert.match(adminModal, /Copy Student ID/);
});

test("admin student profile editing is allowlisted, audited and cannot change permanent Student ID", () => {
  assert.match(adminStudentEditMigration, /public\.is_director_admin\(\) or public\.is_admin\(\)/i);
  assert.match(adminStudentEditMigration, /'full_name',\s*'phone',\s*'address'/);
  assert.match(adminStudentEditMigration, /student_profile_updated/);
  assert.match(adminStudentEditMigration, /admin_activity_logs/);
  assert.doesNotMatch(adminStudentEditMigration, /student_code\s*=/i);
  assert.match(adminStudentFixMigration, /revoke all on function public\.admin_update_student_360/i);
  assert.match(adminApp, /handleSaveStudentProfile/);
  assert.match(adminModal, /Save Changes/);
});


test("admin student avatars open a shared accessible full-size preview without exposing public storage", () => {
  assert.match(adminUsers, /setPreviewImage\(\{ src: u\.avatar_url/);
  assert.match(adminUsers, /event\.stopPropagation\(\)/);
  assert.match(adminUsers, /<StudentAvatarPreview/);
  assert.match(adminModal, /student360Profile\?\.avatar_url \|\| user\.avatar_url/);
  assert.match(adminModal, /setIsPhotoPreviewOpen\(true\)/);
  assert.match(adminModal, /<StudentAvatarPreview/);
  assert.match(adminAvatarPreview, /role="dialog"/);
  assert.match(adminAvatarPreview, /aria-modal="true"/);
  assert.match(adminAvatarPreview, /event\.key === 'Escape'/);
  assert.match(adminAvatarPreview, /onClick=\{onClose\}/);
  assert.match(adminAvatarPreview, /object-contain/);
  assert.match(adminAvatarPreview, /z-\[700\]/);
  assert.doesNotMatch(adminAvatarPreview, /createPublicUrl|publicUrl/i);
});


test("student dashboard defers the five-table Explore catalog until the user opens Explore", () => {
  const init = student.match(/async function init\(\)\s*\{[\s\S]*?\n\}/)?.[0] || "";
  assert.ok(init.includes("loadBookings()"));
  assert.ok(init.includes("loadReviews()"));
  assert.doesNotMatch(init, /loadExploreProperties\(\)/);
  assert.match(student, /if\(section===\"explore\"\)loadExploreProperties\(\)/);
});

test("student profile, collections and preferences hydrate concurrently after account identity is confirmed", () => {
  const accountLoader = student.match(/async function loadAccount\(\)\s*\{[\s\S]*?\n\}/)?.[0] || "";
  assert.match(accountLoader, /Promise\.all\(\[/);
  for (const loader of ["loadStudentProfileDetails()", "loadStudentCollections(true)", "loadStudentPreferences(true)"]) {
    assert.ok(accountLoader.includes(loader), `Missing concurrent startup loader: ${loader}`);
  }
});

test("owner first paint avoids duplicate OwnerProfile loading and defers secondary panels", () => {
  assert.match(owner, /async function loadProperties\(refreshRelated=true,refreshProfile=true\)/);
  const init = owner.match(/async function init\(\)\s*\{[\s\S]*?\n\}/)?.[0] || "";
  assert.match(init, /loadProperties\(false,false\)/);
  assert.match(init, /void Promise\.all\(\[/);
  assert.doesNotMatch(init, /await Promise\.all\(\[\s*loadBookings\(\)/);
});

test("owner startup reuses the profile already fetched and authorized by checkAuth", () => {
  const init = owner.match(/async function init\(\)\s*\{[\s\S]*?\n\}/)?.[0] || "";
  assert.match(owner, /async function loadProfile\(refresh=true\)/);
  assert.match(init, /loadProfile\(false\)/);
});

test("owner mobile navigation replaces the hamburger and preserves access to all dashboard sections", () => {
  assert.doesNotMatch(owner, /id="ownerMobileMenuButton"/);
  assert.match(owner, /id="ownerMobileMoreButton"/);
  for (const section of ["overview","properties","bookings","profile"]) {
    assert.match(owner, new RegExp(`data-owner-mobile-section="${section}"`));
  }
  assert.match(owner, /function openOwnerMobileSidebar\(\)/);
  assert.match(owner, /ownerMobileMenuButton\?\.addEventListener\("click"/);
  assert.match(owner, /class="owner-mobile-nav"/);
  assert.match(owner, /data-section="verification"/);
  assert.match(owner, /data-section="add-listing"/);
  assert.match(owner, /data-section="claim"/);
  assert.match(owner, /data-section="requests"/);
});

test("owner mobile sidebar overlay does not blur the dashboard", async () => {
  const ui = await readFile(new URL("../owner-dashboard-ui.css", import.meta.url), "utf8");
  assert.match(ui, /backdrop-filter:none!important/);
  assert.match(ui, /owner-mobile-nav/);
  assert.match(ui, /env\(--safe-area-inset-bottom\)|env\(safe-area-inset-bottom\)/);
  assert.match(ui, /\.mobile-menu\{display:none!important\}/);
});
