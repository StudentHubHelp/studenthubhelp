import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
const serviceKey = secretKeys
  ? JSON.parse(secretKeys)["default"]
  : Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

const db = serviceKey
  ? createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

type QueueMessage = {
  msg_id: number;
  read_ct: number;
  vt: string;
  enqueued_at: string;
  message: { type?: string; email?: string };
};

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
  if (req.method !== "POST") return json(405, { ok: false, error: "method_not_allowed" });
  if (!db) return json(503, { ok: false, error: "worker_not_configured" });

  const suppliedSecret = req.headers.get("x-worker-secret") ?? "";
  if (suppliedSecret.length < 32) return json(401, { ok: false, error: "unauthorized" });

  const { data: authorized, error: authError } = await db.rpc(
    "validate_studenthubhelp_worker_secret",
    { p_secret: suppliedSecret },
  );
  if (authError) {
    console.error("Queue worker authorization check failed:", authError.message);
    return json(503, { ok: false, error: "authorization_check_unavailable" });
  }
  if (authorized !== true) return json(401, { ok: false, error: "unauthorized" });

  const { data: messages, error: readError } = await db.rpc(
    "read_studenthubhelp_jobs",
    { p_visibility_seconds: 60, p_batch_size: 10 },
  );
  if (readError) {
    console.error("Queue read failed:", readError.message);
    return json(503, { ok: false, error: "queue_unavailable" });
  }

  const summary = { ok: true, received: messages?.length ?? 0, processed: 0, ignored: 0, retried: 0, deadLettered: 0 };
  for (const raw of (messages ?? []) as QueueMessage[]) {
    const msgId = Number(raw.msg_id);
    try {
      const job = raw.message ?? {};
      const email = typeof job.email === "string" ? job.email.trim().toLowerCase() : "";
      if (job.type !== "brevo_unsubscribe" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        const { error } = await db.rpc("delete_studenthubhelp_job", { p_msg_id: msgId });
        if (error) throw error;
        summary.ignored++;
        continue;
      }

      const { error: updateError } = await db
        .from("email_subscriptions")
        .update({
          status: "unsubscribed",
          unsubscribed_at: new Date().toISOString(),
          unsubscribe_token_hash: null,
          token_expires_at: null,
        })
        .eq("email", email)
        .eq("status", "subscribed");
      if (updateError) throw updateError;

      const { error: deleteError } = await db.rpc("delete_studenthubhelp_job", { p_msg_id: msgId });
      if (deleteError) throw deleteError;
      summary.processed++;
    } catch (error) {
      console.error("Queue job failed:", { msgId, attempt: raw.read_ct, error: String(error) });
      if (raw.read_ct >= 5) {
        const { error: archiveError } = await db.rpc("archive_studenthubhelp_job", { p_msg_id: msgId });
        if (archiveError) {
          console.error("Queue dead-letter archive failed:", { msgId, error: archiveError.message });
          summary.retried++;
        } else {
          summary.deadLettered++;
        }
      } else {
        // PGMQ visibility timeout makes the message available for a later retry.
        summary.retried++;
      }
    }
  }

  return json(200, summary);
});
