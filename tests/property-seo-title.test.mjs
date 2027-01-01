import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildPropertySeoTitle } from "../scripts/property-seo-title.mjs";

test("property title keeps the requested name/category/city/brand formula at 60 characters", () => {
  const title = buildPropertySeoTitle("Bright Future Boys Hostel", "Hostel", "Sikar");
  assert.equal(title, "Bright Future Boys Hostel | Hostel in Sikar | StudentHubHelp");
  assert.equal(title.length, 60);
});

test("long property names are shortened only in the SEO title", () => {
  const title = buildPropertySeoTitle("A Very Long Student Accommodation Property Name That Exceeds The Google Title Length", "Tiffin", "Sikar");
  assert.ok(title.length <= 60);
  assert.match(title, /\| Tiffin in Sikar \| StudentHubHelp$/);
  assert.match(title, /…/);
});

test("long city labels are safely shortened while preserving category and brand", () => {
  const title = buildPropertySeoTitle("A Hostel", "Bookstore", "A Very Long City Name That Exceeds The SEO Title Limit");
  assert.ok(title.length <= 60);
  assert.match(title, /\| Bookstore in .+… \| StudentHubHelp$/);
});

test("property detail defaults no longer contain Best and runtime uses the same formula", async () => {
  const source = await readFile(new URL("../property-details.html", import.meta.url), "utf8");
  assert.doesNotMatch(source, /Best Property Details/);
  assert.match(source, /function buildPropertySeoTitle\(/);
  assert.match(source, /buildPropertySeoTitle\(name,\(\{hostel:'Hostel',tiffin:'Tiffin',library:'Library',cafe:'Cafe',bookstore:'Bookstore'\}\)\[type\]/);
  assert.match(source, /propertyTitleLocality\(r,name,city\)/);
  assert.match(source, /propertyAddressLocality\(address,city\)/);
  assert.match(source, /propertyCityTokenSet\(city\)/);
  assert.match(source, /city,titleLocality\)/);
  const generator = await readFile(new URL("../scripts/generate-property-pages.mjs", import.meta.url), "utf8");
  assert.match(generator, /propertyAddressLocality\(address, titleCity\)/);
  assert.match(generator, /propertyCityTokenSet\(city\)/);
  assert.match(generator, /bengaluru:\['bangalore'\]/);
  assert.match(generator, /function uniquePropertyTitle\(title\)/);
  assert.match(generator, /uniquePropertyTitle\(buildPropertySeoTitle\(/);
  assert.match(source, /title=\/\\s\\(\\d\+\\)\\s\\|\//);
});

test("same-name properties in different areas receive distinct bounded titles", () => {
  const first = buildPropertySeoTitle("Third Wave Coffee", "Cafe", "Bengaluru", 60, "Church Street");
  const second = buildPropertySeoTitle("Third Wave Coffee", "Cafe", "Bengaluru", 60, "HSR Layout");
  assert.notEqual(first, second);
  assert.match(first, /^Third Wave…/);
  assert.ok(first.length <= 60);
  assert.ok(second.length <= 60);
  assert.match(first, /Cafe in .+Bengaluru \| StudentHubHelp$/);
});

test("shortened property titles preserve distinctive unit codes", () => {
  const s07 = buildPropertySeoTitle("Huddle Stays Studio S07", "Hostel", "Delhi", 60, "Malviya Nagar");
  const s08 = buildPropertySeoTitle("Huddle Stays Studio S08", "Hostel", "Delhi", 60, "Malviya Nagar");
  assert.notEqual(s07, s08);
  assert.match(s07, /S07/);
  assert.match(s08, /S08/);
  assert.ok(s07.length <= 60 && s08.length <= 60);
});

test("generated property loading skeleton does not create a second H1", async () => {
  const generator = await readFile(new URL("../scripts/generate-property-pages.mjs", import.meta.url), "utf8");
  assert.match(generator, /<div class="property-title skeleton-title-text" aria-hidden="true">/);
  assert.doesNotMatch(generator, /<h1 class="property-title skeleton-title-text"/);
});

test("property generator derives a locality when the area field only repeats the city", async () => {
  const generator = await readFile(new URL("../scripts/generate-property-pages.mjs", import.meta.url), "utf8");
  assert.match(generator, /propertyTitleLocality\(slug, propertyName, titleCity\)/);
  assert.match(generator, /meaningfulAreaTokens/);
  assert.match(generator, /areaIsGeneric/);
});
