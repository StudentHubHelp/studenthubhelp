import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  TOP5_CATEGORIES, buildCityAliases, canonicalCity, clean, slugify, normalizeKey,
  isPublicListing, categoryMatches, accommodationGender, rankListings, candidateAreaNames, areaMatches
} from './top5-ranking.mjs';

const BASE = (process.env.BASE_URL || 'https://studenthubhelp.in').replace(/\/+$/, '');
const ROOT = process.cwd();
const SNAPSHOT_PATH = path.join(ROOT, 'data', 'public-listings.json');
const MANIFEST_PATH = path.join(ROOT, 'top5-generated-manifest.json');
const PAGE_MARKER = '<meta name="studenthubhelp-top5-directory" content="true">';
const MINIMUM_LISTINGS = 5;
const PAGE_SIZE = 12;

const [snapshot, cityData, redirects] = await Promise.all([
  readFile(SNAPSHOT_PATH, 'utf8').then(JSON.parse),
  readFile(path.join(ROOT, 'data', 'city-aliases.json'), 'utf8').then(JSON.parse),
  readFile(path.join(ROOT, 'property-url-redirects.json'), 'utf8').then(JSON.parse)
]);
if (!snapshot || !snapshot.listings) throw new Error('Public listing snapshot is missing its listings object.');
const aliases = buildCityAliases(cityData);
const sourceByCategory = {
  hostel: snapshot.listings.hostels || [],
  pg: snapshot.listings.hostels || [],
  tiffin: snapshot.listings.tiffins || [],
  library: snapshot.listings.libraries || [],
  cafe: snapshot.listings.cafes || [],
  bookstore: snapshot.listings.bookstores || []
};

function esc(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function absolute(value) {
  return new URL(value, BASE + '/').href;
}
function titleFor(category, city, area = '', areaSlug = '') {
  const suffix = ' | StudentHubHelp';
  const titleLabels = {hostel:'Hostels & PGs',pg:'PGs',tiffin:'Tiffin',library:'Libraries',cafe:'Cafes',bookstore:'Bookstores'};
  const label = titleLabels[category.key] || category.label;
  const prefix = 'Top 5 ' + label + ' in ';
  const cityName = String(city || '').replace(/\s+/g,' ').trim();
  let areaName = String(area || '').replace(/\s+/g,' ').trim();
  const areaBudget = 60 - prefix.length - cityName.length - suffix.length - 2;
  if (areaName && areaName.length > areaBudget) {
    const words = areaName.split(/\s+/).filter(Boolean);
    const candidates = [
      [...words.slice(0,2), words.at(-1)].filter(Boolean).join(' '),
      [words[0], words.at(-1)].filter(Boolean).join(' '),
      words.slice(0,2).join(' ')
    ];
    areaName = candidates.find(value => value.length <= areaBudget) || areaName.slice(0,Math.max(1,areaBudget-1)).trimEnd()+'…';
  }
  let title = prefix + (areaName ? areaName + ', ' : '') + cityName + suffix;
  if (title.length > 60) title = prefix + cityName + suffix;
  if (areaSlug && areaName && slugify(area) !== areaSlug && title.length <= 60) {
    const slugTail = String(areaSlug).split('-').filter(Boolean).at(-1) || '';
    if (slugTail && !title.toLowerCase().includes(slugTail.toLowerCase())) {
      const compactAreaBudget = 60 - prefix.length - cityName.length - suffix.length - slugTail.length - 5;
      const compactArea = compactAreaBudget > 2 ? areaName.slice(0,compactAreaBudget-1).trimEnd()+'…' : '';
      title = prefix + (compactArea ? compactArea+', ' : '') + cityName + ' ('+slugTail+')' + suffix;
    }
  }
  return title;
}
function h1For(category, city, area = '') {
  const place = area ? area + ', ' + city : city;
  return 'Top 5 ' + category.label + ' in ' + place + ' for Students';
}
function descriptionFor(category, city, area = '', listingCount = 0) {
  const place = area ? area + ', ' + city : city;
  const text = 'Explore ' + listingCount + ' published ' + category.label.toLowerCase() + ' listings in ' + place +
    ' for students. Compare locations and available provider details before choosing.';
  return text.length <= 155 ? text : text.slice(0, 152).replace(/\s+\S*$/, '') + '...';
}
function usablePhone(row) {
  const value = clean(row?.phone || row?.whatsapp);
  return value && !/^0+$/.test(value) && /\d{7,}/.test(value) ? value : '';
}
function availablePrice(row, category) {
  const raw = row?.price_range || row?.priceRange || row?.monthly_fee || row?.price;
  if (raw === null || raw === undefined || raw === '' || Number(raw) <= 0) return '';
  return typeof raw === 'number' || /^\d+(?:\.\d+)?$/.test(String(raw).trim()) ? '₹' + Number(raw).toLocaleString('en-IN') : clean(raw);
}
function availableTiming(row) {
  return clean(row?.timing || (row?.opening_time && row?.closing_time ? row.opening_time + '–' + row.closing_time : ''));
}
function hasCoordinates(row) {
  return clean(row?.latitude) !== '' && clean(row?.longitude) !== '' &&
    Number.isFinite(Number(row.latitude)) && Number.isFinite(Number(row.longitude)) &&
    Math.abs(Number(row.latitude)) <= 90 && Math.abs(Number(row.longitude)) <= 180;
}
function firstImage(row) {
  const keys = ['images','image','image_urls','gallery_images','gallery','photos','image_url','photo_url','property_images'];
  function find(value) {
    if (!value) return '';
    if (Array.isArray(value)) {
      for (const item of value) { const found = find(item); if (found) return found; }
      return '';
    }
    if (typeof value === 'object') return find(value.url || value.image_url || value.src || value.path || value.publicUrl);
    if (typeof value !== 'string') return '';
    const raw = value.trim();
    try { const parsed = JSON.parse(raw); if (parsed !== raw) return find(parsed); } catch {}
    for (const part of raw.split(/\r?\n|,\s*(?=https?:\/\/)/i)) {
      const candidate = part.trim().replace(/^['"]|['"]$/g, '');
      try { const parsed = new URL(candidate); if (parsed.protocol === 'https:') return parsed.href; } catch {}
    }
    return '';
  }
  for (const key of keys) { const found = find(row?.[key]); if (found) return found; }
  return '';
}
function propertyUrl(row, category) {
  const type = category.table === 'hostels' ? 'hostel' : category.key;
  const saved = clean(row.slug);
  const mapped = redirects['/properties/' + type + '/' + saved + '/'];
  const slug = clean(mapped?.slug || saved);
  if (!slug) throw new Error('Cannot render Top 5 card without a stable property slug: ' + clean(row.name));
  return absolute('/properties/' + type + '/' + encodeURIComponent(slug) + '/');
}
function propertyIdentity(row) {
  return clean(row.slug) || String(row.property_id || row.id || '');
}
function canonicalPropertyIdentity(row, category) {
  const type = category.table === 'hostels' ? 'hostel' : category.key;
  const saved = clean(row.slug);
  const mapped = redirects['/properties/' + type + '/' + saved + '/'];
  return clean(mapped?.slug || saved);
}
function dedupeCanonicalRows(rows, category) {
  const seen = new Set();
  return rows.filter(row => {
    const identity = canonicalPropertyIdentity(row, category);
    if (!identity || seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}
function rankCategoryRows(rows, category) {
  return rankListings(dedupeCanonicalRows(rows, category), category.key);
}
function displayLocation(row) {
  return [clean(row.area), clean(row.city)].filter(Boolean).join(', ');
}
function facilityChips(row) {
  const values = Array.isArray(row.facilities) ? row.facilities : clean(row.facilities).split(/[,;|\n]+/);
  return [...new Set(values.map(clean).filter(value => value && value.length <= 32))].slice(0, 3);
}
function renderCard(row, category, index, options = {}) {
  const href = propertyUrl(row, category);
  const image = firstImage(row);
  const imageMarkup = image
    ? '<img src="' + esc(image) + '" alt="' + esc(row.name) + '" loading="lazy" decoding="async" width="640" height="420">'
    : '<div class="property-image-placeholder" role="img" aria-label="' + esc(row.name + ', photo not provided') + '"><span class="property-image-placeholder-icon">' + esc(category.icon) + '</span><span class="property-image-placeholder-label">Photo not provided</span></div>';
  const verified = row.verified === true;
  const area = displayLocation(row);
  const chips = facilityChips(row).map(item => '<span class="feature-chip">' + esc(item) + '</span>').join('');
  const rank = options.rank ? '<span class="rank-number">#' + options.rank + '</span>' : '';
  const categoryLabel = category.key === 'hostel' || category.key === 'pg'
    ? (accommodationGender(row) === 'boys' ? 'Boys' : accommodationGender(row) === 'girls' ? 'Girls' : accommodationGender(row) === 'unisex' ? 'Co-ed / Unisex' : 'Type not specified')
    : category.label;
  return '<article class="property-card" data-property-card>' +
    '<a class="property-image-link" href="' + esc(href) + '" aria-label="View ' + esc(row.name) + '">' +
    imageMarkup + '</a>' +
    '<div class="property-card-content">' +
    '<div class="property-card-top">' + rank + '<span class="type-pill">' + esc(categoryLabel) + '</span>' +
    (verified ? '<span class="verified-pill">✓ Verified</span>' : '<span class="details-pill">Details provided</span>') + '</div>' +
    '<h3><a href="' + esc(href) + '">' + esc(row.name) + '</a></h3>' +
    (area ? '<p class="property-location">⌖ ' + esc(area) + '</p>' : '') +
    '<div class="property-facts">' +
    (clean(row.address) ? '<p><strong>Address:</strong> ' + esc(clean(row.address)) + '</p>' : '') +
    (usablePhone(row) ? '<p><strong>Phone:</strong> <a href="tel:' + esc(usablePhone(row).replace(/[^+\d]/g,'')) + '">' + esc(usablePhone(row)) + '</a></p>' : '') +
    (availableTiming(row) ? '<p><strong>Timings:</strong> ' + esc(availableTiming(row)) + '</p>' : '') +
    (Number(row.rating) > 0 && Number(row.rating) <= 5 ? '<p><strong>Listing rating:</strong> ' + esc(String(row.rating)) + '/5</p>' : '') +
    (availablePrice(row,category) ? '<p><strong>Listed price:</strong> ' + esc(availablePrice(row,category)) + '</p>' : '') +
    '</div>' +
    (clean(row.description) ? '<p class="property-description">' + esc(clean(row.description).slice(0, 190)) + (clean(row.description).length > 190 ? '…' : '') + '</p>' : '') +
    (chips ? '<div class="feature-chips">' + chips + '</div>' : '') +
    '<a class="details-link" href="' + esc(href) + '">View Details <span aria-hidden="true">→</span></a>' +
    '</div></article>';
}
function renderCards(rows, category, ranked = false) {
  return rows.map((row, index) => renderCard(row, category, index, { rank:ranked ? index + 1 : 0 })).join('');
}
function editorialCopy(category, city, area) {
  const place = area ? area + ', ' + city : city;
  const copy = {
    hostel: {
      lead:'Choosing a hostel is about more than finding a room. Students should compare the exact locality, room-sharing arrangement, food availability, house rules, facilities and how easily they can reach their daily study destinations.',
      guide:'Before shortlisting a hostel, confirm whether the accommodation is intended for boys, girls or all genders; ask about room occupancy, meals, security arrangements, visitor rules, deposit terms and what is included in the monthly charge. Listing details can change, so confirm availability and terms directly with the provider.',
      checks:['Confirm the exact address and visit the property before paying','Ask for the room type, sharing arrangement and current availability','Check food, water, electricity, internet and laundry arrangements','Read house rules, deposit terms and cancellation conditions']
    },
    pg: {
      lead:'A paying guest accommodation should fit a student’s daily routine, budget and comfort. Compare room sharing, furnished facilities, food arrangements, house rules, privacy and the exact location before making a decision.',
      guide:'Ask whether the PG is boys-only, girls-only or co-ed, and confirm the room occupancy, meals, utilities, deposit, visitor policy and notice period. A listing is a starting point for comparison, not a guarantee of a vacant room or a current price.',
      checks:['Confirm who the PG accepts and the room-sharing options','Ask what meals and utilities are included','Check security, entry timings and house rules','Verify the total payable amount and deposit directly']
    },
    tiffin: {
      lead:'A dependable tiffin service can make student life easier when classes and study schedules are busy. Compare the meal type, menu, delivery coverage, timings, subscription options and how the provider handles dietary requests.',
      guide:'Before subscribing, ask for the current menu, portion size, delivery schedule, trial-meal availability, payment cycle and pause or cancellation terms. Confirm whether the service reaches your exact address.',
      checks:['Ask for the current menu and meal timings','Confirm delivery coverage for your exact address','Check subscription duration, payment and pause rules','Discuss dietary preferences and food handling directly']
    },
    library: {
      lead:'The right library should support focused study and a predictable routine. Students can compare access hours, seating, study environment, charging points, Wi-Fi, lockers, power backup and the published fee structure.',
      guide:'Visit or contact the library to confirm seat availability, opening hours, entry rules, noise policy, facilities and any separate charges. A listing may not reflect real-time seat availability.',
      checks:['Confirm current seat availability and access hours','Check desk, charging, Wi-Fi and locker facilities','Ask about monthly, daily or other fee options','Review entry rules, breaks and power-backup arrangements']
    },
    cafe: {
      lead:'A student-friendly cafe can be useful for a quick meal, a break or a casual group meet-up. Compare the location, seating, opening hours, menu information, connectivity and available services before visiting.',
      guide:'Check the current opening hours, seating availability, menu and price range directly with the cafe. Wi-Fi, power sockets and group seating should only be assumed when the provider has listed them.',
      checks:['Confirm opening hours before travelling','Check seating and group arrangements','Review the current menu and price range','Ask about Wi-Fi, charging and takeaway if needed']
    },
    bookstore: {
      lead:'A useful bookstore helps students find course books, exam preparation material, stationery and supporting study resources. Check the subjects and classes covered, stock availability, second-hand options and services such as photocopying or printing.',
      guide:'Book and stationery stock changes throughout the academic year. Contact the store with the exact title, author, edition or exam name before visiting, and confirm current availability and price.',
      checks:['Share the exact book title, author and edition','Confirm exam, school or college material availability','Ask about stationery, printing and photocopying','Check current stock and price directly with the store']
    }
  }[category.key];
  const areaSentence = area
    ? 'This guide focuses on listings whose saved locality or address refers to ' + area + ' in ' + city + '. Check each property page for the provider-supplied address and confirm the route before travelling.'
    : 'This city guide brings together active public listings in ' + city + '. Use the area details on each card to compare locations, then confirm the exact address and current availability with the provider.';
  return '<section class="editorial-intro content-section"><p class="eyebrow">STUDENTHUBHELP STUDENT GUIDE</p>' +
    '<h2>Understanding ' + esc(category.label) + ' in ' + esc(place) + '</h2>' +
    '<p class="lead-copy">' + esc(copy.lead) + '</p><p>' + esc(areaSentence) + '</p>' +
    '<h3>What to check before choosing</h3><p>' + esc(copy.guide) + '</p>' +
    '<ul class="check-list">' + copy.checks.map(item => '<li>' + esc(item) + '</li>').join('') + '</ul>' +
    '<p class="editorial-note">Directory order is based on available listing information, profile completeness, verification status and available rating data. It is an editorial comparison aid, not a guarantee of quality, availability or endorsement. No paid placement is used by this ranking rule.</p>' +
    '</section>';
}
function faqItems(category, city, area, count) {
  const place = area ? area + ', ' + city : city;
  const specific = {
    hostel:[
      ['What should I check before choosing a hostel in ' + place + '?','Confirm the exact address, room sharing, food arrangements, house rules, safety arrangements, total charges and current availability directly with the hostel.'],
      ['Are boys and girls hostels listed separately?','Where the provider-supplied accommodation type clearly identifies boys or girls, StudentHubHelp shows separate gender-specific comparison sections. Unclear records are not assigned a gender.']
    ],
    pg:[
      ['How do I compare PG accommodation in ' + place + '?','Compare the provider-stated gender policy, room sharing, meals, utilities, deposit, notice period, location and current availability. Confirm all terms directly.'],
      ['Are boys and girls PGs shown separately?','Separate sections are generated only when the saved accommodation type clearly identifies boys or girls. Unclassified records are not guessed into either group.']
    ],
    tiffin:[
      ['What should I ask a tiffin provider?','Confirm the current menu, meal timings, delivery area, portion size, subscription price, payment cycle and pause or cancellation terms.'],
      ['Can I get delivery at my address?','Delivery availability depends on the provider and your exact location. Contact the service and confirm your address before subscribing.']
    ],
    library:[
      ['How can I choose a library in ' + place + '?','Compare opening hours, seat availability, study environment, charging, Wi-Fi, lockers, fees and entry rules. Confirm current availability before visiting.'],
      ['Are library seats available immediately?','The directory does not show live seat availability unless a provider explicitly supplies it. Contact the library to confirm before travelling.']
    ],
    cafe:[
      ['What details should I check before visiting a cafe?','Confirm opening hours, current menu, seating availability, price range and any facilities you need directly with the cafe.'],
      ['Can I use a cafe for group study?','Seating and group policies vary by cafe. Ask the provider whether group seating and the facilities you need are available.']
    ],
    bookstore:[
      ['How can I check whether a bookstore has my book?','Contact the store with the exact title, author, edition or exam name and confirm current stock before visiting.'],
      ['Do bookstores provide printing or stationery?','Only rely on services listed on the provider profile or confirmed directly with the store. Availability can change.']
    ]
  }[category.key];
  return [
    ...specific,
    ['How many ' + category.label.toLowerCase() + ' listings are included in ' + place + '?','The current published directory snapshot contains ' + count + ' eligible ' + category.label.toLowerCase() + ' listings for this page. Listings and provider details can change, so confirm current information directly.'],
    ['How are the Top 5 listings selected?','The directory compares public listing records using profile completeness, provider verification, available rating data and category-specific information. The order is not a guarantee of quality or availability.'],
    ['Are all available listings shown on this page?','The page shows the featured Top 5 first and then the other eligible public listings available in the current published directory snapshot.'],
    ['How can I confirm current details?','Open the individual View Details page and contact the provider to confirm the address, current availability, charges, facilities and visiting arrangements.'],
    ['Are prices and opening hours guaranteed to be current?','Only details present in the published listing record are displayed. Prices, timings, facilities and availability can change; confirm them directly with the provider before visiting or booking.'],
    ['Does StudentHubHelp independently inspect every listing?','The page is generated from the published directory records. A provider-marked verification status is shown only when the source record marks it verified; it does not mean StudentHubHelp independently inspected the premises.']
  ];
}
function jsonLdForPage({ title, description, url, breadcrumbs, category, city, area, rows, faq }) {
  const listRows = rows.map((row, index) => ({
    '@type':'ListItem', position:index + 1,
    item:{ '@type':'Thing', name:clean(row.name), url:propertyUrl(row, category) }
  }));
  const breadcrumb = {
    '@type':'BreadcrumbList',
    itemListElement:breadcrumbs.map((crumb,index)=>({
      '@type':'ListItem', position:index+1, name:crumb.name, item:crumb.url
    }))
  };
  const placeName = area ? area + ', ' + city.name : city.name;
  const place = {
    '@type':'Place', name:placeName,
    address:{'@type':'PostalAddress',addressLocality:city.name,
      ...(city.state ? {addressRegion:city.state} : {}),addressCountry:'IN'},
    ...(area ? {containedInPlace:{'@type':'City',name:city.name}} : {})
  };
  const collection = {
    '@type':'CollectionPage','@id':url+'#collection',name:title,headline:title,
    description,url,inLanguage:'en-IN',about:[category.label,place],
    spatialCoverage:place,audience:{'@type':'EducationalAudience','educationalRole':'student'},
    isPartOf:{'@id':absolute('/#website')},publisher:{'@id':absolute('/#organization')},
    mainEntity:{'@type':'ItemList',name:title+' directory',numberOfItems:listRows.length,
      itemListOrder:'https://schema.org/ItemListOrderAscending',itemListElement:listRows},
    dateModified:snapshot.generatedAt || undefined
  };
  const website = {'@type':'WebSite','@id':absolute('/#website'),name:'StudentHubHelp',
    url:absolute('/'),publisher:{'@id':absolute('/#organization')},inLanguage:'en-IN'};
  const organization = {'@type':'Organization','@id':absolute('/#organization'),
    name:'StudentHubHelp',url:absolute('/'),logo:{'@type':'ImageObject',url:absolute('/logo.png')}};
  const faqSchema = {'@type':'FAQPage','@id':url+'#faq',
    mainEntity:faq.map(item=>({'@type':'Question',name:item[0],
      acceptedAnswer:{'@type':'Answer',text:item[1]}}))};
  return {'@context':'https://schema.org','@graph':[website,organization,collection,breadcrumb,faqSchema]};
}
function renderHeader(city, category, area, depth) {
  return '<div data-shh-header-root></div>';
}
function renderFooter(depth) {
  const root = '../'.repeat(depth);
  return '<footer class="site-footer"><div class="footer-inner"><div><a class="footer-brand" href="' + root + '">StudentHubHelp</a>' +
    '<p>Your student-life companion for finding accommodation, food and study spaces.</p></div>' +
    '<div><strong>Explore</strong><a href="' + root + 'student-cities.html">Student Cities</a><a href="' + root + 'explore-listings.html">All Listings</a><a href="' + root + 'student-support.html">Student Support</a></div>' +
    '<div><strong>Company</strong><a href="' + root + 'about.html">About Us</a><a href="' + root + 'contact-us.html">Contact Us</a><a href="' + root + 'privacy-policy.html">Privacy Policy</a></div>' +
    '<div><strong>Contact</strong><a href="mailto:contact@studenthubhelp.in">contact@studenthubhelp.in</a><a href="mailto:support@studenthubhelp.in">support@studenthubhelp.in</a></div></div>' +
    '<div class="footer-bottom">© ' + new Date().getFullYear() + ' StudentHubHelp. Information is provider-supplied; confirm details before booking.</div></footer>';
}
function renderLocalSnapshot({ category, city, area, rows }) {
  const verified = rows.filter(row => row.verified === true).length;
  const withAddress = rows.filter(row => clean(row.address)).length;
  const withImages = rows.filter(row => !!firstImage(row)).length;
  const localityNames = [...new Set(rows.map(row => clean(row.area)).filter(Boolean))]
    .sort((a,b)=>a.localeCompare(b,'en',{sensitivity:'base'}));
  const localityText = area
    ? 'The directory is focused on ' + area.name + ', ' + city.name + '. Provider-supplied addresses help distinguish individual locations; confirm the exact route with each provider.'
    : localityNames.length
      ? 'Published listings identify these localities: ' + localityNames.slice(0,8).join(', ') +
        (localityNames.length > 8 ? ' and other areas' : '') + '. Use each provider address to check the exact neighbourhood and travel distance.'
      : 'Locality details are limited in the current published records. Open each provider profile and confirm the full address before travelling.';
  const generatedAt = snapshot.generatedAt ? new Date(snapshot.generatedAt) : null;
  const snapshotDate = generatedAt && !Number.isNaN(generatedAt.getTime())
    ? generatedAt.toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Kolkata'})
    : '';
  return '<section class="content-section local-snapshot" aria-labelledby="local-snapshot-title">' +
    '<p class="eyebrow">LOCAL DIRECTORY SNAPSHOT</p><h2 id="local-snapshot-title">At a glance: ' + esc(category.label) + ' in ' + esc(area ? area.name + ', ' + city.name : city.name) + '</h2>' +
    '<p class="lead-copy">This page compares ' + rows.length + ' published ' + esc(category.label.toLowerCase()) +
    ' records in ' + esc(area ? area.name + ', ' + city.name : city.name) +
    '. The five featured entries are shown first, followed by the remaining eligible directory listings.</p>' +
    '<div class="snapshot-stats"><div><strong>' + rows.length + '</strong><span>Published listings</span></div>' +
    '<div><strong>' + verified + '</strong><span>Provider-marked verified</span></div>' +
    '<div><strong>' + withAddress + '</strong><span>With address details</span></div>' +
    '<div><strong>' + withImages + '</strong><span>With listing images</span></div></div>' +
    '<p>' + esc(localityText) + '</p><p class="snapshot-method">Comparison order uses provider profile completeness, explicit verification and available rating/category details. These are directory signals, not an independent inspection or a guarantee of service quality.</p>' +
    (snapshotDate ? '<p class="snapshot-date">Directory snapshot generated: ' + esc(snapshotDate) + ' (this is a data refresh date, not an on-site verification date).</p>' : '') +
    '</section>';
}
function renderDirectAnswer({category,city,area,rows,topRows}) {
  const place = area ? area.name + ', ' + city.name : city.name;
  const names = topRows.map(row=>clean(row.name)).filter(Boolean);
  const answer = 'Featured ' + category.label.toLowerCase() + ' in ' + place + ' include ' + names.join(', ') +
    '. The published directory contains ' + rows.length + ' eligible listings. Prices, timings and facilities are included only when present in the provider listing; confirm current details before visiting.';
  return '<section class="content-section direct-answer" aria-labelledby="direct-answer-title"><p class="eyebrow">QUICK ANSWER</p><h2 id="direct-answer-title">Best ' + esc(category.label) + ' in ' + esc(place) + ' for Students</h2><p class="lead-copy">' + esc(answer) + '</p></section>';
}
function renderComparisonTable({category,city,area,topRows}) {
  const place = area ? area.name + ', ' + city.name : city.name;
  const cell = value => '<td>' + esc(value || 'Not provided in listing') + '</td>';
  const rowsHtml = topRows.map(row => {
    const href = propertyUrl(row,category);
    const location = clean(row.area) || clean(row.address) || place;
    const rating = Number(row.rating)>0 && Number(row.rating)<=5 ? String(row.rating)+'/5 (listing)' : '';
    const phone = usablePhone(row);
    return '<tr><th scope="row"><a href="' + esc(href) + '">' + esc(row.name) + '</a></th>' +
      cell(location) + cell(availablePrice(row,category)) + cell(availableTiming(row)) + cell(rating) +
      '<td>' + (phone ? '<a href="tel:' + esc(phone.replace(/[^+\d]/g,'')) + '">' + esc(phone) + '</a>' : 'Not provided in listing') + '</td></tr>';
  }).join('');
  return '<section class="content-section comparison-section"><p class="eyebrow">COMPARE BEFORE YOU CHOOSE</p><h2>Top 5 ' + esc(category.label) + ' — Quick Comparison</h2><div class="comparison-wrap"><table class="comparison-table"><thead><tr><th scope="col">Name</th><th scope="col">Area</th><th scope="col">Price</th><th scope="col">Timings</th><th scope="col">Rating</th><th scope="col">Phone</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div><p class="table-note">“Not provided” means the published listing does not contain that detail. Ratings are displayed as listing data, not independently verified review counts.</p></section>';
}
function renderBestFor({category,city,area,topRows}) {
  const place = area ? area.name + ', ' + city.name : city.name;
  const candidates = {
    hostel:[['Food availability',/food|meal|mess/i],['Room facilities',/room|furnished|ac|attached/i],['Study connectivity',/wifi|internet|study/i]],
    pg:[['Food availability',/food|meal|mess/i],['Furnished rooms',/furnished|bed|wardrobe/i],['Study connectivity',/wifi|internet|study/i]],
    tiffin:[['Vegetarian meals',/vegetarian|veg/i],['Delivery options',/delivery|home delivery/i],['Meal variety',/thali|meal|menu|lunch|dinner/i]],
    library:[['Extended study hours',/24.?hour|24x7|late night|night/i],['Study facilities',/wifi|charging|power|ac/i],['Quiet study setup',/silent|quiet|reading|study/i]],
    cafe:[['Group meet-ups',/group|party|seating|gathering|celebrat/i],['Quick refreshments',/juice|lassi|shake|beverage|takeaway/i],['Bakery and snacks',/bakery|muffin|pastry|cake|snack|pizza/i],['Casual dining',/dine.?in|restaurant|food|cafe/i]],
    bookstore:[['Competitive exam books',/competitive|exam|ssc|neet|jee|upsc/i],['Stationery',/stationery|notebook|pen/i],['Printing services',/printing|photocopy|xerox/i]]
  }[category.key] || [];
  const groups = candidates.map(([label,re])=>({label,rows:topRows.filter(row=>re.test([row.description,row.facilities,row.categories,row.name].map(clean).join(' ')))})).filter(group=>group.rows.length);
  if (!groups.length) return '';
  return '<section class="content-section best-for-section"><p class="eyebrow">MATCH YOUR REQUIREMENT</p><h2>Choose by What Matters to You</h2><div class="best-for-grid">' +
    groups.map(group=>'<article class="best-for-card"><h3>' + esc(group.label) + '</h3><p>Listings whose published details mention this feature:</p><ul>' +
      group.rows.map(row=>'<li><a href="' + esc(propertyUrl(row,category)) + '">' + esc(row.name) + '</a></li>').join('') +
      '</ul></article>').join('') + '</div><p class="table-note">These matches are based on wording in the saved listing details, not on an independent facility inspection.</p></section>';
}
function renderMap({category,city,area,topRows}) {
  const points = topRows.filter(hasCoordinates)
    .map(row=>({name:clean(row.name),lat:Number(row.latitude),lng:Number(row.longitude),url:propertyUrl(row,category),
      mapUrl:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(Number(row.latitude)+','+Number(row.longitude))}));
  const place = area ? area.name + ', ' + city.name : city.name;
  const pointLinks = points.map((point,index)=>'<li><a href="' + esc(point.mapUrl) + '" target="_blank" rel="noopener noreferrer">#' + (index+1) + ' ' + esc(point.name) + ' — Open map</a></li>').join('');
  const map = points.length >= 2
    ? '<div id="top5-map" class="top5-map" data-map-points="' + esc(JSON.stringify(points)) + '" role="application" aria-label="Map of featured ' + esc(category.label.toLowerCase()) + '"></div>'
    : '<div class="map-unavailable">An interactive multi-pin map is unavailable because fewer than two featured listings have usable coordinates. Use the individual map links below.</div>';
  return '<section class="content-section map-section"><p class="eyebrow">LOCAL AREA MAP</p><h2>Find Featured ' + esc(category.label) + ' in ' + esc(place) + '</h2>' + map +
    (pointLinks ? '<ul class="map-point-links">' + pointLinks + '</ul>' : '<p>Map links are not available in the current listing data.</p>') +
    '<p class="table-note">Map pins use the coordinates saved in each public listing. Confirm the address and route with the provider before travelling.</p></section>';
}
function renderFaq(faq) {
  return '<section class="content-section faq-section"><p class="eyebrow">HELPFUL ANSWERS</p><h2>Frequently Asked Questions</h2>' +
    faq.map(item=>'<details class="faq-item"><summary>' + esc(item[0]) + '</summary><p>' + esc(item[1]) + '</p></details>').join('') + '</section>';
}
function pageStyles() {
  return [
    ':root{--green:var(--shh-brand-primary);--green-2:var(--shh-brand-primary-mid);--amber:var(--shh-brand-accent);--ink:var(--shh-brand-ink);--muted:var(--shh-brand-muted);--line:var(--shh-brand-line);--surface:var(--shh-brand-paper);--white:#fff;--radius:20px}',
    '*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:#fff;color:var(--ink);font:16px/1.65 Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}a{color:var(--green);text-decoration:none}a:hover{text-decoration:underline}.site-header{height:auto;min-height:76px;padding:14px max(22px,calc((100vw - 1180px)/2));display:flex;align-items:center;gap:26px;border-bottom:1px solid var(--line);background:#fff}.brand{display:flex;align-items:center;gap:10px;font-weight:850;font-size:1.08rem;color:var(--green);white-space:nowrap}.brand img{object-fit:contain}.site-header nav{display:flex;gap:20px;align-items:center;flex:1;justify-content:center}.site-header nav a{font-size:.91rem;font-weight:650;color:var(--shh-brand-muted)}.header-cta{background:var(--green);color:#fff;padding:10px 16px;border-radius:999px;font-weight:750;font-size:.88rem}.breadcrumb{max-width:1180px;margin:0 auto;padding:18px 22px 10px;color:var(--muted);font-size:.86rem}.breadcrumb ol{display:flex;gap:9px;list-style:none;margin:0;padding:0;flex-wrap:wrap}.breadcrumb li+li:before{content:"/";margin-right:9px;color:var(--shh-brand-muted)}.hero{max-width:1180px;margin:14px auto 34px;padding:0 22px}.hero-panel{position:relative;min-height:310px;overflow:hidden;border-radius:28px;background:var(--green);display:grid;grid-template-columns:1.1fr .9fr;color:#fff}.hero-copy{padding:48px 44px;align-self:center;position:relative;z-index:1}.eyebrow{font-size:.75rem;letter-spacing:.14em;font-weight:850;color:var(--shh-brand-mint);text-transform:uppercase;margin:0 0 12px}.hero h1{font-size:clamp(2.1rem,4vw,3.55rem);line-height:1.08;letter-spacing:-.04em;margin:0 0 16px;max-width:650px}.hero-copy>p:not(.eyebrow){max-width:610px;color:var(--shh-brand-mint);margin:0;font-size:1.04rem}.hero-meta{display:flex;gap:9px;flex-wrap:wrap;margin-top:22px}.hero-meta span{border:1px solid #ffffff42;border-radius:999px;padding:6px 11px;font-size:.78rem;color:var(--shh-brand-paper)}.hero-image{min-height:310px;position:relative}.hero-image:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,var(--green),transparent 40%),linear-gradient(0deg,rgba(15,60,45,.20),transparent)}.hero-image img{width:100%;height:100%;position:absolute;inset:0;object-fit:cover}.page-container{max-width:1180px;padding:0 22px;margin:0 auto}.content-section{margin:0 auto 42px;max-width:920px}.content-section h2{font-size:clamp(1.55rem,2.4vw,2.1rem);line-height:1.2;letter-spacing:-.025em;margin:0 0 14px;color:var(--green)}.content-section h3{font-size:1.12rem;margin:24px 0 8px;color:var(--ink)}.content-section p{color:var(--shh-brand-muted);margin:0 0 14px}.content-section .eyebrow{color:var(--shh-brand-accent)}.lead-copy{font-size:1.1rem;color:var(--shh-brand-ink)!important}.check-list{display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;padding-left:22px;color:var(--shh-brand-muted)}.check-list li::marker{color:#1f9d63}.editorial-note{background:var(--shh-brand-paper);border-left:4px solid var(--amber);padding:14px 16px;border-radius:0 12px 12px 0;font-size:.9rem}.ranked-section{margin:0 auto 48px}.section-heading{display:flex;justify-content:space-between;align-items:end;gap:16px;margin-bottom:18px}.section-heading h2{margin:0;color:var(--green);font-size:clamp(1.5rem,2.5vw,2.05rem);line-height:1.2}.section-heading p{margin:6px 0 0;color:var(--muted);font-size:.92rem}.section-kicker{color:var(--shh-brand-accent);font-size:.72rem;font-weight:850;letter-spacing:.12em;text-transform:uppercase}.property-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.property-card{border:1px solid var(--line);border-radius:18px;overflow:hidden;background:#fff;box-shadow:0 8px 28px rgba(15,60,45,.04);display:flex;flex-direction:column;min-width:0}.property-image-link{display:block;aspect-ratio:16/10;background:var(--shh-brand-mint);overflow:hidden}.property-image-link img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .35s}.property-image-placeholder{width:100%;height:100%;min-height:120px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;background:linear-gradient(135deg,var(--green),var(--green-2) 70%,var(--amber));color:#fff;text-align:center}.property-image-placeholder-icon{width:46px;height:46px;display:grid;place-items:center;border:1px solid rgba(255,255,255,.42);border-radius:14px;background:rgba(255,255,255,.14);font-size:24px}.property-image-placeholder-label{font-size:.68rem;font-weight:850;letter-spacing:.1em;text-transform:uppercase;padding:5px 8px;border-radius:999px;background:rgba(5,25,18,.76);color:#fff}.property-card:hover .property-image-link img{transform:scale(1.035)}.property-card-content{padding:16px;display:flex;flex-direction:column;flex:1}.property-card-top{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-bottom:9px}.rank-number{background:var(--shh-brand-mint);color:var(--shh-brand-primary);border-radius:8px;padding:3px 8px;font-weight:900;font-size:.8rem}.type-pill,.verified-pill,.details-pill{border-radius:999px;padding:4px 8px;font-size:.7rem;font-weight:750;background:var(--shh-brand-mint);color:var(--green)}.verified-pill{background:#e8f7ed;color:#167044}.details-pill{background:var(--shh-brand-paper);color:var(--shh-brand-muted)}.property-card h3{font-size:1.06rem;line-height:1.35;margin:0 0 7px}.property-card h3 a{color:var(--ink)}.property-location{color:var(--muted);font-size:.82rem;margin:0 0 9px}.property-description{font-size:.87rem;line-height:1.55;color:var(--shh-brand-muted);margin:0 0 12px}.feature-chips{display:flex;gap:6px;flex-wrap:wrap;margin:auto 0 13px}.feature-chip{font-size:.69rem;color:var(--shh-brand-muted);background:var(--shh-brand-mint);border-radius:7px;padding:4px 7px}.details-link{display:flex;justify-content:space-between;align-items:center;padding-top:11px;border-top:1px solid var(--line);font-weight:800;font-size:.87rem;margin-top:auto}.empty-gender-note{padding:18px;border:1px dashed var(--shh-brand-line);border-radius:14px;color:var(--muted);background:var(--shh-brand-paper)}.more-listings{background:var(--surface);padding:28px;border-radius:22px}.more-listings .property-grid{margin-top:18px}.load-more-wrap{text-align:center;margin-top:20px}.load-more{border:1px solid var(--green);background:#fff;color:var(--green);border-radius:999px;padding:11px 20px;font-weight:800;cursor:pointer}.load-more:hover{background:var(--green);color:#fff}.related-links{display:flex;gap:10px;flex-wrap:wrap}.related-links a{padding:9px 13px;border:1px solid var(--line);border-radius:999px;font-weight:700;font-size:.86rem;background:#fff}.faq-section{max-width:920px}.faq-item{border-bottom:1px solid var(--line);padding:15px 0}.faq-item summary{font-weight:750;cursor:pointer;color:var(--shh-brand-ink)}.faq-item p{margin:10px 0 0}.site-footer{background:var(--shh-brand-primary-deep);color:var(--shh-brand-mint);margin-top:52px;padding:42px 22px 18px}.footer-inner{max-width:1180px;margin:0 auto;display:grid;grid-template-columns:1.5fr 1fr 1fr 1.3fr;gap:30px}.footer-brand{color:#fff;font-weight:900;font-size:1.3rem}.footer-inner p{color:var(--shh-brand-muted);max-width:300px;font-size:.9rem}.footer-inner strong{display:block;color:#fff;margin-bottom:12px}.footer-inner div:not(:first-child){display:flex;flex-direction:column;gap:8px}.footer-inner a:not(.footer-brand){color:var(--shh-brand-mint);font-size:.88rem}.footer-bottom{max-width:1180px;margin:28px auto 0;padding-top:16px;border-top:1px solid #ffffff25;color:var(--shh-brand-muted);font-size:.78rem}@media(max-width:850px){.site-header{flex-wrap:wrap;gap:12px}.site-header nav{order:3;width:100%;justify-content:flex-start;overflow:auto;padding:4px 0}.hero-panel{grid-template-columns:1fr}.hero-copy{padding:34px 28px}.hero-image{min-height:180px;grid-row:1}.hero-image:after{background:linear-gradient(0deg,var(--green),transparent 75%)}.property-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.footer-inner{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:560px){.site-header{padding:12px 16px}.brand{font-size:1rem}.header-cta{margin-left:auto;padding:9px 12px}.breadcrumb,.page-container{padding-left:16px;padding-right:16px}.hero{padding:0 16px;margin-top:8px}.hero-panel{border-radius:20px}.hero-image{min-height:145px}.hero-copy{padding:25px 21px 28px}.hero h1{font-size:2.05rem}.hero-copy>p:not(.eyebrow){font-size:.93rem}.content-section{margin-bottom:34px}.check-list{grid-template-columns:1fr}.property-grid{grid-template-columns:1fr;gap:14px}.property-card{display:grid;grid-template-columns:112px minmax(0,1fr);align-items:stretch}.property-image-link{height:100%;min-height:170px;aspect-ratio:auto}.property-card-content{padding:12px}.property-card h3{font-size:.96rem}.property-description{font-size:.8rem;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.property-card-top{gap:5px}.more-listings{padding:18px 14px}.section-heading{display:block}.footer-inner{grid-template-columns:1fr 1fr;gap:22px}.footer-inner>div:first-child{grid-column:1/-1}.site-footer{padding:32px 18px 16px}}',
    '.local-snapshot{background:var(--shh-brand-paper);border:1px solid var(--line);border-radius:20px;padding:24px;margin-top:6px}.snapshot-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:18px 0}.snapshot-stats>div{display:flex;flex-direction:column;gap:3px;padding:14px;border-radius:12px;background:#fff;border:1px solid var(--line)}.snapshot-stats strong{font-size:1.5rem;line-height:1.2;color:var(--green)}.snapshot-stats span{font-size:.78rem;color:var(--muted)}.snapshot-method{font-size:.88rem;background:#fff;border-left:3px solid var(--amber);padding:10px 13px;border-radius:0 9px 9px 0}.snapshot-date,.table-note{font-size:.82rem;color:var(--muted)}.property-facts{display:grid;gap:3px;margin:0 0 10px;padding:9px 10px;background:var(--shh-brand-paper);border-radius:10px}.property-facts p{margin:0;font-size:.76rem;line-height:1.45;color:var(--shh-brand-muted)}.property-facts strong{color:var(--shh-brand-ink)}.direct-answer{padding:20px 22px;border:1px solid var(--shh-brand-line);border-left:4px solid var(--amber);border-radius:16px;background:var(--shh-brand-paper)}.comparison-wrap{overflow-x:auto;border:1px solid var(--line);border-radius:14px}.comparison-table{width:100%;border-collapse:collapse;min-width:760px;font-size:.84rem}.comparison-table th,.comparison-table td{padding:12px;text-align:left;border-bottom:1px solid var(--line);vertical-align:top}.comparison-table thead{background:var(--shh-brand-mint);color:var(--green)}.comparison-table tbody th{font-weight:800}.comparison-table tbody tr:last-child th,.comparison-table tbody tr:last-child td{border-bottom:0}.best-for-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.best-for-card{padding:16px;border:1px solid var(--line);border-radius:14px;background:#fff}.best-for-card h3{margin:0 0 7px}.best-for-card p,.best-for-card li{font-size:.85rem;color:var(--muted)}.best-for-card ul{padding-left:19px;margin:8px 0 0}.top5-map{height:360px;border:1px solid var(--line);border-radius:16px;overflow:hidden;background:var(--shh-brand-mint)}.map-point-links{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 18px;padding-left:20px}.map-unavailable{padding:18px;border:1px dashed var(--shh-brand-line);border-radius:12px;color:var(--muted);background:var(--shh-brand-paper)}@media(max-width:560px){.local-snapshot{padding:18px 14px}.snapshot-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.best-for-grid,.map-point-links{grid-template-columns:1fr}.top5-map{height:290px}}[hidden]{display:none!important}.top5-directory-links{margin:26px 0;padding:18px;background:var(--shh-brand-paper);border-radius:16px}.top5-directory-links h2{color:var(--shh-brand-primary);margin:0 0 10px}.top5-directory-links a{display:inline-block;margin:5px 8px 5px 0}'
  ].join('');
}
function renderPage({ category, city, area, rows, unclassifiedRows, cityPageLinks, areaPageLinks, siblingLinks }) {
  const depth = area ? 3 : 2;
  const root = '../'.repeat(depth);
  const title = titleFor(category, city.name, area?.name || '', area?.slug || '');
  const h1 = h1For(category, city.name, area?.name || '');
  const description = descriptionFor(category, city.name, area?.name || '', rows.length);
  const pagePath = area ? city.slug + '/' + area.slug + '/' + category.slug + '/index.html' : city.slug + '/' + category.slug + '/index.html';
  const url = absolute('/' + pagePath.replace(/index\.html$/, ''));
  const cityUrl = absolute('/' + city.slug + '/');
  const crumbs = [{name:'Home',url:absolute('/')},{name:city.name,url:cityUrl}];
  if (area) crumbs.push({name:area.name,url:absolute('/' + city.slug + '/' + area.slug + '/')});
  crumbs.push({name:category.label,url});
  const topRows = rankListings(rows, category.key).slice(0, 5);
  const featured = new Set();
  for (const row of topRows) featured.add(propertyIdentity(row));
  const genderSections = [];
  if (category.key === 'hostel' || category.key === 'pg') {
    for (const gender of ['boys','girls']) {
      const genderRows = rankListings(rows.filter(row => accommodationGender(row) === gender), category.key);
      if (!genderRows.length) continue;
      const heading = (gender === 'boys' ? 'Boys ' : 'Girls ') + category.label;
      const featuredGender = genderRows.slice(0, 5);
      for (const row of featuredGender) featured.add(propertyIdentity(row));
      genderSections.push('<section class="ranked-section content-section"><div class="section-heading"><div><span class="section-kicker">GENDER-SPECIFIC GUIDE</span><h2>' +
        (genderRows.length >= 5 ? 'Top 5 ' : '') + esc(heading) + ' in ' + esc(area ? area.name + ', ' + city.name : city.name) + '</h2><p>' +
        (genderRows.length >= 5 ? 'A separate comparison of the five highest-completeness matching profiles.' : 'Only ' + genderRows.length + ' clearly classified listings are currently available; no five-item ranking is claimed.') +
        '</p></div></div><div class="property-grid">' + renderCards(featuredGender, category, genderRows.length >= 5) + '</div></section>');
    }
  }
  const remaining = rows.filter(row => !featured.has(propertyIdentity(row)));
  const faq = faqItems(category, city.name, area?.name || '', rows.length);
  const breadcrumbs = crumbs.map((crumb,index)=>'<li>'+(index===crumbs.length-1?'<span aria-current="page">'+esc(crumb.name)+'</span>':'<a href="'+esc(crumb.url)+'">'+esc(crumb.name)+'</a>')+'</li>').join('');
  const hero = '<section class="hero"><div class="hero-panel"><div class="hero-copy"><p class="eyebrow">STUDENTHUBHELP • LOCAL STUDENT GUIDE</p><h1>' + esc(h1) + '</h1><p>Read a practical student guide, compare five featured ' + esc(category.label.toLowerCase()) + ' and explore the other public listings in ' + esc(area ? area.name + ', ' + city.name : city.name) + '.</p><div class="hero-meta"><span>Student guide</span><span>Provider-listed details</span><span>' + esc(city.name) + ', India</span></div></div><div class="hero-image"><img src="' + esc(root + category.banner.replace(/^\//,'')) + '" alt="' + esc(category.label + ' guide in ' + (area ? area.name + ', ' : '') + city.name) + '" width="900" height="600" fetchpriority="high"></div></div></section>';
  const overall = '<section class="ranked-section content-section" id="top-five"><div class="section-heading"><div><span class="section-kicker">FEATURED DIRECTORY</span><h2>Overall Top 5 ' + esc(category.label) + ' in ' + esc(area ? area.name + ', ' + city.name : city.name) + '</h2><p>Combined comparison across all clearly classified listings in this category.</p></div></div><div class="property-grid">' + renderCards(topRows, category, true) + '</div></section>';
  const more = '<section class="content-section more-listings" id="all-listings"><div class="section-heading"><div><span class="section-kicker">COMPLETE DIRECTORY</span><h2>More ' + esc(category.label) + ' in ' + esc(area ? area.name + ', ' + city.name : city.name) + '</h2><p>' + remaining.length + ' additional eligible listings beyond the featured Top 5.</p></div></div>' +
    (remaining.length ? '<div class="property-grid" data-listing-grid>' + renderCards(remaining, category, false) + '</div>' + (remaining.length > PAGE_SIZE ? '<div class="load-more-wrap"><button class="load-more" type="button" data-load-more>Load more listings</button></div>' : '') : '<p>No additional eligible listings are present in the current public directory snapshot.</p>') + '</section>';
  const unclassified = unclassifiedRows?.length
    ? '<section class="content-section"><h2>Other accommodation listings</h2><p>These active accommodation records do not clearly identify themselves as a hostel or PG in the saved type field. They are shown separately and are not included in the category ranking.</p><div class="property-grid">' + renderCards(unclassifiedRows, category, false) + '</div></section>'
    : '';
  const areaLinks = areaPageLinks?.length
    ? '<section class="content-section"><h2>Explore ' + esc(category.label) + ' by area</h2><div class="related-links">' + areaPageLinks.map(item=>'<a href="' + esc(item.url) + '">' + esc(item.name) + '</a>').join('') + '</div></section>'
    : '';
  const cityLinks = cityPageLinks?.length
    ? '<section class="content-section"><h2>Explore more Top 5 categories in ' + esc(city.name) + '</h2><div class="related-links">' + cityPageLinks.map(item=>'<a href="' + esc(item.url) + '">' + esc(item.label) + '</a>').join('') + '</div></section>'
    : '';
  const related = siblingLinks?.length
    ? '<section class="content-section"><h2>Related Top 5 guides</h2><div class="related-links">' + siblingLinks.map(item=>'<a href="' + esc(item.url) + '">' + esc(item.label) + '</a>').join('') + '</div></section>'
    : '';
  const editorial = editorialCopy(category, city.name, area?.name || '');
  const directAnswer = renderDirectAnswer({category,city,area,rows,topRows});
  const comparison = renderComparisonTable({category,city,area,topRows});
  const bestFor = renderBestFor({category,city,area,topRows});
  const mapSection = renderMap({category,city,area,topRows});
  const faqHtml = renderFaq(faq);
  const schema = jsonLdForPage({title,description,url,breadcrumbs:crumbs,category,city,area:area?.name||'',rows:rankListings(rows,category.key),faq});
  const jsonLd = JSON.stringify(schema).replace(/</g,'\\u003c');
  const head = '<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + esc(title) + '</title><meta name="description" content="' + esc(description) + '">' +
    '<meta name="robots" content="index,follow">' + PAGE_MARKER +
    '<link rel="canonical" href="' + esc(url) + '">' +
    '<meta name="author" content="StudentHubHelp"><meta name="theme-color" content="#0f3c2d"><meta property="og:locale" content="en_IN">' +
    '<meta property="og:type" content="website"><meta property="og:site_name" content="StudentHubHelp"><meta property="og:title" content="' + esc(title) + '">' +
    '<meta property="og:description" content="' + esc(description) + '"><meta property="og:url" content="' + esc(url) + '">' +
    '<meta property="og:image" content="' + esc(firstImage(topRows[0]) || absolute(category.banner)) + '"><meta property="og:image:alt" content="' + esc((firstImage(topRows[0]) ? clean(topRows[0].name) + ' — ' : '') + category.label + ' student guide in ' + (area ? area.name + ', ' : '') + city.name) + '">' +
    '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' + esc(title) + '">' +
    '<meta name="twitter:description" content="' + esc(description) + '"><meta name="twitter:image" content="' + esc(firstImage(topRows[0]) || absolute(category.banner)) + '">' +
    '<meta name="twitter:image:alt" content="' + esc(category.label + ' student guide in ' + (area ? area.name + ', ' : '') + city.name) + '">' +
    '<link rel="icon" href="' + root + 'logo.png"><link rel="stylesheet" href="' + root + 'assets/css/site-header.css"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
    (topRows.some(hasCoordinates) ? '<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="">' : '') +
    '<style>' + pageStyles() + '</style><script type="application/ld+json">' + jsonLd + '</script></head><body data-shh-chat-category="' + esc(category.key === 'pg' ? 'hostel' : category.key) + '" data-shh-chat-city="' + esc(city.name) + '" data-shh-chat-area="' + esc(area?.name || '') + '" data-shh-chat-title="' + esc(title) + '">';
  const header = renderHeader(city, category, area, depth);
  const breadcrumb = '<nav class="breadcrumb" aria-label="Breadcrumb"><ol>' + breadcrumbs + '</ol></nav>';
  const localSnapshot = renderLocalSnapshot({category,city,area,rows});
  const body = '<main><div class="page-container">' + directAnswer + localSnapshot + editorial + comparison + overall + genderSections.join('') + bestFor + more + mapSection + unclassified + areaLinks + cityLinks + related + faqHtml +
    '<section class="content-section"><h2>Explore StudentHubHelp</h2><div class="related-links"><a href="' + root + 'explore-listings.html">All listings</a><a href="' + root + category.finder + '">Search ' + esc(category.label) + '</a><a href="' + root + 'student-support.html">Student support</a></div></section></div></main>';
  const mapScript = topRows.some(hasCoordinates)
    ? '<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script><script>(function(){var el=document.getElementById("top5-map");if(!el)return;var points=[];try{points=JSON.parse(el.getAttribute("data-map-points")||"[]")}catch(e){}if(!window.L||!points.length){el.textContent="Interactive map could not load. Use the individual map links below.";return}var map=L.map(el).setView([points[0].lat,points[0].lng],14);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap contributors"}).addTo(map);var bounds=[];points.forEach(function(p,i){var marker=L.marker([p.lat,p.lng]).addTo(map);var popup=document.createElement("div");var label=document.createElement("strong");label.textContent=p.name;var link=document.createElement("a");link.href=p.url;link.textContent="View details";popup.appendChild(label);popup.appendChild(document.createElement("br"));popup.appendChild(link);marker.bindPopup(popup);bounds.push([p.lat,p.lng])});if(bounds.length>1)map.fitBounds(bounds,{padding:[24,24]})})();</script>'
    : '';
  const script = '<script>(function(){var grids=document.querySelectorAll("[data-listing-grid]");grids.forEach(function(grid){var cards=Array.from(grid.querySelectorAll("[data-property-card]"));var button=grid.parentElement.querySelector("[data-load-more]");if(!button||cards.length<=12)return;var shown=12;cards.forEach(function(card,index){if(index>=shown)card.hidden=true;});button.addEventListener("click",function(){var next=shown+12;cards.forEach(function(card,index){if(index<next)card.hidden=false;});shown=next;if(shown>=cards.length)button.hidden=true;});});})();</script>';
  return head + header + breadcrumb + hero + body + mapScript + script + renderFooter(depth) + '<script src="' + root + 'js/site-header.js" defer></script><script src="' + root + 'chatbot/chatbot.js" defer></script></body></html>';
}

const cityGroups = new Map();
for (const [categoryKey, rows] of Object.entries(sourceByCategory)) {
  for (const row of rows) {
    if (!isPublicListing(row)) continue;
    const city = canonicalCity(row.city, aliases);
    if (!city) continue;
    const key = city.slug;
    if (!cityGroups.has(key)) cityGroups.set(key, { ...city, rows:[] });
    cityGroups.get(key).rows.push({ ...row, city:city.name });
  }
}
for (const city of cityGroups.values()) {
  city.rows = city.rows.filter((row,index,all)=>all.findIndex(other=>propertyIdentity(other)===propertyIdentity(row))===index);
}

const generatedPages = [];
const cityCategoryPages = new Map();
const areaCategoryPages = new Map();
for (const city of cityGroups.values()) {
  for (const category of TOP5_CATEGORIES) {
    const rows = rankCategoryRows(city.rows.filter(row =>
      categoryMatches(row, category.key) &&
      sourceByCategory[category.key].some(source=>propertyIdentity(source)===propertyIdentity(row))
    ), category);
    if (rows.length >= MINIMUM_LISTINGS) {
      cityCategoryPages.set(city.slug + '|' + category.key, { city, category, rows });
    }
  }
}
for (const city of cityGroups.values()) {
  const candidates = candidateAreaNames(city.rows, city.name, city.state);
  for (const areaName of candidates) {
    const areaSlug = slugify(areaName);
    if (!areaSlug || areaSlug === city.slug) continue;
    for (const category of TOP5_CATEGORIES) {
      const rows = rankCategoryRows(city.rows.filter(row =>
        areaMatches(row, areaName) &&
        categoryMatches(row, category.key) &&
        sourceByCategory[category.key].some(source=>propertyIdentity(source)===propertyIdentity(row))
      ), category);
      if (rows.length >= MINIMUM_LISTINGS) {
        areaCategoryPages.set(city.slug + '|' + areaSlug + '|' + category.key, { city, area:{name:areaName,slug:areaSlug}, category, rows });
      }
    }
  }
}

const previous = await readFile(MANIFEST_PATH, 'utf8').then(JSON.parse).catch(()=>({generated:[]}));
const previousPaths = (previous.generated || []).map(item=>item.path).filter(Boolean);
const currentPaths = new Set();
for (const item of cityCategoryPages.values()) currentPaths.add(item.city.slug + '/' + item.category.slug + '/index.html');
for (const item of areaCategoryPages.values()) currentPaths.add(item.city.slug + '/' + item.area.slug + '/' + item.category.slug + '/index.html');
for (const oldPath of previousPaths) {
  if (currentPaths.has(oldPath)) continue;
  const existing = await readFile(path.join(ROOT, oldPath), 'utf8').catch(()=> '');
  if (existing.includes(PAGE_MARKER)) await rm(path.join(ROOT, oldPath), {force:true});
}

function relatedLinksFor(city, category, area = null) {
  const cityLinks = [...cityCategoryPages.values()].filter(item=>item.city.slug===city.slug && item.category.key!==category.key)
    .map(item=>({label:'Top 5 '+item.category.label,url:absolute('/'+city.slug+'/'+item.category.slug+'/')}));
  const areaLinks = [...areaCategoryPages.values()].filter(item=>item.city.slug===city.slug && item.category.key===category.key)
    .map(item=>({name:item.area.name,url:absolute('/'+city.slug+'/'+item.area.slug+'/'+item.category.slug+'/')}));
  const siblingLinks = area
    ? [...areaCategoryPages.values()].filter(item=>item.city.slug===city.slug && item.area.slug===area.slug && item.category.key!==category.key)
      .map(item=>({label:'Top 5 '+item.category.label+' in '+area.name,url:absolute('/'+city.slug+'/'+area.slug+'/'+item.category.slug+'/')}))
    : [];
  return {cityLinks,areaLinks,siblingLinks};
}
async function writePage(item) {
  const {city,category,area,rows} = item;
  const accommodationIds = new Set(sourceByCategory.hostel.map(propertyIdentity));
  const unclassifiedRows = category.key==='hostel'
    ? dedupeCanonicalRows(city.rows.filter(row=>accommodationIds.has(propertyIdentity(row)) && isPublicListing(row) && !categoryMatches(row,'hostel') && !categoryMatches(row,'pg') && (!area || areaMatches(row,area.name))), category)
    : [];
  const links = relatedLinksFor(city,category,area || null);
  const html = renderPage({category,city,area,rows,unclassifiedRows,cityPageLinks:links.cityLinks,areaPageLinks:area?[]:links.areaLinks,siblingLinks:links.siblingLinks});
  const pagePath = area ? city.slug+'/'+area.slug+'/'+category.slug+'/index.html' : city.slug+'/'+category.slug+'/index.html';
  const target = path.join(ROOT,pagePath);
  await mkdir(path.dirname(target),{recursive:true});
  await writeFile(target,html,'utf8');
  const url = absolute('/'+pagePath.replace(/index\.html$/,''));
  generatedPages.push({url,path:pagePath,title:titleFor(category,city.name,area?.name||'',area?.slug||''),city:city.name,citySlug:city.slug,area:area?.name||null,areaSlug:area?.slug||null,category:category.key,listingCount:rows.length,topFiveCount:5});
}

for (const item of cityCategoryPages.values()) await writePage(item);
for (const item of areaCategoryPages.values()) await writePage(item);

function injectTop5Links(targetPath, links, heading) {
  if (!links.length) return;
  return readFile(targetPath,'utf8').then(html=>{
    const start='<!-- BEGIN STUDENTHUBHELP TOP5 LINKS -->';
    const end='<!-- END STUDENTHUBHELP TOP5 LINKS -->';
    const block=start+'<section class="top5-directory-links" style="margin:26px 0;padding:18px;background:var(--shh-brand-paper);border-radius:16px"><h2>'+esc(heading)+'</h2>'+links.map(item=>'<a href="'+esc(item.href)+'">'+esc(item.label)+'</a>').join('')+'</section>'+end;
    const cleaned=html.replace(new RegExp(start+'[\\s\\S]*?'+end,'g'),'');
    if(!cleaned.includes('</main>')) return;
    return writeFile(targetPath,cleaned.replace('</main>',block+'</main>'),'utf8');
  }).catch(()=>{});
}
for (const city of cityGroups.values()) {
  const links=[...cityCategoryPages.values()].filter(item=>item.city.slug===city.slug)
    .map(item=>({href:'/'+city.slug+'/'+item.category.slug+'/',label:'Top 5 '+item.category.label}));
  if (links.length) await injectTop5Links(path.join(ROOT,city.slug,'index.html'),links,'Top 5 student guides in '+city.name);
}
for (const item of areaCategoryPages.values()) {
  const links=[...areaCategoryPages.values()].filter(other=>other.city.slug===item.city.slug && other.area.slug===item.area.slug)
    .map(other=>({href:'/'+other.city.slug+'/'+other.area.slug+'/'+other.category.slug+'/',label:'Top 5 '+other.category.label+' in '+other.area.name}));
  await injectTop5Links(path.join(ROOT,item.city.slug,item.area.slug,'index.html'),links,'Top 5 student guides in '+item.area.name);
}

await writeFile(MANIFEST_PATH,JSON.stringify({version:1,generatedAt:snapshot.generatedAt||new Date().toISOString(),minimumListings:MINIMUM_LISTINGS,generated:generatedPages},null,2)+'\n','utf8');
console.log(JSON.stringify({cities:cityGroups.size,cityCategoryPages:cityCategoryPages.size,areaCategoryPages:areaCategoryPages.size,generatedPages:generatedPages.length,minimumListings:MINIMUM_LISTINGS},null,2));
