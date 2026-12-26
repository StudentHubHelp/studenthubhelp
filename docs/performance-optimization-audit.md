# StudentHubHelp performance optimization audit

Audit date: 2026-12-26
Repository: StudentHubHelp/studenthubhelp
Base branch: main
Working branch: perf/13-point-optimization

## Scope
Reviewed the live repository source and connected Supabase project metadata for the requested 13 performance and UX improvements. This is a source/configuration audit; no production files, schema, RLS policies, or hosting settings were changed during Phase 1.

## Findings

1. **Redis caching — not configured in the inspected application source.** The repository already contains a build-time public listing snapshot generator at `scripts/generate-public-listings-cache.mjs`. It fetches public rows in 500-row ranges and writes `data/public-listings.json`. This is a static snapshot, not Redis. A server-side Redis integration requires a Redis provider and server-side URL/token secrets; those credentials are not present in repository source and must never be placed in browser code.
2. **Search debounce — partly implemented.** Homepage smart-search suggestions debounce input by 180 ms. Explore Listings client-side filters debounce by 120 ms. Global Search already has a timer and stale-request sequence guard, but its input event handling still needs a focused review before changing it.
3. **Lazy images — partly implemented.** Homepage featured cards, explore cards, resource cards and chatbot cards already use `loading="lazy"` and `decoding="async"`. The homepage hero correctly uses eager/high-priority loading. Coverage is not yet consistent across all generated/static property pages.
4. **WebP — partly implemented.** The homepage and shared header already use optimized WebP assets in places, and the repository contains `scripts/optimize-homepage-images.py`. No general image conversion pipeline for listing uploads was found in the inspected source.
5. **API pagination — partly implemented.** Explore Listings initially requests up to 1,000 rows from each of five tables and only paginates the rendered cards locally (12 at a time). The static snapshot generator uses 500-row server ranges. Smart Search currently requests up to 500 rows per category without pagination.
6. **N+1 queries — a targeted issue exists on property details.** Each property page loads its main row, gallery rows, reviews, and similar listings as separate requests. The similar-listings query is category-scoped (one query, not one query per card); gallery and reviews are also single batched requests. More query tracing is needed before declaring all N+1 patterns removed.
7. **Brotli — no hosting configuration found in inspected root paths.** The root `package.json`, `_headers`, `netlify.toml`, `wrangler.toml`, and `vercel.json` paths were not present. The deployed static hosting/CDN configuration must be identified before changing compression settings. GitHub repository hosting alone does not expose a Brotli toggle.
8. **Skeleton loaders — partial.** Explore Listings and Global Search have loading states, but Explore Listings currently uses a spinner/message rather than card-shaped skeletons. Other pages need coverage review.
9. **Optimistic UI — partial.** Some client-side interactions update immediately, but there is no consistent optimistic-update pattern across app mutations. This must be scoped to reversible UI state and rolled back on errors.
10. **Layout shift prevention — partial.** Homepage hero and category imagery have explicit dimensions or aspect ratios in places; several dynamic listing card images need consistent reserved aspect ratios/dimensions.
11. **Responsive layouts — existing responsive CSS is present.** Explore Listings includes mobile breakpoints. A complete viewport audit still requires browser/device testing.
12. **Empty states — partial.** Explore Listings, homepage featured listings, and Global Search already have empty/error states; consistency and accessibility need review.
13. **Page transitions — not consistently implemented.** CSS transitions exist for individual controls/cards, but there is no shared, accessible page-transition system. Any addition must respect `prefers-reduced-motion`.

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
