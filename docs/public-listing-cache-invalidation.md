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
