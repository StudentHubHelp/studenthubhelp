import { readFile } from 'node:fs/promises';

export const RULES = JSON.parse(await readFile(new URL('../data/seo-page-rules.json', import.meta.url), 'utf8'));
export const CATEGORIES = Object.freeze([...RULES.categories]);

/**
 * Every published SEO landing page with at least one active listing is
 * indexable. Empty pages are not published; they are never given noindex.
 */
export function pageMeetsThreshold({ type, listingCount = 0 }) {
  if (!RULES.rules[type]) throw new Error('Unknown SEO page type: ' + type);
  return type === 'studentCitiesHub' || type === 'cityHub' || listingCount >= 1;
}

export function decidePageState(input) {
  const previous = input.previousState || {};
  if (!pageMeetsThreshold(input)) {
    return {
      status: 'omit',
      robots: null,
      sitemap: false,
      linkable: false,
      belowThresholdSince: null,
      reason: 'no-active-listings'
    };
  }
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
