import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

const auth = await read("../../auth.html");
const student = await read("../../student-dashboard.html");
const owner = await read("../../owner-dashboard.html");
const edge = await read("../../supabase/functions/secure-property-image-upload/index.ts");
const migration = await read("../../supabase/migrations/20261227164416_student_owner_single_device_session_guard.sql");
const invokerMigration = await read("../../supabase/migrations/20261227164527_make_dashboard_session_validator_invoker.sql");

test("only Student and Owner login replaces other Auth sessions", () => {
  assert.match(auth, /currentRole==="student"\s*\|\|\s*currentRole==="owner"[\s\S]*?signOut\(\{scope:"others"\}\)/);
  assert.match(auth, /Single-device security could not be confirmed/);
  assert.match(auth, /setTimeout\(async\s*\(\)\s*=>\s*\{/);
  assert.doesNotMatch(auth, /if\(currentRole==="partner"\)\{[^}]*signOut\(\{scope:"others"\}\)/);
});

test("Student dashboard validates its Auth session before loading and while open", () => {
  assert.match(student, /rpc\("validate_dashboard_session"\)/);
  assert.match(student, /validateStudentDashboardSession\(true\)/);
  assert.match(student, /setInterval\(\(\)=>validateStudentDashboardSession\(false\),10000\)/);
  assert.match(student, /location\.replace\("auth\.html"\)/);
  assert.match(student, /signOut\(\{scope:"local"\}\)/);
});

test("Owner dashboard validates its Auth session before loading and while open", () => {
  assert.match(owner, /rpc\("validate_dashboard_session"\)/);
  assert.match(owner, /validateOwnerDashboardSession\(true\)/);
  assert.match(owner, /setInterval\(\(\)=>validateOwnerDashboardSession\(false\),10000\)/);
  assert.match(owner, /location\.replace\("auth\.html"\)/);
  assert.match(owner, /signOut\(\{scope:"local"\}\)/);
});

test("service-role Owner image upload rejects revoked Auth sessions", () => {
  assert.match(edge, /userClient\.rpc\([\s\S]*?validate_dashboard_session/);
  assert.match(edge, /sessionActive !== true/);
  assert.match(edge, /session_revoked/);
});

test("database guard uses auth.sessions and restrictive policies on every public RLS table", () => {
  assert.match(migration, /auth\.sessions/);
  assert.match(migration, /auth\.jwt\(\)\s*->>\s*'session_id'/);
  assert.match(migration, /as restrictive for all to authenticated/i);
  assert.match(migration, /sh_single_session_guard/);
  assert.match(migration, /claim-ownership-proofs/);
  assert.match(migration, /private\.is_current_student_owner_session\(\)/);
  assert.match(migration, /v_role not in \('student', 'owner'\)/);
  assert.match(migration, /private\.is_active_owner\(\)/);
});

test("dashboard session RPC is invoker-security and unavailable to anon", () => {
  assert.match(invokerMigration, /security invoker/i);
  assert.match(invokerMigration, /revoke all on function public\.validate_dashboard_session\(\) from public, anon/i);
  assert.match(invokerMigration, /grant execute on function public\.validate_dashboard_session\(\) to authenticated/i);
});
