import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("public listing cache keys include the database-maintained category version", async () => {
  const source = await read("../../supabase/functions/public-listings-cache/index.ts");
  assert.match(source, /get_public_listing_cache_versions/);
  assert.ok(source.includes("const key = `${CACHE_KEY_PREFIX}:${category}:v${version}`;"));
  assert.match(source, /getCategoryRows\(key, cacheVersions\?\.\[key\] \?\? null\)/);
  assert.match(source, /cache: "BYPASS"/);
  assert.match(source, /max-age=0, s-maxage=0, must-revalidate/);
});

test("database invalidation covers inserts, updates and deletes for all public categories", async () => {
  const sql = await read("../../supabase/migrations/20261227065259_public_listing_cache_invalidation.sql");
  for (const table of ["hostels", "tiffins", "libraries", "cafes", "bookstores"]) {
    assert.match(sql, new RegExp(`after insert or update or delete on public\\.${table}`, "i"));
  }
  assert.match(sql, /create or replace function public\.get_public_listing_cache_versions\(\)/i);
  assert.match(sql, /grant execute on function public\.get_public_listing_cache_versions\(\) to anon, authenticated/i);
  assert.match(sql, /alter table private\.public_listing_cache_versions enable row level security/i);
  assert.match(sql, /revoke all on table private\.public_listing_cache_versions from public, anon, authenticated/i);
  assert.equal((sql.match(/for each statement execute function private\.bump_public_listing_cache_version\(\)/gi) || []).length, 5);
  assert.doesNotMatch(sql, /for each row execute function private\.bump_public_listing_cache_version/gi);
});
