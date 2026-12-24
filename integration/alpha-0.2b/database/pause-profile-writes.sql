-- Preserve every profile and avatar during the isolated rollback.
begin;
create policy fixture_profile_pause_update on public.profiles as restrictive
  for update to authenticated using (false) with check (false);
create policy fixture_avatar_pause_upload on public.jnx_fixture_avatars as restrictive
  for insert to authenticated with check (false);
commit;
