import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("root service worker caches only the public homepage and optimized brand assets", async () => {
  const source = await read("../../service-worker.js");
  assert.match(source, /studenthubhelp-static-v8/);
  assert.match(source, /\/logo-optimized\.webp/);
  assert.match(source, /\/icon-192x192\.png/);
  assert.doesNotMatch(source, /\/logo\.png/);
  assert.match(source, /const PUBLIC_OFFLINE_NAVIGATION_PATHS = new Set\(\["\/", OFFLINE_URL\]\)/);
  assert.match(source, /url\.origin !== self\.location\.origin/);
  assert.match(source, /url\.pathname\.startsWith\("\/admin\/"\)/);
  assert.match(source, /url\.pathname\.startsWith\("\/auth\/"\)/);
  assert.match(source, /url\.pathname\.startsWith\("\/functions\/"\)/);
  assert.match(source, /CACHE_FIRST_ASSETS\.includes\(url\.pathname\)/);
  assert.match(source, /NETWORK_FIRST_ASSETS\.includes\(url\.pathname\)/);
  assert.match(source, /key\.startsWith\("studenthubhelp-static-"\) && key !== CACHE_NAME/);
  assert.doesNotMatch(source, /keys\.filter\(\(key\) => key !== CACHE_NAME\)/);
  assert.match(source, /cache\.put\(url\.pathname, response\.clone\(\)\)/);

  const navigation = source.match(/if \(request\.mode === "navigate"\) \{([\s\S]*?)\n  \}/)?.[1] || "";
  assert.ok(navigation, "Navigation handler must exist");
  assert.match(navigation, /PUBLIC_OFFLINE_NAVIGATION_PATHS\.has\(url\.pathname\)/);
  assert.match(navigation, /if \(isPublicHome && response\.ok && response\.type === "basic"\)/);
  assert.match(navigation, /const cached = isPublicHome \? await caches\.match\(OFFLINE_URL\) : null/);
  assert.match(navigation, /Cache-Control/);
  assert.doesNotMatch(navigation, /cache\.put\(OFFLINE_URL, copy\)/);
});

test("public pages register the root service worker without changing page UI", async () => {
  const source = await read("../../performance.js");
  assert.match(source, /navigator\.serviceWorker\.register\("\/service-worker\.js", \{ scope: "\/" \}\)/);
  assert.match(source, /window\.location\.pathname\.startsWith\("\/admin\/"\)/);
});
