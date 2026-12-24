-- Candidate for the existing site_updates contract. Only rehearsed on the local fixture.
begin;

create schema jnx_security;
revoke all on schema jnx_security from public, anon, authenticated;
grant usage on schema jnx_security to authenticated;

create table jnx_security.announcement_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table jnx_security.announcement_admins enable row level security;
revoke all on jnx_security.announcement_admins from public, anon, authenticated;

create function jnx_security.can_manage_site_updates()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select from jnx_security.announcement_admins
    where user_id = (select auth.uid())
  );
$$;
revoke all on function jnx_security.can_manage_site_updates() from public, anon, authenticated;
grant execute on function jnx_security.can_manage_site_updates() to authenticated;

-- Public RPC only reports the caller's own capability. RLS enforces writes.
create function public.can_manage_site_updates()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$ select jnx_security.can_manage_site_updates(); $$;
revoke all on function public.can_manage_site_updates() from public, anon, authenticated;
grant execute on function public.can_manage_site_updates() to authenticated;

alter table public.site_updates enable row level security;
revoke insert, update on public.site_updates from public, anon, authenticated;
grant insert (title, content, updated_at), update (title, content, updated_at)
  on public.site_updates to authenticated;

-- Remove prior column-level writes that survive a table-level REVOKE.
do $$
declare column_list text;
begin
  select string_agg(quote_ident(attname), ', ' order by attnum)
    into column_list
    from pg_attribute
    where attrelid = 'public.site_updates'::regclass and attnum > 0 and not attisdropped
      and attname not in ('title', 'content', 'updated_at');
  if column_list is not null then
    execute format(
      'revoke insert (%1$s), update (%1$s) on public.site_updates from public, anon, authenticated',
      column_list
    );
  end if;
end;
$$;
revoke insert (title, content, updated_at), update (title, content, updated_at)
  on public.site_updates from public, anon;

-- Restrictive guards also apply when an existing permissive policy grants access.
-- TO authenticated makes the helper inaccessible to anonymous requests.
create policy jnx_updates_admin_insert on public.site_updates
  as restrictive for insert to authenticated
  with check ((select jnx_security.can_manage_site_updates()));
create policy jnx_updates_admin_update on public.site_updates
  as restrictive for update to authenticated
  using ((select jnx_security.can_manage_site_updates()))
  with check ((select jnx_security.can_manage_site_updates()));
create policy jnx_updates_insert_entry on public.site_updates
  for insert to authenticated with check (true);
create policy jnx_updates_update_entry on public.site_updates
  for update to authenticated using (true) with check (true);

commit;
