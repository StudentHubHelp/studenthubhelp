-- Phase 5: separate Owner replies, preserve support/request history,
-- and keep Student review eligibility and uniqueness protections intact.

do $$
begin
  if not exists (
    select 1 from pg_index
    where indexrelid = to_regclass('public.reviews_one_per_student_property_idx')
      and indisunique
  ) then
    raise exception 'Required unique Student review index is missing';
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname='public'
      and tablename='reviews'
      and policyname='students_can_insert_own_booked_reviews'
      and cmd='INSERT'
  ) then
    raise exception 'Required active-booking Student review policy is missing';
  end if;
end;
$$;

-- Owners must not publish reviews as if they were Students. Their reply is stored
-- separately in owner_review_responses.
drop policy if exists reviews_owner_insert_owned_property on public.reviews;
drop policy if exists reviews_owner_update_owned_property on public.reviews;

create table public.owner_review_responses (
  review_id bigint primary key references public.reviews(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  property_id text not null,
  property_table text not null check (property_table = any (array['hostels','tiffins','cafes','libraries','bookstores']::text[])),
  response_text text not null check (length(btrim(response_text)) between 5 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index owner_review_responses_owner_idx
  on public.owner_review_responses (owner_id, updated_at desc);

alter table public.owner_review_responses enable row level security;
revoke all privileges on table public.owner_review_responses from anon, authenticated;
grant select on table public.owner_review_responses to anon, authenticated;
grant insert on table public.owner_review_responses to authenticated;
grant update (response_text, updated_at) on table public.owner_review_responses to authenticated;

create policy owner_review_responses_public_select
  on public.owner_review_responses for select to anon, authenticated
  using (
    exists (
      select 1 from public.reviews r
      where r.id = review_id and lower(coalesce(r.status,'')) = 'published'
    )
  );

create policy owner_review_responses_owner_select
  on public.owner_review_responses for select to authenticated
  using (
    owner_id = (select auth.uid())
    and private.is_active_owner()
    and private.owner_owns_property(property_id, property_table)
  );

create policy owner_review_responses_admin_select
  on public.owner_review_responses for select to authenticated
  using (is_admin());

create policy owner_review_responses_owner_insert
  on public.owner_review_responses for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and private.is_active_owner()
    and private.owner_owns_property(property_id, property_table)
    and exists (
      select 1 from public.reviews r
      where r.id = review_id
        and r.property_id = owner_review_responses.property_id
        and r.property_type = owner_review_responses.property_table
        and lower(coalesce(r.status,'')) = 'published'
    )
  );

create policy owner_review_responses_owner_update
  on public.owner_review_responses for update to authenticated
  using (
    owner_id = (select auth.uid())
    and private.is_active_owner()
    and private.owner_owns_property(property_id, property_table)
  )
  with check (
    owner_id = (select auth.uid())
    and private.is_active_owner()
    and private.owner_owns_property(property_id, property_table)
    and exists (
      select 1 from public.reviews r
      where r.id = review_id
        and r.property_id = owner_review_responses.property_id
        and r.property_type = owner_review_responses.property_table
        and lower(coalesce(r.status,'')) = 'published'
    )
  );

create or replace function private.notify_student_owner_review_response()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_user_id uuid;
begin
  select r.student_id into target_user_id
  from public.reviews r
  where r.id = new.review_id
    and lower(coalesce(r.status,'')) = 'published';

  if target_user_id is null or not exists (
    select 1 from public.profiles p
    where p.id = target_user_id
      and lower(coalesce(p.role,'')) = 'student'
      and lower(coalesce(p.status,'active')) = 'active'
  ) then
    return new;
  end if;

  insert into public.student_notifications (
    user_id, notification_type, title, message,
    source_table, source_id, event_key, metadata
  ) values (
    target_user_id,
    'review',
    'Property owner replied to your review',
    'The property owner has posted a response to your review.',
    'reviews',
    new.review_id::text,
    'owner_response',
    pg_catalog.jsonb_build_object('review_id', new.review_id)
  )
  on conflict (user_id, source_table, source_id, event_key) do nothing;

  return new;
end;
$$;

revoke all on function private.notify_student_owner_review_response() from public, anon, authenticated;

create trigger trg_student_notification_owner_review_response
  after insert on public.owner_review_responses
  for each row execute function private.notify_student_owner_review_response();

-- Student support history: reporters can read only their own requests.
revoke all privileges on table public.property_reports from anon;
grant select on table public.property_reports to authenticated;

create policy students_select_own_support_reports
  on public.property_reports for select to authenticated
  using (
    reporter_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role,'')) = 'student'
        and lower(coalesce(p.status,'active')) = 'active'
    )
  );

create table public.property_report_status_history (
  id uuid primary key default gen_random_uuid(),
  report_id bigint not null references public.property_reports(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  from_status text,
  to_status text not null,
  admin_note text,
  changed_by uuid references auth.users(id) on delete set null,
  changed_at timestamptz not null default now()
);

create index property_report_status_history_report_idx
  on public.property_report_status_history (report_id, changed_at asc);

alter table public.property_report_status_history enable row level security;
revoke all privileges on table public.property_report_status_history from anon, authenticated;
grant select on table public.property_report_status_history to authenticated;

create policy property_report_status_history_reporter_select
  on public.property_report_status_history for select to authenticated
  using (
    reporter_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role,'')) = 'student'
        and lower(coalesce(p.status,'active')) = 'active'
    )
  );

create policy property_report_status_history_admin_select
  on public.property_report_status_history for select to authenticated
  using (is_admin());

create or replace function private.record_property_report_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status and new.reporter_id is not null then
    insert into public.property_report_status_history (
      report_id, reporter_id, from_status, to_status, admin_note, changed_by
    ) values (
      new.id, new.reporter_id, old.status, new.status, new.admin_note, auth.uid()
    );
  end if;
  return new;
end;
$$;

revoke all on function private.record_property_report_status_change() from public, anon, authenticated;

create trigger trg_property_report_status_history
  after update of status on public.property_reports
  for each row
  when (old.status is distinct from new.status)
  execute function private.record_property_report_status_change();

-- Archive processed listing requests before the existing cleanup trigger deletes
-- them. The full original row is preserved as JSONB for audit/recovery.
create table public.owner_listing_request_history (
  request_id bigint primary key,
  owner_id uuid references auth.users(id) on delete set null,
  status text not null check (lower(status) = any (array['approved','rejected']::text[])),
  request_data jsonb not null,
  admin_note text,
  processed_at timestamptz not null default now(),
  archived_at timestamptz not null default now()
);

create index owner_listing_request_history_owner_idx
  on public.owner_listing_request_history (owner_id, processed_at desc);

alter table public.owner_listing_request_history enable row level security;
revoke all privileges on table public.owner_listing_request_history from anon, authenticated;
grant select on table public.owner_listing_request_history to authenticated;

create policy owner_listing_request_history_owner_select
  on public.owner_listing_request_history for select to authenticated
  using (
    owner_id = (select auth.uid())
    and private.is_active_owner()
  );

create policy owner_listing_request_history_admin_select
  on public.owner_listing_request_history for select to authenticated
  using (is_admin());

create or replace function private.archive_processed_listing_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if lower(coalesce(old.status,'')) in ('approved','rejected') then
    insert into public.owner_listing_request_history (
      request_id, owner_id, status, request_data, admin_note, processed_at
    ) values (
      old.id,
      old.owner_id,
      lower(old.status),
      pg_catalog.to_jsonb(old),
      old.admin_note,
      coalesce(old.updated_at, now())
    )
    on conflict (request_id) do nothing;
  end if;
  return old;
end;
$$;

revoke all on function private.archive_processed_listing_request() from public, anon, authenticated;

create trigger trg_archive_processed_listing_request
  before delete on public.listing_requests
  for each row
  when (lower(coalesce(old.status,'')) in ('approved','rejected'))
  execute function private.archive_processed_listing_request();

-- Realtime for account-owned review replies and support histories.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='owner_review_responses') then
      alter publication supabase_realtime add table public.owner_review_responses;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='property_reports') then
      alter publication supabase_realtime add table public.property_reports;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='property_report_status_history') then
      alter publication supabase_realtime add table public.property_report_status_history;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='owner_listing_request_history') then
      alter publication supabase_realtime add table public.owner_listing_request_history;
    end if;
  end if;
end;
$$;
