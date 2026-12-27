import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("public service worker caches only allowlisted same-origin assets", async () => {
  const source = await read("../../service-worker.js");
  assert.match(source, /studenthubhelp-static-v7/);
  assert.match(source, /\/assets\/css\/site-header\.css/);
  assert.match(source, /\/js\/site-header\.js/);
  assert.match(source, /url\.origin !== self\.location\.origin/);
  assert.match(source, /url\.pathname\.startsWith\("\/admin\/"\)/);
  assert.match(source, /url\.pathname\.startsWith\("\/auth\/"\)/);
  assert.match(source, /url\.pathname\.startsWith\("\/functions\/"\)/);
  assert.match(source, /CACHE_FIRST_ASSETS\.includes\(url\.pathname\)/);
  assert.match(source, /NETWORK_FIRST_ASSETS\.includes\(url\.pathname\)/);
  assert.match(source, /key\.startsWith\("studenthubhelp-static-"\) && key !== CACHE_NAME/);
  assert.doesNotMatch(source, /keys\.filter\(\(key\) => key !== CACHE_NAME\)/);
  assert.match(source, /cache\.put\(url\.pathname, response\.clone\(\)\)/);
});

test("public pages register the root service worker without changing page UI", async () => {
  const source = await read("../../performance.js");
  assert.match(source, /navigator\.serviceWorker\.register\("\/service-worker\.js", \{ scope: "\/" \}\)/);
  assert.match(source, /window\.location\.pathname\.startsWith\("\/admin\/"\)/);
});
