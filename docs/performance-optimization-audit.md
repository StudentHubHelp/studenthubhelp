# StudentHubHelp performance optimization audit

# Current status — 2026-12-27

This section supersedes the earlier dated progress notes below. Work is on draft PR #165 (`perf/13-point-optimization`); it is not merged or deployed.

## Phase 3 — frontend performance
- Global Search suggestions now debounce by 180 ms; existing homepage 180 ms and Explore filter 120 ms debounce remain.
- New image uploads in Add Listing, Owner Dashboard gallery, Admin Media & Gallery, and Advanced Property Modal convert supported JPEG/PNG/WebP inputs to resized WebP. If browser conversion is unavailable or fails, the original file uploads with its correct extension/content type.
- Existing listing/gallery photos in Storage have not been bulk-rewritten. No old object is deleted or URL replaced without a backup manifest and verified reference migration.
- Listing cards use lazy loading/async decoding; Property Details prioritizes the primary image and lazily loads the rest. Intrinsic image dimensions and page-shaped skeletons reserve layout space.

## Phase 4 — UI/UX
- Global Search, Explore Listings and Property Details have loading skeletons; reduced-motion preferences are respected.
- Owner Dashboard gallery upload uses an immediate local preview with rollback/cleanup on Storage or DB failure.
- Shared cross-document View Transitions include reduced-motion fallback.
- Empty/error states remain present; browser viewport checks cover 375px, 768px and 1440px widths.

## Phase 5 — validation
- Latest GitHub Actions performance run `52052787212`: **success**. It passed inline script syntax checks, browser interaction/responsive smoke tests, Admin Vite production build, Edge Function TypeScript check, gzip negotiation, image/WebP references, and Upstash credential scan.
- Nearby Search Tests run `52052787208`: **success**.
- Lighthouse artifact `17953500727` measures the currently deployed GitHub production site before this PR is merged. Performance scores across mobile/tablet/desktop: Explore Listings 68/63/88, Global Search 89/67/79, Property Details 71/70/88. Accessibility was 96 and Lighthouse SEO was 100 across all nine reports.
- Live baseline bottlenecks: mobile LCP is 7.76 s on Explore Listings and 11.98 s on Property Details; Global Search CLS was 0.469 desktop and 0.625 tablet; Explore tablet CLS was 0.132. These are current production measurements, not post-deploy results for this branch.
- GitHub production serves gzip (`Content-Encoding: gzip`) but not Brotli. Do not move hosting to Cloudflare to obtain Brotli; GitHub remains the deployment target.
- The SEO validation workflow fails on an existing generated property title of 69 characters against its 60-character limit. The generated file is byte-identical on `main` and this branch. No SEO generator, SEO workflow, title, schema, sitemap or indexing file is changed by this PR.
- No merge or production deployment has occurred. Post-deploy Lighthouse verification and any legacy-image migration remain pending.

## Scope guardrails
- Homepage layout/navbar, Supabase schema/RLS, admin permissions, SEO system and unrelated features remain untouched.
- API pagination is optional and backward-compatible; N+1 audit found no confirmed N+1 pattern in the inspected paths.
- Redis cache is Upstash-backed with 120-second TTL and Supabase fallback. Storage Image Transformations were not enabled on the current Free plan.

---


Audit date: 2026-12-26
Repository: StudentHubHelp/studenthubhelp
Base branch: main
Working branch: perf/13-point-optimization

## Scope
Reviewed the live repository source and connected Supabase project metadata for the requested 13 performance and UX improvements. Phase 1 is complete. The subsequent implementation work is recorded below; application changes remain isolated on the working branch until review and GitHub deployment.

## Findings

1. **Redis caching — not configured in the inspected application source.** The repository already contains a build-time public listing snapshot generator at `scripts/generate-public-listings-cache.mjs`. It fetches public rows in 500-row ranges and writes `data/public-listings.json`. This is a static snapshot, not Redis. A server-side Redis integration requires a Redis provider and server-side URL/token secrets; those credentials are not present in repository source and must never be placed in browser code.
2. **Search debounce — partly implemented.** Homepage smart-search suggestions debounce input by 180 ms. Explore Listings client-side filters debounce by 120 ms. Global Search already has a timer and stale-request sequence guard, but its input event handling still needs a focused review before changing it.
3. **Lazy images — partly implemented.** Homepage featured cards, explore cards, resource cards and chatbot cards already use `loading="lazy"` and `decoding="async"`. The homepage hero correctly uses eager/high-priority loading. Coverage is not yet consistent across all generated/static property pages.
4. **WebP — partly implemented.** The homepage and shared header already use optimized WebP assets in places, and the repository contains `scripts/optimize-homepage-images.py`. No general image conversion pipeline for listing uploads was found in the inspected source.
5. **API pagination — partly implemented.** Explore Listings initially requests up to 1,000 rows from each of five tables and only paginates the rendered cards locally (12 at a time). The static snapshot generator uses 500-row server ranges. Smart Search currently requests up to 500 rows per category without pagination.
6. **N+1 queries — no confirmed N+1 pattern in the inspected paths.** Property details loads the main row, gallery, reviews, and similar listings in separate batched requests. Similar listings are fetched in a category-scoped query, not one query per rendered card. No speculative query consolidation or database changes were made.
7. **Brotli — no hosting configuration found in inspected root paths.** The root `package.json`, `_headers`, `netlify.toml`, `wrangler.toml`, and `vercel.json` paths were not present. The deployed static hosting/CDN configuration must be identified before changing compression settings. GitHub repository hosting alone does not expose a Brotli toggle.
8. **Skeleton loaders — improved on Global Search and Explore Listings.** Both pages now use card-shaped loading placeholders with reduced-motion support. Other page templates still need coverage review.
9. **Optimistic UI — partial.** Some client-side interactions update immediately, but there is no consistent optimistic-update pattern across app mutations. This must be scoped to reversible UI state and rolled back on errors.
10. **Layout shift prevention — partial.** Homepage hero and category imagery have explicit dimensions or aspect ratios in places; several dynamic listing card images need consistent reserved aspect ratios/dimensions.
11. **Responsive layouts — existing responsive CSS is present.** Explore Listings includes mobile breakpoints. A complete viewport audit still requires browser/device testing.
12. **Empty states — partial.** Explore Listings, homepage featured listings, and Global Search already have empty/error states; consistency and accessibility need review.
13. **Page transitions — shared enhancement added.** The shared site-header stylesheet now opts into cross-document View Transitions where supported, with a reduced-motion override. Pages that do not load the shared stylesheet will not inherit it.

## Supabase observations
- Confirmed the connected project contains the five public directory tables: hostels, tiffins, libraries, cafes and bookstores.
- RLS is enabled on the inspected public tables.
- Existing indexes include status/verification/area indexes and lookup indexes; do not add speculative indexes without query plans.
- No production schema, RLS policy, admin role, or permission changes were made.

## Validation limitations
GitHub source inspection and read-only Supabase metadata/SQL access were available. A browser-based Lighthouse run, local build/test execution, deployed response-header inspection, and real-device interaction tests were not available through the repository connector in this audit. Those checks must be run before claiming a performance score or production-level completion.

## Guardrails for implementation
- Preserve the approved homepage design and navbar.
- Keep deployment on the GitHub workflow; do not move deployment to Cloudflare.
- Keep Redis credentials server-side only.
- Avoid changes to Supabase schema/RLS/admin permissions unless a measured query issue requires a separately reviewed migration.
- Verify generated property pages as well as their source templates/generators so later regeneration does not undo fixes.


## Implementation progress after Phase 1 (working branch only)

### Phase 2 — backend and caching
- Created and deployed Supabase Edge Function `public-listings-cache` (JWT verification enabled).
- Function reads only active rows from the five public listing tables using 500-row Range pages and RLS-safe anon access.
- Function caches each category in Upstash Redis for 120 seconds; Redis errors fall back to a fresh Supabase read.
- Global Search and Explore Listings source updates are committed on this branch and call the function; both retain direct Supabase fallback paths.
- Upstash database `studenthubhelp-cache` is active on the Free plan in `ap-south-1`. The Upstash connector PING/SET/GET/DEL smoke test returned PONG/OK/ok/1.
- After the user re-saved the Upstash Primary REST Token in Supabase, a fresh authenticated Hostel request returned HTTP 200 with 207 rows and `cache.hostel = MISS`, followed by `cache.hostel = HIT`.
- A full `category=all` request returned HTTP 200 with counts matching the existing directory totals: 207 hostels, 96 tiffins, 163 libraries, 101 cafes, and 62 bookstores. The first all-category request returned MISS for the four uncached categories and HIT for Hostel; the immediate second request returned HIT for all five categories.
- Direct Upstash verification confirmed all five keys (`studenthubhelp:public-listings:v1:{hostel,tiffin,library,cafe,bookstore}`) exist; `DBSIZE` is 5. Every category cache has a 120-second TTL. Redis GET/SET authentication is now passing end-to-end; the Supabase fallback remains available for transient Redis errors.
- Explore Listings keeps its 12-card progressive display. The cached Edge Function now also exposes optional API pagination (`page` and `page_size`, maximum 500) per category, including total/totalPages/hasMore metadata. Default requests remain backward-compatible and return all rows. The Edge Function still fetches Supabase in 500-row ranges before caching.
- No confirmed N+1 pattern was found in the inspected property-detail/listing query paths; no database/RLS/index changes were made.

### Phase 3 — frontend performance
- Existing debounce behavior retained: homepage suggestions 180 ms and Explore Listings filters 120 ms; Global Search's stale-request guard/cache retained.
- Existing lazy loading and async decoding retained on cards; the two target listing pages already had lazy-loaded card images.
- New listing-photo uploads are converted/resized to WebP before storage from Add Listing, Owner Dashboard gallery, Admin Media & Gallery, and Advanced Property Modal (JPEG/PNG/WebP inputs; unsupported image formats are preserved). Existing stored photos and third-party/external URLs are not bulk-rewritten or converted; their original files remain intact.
- Added an accessible property-detail skeleton that mirrors the eventual hero, gallery, content columns, and sidebar while the listing record loads; this reuses the previously unused skeleton CSS and reserves the page structure. Dynamic property/gallery/similar images now include intrinsic width/height attributes; property gallery images retain eager-first/lazy-rest loading and async decoding. A site-wide generated-page CLS sweep remains pending.

### Phase 4 — UI/UX
- Added card skeletons to Global Search and Explore Listings with `prefers-reduced-motion` support.
- Added shared cross-document View Transition CSS with reduced-motion fallback.
- Search and filter results update immediately in local UI without waiting for network calls. Owner Dashboard gallery uploads now show an immediate local image preview with an Uploading state; the preview is removed on any Storage/DB failure and is replaced by the saved gallery record after successful synchronization. The UI does not report success before Storage and DB confirmation.
- Existing responsive breakpoints and empty/error states retained; full device/browser review remains pending.

### Phase 5 — final verification
- Supabase function deployment is ACTIVE and JWT verification is enabled.
- Supabase endpoint GET tests returned HTTP 200; Hostel returned 207 rows and consecutive requests verified MISS then HIT. The all-category endpoint returned 207/96/163/101/62 rows and verified all five categories HIT on the second request; Upstash confirmed five cache keys (DBSIZE 5).
- GitHub Actions `Performance optimization branch checks` completed successfully, and the existing `Nearby Search Tests` workflow also completed successfully for this PR head commit.
- SQL read-only listing counts passed.
- Extracted inline application scripts from Global Search (2) and Explore Listings (1) and compiled them with the JavaScript engine: no syntax errors.
- Confirmed the Edge Function source contains no committed Upstash endpoint/token values and does not use the Supabase service-role key.
- The performance-check GitHub Actions run for head `ffd29c51559307d86ec9a1b9314147149881d79a` passed: inline scripts from Global Search, Explore Listings, and Property Details syntax-checked; Edge Function bundled successfully; secret-pattern scan passed. Nearby Search Tests also passed on the same head.
- Optional API pagination test: authenticated request `category=hostel&page=1&page_size=25` returned HTTP 200, 25 rows, total 207, page 1 of 9, `hasMore=true`; page 9 returned HTTP 200, 7 rows, total 207, `hasMore=false`, cache HIT. One deliberately malformed auth test returned 401 and was not counted as a pagination result.
- Browser-based live search/property flows, Lighthouse before/after comparison on the final branch build, mobile/tablet viewport sweep, and image network checks are still pending. New uploads now convert to WebP in the main Add Listing, Owner Dashboard, and Admin upload paths; old/external image URLs are not bulk-converted.
- Raw curl response-header test against live GitHub production: `Accept-Encoding: br` returned HTTP 200 with no `Content-Encoding`; `Accept-Encoding: gzip` returned HTTP 200 with `Content-Encoding: gzip`. So text compression is enabled via gzip, but Brotli is not. Keep GitHub as the deployment target; do not move hosting just to force Brotli. GitHub Pages is a static publishing host with documented MIME-type controls rather than a configurable web server for custom compression headers. See https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site.
- GitHub Pages does not provide a repository-level switch for custom response headers; do not claim Brotli is enabled until the production response headers are checked. See GitHub Pages MIME/header limitations in the official documentation.
- No claim of all 13 items complete or production rollout is made until these checks pass.


### Follow-up work completed on 2026-12-26
- Property Details now starts with a page-shaped accessible skeleton instead of a small one-line loader, reducing the expected jump between initial and hydrated layouts.
- Added width/height hints to property gallery and similar-listing photos; category placeholder banners lazy-load when used in compact similar cards.
- Cached listings API supports optional page-based slicing while preserving existing default response compatibility. API page-boundary tests passed against the deployed Supabase function (page 1: 25/207; page 9: 7/207).
- Re-ran GitHub Actions after including Property Details in the script checks: Performance optimization branch checks = success; Nearby Search Tests = success.
- Remaining Phase 3–5 work includes actual WebP conversion/serving for supported image sources, browser-based interaction and viewport validation, Lighthouse runs on the final deployed build, and verified production Content-Encoding headers. Do not mark all phases complete until these checks are resolved.


### WebP upload coverage and final checks — 2026-12-26
- Existing Add Listing already resized/compressed listing photos to WebP. Added the same client-side WebP conversion (max 1800 px longest edge, quality 0.82) to Owner Dashboard gallery, Admin Media & Gallery, and Advanced Property Modal uploads. JPEG/PNG/WebP are converted; formats such as GIF/SVG are retained rather than flattened. Existing stored images are not rewritten.
- Added these upload paths to the performance CI. GitHub Actions run 51961823715 passed all steps: HTML inline script syntax checks, admin Vite production build, Edge Function bundle check, and Upstash credential-pattern scan. Nearby Search Tests run 51961823625 also passed.
- Production compression check: raw curl against https://studenthubhelp.in/explore-listings.html returned HTTP 200 with no Content-Encoding for Accept-Encoding: br, and HTTP 200 with Content-Encoding: gzip for Accept-Encoding: gzip. Gzip is active; Brotli is not. No hosting migration or Cloudflare deployment was made.

- Added a CI Lighthouse baseline step for mobile and desktop on Global Search, Explore Listings, and one generated Property Details URL. This measures the currently deployed GitHub production site (not the unmerged PR); the first run is in progress and reports will be retained as a workflow artifact.


### Lighthouse baseline from GitHub production — 2026-12-26
These results are from the currently deployed site before this draft PR is merged; they are a baseline, not a score for the branch. Latest repeat run: GitHub Actions 51963249414 (artifact 17918221360). Lighthouse scores vary between runs, so treat them as a baseline range rather than a guaranteed fixed score.

| Page | Device | Performance | Accessibility | SEO | LCP | CLS |
|---|---:|---:|---:|---:|---:|---:|
| Explore Listings | Mobile | 69 | 96 | 100 | 7.98 s | 0.051 |
| Explore Listings | Desktop | 94 | 96 | 100 | 1.53 s | 0.035 |
| Global Search | Mobile | 89 | 96 | 100 | 2.90 s | 0.084 |
| Global Search | Desktop | 89 | 96 | 100 | 2.11 s | 0.052 |
| Property Details | Mobile | 69 | 96 | 100 | 12.02 s | 0.084 |
| Property Details | Desktop | 88 | 96 | 100 | 2.27 s | 0.052 |

- Explore Listings and Global Search loaded the 1.77 MB original logo.png for a tiny logo/fallback. The branch now uses the already-generated logo-optimized.webp for the Explore header and Global Search missing-image fallback; favicon/social preview references remain on logo.png as requested.
- Property Details LCP was the category fallback banner, not a real listing photo; the request was not discoverable in the initial HTML and had an 8.85 s load delay. The generator now preloads the category banner when a listing has no photo, and the property template marks the hero banner fetchpriority=high.
- Explore Listings mobile LCP is the hero H1 with a 7.21 s render delay; this needs a post-deploy comparison and may need further hero/render-path investigation.
- The live reports found large pre-existing Supabase PNG listing photos (roughly 200–270 KB each). New uploads now become WebP, but existing photos are not bulk migrated.
- Supabase organization plan is Free. Supabase Storage Image Transformations are available on Pro and above, so no transform endpoint was enabled or called; avoid unexpected image-transformation billing. Reference: https://supabase.com/docs/guides/storage/serving/image-transformations.
- Lighthouse's text-compression audit passed because gzip is active. Raw curl confirms Brotli is not served by the current GitHub host; gzip fallback remains available.