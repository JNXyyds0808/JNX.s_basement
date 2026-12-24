-- Only after checking the original admin guards and write grants are still in place.
begin;
drop policy jnx_updates_pause_insert on public.site_updates;
drop policy jnx_updates_pause_update on public.site_updates;
create or replace function public.can_manage_site_updates()
returns boolean language sql stable security invoker set search_path = ''
as $$ select jnx_security.can_manage_site_updates(); $$;
commit;
