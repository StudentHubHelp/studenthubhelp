import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const owner = await readFile(new URL("../../owner-dashboard.html", import.meta.url), "utf8");
const migration = await readFile(
  new URL("../../supabase/migrations/20261227142857_owner_property_editor_integrity.sql", import.meta.url),
  "utf8",
);

test("hostel room_types is edited and saved as a text array", () => {
  assert.match(owner, /textareaField\("Room Types \(comma separated\)","room_types",Array\.isArray\(p\.room_types\) \? p\.room_types\.join\(", "\) : p\.room_types\)/);
  assert.match(owner, /const arrayFields = \["room_types"\]/);
  assert.ok(owner.includes("value.split(/[,;\\n]/)"), "room types should split on comma, semicolon, or newline");
  assert.match(owner, /value = unique\.size \? \[\.\.\.unique\.values\(\)\] : null/);
});

test("bookstore competitive_books is saved as a nullable boolean", () => {
  assert.match(owner, /bool\("Competitive Books","competitive_books",p\.competitive_books\)/);
  assert.match(owner, /"stationery","competitive_books"/);
});

test("owner numeric fields validate finite values, ranges and capacity relationships", () => {
  assert.match(owner, /Number\.isFinite\(parsed\)/);
  assert.match(owner, /Number\.isInteger\(parsed\)/);
  assert.match(owner, /Latitude must be between -90 and 90/);
  assert.match(owner, /Longitude must be between -180 and 180/);
  assert.match(owner, /Available beds cannot exceed total beds/);
  assert.match(owner, /Available seats cannot exceed seating capacity/);
});

test("owner save confirms that an owned row was actually updated", () => {
  assert.match(owner, /\.eq\("owner_id",currentUser\.id\)\s*\.select\("id"\)\s*\.maybeSingle\(\)/);
  assert.match(owner, /No matching owned property was updated/);
});

test("database migration enforces and validates category capacity and price checks", () => {
  for (const name of [
    "hostels_owner_bed_capacity_check",
    "hostels_owner_costs_nonnegative_check",
    "tiffins_owner_prices_nonnegative_check",
    "libraries_owner_seat_capacity_check",
    "libraries_owner_fees_nonnegative_check",
    "cafes_owner_seating_nonnegative_check",
  ]) {
    assert.match(migration, new RegExp(name));
  }
  assert.match(migration, /validate constraint/i);
  assert.doesNotMatch(migration, /\b(?:delete from|truncate|drop table)\b/i);
});
