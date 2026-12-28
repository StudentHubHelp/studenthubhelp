-- Keep source-table RLS as the authorization boundary. The trigger only mirrors
-- already-authorized listing changes into the derived public search index.
-- Running this trusted trigger as its owner prevents search_index's restrictive
-- dashboard-session policy from rejecting an otherwise valid owner update.
ALTER FUNCTION public.sync_simple_search_row() SECURITY DEFINER;
ALTER FUNCTION public.sync_simple_search_row() SET search_path = public, pg_catalog;

COMMENT ON FUNCTION public.sync_simple_search_row() IS
  'Maintains the public search index from listing-table triggers. Runs as the trusted function owner so listing updates do not fail against search_index RLS; caller permissions on source listing tables remain enforced.';
