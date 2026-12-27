import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("property hydration reuses the server-rendered H1 node", async () => {
  const source = await read("../../property-details.html");
  assert.match(source, /const renderedMarkup='<section class="hero-card">/);
  assert.match(source, /const staticTitle=app\.querySelector\('\.skeleton-title-text'\)/);
  assert.match(source, /renderedTitle\.replaceWith\(staticTitle\)/);
  assert.match(source, /app\.replaceChildren\(\.\.\.Array\.from\(renderRoot\.childNodes\)\)/);
  assert.match(source, /staticTitle\.textContent=name/);
});

test("property page generator keeps social preview PNG but uses the optimized WebP favicon", async () => {
  const source = await read("../../scripts/generate-property-pages.mjs");
  assert.match(source, /<link rel="icon" type="image\/webp" href="\/logo-optimized\.webp">/);
  assert.match(source, /<link rel="shortcut icon" type="image\/webp" href="\/logo-optimized\.webp">/);
  assert.match(source, /<link rel="apple-touch-icon" href="\/logo\.png">/);
  assert.match(source, /og:image:secure_url/);
  assert.match(source, /ogImage/);
  assert.match(source, /logo\.png/);
});

test("non-home performance pages use optimized favicon without changing social preview", async () => {
  for (const path of ["../../property-details.html", "../../explore-listings.html", "../../global-search.html"]) {
    const source = await read(path);
    assert.match(source, /<link rel="icon" type="image\/webp" href="\/logo-optimized\.webp">/);
    assert.match(source, /<link rel="apple-touch-icon" href="\/logo\.png/);
    assert.match(source, /og:image/);
    assert.match(source, /logo\.png/);
    assert.doesNotMatch(source, /<link rel="icon"[^>]*href="\/logo\.png/);
    assert.doesNotMatch(source, /<link rel="shortcut icon"[^>]*href="\/logo\.png/);
  }
});
