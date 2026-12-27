export function activeRole(profile) {
  if (!profile || String(profile.status ?? "active").toLowerCase() !== "active") return null;
  const role = String(profile.role ?? "").toLowerCase();
  return role === "owner" || role === "admin" ? role : null;
}

export function authorizeUploadScope(scope, role) {
  if (!role) {
    return { allowed: false, status: 403, error: "active_owner_or_admin_required" };
  }
  if (scope === "owner-gallery") {
    return role === "owner"
      ? { allowed: true }
      : { allowed: false, status: 403, error: "owner_access_required" };
  }
  if (scope === "admin-media" || scope === "admin-property") {
    return role === "admin"
      ? { allowed: true }
      : { allowed: false, status: 403, error: "admin_access_required" };
  }
  if (scope === "listing") {
    return role === "owner" || role === "admin"
      ? { allowed: true }
      : { allowed: false, status: 403, error: "listing_upload_not_allowed" };
  }
  return { allowed: false, status: 400, error: "invalid_upload_scope" };
}
