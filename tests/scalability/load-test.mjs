import { performance } from "node:perf_hooks";

const DEFAULTS = { concurrency: 10, requests: 100, timeoutMs: 10000, maxResponseBytes: 2 * 1024 * 1024 };

async function consumeBounded(response, maxBytes) {
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    await response.body?.cancel().catch(() => {});
    throw new Error("response_too_large");
  }
  if (!response.body) return 0;
  const reader = response.body.getReader();
  let received = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error("response_too_large");
      }
    }
  } finally {
    reader.releaseLock();
  }
  return received;
}

export async function runLoadTest({
  url,
  concurrency = DEFAULTS.concurrency,
  requests = DEFAULTS.requests,
  timeoutMs = DEFAULTS.timeoutMs,
  maxResponseBytes = DEFAULTS.maxResponseBytes,
  headers = {},
  fetchImpl = fetch,
}) {
  const target = new URL(url);
  if (target.protocol !== "https:" && target.hostname !== "127.0.0.1" && target.hostname !== "localhost") {
    throw new Error("Load-test target must use HTTPS (HTTP is allowed only for localhost tests).");
  }
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 50) throw new Error("concurrency must be 1..50");
  if (!Number.isInteger(requests) || requests < 1 || requests > 1000) throw new Error("requests must be 1..1000");
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 30000) throw new Error("timeoutMs must be 1000..30000");
  if (!Number.isInteger(maxResponseBytes) || maxResponseBytes < 1024 || maxResponseBytes > 10 * 1024 * 1024) {
    throw new Error("maxResponseBytes must be 1024..10485760");
  }
  if (!headers || typeof headers !== "object" || Array.isArray(headers) || Object.values(headers).some(value => typeof value !== "string")) {
    throw new Error("headers must be a string-valued object");
  }

  const latencies = [], failures = [];
  let next = 0, bytesReceived = 0;
  const started = performance.now();

  async function worker() {
    while (true) {
      const index = next++;
      if (index >= requests) return;
      const requestStart = performance.now(), controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let failure = null;
      try {
        const response = await fetchImpl(target, {
          method: "GET",
          headers: { ...headers, "cache-control": "no-cache", "x-load-test-request": String(index + 1) },
          signal: controller.signal,
        });
        if (!response.ok) failure = { request: index + 1, status: response.status };
        const size = await consumeBounded(response, maxResponseBytes);
        bytesReceived += size;
      } catch (error) {
        failure = {
          request: index + 1,
          error: error?.name === "AbortError" ? "timeout" : String(error?.message ?? error),
        };
      } finally {
        clearTimeout(timer);
        if (failure) failures.push(failure);
        latencies.push(performance.now() - requestStart);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, requests) }, worker));
  const elapsedMs = performance.now() - started;
  latencies.sort((a, b) => a - b);
  const percentile = p => latencies[Math.min(latencies.length - 1, Math.ceil(latencies.length * p) - 1)] ?? 0;

  return {
    target: target.origin + target.pathname,
    requests,
    concurrency: Math.min(concurrency, requests),
    failures: failures.length,
    errorRate: Number((failures.length / requests).toFixed(4)),
    durationMs: Math.round(elapsedMs),
    requestsPerSecond: Number((requests / (elapsedMs / 1000)).toFixed(2)),
    bytesReceived,
    maxResponseBytes,
    latencyMs: {
      p50: Math.round(percentile(0.5)),
      p95: Math.round(percentile(0.95)),
      p99: Math.round(percentile(0.99)),
      max: Math.round(latencies.at(-1) ?? 0),
    },
    failureSamples: failures.slice(0, 10),
  };
}

if (process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href) {
  const url = process.env.LOAD_TEST_URL;
  if (!url) {
    console.error("Set LOAD_TEST_URL to a read-only GET endpoint. No production load test runs by default.");
    process.exit(2);
  }
  let headers = {};
  try {
    headers = process.env.LOAD_TEST_HEADERS_JSON ? JSON.parse(process.env.LOAD_TEST_HEADERS_JSON) : {};
  } catch {
    console.error("LOAD_TEST_HEADERS_JSON must contain a valid JSON object.");
    process.exit(2);
  }
  const result = await runLoadTest({
    url,
    concurrency: Number(process.env.LOAD_TEST_CONCURRENCY ?? DEFAULTS.concurrency),
    requests: Number(process.env.LOAD_TEST_REQUESTS ?? DEFAULTS.requests),
    timeoutMs: Number(process.env.LOAD_TEST_TIMEOUT_MS ?? DEFAULTS.timeoutMs),
    maxResponseBytes: Number(process.env.LOAD_TEST_MAX_RESPONSE_BYTES ?? DEFAULTS.maxResponseBytes),
    headers,
  });
  console.log(JSON.stringify(result, null, 2));
  if (result.failures > 0) process.exitCode = 1;
}
