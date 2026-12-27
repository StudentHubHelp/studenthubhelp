export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 16_000_000;
export const MAX_IMAGE_EDGE = 6_000;
export const MAX_OUTPUT_BYTES = 10 * 1024 * 1024;

const PROPERTY_TABLES = new Map([
  ["hostel", "hostels"], ["hostels", "hostels"],
  ["tiffin", "tiffins"], ["tiffins", "tiffins"],
  ["library", "libraries"], ["libraries", "libraries"],
  ["cafe", "cafes"], ["cafes", "cafes"],
  ["bookstore", "bookstores"], ["bookstores", "bookstores"],
]);

export function detectAllowedImageMime(bytes) {
  if (!(bytes instanceof Uint8Array)) return null;
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return "image/png";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return "image/webp";
  return null;
}

export function validateImageSignature(bytes, declaredMime = "") {
  const actualMime = detectAllowedImageMime(bytes);
  if (!actualMime) throw new Error("unsupported_image_type");
  if (declaredMime && declaredMime !== actualMime) throw new Error("image_mime_mismatch");
  return actualMime;
}

export function normalizePropertyTable(value) {
  return PROPERTY_TABLES.get(String(value ?? "").trim().toLowerCase()) ?? null;
}

export function buildImageObjectPath(userId, scope, table, propertyId, randomId) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(userId))) {
    throw new Error("invalid_user_id");
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(randomId))) {
    throw new Error("invalid_object_id");
  }
  if (scope === "listing") return `${userId}/listing/${randomId}.webp`;

  const safeTable = normalizePropertyTable(table);
  const safePropertyId = String(propertyId ?? "");
  if (!safeTable || !/^[A-Za-z0-9_-]{1,80}$/.test(safePropertyId)) {
    throw new Error("invalid_property_reference");
  }
  if (scope === "owner-gallery") return `${userId}/${safeTable}/${safePropertyId}/${randomId}.webp`;
  if (scope === "admin-media" || scope === "admin-property") {
    return `${userId}/admin/${safeTable}/${safePropertyId}/${randomId}.webp`;
  }
  throw new Error("invalid_upload_scope");
}
