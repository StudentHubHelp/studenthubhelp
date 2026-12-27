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

const cacheUrl = new URL(`${url}/functions/v1/public-listings-cache`);
cacheUrl.searchParams.set("category", "hostel");
cacheUrl.searchParams.set("page", "1");
cacheUrl.searchParams.set("page_size", "25");

const firstResponse = await fetch(cacheUrl, {
  headers: commonHeaders,
  signal: AbortSignal.timeout(15000),
});
assert.equal(firstResponse.status, 200, `Public listing cache first request returned HTTP ${firstResponse.status}`);
assert.match(
  firstResponse.headers.get("cache-control") || "",
  /max-age=0, s-maxage=0, must-revalidate/i,
  "Dynamic listing responses must not remain stale in browser/CDN HTTP caches",
);
const first = await firstResponse.json();
assert.equal(first.schemaVersion, 1);
assert.ok(Array.isArray(first.listings?.hostel));

const secondResponse = await fetch(cacheUrl, {
  headers: commonHeaders,
  signal: AbortSignal.timeout(15000),
});
assert.equal(secondResponse.status, 200, `Public listing cache second request returned HTTP ${secondResponse.status}`);
const second = await secondResponse.json();
assert.equal(second.cache?.hostel, "HIT", "Second request must be served from Upstash Redis");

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

process.stdout.write("Live Edge Function smoke tests passed: public cache MISS/HIT path and anonymous upload rejection.\n");
