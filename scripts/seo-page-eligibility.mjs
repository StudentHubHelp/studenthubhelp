import { readFile } from 'node:fs/promises';

export const RULES = JSON.parse(await readFile(new URL('../data/seo-page-rules.json', import.meta.url), 'utf8'));
export const CATEGORIES = Object.freeze([...RULES.categories]);

/**
 * All published SEO landing-page types are eligible for indexing.
 * Publication is controlled by the page generator: empty candidate areas are
 * not generated. Listing/verification/editorial thresholds must never add
 * noindex, omit, or redirect states to an already published landing page.
 */
export function pageMeetsThreshold({ type }) {
  if (!RULES.rules[type]) throw new Error('Unknown SEO page type: ' + type);
  return true;
}

export function decidePageState(input) {
  const previous = input.previousState || {};
  return {
    status: 'index',
    robots: 'index,follow',
    sitemap: true,
    linkable: true,
    belowThresholdSince: null,
    reason: previous.status === 'index' ? 'preserved-indexable' : 'published-indexable'
  };
}

export function pageStateKey({ type, citySlug, categorySlug = '', areaSlug = '' }) {
  return [type, citySlug, categorySlug, areaSlug].join('|');
}

export function parentPath({ type, citySlug, categorySlug = '' }) {
  if (type === 'areaCategory') return '/' + citySlug + '/' + categorySlug + '/';
  if (type === 'areaHub') return '/' + citySlug + '/';
  if (type === 'cityCategory') return '/' + citySlug + '/';
  return '/student-cities.html';
}
