export const PUBLIC_STATUSES = new Set(['active','published','approved','live']);

export const TOP5_CATEGORIES = Object.freeze([
  { key:'hostel', table:'hostels', slug:'top-hostels', label:'Hostels', singular:'hostel', finder:'pg-finder.html', banner:'/assets/optimized/q50/hostel-banner.webp', icon:'🏠' },
  { key:'pg', table:'hostels', slug:'top-pg', label:'PGs', singular:'PG', finder:'pg-finder.html', banner:'/assets/optimized/q50/hostel-banner.webp', icon:'🏡' },
  { key:'tiffin', table:'tiffins', slug:'top-tiffin-services', label:'Tiffin Services', singular:'tiffin service', finder:'tiffin-finder.html', banner:'/assets/optimized/q50/tiffin-banner.webp', icon:'🍱' },
  { key:'library', table:'libraries', slug:'top-libraries', label:'Libraries', singular:'library', finder:'library-finder.html', banner:'/assets/optimized/q50/library-banner.webp', icon:'📚' },
  { key:'cafe', table:'cafes', slug:'top-cafes', label:'Cafes', singular:'cafe', finder:'cafe-finder.html', banner:'/assets/optimized/q50/cafe-banner.webp', icon:'☕' },
  { key:'bookstore', table:'bookstores', slug:'top-bookstores', label:'Bookstores', singular:'bookstore', finder:'bookstore-finder.html', banner:'/assets/optimized/q50/bookstore-banner.webp', icon:'📖' }
]);

export function clean(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

export function slugify(value) {
  return clean(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90);
}

export function normalizeKey(value) {
  return clean(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
}

export function buildCityAliases(cityData = {}) {
  const map = new Map();
  for (const city of cityData.canonicalCities || []) {
    for (const alias of [city.name, ...(city.seoAliases || []), ...(city.searchAliases || [])]) {
      const key = normalizeKey(alias);
      if (key) map.set(key, { name:city.name, slug:city.slug || slugify(city.name), state:city.state || '' });
    }
  }
  return map;
}

export function canonicalCity(value, aliases = new Map()) {
  const match = aliases.get(normalizeKey(value));
  if (match) return match;
  const name = clean(value);
  return name ? { name, slug:slugify(name), state:'' } : null;
}

export function accommodationKinds(row) {
  const value = clean(row?.type || row?.accommodation_type || '');
  const text = normalizeKey(value);
  const hasHostel = /(^|\s)hostel(s)?($|\s)/.test(text);
  const hasPg = /(^|\s)pg($|\s)|paying guest/.test(text);
  return { hostel:hasHostel, pg:hasPg };
}

export function accommodationGender(row) {
  // Prefer the accommodation's own type/name. House rules may mention a
  // prohibited gender (e.g. "men are prohibited"); that is not co-ed evidence.
  const identity = normalizeKey([row?.type, row?.name].filter(Boolean).join(' '));
  if (/\b(co ed|coed|unisex|mixed)\b/.test(identity)) return 'unisex';
  const identityGirls = /\b(girls?|women|female|ladies)\b/.test(identity);
  const identityBoys = /\b(boys?|men|male|gents)\b/.test(identity);
  if (identityGirls && !identityBoys) return 'girls';
  if (identityBoys && !identityGirls) return 'boys';
  if (identityGirls && identityBoys) return 'unisex';

  const rules = normalizeKey(row?.rules);
  const girlsOnly = /\b(?:only\s+(?:for\s+)?(?:girls?|women|female|ladies)|(?:girls?|women|female|ladies)\s+only|exclusively\s+(?:for\s+)?(?:girls?|women|female|ladies))\b/.test(rules);
  const boysOnly = /\b(?:only\s+(?:for\s+)?(?:boys?|men|male|gents)|(?:boys?|men|male|gents)\s+only|exclusively\s+(?:for\s+)?(?:boys?|men|male|gents))\b/.test(rules);
  if (girlsOnly && !boysOnly) return 'girls';
  if (boysOnly && !girlsOnly) return 'boys';
  if (/\b(co ed|coed|unisex|mixed)\b/.test(rules)) return 'unisex';
  return 'unknown';
}

export function isPublicListing(row) {
  return PUBLIC_STATUSES.has(clean(row?.status).toLowerCase()) && !!clean(row?.name || row?.service_name) && !!clean(row?.slug);
}

export function categoryMatches(row, categoryKey) {
  if (!isPublicListing(row)) return false;
  if (categoryKey === 'hostel' || categoryKey === 'pg') return accommodationKinds(row)[categoryKey];
  return true;
}

export function dedupeListings(rows) {
  const seen = new Set();
  return rows.filter(row => {
    const identity = clean(row.slug) || String(row.property_id || row.id || '');
    if (!identity || seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}

function hasImage(row) {
  return !!(row?.image || row?.images || row?.image_url || row?.image_urls);
}

function ratingValue(row) {
  const n = Number(row?.rating);
  return Number.isFinite(n) && n >= 0 && n <= 5 ? n : null;
}

export function listingCompletenessScore(row, categoryKey) {
  let score = 0;
  if (row?.verified === true) score += 20;
  if (hasImage(row)) score += 12;
  if (clean(row?.address).length >= 12) score += 12;
  if (clean(row?.area)) score += 8;
  if (clean(row?.phone || row?.whatsapp)) score += 8;
  if (clean(row?.description).length >= 80) score += 12;
  if (clean(row?.facilities).length >= 20) score += 10;
  const rating = ratingValue(row);
  if (rating !== null) score += rating * 2;
  const categorySignals = {
    hostel:['type','room_types','food_available','total_beds','rules'],
    pg:['type','room_types','food_available','monthly_rent','rules'],
    tiffin:['meal_type','food_type','timings','delivery_available','monthly_plan'],
    library:['timing','open_24_hours','seating_capacity','wifi','charging_point'],
    cafe:['timing','opening_time','closing_time','seating_capacity','wifi'],
    bookstore:['categories','competitive_books','stationery','exam_books','opening_time']
  }[categoryKey] || [];
  const filled = categorySignals.filter(key => {
    const value = row?.[key];
    return value !== null && value !== undefined && value !== '' && value !== false;
  }).length;
  score += Math.min(18, filled * 3);
  return Math.round(score * 100) / 100;
}

export function rankListings(rows, categoryKey) {
  return dedupeListings(rows.filter(row => categoryMatches(row, categoryKey)))
    .map(row => ({ ...row, _top5Score:listingCompletenessScore(row, categoryKey) }))
    .sort((a,b) => b._top5Score - a._top5Score ||
      clean(a.name).localeCompare(clean(b.name), 'en', { sensitivity:'base' }) ||
      clean(a.slug).localeCompare(clean(b.slug)));
}

export function classifyArea(value, cityName, stateName = '') {
  let area = clean(value);
  if (!area) return '';
  const suffixes = ['India', stateName, cityName].filter(Boolean).sort((a,b)=>b.length-a.length);
  for (const suffix of suffixes) {
    const lowerArea = area.toLowerCase();
    const lowerSuffix = clean(suffix).toLowerCase();
    if (lowerArea.endsWith(', ' + lowerSuffix)) area = area.slice(0, -(lowerSuffix.length + 2)).trim();
    else if (lowerArea.endsWith(' ' + lowerSuffix)) area = area.slice(0, -(lowerSuffix.length + 1)).trim();
    else if (lowerArea === lowerSuffix) area = '';
  }
  return area.replace(/^[,\s]+|[,\s]+$/g, '').replace(/\s+/g, ' ');
}

export function areaMatches(row, areaName) {
  const target = normalizeKey(areaName);
  if (!target) return false;
  const area = normalizeKey(row?.area);
  const address = normalizeKey(row?.address);
  if (target === 'piprali road') {
    return /\bpiprali (road|rd)\b/.test(area) || /\bpiprali (road|rd)\b/.test(address);
  }
  const phrase = ' ' + target + ' ';
  return (' ' + area + ' ').includes(phrase) || (' ' + address + ' ').includes(phrase);
}

export function candidateAreaNames(rows, cityName, stateName = '') {
  const names = new Map();
  for (const row of rows) {
    const area = classifyArea(row.area, cityName, stateName);
    if (!area) continue;
    const parts = area.split(/[,/|]+/).map(clean).filter(Boolean);
    for (const rawPart of parts) {
      const part = /^piprali\s+rd$/i.test(rawPart) ? 'Piprali Road' : rawPart;
      const key = normalizeKey(part);
      if (key && !names.has(key)) names.set(key, part);
    }
  }
  if (normalizeKey(cityName) === 'sikar' && rows.some(row => areaMatches(row, 'Piprali Road'))) {
    names.set('piprali road', 'Piprali Road');
  }
  return [...names.values()].sort((a,b)=>a.localeCompare(b, 'en', {sensitivity:'base'}));
}

export function selectTopFive(rows, categoryKey) {
  return rankListings(rows, categoryKey).slice(0, 5);
}
