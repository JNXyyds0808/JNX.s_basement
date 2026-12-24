-- Dedicated managed synthetic staging only.
begin;
do $$ begin
  if public.jnx_alpha_stage_target() <> 'jnx-alpha-02-synthetic-v1' then
    raise exception 'Wrong target';
  end if;
end $$;
select pg_advisory_xact_lock(284522,1);
update jnx_chat.runtime set paused=true;
alter table jnx_chat.messages disable trigger stage_chat_message_wake;
alter table jnx_chat.rooms disable trigger stage_chat_room_wake;
alter table jnx_chat.reads disable trigger stage_chat_read_wake;
create policy stage_profile_pause on public.profiles as restrictive for update to authenticated
  using (false) with check (false);
create policy stage_avatar_pause_insert on storage.objects as restrictive for insert to authenticated
  with check (bucket_id<>'avatars');
create policy stage_avatar_pause_update on storage.objects as restrictive for update to authenticated
  using (bucket_id<>'avatars') with check (bucket_id<>'avatars');
commit;
