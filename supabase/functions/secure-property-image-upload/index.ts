import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { Image } from "jsr:@matmen/imagescript@4.5.1";
import { readBoundedBody } from "./request-body.mjs";
import {
  buildImageObjectPath,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_EDGE,
  MAX_IMAGE_PIXELS,
  MAX_OUTPUT_BYTES,
  normalizePropertyTable,
  validateImageSignature,
} from "./image-guards.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
const SERVICE_ROLE_KEY = secretKeys
  ? JSON.parse(secretKeys)["default"]
  : Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const ALLOWED_ORIGINS = new Set([
  "https://studenthubhelp.in",
  "https://www.studenthubhelp.in",
]);

function headers(origin: string | null) {
  const allowedOrigin = origin && ALLOWED_ORIGINS.has(origin)
    ? origin
    : "https://studenthubhelp.in";
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow",
  };
}

function json(status: number, body: Record<string, unknown>, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers(origin), "Content-Type": "application/json; charset=utf-8" },
  });
}

function activeRole(profile: { role?: string | null; status?: string | null } | null) {
  if (!profile || String(profile.status ?? "active").toLowerCase() !== "active") return null;
  const role = String(profile.role ?? "").toLowerCase();
  return role === "owner" || role === "admin" ? role : null;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: headers(origin) });
  if (origin && !ALLOWED_ORIGINS.has(origin)) return json(403, { error: "origin_not_allowed" }, origin);
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" }, origin);
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SERVICE_ROLE_KEY) {
    return json(503, { error: "upload_service_not_configured" }, origin);
  }

  const authorization = req.headers.get("authorization") ?? "";
  if (!/^Bearer\s+\S+$/i.test(authorization)) return json(401, { error: "authentication_required" }, origin);

  const MAX_MULTIPART_BODY_BYTES = MAX_IMAGE_BYTES + 128 * 1024;
  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const contentLength = Number(contentLengthHeader);
    if (!Number.isSafeInteger(contentLength) || contentLength < 0) {
      return json(400, { error: "invalid_content_length" }, origin);
    }
    if (contentLength > MAX_MULTIPART_BODY_BYTES) {
      return json(413, { error: "image_too_large" }, origin);
    }
  }

  let requestBody: Uint8Array;
  try {
    requestBody = await readBoundedBody(req.body, MAX_MULTIPART_BODY_BYTES);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    return json(reason === "request_body_too_large" ? 413 : 400, {
      error: reason === "request_body_too_large" ? "image_too_large" : "invalid_request_body",
    }, origin);
  }

  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const serviceClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await userClient.auth.getUser();
  const user = userData?.user;
  if (userError || !user) return json(401, { error: "invalid_session" }, origin);

  let form: FormData;
  try {
    const boundedRequest = new Request(req.url, {
      method: "POST",
      headers: req.headers,
      body: requestBody,
    });
    form = await boundedRequest.formData();
  } catch {
    return json(400, { error: "invalid_multipart_form" }, origin);
  }
  const file = form.get("file");
  if (!(file instanceof File)) return json(400, { error: "image_file_required" }, origin);
  if (file.size < 1) return json(400, { error: "empty_image" }, origin);
  if (file.size > MAX_IMAGE_BYTES) return json(413, { error: "image_too_large" }, origin);

  const scope = String(form.get("scope") ?? "");
  const propertyTable = normalizePropertyTable(form.get("propertyTable"));
  const propertyId = String(form.get("propertyId") ?? "");
  if (scope !== "listing" && !propertyTable) {
    return json(400, { error: "invalid_property_table" }, origin);
  }
  if (scope !== "listing" && !/^[A-Za-z0-9_-]{1,80}$/.test(propertyId)) {
    return json(400, { error: "invalid_property_id" }, origin);
  }

  const { data: profile, error: profileError } = await serviceClient
    .from("profiles")
    .select("role,status")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) {
    console.error("Image upload profile lookup failed:", profileError.message);
    return json(503, { error: "authorization_unavailable" }, origin);
  }
  const role = activeRole(profile);
  if (!role) return json(403, { error: "active_owner_or_admin_required" }, origin);

  if (scope === "owner-gallery") {
    if (role !== "owner") return json(403, { error: "owner_access_required" }, origin);
    const { data: property, error: propertyError } = await serviceClient
      .from(propertyTable!)
      .select("id")
      .eq("id", propertyId)
      .eq("owner_id", user.id)
      .maybeSingle();
    if (propertyError) {
      console.error("Image upload ownership lookup failed:", propertyError.message);
      return json(503, { error: "authorization_unavailable" }, origin);
    }
    if (!property) return json(403, { error: "property_not_owned" }, origin);
  } else if (scope === "admin-media" || scope === "admin-property") {
    if (role !== "admin") return json(403, { error: "admin_access_required" }, origin);
  } else if (scope === "listing") {
    if (role !== "owner" && role !== "admin") return json(403, { error: "listing_upload_not_allowed" }, origin);
  } else {
    return json(400, { error: "invalid_upload_scope" }, origin);
  }

  let inputBytes: Uint8Array;
  try {
    inputBytes = new Uint8Array(await file.arrayBuffer());
    validateImageSignature(inputBytes, file.type);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    return json(415, { error: reason === "image_mime_mismatch" ? "image_mime_mismatch" : "unsupported_or_invalid_image" }, origin);
  }

  let image: Image;
  try {
    image = await Image.decode(inputBytes, { maxPixels: MAX_IMAGE_PIXELS, threads: 1 });
  } catch {
    return json(415, { error: "image_decode_failed" }, origin);
  }

  const originalWidth = image.width;
  const originalHeight = image.height;
  if (
    originalWidth < 1 || originalHeight < 1 ||
    originalWidth > MAX_IMAGE_EDGE || originalHeight > MAX_IMAGE_EDGE ||
    originalWidth * originalHeight > MAX_IMAGE_PIXELS
  ) return json(413, { error: "image_dimensions_too_large" }, origin);

  const scale = Math.min(1, 1800 / Math.max(originalWidth, originalHeight));
  if (scale < 1) {
    image.resize(
      Math.max(1, Math.round(originalWidth * scale)),
      Math.max(1, Math.round(originalHeight * scale)),
    );
  }

  let webp: Uint8Array;
  try {
    webp = await image.encodeWebP({ quality: 82, effort: 3, threads: 1 });
  } catch {
    return json(415, { error: "image_reencode_failed" }, origin);
  }
  if (!webp.length || webp.length > MAX_OUTPUT_BYTES) {
    return json(413, { error: "optimized_image_too_large" }, origin);
  }

  let path: string;
  try {
    path = buildImageObjectPath(user.id, scope, propertyTable, propertyId, crypto.randomUUID());
  } catch {
    return json(400, { error: "invalid_upload_path" }, origin);
  }

  const { error: uploadError } = await serviceClient.storage
    .from("property-images")
    .upload(path, webp, {
      upsert: false,
      contentType: "image/webp",
      cacheControl: "31536000",
    });
  if (uploadError) {
    console.error("Secure image storage upload failed:", uploadError.message);
    return json(502, { error: "image_storage_failed" }, origin);
  }

  const { data: publicData } = serviceClient.storage.from("property-images").getPublicUrl(path);
  if (!publicData?.publicUrl) {
    await serviceClient.storage.from("property-images").remove([path]);
    return json(502, { error: "image_url_unavailable" }, origin);
  }

  return json(200, {
    path,
    publicUrl: publicData.publicUrl,
    width: image.width,
    height: image.height,
    bytes: webp.byteLength,
    contentType: "image/webp",
  }, origin);
});
