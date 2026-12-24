-- Safe rollback: keep the fixed guards and public reads. Block all API writes.
begin;
create policy jnx_updates_pause_insert on public.site_updates
  as restrictive for insert to authenticated with check (false);
create policy jnx_updates_pause_update on public.site_updates
  as restrictive for update to authenticated using (false) with check (false);
create or replace function public.can_manage_site_updates()
returns boolean language sql stable security invoker set search_path = ''
as $$ select false; $$;
commit;
