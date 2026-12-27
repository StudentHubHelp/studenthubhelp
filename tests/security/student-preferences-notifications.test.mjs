import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const student = await readFile(new URL("../../student-dashboard.html", import.meta.url), "utf8");
const migration = await readFile(
  new URL("../../supabase/migrations/20261227170000_student_preferences_notifications.sql", import.meta.url),
  "utf8",
);

test("student preferences persist by account with own-student RLS", () => {
  assert.match(migration, /create table public\.student_preferences/i);
  assert.match(migration, /primary key references auth\.users/i);
  assert.match(migration, /preferred_budget numeric\(12,2\)/i);
  assert.match(migration, /student_preferences_update_own/i);
  assert.match(migration, /user_id = \(select auth\.uid\(\)\)/i);
  assert.match(migration, /lower\(coalesce\(p\.role,''\)\) = 'student'/i);
  assert.match(student, /async function loadStudentPreferences/);
  assert.match(student, /async function saveStudentPreferences/);
  assert.match(student, /from\("student_preferences"\)\.upsert/);
  assert.doesNotMatch(student, /safeStorageGet\("shh_student_preferences"\)/);
});

test("notification inbox is persistent, read-state scoped, and client insert is disabled", () => {
  assert.match(migration, /create table public\.student_notifications/i);
  assert.match(migration, /grant select on table public\.student_notifications to authenticated/i);
  assert.match(migration, /grant update \(read_at\) on table public\.student_notifications to authenticated/i);
  assert.match(migration, /student_notifications_update_own/i);
  assert.match(migration, /revoke all privileges on table public\.student_notifications from anon, authenticated/i);
  assert.match(student, /async function renderNotifications/);
  assert.match(student, /async function markStudentNotificationRead/);
  assert.match(student, /async function markAllStudentNotificationsRead/);
  assert.match(student, /update\(\{read_at:new Date\(\)\.toISOString\(\)\}\)/);
});

test("trusted review and support events create deduplicated student notifications", () => {
  assert.match(migration, /security definer[\s\S]*set search_path = ''/i);
  assert.match(migration, /after insert or update of status on public\.reviews/i);
  assert.match(migration, /after insert or update of status on public\.property_reports/i);
  assert.match(migration, /on conflict \(user_id, source_table, source_id, event_key\) do nothing/i);
  assert.match(migration, /revoke all on function private\.notify_student_dashboard_event\(\) from public, anon, authenticated/i);
  assert.doesNotMatch(migration, /student_bookings/i);
});

test("student notifications update live, show unread state, and support mark-all-read", () => {
  assert.match(student, /notificationDot/);
  assert.match(student, /notificationSummary/);
  assert.match(student, /markAllNotificationsReadBtn/);
  assert.match(student, /table:"student_notifications"/);
  assert.match(student, /preferences_migrated/);
  assert.match(student, /function scheduleNotificationRefresh/);
  assert.match(student, /select\("id",\{count:"exact",head:true\}\)/);
  assert.ok(student.includes('"Notifications, "+unread+" unread"'));
});
