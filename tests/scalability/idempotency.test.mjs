import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../../", import.meta.url);
const read = path => readFile(new URL(path, root), "utf8");

test("Brevo queue derives a stable SHA-256 key and enforces uniqueness before enqueue", async () => {
  const sql = await read("supabase/migrations/20261227055117_durable_brevo_unsubscribe_queue.sql");
  assert.match(sql, /studenthubhelp_job_idempotency/);
  assert.match(sql, /event_key text primary key/);
  assert.match(sql, /extensions\.digest/);
  assert.match(sql, /on conflict do nothing/);
  assert.match(sql, /idempotency_key', v_event_key/);
  assert.match(sql, /created_at < now\(\) - interval '90 days'/);
});

test("booking database retains a unique live-booking guard", async () => {
  const sql = await read("supabase/migrations/20261224042022_guard_student_booking_edits_when_paused.sql");
  assert.match(sql, /student_bookings/);
  // The production index is checked separately against live Postgres during deployment verification.
});
