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

const securityHeaders = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

function page(title: string, message: string, form = "") {
  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | StudentHubHelp</title>
<style>body{margin:0;background:#f4f7f5;color:#18352b;font:16px/1.6 Arial,sans-serif;display:grid;min-height:100vh;place-items:center}.card{background:#fff;max-width:480px;margin:24px;padding:36px;border-radius:18px;box-shadow:0 12px 36px #1232}h1{font-size:25px;margin:0 0 12px}p{color:#52635b}.brand{font-weight:700;color:#16734c;margin-bottom:22px}button{border:0;border-radius:9px;background:#16734c;color:white;font-weight:700;padding:13px 20px;font-size:16px;cursor:pointer}</style></head>
<body><main class="card"><div class="brand">StudentHubHelp</div><h1>${title}</h1><p>${message}</p>${form}</main></body></html>`, {
    status: 200,
    headers: securityHeaders,
  });
}

function errorPage(status: number, title: string, message: string) {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${title} | StudentHubHelp</title></head><body style="font:16px Arial,sans-serif;padding:40px;color:#18352b"><h1>${title}</h1><p>${message}</p></body></html>`, {
    status,
    headers: securityHeaders,
  });
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? "";

  if (!db) return errorPage(503, "Temporarily unavailable", "Please try again later.");
  if (!/^[0-9a-f]{64}$/.test(token)) {
    return errorPage(400, "Invalid unsubscribe link", "This unsubscribe link is invalid or incomplete.");
  }

  if (req.method === "GET") {
    const form = `<form method="post" action=""><input type="hidden" name="List-Unsubscribe" value="One-Click"><button type="submit">Unsubscribe</button></form>`;
    return page("Confirm email unsubscribe", "If you no longer want to receive StudentHubHelp updates, select the button below. Opening this page alone will not unsubscribe you.", form);
  }

  if (req.method !== "POST") {
    return errorPage(405, "Method not allowed", "Use the unsubscribe confirmation link.");
  }

  let raw = "";
  try {
    raw = await req.text();
  } catch {
    return errorPage(400, "Invalid request", "The unsubscribe request could not be read.");
  }
  if (new TextEncoder().encode(raw).byteLength > 2000) {
    return errorPage(413, "Invalid request", "The unsubscribe request is too large.");
  }

  const contentType = (req.headers.get("content-type") ?? "").toLowerCase();
  if (!contentType.includes("application/x-www-form-urlencoded")) {
    return errorPage(415, "Invalid request", "The unsubscribe request format is not supported.");
  }

  const form = new URLSearchParams(raw);
  if (form.get("List-Unsubscribe") !== "One-Click") {
    return errorPage(400, "Invalid request", "The one-click unsubscribe confirmation is missing.");
  }

  const { data, error } = await db.rpc("consume_email_unsubscribe_token", { p_token: token });
  if (error) {
    console.error("Unsubscribe processing failed:", error.message);
    return errorPage(503, "Temporarily unavailable", "We could not process your request. Please try again later.");
  }
  if (data !== true) {
    return errorPage(400, "Link expired or already used", "This unsubscribe link has expired, is invalid, or has already been used.");
  }

  return page("You are unsubscribed", "Your email address has been unsubscribed from StudentHubHelp marketing updates. You may continue to receive essential account or service messages.");
});
