-- Standalone synthetic staging project only. Assemble with assemble.mjs.
create table jnx_security.stage_identity (
  singleton boolean primary key default true check (singleton),
  api_origin text not null
);
insert into jnx_security.stage_identity (api_origin) values ('__JNX_STAGE_ORIGIN__');
alter table jnx_security.stage_identity enable row level security;
revoke all on jnx_security.stage_identity from public, anon, authenticated;

alter table public.profiles
  add column created_at timestamptz not null default now(),
  add column bio text not null default '',
  add column avatar_url text,
  add column last_seen_at timestamptz;
drop policy fixture_profile_read_own on public.profiles;
create policy stage_profile_members_read on public.profiles for select to authenticated using (true);
create policy stage_profile_update_own on public.profiles for update to authenticated
  using (id=(select auth.uid())) with check (id=(select auth.uid()));
revoke all on public.profiles from public, anon, authenticated;
grant select (id, username, display_name, bio, avatar_url, created_at, last_seen_at) on public.profiles to authenticated;
grant update (display_name, bio, avatar_url, last_seen_at) on public.profiles to authenticated;
alter table public.profiles add constraint stage_profile_text
  check (char_length(btrim(display_name)) between 1 and 30 and char_length(bio)<=160);

-- Create the profile under the new Auth UUID, without taking authority from user metadata.
create table jnx_security.stage_fixture_invites (
  user_id uuid primary key,
  login text not null unique check (login ~ '^jfx-[abc]-[0-9a-f]{8}@jnx[.]local$')
);
alter table jnx_security.stage_fixture_invites enable row level security;
revoke all on jnx_security.stage_fixture_invites from public,anon,authenticated;

create function jnx_security.stage_create_profile()
returns trigger language plpgsql security definer set search_path='' as $$
declare handle text:=split_part(lower(btrim(new.email)),'@',1);
begin
  delete from jnx_security.stage_fixture_invites
    where user_id=new.id and login=lower(btrim(new.email));
  if not found then
    raise insufficient_privilege using message='Only preapproved synthetic test identities are allowed';
  end if;
  insert into public.profiles(id,username,display_name) values(new.id,handle,handle);
  return new;
end $$;
revoke all on function jnx_security.stage_create_profile() from public,anon,authenticated;
create trigger stage_create_profile after insert on auth.users
  for each row execute function jnx_security.stage_create_profile();

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
  values ('avatars','avatars',true,5242880,array['image/png','image/jpeg','image/webp','image/gif']);

create policy stage_avatar_list_own on storage.objects for select to authenticated
  using (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy stage_avatar_insert_own on storage.objects for insert to authenticated
  with check (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy stage_avatar_update_own on storage.objects for update to authenticated
  using (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text)
  with check (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);

create function jnx_security.stage_avatar_available_to_delete(p_name text)
returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid()::text=split_part(p_name,'/',1)
    and not exists(select from public.profiles p cross join jnx_security.stage_identity i
      where p.id=auth.uid() and p.avatar_url=i.api_origin||'/storage/v1/object/public/avatars/'||p_name)
$$;
revoke all on function jnx_security.stage_avatar_available_to_delete(text) from public,anon,authenticated;
grant execute on function jnx_security.stage_avatar_available_to_delete(text) to authenticated;
create policy stage_avatar_delete_unreferenced on storage.objects for delete to authenticated
  using (bucket_id='avatars' and jnx_security.stage_avatar_available_to_delete(name));

create function jnx_security.stage_check_avatar_reference()
returns trigger language plpgsql security definer set search_path='' as $$
declare prefix text; object_name text;
begin
  if new.avatar_url is not distinct from old.avatar_url or new.avatar_url is null then return new; end if;
  select api_origin||'/storage/v1/object/public/avatars/' into prefix from jnx_security.stage_identity;
  object_name:=substring(new.avatar_url from length(prefix)+1);
  if not starts_with(new.avatar_url,prefix)
    or split_part(object_name,'/',1)<>new.id::text
    or not exists(select from storage.objects where bucket_id='avatars' and name=object_name) then
    raise check_violation using message='Avatar must reference an existing object under the same account';
  end if;
  return new;
end $$;
revoke all on function jnx_security.stage_check_avatar_reference() from public,anon,authenticated;
create trigger stage_validate_avatar before update of avatar_url on public.profiles
  for each row execute function jnx_security.stage_check_avatar_reference();

create function public.jnx_alpha_stage_target() returns text
language sql stable security invoker set search_path='' as $$select 'jnx-alpha-02-synthetic-v1'::text$$;
revoke all on function public.jnx_alpha_stage_target() from public,anon,authenticated;
grant execute on function public.jnx_alpha_stage_target() to anon,authenticated;
