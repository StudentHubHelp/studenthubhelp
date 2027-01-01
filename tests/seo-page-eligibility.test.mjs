import assert from 'node:assert/strict';
import { decidePageState, pageMeetsThreshold, pageStateKey, parentPath } from '../scripts/seo-page-eligibility.mjs';

// Optional enrichment is never an indexing prerequisite. Missing images, maps,
 // phone numbers, facilities, descriptions or verification must not demote a
 // published page when its active-listing eligibility rule is satisfied.
for (const type of ['cityCategory','areaHub','areaCategory']) {
  assert.equal(pageMeetsThreshold({
    type,
    listingCount: 1,
    image: null,
    images: [],
    google_maps_url: null,
    phone: null,
    facilities: null,
    description: null,
    verified: false
  }), true);
  assert.equal(pageMeetsThreshold({ type, listingCount: 1 }), true);
  assert.equal(pageMeetsThreshold({ type, listingCount: 0 }), false);
  const published = decidePageState({ type, listingCount: 1 });
  assert.equal(published.status, 'index');
  assert.equal(published.robots, 'index,follow');
  assert.equal(published.sitemap, true);
  assert.equal(published.linkable, true);
  const empty = decidePageState({ type, listingCount: 0, previousState: { status: 'index', everIndexed: true } });
  assert.equal(empty.status, 'omit');
  assert.equal(empty.robots, null);
  assert.equal(empty.sitemap, false);
}
assert.equal(pageMeetsThreshold({ type:'cityHub', listingCount:0 }), true);
assert.equal(decidePageState({ type:'cityHub', listingCount:0 }).status, 'index');
assert.equal(decidePageState({ type:'cityHub', listingCount:0 }).sitemap, true);
assert.equal(pageMeetsThreshold({ type:'studentCitiesHub', cityCount:0 }), true);
assert.equal(decidePageState({ type:'studentCitiesHub', cityCount:0 }).status, 'index');
assert.equal(pageStateKey({type:'areaCategory',citySlug:'sikar',categorySlug:'library',areaSlug:'nawalgarh-road'}),'areaCategory|sikar|library|nawalgarh-road');
assert.equal(parentPath({type:'areaCategory',citySlug:'sikar',categorySlug:'library'}),'/sikar/library/');
console.log('Published SEO page indexing policy tests passed.');
