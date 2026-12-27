import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { runLoadTest } from "./load-test.mjs";

test("load harness sends bounded concurrent GET requests and reports latency", async () => {
  let active = 0, peak = 0, received = 0;
  const server = createServer((_req, res) => {
    active++; peak = Math.max(peak, active); received++;
    setTimeout(() => { active--; res.writeHead(200, { "content-type": "text/plain" }); res.end("ok"); }, 8);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const { port } = server.address();
    const result = await runLoadTest({ url: "http://127.0.0.1:" + port + "/health?category=hostel", concurrency: 4, requests: 20, timeoutMs: 2000 });
    assert.equal(received, 20); assert.equal(result.failures, 0); assert.equal(result.requests, 20);
    assert.ok(peak > 1 && peak <= 4); assert.ok(result.latencyMs.p95 >= result.latencyMs.p50); assert.ok(result.requestsPerSecond > 0);
  } finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});

test("load harness rejects unsafe targets, excessive concurrency, and unbounded response limits", async () => {
  await assert.rejects(() => runLoadTest({ url: "http://example.com", requests: 1 }));
  await assert.rejects(() => runLoadTest({ url: "https://studenthubhelp.in", concurrency: 51, requests: 1 }));
  await assert.rejects(() => runLoadTest({ url: "https://studenthubhelp.in", maxResponseBytes: 100 * 1024 * 1024, requests: 1 }));
});

test("load harness forwards caller-supplied public Supabase headers and preserves query parameters", async () => {
  const calls = [];
  const result = await runLoadTest({
    url: "https://example.test/public?category=hostel&page=2&page_size=25",
    concurrency: 2,
    requests: 3,
    headers: { apikey: "public-key", Authorization: "Bearer public-key", Origin: "https://studenthubhelp.in" },
    fetchImpl: async (target, options) => {
      calls.push({ url: target.toString(), ...options });
      return new Response("ok", { status: 200 });
    },
  });
  assert.equal(result.failures, 0);
  assert.equal(calls.length, 3);
  for (const call of calls) {
    assert.equal(call.url, "https://example.test/public?category=hostel&page=2&page_size=25");
    assert.equal(call.method, "GET");
    assert.equal(call.headers.apikey, "public-key");
    assert.equal(call.headers.Authorization, "Bearer public-key");
    assert.equal(call.headers.Origin, "https://studenthubhelp.in");
    assert.equal(call.headers["cache-control"], "no-cache");
  }
});

test("oversized responses are cancelled and counted as one failure", async () => {
  const result = await runLoadTest({
    url: "https://example.test/public",
    requests: 1,
    concurrency: 1,
    maxResponseBytes: 1024,
    fetchImpl: async () => new Response(new Uint8Array(1025), { status: 200 }),
  });
  assert.equal(result.failures, 1);
  assert.equal(result.failureSamples[0].error, "response_too_large");
  assert.equal(result.bytesReceived, 0);
});

test("non-2xx responses count as one failed request", async () => {
  const result = await runLoadTest({
    url: "https://example.test/public",
    requests: 1,
    concurrency: 1,
    fetchImpl: async () => new Response("not found", { status: 404 }),
  });
  assert.equal(result.failures, 1);
  assert.equal(result.failureSamples[0].status, 404);
});
