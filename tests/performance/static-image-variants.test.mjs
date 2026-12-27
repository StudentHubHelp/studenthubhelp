import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";

const categories = ["hostel", "tiffin", "library", "cafe", "bookstore"];

test("AVIF and WebP category variants exist and are smaller than original PNGs", async () => {
  for (const category of categories) {
    const source = await stat(category + "-banner.png");
    const avif = await stat("assets/optimized/avif45/" + category + "-banner.avif");
    const webp = await stat("assets/optimized/q50/" + category + "-banner.webp");
    assert.ok(avif.size < source.size, category + " AVIF must be smaller than PNG");
    assert.ok(webp.size < source.size, category + " WebP must be smaller than PNG");
  }
});

test("homepage category banners prefer AVIF and WebP but keep original PNG fallback", async () => {
  const source = await readFile("js/homepage.js", "utf8");
  for (const category of categories) {
    assert.ok(source.includes("/assets/optimized/avif45/" + category + "-banner.avif"));
    assert.ok(source.includes("/assets/optimized/q50/" + category + "-banner.webp"));
    assert.ok(source.includes("/" + category + "-banner.png"));
  }
});

test("visible logo images use optimized WebP while favicon and OG metadata remain PNG", async () => {
  const source = await readFile("index.html", "utf8");
  assert.match(source, /<img[^>]+logo-optimized\.webp/i);
  assert.match(source, /rel=["']icon["'][^>]+logo\.png/i);
  assert.match(source, /property=["']og:image["'][^>]+logo\.png/i);
});
