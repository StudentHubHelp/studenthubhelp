import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const BASE = (process.env.BASE_URL || 'https://studenthubhelp.in/').replace(/\/+$/, '') + '/';
const CITY_SLUGS = Object.freeze([
  'sikar','bengaluru','chennai','kota','delhi','patna','jhunjhunu',
  'pune','gurugram','coimbatore','jaipur','lucknow','ahmedabad','hyderabad'
]);

function decodeHtml(value) {
  return String(value || '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

export function areaSlug(value) {
  return decodeHtml(String(value || '').replace(/<[^>]*>/g, ' '))
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90);
}

function escapeHtml(value) {
  return String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function areaNameFromCard(card) {
  const heading = card.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i)
    || card.match(/<strong\b[^>]*>([\s\S]*?)<\/strong>/i);
  return heading ? decodeHtml(heading[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()) : '';
}

function withHref(tag, target) {
  if (/\bhref\s*=\s*["'][^"']*["']/i.test(tag)) {
    return tag.replace(/\bhref\s*=\s*(["'])[^"']*\1/i, 'href="' + target + '"');
  }
  return tag.replace(/>$/, ' href="' + target + '">');
}

function updateArticleCard(card, name, target) {
  const searchLink = /<a\b([^>]*\bhref=["'][^"']*global-search\.html(?:\?[^"']*)?["'][^>]*)>([\s\S]*?)<\/a>/i;
  const areaHubCta = '<a class="area-hub-link" href="' + target + '">Explore ' + escapeHtml(name) + ' Area Guide ↗</a>';
  const anchorPattern = /<a\b[^>]*>[\s\S]*?<\/a>/gi;

  if (searchLink.test(card)) {
    const withoutOldAreaHubLinks = card.replace(anchorPattern, anchor => {
      const href = anchor.match(/\bhref=["']([^"']+)["']/i)?.[1];
      return href === target ? '' : anchor;
    });
    return withoutOldAreaHubLinks.replace(searchLink, areaHubCta);
  }

  let keptAreaHubLink = false;
  const deduplicated = card.replace(anchorPattern, anchor => {
    const href = anchor.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (href !== target) return anchor;
    if (keptAreaHubLink) return '';
    keptAreaHubLink = true;
    return areaHubCta;
  });
  if (keptAreaHubLink) return deduplicated;

  if (/<\/p>/i.test(card)) return card.replace(/<\/p>/i, '</p>' + areaHubCta);
  if (/<a\b/i.test(card)) return card.replace(/<a\b/i, areaHubCta + '<a');
  return card.replace(/<\/article>/i, areaHubCta + '</article>');
}

export function rewriteCityAreaHubLinks(html, citySlug, eligibleSlugs) {
  let output = String(html || '');
  const eligible = eligibleSlugs instanceof Set ? eligibleSlugs : new Set(eligibleSlugs || []);

  output = output.replace(/<article\b(?=[^>]*\bclass=["'][^"']*\barea-card\b[^"']*["'])[^>]*>[\s\S]*?<\/article>/gi, card => {
    const name = areaNameFromCard(card);
    const slug = areaSlug(name);
    if (!name || !eligible.has(slug)) return card;
    return updateArticleCard(card, name, '/' + citySlug + '/' + slug + '/');
  });

  output = output.replace(/<a\b(?=[^>]*\bclass=["'][^"']*\barea-card\b[^"']*["'])[^>]*>[\s\S]*?<\/a>/gi, card => {
    const name = areaNameFromCard(card);
    const slug = areaSlug(name);
    if (!name || !eligible.has(slug)) return card;
    const target = '/' + citySlug + '/' + slug + '/';
    const opening = card.match(/^<a\b[^>]*>/i)?.[0];
    if (!opening) return card;
    return withHref(opening, target) + card.slice(opening.length);
  });

  return output;
}


export function findUnlinkedEligibleAreaCards(html, citySlug, eligibleSlugs) {
  const eligible = eligibleSlugs instanceof Set ? eligibleSlugs : new Set(eligibleSlugs || []);
  const unresolved = [];
  const inspect = (card, wholeAnchor = false) => {
    const name = areaNameFromCard(card);
    const slug = areaSlug(name);
    if (!name || !eligible.has(slug)) return;
    const target = '/' + citySlug + '/' + slug + '/';
    const anchors = [...card.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi)];
    const directLinks = wholeAnchor
      ? [card.match(/^<a\b[^>]*>/i)?.[0]?.match(/\bhref=["']([^"']+)["']/i)?.[1]].filter(Boolean).filter(href => href === target)
      : anchors.map(match => match[0].match(/\bhref=["']([^"']+)["']/i)?.[1]).filter(href => href === target);
    const staleSearchLink = /href=["'][^"']*global-search\.html(?:\?[^"']*)?["']/i.test(card);
    if (directLinks.length !== 1 || staleSearchLink) unresolved.push(name);
  };

  String(html || '').replace(/<article\b(?=[^>]*\bclass=["'][^"']*\barea-card\b[^"']*["'])[^>]*>[\s\S]*?<\/article>/gi, card => {
    inspect(card, false);
    return card;
  });
  String(html || '').replace(/<a\b(?=[^>]*\bclass=["'][^"']*\barea-card\b[^"']*["'])[^>]*>[\s\S]*?<\/a>/gi, card => {
    inspect(card, true);
    return card;
  });
  return unresolved;
}

async function verifiedEligibleAreaSlugs(citySlug, pageState) {
  const eligible = new Set();
  const prefix = 'areaHub|' + citySlug + '||';
  for (const [key, state] of Object.entries(pageState.pages || {})) {
    if (!key.startsWith(prefix) || state?.status !== 'index' || state?.robots !== 'index,follow' || state?.sitemap !== true || state?.linkable !== true) continue;
    const slug = key.slice(prefix.length);
    const relativePath = state.path || citySlug + '/' + slug + '/index.html';
    const html = await readFile(relativePath, 'utf8').catch(() => '');
    if (!html) throw new Error('Indexable Area Hub file is missing: ' + relativePath);
    const canonical = new URL(citySlug + '/' + slug + '/', BASE).href;
    const robots = html.match(/<meta\b[^>]*\bname=["']robots["'][^>]*>/i)?.[0] || '';
    const robotsContent = robots.match(/\bcontent=["']([^"']+)["']/i)?.[1] || '';
    const canonicalTags = [...html.matchAll(/<link\b[^>]*\brel=["']canonical["'][^>]*>/gi)];
    const canonicalValues = canonicalTags.map(match => match[0].match(/\bhref=["']([^"']+)["']/i)?.[1]).filter(Boolean);
    if (!/\bindex\b/i.test(robotsContent) || /\bnoindex\b/i.test(robotsContent)) {
      throw new Error('Area Hub state says index but page robots are not indexable: ' + relativePath);
    }
    if (canonicalValues.length !== 1 || canonicalValues[0] !== canonical) {
      throw new Error('Area Hub canonical mismatch for ' + relativePath + ': ' + canonicalValues.join(', '));
    }
    eligible.add(slug);
  }
  return eligible;
}

async function main() {
  const pageState = JSON.parse(await readFile('data/seo-page-state.json', 'utf8'));
  const checkOnly = process.argv.includes('--check');
  let filesChecked = 0, filesChanged = 0, cardsLinked = 0;

  for (const citySlug of CITY_SLUGS) {
    const eligible = await verifiedEligibleAreaSlugs(citySlug, pageState);
    console.log('Eligible Area Hubs for ' + citySlug + ': ' + (eligible.size ? [...eligible].join(', ') : 'none'));
    if (!eligible.size) continue;
    for (const path of [citySlug + '.html', citySlug + '/index.html']) {
      const original = await readFile(path, 'utf8').catch(() => '');
      if (!original) continue;
      filesChecked++;
      const updated = rewriteCityAreaHubLinks(original, citySlug, eligible);
      const unresolved = findUnlinkedEligibleAreaCards(updated, citySlug, eligible);
      if (unresolved.length) throw new Error('Eligible city area cards still lack a direct Area Hub link in ' + path + ': ' + unresolved.join(', '));
      const foundLinks = [...updated.matchAll(new RegExp('href=["\\\']/' + citySlug + '/([^/"\\\']+)/["\\\']', 'g'))]
        .filter(match => eligible.has(match[1])).length;
      cardsLinked += foundLinks;
      if (updated === original) continue;
      if (checkOnly) throw new Error('City area cards are not linked to verified Area Hubs: ' + path);
      await writeFile(path, updated, 'utf8');
      filesChanged++;
      console.log('Updated ' + path + ' with direct Area Hub links.');
    }
  }

  console.log(JSON.stringify({ filesChecked, filesChanged, directAreaHubLinksFound: cardsLinked, checkOnly }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
