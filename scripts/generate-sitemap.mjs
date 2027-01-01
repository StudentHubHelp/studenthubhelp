// Sitemap sync trigger: canonical/indexing update; host redirect sources are excluded.
import { execFileSync } from 'node:child_process';
import { readFile, readdir, unlink, writeFile } from 'node:fs/promises';

const BASE = (process.env.BASE_URL || 'https://studenthubhelp.in/').replace(/\/+$/, '') + '/';
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_KEY;
const TABLES = {
  hostel: 'hostels',
  tiffin: 'tiffins',
  library: 'libraries',
  cafe: 'cafes',
  bookstore: 'bookstores'
};
const NS = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const CHUNK_SIZE = 45000;
const LEGACY_REDIRECTS = JSON.parse(await readFile('property-url-redirects.json', 'utf8'));

if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error('Missing Supabase public API configuration.');

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function validDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function recordUrl(type, row) {
  const savedSlug = String(row.slug ?? '').trim();
  const mapped = savedSlug ? LEGACY_REDIRECTS[`/properties/${type}/${savedSlug}/`] : null;
  const slug = String(mapped?.slug || savedSlug).trim();
  // Never publish query-string property URLs. Missing slugs must be fixed in the
  // source listing data; silently skipping is safer than indexing duplicate URLs.
  if (!slug) return null;
  return new URL('properties/' + encodeURIComponent(type) + '/' + encodeURIComponent(slug) + '/', BASE).href;
}

function pageUrl(name) {
  return name === 'index.html' ? BASE : new URL(name, BASE).href;
}

async function fetchRows(table) {
  const rows = [];
  const pageSize = 1000;
  for (let offset = 0; offset < 50000; offset += pageSize) {
    const url = new URL(`${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/${table}`);
    url.searchParams.set('select', 'id,property_id,slug,status,updated_at,created_at,name,area,city,address');
    url.searchParams.set('status', 'eq.active');
    url.searchParams.set('offset', String(offset));
    url.searchParams.set('limit', String(pageSize));
    const res = await fetch(url, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
    if (!res.ok) throw new Error(`${table}: HTTP ${res.status} ${await res.text()}`);
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

function hasNoindex(html) {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  return tags.some(tag => {
    const name = tag.match(/\b(?:name|http-equiv)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const content = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i)?.[1]?.toLowerCase() || '';
    return (name === 'robots' || name === 'googlebot' || name === 'googlebot-news') && /(?:^|[\s,])(?:noindex|none)(?:$|[\s,])/.test(content);
  });
}

function gitLastModified(path) {
  try {
    const value = execFileSync('git', ['log', '-1', '--format=%cI', '--', path], { encoding: 'utf8' }).trim();
    return validDate(value);
  } catch {
    return null;
  }
}

function schemaLastmod(html) {
  const values=[];
  for (const match of html.matchAll(/<script\s+type=["']application\/ld\+json["']>([\s\S]*?)<\/script>/gi)) {
    try {
      const data=JSON.parse(match[1]);
      const visit=value=>{
        if(!value||typeof value!=='object') return;
        if(typeof value.dateModified==='string') {
          const parsed=validDate(value.dateModified);
          if(parsed) values.push(parsed);
        }
        if(Array.isArray(value)) value.forEach(visit);
        else Object.values(value).forEach(visit);
      };
      visit(data);
    } catch {}
  }
  return values.sort().at(-1)||null;
}
function pageLastmod(path,html) {
  return schemaLastmod(html)||gitLastModified(path);
}

async function writeUrlset(filename, entries) {
  const body = entries.map(({ loc, lastmod }) =>
    `  <url><loc>${esc(loc)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`
  ).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="${NS}">\n${body}\n</urlset>\n`;
  await writeFile(filename, xml, 'utf8');
}

const explicitExcluded = new Set([
  'auth.html', 'property-details.html', 'global-search.html', '404.html', 'add-listing.html',
  'owner-dashboard.html', 'student-dashboard.html', 'partner-dashboard.html'
]);
const pages = new Map();
const redirectPaths = new Set((await readFile('_redirects', 'utf8'))
  .split(/\r?\n/)
  .map(line => line.trim().split(/\s+/)[0])
  .filter(path => path && path.startsWith('/')));

// Never publish a URL that the hosting redirect table sends elsewhere. Check
// both slash variants because static hosts may normalize directory URLs.
function isRedirectPath(loc) {
  const pathname = new URL(loc, BASE).pathname;
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';
  const candidates = [pathname, normalized, normalized === '/' ? '/' : normalized + '/'];
  return candidates.some(path => redirectPaths.has(path));
}

const rootFiles = (await readdir('.')).filter(name => name.toLowerCase().endsWith('.html')).sort();

for (const name of rootFiles) {
  const loc = pageUrl(name);
  if (explicitExcluded.has(name) || /^google[a-z0-9_-]*\.html$/i.test(name) || isRedirectPath(loc)) continue;
  const html = await readFile(name, 'utf8');
  if (hasNoindex(html)) continue;
  const canonicalTag = (html.match(/<link\b[^>]*>/gi) || []).find(tag => {
    const rel = tag.match(/\brel\s*=\s*["']([^"']+)["']/i)?.[1];
    return rel?.split(/\s+/).some(value => value.toLowerCase() === 'canonical');
  });
  const canonical = canonicalTag?.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1]?.trim() || null;
  if (canonical !== loc) throw new Error('Root page canonical mismatch for ' + loc + '; found ' + (canonical || 'missing'));
  pages.set(loc, pageLastmod(name,html));
}

const finderPages = ['pg-finder.html', 'tiffin-finder.html', 'library-finder.html', 'cafe-finder.html', 'bookstore-finder.html'];
for (const name of finderPages) {
  const loc = pageUrl(name);
  if (!pages.has(loc) && !isRedirectPath(loc)) pages.set(loc, gitLastModified(name));
}

async function canonicalPropertyUrl(type, row, preferredLoc) {
  const savedSlug = String(row.slug ?? '').trim();
  const mapped = savedSlug ? LEGACY_REDIRECTS[`/properties/${type}/${savedSlug}/`] : null;
  const slug = String(mapped?.slug || savedSlug).trim();
  if (!slug) return null;

  const expectedUrl = new URL('properties/' + encodeURIComponent(type) + '/' + encodeURIComponent(slug) + '/', BASE).href;
  if (preferredLoc !== expectedUrl) {
    throw new Error(`Property sitemap URL is not its clean canonical URL: expected ${expectedUrl}, got ${preferredLoc}`);
  }

  // A generated static page is preferred and its canonical must agree. Do not
  // fall back to query-string URLs if a page is missing: the page-generation
  // step runs before this script in the sitemap workflow.
  const path = `properties/${type}/${slug}/index.html`;
  let html;
  try {
    html = await readFile(path, 'utf8');
  } catch {
    throw new Error(`Missing generated static property page for sitemap URL: ${expectedUrl}`);
  }
  if (hasNoindex(html)) {
    throw new Error(`Canonical property page is blocked by a robots noindex directive: ${expectedUrl}`);
  }
  const canonicalTag = (html.match(/<link\b[^>]*>/gi) || []).find(tag => {
    const rel = tag.match(/\brel\s*=\s*["']([^"']+)["']/i)?.[1];
    return rel?.split(/\s+/).some(value => value.toLowerCase() === 'canonical');
  });
  const canonical = canonicalTag?.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1]?.trim() || null;
  if (canonical !== expectedUrl) {
    throw new Error(`Property page canonical mismatch for ${expectedUrl}; found ${canonical || 'missing'}`);
  }
  return expectedUrl;
}

const properties = new Map();
let skippedPropertyRows = 0;
for (const [type, table] of Object.entries(TABLES)) {
  for (const row of await fetchRows(table)) {
    const preferredLoc = recordUrl(type, row);
    if (!preferredLoc) {
      skippedPropertyRows++;
      console.warn(`Skipping active ${type} listing with missing slug (id=${row.id ?? row.property_id ?? 'unknown'}); add a stable slug before it can enter the sitemap.`);
      continue;
    }
    const loc = await canonicalPropertyUrl(type, row, preferredLoc);
    const propertyPagePath = new URL(preferredLoc).pathname.replace(/^\/+/, '') + 'index.html';
    const pageLastmod = gitLastModified(propertyPagePath);
    const lastmodCandidates = [validDate(row.updated_at), validDate(row.created_at), pageLastmod]
      .filter(Boolean)
      .sort();
    const lastmod = lastmodCandidates.at(-1) || null;
    const current = properties.get(loc);
    if (!current || (lastmod && (!current.lastmod || lastmod > current.lastmod))) {
      properties.set(loc, { loc, lastmod, type, name: row.name, area: row.area, city: row.city, address: row.address });
    } else {
      console.warn(`Duplicate listing URL maps to the same sitemap URL; retaining one canonical entry: ${loc}`);
    }
  }
}

const propertyEntries = [...properties.values()].sort((a, b) => a.loc.localeCompare(b.loc));

async function writePropertyIndex(entries) {
  const groups = new Map();
  for (const entry of entries) {
    const list = groups.get(entry.type) || [];
    list.push(entry);
    groups.set(entry.type, list);
  }
  const labels = {
    hostel: 'Hostels & PGs',
    tiffin: 'Tiffin & Mess Services',
    library: 'Libraries & Study Spaces',
    cafe: 'Cafes',
    bookstore: 'Bookstores & Stationery'
  };
  const sections = [...groups.entries()].map(([type, list]) => {
    const links = list.map(row => {
      const name = esc(row.name || 'Student property');
      const location = [row.area, row.city].filter(Boolean).map(esc).join(', ');
      return `<li><a href="${esc(row.loc)}">${name}</a>${location ? ` <span>— ${location}</span>` : ''}</li>`;
    }).join('');
    return `<section><h2>${labels[type] || type}</h2><ul>${links}</ul></section>`;
  }).join('');
  const html = `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>StudentHubHelp Property Directory | Hostels, PGs, Cafes, Libraries, Tiffins & Bookstores</title>
<meta name="description" content="Browse active StudentHubHelp listings for hostels, PGs, tiffin services, libraries, cafes and bookstores across India.">
<meta name="robots" content="index,follow">
<link rel="canonical" href="${BASE}property-index.html">
<style>body{font-family:Arial,sans-serif;max-width:1100px;margin:auto;padding:24px;line-height:1.6;color:#172033}h1{line-height:1.2}section{margin:28px 0}ul{columns:2;gap:32px;padding-left:22px}li{margin:6px 0}a{color:#3158c9;text-decoration:none}a:hover{text-decoration:underline}span{color:#68758a;font-size:.92em}@media(max-width:700px){ul{columns:1}}</style>
</head>
<body>
<main>
<h1>StudentHubHelp Property Directory</h1>
<p>Active student-focused hostels, PGs, tiffin services, libraries, cafes and bookstores listed on StudentHubHelp. Each listing links to its dedicated property details URL.</p>
${sections}
</main>
</body>
</html>
`;
  await writeFile('property-index.html', html, 'utf8');
}

await writePropertyIndex(propertyEntries);
const propertyIndexLastmod = propertyEntries.reduce((latest, row) => row.lastmod && (!latest || row.lastmod > latest) ? row.lastmod : latest, null);

const propertyFiles = [];
for (let i = 0; i < propertyEntries.length; i += CHUNK_SIZE) {
  const chunk = propertyEntries.slice(i, i + CHUNK_SIZE);
  const filename = propertyEntries.length <= CHUNK_SIZE ? 'sitemap-properties.xml' : `sitemap-properties-${Math.floor(i / CHUNK_SIZE) + 1}.xml`;
  await writeUrlset(filename, chunk);
  propertyFiles.push(filename);
}
if (!propertyFiles.length) {
  await writeUrlset('sitemap-properties.xml', []);
  propertyFiles.push('sitemap-properties.xml');
}

const expected = new Set(propertyFiles);
for (const name of await readdir('.')) {
  if (/^sitemap-properties(?:-\d+)?\.xml$/.test(name) && !expected.has(name)) await unlink(name);
}

pages.set(pageUrl('property-index.html'), propertyIndexLastmod);


let generatedManifest = null;
try {
  generatedManifest = JSON.parse(await readFile('seo-generated-manifest.json', 'utf8'));
} catch {}
if (generatedManifest && Array.isArray(generatedManifest.generated)) {
  const redirectUrls = new Set((generatedManifest.redirectPages || [])
    .map(item => item?.from ? new URL(item.from, BASE).href : null)
    .filter(Boolean));
  for (const loc of generatedManifest.generated) {
    if (typeof loc !== 'string' || !loc.startsWith(BASE)) continue;
    const relativePath = decodeURIComponent(new URL(loc).pathname.replace(/^\/+/, ''));
    const generatedPath = relativePath.endsWith('/') ? relativePath + 'index.html' : relativePath;
    let html;
    try {
      html = await readFile(generatedPath, 'utf8');
    } catch {
      throw new Error('Missing generated SEO page for sitemap URL: ' + loc);
    }
    // Every generated canonical landing page is sitemap-eligible. The SEO
    // eligibility policy must keep published pages index,follow; redirects
    // remain excluded because they are aliases, not canonical content URLs.
    if (redirectUrls.has(loc) || isRedirectPath(loc)) continue;
    if (hasNoindex(html)) {
      throw new Error('Published generated SEO page is marked noindex: ' + loc);
    }
    const canonicalTag = (html.match(/<link\b[^>]*>/gi) || []).find(tag => {
      const rel = tag.match(/\brel\s*=\s*["']([^"']+)["']/i)?.[1];
      return rel?.split(/\s+/).some(value => value.toLowerCase() === 'canonical');
    });
    const canonical = canonicalTag?.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1]?.trim() || null;
    if (canonical !== loc) throw new Error('Generated SEO page canonical mismatch for ' + loc + '; found ' + (canonical || 'missing'));
    const generatedPageLastmod = pageLastmod(generatedPath,html);
    pages.set(loc, generatedPageLastmod);
  }
}
// Include all 14 curated city guide hubs, including content-rich guides with no active listings.
const CITY_GUIDE_SLUGS = ['sikar','jaipur','jhunjhunu','kota','delhi','gurugram','bengaluru','patna','chennai','pune','coimbatore','lucknow','ahmedabad','hyderabad'];
for (const citySlug of CITY_GUIDE_SLUGS) {
  const loc = new URL(citySlug + '/', BASE).href;
  if (isRedirectPath(loc)) continue;
  const path = citySlug + '/index.html';
  let html;
  try {
    html = await readFile(path, 'utf8');
  } catch {
    throw new Error('Missing curated city guide page: ' + loc);
  }
  if (hasNoindex(html)) throw new Error('Curated city guide is marked noindex: ' + loc);
  const canonicalTag = (html.match(/<link\b[^>]*>/gi) || []).find(tag => {
    const rel = tag.match(/\brel\s*=\s*["']([^"']+)["']/i)?.[1];
    return rel?.split(/\s+/).some(value => value.toLowerCase() === 'canonical');
  });
  const canonical = canonicalTag?.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1]?.trim() || null;
  if (canonical !== loc) throw new Error('Curated city guide canonical mismatch for ' + loc + '; found ' + (canonical || 'missing'));
  pages.set(loc, pageLastmod(path, html));
}

// Include every generated locality evidence guide as a canonical public page.
const areaGuideData = JSON.parse(await readFile('data/city-area-guides.json', 'utf8'));
for (const city of areaGuideData.cities || []) {
  for (const area of city.candidateAreas || []) {
    const loc = new URL(city.slug + '/areas/' + area.slug + '/', BASE).href;
    if (isRedirectPath(loc)) continue;
    const path = city.slug + '/areas/' + area.slug + '/index.html';
    let html;
    try {
      html = await readFile(path, 'utf8');
    } catch {
      throw new Error('Missing generated public area guide: ' + loc);
    }
    if (hasNoindex(html)) throw new Error('Published area guide is marked noindex: ' + loc);
    const canonicalTag = (html.match(/<link\b[^>]*>/gi) || []).find(tag => {
      const rel = tag.match(/\brel\s*=\s*["']([^"']+)["']/i)?.[1];
      return rel?.split(/\s+/).some(value => value.toLowerCase() === 'canonical');
    });
    const canonical = canonicalTag?.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1]?.trim() || null;
    if (canonical !== loc) throw new Error('Area guide canonical mismatch for ' + loc + '; found ' + (canonical || 'missing'));
    pages.set(loc, pageLastmod(path, html));
  }
}
// Include canonical editorial Top 5 directory pages generated from the public listing snapshot.
let top5Manifest = null;
try {
  top5Manifest = JSON.parse(await readFile('top5-generated-manifest.json', 'utf8'));
} catch {}
for (const item of top5Manifest?.generated || []) {
  if (!item?.url || !item?.path) throw new Error('Invalid Top 5 manifest entry.');
  const loc = item.url;
  if (isRedirectPath(loc)) continue;
  const pagePath = item.path;
  if (!loc.startsWith(BASE)) throw new Error('Top 5 URL is outside the canonical site: ' + loc);
  let html;
  try {
    html = await readFile(pagePath, 'utf8');
  } catch {
    throw new Error('Missing generated Top 5 page for sitemap URL: ' + loc);
  }
  if (hasNoindex(html)) throw new Error('Top 5 page is marked noindex: ' + loc);
  const canonicalTag = (html.match(/<link\b[^>]*>/gi) || []).find(tag => {
    const rel = tag.match(/\brel\s*=\s*["']([^"']+)["']/i)?.[1];
    return rel?.split(/\s+/).some(value => value.toLowerCase() === 'canonical');
  });
  const canonical = canonicalTag?.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1]?.trim() || null;
  if (canonical !== loc) throw new Error('Top 5 canonical mismatch for ' + loc + '; found ' + (canonical || 'missing'));
  if (pages.has(loc)) throw new Error('Top 5 URL collides with an existing canonical sitemap page: ' + loc);
  pages.set(loc, pageLastmod(pagePath, html));
}

const pageEntries = [...pages.entries()].map(([loc, lastmod]) => ({ loc, lastmod })).sort((a, b) => a.loc.localeCompare(b.loc));
await writeUrlset('sitemap-pages.xml', pageEntries);

const sitemapEntries = ['sitemap-pages.xml', ...propertyFiles];
const indexBody = sitemapEntries.map(name => `  <sitemap><loc>${esc(new URL(name, BASE).href)}</loc></sitemap>`).join('\n');
const indexXml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="${NS}">\n${indexBody}\n</sitemapindex>\n`;
await writeFile('sitemap.xml', indexXml, 'utf8');

console.log(`Generated sitemap index: pages=${pageEntries.length}, clean properties=${propertyEntries.length}, skipped active listings without slugs=${skippedPropertyRows}, files=${sitemapEntries.length}.`);
