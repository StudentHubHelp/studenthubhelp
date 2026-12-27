# StudentHubHelp scaling and reliability plan

## Hosting constraints and design

- The public website remains on GitHub Pages (`studenthubhelp.in`). It is static hosting/CDN, not an application-server fleet; do not add a self-managed web-server cluster or a second hosting provider.
- Dynamic APIs remain on Supabase. Supabase Edge Functions are managed request workers and can scale independently within the project's plan/runtime limits. Validate real limits from project usage and load tests rather than assuming unlimited horizontal scale.
- Supabase Postgres is the source of truth. Upstash Redis remains an optional cache, never the only copy of user or booking data.
- Do not store sessions, locks, mutable per-user state, or job ownership in an Edge Function's process memory. Use database-backed state and short-lived request-local objects only.
- Load distribution for the static site is handled by GitHub Pages' delivery layer; dynamic routing is handled by Supabase's managed API/Edge infrastructure. No custom load balancer is warranted until metrics demonstrate a need and the hosting platform supports multiple origins.
- Keep secrets in Supabase Function secrets/GitHub Actions secrets. Never commit credentials or print them in CI logs.

## Phase gates

1. **Horizontal scaling:** validate managed-service limits and safe concurrency with read-only load tests. Scale by keeping requests stateless and moving expensive work off request paths; do not create paid replicas or services without a reviewed cost estimate.
2. **Job queue:** use a durable Postgres-native queue (Supabase Queues/pgmq) in the same region as the database. Queue payloads contain identifiers and bounded metadata, not secrets or full records. Workers need visibility timeouts, bounded batches, retry limits, and a dead-letter/failed-job path.
3. **Statelessness:** ensure worker state is recoverable from Postgres/queue messages; no in-memory session or job ownership. Add restart/replay tests.
4. **Load balancing:** rely on existing managed delivery/routing. Add explicit routing only if a second healthy origin exists; test health checks, failover and sticky-session independence.
5. **Circuit breakers:** implement per-dependency closed/open/half-open state with bounded timeouts and fallback. Redis cache failure must never block public listing reads if Supabase fallback is healthy.
6. **Idempotency:** protect mutating endpoints at the database boundary with a unique idempotency key scoped to authenticated actor + operation. Persist outcome atomically; retries return the original outcome. Never infer a booking/payment success from a client-only key.

## Test policy

- Unit tests run on every pull request.
- Live load tests are manual and read-only by default. Start at 5–10 concurrent requests; increase gradually only after reviewing error rate, p95 latency, database load, and plan limits.
- Do not run destructive, write-heavy, or payment/booking stress tests against production.
- A phase is complete only when implementation, unit/integration tests, failure-path tests, and CI results are recorded.


## Implemented reliability controls (code staged in PR #166)

- **Queue:** the additive migration provisions a private PGMQ queue named `studenthubhelp_jobs`. The Brevo unsubscribe webhook enqueues bounded batches and keeps its existing synchronous database-update fallback if queueing is unavailable. The stateless `job-worker` claims up to 10 messages with a 60-second visibility timeout, deletes successful jobs, retries failures through visibility expiry, and archives after five failed reads. A 256-bit Vault-held secret protects the scheduled worker; its JWT verification is disabled only because the function performs this custom secret check on every request. pg_cron invokes it once per minute.
- **Idempotency:** Brevo events receive a SHA-256 event key stored in a private table with a 90-day retention cleanup. Duplicate webhook deliveries do not create duplicate queue work. Production Postgres also already has a partial unique index on `student_bookings(student_id, property_table, property_id)` for `pending`/`active` bookings, preventing duplicate live bookings for the same student and property.
- **Circuit breakers:** Redis calls have a 1.5-second timeout, open after three failures for 15 seconds, and permit one half-open probe. The Supabase source fallback has a 5-second timeout and opens after three failures for 10 seconds, preventing repeated retry storms when Postgres is unhealthy. Redis failures continue to use Supabase fallback. Breaker state is per Edge Function isolate, not a globally coordinated counter.
- **Statelessness:** Supabase client sessions are not persisted or auto-refreshed in the Edge Functions. Queue ownership and retries are stored in Postgres/PGMQ, not process memory.
- **Load balancing:** no custom load balancer is added because the website has one GitHub Pages origin and Supabase owns Edge Function routing. A custom balancer without a second healthy origin would add complexity without providing horizontal failover.

## Current infrastructure constraints observed during audit

- Supabase organization plan: Free. No paid compute, database replicas, or extra regions have been enabled.
- Upstash Redis is Free in `ap-south-1`; Supabase Postgres is in `ap-southeast-2`. Cross-region cache calls may add latency; moving or replicating Redis requires a cost/region review.
- Supabase performance advisors report five RLS init-plan warnings, two duplicate-index findings, and 51 multiple-permissive-policy findings. Existing RLS/admin policies were intentionally left unchanged; these are recorded for a separate controlled database optimization review.
