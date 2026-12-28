import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Script } from "node:vm";

const owner = await readFile(new URL("../../owner-dashboard.html", import.meta.url), "utf8");
const addListing = await readFile(new URL("../../add-listing.html", import.meta.url), "utf8");
const migration = await readFile(
  new URL("../../supabase/migrations/20261227154110_phase6_gallery_availability_listing.sql", import.meta.url),
  "utf8",
);
const availabilityMigration = await readFile(new URL("../../supabase/migrations/20261228123215_add_category_availability_capacity_fields.sql", import.meta.url), "utf8");
const propertyDetails = await readFile(new URL("../../property-details.html", import.meta.url), "utf8");

test("owner gallery keeps exactly one main image and syncs property image fields", () => {
  assert.match(migration, /owner_property_images_one_main_per_property_uidx/);
  assert.match(migration, /enforce_owner_gallery_single_main/);
  assert.match(migration, /restore_owner_gallery_main_after_change/);
  assert.match(migration, /sync_owner_gallery_property/);
  assert.match(owner, /Boolean\(img\.is_main\)/);
  assert.match(owner, /update\(\{is_main:true\}\)/);
  assert.doesNotMatch(owner, /const propertyPatch = isFirst/);
});

test("owner gallery deletion is restricted to the owner's own upload paths", () => {
  assert.match(owner, /function canOwnerDeleteGalleryImage/);
  assert.match(owner, /parts\[0\]!==String\(currentUser\?\.id/);
  assert.match(owner, /parts\[1\]==="listing"/);
  assert.match(owner, /parts\[1\]===String\(p\.table\)/);
  assert.match(migration, /private\.owner_owns_property\(\(storage\.foldername\(name\)\)\[3\]/);
  assert.match(migration, /private\.is_active_owner\(\)/);
});

test("complete Add Listing form is the single owner entry point", () => {
  assert.match(owner, /window\.location\.href='add-listing\.html'/);
  assert.doesNotMatch(owner, /getElementById\("listingForm"\)/);
  assert.match(addListing, /owner-dashboard\.html/);
  assert.match(addListing, /image_paths:\s*\[\]/);
  assert.match(addListing, /payload\.image_paths = uploadedImagePaths\.slice\(\)/);
  assert.ok(addListing.indexOf("const selectedAmenities") < addListing.indexOf("const categoryDetails"));
});

test("category-specific listing data is validated and persisted", () => {
  for (const label of [
    "Total beds",
    "Available beds",
    "Weekly plan price",
    "Daily plan price",
    "Available seats",
    "Cafe seating capacity",
    "Books and services",
  ]) {
    assert.ok(addListing.includes(label), "missing category detail: " + label);
  }
  assert.match(migration, /validate_owner_listing_request/);
  assert.match(migration, /listing_requests_owner_pending_identity_uidx/);
  assert.match(migration, /image_paths text\[\]/);
  assert.match(migration, /weekly_plan/);
  assert.match(migration, /available_seats/);
  assert.match(migration, /total_beds/);
  assert.match(migration, /attach_admin_listing_request_assets/);
  assert.match(migration, /pg_advisory_xact_lock\(18473921\)/);
  assert.match(migration, /gen_random_uuid\(\)::text/);
  assert.match(migration, /nextval\(pg_get_serial_sequence\('public\.bookstores', 'id'\)::regclass\)/);
  assert.match(migration, /manual_listing_request_id/);
  assert.match(migration, /parse_listing_image_urls/);
  assert.match(migration, /-- Safely read legacy JSON image arrays/);
  assert.match(migration, /NOT EXISTS \([\s\S]{0,250}existing\.image_url = imgs\.url/);
});

test("all five categories expose owner-editable availability with safe integer limits", () => {
  assert.match(owner, /const integerFields = \["total_beds","available_beds","seating_capacity","available_seats","daily_meal_capacity","available_meal_slots","total_stock","available_stock"\]/);
  assert.match(owner, /Enter both total beds and available beds/);
  assert.match(owner, /Enter both seating capacity and available seats/);
  assert.match(owner, /Enter both daily meal capacity and available meal slots/);
  assert.match(owner, /Enter both total stock and available stock/);
  assert.match(owner, /Daily Meal Capacity/);
  assert.match(owner, /Available Meal Slots/);
  assert.match(owner, /Total Stock/);
  assert.match(owner, /Available Stock/);
  assert.match(owner, /Available Seats/);
  assert.match(propertyDetails, /function subscribePropertyRealtime/);
  assert.match(propertyDetails, /refreshPropertyFromDatabase/);
  for (const field of ["available_seats", "daily_meal_capacity", "available_meal_slots", "total_stock", "available_stock"]) {
    assert.match(availabilityMigration, new RegExp("add column if not exists " + field));
  }
  assert.match(availabilityMigration, /available_stock <= total_stock/);
  assert.match(availabilityMigration, /available_meal_slots <= daily_meal_capacity/);
});

test("public Storage object listing is removed without making owner deletion unrestricted", () => {
  assert.match(migration, /DROP POLICY IF EXISTS "master_admin_storage_select"/);
  assert.match(migration, /CREATE POLICY "master_admin_storage_select"\s+ON storage\.objects FOR SELECT TO authenticated\s+USING \(bucket_id = 'property-images' AND is_admin\(\)\);/);
  assert.match(migration, /DROP POLICY IF EXISTS "property images public read"/);
  assert.match(migration, /CREATE POLICY "owner_delete_property_images_active_owner"/);
  assert.match(migration, /storage\.foldername\(name\)\)\[1\].*auth\.uid/s);
  assert.match(migration, /owner_owns_property/);
  assert.doesNotMatch(migration, /\b(?:delete from|truncate|drop table)\b/i);
});

test("owner and public Add Listing inline JavaScript parses", () => {
  for (const [filename, html] of [["owner-dashboard.html", owner], ["add-listing.html", addListing]]) {
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
    for (const [index, match] of scripts.entries()) {
      const attributes = match[1] || "";
      if (/\bsrc\s*=/.test(attributes) || /type\s*=\s*["']application\/ld\+json["']/i.test(attributes)) continue;
      assert.doesNotThrow(
        () => new Script(match[2], { filename: `${filename} inline script ${index + 1}` }),
        `${filename} inline script ${index + 1} must be syntactically valid`,
      );
    }
  }
});
