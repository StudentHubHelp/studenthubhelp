-- Phase 1: close the unauthenticated and client-controlled property-view write path.
-- The owner dashboard only reads this table. No first-party client insert call exists
-- in the dashboard code, so client writes are not required for the current workflow.
-- A trusted, rate-limited server-side view recorder can be introduced separately.

do $$
begin
  if to_regclass('public.property_views') is null then
    raise exception 'Expected public.property_views table to exist';
  end if;
end;
$$;

drop policy if exists "public can record property view" on public.property_views;

-- Keep the owner dashboard's read-only analytics access. RLS continues to scope
-- authenticated reads to the owning property and active administrator policies.
revoke all privileges on table public.property_views from anon, authenticated;
grant select on table public.property_views to authenticated;

comment on table public.property_views is
  'Property view events. Client-side writes are disabled; populate only through a trusted, rate-limited server-side recorder.';
