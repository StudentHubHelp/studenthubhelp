import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../../supabase/functions/public-listings-cache/index.ts", import.meta.url), "utf8");

test("Redis dependency is protected by a bounded timeout and circuit breaker", () => {
  assert.match(source, /redisCircuitBreaker = new CircuitBreaker\(\{ failureThreshold: 3, resetTimeoutMs: 15000 \}\)/);
  assert.match(source, /AbortSignal\.timeout\(5000\)/);
  assert.match(source, /Redis circuit breaker is open/);
});

test("Supabase fallback is also protected from retry storms", () => {
  assert.match(source, /supabaseCircuitBreaker = new CircuitBreaker\(\{ failureThreshold: 3, resetTimeoutMs: 10000 \}\)/);
  assert.match(source, /AbortSignal\.timeout\(5000\)/);
  assert.match(source, /Supabase circuit breaker is open/);
});
