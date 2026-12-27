import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const edgeRoot = new URL("../../supabase/functions/", import.meta.url);
const read = path => readFile(new URL(path, edgeRoot), "utf8");

test("Edge Function Supabase clients do not persist or auto-refresh user sessions", async () => {
  for (const file of ["email-unsubscribe/index.ts", "brevo-unsubscribe-webhook/index.ts", "job-worker/index.ts"]) {
    const source = await read(file);
    assert.match(source, /persistSession:\s*false/);
    assert.match(source, /autoRefreshToken:\s*false/);
    assert.doesNotMatch(source, /localStorage|sessionStorage/);
  }
});

test("request handlers do not keep per-user sessions in module-level browser storage", async () => {
  for (const file of ["email-unsubscribe/index.ts", "brevo-unsubscribe-webhook/index.ts", "public-listings-cache/index.ts", "job-worker/index.ts"]) {
    const source = await read(file);
    assert.doesNotMatch(source, /localStorage|sessionStorage/);
    assert.doesNotMatch(source, /Map\s*<\s*string\s*,\s*.*user/i);
  }
});
