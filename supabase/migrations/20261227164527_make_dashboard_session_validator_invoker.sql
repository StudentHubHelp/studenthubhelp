-- The public wrapper is invoker-security: it only exposes the caller's
-- own active-session boolean and delegates the protected lookup to the
-- unexposed private SECURITY DEFINER helper.
create or replace function public.validate_dashboard_session()
returns boolean
language sql
stable
security invoker
set search_path to ''
as $function$
  select private.is_current_student_owner_session();
$function$;

revoke all on function public.validate_dashboard_session() from public, anon;
grant execute on function public.validate_dashboard_session() to authenticated;
