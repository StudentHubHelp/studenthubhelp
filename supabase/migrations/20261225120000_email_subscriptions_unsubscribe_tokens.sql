-- StudentHubHelp marketing email subscription and secure unsubscribe tokens.
create table if not exists public.email_subscriptions (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  user_id uuid null references auth.users(id) on delete set null,
  status text not null default 'pending',
  source text,
  consent_method text,
  consent_at timestamptz,
  consent_text text,
  unsubscribe_token_hash text,
  token_issued_at timestamptz,
  token_expires_at timestamptz,
  unsubscribed_at timestamptz,
  last_marketing_email_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint email_subscriptions_email_normalized check (email = lower(btrim(email)) and length(email) between 3 and 254),
  constraint email_subscriptions_status_check check (status in ('pending', 'subscribed', 'unsubscribed')),
  constraint email_subscriptions_unsubscribe_state_check check (
    (status = 'unsubscribed' and unsubscribed_at is not null)
    or (status <> 'unsubscribed' and unsubscribed_at is null)
  )
);
alter table public.email_subscriptions add column if not exists token_expires_at timestamptz;

create unique index if not exists email_subscriptions_email_uidx on public.email_subscriptions(email);
create unique index if not exists email_subscriptions_token_hash_uidx on public.email_subscriptions(unsubscribe_token_hash) where unsubscribe_token_hash is not null;
create index if not exists email_subscriptions_status_idx on public.email_subscriptions(status);
alter table public.email_subscriptions enable row level security;
revoke all on public.email_subscriptions from public, anon, authenticated;
grant all on public.email_subscriptions to service_role;

create or replace function public.issue_email_unsubscribe_token(p_email text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_token text; v_hash text; v_updated_id uuid;
begin
  if p_email is null or length(btrim(p_email)) = 0 then raise exception 'A valid email is required'; end if;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_hash := encode(extensions.digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex');
  update public.email_subscriptions
     set unsubscribe_token_hash = v_hash, token_issued_at = now(),
         token_expires_at = now() + interval '90 days', updated_at = now()
   where email = lower(btrim(p_email)) and status = 'subscribed'
  returning id into v_updated_id;
  if v_updated_id is null then raise exception 'No active subscription found for this email'; end if;
  return v_token;
end;
$$;

create or replace function public.consume_email_unsubscribe_token(p_token text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_hash text; v_updated_id uuid;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return false; end if;
  v_hash := encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex');
  update public.email_subscriptions
     set status = 'unsubscribed', unsubscribed_at = now(),
         unsubscribe_token_hash = null, token_issued_at = null,
         token_expires_at = null, updated_at = now()
   where unsubscribe_token_hash = v_hash and status = 'subscribed'
     and token_expires_at > now()
  returning id into v_updated_id;
  return v_updated_id is not null;
end;
$$;
revoke all on function public.issue_email_unsubscribe_token(text) from public, anon, authenticated;
revoke all on function public.consume_email_unsubscribe_token(text) from public, anon, authenticated;
grant execute on function public.issue_email_unsubscribe_token(text) to service_role;
grant execute on function public.consume_email_unsubscribe_token(text) to service_role;
