import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const SKIP_DIRS = new Set(['.git','.github','_layouts','node_modules','tests','docs','office']);

const BRAND = ' | StudentHubHelp';
const MAX = 100;
let scanned = 0, changed = 0, missingTitles = 0;

const decode = value => value.replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const encode = value => value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

function makeTitle(raw) {
  let title = decode(String(raw || '').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim());
  if (!title) title = 'StudentHubHelp Student Services';
  const startsWithKeyword = /^(best|top)\b/i.test(title);
  const prefix = startsWithKeyword ? '' : 'Best ';
  let core = title.replace(/\s*\|\s*StudentHubHelp$/i,'').trim();
  const replacements = [
    [/\bStudent\s+PGs?\b/gi, 'PG & Hostel'],
    [/\bStudent\s+Hostels?\b/gi, 'Hostel & PG'],
    [/\bStudent\s+Tiffin(?:\s+Services?)?\b/gi, 'Tiffin & Mess'],
    [/\bStudent\s+Libraries?\b/gi, 'Library & Study Room'],
    [/\bStudent\s+Cafes?\b/gi, 'Cafe'],
    [/\bStudent\s+Study\s+Rooms?\b/gi, 'Study Room'],
    [/\bStudent\s+Coffee\s+Shops?\b/gi, 'Coffee Shop'],
    [/\bStudent\s+Bookstores?\b/gi, 'Bookstore & Stationery'],
    [/\bStudent\s+Listings?\b/gi, 'Listings'],
    [/\bStudent\s+Properties\b/gi, 'Properties'],
    [/\bStudent\s+Area\s+Guides?\b/gi, 'Area Guide']
  ];
  for (const [pattern, replacement] of replacements) core = core.replace(pattern, replacement);
  const suffix = BRAND;
  const budget = MAX - prefix.length - suffix.length;
  core = core.split(/\s+/).filter(Boolean).join(' ');
  if (core.length > budget) {
    const locationTail = core.match(/\b(?:in|near|on|at)\s+[A-Za-z0-9][A-Za-z0-9,'-]*(?:\s+[A-Za-z0-9][A-Za-z0-9,'-]*){0,2}$/i)?.[0] || '';
    if (locationTail && locationTail.length < budget - 8) {
      let lead = core.slice(0, core.length - locationTail.length).trim();
      while (lead.length && (lead.length + 1 + locationTail.length) > budget) lead = lead.replace(/^\S+\s*/, '');
      core = [lead, locationTail].filter(Boolean).join(' ');
    }
    const stop = new Set(['in','on','at','near','for','with','and','or','of','to','&','-']);
    while (core.length > budget && core.includes(' ')) core = core.slice(0, core.lastIndexOf(' ')).trim();
    while (stop.has(core.split(/\s+/).at(-1)?.toLowerCase())) core = core.slice(0, core.lastIndexOf(' ')).trim();
    if (core.length > budget) core = core.slice(0, budget).replace(/[\s&|,:;-]+$/,'').trim();
  }
  return (prefix + core + suffix).slice(0, MAX).trim();
}

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.') && entry.name !== '.well-known') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) await walk(full);
      continue;
    }
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.html')) continue;
    if (path.relative(ROOT, full) === 'index.html') continue;
    let html = await readFile(full, 'utf8');
    scanned++;
    const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    let oldTitle = titleMatch ? decode(titleMatch[1].replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()) : '';
    if (!titleMatch) {
      missingTitles++;
      const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
      const fallback = h1 || path.basename(full, '.html').replace(/[-_]+/g,' ');
      oldTitle = fallback || 'StudentHubHelp Student Services';
      const next = makeTitle(oldTitle);
      html = html.replace(/<head\b[^>]*>/i, match => match + '\n<title>' + encode(next) + '</title>');
      changed++;
      await writeFile(full, html);
      continue;
    }
    const nextTitle = makeTitle(oldTitle);
    if (nextTitle === oldTitle) continue;
    html = html.replace(titleMatch[0], '<title>' + encode(nextTitle) + '</title>');
    html = html.replace(/<meta\b[^>]*>/gi, tag => {
      const attr = tag.match(/\b(?:property|name)=(["'])(og:title|twitter:title)\1/i)?.[2];
      if (!attr) return tag;
      return tag.replace(/\bcontent=(["'])([\s\S]*?)\1/i, (_match, quote) => 'content=' + quote + encode(nextTitle) + quote);
    });
    html = html.replace(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, block => {
      const match = block.match(/^(<script\b[^>]*>)([\s\S]*?)(<\/script>)$/i);
      if (!match) return block;
      try {
        const data = JSON.parse(match[2]);
        const visit = node => {
          if (!node || typeof node !== 'object') return;
          if (node.name === oldTitle) node.name = nextTitle;
          for (const value of Object.values(node)) if (value && typeof value === 'object') Array.isArray(value) ? value.forEach(visit) : visit(value);
        };
        visit(data);
        return match[1] + JSON.stringify(data) + match[3];
      } catch { return block; }
    });
    await writeFile(full, html);
    changed++;
  }
}
await walk(ROOT);
console.log(JSON.stringify({ scannedHtmlPages: scanned, changed, missingTitlesCreated: missingTitles, rule: 'Every non-homepage HTML page title contains Best or Top; remove redundant Student before category terms; max 100 characters.' }, null, 2));
