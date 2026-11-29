import assert from 'node:assert/strict';
import { areaSlug, findUnlinkedEligibleAreaCards, rewriteCityAreaHubLinks } from '../scripts/link-city-area-hubs.mjs';

const eligible = new Set(['basavanagudi','indiranagar','kishan-colony-charan-singh-nagar']);

const bengaluru = '<article class="area-card"><span class="area-count">12 listings</span><h3>Basavanagudi</h3><p>Active locality records.</p><a href="/global-search.html?q=Basavanagudi%20Bengaluru">Explore Basavanagudi listings ↗</a></article>';
const bengaluruFixed = rewriteCityAreaHubLinks(bengaluru, 'bengaluru', eligible);
assert.match(bengaluruFixed, /href="\/bengaluru\/basavanagudi\/"/);
assert.match(bengaluruFixed, /Explore Basavanagudi Area Guide/);
assert.doesNotMatch(bengaluruFixed, /global-search\.html/);

const alreadyLinked = '<article class="area-card"><h3>Basavanagudi</h3><p>Area info.</p><a href="/global-search.html?q=Basavanagudi%20Bengaluru">Explore Basavanagudi listings ↗</a><a class="area-guide-link" href="/bengaluru/basavanagudi/">Open area guide →</a></article>';
const alreadyLinkedFixed = rewriteCityAreaHubLinks(alreadyLinked, 'bengaluru', eligible);
assert.equal((alreadyLinkedFixed.match(/href="\/bengaluru\/basavanagudi\//g) || []).length, 1);
assert.match(alreadyLinkedFixed, /Explore Basavanagudi Area Guide/);
assert.doesNotMatch(alreadyLinkedFixed, /global-search\.html/);
assert.deepEqual(findUnlinkedEligibleAreaCards(alreadyLinkedFixed, 'bengaluru', eligible), []);

const duplicateDirect = '<article class="area-card"><h3>Basavanagudi</h3><p>Area info.</p><a href="/bengaluru/basavanagudi/">Explore Basavanagudi Area Guide ↗</a><a class="area-guide-link" href="/bengaluru/basavanagudi/">Open area guide →</a></article>';
const duplicateDirectFixed = rewriteCityAreaHubLinks(duplicateDirect, 'bengaluru', eligible);
assert.equal((duplicateDirectFixed.match(/href="\/bengaluru\/basavanagudi\//g) || []).length, 1);
assert.deepEqual(findUnlinkedEligibleAreaCards(duplicateDirectFixed, 'bengaluru', eligible), []);
assert.deepEqual(findUnlinkedEligibleAreaCards(duplicateDirect, 'bengaluru', eligible), ['Basavanagudi']);
assert.deepEqual(findUnlinkedEligibleAreaCards(bengaluru, 'bengaluru', eligible), ['Basavanagudi']);

const sikar = '<article class="area-card"><span class="area-count">4 listings</span><h3>Kishan Colony, Charan Singh Nagar</h3><p>Area facts.</p><a href="/sikar/hostel/">Browse Hostels &amp; PGs in Sikar →</a></article>';
const sikarFixed = rewriteCityAreaHubLinks(sikar, 'sikar', eligible);
assert.match(sikarFixed, /class="area-hub-link" href="\/sikar\/kishan-colony-charan-singh-nagar\/"/);
assert.match(sikarFixed, /href="\/sikar\/hostel\/"/);

const ahmedabad = '<a class="area-card" href="/ahmedabad/areas/navrangpura/"><span><strong>Navrangpura</strong><small>University campus context</small></span></a>';
const ahmedabadFixed = rewriteCityAreaHubLinks(ahmedabad, 'ahmedabad', new Set(['navrangpura']));
assert.match(ahmedabadFixed, /href="\/ahmedabad\/navrangpura\/"/);
assert.match(ahmedabadFixed, /<strong>Navrangpura<\/strong>/);

const ineligible = '<article class="area-card"><h3>Koramangala</h3><p>Only two records.</p><a href="/global-search.html?q=Koramangala">Explore Koramangala listings</a></article>';
assert.equal(rewriteCityAreaHubLinks(ineligible, 'bengaluru', eligible), ineligible);
assert.deepEqual(findUnlinkedEligibleAreaCards(ineligible, 'bengaluru', eligible), []);

assert.equal(rewriteCityAreaHubLinks(bengaluruFixed, 'bengaluru', eligible), bengaluruFixed);
assert.equal(areaSlug('Kishan Colony, Charan Singh Nagar'), 'kishan-colony-charan-singh-nagar');
console.log('City Area Hub link tests passed.');
