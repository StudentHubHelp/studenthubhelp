import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../../supabase/functions/public-listings-cache/index.ts", import.meta.url), "utf8");

test("public listings pagination keeps each fetched batch in scope through page termination", () => {
  assert.match(source, /let batch: Record<string, unknown>\[\];[\s\S]*?const payload: unknown = await response\.json\(\);[\s\S]*?batch = payload as Record<string, unknown>\[\];[\s\S]*?rows\.push\(\.\.\.batch\);[\s\S]*?if \(batch\.length < PAGE_SIZE\) break;/);
  assert.doesNotMatch(source, /const batch = await response\.json\(\);[\s\S]{0,500}if \(batch\.length < PAGE_SIZE\) break;/);
});

test("missing Redis configuration bypasses cache and keeps public reads available from Supabase", () => {
  assert.match(source, /if \(!REDIS_URL \|\| !REDIS_TOKEN \|\| version === null\) \{[\s\S]*?cache: "BYPASS"/);
  assert.match(source, /if \(!SUPABASE_URL \|\| !SUPABASE_KEY\)/);
  assert.doesNotMatch(source, /if \(!SUPABASE_URL \|\| !SUPABASE_KEY \|\| !REDIS_URL \|\| !REDIS_TOKEN\)/);
});

test("Redis read and write failures retain the Supabase fallback path", () => {
  assert.match(source, /Redis read failed; falling back to Supabase/);
  assert.match(source, /Redis write failed; returning fresh Supabase data/);
});
