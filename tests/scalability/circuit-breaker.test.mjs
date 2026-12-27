import test from "node:test";
import assert from "node:assert/strict";
import { CircuitBreaker } from "../../supabase/functions/public-listings-cache/circuit-breaker.mjs";

test("circuit opens after threshold and admits one half-open probe", () => {
  let now = 1000;
  const breaker = new CircuitBreaker({ failureThreshold: 3, resetTimeoutMs: 5000, now: () => now });
  assert.equal(breaker.canRequest(), true);
  breaker.recordFailure(); breaker.recordFailure();
  assert.equal(breaker.snapshot().state, "closed");
  breaker.recordFailure();
  assert.equal(breaker.snapshot().state, "open");
  assert.equal(breaker.canRequest(), false);
  now += 5000;
  assert.equal(breaker.canRequest(), true);
  assert.equal(breaker.snapshot().state, "half-open");
  assert.equal(breaker.canRequest(), false);
  breaker.recordSuccess();
  assert.deepEqual(breaker.snapshot(), { state: "closed", failures: 0, probeInFlight: false });
});

test("failed half-open probe reopens circuit and waits for cooldown", () => {
  let now = 0;
  const breaker = new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 100, now: () => now });
  breaker.recordFailure();
  now = 100;
  assert.equal(breaker.canRequest(), true);
  breaker.recordFailure();
  assert.equal(breaker.snapshot().state, "open");
  assert.equal(breaker.canRequest(), false);
});
