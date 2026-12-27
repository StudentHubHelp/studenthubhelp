import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../../", import.meta.url);
const read = path => readFile(new URL(path, root), "utf8");

test("Brevo webhook enqueues events and retains a synchronous compatibility fallback", async () => {
  const source = await read("supabase/functions/brevo-unsubscribe-webhook/index.ts");
  assert.match(source, /enqueue_brevo_unsubscribe_events/);
  assert.match(source, /status: 202/);
  assert.match(source, /synchronous fallback/);
  assert.match(source, /\.eq\("status", "subscribed"\)/);
});

test("queue migration is durable, service-role-only, scheduled, and has retry/DLQ support", async () => {
  const sql = await read("supabase/migrations/20261227053500_durable_brevo_unsubscribe_queue.sql");
  assert.match(sql, /create extension if not exists pgmq/i);
  assert.match(sql, /pgmq\.create\('studenthubhelp_jobs'\)/i);
  assert.match(sql, /grant execute on function public\.read_studenthubhelp_jobs[\s\S]*to service_role/i);
  assert.match(sql, /vault\.decrypted_secrets/);
  assert.match(sql, /cron\.schedule/);
  assert.match(sql, /pgmq\.archive/);
});

test("worker uses bounded PGMQ visibility and archives jobs after five failed attempts", async () => {
  const source = await read("supabase/functions/job-worker/index.ts");
  assert.match(source, /p_visibility_seconds: 60/);
  assert.match(source, /p_batch_size: 10/);
  assert.match(source, /raw\.read_ct >= 5/);
  assert.match(source, /archive_studenthubhelp_job/);
  assert.match(source, /persistSession: false/);
});
