(function () {
  "use strict";
  const MEDIA_BUCKET = "owner-profile-media";
  const DOC_BUCKET = "owner-verification-documents";
  const rootId = "ownerProfileRoot";
  let details = {};
  let documents = [];
  let pendingPhone = "";

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
  function val(value) { return esc(value || ""); }
  function initials(name) {
    return String(name || "Owner").trim().split(/\s+/).slice(0, 2)
      .map(function (part) { return part.charAt(0); }).join("").toUpperCase() || "O";
  }
  function toast(message, type) {
    if (typeof window.showToast === "function") window.showToast(message, type || "success");
    else if (typeof showToast === "function") showToast(message, type || "success");
  }
  function dateLabel(value) {
    if (!value) return "Not available";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Not available" :
      date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  }
  function statusClass(status) {
    return String(status || "").toLowerCase().replace(/[^a-z_]/g, "");
  }
  function field(name, label, value, type, hint, full) {
    const inputType = type || "text";
    const isTextarea = inputType === "textarea";
    const readOnly = name === "owner_code" || name === "email";
    const fieldId = "owner-profile-field-" + String(name).replace(/[^a-z0-9_-]/gi, "-");
    const control = isTextarea
      ? '<textarea id="' + esc(fieldId) + '" name="' + esc(name) + '" maxlength="1200">' + val(value) + '</textarea>'
      : '<input id="' + esc(fieldId) + '" name="' + esc(name) + '" type="' + esc(inputType) + '" value="' + val(value) + '"' +
        (inputType === "url" ? ' maxlength="300" placeholder="https://"' : "") +
        (inputType === "number" && name === "latitude" ? ' min="-90" max="90" step="any"' : "") +
        (inputType === "number" && name === "longitude" ? ' min="-180" max="180" step="any"' : "") +
        (inputType === "number" && name === "established_year" ? ' min="1800" max="2200" step="1"' : "") +
        (inputType === "email" ? ' maxlength="254"' : "") +
        (readOnly ? ' readonly aria-readonly="true"' : "") + '>';
    return '<div class="owner-profile-field' + (full ? ' full' : '') + '">' +
      '<label for="' + esc(fieldId) + '">' + esc(label) + '</label>' + control +
      (hint ? '<small class="owner-profile-hint">' + esc(hint) + '</small>' : '') + '</div>';
  }
  function selectField(name, label, value, options) {
    const fieldId = "owner-profile-field-" + String(name).replace(/[^a-z0-9_-]/gi, "-");
    return '<div class="owner-profile-field"><label for="' + esc(fieldId) + '">' + esc(label) + '</label><select id="' + esc(fieldId) + '" name="' + esc(name) + '">' +
      options.map(function (option) {
        return '<option value="' + esc(option[0]) + '"' + (value === option[0] ? " selected" : "") + '>' +
          esc(option[1]) + '</option>';
      }).join("") + '</select></div>';
  }
  function card(title, subtitle, body, wide) {
    return '<section class="owner-profile-card' + (wide ? ' wide' : '') + '">' +
      '<div class="owner-profile-card-head"><div><div class="owner-profile-card-title">' + esc(title) +
      '</div><div class="owner-profile-card-subtitle">' + esc(subtitle) + '</div></div></div>' + body + '</section>';
  }
  function saveButton(label) {
    return '<div class="owner-profile-actions"><button class="owner-profile-btn primary" type="submit">' +
      '<i class="fa-solid fa-floppy-disk"></i> ' + esc(label || "Save Changes") + '</button></div>';
  }
  async function signedUrl(bucket, path, seconds) {
    if (!path) return "";
    const result = await db.storage.from(bucket).createSignedUrl(path, seconds || 900);
    if (result.error) {
      console.warn("Owner profile signed URL unavailable:", result.error.message);
      return "";
    }
    return result.data && result.data.signedUrl || "";
  }
  async function load() {
    if (!window.db && typeof db === "undefined") return;
    if (!currentUser || !currentUser.id) return;
    const profileResult = await db.from("owner_profile_details").select("*")
      .eq("owner_id", currentUser.id).maybeSingle();
    if (profileResult.error) {
      console.error("Owner profile details load failed:", profileResult.error);
      toast("Unable to load extended profile details. Please refresh and try again.", "error");
      return;
    }
    details = profileResult.data || {};
    if (!profileResult.data) {
      const insertResult = await db.from("owner_profile_details")
        .upsert({ owner_id: currentUser.id }, { onConflict: "owner_id" });
      if (insertResult.error) {
        console.error("Owner profile initialization failed:", insertResult.error);
        toast("Unable to initialize your profile details.", "error");
        return;
      }
      const reload = await db.from("owner_profile_details").select("*")
        .eq("owner_id", currentUser.id).maybeSingle();
      details = reload.data || {};
    }
    const authResult = await db.auth.getUser();
    const authUser = authResult.data && authResult.data.user;
    if (authUser) {
      currentUser = authUser;
      if (authUser.email && authUser.email_confirmed_at &&
          currentProfile && currentProfile.email !== authUser.email) {
        const sync = await db.from("profiles").update({ email: authUser.email }).eq("id", currentUser.id);
        if (!sync.error) currentProfile.email = authUser.email;
      }
    }
    const docsResult = await db.from("owner_verification_documents")
      .select("id,document_type,storage_path,status,admin_note,submitted_at,reviewed_at")
      .eq("owner_id", currentUser.id).order("submitted_at", { ascending: false });
    documents = docsResult.error ? [] : (docsResult.data || []);
    await render();
  }

  async function render() {
    const root = document.getElementById(rootId);
    if (!root) return;
    const profile = currentProfile || {};
    const photoUrl = await signedUrl(MEDIA_BUCKET, details.profile_photo_path);
    const logoUrl = await signedUrl(MEDIA_BUCKET, details.business_logo_path);
    const emailVerified = !!(currentUser && currentUser.email_confirmed_at);
    const phoneVerified = !!(currentUser && currentUser.phone_confirmed_at &&
      currentUser.phone && currentUser.phone === profile.phone);
    const avatar = photoUrl
      ? '<img class="owner-profile-photo" src="' + esc(photoUrl) + '" alt="Owner profile photo">'
      : '<div class="owner-profile-photo" style="display:grid;place-items:center;font-weight:800;color:#17613f;font-size:22px">' +
        esc(initials(profile.full_name)) + '</div>';
    const logo = logoUrl
      ? '<img src="' + esc(logoUrl) + '" alt="Business logo">'
      : '<div style="width:54px;height:54px;border-radius:12px;background:#e9f0eb;display:grid;place-items:center;color:#55705e"><i class="fa-solid fa-building"></i></div>';
    const ownerCode = profile.owner_code || "Assigning…";

    let personal = '<div class="owner-profile-grid">' +
      field("full_name", "Full Name", profile.full_name || "", "text", "Your personal name shown on your owner account.") +
      field("owner_code", "Permanent Owner ID", ownerCode, "text", "System-generated and cannot be edited.") +
      field("date_of_birth", "Date of Birth", details.date_of_birth || "", "date", "Optional.") +
      selectField("gender", "Gender", details.gender || "", [["", "Prefer not to say"], ["female", "Female"], ["male", "Male"], ["non_binary", "Non-binary"], ["other", "Other"]]) +
      field("bio", "About Me", details.bio || "", "textarea", "A short introduction about you.", true) +
      '</div><div class="owner-profile-divider"></div>' +
      '<div class="owner-profile-upload">' + avatar +
      '<div class="owner-profile-upload-copy"><strong>Profile Photo</strong><small>JPG, PNG or WebP · Maximum 5 MB · Private to your account</small></div>' +
      '<div class="owner-profile-inline"><label class="owner-profile-btn" for="ownerProfilePhotoInput">Upload Photo</label>' +
      '<button class="owner-profile-btn" type="button" data-action="remove-image" data-kind="profile"' + (details.profile_photo_path ? "" : " disabled") + '>Remove</button></div>' +
      '<input id="ownerProfilePhotoInput" data-upload-kind="profile" type="file" accept="image/jpeg,image/png,image/webp" hidden></div>' +
      saveButton("Save Personal Information");

    let business = '<div class="owner-profile-grid">' +
      field("business_name", "Business Name", details.business_name || profile.property || "") +
      selectField("business_type", "Business Type", details.business_type || "", [["", "Select business type"], ["individual", "Individual"], ["partnership", "Partnership"], ["company", "Company"], ["other", "Other"]]) +
      field("business_categories", "Business Categories", (details.business_categories || []).join(", "), "text", "Example: Hostel, PG, Tiffin, Cafe, Library.") +
      field("established_year", "Year Established", details.established_year || "", "number", "Optional.") +
      field("website", "Website", details.website || "", "url") +
      field("business_description", "Business Description", details.business_description || "", "textarea", "Describe your business and services.", true) +
      '</div><div class="owner-profile-divider"></div>' +
      '<div class="owner-profile-upload">' + logo +
      '<div class="owner-profile-upload-copy"><strong>Business Logo</strong><small>Separate from your personal profile photo · JPG, PNG or WebP · Maximum 5 MB</small></div>' +
      '<div class="owner-profile-inline"><label class="owner-profile-btn" for="ownerBusinessLogoInput">Upload Logo</label>' +
      '<button class="owner-profile-btn" type="button" data-action="remove-image" data-kind="business"' + (details.business_logo_path ? "" : " disabled") + '>Remove</button></div>' +
      '<input id="ownerBusinessLogoInput" data-upload-kind="business" type="file" accept="image/jpeg,image/png,image/webp" hidden></div>' +
      saveButton("Save Business Information");

    let contact = '<div class="owner-profile-grid">' +
      field("primary_phone", "Primary Mobile Number", profile.phone || "", "tel", "Changing this number requires OTP verification.") +
      field("email", "Registered Email", profile.email || currentUser.email || "", "email", "Email is managed through secure authentication and cannot be edited here.") +
      field("alternate_phone", "Alternate Mobile", details.alternate_phone || "", "tel") +
      field("alternate_email", "Alternate Email", details.alternate_email || "", "email") +
      field("whatsapp_number", "WhatsApp Number", details.whatsapp_number || "", "tel") +
      selectField("preferred_contact_method", "Preferred Contact Method", details.preferred_contact_method || "phone", [["phone", "Phone"], ["email", "Email"], ["whatsapp", "WhatsApp"]]) +
      '</div><div class="owner-profile-meta"><span class="owner-profile-status ' + (emailVerified ? "approved" : "pending") + '">Email ' + (emailVerified ? "Verified" : "Not Verified") + '</span>' +
      '<span class="owner-profile-status ' + (phoneVerified ? "approved" : "pending") + '">Phone ' + (phoneVerified ? "Verified" : "Not Verified") + '</span></div>' +
      '<div class="owner-profile-actions"><button class="owner-profile-btn" type="button" data-action="send-phone-otp">Send Phone OTP</button></div>' +
      '<div id="ownerPhoneOtpPanel" class="owner-profile-inline" hidden style="margin-top:10px">' +
      '<input id="ownerPhoneOtp" aria-label="Phone verification code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="Enter verification code">' +
      '<button class="owner-profile-btn primary" type="button" data-action="verify-phone-otp">Verify Number</button></div>' +
      saveButton("Save Contact Preferences");

    const address = '<div class="owner-profile-grid">' +
      field("address_line1", "Address Line 1", details.address_line1 || profile.address || "") +
      field("address_line2", "Address Line 2", details.address_line2 || "") +
      field("city", "City", details.city || "") +
      field("state", "State", details.state || "") +
      field("pincode", "PIN Code", details.pincode || "", "text") +
      field("country", "Country", details.country || "India") +
      field("latitude", "Latitude", details.latitude == null ? "" : details.latitude, "number", "Optional map coordinate (−90 to 90).") +
      field("longitude", "Longitude", details.longitude == null ? "" : details.longitude, "number", "Optional map coordinate (−180 to 180).") +
      '</div>' + saveButton("Save Address");

    const docsHtml = documents.length ? (await Promise.all(documents.map(async function (doc) {
      const url = await signedUrl(DOC_BUCKET, doc.storage_path, 600);
      return '<div class="owner-profile-doc"><div><strong>' + esc(String(doc.document_type || "other").replace(/_/g, " ")) +
        '</strong><small>Submitted ' + esc(dateLabel(doc.submitted_at)) +
        (doc.admin_note ? '<br>' + esc(doc.admin_note) : '') +
        (url ? '<br><a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">View document</a>' : '') +
        '</small></div>' +
        '<span class="owner-profile-status ' + statusClass(doc.status) + '">' + esc(doc.status || "pending") + '</span></div>';
    }))).join("") : '<div class="owner-profile-empty">No verification documents submitted yet. Upload the applicable document when you are ready.</div>';

    const verification = '<form id="ownerVerificationUploadForm" class="owner-profile-grid" style="margin-bottom:16px">' +
      selectField("document_type", "Document Type", "identity", [["identity", "Identity Proof"], ["address", "Address Proof"], ["business_registration", "Business Registration"], ["other", "Other Supporting Document"]]) +
      '<div class="owner-profile-field"><label for="ownerVerificationFile">Choose Document</label><input id="ownerVerificationFile" name="verification_file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required><small class="owner-profile-hint">PDF, JPG, PNG or WebP · Maximum 10 MB · Stored privately</small></div>' +
      '<div class="owner-profile-field" style="align-self:end"><button class="owner-profile-btn primary" type="submit">Upload for Verification</button></div></form>' +
      '<div class="owner-profile-divider"></div><h4 style="margin:0 0 10px">Submitted Documents</h4>' + docsHtml;

    const created = dateLabel(profile.created_at || currentUser.created_at);
    const lastLogin = dateLabel(currentUser.last_sign_in_at);
    const security = '<div class="owner-profile-grid">' +
      '<div class="owner-profile-field"><label>Account Created</label><input readonly value="' + esc(created) + '"></div>' +
      '<div class="owner-profile-field"><label>Last Login</label><input readonly value="' + esc(lastLogin) + '"></div>' +
      '<div class="owner-profile-field"><label>Account Status</label><input readonly value="' + esc(profile.status || "active") + '"></div>' +
      '<div class="owner-profile-field"><label>Account Role</label><input readonly value="Property Owner"></div></div>' +
      '<div class="owner-profile-divider"></div><div class="owner-profile-security-note">Your account uses StudentHubHelp secure sign-in and a single active Student/Owner dashboard session. Owner ID, account role, account status and verification decisions cannot be changed from this form.</div>' +
      '<form id="ownerPasswordForm" class="owner-profile-grid" style="margin-top:14px">' +
      field("new_password", "New Password", "", "password", "Use at least 8 characters.") +
      field("confirm_password", "Confirm New Password", "", "password") +
      '<div class="owner-profile-field full"><button class="owner-profile-btn primary" type="submit">Update Password</button></div></form>' +
      '<form id="ownerEmailChangeForm" class="owner-profile-grid" style="margin-top:12px">' +
      field("new_email", "Change Registered Email", "", "email", "A confirmation link will be sent to the new email address.") +
      '<div class="owner-profile-field" style="align-self:end"><button class="owner-profile-btn" type="submit">Request Email Change</button></div></form>' +
      '<div class="owner-profile-actions"><button class="owner-profile-btn" type="button" data-action="logout">Sign Out</button></div>';

    const props = Array.isArray(properties) ? properties : [];
    const propsHtml = props.length ? props.map(function (property) {
      const name = property.name || property.title || property.service_name || "Property";
      const category = property.table || "listing";
      const location = [property.area, property.city].filter(Boolean).join(", ");
      const image = property.image_url || property.image || property.logo_url || "logo.png";
      const approved = property.is_approved === true || property.verified === true;
      return '<article class="owner-profile-property"><img src="' + esc(image) + '" alt="" loading="lazy">' +
        '<div class="owner-profile-property-main"><strong>' + esc(name) + '</strong>' +
        '<small>' + esc(category.replace(/s$/, "").replace(/_/g, " ")) + (location ? " · " + esc(location) : "") + '</small>' +
        '<div style="margin-top:7px"><span class="owner-profile-status ' + (approved ? "approved" : "pending") + '">' +
        (approved ? "Approved" : property.is_approved === false ? "Pending approval" : "Details recorded") + '</span></div>' +
        '</div></article>';
    }).join("") : '<div class="owner-profile-empty">No linked properties found. Properties submitted or claimed under this owner account will appear here.</div>';
    const propertySection = '<div class="owner-profile-meta" style="margin:0 0 13px"><strong>' + props.length +
      '</strong> linked properties</div><div class="owner-profile-property-list">' + propsHtml + '</div>' +
      '<div class="owner-profile-actions"><button class="owner-profile-btn" type="button" data-action="view-properties">Go to My Properties</button></div>';

    root.innerHTML =
      '<div class="owner-profile-root">' +
      '<div class="owner-profile-hero"><div class="owner-profile-identity">' + avatar +
      '<div><div class="owner-profile-title">' + esc(profile.full_name || "Owner") + '</div>' +
      '<div class="owner-profile-meta"><strong>' + esc(ownerCode) + '</strong><span>·</span><span>Property Owner</span>' +
      '<span class="owner-profile-badge">' + esc(profile.status || "Active") + '</span></div></div></div>' +
      '<div class="owner-profile-meta"><span>Member since ' + esc(created) + '</span></div></div>' +
      '<div class="owner-profile-sections">' +
      card("01 · Personal Information", "Your identity and personal profile photo.", '<form data-owner-profile-form="personal">' + personal + '</form>') +
      card("02 · Business Information", "Business identity, branding and organization details.", '<form data-owner-profile-form="business">' + business + '</form>') +
      card("03 · Contact Information", "Verified contact details and communication preferences.", '<form data-owner-profile-form="contact">' + contact + '</form>') +
      card("04 · Address & Location", "Your registered owner contact address.", '<form data-owner-profile-form="address">' + address + '</form>') +
      card("05 · Verification & Documents", "Submit identity and business documents for review.", verification) +
      card("06 · Security & Account", "Protect your account and manage secure sign-in.", security) +
      card("07 · My Properties", "Properties linked to this owner account.", propertySection, true) +
      '</div></div>';
  }

  async function saveForm(form) {
    const section = form.getAttribute("data-owner-profile-form");
    const data = Object.fromEntries(new FormData(form).entries());
    const detailPayload = { owner_id: currentUser.id };
    let profilePayload = null;

    if (section === "personal") {
      profilePayload = { full_name: String(data.full_name || "").trim().slice(0, 120) };
      detailPayload.date_of_birth = data.date_of_birth || null;
      detailPayload.gender = data.gender || null;
      detailPayload.bio = String(data.bio || "").trim().slice(0, 1200);
    } else if (section === "business") {
      detailPayload.business_name = String(data.business_name || "").trim().slice(0, 180);
      detailPayload.business_type = data.business_type || null;
      detailPayload.business_categories = String(data.business_categories || "")
        .split(",").map(function (item) { return item.trim().slice(0, 60); }).filter(Boolean).slice(0, 12);
      detailPayload.business_description = String(data.business_description || "").trim().slice(0, 1500);
      detailPayload.established_year = data.established_year ? Number(data.established_year) : null;
      detailPayload.website = String(data.website || "").trim().slice(0, 300) || null;
      profilePayload = { property: detailPayload.business_name || null };
      if (detailPayload.website && !/^https?:\/\//i.test(detailPayload.website)) {
        toast("Website must start with http:// or https://.", "error"); return;
      }
    } else if (section === "contact") {
      detailPayload.alternate_phone = String(data.alternate_phone || "").trim().slice(0, 30);
      detailPayload.alternate_email = String(data.alternate_email || "").trim().slice(0, 254).toLowerCase();
      detailPayload.whatsapp_number = String(data.whatsapp_number || "").trim().slice(0, 30);
      detailPayload.preferred_contact_method = data.preferred_contact_method || "phone";
    } else if (section === "address") {
      ["address_line1","address_line2","city","state","pincode","country"].forEach(function (key) {
        detailPayload[key] = String(data[key] || "").trim().slice(0, 180);
      });
      detailPayload.latitude = data.latitude === "" ? null : Number(data.latitude);
      detailPayload.longitude = data.longitude === "" ? null : Number(data.longitude);
      if (detailPayload.latitude !== null && (!Number.isFinite(detailPayload.latitude) || detailPayload.latitude < -90 || detailPayload.latitude > 90)) {
        toast("Latitude must be between -90 and 90.", "error"); return;
      }
      if (detailPayload.longitude !== null && (!Number.isFinite(detailPayload.longitude) || detailPayload.longitude < -180 || detailPayload.longitude > 180)) {
        toast("Longitude must be between -180 and 180.", "error"); return;
      }
      profilePayload = {
        address: [detailPayload.address_line1, detailPayload.address_line2, detailPayload.city,
          detailPayload.state, detailPayload.pincode, detailPayload.country].filter(Boolean).join(", ").slice(0, 600)
      };
    } else {
      return;
    }

    const detailSave = await db.from("owner_profile_details").upsert(detailPayload, { onConflict: "owner_id" });
    if (detailSave.error) {
      console.error("Owner profile save failed:", detailSave.error);
      toast(detailSave.error.message || "Unable to save profile details.", "error"); return;
    }
    if (profilePayload) {
      const profileSave = await db.from("profiles").update(profilePayload).eq("id", currentUser.id).select("id").maybeSingle();
      if (profileSave.error || !profileSave.data) {
        console.error("Owner profile identity update failed:", profileSave.error);
        toast(profileSave.error && profileSave.error.message || "Profile could not be updated.", "error"); return;
      }
    }
    toast("Profile section saved successfully.");
    if (typeof loadProfile === "function") await loadProfile();
    else await load();
  }

  async function uploadImage(kind, file) {
    if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type) || file.size > 5 * 1024 * 1024) {
      toast("Choose a JPG, PNG or WebP image up to 5 MB.", "error"); return;
    }
    const ext = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
    const path = currentUser.id + "/" + kind + "/" + crypto.randomUUID() + "." + ext;
    const upload = await db.storage.from(MEDIA_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (upload.error) { toast(upload.error.message || "Image upload failed.", "error"); return; }
    const column = kind === "profile" ? "profile_photo_path" : "business_logo_path";
    const oldPath = details[column];
    const update = await db.from("owner_profile_details").upsert({
      owner_id: currentUser.id, [column]: path
    }, { onConflict: "owner_id" });
    if (update.error) {
      await db.storage.from(MEDIA_BUCKET).remove([path]);
      toast(update.error.message || "Could not save the image.", "error"); return;
    }
    if (oldPath) await db.storage.from(MEDIA_BUCKET).remove([oldPath]);
    toast(kind === "profile" ? "Profile photo updated." : "Business logo updated.");
    await load();
  }

  async function removeImage(kind) {
    const column = kind === "profile" ? "profile_photo_path" : "business_logo_path";
    const oldPath = details[column];
    if (!oldPath) return;
    const update = await db.from("owner_profile_details").upsert({
      owner_id: currentUser.id, [column]: null
    }, { onConflict: "owner_id" });
    if (update.error) { toast(update.error.message || "Could not remove image.", "error"); return; }
    await db.storage.from(MEDIA_BUCKET).remove([oldPath]);
    toast(kind === "profile" ? "Profile photo removed." : "Business logo removed.");
    await load();
  }

  async function uploadDocument(form) {
    const data = new FormData(form);
    const file = data.get("verification_file");
    const type = String(data.get("document_type") || "other");
    const allowed = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
    if (!(file instanceof File) || !file.size || !allowed.includes(file.type) || file.size > 10 * 1024 * 1024) {
      toast("Choose a PDF, JPG, PNG or WebP file up to 10 MB.", "error"); return;
    }
    const ext = file.type === "application/pdf" ? "pdf" :
      file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
    const path = currentUser.id + "/documents/" + crypto.randomUUID() + "." + ext;
    const upload = await db.storage.from(DOC_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (upload.error) { toast(upload.error.message || "Document upload failed.", "error"); return; }
    const insert = await db.from("owner_verification_documents").insert({
      owner_id: currentUser.id, document_type: type, storage_path: path
    });
    if (insert.error) {
      await db.storage.from(DOC_BUCKET).remove([path]);
      toast(insert.error.message || "Document record could not be saved.", "error"); return;
    }
    toast("Verification document submitted for review.");
    await load();
  }

  async function sendPhoneOtp() {
    const input = document.querySelector('[data-owner-profile-form="contact"] [name="primary_phone"]');
    const phone = String(input && input.value || "").trim();
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      toast("Enter a valid international phone number, including country code (example: +91…).", "error"); return;
    }
    if (phone === String((currentProfile && currentProfile.phone) || "")) {
      toast("This is already your verified login phone number."); return;
    }
    const result = await db.auth.updateUser({ phone: phone });
    if (result.error) { toast(result.error.message || "Unable to send phone OTP.", "error"); return; }
    pendingPhone = phone;
    const panel = document.getElementById("ownerPhoneOtpPanel");
    if (panel) panel.hidden = false;
    toast("Verification code sent. Enter the code to confirm your new phone number.");
  }

  async function verifyPhoneOtp() {
    const token = String(document.getElementById("ownerPhoneOtp")?.value || "").trim();
    if (!pendingPhone || !token) { toast("Enter the verification code first.", "error"); return; }
    const result = await db.auth.verifyOtp({ phone: pendingPhone, token: token, type: "phone_change" });
    if (result.error) { toast(result.error.message || "Phone verification failed.", "error"); return; }
    currentUser = result.data.user || currentUser;
    const update = await db.from("profiles").update({ phone: pendingPhone }).eq("id", currentUser.id);
    if (update.error) { toast(update.error.message || "Phone verified but profile sync failed. Contact support.", "error"); return; }
    pendingPhone = "";
    toast("Phone number verified and updated.");
    if (typeof loadProfile === "function") await loadProfile();
    else await load();
  }

  async function submitPassword(form) {
    const data = new FormData(form);
    const password = String(data.get("new_password") || "");
    const confirm = String(data.get("confirm_password") || "");
    if (password.length < 8) { toast("Password must contain at least 8 characters.", "error"); return; }
    if (password !== confirm) { toast("Password confirmation does not match.", "error"); return; }
    const result = await db.auth.updateUser({ password: password });
    if (result.error) { toast(result.error.message || "Password update failed.", "error"); return; }
    form.reset();
    toast("Password updated successfully.");
  }

  async function submitEmailChange(form) {
    const email = String(new FormData(form).get("new_email") || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast("Enter a valid email address.", "error"); return; }
    if (email === String(currentUser.email || "").toLowerCase()) { toast("This is already your registered email.", "error"); return; }
    const result = await db.auth.updateUser({ email: email });
    if (result.error) { toast(result.error.message || "Email change request failed.", "error"); return; }
    form.reset();
    toast("Confirmation link sent. Your email changes only after verification.");
  }

  async function onSubmit(event) {
    const form = event.target;
    if (form.matches("[data-owner-profile-form]")) {
      event.preventDefault();
      await saveForm(form);
    } else if (form.id === "ownerVerificationUploadForm") {
      event.preventDefault();
      await uploadDocument(form);
    } else if (form.id === "ownerPasswordForm") {
      event.preventDefault();
      await submitPassword(form);
    } else if (form.id === "ownerEmailChangeForm") {
      event.preventDefault();
      await submitEmailChange(form);
    }
  }

  async function onClick(event) {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const action = button.getAttribute("data-action");
    if (action === "send-phone-otp") await sendPhoneOtp();
    if (action === "remove-image") await removeImage(button.getAttribute("data-kind"));
    if (action === "verify-phone-otp") await verifyPhoneOtp();
    if (action === "logout") {
      const logout = document.getElementById("logoutBtn");
      if (logout) logout.click();
    }
    if (action === "view-properties" && typeof showSection === "function") showSection("properties");
  }

  function onChange(event) {
    const input = event.target;
    const kind = input && input.getAttribute("data-upload-kind");
    if (!kind || !input.files || !input.files[0]) return;
    uploadImage(kind, input.files[0]).catch(function (error) {
      console.error("Owner profile image upload error:", error);
      toast("Image upload failed. Please try again.", "error");
    });
  }

  document.addEventListener("submit", onSubmit);
  document.addEventListener("click", onClick);
  document.addEventListener("change", onChange);

  window.OwnerProfile = { load: load, refresh: load };
})();