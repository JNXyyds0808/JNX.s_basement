-- Alpha 0.2b fixture only. Production uses the managed Storage schema instead.
begin;

create table public.jnx_fixture_avatars (
  path text primary key,
  mime text not null,
  content bytea not null,
  check (path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.](jpg|png|webp|gif)$'),
  check (octet_length(content) between 1 and 5242880),
  check (case mime
    when 'image/jpeg' then right(path, 4) = '.jpg' and substring(content from 1 for 3) = decode('ffd8ff','hex')
    when 'image/png' then right(path, 4) = '.png' and substring(content from 1 for 8) = decode('89504e470d0a1a0a','hex')
    when 'image/gif' then right(path, 4) = '.gif' and substring(content from 1 for 6) in (decode('474946383761','hex'), decode('474946383961','hex'))
    when 'image/webp' then right(path, 5) = '.webp' and substring(content from 1 for 4) = decode('52494646','hex') and substring(content from 9 for 4) = decode('57454250','hex')
    else false end)
);
alter table public.jnx_fixture_avatars enable row level security;
revoke all on public.jnx_fixture_avatars from public, anon, authenticated;
grant select on public.jnx_fixture_avatars to anon, authenticated;
grant insert, delete on public.jnx_fixture_avatars to authenticated;
create policy fixture_avatar_public_read on public.jnx_fixture_avatars for select to anon, authenticated using (true);
create policy fixture_avatar_owner_insert on public.jnx_fixture_avatars for insert to authenticated
  with check (split_part(path, '/', 1) = (select auth.uid())::text);
create policy fixture_avatar_owner_delete on public.jnx_fixture_avatars for delete to authenticated
  using (split_part(path, '/', 1) = (select auth.uid())::text);

alter table public.profiles
  add column bio text not null default '',
  add column avatar_url text,
  add column avatar_object text generated always as (
    case when starts_with(avatar_url, 'http://127.0.0.1:55433/storage/v1/object/public/avatars/')
      then substring(avatar_url from length('http://127.0.0.1:55433/storage/v1/object/public/avatars/') + 1) end
  ) stored references public.jnx_fixture_avatars(path),
  add constraint fixture_profile_authored_text check (
    char_length(btrim(display_name)) between 1 and 24 and char_length(bio) <= 160
  ),
  add constraint fixture_profile_own_avatar check (
    avatar_url is null or (avatar_object is not null and split_part(avatar_object, '/', 1) = id::text)
  );
create index fixture_profile_avatar_lookup on public.profiles (avatar_object) where avatar_object is not null;
revoke all on public.profiles from public, anon, authenticated;
grant select (id, username, display_name, bio, avatar_url) on public.profiles to authenticated;
grant update (display_name, bio, avatar_url) on public.profiles to authenticated;
drop policy fixture_profile_read_own on public.profiles;
create policy fixture_profile_read_members on public.profiles for select to authenticated using (true);
create policy fixture_profile_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

commit;
