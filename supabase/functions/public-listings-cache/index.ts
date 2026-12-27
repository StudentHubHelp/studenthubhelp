import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { CircuitBreaker } from "./circuit-breaker.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const REDIS_URL = (Deno.env.get("UPSTASH_REDIS_REST_URL") ?? "").replace(/\/+$/, "");
const REDIS_TOKEN = Deno.env.get("UPSTASH_REDIS_REST_TOKEN") ?? "";
const TTL_SECONDS = 120;
const PAGE_SIZE = 500;
const CACHE_KEY_PREFIX = "studenthubhelp:public-listings:v2";
const CATEGORIES: Record<string, string> = {
  hostel: "hostels",
  tiffin: "tiffins",
  library: "libraries",
  cafe: "cafes",
  bookstore: "bookstores",
};
const corsHeaders = {
  "Access-Control-Allow-Origin": "https://studenthubhelp.in",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Vary": "Origin",
};

const redisCircuitBreaker = new CircuitBreaker({ failureThreshold: 3, resetTimeoutMs: 15000 });
const supabaseCircuitBreaker = new CircuitBreaker({ failureThreshold: 3, resetTimeoutMs: 10000 });
const cacheVersionCircuitBreaker = new CircuitBreaker({ failureThreshold: 3, resetTimeoutMs: 10000 });

async function redisCommand(command: string[]) {
  if (!redisCircuitBreaker.canRequest()) {
    throw new Error("Redis circuit breaker is open; using Supabase fallback");
  }
  try {
    const response = await fetch(REDIS_URL, {
      method: "POST",
      headers: {
        Authorization: \`Bearer \${REDIS_TOKEN}\`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(1500),
    });
    if (!response.ok) throw new Error(\`Redis HTTP \${response.status}\`);
    const payload = await response.json();
    if (payload.error) throw new Error(String(payload.error));
    redisCircuitBreaker.recordSuccess();
    return payload.result;
  } catch (error) {
    redisCircuitBreaker.recordFailure();
    throw error;
  }
}

async function fetchPublicRows(table: string) {
  const rows: Record<string, unknown>[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const url = new URL(\`\${SUPABASE_URL}/rest/v1/\${table}\`);
    url.searchParams.set("select", "*");
    url.searchParams.set("status", "eq.active");
    url.searchParams.set("order", "created_at.desc,id.asc");
    if (!supabaseCircuitBreaker.canRequest()) {
      throw new Error("Supabase circuit breaker is open; retry after the cooldown");
    }
    let batch: Record<string, unknown>[];
    try {
      const response = await fetch(url, {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: \`Bearer \${SUPABASE_KEY}\`,
          Range: \`\${offset}-\${offset + PAGE_SIZE - 1}\`,
          "Range-Unit": "items",
        },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error(\`Supabase \${table} HTTP \${response.status}\`);
      const payload: unknown = await response.json();
      if (!Array.isArray(payload)) throw new Error(\`Unexpected \${table} response\`);
      batch = payload as Record<string, unknown>[];
      supabaseCircuitBreaker.recordSuccess();
    } catch (error) {
      supabaseCircuitBreaker.recordFailure();
      throw error;
    }
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
  }
  return rows;
}

async function fetchCacheVersions(): Promise<Record<string, number>> {
  if (!cacheVersionCircuitBreaker.canRequest()) {
    throw new Error("Cache version circuit breaker is open");
  }
  try {
    const response = await fetch(\`\${SUPABASE_URL}/rest/v1/rpc/get_public_listing_cache_versions\`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: \`Bearer \${SUPABASE_KEY}\`,
        "Content-Type": "application/json",
      },
      body: "{}",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error(\`Cache version RPC HTTP \${response.status}\`);
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("Unexpected cache version response");
    }
    const versions: Record<string, number> = {};
    for (const category of Object.keys(CATEGORIES)) {
      const version = Number((payload as Record<string, unknown>)[category]);
      if (!Number.isSafeInteger(version) || version < 1) {
        throw new Error(\`Missing cache version for \${category}\`);
      }
      versions[category] = version;
    }
    cacheVersionCircuitBreaker.recordSuccess();
    return versions;
  } catch (error) {
    cacheVersionCircuitBreaker.recordFailure();
    throw error;
  }
}

async function getCategoryRows(category: string, version: number | null) {
  const table = CATEGORIES[category];
  if (!table) throw new Error("Unsupported category");

  // Redis is an optional cache: missing credentials or an unavailable version RPC must never block fresh Supabase reads.
  if (!REDIS_URL || !REDIS_TOKEN || version === null) {
    return { rows: await fetchPublicRows(table), cache: "BYPASS" };
  }

  const key = \`\${CACHE_KEY_PREFIX}:\${category}:v\${version}\`;
  try {
    const cached = await redisCommand(["GET", key]);
    if (typeof cached === "string") {
      const rows = JSON.parse(cached);
      if (Array.isArray(rows)) return { rows, cache: "HIT" };
    }
  } catch (error) {
    console.error("Redis read failed; falling back to Supabase:", String(error));
  }

  const rows = await fetchPublicRows(table);
  try {
    await redisCommand(["SET", key, JSON.stringify(rows), "EX", String(TTL_SECONDS)]);
  } catch (error) {
    console.error("Redis write failed; returning fresh Supabase data:", String(error));
  }
  return { rows, cache: "MISS" };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return new Response(JSON.stringify({ error: "Public listings are not configured" }), {
      status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const origin = req.headers.get("origin");
  if (origin && origin !== "https://studenthubhelp.in") {
    return new Response(JSON.stringify({ error: "Origin not allowed" }), {
      status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const searchParams = new URL(req.url).searchParams;
  const requested = searchParams.get("category") ?? "all";
  const pageParam = searchParams.get("page");
  const pageSizeParam = searchParams.get("page_size");
  const paginated = pageParam !== null || pageSizeParam !== null;
  const page = pageParam === null ? 1 : Number(pageParam);
  const pageSize = pageSizeParam === null ? 100 : Number(pageSizeParam);
  if (paginated && (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 500)) {
    return new Response(JSON.stringify({ error: "Invalid pagination. Use page >= 1 and page_size between 1 and 500." }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  try {
    const keys = requested === "all" ? Object.keys(CATEGORIES) : [requested];
    if (keys.some((key) => !CATEGORIES[key])) {
      return new Response(JSON.stringify({ error: "Unsupported category" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    let cacheVersions: Record<string, number> | null = null;
    if (REDIS_URL && REDIS_TOKEN) {
      try {
        cacheVersions = await fetchCacheVersions();
      } catch (error) {
        console.error("Cache version lookup failed; bypassing Redis for fresh data:", String(error));
      }
    }
    const entries = await Promise.all(keys.map(async (key) => [
      key,
      await getCategoryRows(key, cacheVersions?.[key] ?? null),
    ] as const));
    const listings: Record<string, unknown[]> = {};
    const cache: Record<string, string> = {};
    const pagination: Record<string, { page: number; pageSize: number; total: number; totalPages: number; hasMore: boolean }> = {};
    for (const [key, value] of entries) {
      const total = value.rows.length;
      const start = (page - 1) * pageSize;
      listings[key] = paginated ? value.rows.slice(start, start + pageSize) : value.rows;
      cache[key] = value.cache;
      pagination[key] = {
        page: paginated ? page : 1,
        pageSize: paginated ? pageSize : total,
        total,
        totalPages: paginated ? Math.ceil(total / pageSize) : 1,
        hasMore: paginated ? start + pageSize < total : false,
      };
    }
    return new Response(JSON.stringify({
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      listings,
      cache,
      pagination,
      ttlSeconds: TTL_SECONDS,
    }), {
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=0, s-maxage=0, must-revalidate",
      },
    });
  } catch (error) {
    console.error("Public listing cache failed:", String(error));
    return new Response(JSON.stringify({ error: "Listings are temporarily unavailable" }), {
      status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
