# StudentHubHelp email unsubscribe

## Components

- `public.email_subscriptions` stores explicit subscription state and a SHA-256 hash of a one-time unsubscribe token.
- `issue_email_unsubscribe_token(email)` is restricted to `service_role`; it returns a 32-byte random token only to trusted server code. The database stores only its hash. Tokens expire after 90 days.
- `email-unsubscribe` is a public Supabase Edge Function with JWT verification disabled. GET renders a confirmation form and does not unsubscribe. POST accepts the RFC 8058 form body `List-Unsubscribe=One-Click` and consumes the token once.
- `email-templates/studenthubhelp-unsubscribe-footer.html` is the branded footer snippet for Brevo marketing campaigns.

## Brevo behavior

For Brevo Marketing Campaigns, retain the native `{{ unsubscribe }}` placeholder. Brevo documents that campaign unsubscribe links are mandatory and that it automatically adds List-Unsubscribe headers to campaigns and transactional email. The native Brevo preference center is therefore the supported campaign path; do not replace the placeholder with a hand-built URL in a Brevo campaign.

Brevo's transactional API documents `headers` as custom non-standard headers and says standard email headers are not supported. Do not try to force `List-Unsubscribe` or `List-Unsubscribe-Post` through that custom-header field. Brevo handles its own list-unsubscribe header.

The custom token endpoint in this repository is for a future trusted sender that issues a token server-side for each opted-in recipient and puts its URL in both the visible footer and the RFC 8058 header. It is not wired into the existing contact/support sender, because those messages are transactional and there is no marketing-send pipeline in the repository.

## Required sender integration before sending with the custom token endpoint

1. Confirm an active `email_subscriptions.status = 'subscribed'` record and valid consent.
2. Call `issue_email_unsubscribe_token(email)` from trusted server code only.
3. Build `https://idurlccrarznnnqixxsd.supabase.co/functions/v1/email-unsubscribe?token=<raw-token>`.
4. Include that exact URL in the visible unsubscribe link and in a sender that supports RFC 8058 headers:
   - `List-Unsubscribe: <https://.../email-unsubscribe?token=...>`
   - `List-Unsubscribe-Post: List-Unsubscribe=One-Click`
5. Do not send marketing mail to pending or unsubscribed contacts. Update `last_marketing_email_at` only after the provider accepts the message.

Do not add marketing unsubscribe links to essential account/security notices unless the message contains promotional content. Never issue tokens in browser code or return raw tokens to public clients.
