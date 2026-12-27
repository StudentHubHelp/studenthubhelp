import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("public listings pagination keeps each fetched batch in scope through page termination", async () => {
  const source = await readFile(new URL("../../supabase/functions/public-listings-cache/index.ts", import.meta.url), "utf8");
  assert.match(source, /let batch: Record<string, unknown>\[\];[\s\S]*?const payload: unknown = await response\.json\(\);[\s\S]*?batch = payload as Record<string, unknown>\[\];[\s\S]*?rows\.push\(\.\.\.batch\);[\s\S]*?if \(batch\.length < PAGE_SIZE\) break;/);
  assert.doesNotMatch(source, /const batch = await response\.json\(\);[\s\S]{0,500}if \(batch\.length < PAGE_SIZE\) break;/);
});
