import { performance } from "node:perf_hooks";

const DEFAULTS = { concurrency: 10, requests: 100, timeoutMs: 10000 };

export async function runLoadTest({ url, concurrency = DEFAULTS.concurrency, requests = DEFAULTS.requests, timeoutMs = DEFAULTS.timeoutMs, headers = {}, fetchImpl = fetch }) {
  const target = new URL(url);
  if (target.protocol !== "https:" && target.hostname !== "127.0.0.1" && target.hostname !== "localhost") throw new Error("Load-test target must use HTTPS (HTTP is allowed only for localhost tests).");
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 50) throw new Error("concurrency must be 1..50");
  if (!Number.isInteger(requests) || requests < 1 || requests > 1000) throw new Error("requests must be 1..1000");
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 30000) throw new Error("timeoutMs must be 1000..30000");
  if (!headers || typeof headers !== "object" || Array.isArray(headers) || Object.values(headers).some(value => typeof value !== "string")) throw new Error("headers must be a string-valued object");
  const latencies = [], failures = [];
  let next = 0;
  const started = performance.now();
  async function worker() {
    while (true) {
      const index = next++;
      if (index >= requests) return;
      const requestStart = performance.now(), controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(target, { method: "GET", headers: { ...headers, "cache-control": "no-cache", "x-load-test-request": String(index + 1) }, signal: controller.signal });
        if (!response.ok) failures.push({ request: index + 1, status: response.status });
        await response.arrayBuffer();
      } catch (error) {
        failures.push({ request: index + 1, error: error?.name === "AbortError" ? "timeout" : String(error) });
      } finally { clearTimeout(timer); latencies.push(performance.now() - requestStart); }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, requests) }, worker));
  const elapsedMs = performance.now() - started;
  latencies.sort((a, b) => a - b);
  const percentile = p => latencies[Math.min(latencies.length - 1, Math.ceil(latencies.length * p) - 1)] ?? 0;
  return { target: target.origin + target.pathname, requests, concurrency: Math.min(concurrency, requests), failures: failures.length, errorRate: Number((failures.length / requests).toFixed(4)), durationMs: Math.round(elapsedMs), requestsPerSecond: Number((requests / (elapsedMs / 1000)).toFixed(2)), latencyMs: { p50: Math.round(percentile(0.5)), p95: Math.round(percentile(0.95)), p99: Math.round(percentile(0.99)), max: Math.round(latencies.at(-1) ?? 0) }, failureSamples: failures.slice(0, 10) };
}

if (process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href) {
  const url = process.env.LOAD_TEST_URL;
  if (!url) { console.error("Set LOAD_TEST_URL to a read-only GET endpoint. No production load test runs by default."); process.exit(2); }
  let headers = {};
  try {
    headers = process.env.LOAD_TEST_HEADERS_JSON ? JSON.parse(process.env.LOAD_TEST_HEADERS_JSON) : {};
  } catch {
    console.error("LOAD_TEST_HEADERS_JSON must contain a valid JSON object.");
    process.exit(2);
  }
  const result = await runLoadTest({ url, concurrency: Number(process.env.LOAD_TEST_CONCURRENCY ?? DEFAULTS.concurrency), requests: Number(process.env.LOAD_TEST_REQUESTS ?? DEFAULTS.requests), timeoutMs: Number(process.env.LOAD_TEST_TIMEOUT_MS ?? DEFAULTS.timeoutMs), headers });
  console.log(JSON.stringify(result, null, 2));
  if (result.failures > 0) process.exitCode = 1;
}
