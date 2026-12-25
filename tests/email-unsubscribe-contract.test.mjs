import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(here, "../supabase/functions/email-unsubscribe/index.ts"), "utf8");

test("unsubscribe endpoint is public but never mutates on GET", () => {
  assert.match(source, /if \(req\.method === "GET"\)/);
  assert.match(source, /Opening this page alone will not unsubscribe you/);
  const getBlock = source.split('if (req.method === "GET")')[1].split('if (req.method !== "POST")')[0];
  assert.doesNotMatch(getBlock, /\.rpc\(/);
});

test("one-click POST requires the RFC 8058 form body", () => {
  assert.match(source, /application\/x-www-form-urlencoded/);
  assert.match(source, /form\.get\("List-Unsubscribe"\) !== "One-Click"/);
  assert.match(source, /consume_email_unsubscribe_token/);
});

test("tokens are format-checked and responses are not cacheable", () => {
  assert.match(source, /\^\[0-9a-f\]\{64\}\$/);
  assert.match(source, /Cache-Control.*no-store/);
  assert.match(source, /Referrer-Policy.*no-referrer/);
  assert.match(source, /X-Robots-Tag.*noindex/);
});

test("endpoint does not expose service credentials to clients", () => {
  assert.match(source, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(source, /return new Response\([^)]*serviceKey/s);
});
