import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const SKIP_DIRS = new Set(['.git','.github','_layouts','node_modules','tests','docs','office']);
let scanned = 0, changed = 0;

const decode = value => value.replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const encode = value => value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;').replace(/'/g,'&#39;');

function syncStructuredTitles(block, oldTitle, nextTitle) {
  const match = block.match(/^(<script\b[^>]*>)([\s\S]*?)(<\/script>)$/i);
  if (!match) return block;
  try {
    const data = JSON.parse(match[2]);
    let touched = false;
    const visit = node => {
      if (!node || typeof node !== 'object') return;
      for (const key of ['name','headline']) {
        if (typeof node[key] === 'string' && decode(node[key]) === oldTitle) {
          node[key] = nextTitle;
          touched = true;
        }
      }
      for (const value of Object.values(node)) {
        if (value && typeof value === 'object') Array.isArray(value) ? value.forEach(visit) : visit(value);
      }
    };
    visit(data);
    return touched ? match[1] + JSON.stringify(data) + match[3] : block;
  } catch {
    return block;
  }
}

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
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
    const match = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    if (!match) continue;
    const title = decode(match[1].replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim());
    let next = html.replace(match[0], '<title>' + encode(title) + '</title>');
    next = next.replace(/<meta\b[^>]*>/gi, tag => {
      const attr = tag.match(/\b(?:property|name)=(["'])(og:title|twitter:title)\1/i)?.[2];
      if (!attr) return tag;
      return tag.replace(/\bcontent=(["'])([\s\S]*?)\1/i, (_m, quote) => 'content=' + quote + encode(title) + quote);
    });
    // Final deterministic pass: synchronize OG/Twitter titles regardless of attribute order or spacing.
    next = next.replace(/<meta\b[^>]*>/gi, tag => {
      const isOg = /\bproperty\s*=\s*["']og:title["']/i.test(tag);
      const isTwitter = /\bname\s*=\s*["']twitter:title["']/i.test(tag);
      if (!isOg && !isTwitter) return tag;
      return tag.replace(/\bcontent\s*=\s*["'][^"']*["']/i, 'content="' + encode(title) + '"');
    });
    next = next.replace(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, block => syncStructuredTitles(block, decode(match[1].replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()), title));
    if (next !== html) {
      await writeFile(full, next);
      changed++;
    }
  }
}

await walk(ROOT);
console.log(JSON.stringify({ scannedHtmlPages: scanned, changed, rule: 'Preserve page-specific title text; synchronize OG, Twitter and matching JSON-LD title fields. Homepage index.html is excluded.' }, null, 2));
