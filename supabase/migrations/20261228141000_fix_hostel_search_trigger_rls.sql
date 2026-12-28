-- The legacy hostel search trigger also writes to search_index. Keep source
-- table RLS as the caller authorization boundary, and run this derived-index
-- maintenance trigger as its trusted owner.
ALTER FUNCTION public.sync_hostel_search() SECURITY DEFINER;
ALTER FUNCTION public.sync_hostel_search() SET search_path = public, pg_catalog;

COMMENT ON FUNCTION public.sync_hostel_search() IS
  'Maintains the derived search_index row for hostel listing changes. Runs as the trusted function owner so authorized source-table changes are not blocked by search_index RLS.';
