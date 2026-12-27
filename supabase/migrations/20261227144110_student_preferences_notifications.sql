-- Phase 4: persist Student preferences and user-owned notification inbox.

create table public.student_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferred_type text check (
    preferred_type is null
    or preferred_type = any (array['Hostel / PG','Tiffin / Mess','Library','Cafe','Bookstore']::text[])
  ),
  preferred_area text check (
    preferred_area is null
    or length(btrim(preferred_area)) between 1 and 120
  ),
  preferred_budget numeric(12,2) check (preferred_budget is null or preferred_budget >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.student_preferences enable row level security;
revoke all privileges on table public.student_preferences from anon, authenticated;
grant select, insert on table public.student_preferences to authenticated;
grant update (user_id, preferred_type, preferred_area, preferred_budget, updated_at) on table public.student_preferences to authenticated;

create policy student_preferences_select_own
  on public.student_preferences for select to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role,'')) = 'student'
        and lower(coalesce(p.status,'active')) = 'active'
    )
  );

create policy student_preferences_insert_own
  on public.student_preferences for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role,'')) = 'student'
        and lower(coalesce(p.status,'active')) = 'active'
    )
  );

create policy student_preferences_update_own
  on public.student_preferences for update to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role,'')) = 'student'
        and lower(coalesce(p.status,'active')) = 'active'
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role,'')) = 'student'
        and lower(coalesce(p.status,'active')) = 'active'
    )
  );

create table public.student_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  notification_type text not null check (notification_type = any (array['review','support']::text[])),
  title text not null check (length(btrim(title)) > 0),
  message text not null check (length(btrim(message)) > 0),
  source_table text not null check (source_table = any (array['reviews','property_reports']::text[])),
  source_id text not null check (length(btrim(source_id)) > 0),
  event_key text not null check (length(btrim(event_key)) > 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (user_id, source_table, source_id, event_key)
);

create index student_notifications_user_created_idx
  on public.student_notifications (user_id, created_at desc);
create index student_notifications_unread_idx
  on public.student_notifications (user_id, created_at desc)
  where read_at is null;

alter table public.student_notifications enable row level security;
revoke all privileges on table public.student_notifications from anon, authenticated;
grant select on table public.student_notifications to authenticated;
grant update (read_at) on table public.student_notifications to authenticated;

create policy student_notifications_select_own
  on public.student_notifications for select to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role,'')) = 'student'
        and lower(coalesce(p.status,'active')) = 'active'
    )
  );

create policy student_notifications_update_own
  on public.student_notifications for update to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role,'')) = 'student'
        and lower(coalesce(p.status,'active')) = 'active'
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role,'')) = 'student'
        and lower(coalesce(p.status,'active')) = 'active'
    )
  );

-- Only trusted database events can create notifications. Students cannot insert
-- or delete their own notification records through the Data API.
create or replace function private.notify_student_dashboard_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_user_id uuid;
  source_table_name text;
  source_id_value text;
  event_key_value text;
  notification_type_value text;
  title_value text;
  message_value text;
  metadata_value jsonb := '{}'::jsonb;
  event_status text;
begin
  if tg_table_name = 'reviews' then
    target_user_id := coalesce(new.student_id, new.user_id);
    source_table_name := 'reviews';
    source_id_value := new.id::text;
    notification_type_value := 'review';
    metadata_value := pg_catalog.jsonb_build_object(
      'property_id', new.property_id,
      'property_type', new.property_type
    );

    if tg_op = 'INSERT' then
      event_key_value := 'submitted';
      title_value := 'Review submitted';
      message_value := 'Your review has been submitted and is awaiting moderation.';
    elsif new.status is distinct from old.status then
      event_status := lower(coalesce(new.status, 'pending'));
      event_key_value := 'status:' || event_status;
      if event_status = 'published' then
        title_value := 'Review published';
        message_value := 'Your review is now visible on the property listing.';
      elsif event_status = 'rejected' then
        title_value := 'Review needs attention';
        message_value := 'Your review was not approved. Please check the review section or contact support.';
      else
        title_value := 'Review status updated';
        message_value := 'Your review status is now ' || event_status || '.';
      end if;
    else
      return new;
    end if;

  elsif tg_table_name = 'property_reports' then
    target_user_id := new.reporter_id;
    source_table_name := 'property_reports';
    source_id_value := new.id::text;
    notification_type_value := 'support';
    metadata_value := pg_catalog.jsonb_build_object('report_id', new.id);

    if tg_op = 'INSERT' then
      event_key_value := 'received';
      title_value := 'Support request received';
      message_value := 'Your support request has been received and is waiting for review.';
    elsif new.status is distinct from old.status then
      event_status := lower(coalesce(new.status, 'open'));
      event_key_value := 'status:' || event_status;
      title_value := 'Support request updated';
      message_value := 'Your support request status is now ' || event_status || '.';
    else
      return new;
    end if;
  else
    return new;
  end if;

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
    target_user_id, notification_type_value, title_value, message_value,
    source_table_name, source_id_value, event_key_value, metadata_value
  )
  on conflict (user_id, source_table, source_id, event_key) do nothing;

  return new;
end;
$$;

revoke all on function private.notify_student_dashboard_event() from public, anon, authenticated;

create trigger trg_student_notification_reviews
  after insert or update of status on public.reviews
  for each row execute function private.notify_student_dashboard_event();

create trigger trg_student_notification_property_reports
  after insert or update of status on public.property_reports
  for each row execute function private.notify_student_dashboard_event();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'student_notifications'
    ) then
      alter publication supabase_realtime add table public.student_notifications;
    end if;
  end if;
end;
$$;
