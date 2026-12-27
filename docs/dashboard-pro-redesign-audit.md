# StudentHubHelp Dashboard Pro Redesign — Phase 1 Audit

Audit date: 2026-12-27  
Target design: Design 3 — Dashboard Pro (Modern SaaS)  
Scope: `student-dashboard.html` and `owner-dashboard.html` only, plus their direct dashboard dependencies.  
Out of scope: homepage, Admin Dashboard, public property pages, unrelated SEO pages, and all Supabase schema/policy changes.

## Baseline source files

| File | Current size | Current blob SHA |
|---|---:|---|
| `student-dashboard.html` | 99,619 bytes | `7ed08287255aa6af45132b0cf7031493e1ee6f74` |
| `owner-dashboard.html` | 169,614 bytes | `ad66f7c8d1fe415ac2d93b03665d3e591a2324a7` |
| `mobile.css` | 37,560 bytes | `20fece2d06bd1e49eebcdfcba74507a0e2b616ef` |
| `performance.js` | 8,162 bytes | `378ed2b33039c4dd3ba4cf3a5791b657cbcc8b72` |
| `js/booking-control.js` | 1,776 bytes | `2278ff1bc498cd7cd8d8f4d9b3ab812c06c5b517` |
| `css/booking-pause.css` | 3,889 bytes | `155981e58218b0d4c679f43e8641171366ae55d4` |

Both dashboard pages are monolithic HTML files with embedded CSS and JavaScript. Both load root `mobile.css`; Student also loads Tailwind CDN, Supabase JS, Font Awesome, `performance.js`, booking-pause CSS/JS and chatbot script. Owner loads Supabase JS, Font Awesome, root `mobile.css`, booking-pause CSS/JS and chatbot script. Dashboard redesign must scope styles to dashboard roots and avoid global stylesheet changes that could affect the homepage or public pages.

## Student Dashboard — current screen inventory

Current section IDs:
- `section-overview`
- `section-explore`
- `section-saved`
- `section-compare`
- `section-profile`
- `section-bookings`
- `section-reviews`
- `section-notifications`
- `section-support`

Current navigation also includes a mobile bottom navigation for Home, Explore, Saved, Bookings and Profile.

Existing functions/features observed:
- Overview search, service-category shortcuts, profile completion, booking/review/saved counters, recommendations, recent bookings and student ecosystem.
- Explore loads listings, category filters, verified-only filter, sorting, search, property cards and public property navigation.
- Saved and compare lists are persisted in browser localStorage; compare supports up to three.
- Profile reads/updates the signed-in user's own `profiles` row; preferences are currently local to the dashboard.
- Booking history reads `student_bookings` filtered by the current `student_id`; existing leave/completion action is present.
- Reviews read and submit through `reviews`; insertion is constrained by the existing booked-review RLS policy.
- Notifications currently render dashboard activity/updates; no separate dedicated notifications table was identified in the dashboard's direct table calls.
- Help & Support includes a support query form that inserts into `property_reports`, plus FAQ and official contact email links.
- Realtime subscription refreshes dashboard data; auth state changes redirect on sign-out.
- Role guard redirects admin and owner users away from Student Dashboard and rejects other roles.
- Booking-pause notice is integrated; `booking-control.js` fails closed if booking availability cannot be verified.

Student direct Supabase table calls identified: `profiles`, `student_bookings`, `reviews`, `property_reports`.

## Owner Dashboard — current screen inventory

Current section IDs:
- `section-overview`
- `section-properties`
- `section-manage`
- `section-gallery`
- `section-bookings`
- `section-availability`
- `section-reviews`
- `section-verification`
- `section-add-listing`
- `section-claim`
- `section-requests`
- `section-profile`

Existing functions/features observed:
- Overview and owner listing summary/stat counters.
- My Properties and property selector/management.
- Property editor and save workflow.
- Gallery read/upload/primary-photo/delete flows.
- Booking history and owner booking status update controls.
- Availability management.
- Reviews list, owner review response/editor workflow.
- Verification status and verification request flow.
- Add Listing workflow.
- Claim Property flow.
- My Requests / listing requests.
- Profile loading and role/status guard.
- Property views read through `property_views`.
- Realtime subscription.
- Booking-pause notice and shared booking-control dependency.
- Admin users are redirected to `director.html`; student users are redirected to Student Dashboard; inactive/invalid owner access is rejected.

Owner direct Supabase table calls identified: `profiles`, `owner_property_images`, `property-images` (storage bucket reference), `student_bookings`, `reviews`, `verification_requests`, `property_views`, `listing_requests`, `claim_requests`.

## Backend and security baseline (read-only audit)

- Supabase project `studenthubhelp` is `ACTIVE_HEALTHY`.
- Public schema inventory contains 41 tables at audit time.
- RLS is enabled on the inspected dashboard-related tables: `profiles`, `student_bookings`, `reviews`, `property_images`, `owner_property_images`, `verification_requests`, `property_views`, `listing_requests`, `claim_requests`, `property_reports`, and `admin_notifications`.
- Existing policies include own-profile access, active-owner checks, owner-owned-property checks for gallery and views, student-own-booking access, owner booking access scoped to owned properties, student own-review access, owner review access scoped to owned properties, and admin-only management policies.
- Recent migrations include dashboard access hardening, booking policy hardening, owner helper hardening, profile role/status guards, booking pause controls, and secure property image upload.
- Active Edge Function `secure-property-image-upload` is deployed (JWT verification enabled). Existing secure upload code/tests are present in the repository.
- No dashboard redesign phase is authorized to modify RLS, database tables, storage policies, auth role semantics, or Edge Functions unless a separate, demonstrated blocker is found and isolated.

## Important gaps / design decisions

1. Student saved/compare/preferences are device-local today. Keep current behavior during UI-only redesign; cross-device persistence is a separate backend feature and must not be silently introduced.
2. Owner currently has no dedicated Student Enquiries screen in the HTML section inventory. Do not fabricate enquiry data. The blueprint's enquiry area is a future/conditional feature until a real source table/workflow is confirmed.
3. Owner analytics currently has property-view data available; show only metrics backed by real records. Do not invent conversion/enquiry/booking metrics.
4. Owner's existing Availability screen must remain, even though it was not prominent in the first high-level blueprint.
5. Student notification section exists, but a full persistent notification center requires a verified source and write/read contract before implementation.
6. The global `mobile.css` affects all public HTML pages. Do not edit it for this work; use dashboard-root-scoped CSS in the two dashboard pages or a dashboard-only stylesheet.
7. Keep the booking-pause notice and fail-closed availability behavior unchanged.
8. Preserve all existing support email addresses and support query workflow.
9. Existing dashboard titles include “Best” and pages are marked noindex. SEO/title changes are not part of this dashboard visual redesign unless separately requested.

## Design system and implementation mapping

- Shared tokens: forest green `#0F3C2D`, amber `#F5B942`, off-white page background, white surfaces, accessible semantic success/warning/error colors.
- Shared shell: responsive sidebar, topbar, profile menu, notification entry, mobile drawer and compact bottom navigation for primary Student sections.
- Student screen mapping: Overview, Explore, Saved, Compare, Profile, Bookings, Reviews, Notifications, Support; Settings only if it can be delivered without inventing account controls.
- Owner screen mapping: Overview, Properties, Manage Property, Photos & Gallery, Bookings, Availability, Reviews, Verification, Add Listing, Claim Property, Requests, Profile; analytics remains a real-data view within Overview unless separate screen is justified.
- Maintain semantic HTML, keyboard focus, accessible labels, reduced-motion support, responsive breakpoints and loading/empty/error states.
- Preserve all existing element IDs and JavaScript contracts where possible; avoid replacing working data workflows merely to change layout.

## Phase 1 result

Source, direct dependencies, current screen inventory, direct table calls, Supabase project health, relevant RLS policies and recent security-related migrations were inspected read-only. No production database, RLS, Storage, Edge Function or live dashboard code was changed during the audit.

Phase 1 audit is complete. Subsequent implementation must occur on the dedicated `dashboard-pro-redesign` branch and must be reviewed/tested before merge to `main`.
