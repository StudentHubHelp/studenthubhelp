import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../../supabase/migrations/20261227074500_harden_property_view_write_access.sql", import.meta.url),
  "utf8",
);
const owner = await readFile(new URL("../../owner-dashboard.html", import.meta.url), "utf8");

test("property view tracking migration removes public/client write access", () => {
  assert.match(migration, /drop policy if exists ["']public can record property view["']/i);
  assert.match(migration, /revoke all privileges on table public\.property_views from anon, authenticated/i);
  assert.match(migration, /grant select on table public\.property_views to authenticated/i);
  assert.doesNotMatch(migration, /grant\s+(?:insert|all)[\s\S]{0,100}property_views[\s\S]{0,80}(?:anon|authenticated)/i);
});

test("owner analytics remains read-only and scoped to owned properties", () => {
  const start = owner.indexOf("async function loadViews()");
  const end = owner.indexOf("/* =========================================================", start + 20);
  assert.ok(start >= 0 && end > start, "Owner loadViews function should exist");
  const source = owner.slice(start, end);
  assert.match(source, /\.from\(["']property_views["']\)/);
  assert.match(source, /\.select\(/);
  assert.doesNotMatch(source, /\.(?:insert|upsert|update|delete)\(/);
  assert.match(source, /properties\.some\(/);
});
