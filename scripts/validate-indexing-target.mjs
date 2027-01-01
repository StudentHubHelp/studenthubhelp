import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'https://studenthubhelp.in/';
const ROOT = process.cwd();
const INDEX = path.join(ROOT, 'sitemap.xml');
const indexXml = await readFile(INDEX, 'utf8');
const childSitemaps = [...indexXml.matchAll(/<loc>([^<]+)<\\/loc>/g)].map(match => match[1].trim());
assert.ok(childSitemaps.length > 0, 'sitemap.xml must reference at least one child sitemap');

function locations(xml, source) {
  assert.match(xml, /<urlset\\b/i, source + ' must be a URL-set sitemap');
  return [...xml.matchAll(/<loc>([^<]+)<\\/loc>/g)].map(match => match[1].trim());
}
function attributes(tag) {
  const result = {};
  for (const match of tag.matchAll(/([\\w:-]+)\\s*=\\s*(?:"([^"]*)"|'([^']*)')/g)) {
    result[match[1].toLowerCase()] = match[2] ?? match[3] ?? '';
  }
  return result;
}
function robotsDirectives(html) {
  const values = [];
  for (const match of html.matchAll(/<meta\\b[^>]*>/gi)) {
    const attrs = attributes(match[0]);
    if (['robots', 'googlebot', 'googlebot-news'].includes((attrs.name || '').toLowerCase())) {
      values.push(String(attrs.content || '').toLowerCase());
    }
  }
  return values;
}
function canonicalUrls(html) {
  const values = [];
  for (const match of html.matchAll(/<link\\b[^>]*>/gi)) {
    const attrs = attributes(match[0]);
    if ((attrs.rel || '').toLowerCase().split(/\\s+/).includes('canonical') && attrs.href) {
      values.push(attrs.href.trim());
    }
  }
  return values;
}
function localFileFor(url) {
  const parsed = new URL(url);
  assert.equal(parsed.origin, new URL(BASE).origin, 'Sitemap URL must stay on the canonical host: ' + url);
  assert.equal(parsed.search, '', 'Sitemap URL must not contain query parameters: ' + url);
  assert.equal(parsed.hash, '', 'Sitemap URL must not contain fragments: ' + url);
  let relative = decodeURIComponent(parsed.pathname).replace(/^\\/+/, '');
  if (!relative || relative.endsWith('/')) relative += 'index.html';
  return path.join(ROOT, relative);
}

const allUrls = [];
const bySitemap = {};
for (const sitemapUrl of childSitemaps) {
  const parsed = new URL(sitemapUrl, BASE);
  assert.equal(parsed.origin, new URL(BASE).origin, 'Child sitemap must use the canonical host');
  const sitemapPath = path.join(ROOT, decodeURIComponent(parsed.pathname.replace(/^\\/+/, '')));
  const xml = await readFile(sitemapPath, 'utf8');
  const urls = locations(xml, sitemapPath);
  bySitemap[path.basename(sitemapPath)] = urls.length;
  allUrls.push(...urls);
}
assert.equal(new Set(allUrls).size, allUrls.length, 'Sitemap index contains duplicate canonical URLs');

const failures = [];
const audited = [];
for (const url of allUrls) {
  const file = localFileFor(url);
  try {
    await access(file);
  } catch {
    failures.push('Missing HTML file: ' + url + ' (' + path.relative(ROOT, file) + ')');
    continue;
  }
  const html = await readFile(file, 'utf8');
  const canonicals = canonicalUrls(html);
  if (canonicals.length !== 1) {
    failures.push('Expected exactly one canonical tag, found ' + canonicals.length + ': ' + url);
  } else if (canonicals[0] !== url) {
    failures.push('Canonical mismatch: ' + url + ' -> ' + canonicals[0]);
  }
  const robots = robotsDirectives(html);
  if (robots.some(value => /(?:^|[,\\s])(?:noindex|none)(?:$|[,\\s])/i.test(value))) {
    failures.push('Sitemap URL is blocked by a robots meta directive: ' + url + ' [' + robots.join('; ') + ']');
  }
  audited.push(url);
}
const propertyCount = audited.filter(url => new URL(url).pathname.startsWith('/properties/')).length;
const pageCount = audited.length - propertyCount;
if (failures.length) {
  console.error('Indexing-target validation failed:');
  for (const failure of failures) console.error(' - ' + failure);
  process.exitCode = 1;
} else {
  console.log('Indexing-target validation passed.');
  console.log(JSON.stringify({ totalCanonicalUrls: audited.length, nonPropertyPages: pageCount, propertyDetailsPages: propertyCount, childSitemaps: bySitemap, optionalImageMapPhoneFacilityFieldsAreNotIndexingGates: true }, null, 2));
}
