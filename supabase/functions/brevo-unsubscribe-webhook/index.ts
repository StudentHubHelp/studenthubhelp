import { createClient } from "npm:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
const serviceKey = secretKeys
  ? JSON.parse(secretKeys)["default"]
  : Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const webhookSecret = Deno.env.get("BREVO_WEBHOOK_SECRET") ?? "";

const db = serviceKey
  ? createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return json(405, { ok: false, error: "method_not_allowed" });
  }

  if (!webhookSecret || !db) {
    return json(503, { ok: false, error: "webhook_not_configured" });
  }

  const suppliedSecret = req.headers.get("x-brevo-webhook-secret") ?? "";
  if (!constantTimeEqual(suppliedSecret, webhookSecret)) {
    return json(401, { ok: false, error: "unauthorized" });
  }

  const contentType = (req.headers.get("content-type") ?? "").toLowerCase();
  if (!contentType.includes("application/json")) {
    return json(415, { ok: false, error: "unsupported_media_type" });
  }

  let raw = "";
  try {
    raw = await req.text();
  } catch {
    return json(400, { ok: false, error: "invalid_body" });
  }
  if (new TextEncoder().encode(raw).byteLength > 64_000) {
    return json(413, { ok: false, error: "payload_too_large" });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return json(400, { ok: false, error: "invalid_json" });
  }

  const events = Array.isArray(parsed) ? parsed : [parsed];
  if (events.length > 100) {
    return json(413, { ok: false, error: "too_many_events" });
  }

  const { data: queued, error: queueError } = await db.rpc(
    "enqueue_brevo_unsubscribe_events",
    { p_events: events },
  );
  const queueSummary = Array.isArray(queued) ? queued[0] : queued;
  if (!queueError && queueSummary && Number.isInteger(queueSummary.enqueued)) {
    return json(202, {
      ok: true,
      queued: true,
      received: queueSummary.enqueued,
      ignored: queueSummary.ignored ?? 0,
    });
  }

  // Safe compatibility fallback while the queue migration is not deployed
  // or if queue enqueueing is temporarily unavailable.
  if (queueError) console.error("Brevo queue enqueue failed; using synchronous fallback:", queueError.message);
  let received = 0;
  let updated = 0;
  let ignored = 0;

  for (const item of events) {
    if (!item || typeof item !== "object") {
      ignored++;
      continue;
    }

    const event = item as Record<string, unknown>;
    const eventName = String(event.event ?? "").toLowerCase();
    const email = typeof event.email === "string"
      ? event.email.trim().toLowerCase()
      : "";

    if (eventName !== "unsubscribe" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      ignored++;
      continue;
    }

    received++;
    const { data, error } = await db
      .from("email_subscriptions")
      .update({
        status: "unsubscribed",
        unsubscribed_at: new Date().toISOString(),
        unsubscribe_token_hash: null,
        token_expires_at: null,
      })
      .eq("email", email)
      .eq("status", "subscribed")
      .select("id");

    if (error) {
      console.error("Brevo unsubscribe sync failed:", error.message);
      return json(500, { ok: false, error: "database_update_failed" });
    }
    updated += data?.length ?? 0;
  }

  return json(200, { ok: true, received, updated, ignored });
});
