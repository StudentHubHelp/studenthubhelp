import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const SKIP_DIRS = new Set(['.git','.github','node_modules','admin','chatbot','supabase','tests','docs','office']);
const BRAND = ' | StudentHubHelp';
const MAX = 60;
let scanned = 0, changed = 0, skippedNoindex = 0;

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
    let html = await readFile(full, 'utf8');
    const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    if (!titleMatch) continue;
    scanned++;
    const robots = html.match(/<meta\b(?=[^>]*\bname=[\"']robots[\"'])[^>]*\bcontent=[\"']([^\"']*)[\"'][^>]*>/i)?.[1] || '';
    if (/\bnoindex\b/i.test(robots)) { skippedNoindex++; continue; }
    const decode = value => value.replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
    const encode = value => value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const oldTitle = decode(titleMatch[1].replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim());
    if (!oldTitle) continue;
    const hasKeyword = /\b(best|top)\b/i.test(oldTitle);
    const hasBrand = /\s\|\sStudentHubHelp$/i.test(oldTitle);
    let core = hasBrand ? oldTitle.replace(/\s\|\sStudentHubHelp$/i,'').trim() : oldTitle;
    const prefix = hasKeyword ? '' : 'Best ';
    const suffix = BRAND;
    const budget = MAX - suffix.length - prefix.length;
    core = core.split(/\s+/).filter(Boolean).join(' ');
    while (core.length > budget && core.includes(' ')) core = core.slice(0, core.lastIndexOf(' '));
    if (core.length > budget) core = core.slice(0, budget).trim();
    const nextTitle = (prefix + core + suffix).slice(0, MAX).trim();
    if (nextTitle === oldTitle) continue;
    html = html.replace(titleMatch[0], '<title>' + encode(nextTitle) + '</title>');
    const replaceMeta = (source, attr, value) => source.replace(/<meta\b[^>]*>/gi, tag => {
      const key = tag.match(new RegExp('\\b(?:property|name)=[\\\"\\\']'+attr+'[\\\"\\\']','i'));
      if (!key) return tag;
      return tag.replace(/\bcontent=(["'])([\s\S]*?)\1/i, (_match, quote) => 'content=' + quote + encode(value) + quote);
    });
    html = replaceMeta(html, 'og:title', nextTitle);
    html = replaceMeta(html, 'twitter:title', nextTitle);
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
console.log(JSON.stringify({ scannedIndexableCandidates: scanned, changed, skippedNoindex, rule: 'Every indexable HTML title contains Best or Top; max 60 characters.' }, null, 2));
