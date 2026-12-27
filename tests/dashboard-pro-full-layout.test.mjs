import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const student = await readFile(new URL("../student-dashboard.html", import.meta.url), "utf8");
const owner = await readFile(new URL("../owner-dashboard.html", import.meta.url), "utf8");
const css = await readFile(new URL("../dashboard-pro.css", import.meta.url), "utf8");

test("both dashboard pages opt into the shared design layer", () => {
  assert.match(student, /<body class=["']student-dashboard["']>/);
  assert.match(owner, /<body class=["']owner-dashboard["']>/);
  assert.match(student, /href=["']dashboard-pro\.css["']/);
  assert.match(owner, /href=["']dashboard-pro\.css["']/);
});

test("shared design layer contains the full layout and responsive system", () => {
  for (const token of ["--shh-dp-green", ".sidebar", ".topbar", ".welcome", ".stat", ".card", "max-width:767px", "focus-visible", "prefers-reduced-motion"]) {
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
