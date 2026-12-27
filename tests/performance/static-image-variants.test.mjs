import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";

const categories = ["hostel", "tiffin", "library", "cafe", "bookstore"];
const finderPages = ["pg-finder.html", "tiffin-finder.html", "library-finder.html", "cafe-finder.html", "bookstore-finder.html"];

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

test("finder hero image sets are flat, idempotent, and retain JPEG fallback", async () => {
  for (const page of finderPages) {
    const source = await readFile(page, "utf8");
    assert.doesNotMatch(source, /image-set\([^;]*image-set\(/i, page + " must not contain nested image-set()");
    assert.match(source, /image-set\([^;]*herobanner\.webp[^;]*herobanner\.jpg/i, page + " must retain WebP and JPEG options");
  }
});

test("visible logo images use optimized WebP while favicon and OG metadata remain PNG", async () => {
  const source = await readFile("index.html", "utf8");
  assert.match(source, /<img[^>]+logo-optimized\.webp/i);
  assert.match(source, /rel=["']icon["'][^>]+logo\.png/i);
  assert.match(source, /property=["']og:image["'][^>]+logo\.png/i);
});


test("optimized logo image tags remain valid in key public and account pages", async () => {
  for (const page of ["auth.html", "partner.html", "contact-us.html", "404.html", "student-dashboard.html"]) {
    const source = await readFile(page, "utf8");
    assert.doesNotMatch(source, /loading="lazy\s+decoding=/, page + " has a malformed lazy/decoding attribute");
    assert.doesNotMatch(source, /decoding="async"\\s*<(?:strong|span|div|h[1-6]|p|a)\\b/i, page + " has an unclosed image tag before the next element");
    assert.doesNotMatch(source, /decoding="async"[A-Za-z]/i, page + " has image text inside an unclosed tag");
    const logoTags = [...source.matchAll(/<img\b[^>]*logo-optimized\.webp[^>]*>/gi)].map(match => match[0]);
    for (const tag of logoTags) {
      assert.match(tag, /\bsrc=["'][^"']+["']/i, page + " logo image needs a quoted source");
      assert.doesNotMatch(tag, /<(?:strong|span|div|h[1-6])\b/i, page + " logo image tag must close before following markup");
    }
  }
});
