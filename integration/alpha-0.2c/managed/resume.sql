-- Dedicated managed synthetic staging only.
begin;
do $$ begin
  if public.jnx_alpha_stage_target() <> 'jnx-alpha-02-synthetic-v1' then
    raise exception 'Wrong target';
  end if;
end $$;
select pg_advisory_xact_lock(284522,1);
drop policy stage_profile_pause on public.profiles;
drop policy stage_avatar_pause_insert on storage.objects;
drop policy stage_avatar_pause_update on storage.objects;
alter table jnx_chat.messages enable trigger stage_chat_message_wake;
alter table jnx_chat.rooms enable trigger stage_chat_room_wake;
alter table jnx_chat.reads enable trigger stage_chat_read_wake;
update jnx_chat.runtime set paused=false;
commit;
