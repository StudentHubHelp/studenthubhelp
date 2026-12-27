import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("cache invalidation migration keeps version counters private and RLS enabled", async () => {
  const sql = await read("../../supabase/migrations/20261227065259_public_listing_cache_invalidation.sql");
  assert.match(sql, /create schema if not exists private/i);
  assert.match(sql, /create table if not exists private\.public_listing_cache_versions/i);
  assert.match(sql, /alter table private\.public_listing_cache_versions enable row level security/i);
  assert.match(sql, /revoke all on table private\.public_listing_cache_versions\s+from public, anon, authenticated, service_role/i);
  assert.match(sql, /category text primary key check \(category in \('hostel', 'tiffin', 'library', 'cafe', 'bookstore'\)\)/i);
  assert.match(sql, /version bigint not null default 1 check \(version > 0\)/i);
});

test("all five listing tables increment version counters on insert, update, and delete", async () => {
  const sql = await read("../../supabase/migrations/20261227065259_public_listing_cache_invalidation.sql");
  const tables = ["hostels", "tiffins", "libraries", "cafes", "bookstores"];
  for (const table of tables) {
    const trigger = new RegExp(
      "after insert or update or delete on public\\." + table + "\\s+for each statement execute function private\\.bump_public_listing_cache_version\\(\\)",
      "i",
    );
    assert.match(sql, trigger, "Missing statement-level cache invalidation trigger for " + table);
  }
  assert.match(sql, /returns trigger[\s\S]*security definer[\s\S]*set search_path = ''/i);
});

test("public cache-version RPC exposes only counters through a hardened security-definer function", async () => {
  const sql = await read("../../supabase/migrations/20261227065259_public_listing_cache_invalidation.sql");
  assert.match(sql, /create or replace function public\.get_public_listing_cache_versions\(\)/i);
  assert.match(sql, /returns jsonb[\s\S]*stable[\s\S]*security definer[\s\S]*set search_path = ''/i);
  assert.match(sql, /jsonb_object_agg\(category, version\)/i);
  assert.match(sql, /from private\.public_listing_cache_versions/i);
  assert.match(sql, /grant execute on function public\.get_public_listing_cache_versions\(\)\s+to anon, authenticated, service_role/i);
  assert.doesNotMatch(sql, /grant select on table private\.public_listing_cache_versions/i);
});
