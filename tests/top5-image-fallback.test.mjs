import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("property details uses a CSS category placeholder instead of a category-banner photo", async () => {
  const source = await read("../property-details.html");
  const match = source.match(/function categoryBanner\(name,compact\)\{[^\n]+/);
  assert.ok(match, "categoryBanner function must exist");
  assert.match(match[0], /PHOTO NOT PROVIDED/);
  assert.match(match[0], /category-banner-mark/);
  assert.doesNotMatch(match[0], /<img|cfg\.banner/);
});

test("global search requests no category banner when a listing has no real image", async () => {
  const source = await read("../global-search.html");
  const imageFunction = source.match(/function imageFromRecord\(r\)\{[\s\S]*?\n\}/);
  assert.ok(imageFunction, "imageFromRecord function must exist");
  assert.match(imageFunction[0], /return '';/);
  assert.doesNotMatch(imageFunction[0], /hostel-banner\.png|tiffin-banner\.png|library-banner\.png|cafe-banner\.png|bookstore-banner\.png/);
  const cardFunction = source.match(/function createCard\(r\)\{[\s\S]*?\n\}/);
  assert.ok(cardFunction, "createCard function must exist");
  assert.match(cardFunction[0], /const imageMarkup=image\?/);
  assert.match(cardFunction[0], /this\.remove\(\)/);
  assert.doesNotMatch(cardFunction[0], /hostel-banner\.png|tiffin-banner\.png|library-banner\.png|cafe-banner\.png|bookstore-banner\.png/);
});

test("Top 5 cards use lightweight placeholders for listings without photos", async () => {
  const source = await read("../scripts/generate-top5-pages.mjs");
  assert.match(source, /const image = firstImage\(row\);/);
  assert.match(source, /property-image-placeholder/);
  assert.match(source, /imageMarkup \+ '<\/a>'/);
  assert.doesNotMatch(source, /firstImage\(row\) \|\| category\.banner/);
  assert.match(source, /loading="lazy" decoding="async" width="640" height="420"/);
});
