import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const config = await readFile(new URL("../admin/src/lib/supabase.ts", import.meta.url), "utf8");
const url = config.match(/SUPABASE_URL\s*=\s*["']([^"']+)["']/)?.[1]?.replace(/\/+$/, "");
const anonKey = config.match(/SUPABASE_ANON_KEY\s*=\s*["']([^"']+)["']/)?.[1];
assert.ok(url, "Supabase URL must exist in the shared admin client config");
assert.ok(anonKey, "Supabase anon key must exist in the shared admin client config");

const commonHeaders = {
  apikey: anonKey,
  Authorization: `Bearer ${anonKey}`,
  Origin: "https://studenthubhelp.in",
};

const categories = ["hostel", "tiffin", "library", "cafe", "bookstore"];

for (const category of categories) {
  const cacheUrl = new URL(url + "/functions/v1/public-listings-cache");
  cacheUrl.searchParams.set("category", category);
  cacheUrl.searchParams.set("page", "1");
  cacheUrl.searchParams.set("page_size", "25");

  const firstResponse = await fetch(cacheUrl, {
    headers: commonHeaders,
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(firstResponse.status, 200, category + " cache first request returned HTTP " + firstResponse.status);
  const first = await firstResponse.json();
  assert.equal(first.schemaVersion, 1);
  assert.ok(Array.isArray(first.listings?.[category]), category + " listings must be an array");
  assert.equal(first.pagination?.[category]?.page, 1);
  assert.equal(first.pagination?.[category]?.pageSize, 25);
  assert.ok(
    ["MISS", "HIT"].includes(first.cache?.[category]),
    category + " first request must use Redis rather than bypassing it",
  );

  const secondResponse = await fetch(cacheUrl, {
    headers: commonHeaders,
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(secondResponse.status, 200, category + " cache second request returned HTTP " + secondResponse.status);
  const second = await secondResponse.json();
  assert.equal(second.cache?.[category], "HIT", category + " second request must be served from Upstash Redis");
}

const uploadForm = new FormData();
uploadForm.set("scope", "listing");
uploadForm.set("file", new Blob(["not an image"], { type: "text/html" }), "payload.html");
const uploadResponse = await fetch(`${url}/functions/v1/secure-property-image-upload`, {
  method: "POST",
  headers: commonHeaders,
  body: uploadForm,
  signal: AbortSignal.timeout(15000),
});
assert.ok(
  [401, 403].includes(uploadResponse.status),
  `Anonymous upload must be rejected before processing; got HTTP ${uploadResponse.status}`,
);

process.stdout.write("Live Edge Function smoke tests passed: all five category caches MISS/HIT and anonymous upload rejection.\n");
