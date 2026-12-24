-- Synthetic reconstruction used only by Alpha 0.2a. Never apply to production.
begin;
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  display_name text not null
);
alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;
create policy fixture_profile_read_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));

create table public.site_updates (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.site_updates enable row level security;
revoke all on public.site_updates from public, anon, authenticated;
grant select on public.site_updates to anon, authenticated;
grant insert, update on public.site_updates to authenticated;

create policy fixture_updates_public_read on public.site_updates
  for select to anon, authenticated using (true);
-- Reproduce the audited policy overlap so tests exercise restrictive policy precedence.
create policy fixture_updates_legacy_insert on public.site_updates
  for insert to authenticated with check (true);
create policy fixture_updates_legacy_update on public.site_updates
  for update to authenticated using (true) with check (true);

insert into public.site_updates (title, content)
values ('合成公告', '仅用于 Alpha 0.2a 测试');
commit;
