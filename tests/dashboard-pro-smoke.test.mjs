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
  assert.match(student, /<title>Student Dashboard \\| StudentHubHelp<\\/title>/);
  assert.match(owner, /<title>Owner Dashboard \\| StudentHubHelp<\\/title>/);
  assert.match(student, /<meta name=["']robots["'] content=["']noindex,nofollow,noarchive["']/);
  assert.match(owner, /<meta name=["']robots["'] content=["']noindex,nofollow,noarchive["']/);
  assert.doesNotMatch(student.match(/<title>[\\s\\S]*?<\\/title>/)?.[0] || "", /best/i);
  assert.doesNotMatch(owner.match(/<title>[\\s\\S]*?<\\/title>/)?.[0] || "", /best/i);
});
