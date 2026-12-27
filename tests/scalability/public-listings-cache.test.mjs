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


test("Redis cache transfers use a bounded timeout suitable for large listing payloads", () => {
  const redisStart = source.indexOf("async function redisCommand");
  assert.notEqual(redisStart, -1, "Redis command helper must exist");
  const redisEnd = source.indexOf("\n}\n", redisStart);
  assert.notEqual(redisEnd, -1, "Redis command helper must close");
  const redisBlock = source.slice(redisStart, redisEnd + 2);
  assert.match(redisBlock, /AbortSignal\.timeout\(5000\)/);
  assert.doesNotMatch(redisBlock, /AbortSignal\.timeout\(1500\)/);
  assert.match(source, /failureThreshold: 3, resetTimeoutMs: 15000/);
});

test("live cache smoke test covers all five categories and requires a second-request HIT", async () => {
  const smoke = await readFile(new URL("../../scripts/smoke-test-edge-functions.mjs", import.meta.url), "utf8");
  assert.match(smoke, /const categories = \["hostel", "tiffin", "library", "cafe", "bookstore"\]/);
  assert.match(smoke, /second\.cache\?\.\[category\], "HIT"/);
  assert.match(smoke, /first\.pagination\?\.\[category\]\?\.pageSize/);
});
