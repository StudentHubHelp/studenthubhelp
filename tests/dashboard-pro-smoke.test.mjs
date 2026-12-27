import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const student = await readFile(new URL("../student-dashboard.html", import.meta.url), "utf8");
const owner = await readFile(new URL("../owner-dashboard.html", import.meta.url), "utf8");
const design = await readFile(new URL("../dashboard-pro.css", import.meta.url), "utf8");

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
  assert.match(design, /body\.student-dashboard/);
  assert.match(design, /body\\.owner-dashboard/);\n  assert.match(design, /@keyframes dpSectionIn/);\n  assert.match(design, /@keyframes dpGlow/);\n  assert.match(design, /@keyframes dpPulse/);
  assert.match(design, /@media\(max-width:767px\)/);
  assert.match(design, /prefers-reduced-motion/);
  assert.match(design, /focus-visible/);
});
