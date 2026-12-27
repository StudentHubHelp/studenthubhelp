# Public listing cache invalidation

The public listing Edge Function uses Upstash Redis for short-lived data caching. Redis keys are versioned by category. A private database table tracks the current version for each public listing category.

## Invalidation behavior

- Inserts, updates, and deletes on `hostels`, `tiffins`, `libraries`, `cafes`, and `bookstores` increment that category's version in the same database transaction.
- The public cache Edge Function reads the five version numbers through a narrowly scoped security-definer RPC that exposes only version integers.
- Redis keys include the category version. After a committed listing change, the next request uses a new key and cannot read the old cached value.
- Old versioned Redis keys expire naturally after the existing 120-second TTL.
- If the version RPC is unavailable, the Edge Function bypasses Redis and fetches fresh rows instead of serving potentially stale data.
- HTTP cache headers require revalidation; Redis remains the server-side cache.

The version table is in the private schema, RLS-enabled, and not readable by anon/authenticated. The RPC returns no listing data or user information. No property table columns or existing RLS policies are changed.

## Migration source and RPC permissions

The production migration is tracked at `supabase/migrations/20261227065259_public_listing_cache_invalidation.sql`. It installs statement-level invalidation triggers for all five public listing tables. The `get_public_listing_cache_versions()` RPC is intentionally executable by anon/authenticated/service_role because it returns only the five integer version counters; the backing table remains in the private schema, RLS-enabled, with no direct table grants.

## Offline shell privacy

The root Service Worker is versioned as `studenthubhelp-static-v8`. Only `/` and `/index.html` may refresh the shared offline navigation shell. Auth, owner, student, partner, and other non-home navigations are never stored under the homepage cache key; when offline they receive a generic `no-store` response. The v8 install pre-caches `logo-optimized.webp` and the small PWA icon rather than the 1.77 MB `logo.png`, and activation removes the previous v7 cache.
