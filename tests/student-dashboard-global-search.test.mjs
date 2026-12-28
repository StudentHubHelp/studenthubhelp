import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../student-dashboard.html', import.meta.url), 'utf8');
const engine = readFileSync(new URL('../student-dashboard-search-engine.js', import.meta.url), 'utf8');

test('Student Dashboard loads the same Global Search intelligence stack in dependency order', () => {
  const scripts = [
    '/student-dashboard-search-engine.js',
    '/js/location-intelligence-registry.js',
    '/js/nearby-search.js',
    '/search-query-parser.js',
    '/search-phase6-universal.js',
    '/search-relevance-fix.js',
    '/search-distance-intelligence.js',
    '/search-phase1-intelligence.js',
    '/search-phase2-intelligence.js',
    '/search-phase3-location-intelligence.js',
    '/search-phase4-final-fusion.js',
    '/search-phase5-natural-language.js'
  ];
  let previous = -1;
  for (const src of scripts) {
    const position = html.indexOf(`src="${src}"`);
    assert.ok(position > previous, `missing or out-of-order script: ${src}`);
    previous = position;
  }
});

test('Overview and Explore search share the same query and results path', () => {
  assert.match(html, /function handleOverviewSearch\(value\)[\s\S]*?handleExploreSearch\(query\)/);
  assert.match(html, /function handleExploreSearch\(v\)\{currentExploreSearch=String\(v\|\|""\)\.trim\(\);renderExploreProperties\(\)\}/);
  assert.match(html, /window\.StudentHubDashboardSearch\.search\(getVisibleBaseProperties\(\),currentExploreSearch,currentExploreCategory\)/);
});

test('Student search delegates to Global Search universal filtering and ranking', () => {
  assert.match(engine, /window\.StudentHubUniversalSearch\.search\(rows,q,window\.ranked\)/);
  assert.match(engine, /__category:categoryByTable\[row\.table\]/);
  assert.match(engine, /hostels:'hostel'.*tiffins:'tiffin'.*libraries:'library'.*cafes:'cafe'.*bookstores:'bookstore'/);
});

test('Student-specific verified, category and sorting controls remain in place', () => {
  assert.match(html, /function getVisibleBaseProperties\(\)\{return verifiedOnly\?/);
  assert.match(engine, /selectedCategory/);
  assert.match(html, /currentExploreSort==="rating"/);
  assert.match(html, /currentExploreSort==="name"/);
  assert.match(html, /currentExploreSort==="newest"/);
  assert.match(html, /function clearExploreFilters\(\)[\s\S]*?verifiedOnly=true/);
});

test('Both Student searchbars provide accessible keyboard-operable suggestions', () => {
  assert.match(engine, /attachSuggestions\('overviewSearchInput','handleOverviewSearch'\)/);
  assert.match(engine, /attachSuggestions\('exploreSearchInput','handleExploreSearch'\)/);
  assert.match(engine, /aria-autocomplete/);
  assert.match(engine, /ArrowDown/);
  assert.match(engine, /event\.key === 'Escape'/);
  assert.match(engine, /slice\(0,6\)/);
});
