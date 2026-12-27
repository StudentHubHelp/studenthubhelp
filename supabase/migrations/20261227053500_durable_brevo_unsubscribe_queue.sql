-- Durable background queue for Brevo unsubscribe webhook processing.
-- Queue tables stay in the unexposed pgmq schema. All queue access is through
-- service_role-only wrappers; no client roles receive queue permissions.

create schema if not exists pgmq;
create extension if not exists pgmq with schema pgmq;

select pgmq.create('studenthubhelp_jobs');

create table if not exists private.studenthubhelp_job_idempotency (
  event_key text primary key check (event_key ~ '^[a-f0-9]{64}
revoke all on schema pgmq from public, anon, authenticated;
grant usage on schema pgmq to service_role;
revoke all on all tables in schema pgmq from public, anon, authenticated;

create or replace function public.enqueue_brevo_unsubscribe_events(p_events jsonb)
returns table(enqueued integer, ignored integer)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_event jsonb;
  v_name text;
  v_email text;
  v_event_key text;
  v_inserted_key text;
  v_enqueued integer := 0;
  v_ignored integer := 0;
begin
  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 100 then
    raise exception 'Expected an array containing at most 100 events';
  end if;

  for v_event in select value from jsonb_array_elements(p_events)
  loop
    v_name := lower(coalesce(v_event->>'event', ''));
    v_email := lower(trim(coalesce(v_event->>'email', '')));

    if v_name = 'unsubscribe'
       and v_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
      v_event_key := encode(
        extensions.digest(
          convert_to(
            coalesce(nullif(trim(v_event->>'id'), ''), nullif(trim(v_event->>'event_id'), ''), v_event::text),
            'UTF8'
          ),
          'sha256'
        ),
        'hex'
      );
      insert into private.studenthubhelp_job_idempotency(event_key)
      values (v_event_key)
      on conflict do nothing
      returning event_key into v_inserted_key;

      if v_inserted_key is null then
        v_ignored := v_ignored + 1;
      else
        perform pgmq.send(
          'studenthubhelp_jobs',
          jsonb_build_object('type', 'brevo_unsubscribe', 'email', v_email, 'idempotency_key', v_event_key)
        );
        v_enqueued := v_enqueued + 1;
      end if;
    else
      v_ignored := v_ignored + 1;
    end if;
  end loop;

  return query select v_enqueued, v_ignored;
end;
$function$;

create or replace function public.read_studenthubhelp_jobs(
  p_visibility_seconds integer default 60,
  p_batch_size integer default 10
)
returns table(
  msg_id bigint,
  read_ct integer,
  vt timestamptz,
  enqueued_at timestamptz,
  message jsonb
)
language sql
security definer
set search_path = ''
as $function$
  select q.msg_id, q.read_ct, q.vt, q.enqueued_at, q.message
  from pgmq.read(
    'studenthubhelp_jobs',
    greatest(1, least(coalesce(p_visibility_seconds, 60), 300)),
    greatest(1, least(coalesce(p_batch_size, 10), 25))
  ) as q;
$function$;

create or replace function public.delete_studenthubhelp_job(p_msg_id bigint)
returns boolean
language sql
security definer
set search_path = ''
as $function$
  select pgmq.delete('studenthubhelp_jobs', p_msg_id);
$function$;

create or replace function public.archive_studenthubhelp_job(p_msg_id bigint)
returns boolean
language sql
security definer
set search_path = ''
as $function$
  select pgmq.archive('studenthubhelp_jobs', p_msg_id);
$function$;

do $block$
begin
  if not exists (
    select 1 from vault.decrypted_secrets
    where name = 'studenthubhelp_job_worker_secret'
  ) then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'studenthubhelp_job_worker_secret',
      'Private authentication secret for the scheduled StudentHubHelp queue worker'
    );
  end if;
end;
$block$;

create or replace function public.validate_studenthubhelp_worker_secret(p_secret text)
returns boolean
language sql
security definer
set search_path = ''
as $function$
  select coalesce(
    p_secret is not null
    and length(p_secret) >= 32
    and exists (
      select 1
      from vault.decrypted_secrets
      where name = 'studenthubhelp_job_worker_secret'
        and decrypted_secret = p_secret
    ),
    false
  );
$function$;

revoke all on function public.enqueue_brevo_unsubscribe_events(jsonb) from public, anon, authenticated;
revoke all on function public.read_studenthubhelp_jobs(integer, integer) from public, anon, authenticated;
revoke all on function public.delete_studenthubhelp_job(bigint) from public, anon, authenticated;
revoke all on function public.archive_studenthubhelp_job(bigint) from public, anon, authenticated;
revoke all on function public.validate_studenthubhelp_worker_secret(text) from public, anon, authenticated;

grant execute on function public.enqueue_brevo_unsubscribe_events(jsonb) to service_role;
grant execute on function public.read_studenthubhelp_jobs(integer, integer) to service_role;
grant execute on function public.delete_studenthubhelp_job(bigint) to service_role;
grant execute on function public.archive_studenthubhelp_job(bigint) to service_role;
grant execute on function public.validate_studenthubhelp_worker_secret(text) to service_role;

-- Invoke the worker every minute. The anonymous key only passes Edge JWT
-- validation; the private Vault secret is separately checked by the worker.
select cron.schedule(
  'studenthubhelp-job-idempotency-cleanup',
  '15 2 * * *',
  $cleanup$ delete from private.studenthubhelp_job_idempotency where created_at < now() - interval '90 days'; $cleanup$
);

select cron.schedule(
  'studenthubhelp-job-worker',
  '* * * * *',
  $cron$
    select net.http_post(
      url := 'https://idurlccrarznnnqixxsd.supabase.co/functions/v1/job-worker',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlkdXJsY2NyYXJ6bm5ucWl4eHNkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc5ODY3NTgsImV4cCI6MjEwMzU2Mjc1OH0.pq_rza98twL-SETqm_6TGNzsPCkVJxwjocFUeLB1yMA',
        'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlkdXJsY2NyYXJ6bm5ucWl4eHNkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc5ODY3NTgsImV4cCI6MjEwMzU2Mjc1OH0.pq_rza98twL-SETqm_6TGNzsPCkVJxwjocFUeLB1yMA',
        'x-worker-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'studenthubhelp_job_worker_secret' limit 1)
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 5000
    );
  $cron$
);
),
  created_at timestamptz not null default now()
);
alter table private.studenthubhelp_job_idempotency enable row level security;
revoke all on table private.studenthubhelp_job_idempotency from public, anon, authenticated, service_role;

revoke all on schema pgmq from public, anon, authenticated;
grant usage on schema pgmq to service_role;
revoke all on all tables in schema pgmq from public, anon, authenticated;

create or replace function public.enqueue_brevo_unsubscribe_events(p_events jsonb)
returns table(enqueued integer, ignored integer)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_event jsonb;
  v_name text;
  v_email text;
  v_enqueued integer := 0;
  v_ignored integer := 0;
begin
  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 100 then
    raise exception 'Expected an array containing at most 100 events';
  end if;

  for v_event in select value from jsonb_array_elements(p_events)
  loop
    v_name := lower(coalesce(v_event->>'event', ''));
    v_email := lower(trim(coalesce(v_event->>'email', '')));

    if v_name = 'unsubscribe'
       and v_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
      perform pgmq.send(
        'studenthubhelp_jobs',
        jsonb_build_object('type', 'brevo_unsubscribe', 'email', v_email)
      );
      v_enqueued := v_enqueued + 1;
    else
      v_ignored := v_ignored + 1;
    end if;
  end loop;

  return query select v_enqueued, v_ignored;
end;
$function$;

create or replace function public.read_studenthubhelp_jobs(
  p_visibility_seconds integer default 60,
  p_batch_size integer default 10
)
returns table(
  msg_id bigint,
  read_ct integer,
  vt timestamptz,
  enqueued_at timestamptz,
  message jsonb
)
language sql
security definer
set search_path = ''
as $function$
  select q.msg_id, q.read_ct, q.vt, q.enqueued_at, q.message
  from pgmq.read(
    'studenthubhelp_jobs',
    greatest(1, least(coalesce(p_visibility_seconds, 60), 300)),
    greatest(1, least(coalesce(p_batch_size, 10), 25))
  ) as q;
$function$;

create or replace function public.delete_studenthubhelp_job(p_msg_id bigint)
returns boolean
language sql
security definer
set search_path = ''
as $function$
  select pgmq.delete('studenthubhelp_jobs', p_msg_id);
$function$;

create or replace function public.archive_studenthubhelp_job(p_msg_id bigint)
returns boolean
language sql
security definer
set search_path = ''
as $function$
  select pgmq.archive('studenthubhelp_jobs', p_msg_id);
$function$;

do $block$
begin
  if not exists (
    select 1 from vault.decrypted_secrets
    where name = 'studenthubhelp_job_worker_secret'
  ) then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'studenthubhelp_job_worker_secret',
      'Private authentication secret for the scheduled StudentHubHelp queue worker'
    );
  end if;
end;
$block$;

create or replace function public.validate_studenthubhelp_worker_secret(p_secret text)
returns boolean
language sql
security definer
set search_path = ''
as $function$
  select coalesce(
    p_secret is not null
    and length(p_secret) >= 32
    and exists (
      select 1
      from vault.decrypted_secrets
      where name = 'studenthubhelp_job_worker_secret'
        and decrypted_secret = p_secret
    ),
    false
  );
$function$;

revoke all on function public.enqueue_brevo_unsubscribe_events(jsonb) from public, anon, authenticated;
revoke all on function public.read_studenthubhelp_jobs(integer, integer) from public, anon, authenticated;
revoke all on function public.delete_studenthubhelp_job(bigint) from public, anon, authenticated;
revoke all on function public.archive_studenthubhelp_job(bigint) from public, anon, authenticated;
revoke all on function public.validate_studenthubhelp_worker_secret(text) from public, anon, authenticated;

grant execute on function public.enqueue_brevo_unsubscribe_events(jsonb) to service_role;
grant execute on function public.read_studenthubhelp_jobs(integer, integer) to service_role;
grant execute on function public.delete_studenthubhelp_job(bigint) to service_role;
grant execute on function public.archive_studenthubhelp_job(bigint) to service_role;
grant execute on function public.validate_studenthubhelp_worker_secret(text) to service_role;

-- Invoke the worker every minute. The anonymous key only passes Edge JWT
-- validation; the private Vault secret is separately checked by the worker.
select cron.schedule(
  'studenthubhelp-job-worker',
  '* * * * *',
  $cron$
    select net.http_post(
      url := 'https://idurlccrarznnnqixxsd.supabase.co/functions/v1/job-worker',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlkdXJsY2NyYXJ6bm5ucWl4eHNkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc5ODY3NTgsImV4cCI6MjEwMzU2Mjc1OH0.pq_rza98twL-SETqm_6TGNzsPCkVJxwjocFUeLB1yMA',
        'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlkdXJsY2NyYXJ6bm5ucWl4eHNkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc5ODY3NTgsImV4cCI6MjEwMzU2Mjc1OH0.pq_rza98twL-SETqm_6TGNzsPCkVJxwjocFUeLB1yMA',
        'x-worker-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'studenthubhelp_job_worker_secret' limit 1)
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 5000
    );
  $cron$
);
