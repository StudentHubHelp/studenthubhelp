import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const student = await readFile(new URL("../student-dashboard.html", import.meta.url), "utf8");
const owner = await readFile(new URL("../owner-dashboard.html", import.meta.url), "utf8");
const phase6Migration = await readFile(new URL("../supabase/migrations/20261227154110_phase6_gallery_availability_listing.sql", import.meta.url), "utf8");
const css = await readFile(new URL("../dashboard-pro.css", import.meta.url), "utf8");
const system = await readFile(new URL("../dashboard-design-system.css", import.meta.url), "utf8");

test("both dashboard pages opt into the shared design layer", () => {
  assert.match(student, /<body class=["']student-dashboard["']>/);
  assert.match(owner, /<body class=["']owner-dashboard["']>/);
  assert.match(student, /href=["']dashboard-pro\.css["']/);
  assert.match(owner, /href=["']dashboard-pro\.css["']/);
});

test("shared design layer contains the full layout and responsive system", () => {
  for (const token of ["--dp-forest", ".sidebar", ".topbar", ".welcome", ".stat", ".card", "max-width:767px", "focus-visible", "prefers-reduced-motion"]) {
    assert.ok(css.includes(token), `Missing design token or layout rule: ${token}`);
  }
  assert.match(css, /body\.student-dashboard/);
  assert.match(css, /body\.owner-dashboard/);
});

test("student navigation and all existing sections remain present", () => {
  for (const id of ["overview","explore","saved","compare","profile","bookings","reviews","notifications","support"]) {
    assert.match(student, new RegExp(`id=["']section-${id}["']`));
  }
});

test("owner navigation and all existing sections remain present", () => {
  for (const id of ["overview","properties","manage","gallery","bookings","availability","reviews","verification","add-listing","claim","requests","profile"]) {
    assert.match(owner, new RegExp(`id=["']section-${id}["']`));
  }
});

test("existing booking pause and auth safeguards remain present", () => {
  for (const token of ["auth.getSession()", "refreshStudentBookingPause", "onAuthStateChange", "student_bookings"]) assert.ok(student.includes(token), token);
  for (const token of ["auth.getSession()", "refreshOwnerBookingPause", "verification_requests", "uploadGalleryFiles"]) assert.ok(owner.includes(token), token);
});


test("shared design tokens and typography are consistent across dashboards", () => {
  assert.ok(student.includes("dashboard-design-system.css"));
  assert.ok(owner.includes("dashboard-design-system.css"));
  for (const token of ["--shh-ui-forest-900: #0F3C2D", "--shh-ui-amber-500: #E8A33D", "--shh-ui-font-sans", "--shh-ui-radius-lg", "--shh-ui-shadow-md", ".shh-ui-card", ".shh-ui-button-primary", ".shh-ui-field", "Noto Sans Devanagari", "prefers-reduced-motion"]) {
    assert.ok(system.includes(token), "Missing shared design-system token or primitive: " + token);
  }
  assert.ok(student.includes("Noto+Sans+Devanagari"));
  assert.ok(owner.includes("Noto+Sans+Devanagari"));
});


test("student dashboard loads its dedicated screen redesign after the shared layer", async () => {
  const studentUi = await readFile(new URL("../student-dashboard-ui.css", import.meta.url), "utf8");
  assert.ok(student.includes("student-dashboard-ui.css"));
  assert.ok(student.indexOf("dashboard-pro.css") < student.indexOf("student-dashboard-ui.css"));
  assert.ok(!student.includes("student-dashboard-mint-theme"));
  for (const token of [".hero", ".overview-search-field", ".overview-categories", ".overview-category", ".stat", ".toolbar", ".property-grid", "#section-profile", "#section-support", ".bottom-nav", "prefers-reduced-motion"]) {
    assert.ok(studentUi.includes(token), "Missing student screen styling: " + token);
  }
  assert.ok(studentUi.includes("body.student-dashboard"));
});

test("student compare card image markup is closed and all student screens stay wired", () => {
  assert.ok(!student.includes('decoding="async"<h3'));
  for (const token of ["showSection('explore')", "renderSaved()", "renderCompare()", "renderNotifications()", "refreshStudentBookingPause", "student_bookings", "saveProfileBtn"]) {
    assert.ok(student.includes(token), "Missing student dashboard workflow: " + token);
  }
});


test("owner dashboard loads its dedicated screen redesign after the shared layer", async () => {
  const ownerUi = await readFile(new URL("../owner-dashboard-ui.css", import.meta.url), "utf8");
  assert.ok(owner.includes('href="owner-dashboard-ui.css"'));
  assert.ok(owner.indexOf("dashboard-pro.css") < owner.indexOf("owner-dashboard-ui.css"));
  assert.ok(ownerUi.includes("body.owner-dashboard:has(#section-overview)"));
  for (const token of [".sidebar", ".topbar", ".welcome", "#ownerQuickLinks", "#ownerPromo", ".stats", ".stat", ".grid2", ".property-grid", ".gallery", ".upload-box", ".form-grid", ".table-wrap", ".booking-paused-notice", "prefers-reduced-motion"]) {
    assert.ok(ownerUi.includes(token), "Missing owner screen styling: " + token);
  }
});

test("owner dashboard workflows, safeguards and all sections remain wired", () => {
  for (const id of ["overview","properties","manage","gallery","bookings","availability","reviews","verification","add-listing","claim","requests","profile"]) {
    assert.ok(owner.includes('id="section-' + id + '"'), "Missing owner section: " + id);
  }
  for (const token of ["auth.getSession()", "refreshOwnerBookingPause", "verification_requests", "uploadGalleryFiles", "booking-control.js", "ownerOverviewBookingPaused", "ownerBookingsPaused"]) {
    assert.ok(owner.includes(token), "Missing owner workflow safeguard: " + token);
  }
});


test("student dashboard integrations are connected to the authenticated Supabase user", () => {
  assert.match(student, /from\("student_bookings"\)[\s\S]{0,300}\.eq\("student_id",currentUser\.id\)/);
  assert.match(student, /from\("reviews"\)[\s\S]{0,300}\.eq\("student_id",currentUser\.id\)/);
  assert.match(student, /from\("property_reports"\)\.insert\([\s\S]{0,300}reporter_id:currentUser\.id/);
  assert.match(student, /from\("profiles"\)[\s\S]{0,250}\.eq\("id",currentUser\.id\)/);
  assert.match(student, /table:"student_bookings",filter:"student_id=eq\."/);
  assert.match(student, /table:"reviews",filter:"student_id=eq\."/);
  assert.match(student, /kind:"dashboard_support"/);
});

test("student review duplicate lookup matches the database composite uniqueness key", () => {
  assert.match(student, /\.eq\("student_id",currentUser\.id\)\.eq\("property_id",propertyId\)\.eq\("property_type",propertyType\)\.maybeSingle\(\)/);
  assert.match(student, /property_type:propertyType,user_id:currentUser\.id,student_id:currentUser\.id/);
});

test("owner dashboard integrations retain authenticated ownership and row-scoped updates", () => {
  assert.match(owner, /\.from\(table\)[\s\S]{0,200}\.eq\("owner_id",currentUser\.id\)/);
  assert.match(owner, /\.from\("student_bookings"\)[\s\S]{0,400}\.in\([\s\S]{0,180}properties\.map\(p => p\.id\)/);
  assert.match(owner, /\.eq\("property_id",booking\.property_id\)[\s\S]{0,100}\.eq\("property_table",booking\.property_table\)[\s\S]{0,100}\.eq\("status","pending"\)/);
  assert.match(owner, /const role = String\(profile\?\.role[\s\S]{0,500}role !== "owner" \|\| status !== "active"/);
  assert.match(owner, /\.from\("verification_requests"\)[\s\S]{0,700}\.eq\(\s*"owner_id",\s*currentUser\.id\s*\)/);
});

test("owner gallery uploads use secure storage and database-managed image synchronization", () => {
  assert.match(owner, /functions\.invoke\(\s*"secure-property-image-upload"/);
  assert.match(owner, /\.from\("owner_property_images"\)\s*\.insert\(/);
  assert.match(owner, /\.storage\.from\("property-images"\)\.remove\(\[path\]\)/);
  assert.match(owner, /Photo record failed/);
  assert.match(phase6Migration, /sync_owner_gallery_property/);
  assert.match(phase6Migration, /owner_property_images_one_main_per_property_uidx/);
});

test("booking pause fails closed in the shared client control and remains enforced by backend contract", async () => {
  const bookingControl = await readFile(new URL("../js/booking-control.js", import.meta.url), "utf8");
  assert.match(bookingControl, /if \(!db \|\| typeof db\.from !== 'function'\) return false/);
  assert.match(bookingControl, /from\('booking_availability'\)/);
  assert.match(bookingControl, /catch \(error\)[\s\S]{0,220}return false/);
  assert.match(student, /refreshStudentBookingPause/);
  assert.match(owner, /refreshOwnerBookingPause/);
});


test("dashboard pages use isolated brand tokens without global mobile overrides", () => {
  for (const page of [student, owner]) {
    assert.ok(page.includes('href="assets/css/site-theme.css"'));
    assert.ok(!page.includes('href="mobile.css"'));
  }
});

test("student desktop sidebar stays viewport-fixed with independently scrollable navigation and bottom logout", async () => {
  const studentUi = await readFile(new URL("../student-dashboard-ui.css", import.meta.url), "utf8");
  assert.ok(student.includes('class="sidebar fixed inset-y-0 left-0'));
  assert.ok(!student.includes('class="sidebar fixed lg:static'));
  assert.match(studentUi, /@media\s*\(min-width:\s*1024px\)[\s\S]*?body\.student-dashboard #sidebar\s*\{[\s\S]*?position:\s*fixed\s*!important/);
  assert.match(studentUi, /body\.student-dashboard \.main-shell\s*\{[\s\S]*?margin-left:\s*278px\s*!important/);
  assert.match(studentUi, /body\.student-dashboard #sidebar > nav\s*\{[\s\S]*?min-height:\s*0\s*!important[\s\S]*?overflow-y:\s*auto\s*!important/);
  assert.match(studentUi, /body\.student-dashboard #sidebar > div:last-child\s*\{[\s\S]*?margin-top:\s*auto\s*!important/);
});

test("student mobile navigation retains overlay, keyboard dismissal and device-safe controls", async () => {
  const studentUi = await readFile(new URL("../student-dashboard-ui.css", import.meta.url), "utf8");
  assert.ok(student.includes('id="sidebarOverlay"'));
  assert.ok(student.includes('aria-controls="sidebar"'));
  assert.ok(student.includes('aria-expanded="false"'));
  assert.ok(student.includes('e.key==="Escape"'));
  assert.ok(studentUi.includes("env(safe-area-inset-bottom)"));
  assert.ok(studentUi.includes("font-size:16px!important"));
  assert.ok(studentUi.includes("min-height:44px!important"));
});

test("owner mobile navigation supports overlay, Escape, scroll lock and accessible menu state", async () => { // Covers the real Owner menu trigger and state synchronization.
  const ownerUi = await readFile(new URL("../owner-dashboard-ui.css", import.meta.url), "utf8");
  assert.ok(owner.includes('id="ownerSidebarOverlay"'));
  assert.ok(owner.includes('aria-controls="sidebar"'));
  assert.ok(owner.includes('aria-expanded="false"'));
  assert.ok(owner.includes('event.key === "Escape"'));
  assert.ok(owner.includes('ownerMobileMenuButton.setAttribute("aria-expanded"'));
  assert.ok(owner.includes('ownerMobileMenuButton.setAttribute("aria-expanded", "true")'));
  assert.ok(owner.includes('ownerMobileMenuButton.setAttribute("aria-expanded", "false")'));
  assert.ok(owner.includes('document.body.classList.toggle("owner-sidebar-open"'));
  assert.ok(ownerUi.includes(".owner-sidebar-overlay"));
  assert.ok(ownerUi.includes("body.owner-sidebar-open"));
  assert.ok(ownerUi.includes("prefers-reduced-motion"));
});
