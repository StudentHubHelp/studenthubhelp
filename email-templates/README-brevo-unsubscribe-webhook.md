# Brevo unsubscribe webhook

This endpoint syncs Brevo Marketing Email unsubscribe events into
`public.email_subscriptions`.

## Endpoint

`https://idurlccrarznnnqixxsd.supabase.co/functions/v1/brevo-unsubscribe-webhook`

## Required configuration

1. Set the Supabase Edge Function secret `BREVO_WEBHOOK_SECRET` to a long random value.
2. In Brevo, create a **Marketing** email webhook and select only the
   `unsubscribed` event.
3. Set its URL to the endpoint above and configure the custom request header
   `x-brevo-webhook-secret` with the exact same secret value.
4. Send Brevo's test event, then verify that a real test contact's
   `email_subscriptions.status` changes to `unsubscribed`.

The Brevo account connection could not be read during setup, so the webhook
has not yet been registered in Brevo. Do not treat it as live until the
secret is configured and a Brevo test event returns HTTP 200.

## Security and behavior

- POST only; requires JSON and the shared secret header.
- Accepts a single event or a batch of events.
- Processes only the Marketing event name `unsubscribe`.
- Normalizes email to lowercase and trims whitespace.
- Updates only rows currently in `subscribed` status; never re-subscribes.
- Clears any outstanding custom unsubscribe token hash and expiry.
- Does not log email addresses or secret values.
- Uses the Supabase service credential only inside the Edge Function.
