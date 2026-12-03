import assert from 'node:assert/strict';
import { decidePageState, pageMeetsThreshold, pageStateKey, parentPath } from '../scripts/seo-page-eligibility.mjs';

for (const type of ['cityHub','cityCategory','areaHub','areaCategory','studentCitiesHub']) {
  assert.equal(pageMeetsThreshold({ type, listingCount: 0, verifiedCount: 0, categoryCount: 0, profileComplete: false, cityCount: 0 }), true);
  const state = decidePageState({ type, listingCount: 0, verifiedCount: 0, categoryCount: 0, profileComplete: false, cityCount: 0 });
  assert.equal(state.status, 'index');
  assert.equal(state.robots, 'index,follow');
  assert.equal(state.sitemap, true);
  assert.equal(state.linkable, true);
}

const previousNoindex = decidePageState({
  type: 'areaCategory',
  listingCount: 0,
  previousState: { status: 'noindex-grace', belowThresholdSince: '2026-10-01T00:00:00.000Z' },
  now: '2026-12-03T00:00:00.000Z'
});
assert.equal(previousNoindex.status, 'index');
assert.equal(previousNoindex.sitemap, true);

const previousRedirect = decidePageState({
  type: 'cityCategory',
  listingCount: 0,
  previousState: { status: 'redirect', everIndexed: true },
  now: '2026-12-03T00:00:00.000Z'
});
assert.equal(previousRedirect.status, 'index');
assert.equal(previousRedirect.robots, 'index,follow');

assert.equal(pageStateKey({type:'areaCategory',citySlug:'sikar',categorySlug:'library',areaSlug:'nawalgarh-road'}),'areaCategory|sikar|library|nawalgarh-road');
assert.equal(parentPath({type:'areaCategory',citySlug:'sikar',categorySlug:'library'}),'/sikar/library/');
console.log('Published SEO page indexing policy tests passed.');
