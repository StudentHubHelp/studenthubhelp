// Final post-SEO deployment HTTP and robots.txt verification: 2027-01-01.
import { writeFile, mkdir } from 'node:fs/promises';

const BASE = 'https://studenthubhelp.in/';
const SITEMAP = new URL('sitemap.xml', BASE);
const CONCURRENCY = 8;
const TIMEOUT_MS = 20000;

function decodeXml(value) {
  return value.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}
function locs(xml) {
  return [...xml.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)].map(m => decodeXml(m[1].trim()));
}
function attrs(tag) {
  const out = {};
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[m[1].toLowerCase()] = m[2] ?? m[3] ?? '';
  return out;
}
function htmlMeta(html) {
  const head = html.split(/<\/head\s*>/i)[0] || '';
  const canonicals = [];
  const robots = [];
  for (const m of head.matchAll(/<link\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    if ((a.rel || '').toLowerCase().split(/\s+/).includes('canonical')) canonicals.push(a.href || '');
  }
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    if (['robots','googlebot','googlebot-news'].includes((a.name || '').toLowerCase())) robots.push(a.content || '');
  }
  return { canonicals, robots };
}
function csvCell(v) { return '"' + String(v ?? '').replace(/"/g, '""') + '"'; }
function robotsAllows(pathname, rules) {
  const path = pathname || '/';
  const applicable = rules.filter(r => path.startsWith(r.path.replace(/\*.*$/, '')));
  if (!applicable.length) return true;
  const disallows = applicable.filter(r => r.type === 'Disallow' && r.path);
  const allows = applicable.filter(r => r.type === 'Allow' && r.path);
  const longestDisallow = Math.max(0, ...disallows.map(r => r.path.length));
  const longestAllow = Math.max(0, ...allows.map(r => r.path.length));
  return longestAllow >= longestDisallow;
}
async function get(url, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const start = performance.now();
  try {
    const response = await fetch(url, { redirect: 'follow', signal: controller.signal, headers: { 'user-agent': 'StudentHubHelp-URL-Audit/1.0', ...headers } });
    const body = await response.text();
    return { response, body, ms: Math.round(performance.now() - start) };
  } finally { clearTimeout(timer); }
}
const sitemapRes = await get(SITEMAP.href);
if (!sitemapRes.response.ok) throw new Error('Sitemap index HTTP ' + sitemapRes.response.status);
const sitemapUrls = locs(sitemapRes.body);
const urls = [];
for (const sitemapUrl of sitemapUrls) {
  const r = await get(sitemapUrl);
  if (!r.response.ok) throw new Error('Child sitemap HTTP ' + r.response.status + ': ' + sitemapUrl);
  urls.push(...locs(r.body));
}
const unique = [...new Set(urls)];
if (unique.length !== urls.length) throw new Error('Duplicate URLs found in sitemap index: ' + (urls.length - unique.length));
const robotsRes = await get(new URL('robots.txt', BASE).href);
const robotsRules = [];
if (robotsRes.response.ok) {
  let active = false;
  for (const line of robotsRes.body.split(/\r?\n/)) {
    const clean = line.split('#')[0].trim();
    const m = clean.match(/^(user-agent|allow|disallow)\s*:\s*(.*)$/i);
    if (!m) continue;
    if (m[1].toLowerCase() === 'user-agent') active = m[2].trim() === '*' || m[2].trim().toLowerCase() === 'googlebot';
    else if (active) robotsRules.push({ type: m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(), path: m[2].trim() });
  }
}
const results = new Array(unique.length);
let cursor = 0;
async function worker() {
  while (true) {
    const i = cursor++;
    if (i >= unique.length) return;
    const url = unique[i];
    const row = { url, status: '', finalUrl: '', redirect: false, responseMs: '', contentType: '', canonical: '', canonicalCount: 0, metaRobots: '', xRobotsTag: '', robotsTxtAllowed: '', error: '' };
    try {
      const r = await get(url);
      const meta = htmlMeta(r.body);
      row.status = r.response.status;
      row.finalUrl = r.response.url;
      row.redirect = row.finalUrl !== url;
      row.responseMs = r.ms;
      row.contentType = r.response.headers.get('content-type') || '';
      row.canonicalCount = meta.canonicals.length;
      row.canonical = meta.canonicals.join(' | ');
      row.metaRobots = meta.robots.join(' | ');
      row.xRobotsTag = r.response.headers.get('x-robots-tag') || '';
      row.robotsTxtAllowed = robotsAllows(new URL(url).pathname, robotsRules);
      if (!r.response.ok) row.error = 'HTTP_NOT_OK';
      else if (!row.contentType.toLowerCase().includes('text/html')) row.error = 'NON_HTML_CONTENT_TYPE';
      else if (row.canonicalCount !== 1) row.error = 'CANONICAL_COUNT_' + row.canonicalCount;
      else if (row.canonical !== url) row.error = 'CANONICAL_MISMATCH';
      else if (/\b(noindex|none)\b/i.test(row.metaRobots + ' ' + row.xRobotsTag)) row.error = 'NOINDEX_DIRECTIVE';
      else if (!row.robotsTxtAllowed) row.error = 'ROBOTS_TXT_DISALLOW';
      else if (row.redirect) row.error = 'REDIRECTED_URL';
    } catch (e) {
      row.error = e?.name === 'AbortError' ? 'TIMEOUT' : String(e?.message || e);
    }
    results[i] = row;
    if ((i + 1) % 100 === 0 || i + 1 === unique.length) console.log('Audited ' + (i + 1) + '/' + unique.length);
  }
}
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, unique.length) }, worker));
await mkdir('artifacts', { recursive: true });
const csvHeaders = Object.keys(results[0] || {});
const csv = [csvHeaders.join(','), ...results.map(r => csvHeaders.map(k => csvCell(r[k])).join(','))].join('\n');
await writeFile('artifacts/url-audit.csv', csv + '\n');
await writeFile('artifacts/url-audit.json', JSON.stringify({ generatedAt: new Date().toISOString(), sitemapIndex: SITEMAP.href, sitemapChildren: sitemapUrls, total: results.length, robotsTxtHttpStatus: robotsRes.response.status, summary: results.reduce((a,r) => { const key = r.error || 'PASS'; a[key] = (a[key] || 0) + 1; return a; }, {}), results }, null, 2));
console.log(JSON.stringify({ total: results.length, summary: results.reduce((a,r) => { const key = r.error || 'PASS'; a[key] = (a[key] || 0) + 1; return a; }, {}) }, null, 2));
if (results.some(r => r.error)) process.exitCode = 1;
