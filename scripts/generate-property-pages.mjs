// Final property SEO regeneration: include the latest runtime SEO/GEO layer.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildPropertySeoTitle } from './property-seo-title.mjs';
// Keep this generator in the sitemap-sync trigger path when shared property-title logic changes.

// Keep every generated property URL synchronized with the shared property-details app, including the unified owner-claim handoff.

const ROOT = process.cwd();
const BASE_URL = (process.env.BASE_URL || 'https://studenthubhelp.in').replace(/\/+$/, '');
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://idurlccrarznnnqixxsd.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_KEY || process.env.SUPABASE_ANON_KEY;
if (!SUPABASE_KEY) throw new Error('Missing SUPABASE_KEY / SUPABASE_ANON_KEY.');

const CATEGORIES = [
  { table: 'hostels', type: 'hostel' },
  { table: 'tiffins', type: 'tiffin' },
  { table: 'libraries', type: 'library' },
  { table: 'cafes', type: 'cafe' },
  { table: 'bookstores', type: 'bookstore' }
];

const PROPERTY_TITLE_COUNTS = new Map();
const PROPERTY_TITLE_USED = new Set();
function uniquePropertyTitle(title) {
  const key = String(title || '').toLowerCase();
  const count = PROPERTY_TITLE_COUNTS.get(key) || 0;
  PROPERTY_TITLE_COUNTS.set(key, count + 1);
  if (count === 0 && !PROPERTY_TITLE_USED.has(key)) {
    PROPERTY_TITLE_USED.add(key);
    return title;
  }
  const parts = String(title || '').split(' | ');
  const namePart = parts[0] || 'Property';
  const locationPart = parts[1] || 'Student service';
  const brand = parts.slice(2).join(' | ') || 'StudentHubHelp';
  let ordinal = count + 1;
  while (true) {
    const suffix = ' (' + ordinal + ')';
    const maxNameLength = 60 - suffix.length - locationPart.length - brand.length - 6;
    const safeName = namePart.length > maxNameLength
      ? (maxNameLength >= 2 ? namePart.slice(0, maxNameLength - 1).trimEnd() + '…' : namePart.slice(0, Math.max(1, maxNameLength)))
      : namePart;
    const candidate = safeName + suffix + ' | ' + locationPart + ' | ' + brand;
    const candidateKey = candidate.toLowerCase();
    if (candidate.length <= 60 && !PROPERTY_TITLE_USED.has(candidateKey)) {
      PROPERTY_TITLE_USED.add(candidateKey);
      return candidate;
    }
    ordinal += 1;
  }
}

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function firstImageUrl(record) {
  const keys = ['images', 'image_urls', 'gallery_images', 'gallery', 'photos', 'image', 'image_url', 'photo_url', 'property_images'];
  function find(value) {
    if (value == null || value === '') return '';
    if (Array.isArray(value)) {
      for (const item of value) {
        const found = find(item);
        if (found) return found;
      }
      return '';
    }
    if (typeof value === 'object') return find(value.url || value.image_url || value.src || value.path || value.publicUrl);
    if (typeof value !== 'string') return '';
    const raw = value.trim();
    if (!raw) return '';
    try {
      const parsed = JSON.parse(raw);
      if (parsed !== raw) return find(parsed);
    } catch {}
    const parts = raw.split(/\r?\n|,\s*(?=https?:\/\/)/i);
    for (const part of parts) {
      const candidate = part.trim().replace(/^['"]|['"]$/g, '');
      try {
        const parsed = new URL(candidate);
        if (parsed.protocol === 'https:') return parsed.href;
      } catch {}
    }
    return '';
  }
  for (const key of keys) {
    const found = find(record?.[key]);
    if (found) return found;
  }
  return '';
}

async function fetchAll(table) {
  const rows = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const url = new URL(`${SUPABASE_URL}/rest/v1/${table}`);
    url.searchParams.set('select', '*');
    url.searchParams.set('order', 'id.asc');
    const response = await fetch(url, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        Range: `${offset}-${offset + pageSize - 1}`,
        'Range-Unit': 'items',
        Prefer: 'count=exact'
      }
    });
    if (!response.ok) throw new Error(`Supabase read failed for ${table}: HTTP ${response.status} ${(await response.text()).slice(0, 400)}`);
    const batch = await response.json();
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

function factText(value) {
  if (value === true) return 'Available';
  if (value === false || value == null) return '';
  if (Array.isArray(value)) return value.map(factText).filter(Boolean).join(', ');
  if (typeof value === 'object') {
    const candidate = value.label || value.name || value.value || value.title;
    return candidate ? factText(candidate) : '';
  }
  const raw = String(value).replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map(factText).filter(Boolean).join(', ');
    } catch {}
  }
  return raw;
}

function buildPropertyFacts(type, record) {
  const facts = [];
  const add = (label, value) => {
    const formatted = factText(value);
    if (formatted && !facts.some(([existingLabel]) => existingLabel === label)) facts.push([label, formatted]);
  };
  const fields = {
    hostel: [
      ['Room types', record.room_types], ['Room sharing', record.room_sharing],
      ['Food arrangement', record.food_available], ['Food type', record.food_type],
      ['Total beds', record.total_beds], ['Available beds', record.available_beds],
      ['Attached bathroom', record.attached_bathroom], ['Air conditioning', record.ac_available],
      ['Wi-Fi', record.wifi], ['Electricity included', record.electricity_included],
      ['Water', record.water_available], ['Laundry', record.laundry],
      ['Parking', record.parking], ['Mess available', record.mess_available],
      ['House rules', record.rules]
    ],
    tiffin: [
      ['Service area', record.service_area], ['Meal type', record.meal_type],
      ['Food type', record.food_type], ['Plan type', record.plan_type],
      ['Breakfast', record.breakfast_available], ['Lunch', record.lunch_available],
      ['Dinner', record.dinner_available], ['Delivery', record.delivery_available],
      ['Jain food', record.jain_food], ['Home delivery', record.home_delivery],
      ['Subscription', record.subscription_available], ['Custom meals', record.custom_meal],
      ['Menu details', record.menu]
    ],
    library: [
      ['Library type', record.library_type], ['24-hour access', record.open_24_hours],
      ['Seating capacity', record.seating_capacity], ['Available seats', record.available_seats],
      ['Air conditioning', record.ac_available], ['Wi-Fi', record.wifi],
      ['Charging points', record.charging_point], ['Lockers', record.locker],
      ['Parking', record.parking], ['Newspapers', record.newspaper],
      ['Separate cabins', record.separate_cabin], ['Girls section', record.girls_section],
      ['Boys section', record.boys_section], ['Power backup', record.power_backup],
      ['Drinking water', record.water], ['CCTV', record.cctv]
    ],
    cafe: [
      ['Cuisine', record.cuisine], ['Seating capacity', record.seating_capacity],
      ['Wi-Fi', record.wifi], ['Air conditioning', record.ac],
      ['Parking', record.parking], ['Delivery', record.delivery],
      ['Takeaway', record.takeaway], ['Online ordering', record.online_order],
      ['UPI payment', record.upi_payment]
    ],
    bookstore: [
      ['Book categories', record.categories], ['Classes covered', record.classes],
      ['Competitive exam books', record.competitive_books], ['Stationery', record.stationery],
      ['Second-hand books', record.second_hand_books], ['Book rental', record.book_rental],
      ['Online ordering', record.online_order], ['Home delivery', record.home_delivery],
      ['Exam books', record.exam_books], ['School books', record.school_books],
      ['College books', record.college_books], ['NCERT books', record.ncert_books],
      ['Photocopy', record.photocopy], ['Printing', record.printing],
      ['Lamination', record.lamination], ['Spiral binding', record.spiral_binding],
      ['Study notes', record.notes_available]
    ]
  };
  for (const [label, value] of (fields[type] || [])) add(label, value);
  add('Facilities', record.facilities);
  add('Opening hours', record.timing || record.timings || (
    record.opening_time && record.closing_time
      ? String(record.opening_time) + ' – ' + String(record.closing_time)
      : (record.opening_time || record.closing_time)
  ));
  add('Weekly off', record.weekly_off);
  add('Nearby coaching', record.nearby_coaching);
  add('Landmark', record.landmark);
  add('PIN code', record.pincode);
  if (record.verified === true) add('Listing verification', 'Verified');
  else if (record.verified === false) add('Listing verification', 'Details provided');
  return facts.slice(0, 14);
}

function buildPropertyFaq(type) {
  const categoryFaq = {
    hostel: ['What should I confirm before booking a hostel or PG?', 'Check room type, sharing, available beds, food arrangements, facilities, house rules, deposit and current charges directly with the provider.'],
    tiffin: ['What should I confirm before choosing a tiffin service?', 'Confirm meal type, menu, delivery area, meal timings, dietary needs, plan terms and current charges directly with the provider.'],
    library: ['What should I confirm before choosing a library?', 'Check seating availability, access hours, fees, Wi-Fi, charging points, facilities and current availability before visiting.'],
    cafe: ['What should I check before visiting this cafe?', 'Confirm opening hours, seating, menu, Wi-Fi, parking and current services before visiting.'],
    bookstore: ['What should I confirm before visiting this bookstore?', 'Check book categories, class or exam stock, stationery, photocopy, printing and opening hours directly with the store.']
  };
  const first = categoryFaq[type] || ['What should I confirm before choosing this listing?', 'Confirm the services, location, opening hours and current availability directly with the provider.'];
  return [
    { question: first[0], answer: first[1] },
    { question: 'How can I confirm the location and listing details?', answer: 'Use the address and map information on this page, then confirm the route, current availability and terms directly with the provider. Listing details can change over time.' }
  ];
}

function titleSlug(value){
  return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
}
function propertyCityTokenSet(city){
  const citySlug=titleSlug(city);
  const first=citySlug.split('-')[0];
  const aliases={bengaluru:['bangalore'],chennai:['madras'],gurugram:['gurgaon'],kolkata:['calcutta'],mumbai:['bombay'],delhi:['new','delhi']};
  const stateTokens=new Set(['rajasthan','karnataka','haryana','tamil','nadu','delhi','uttar','pradesh','bihar','maharashtra','gujarat','telangana','madhya','west','bengal','kerala','punjab']);
  return {cityTokens:new Set([...citySlug.split('-'),...(aliases[first]||[])]),stateTokens};
}
function propertyAddressLocality(address,city){
  const {cityTokens,stateTokens}=propertyCityTokenSet(city);
  const parts=String(address||'').split(/[,·]/).map(part=>part.trim()).filter(Boolean).filter(part=>{
    if(/\d/.test(part)) return false;
    const tokens=titleSlug(part).split('-').filter(Boolean);
    if(!tokens.length || tokens.some(token=>stateTokens.has(token))) return false;
    if(tokens.every(token=>cityTokens.has(token))) return false;
    return true;
  });
  return parts.at(-1)||'';
}
function propertyTitleLocality(propertySlug,propertyName,city){
  let parts=titleSlug(propertySlug).split('-').filter(Boolean);
  const nameParts=titleSlug(propertyName).split('-').filter(Boolean);
  if(nameParts.length && parts.slice(0,nameParts.length).join('-')===nameParts.join('-')) parts=parts.slice(nameParts.length);
  const {cityTokens,stateTokens}=propertyCityTokenSet(city);
  while(parts.length && (cityTokens.has(parts.at(-1)) || stateTokens.has(parts.at(-1)))) parts.pop();
  return parts.slice(-3).join(' ');
}

// Always regenerate canonical property pages from the shared details app; do not retain legacy redirect shells.
// The shared app supplies the current runtime SEO title logic to every generated property page.
function buildHtml({ type, slug, name, city, area, address, description, detailsTemplate, heroImage, record = {} }) {
  const canonical = `${BASE_URL}/properties/${type}/${encodeURIComponent(slug)}/`;
  const categoryLabel = ({
    hostel: 'Hostel & PG',
    tiffin: 'Tiffin & Mess',
    library: 'Library & Study Room',
    cafe: 'Cafe',
    bookstore: 'Bookstore & Stationery'
  })[type] || 'Student service';
  const categoryUrl = ({
    hostel: '/pg-finder.html',
    tiffin: '/tiffin-finder.html',
    library: '/library-finder.html',
    cafe: '/cafe-finder.html',
    bookstore: '/bookstore-finder.html'
  })[type] || '/property-index.html';
  const propertyName = String(name || 'Property Details').replace(/\s+/g, ' ').trim();
  const titleCity = String(city || '').replace(/\s+/g, ' ').trim();
  const titleCategory = ({ hostel: 'Hostel', tiffin: 'Tiffin', library: 'Library', cafe: 'Cafe', bookstore: 'Bookstore' })[type] || 'Student service';
  const normalizedArea = titleSlug(area);
  const {cityTokens,stateTokens} = propertyCityTokenSet(titleCity);
  const meaningfulAreaTokens = normalizedArea.split('-').filter(token => token && !cityTokens.has(token) && !stateTokens.has(token));
  const areaIsGeneric = !meaningfulAreaTokens.length;
  const titleLocality = area && !areaIsGeneric ? area : (propertyTitleLocality(slug, propertyName, titleCity) || propertyAddressLocality(address, titleCity) || area || address);
  const title = uniquePropertyTitle(buildPropertySeoTitle(propertyName, titleCategory, titleCity, 60, titleLocality));

  const locationText = [address, area, city].filter(Boolean).map(value => String(value).trim()).filter(Boolean).join(' · ');
  const sourceDescription = String(description || '').replace(/\s+/g, ' ').trim();
  const fallbackDescription = `${propertyName} ${categoryLabel} listing${locationText ? ` in ${locationText}` : ''}.`;
  const contentDescription = (sourceDescription || fallbackDescription).replace(/\s+/g, ' ').trim().slice(0, 2400);
  const facts = buildPropertyFacts(type, record);
  const faqItems = buildPropertyFaq(type);
  const factsHtml = facts.length ? '<section class="section seo-property-facts" aria-label="Available listing details"><h3>Available listing details</h3><ul>' + facts.map(([label, value]) => '<li><strong>' + escapeHtml(label) + ':</strong> ' + escapeHtml(value) + '</li>').join('') + '</ul></section>' : '';
  const faqHtml = '<section class="section seo-property-faq" aria-label="Questions to ask before visiting"><h3>Questions to ask before visiting</h3>' + faqItems.map(item => '<details><summary>' + escapeHtml(item.question) + '</summary><p>' + escapeHtml(item.answer) + '</p></details>').join('') + '</section>';
  const listingIntro = `${propertyName} is listed on StudentHubHelp as a ${categoryLabel.toLowerCase()}${locationText ? ` in ${locationText}` : ''}. This page presents the information currently supplied in the public listing record.`;
  const dataNote = 'Facilities, timings and availability can change. Only supplied listing details are shown; missing information is not assumed. Confirm current services and terms directly with the provider before visiting or booking.';
  let desc = `${contentDescription} ${categoryLabel}${locationText ? ` in ${locationText}` : ''}. Check current details with the provider on StudentHubHelp.`
    .replace(/\s+/g, ' ').trim();
  if (desc.length > 160) desc = desc.slice(0, 157).replace(/\s+\S*$/, '').trim() + '…';

  // Match the category-specific entity types already used by the live property-details app.
  const entityType = ({
    hostel: 'LodgingBusiness',
    tiffin: 'FoodEstablishment',
    library: 'Library',
    cafe: 'CafeOrCoffeeShop',
    bookstore: 'BookStore'
  })[type] || 'Thing';
  const entity = {
    '@type': (address || area || city) ? entityType : 'Thing',
    name: propertyName,
    description: desc,
    url: canonical
  };
  if (address || area || city) {
    entity.address = {
      '@type': 'PostalAddress',
      ...(address ? { streetAddress: String(address) } : {}),
      ...(city ? { addressLocality: String(city) } : {}),
      addressCountry: 'IN'
    };
  }
  if (facts.length) entity.additionalProperty = facts.map(([name, value]) => ({ '@type': 'PropertyValue', name, value }));
  const faqSchema = {
    '@type': 'FAQPage',
    '@id': canonical + '#faq',
    mainEntity: faqItems.map(item => ({ '@type': 'Question', name: item.question, acceptedAnswer: { '@type': 'Answer', text: item.answer } }))
  };
  const schema = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    description: desc,
    url: canonical,
    mainEntity: entity,
    hasPart: faqSchema
  }).replace(/</g, '\\u003c');
  const socialImage = heroImage || BASE_URL + '/share-preview.png?v=whatsapp-v1';
  const socialImageAlt = heroImage
    ? propertyName + ' property photo on StudentHubHelp'
    : propertyName + ' – ' + categoryLabel + ' listing on StudentHubHelp';
  const heroPreload = heroImage
    ? '<link rel="preload" as="image" href="' + escapeHtml(heroImage) + '" fetchpriority="high">\n'
    : '';

  const fallbackHtml = `<section class="card" id="seo-property-fallback" aria-label="Property information">
  <div class="section-kicker">STUDENTHUBHELP LISTING</div>
  <h2>About ${escapeHtml(propertyName)}</h2>
  <p><strong>Category:</strong> ${escapeHtml(categoryLabel)}</p>
  ${locationText ? `<p><strong>Location:</strong> ${escapeHtml(locationText)}</p>` : ''}
  <p>${escapeHtml(contentDescription)}</p>
  <p>${escapeHtml(listingIntro)}</p>
  <p>${escapeHtml(dataNote)}</p>
  ${factsHtml}
  ${faqHtml}
  <nav aria-label="Related StudentHubHelp pages">
    <a href="${categoryUrl}">Browse ${escapeHtml(categoryLabel)} listings</a> ·
    <a href="/property-index.html">Browse all student properties</a> ·
    <a href="/">StudentHubHelp home</a>
  </nav>
</section>`;

  const loadingSkeleton = `<div class="property-skeleton" role="status" aria-label="Loading property details">
  <section class="skeleton-hero">
    <div class="skeleton-gallery"><div class="skeleton-block skeleton-main-photo"></div><div class="skeleton-side"><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div></div></div>
    <div class="skeleton-info">
      <div class="skeleton-title-row"><div class="skeleton-title-copy"><div class="skeleton-block skeleton-kicker"></div><div class="property-title skeleton-title-text" aria-hidden="true">${escapeHtml(propertyName)}</div><p class="skeleton-line-text">${escapeHtml([area, city].filter(Boolean).join(', '))}</p></div><div class="skeleton-block skeleton-verified"></div></div>
      <div class="skeleton-trust"><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div></div>
      <div class="skeleton-actions"><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div></div>
    </div>
  </section>
  <div class="skeleton-content">
    <main class="skeleton-main">
      <section class="skeleton-card"><div class="skeleton-block skeleton-section-kicker"></div><div class="skeleton-block skeleton-section-title"></div><div class="skeleton-facts"><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div></div></section>
      <section class="skeleton-card"><div class="skeleton-block skeleton-section-kicker"></div><div class="skeleton-block skeleton-section-title"></div><div class="skeleton-highlight-grid"><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div></div></section>
      <section class="skeleton-card"><div class="skeleton-block skeleton-section-kicker"></div><div class="skeleton-block skeleton-section-title"></div><div class="skeleton-facts"><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div></div></section>
      <section class="skeleton-card"><div class="skeleton-block skeleton-section-kicker"></div><div class="skeleton-block skeleton-section-title"></div><div class="skeleton-paragraph"><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div></div></section>
      <section class="skeleton-card skeleton-long-card"><div class="skeleton-block skeleton-section-kicker"></div><div class="skeleton-block skeleton-section-title"></div><div class="skeleton-facts"><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div></div></section>
    </main>
    <aside class="skeleton-sidebar">
      <section class="skeleton-card"><div class="skeleton-block skeleton-section-kicker"></div><div class="skeleton-block skeleton-section-title"></div><div class="skeleton-block skeleton-status-pill"></div><div class="skeleton-sidebar-lines"><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div></div><div class="skeleton-block skeleton-sidebar-note"></div></section>
      <section class="skeleton-card"><div class="skeleton-block skeleton-section-kicker"></div><div class="skeleton-block skeleton-section-title"></div><div class="skeleton-block skeleton-contact-line"></div><div class="skeleton-block skeleton-contact-line"></div></section>
    </aside>
  </div>
  <span class="skeleton-status">Loading property details…</span>
</div>`;
  // Remove inherited favicon tags (including the old purple-N SVG) before rendering.
  const cleanTemplate = detailsTemplate
    // Property pages live at nested URLs: keep only the root-absolute mobile stylesheet.
    .replace(/<link\b(?=[^>]*\bhref\s*=\s*["']mobile\.css(?:\?[^"']*)?["'])[^>]*>\s*/gi, '')
    .replace(/<link\b(?=[^>]*\brel\s*=\s*["'](?:icon|shortcut icon|alternate icon)["'])[^>]*>\s*/gi, '')
    .replace(/<link\b(?=[^>]*\brel\s*=\s*["']apple-touch-icon["'])[^>]*>\s*/gi, '')
    .replace(/<meta\b(?=[^>]*\bproperty\s*=\s*["']og:image:secure_url["'])[^>]*>\s*/gi, '')
    .replace(/<meta\b(?=[^>]*\bproperty\s*=\s*["']og:image:alt["'])[^>]*>\s*/gi, '');
  const withJsClass = cleanTemplate;
  const renderedTemplate = withJsClass.replace(/<head([^>]*)>/i, (_match, attributes) =>
    '<head' + attributes + '>\n' +
    '<script>document.documentElement.classList.add("js");</script>\n' +
    '<link rel="icon" type="image/webp" href="/logo-optimized.webp">\n' +
    '<link rel="shortcut icon" type="image/webp" href="/logo-optimized.webp">\n' +
    '<link rel="apple-touch-icon" href="/logo.png">\n' +
    '<meta property="og:image:secure_url" content="' + escapeHtml(socialImage) + '">\n' +
    '<meta property="og:image:alt" content="' + escapeHtml(socialImageAlt) + '">\n' + heroPreload);
  return renderedTemplate
    .replace(/<!--PROPERTY_APP_START-->[\s\S]*?<!--PROPERTY_APP_END-->/i, `<!--PROPERTY_APP_START--><div id="app" aria-busy="true">${loadingSkeleton}</div><section class="seo-fallback-content" aria-label="Property information">${fallbackHtml}</section><!--PROPERTY_APP_END-->`)
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta id="metaDescription" name="description" content="[^"]*">/i, `<meta id="metaDescription" name="description" content="${escapeHtml(desc)}">`)
    // Clean property URLs must be indexable in the first HTML response; do not rely on JS to remove noindex.
    .replace(/<meta\b(?=[^>]*\bname\s*=\s*["']robots["'])[^>]*>/i, '<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">')
    .replace(/<meta id="ogTitle" property="og:title" content="[^"]*">/i, `<meta id="ogTitle" property="og:title" content="${escapeHtml(title)}">`)
    .replace(/<meta id="ogDescription" property="og:description" content="[^"]*">/i, `<meta id="ogDescription" property="og:description" content="${escapeHtml(desc)}">`)
    .replace(/<meta id="ogUrl" property="og:url" content="[^"]*">/i, `<meta id="ogUrl" property="og:url" content="${escapeHtml(canonical)}">`)
    // Social crawlers do not execute JavaScript: publish the property photo (or branded fallback) in the first HTML response.
    .replace(/<meta id="ogImage" property="og:image" content="[^"]*">/i, '<meta id="ogImage" property="og:image" content="' + escapeHtml(socialImage) + '">')
    .replace(/<meta id="twitterImage" name="twitter:image" content="[^"]*">/i, '<meta id="twitterImage" name="twitter:image" content="' + escapeHtml(socialImage) + '">')
    .replace(/<meta id="twitterTitle" name="twitter:title" content="[^"]*">/i, `<meta id="twitterTitle" name="twitter:title" content="${escapeHtml(title)}">`)
    .replace(/<meta id="twitterDescription" name="twitter:description" content="[^"]*">/i, `<meta id="twitterDescription" name="twitter:description" content="${escapeHtml(desc)}">`)
    .replace(/<script type="application\/ld\+json" id="baseSchema">[\s\S]*?<\/script>/i, `<script type="application/ld+json" id="baseSchema">\n${schema}\n</script>`)
    .replace(/<link id="canonicalLink" rel="canonical" href="[^"]*">/i, `<link id="canonicalLink" rel="canonical" href="${escapeHtml(canonical)}">`);
}
function buildLegacyRedirectHtml(oldPath, targetType, targetSlug) {
  const canonical = `${BASE_URL}/properties/${targetType}/${encodeURIComponent(targetSlug)}/`;
  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,follow">
<link rel="icon" type="image/png" href="/logo.png?v=site-icon-20261026">
<link rel="apple-touch-icon" href="/logo.png?v=site-icon-20261026">
<link rel="canonical" href="${escapeHtml(canonical)}">
<meta http-equiv="refresh" content="0;url=${escapeHtml(canonical)}">
<title>Property moved | StudentHubHelp</title>
<script>
(function(){
  var target = ${JSON.stringify(canonical)};
  location.replace(target);
})();
</script>
</head>
<body><p>This property has moved. <a href="${escapeHtml(canonical)}">Open the current property page</a>.</p></body>
</html>
`;
}

function buildLegacyFinderRedirectHtml(targetPath) {
  const canonical = `${BASE_URL}${targetPath}`;
  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,follow">
<link rel="canonical" href="${escapeHtml(canonical)}">
<meta http-equiv="refresh" content="0;url=${escapeHtml(targetPath)}">
<title>Listing unavailable | StudentHubHelp</title>
<script>
(function(){
  var target = ${JSON.stringify(targetPath)};
  location.replace(target);
})();
</script>
</head>
<body><p>This listing is no longer available. <a href="${escapeHtml(targetPath)}">Find current hostels and PGs</a>.</p></body>
</html>
`;
}

async function main() {
  // The historical redirect map is a build input; retain manual numeric-ID aliases that point to active canonical slugs.
  // Sitemap sync validates every map target against the generated canonical property manifest.
  const redirectsPath = path.join(ROOT, 'property-url-redirects.json');
  let redirects = {};
  try { redirects = JSON.parse(await readFile(redirectsPath, 'utf8')); } catch {}
  const seen = new Set();
  const recordKeys = new Set();
  const redirectedSources = new Set();
  const generatedUrls = [];
  const redirectedUrls = [];
  const counts = Object.fromEntries(CATEGORIES.map(({ type }) => [type, 0]));
  let generated = 0;
  const detailsTemplate = await readFile(path.join(ROOT, 'property-details.html'), 'utf8');

  for (const { table, type } of CATEGORIES) {
    const records = await fetchAll(table);
    console.log(`${table}: fetched ${records.length}`);
    for (const row of records) {
      const slug = String(row.slug || '').trim();
      if (!slug) throw new Error(`Missing slug in ${table}, id=${row.id}; refusing to publish incomplete property paths.`);
      const key = `${type}/${slug}`;
      if (recordKeys.has(key)) throw new Error(`Duplicate static property URL: ${key}`);
      recordKeys.add(key);

      // A URL explicitly mapped to another canonical slug must never be emitted as
      // a second indexable property page, even when the legacy row is still active.
      const mappedRedirect = redirects[`/properties/${type}/${slug}/`];
      if (mappedRedirect && mappedRedirect.type && mappedRedirect.slug) {
        const targetKey = `${mappedRedirect.type}/${mappedRedirect.slug}`;
        if (targetKey !== key) {
          redirectedSources.add(key);
          continue;
        }
      }

      seen.add(key);
      const dir = path.join(ROOT, 'properties', type, slug);
      await mkdir(dir, { recursive: true });
      const name = row.service_name || row.name || row.title || 'Property Details';
      const html = buildHtml({
        type, slug, name,
        city: row.city,
        area: row.area,
        address: row.address,
        description: row.description || row.about || row.details,
        record: row,
        detailsTemplate,
        heroImage: firstImageUrl(row)
      });
      if (/document\s*\.\s*(?:write|open)\s*\(/i.test(html)) {
        throw new Error(`Unsafe document.write/document.open found in generated page: ${key}`);
      }
      await writeFile(path.join(dir, 'index.html'), html, 'utf8');
      generated++;
      counts[type]++;
      generatedUrls.push(`${BASE_URL}/properties/${type}/${encodeURIComponent(slug)}/`);
    }
  }

  // Every active legacy source must point to a current generated canonical target.
  for (const sourceKey of redirectedSources) {
    const [sourceType, sourceSlug] = sourceKey.split('/');
    const redirect = redirects[`/properties/${sourceType}/${sourceSlug}/`];
    const targetKey = `${redirect.type}/${redirect.slug}`;
    if (!seen.has(targetKey)) {
      throw new Error(`Active legacy property ${sourceKey} maps to a missing canonical target: ${targetKey}`);
    }
  }

  // Publish real static redirect pages for legacy clean URLs. This avoids sending old
  // property links through the site's 404.html fallback and preserves the new canonical URL.
  let legacyRedirectPages = 0;
  for (const [oldPath, redirect] of Object.entries(redirects)) {
    if (!redirect || !redirect.type || !redirect.slug) continue;
    const parts = String(oldPath).split('/').filter(Boolean);
    if (parts.length !== 3 || parts[0] !== 'properties') continue;
    const oldType = parts[1];
    const oldSlug = parts[2];
    const targetKey = `${redirect.type}/${redirect.slug}`;
    if (!CATEGORIES.some((category) => category.type === redirect.type)) continue;
    if (oldType === redirect.type && oldSlug === redirect.slug) continue;
    const sourceKey = `${oldType}/${oldSlug}`;
    // Do not create a redirect to a canonical page that is no longer active.
    if (!seen.has(targetKey)) continue;
    if (seen.has(sourceKey)) continue;
    const oldDir = path.join(ROOT, 'properties', oldType, oldSlug);
    await mkdir(oldDir, { recursive: true });
    await writeFile(
      path.join(oldDir, 'index.html'),
      buildLegacyRedirectHtml(oldPath, redirect.type, redirect.slug),
      'utf8'
    );
    legacyRedirectPages++;
    redirectedUrls.push({
      from: `${BASE_URL}${oldPath}`,
      to: `${BASE_URL}/properties/${redirect.type}/${encodeURIComponent(redirect.slug)}/`
    });
  }
  console.log(`Generated ${legacyRedirectPages} legacy property redirect pages.`);

  // Retire stale property URLs that no longer have an active database record.
  const allowedFinderTargets = new Set([
    '/pg-finder.html',
    '/tiffin-finder.html',
    '/library-finder.html',
    '/cafe-finder.html',
    '/bookstore-finder.html'
  ]);
  let finderRedirectPages = 0;
  for (const [oldPath, redirect] of Object.entries(redirects)) {
    const targetPath = String(redirect?.redirectTo || '');
    if (!allowedFinderTargets.has(targetPath)) continue;
    const parts = String(oldPath).split('/').filter(Boolean);
    if (parts.length !== 3 || parts[0] !== 'properties') continue;
    const oldType = parts[1];
    const oldSlug = parts[2];
    if (!CATEGORIES.some((category) => category.type === oldType)) continue;
    if (seen.has(`${oldType}/${oldSlug}`)) continue;
    const oldDir = path.join(ROOT, 'properties', oldType, oldSlug);
    await mkdir(oldDir, { recursive: true });
    await writeFile(
      path.join(oldDir, 'index.html'),
      buildLegacyFinderRedirectHtml(targetPath),
      'utf8'
    );
    finderRedirectPages++;
  }
  console.log(`Generated ${finderRedirectPages} stale-property finder redirect pages.`);

  // Keep the historical redirect map intact; only verify it can still be parsed.
  if (!redirects || typeof redirects !== 'object' || Array.isArray(redirects)) {
    throw new Error('property-url-redirects.json has an invalid format.');
  }
  generatedUrls.sort();
  redirectedUrls.sort((a, b) => a.from.localeCompare(b.from));
  const report = {
    generatedAt: new Date().toISOString(),
    total: generated,
    byCategory: counts,
    generatedUrls,
    redirectedUrls
  };
  await writeFile(path.join(ROOT, 'property-pages-manifest.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
  if (generated < 600) throw new Error(`Expected around 625 property pages; only generated ${generated}. No publish should proceed.`);
  console.log(`Generated ${generated} real static index.html pages.`);
  console.log(JSON.stringify(report));
}

main().catch((error) => { console.error(error); process.exit(1); });
