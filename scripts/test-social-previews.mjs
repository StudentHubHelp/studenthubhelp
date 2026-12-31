import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const ROOT = process.cwd();
const read = (file) => readFile(path.join(ROOT, file), 'utf8');
function tags(html, key, attribute) {
  return html.split('<meta').slice(1).map(part => '<meta' + part.split('>')[0] + '>').filter(tag => tag.includes(attribute + '=\"' + key + '\"') || tag.includes(attribute + '=\'' + key + '\''));
}
function value(html, key, attribute) {
  const tag = tags(html, key, attribute)[0] || '';
  const match = tag.match(/content=\"([^\"]*)\"/i) || tag.match(/content='([^']*)'/i);
  return match ? match[1] : '';
}
async function checkPage(file, expected) {
  const html = await read(file);
  const og = value(html, 'og:image', 'property');
  assert.ok(og.startsWith('https://'), file + ': og:image must be absolute HTTPS');
  assert.equal(value(html, 'twitter:image', 'name'), og, file + ': Twitter and OG images must match');
  assert.equal(value(html, 'og:image:secure_url', 'property'), og, file + ': secure image URL must match');
  assert.equal(tags(html, 'og:image', 'property').length, 1, file + ': exactly one og:image required');
  assert.equal(tags(html, 'twitter:image', 'name').length, 1, file + ': exactly one twitter:image required');
  assert.ok(value(html, 'og:title', 'property'), file + ': missing og:title');
  assert.ok(value(html, 'og:description', 'property'), file + ': missing og:description');
  assert.ok(value(html, 'og:url', 'property').startsWith('https://studenthubhelp.in/'), file + ': missing canonical og:url');
  assert.equal(value(html, 'og:site_name', 'property'), 'StudentHubHelp', file + ': missing site name');
  if (expected) assert.ok(og.includes(expected), file + ': expected image ' + expected + ', got ' + og);
}
const master = await readFile(path.join(ROOT, 'share-preview.png'));
assert.equal(master.toString('hex', 0, 8), '89504e470d0a1a0a', 'Master preview must be PNG');
assert.equal(master.readUInt32BE(16), 1200, 'Master preview width must be 1200px');
assert.equal(master.readUInt32BE(20), 630, 'Master preview height must be 630px');
await checkPage('index.html', '/share-preview.png');
await checkPage('global-search.html', '/share-preview.png');
await checkPage('pg-finder.html', '/share-previews/hostels.png');
await checkPage('tiffin-finder.html', '/share-previews/tiffin.png');
await checkPage('library-finder.html', '/share-previews/libraries.png');
await checkPage('cafe-finder.html', '/share-previews/cafes.png');
await checkPage('bookstore-finder.html', '/share-previews/bookstores.png');
await checkPage('student-cities.html', '/share-previews/student-cities.png');
for (const slug of ['hostels','tiffin','libraries','cafes','bookstores']) {
  const image = await readFile(path.join(ROOT, 'share-previews', slug + '.png'));
  assert.equal(image.toString('hex', 0, 8), '89504e470d0a1a0a', slug + ': preview must be PNG');
  assert.equal(image.readUInt32BE(16), 1200, slug + ': width must be 1200px');
  assert.equal(image.readUInt32BE(20), 630, slug + ': height must be 630px');
}
const manifest = JSON.parse(await read('property-pages-manifest.json'));
let checked = 0;
for (const url of manifest.generatedUrls || []) {
  const file = path.join(ROOT, decodeURIComponent(new URL(url).pathname).slice(1), 'index.html');
  const html = await readFile(file, 'utf8');
  const og = value(html, 'og:image', 'property');
  assert.ok(og.startsWith('https://'), file + ': property image must be HTTPS');
  assert.equal(value(html, 'twitter:image', 'name'), og, file + ': property Twitter image mismatch');
  assert.equal(value(html, 'og:image:secure_url', 'property'), og, file + ': property secure image mismatch');
  assert.equal(tags(html, 'og:image', 'property').length, 1, file + ': duplicate property og:image');
  assert.ok(value(html, 'og:title', 'property'), file + ': missing property title');
  assert.ok(value(html, 'og:description', 'property'), file + ': missing property description');
  assert.ok(value(html, 'og:url', 'property').startsWith('https://studenthubhelp.in/properties/'), file + ': missing property og:url');
  checked++;
}
assert.ok(checked > 0, 'No generated property pages validated');
console.log('Social preview validation passed: master + 5 categories + city hub + homepage/search + ' + checked + ' property pages.');