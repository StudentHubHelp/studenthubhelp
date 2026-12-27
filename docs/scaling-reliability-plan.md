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
