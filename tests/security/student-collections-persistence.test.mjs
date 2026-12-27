import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const student = await readFile(new URL("../../student-dashboard.html", import.meta.url), "utf8");
const migration = await readFile(
  new URL("../../supabase/migrations/20261227143508_student_saved_compare_persistence.sql", import.meta.url),
  "utf8",
);

test("saved properties and comparisons are account-scoped database collections", () => {
  assert.match(migration, /create table public\.student_saved_properties/i);
  assert.match(migration, /create table public\.student_property_comparisons/i);
  assert.match(migration, /primary key \(user_id, property_table, property_id\)/i);
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /user_id = \(select auth\.uid\(\)\)/i);
  assert.match(migration, /lower\(coalesce\(p\.role,''\)\) = 'student'/i);
  assert.match(migration, /revoke all privileges on table public\.student_saved_properties from anon, authenticated/i);
  assert.match(migration, /grant select, insert, delete on table public\.student_saved_properties to authenticated/i);
});

test("comparison limit is enforced by a serialized database trigger", () => {
  assert.match(migration, /pg_advisory_xact_lock/i);
  assert.match(migration, /existing_count >= 3/i);
  assert.match(migration, /using errcode = '23514'/i);
  assert.match(migration, /before insert on public\.student_property_comparisons/i);
});

test("both collection tables are published for account-scoped realtime updates", () => {
  assert.match(migration, /alter publication supabase_realtime add table public\.student_saved_properties/i);
  assert.match(migration, /alter publication supabase_realtime add table public\.student_property_comparisons/i);
});

test("student dashboard migrates only user-scoped local collections and syncs from Supabase", () => {
  assert.match(student, /safeStorageGet\(studentStorageKey\("saved"\)\)/);
  assert.match(student, /collections_migrated/);
  assert.match(student, /student_saved_properties/);
  assert.match(student, /student_property_comparisons/);
  assert.match(student, /async function loadStudentCollections/);
  assert.match(student, /async function refreshStudentCollectionsFromCloud/);
  assert.match(student, /user_id:currentUser\.id/);
  assert.doesNotMatch(student, /safeStorageGet\("shh_student_saved"\)/);
  assert.doesNotMatch(student, /safeStorageGet\("shh_student_compare"\)/);
});

test("student saved and compare UI preserves unavailable references and uses backend writes", () => {
  assert.match(student, /async function toggleSaved/);
  assert.match(student, /async function toggleCompare/);
  assert.match(student, /async function clearCompare/);
  assert.match(student, /renderUnavailableCollectionCard/);
  assert.match(student, /up to 3 properties/);
  assert.match(student, /table:"student_saved_properties"/);
  assert.match(student, /table:"student_property_comparisons"/);
});
