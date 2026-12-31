import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const BASE_URL = (process.env.BASE_URL || 'https://studenthubhelp.in').replace(/\/+$/, '');
const SHARE_IMAGE = BASE_URL + '/share-preview.png?v=whatsapp-v1';
const CITY_PREVIEW_SLUGS = new Set(['sikar','bengaluru','chennai','kota','delhi','patna','jhunjhunu','pune','gurugram','coimbatore','jaipur','lucknow']);
const CATEGORY_PREVIEWS = new Map([['pg-finder', 'hostels'], ['tiffin-finder', 'tiffin'], ['library-finder', 'libraries'], ['cafe-finder', 'cafes'], ['bookstore-finder', 'bookstores']]);

function previewForFile(file) {
  const relative = path.relative(ROOT, file).split(path.sep).join('/');
  if (relative === 'student-cities.html') return `${BASE_URL}/share-previews/student-cities.png`;
  if (!relative.includes('/') && relative.endsWith('.html')) {
    const slug = relative.slice(0, -5);
    if (CITY_PREVIEW_SLUGS.has(slug)) return BASE_URL + '/share-previews/' + slug + '.png?v=whatsapp-v1';
    const category = CATEGORY_PREVIEWS.get(slug);
    if (category) return BASE_URL + '/share-previews/' + category + '.png?v=whatsapp-v1';
  }
  return SHARE_IMAGE;
}
const SKIP_DIRS = new Set(['.git', 'node_modules', '.github', '.next', 'dist', 'build']);

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) files.push(...await walk(path.join(dir, entry.name)));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.html')) {
      files.push(path.join(dir, entry.name));
    }
  }
  return files;
}

function ensureMeta(html, matcher, key, value) {
  let found = false;
  html = html.replace(/<meta\b[^>]*>/gi, tag => {
    if (!matcher.test(tag)) return tag;
    found = true;
    const contentPattern = /\bcontent\s*=\s*(["'])[\s\S]*?\1/i;
    if (contentPattern.test(tag)) return tag.replace(contentPattern, `content="${String(value).replace(/"/g, '&quot;')}"`);
    return tag.replace(/>$/, ` content="${String(value).replace(/"/g, '&quot;')}">`);
  });
  if (found) return html;
  const tag = `<meta ${key} content="${String(value).replace(/"/g, '&quot;')}">\n`;
  return /<head\b[^>]*>/i.test(html)
    ? html.replace(/<head\b[^>]*>/i, match => match + '\n' + tag)
    : html;
}

function dedupeSocialMeta(html) {
  const seen = new Set();
  return html.replace(/<meta\b[^>]*>/gi, tag => {
    const match = tag.match(/\b(?:property|name)=["'](og:image(?::(?:secure_url|alt|width|height))?|twitter:image|twitter:card|og:title|og:description|og:type|og:site_name)["']/i);
    if (!match) return tag;
    const key = match[1].toLowerCase();
    if (key === 'og:image:width' || key === 'og:image:height') return '';
    if (seen.has(key)) return '';
    seen.add(key);
    return tag;
  }).replace(/\n[ \t]*\n{2,}/g, '\n\n');
}

function normalize(html, file) {
  const isTop5 = html.includes('<meta name="studenthubhelp-top5-directory" content="true">');
  const existingOgImage = (html.match(/<meta\b(?=[^>]*\bproperty=["']og:image["'])[^>]*\bcontent=["']([^"']*)["'][^>]*>/i) || [,''])[1];
  const existingOgAlt = (html.match(/<meta\b(?=[^>]*\bproperty=["']og:image:alt["'])[^>]*\bcontent=["']([^"']*)["'][^>]*>/i) || [,''])[1];
  const relative = path.relative(ROOT, file).split(path.sep).join('/');
  const isPropertyPage = relative.startsWith('properties/') && relative.endsWith('/index.html');
  const isUsablePropertyImage = /^https:\/\//i.test(existingOgImage) && !/(?:^|\/)logo(?:-optimized)?\.(?:png|webp)(?:[?#]|$)/i.test(existingOgImage);
  const shareImage = isTop5 && existingOgImage ? existingOgImage : (isPropertyPage && isUsablePropertyImage ? existingOgImage : previewForFile(file));
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [,'StudentHubHelp | Student Services Across India'])[1].replace(/<[^>]+>/g, '').trim();
  const description = (html.match(/<meta\b(?=[^>]*\bname=["']description["'])[^>]*\bcontent=["']([^"']*)["'][^>]*>/i) || [,'Discover hostels, PGs, tiffin services, libraries, cafes and bookstores with StudentHubHelp.'])[1];
  const canonical = (html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/i) || [,""])[1] || BASE_URL + "/";

  const rootSlug = !relative.includes('/') && relative.endsWith('.html') ? relative.slice(0, -5) : '';
  const citySlug = relative === 'student-cities.html' ? 'Student Cities' : (CITY_PREVIEW_SLUGS.has(rootSlug) ? rootSlug : '');
  const imageAlt = isTop5 && existingOgAlt ? existingOgAlt : (isPropertyPage ? 'Property listing image for ' + title + ' on StudentHubHelp' : (citySlug ? 'StudentHubHelp ' + citySlug + ' student city guide' : 'StudentHubHelp branded student services banner'));
  const metas = [
    [/\bproperty=["']og:image["']/i, 'property="og:image"', shareImage],
    [/\bname=["']twitter:image["']/i, 'name="twitter:image"', shareImage],
    [/\bproperty=["']og:image:secure_url["']/i, 'property="og:image:secure_url"', shareImage],
    [/\bproperty=["']og:image:alt["']/i, 'property="og:image:alt"', imageAlt],
    [/\bname=["']twitter:card["']/i, 'name="twitter:card"', 'summary_large_image'],
    [/\bproperty=["']og:title["']/i, 'property="og:title"', title],
    [/\bproperty=["']og:description["']/i, 'property="og:description"', description],
    [/\bproperty=["']og:url["']/i, 'property="og:url"', canonical],
    [/\bproperty=["']og:type["']/i, 'property="og:type"', 'website'],
    [/\bproperty=["']og:site_name["']/i, 'property="og:site_name"', 'StudentHubHelp'],
  ];
  for (const [matcher, key, value] of metas) html = ensureMeta(html, matcher, key, value);
  return dedupeSocialMeta(html);
}

const files = await walk(ROOT);
let changed = 0;
for (const file of files) {
  const original = await readFile(file, 'utf8');
  const updated = normalize(original, file);
  if (updated !== original) {
    await writeFile(file, updated, 'utf8');
    changed++;
  }
}
console.log(`Normalized social preview metadata in ${changed} HTML files; city guides use unique share-previews/*.png assets.`);
