import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const student = await readFile(new URL("../student-dashboard.html", import.meta.url), "utf8");
const owner = await readFile(new URL("../owner-dashboard.html", import.meta.url), "utf8");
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
