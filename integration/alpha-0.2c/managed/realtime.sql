-- Wake events contain no message body, sender, or room identity.
create function jnx_chat.stage_can_join(topic text)
returns boolean language sql stable security invoker set search_path='' as $$
  select auth.uid() is not null and (
    topic='jnx.chat.inbox.'||auth.uid()::text
    or exists(select from jnx_chat.rooms r where topic='jnx.chat.room.'||r.id::text)
  )
$$;
revoke all on function jnx_chat.stage_can_join(text) from public,anon,authenticated;
grant execute on function jnx_chat.stage_can_join(text) to authenticated;

create policy stage_chat_receive on realtime.messages as permissive for select to authenticated
  using (extension='broadcast' and jnx_chat.stage_can_join((select realtime.topic())));
create policy stage_chat_receive_guard on realtime.messages as restrictive for select to authenticated
  using (not starts_with(coalesce((select realtime.topic()),''),'jnx.chat.')
    or (extension='broadcast' and jnx_chat.stage_can_join((select realtime.topic()))));
create policy stage_chat_anon_guard on realtime.messages as restrictive for select to anon
  using (not starts_with(coalesce((select realtime.topic()),''),'jnx.chat.'));
create policy stage_chat_no_client_publish on realtime.messages as restrictive for insert to anon,authenticated
  with check (not starts_with(coalesce((select realtime.topic()),''),'jnx.chat.'));

create function jnx_chat.stage_publish_wake()
returns trigger language plpgsql security definer set search_path='' as $$
declare target jnx_chat.rooms; topic text;
begin
  if tg_table_name='reads' then
    perform realtime.send('{"wake":true}'::jsonb,'wake','jnx.chat.inbox.'||new.user_id::text,true);
    return new;
  end if;
  if tg_table_name='rooms' then
    target:=new;
  else
    select * into target from jnx_chat.rooms where id=new.room_id;
    perform realtime.send('{"wake":true}'::jsonb,'wake','jnx.chat.room.'||target.id::text,true);
  end if;
  foreach topic in array array[target.member_a::text,target.member_b::text]
  loop
    if topic is not null then
      perform realtime.send('{"wake":true}'::jsonb,'wake','jnx.chat.inbox.'||topic,true);
    end if;
  end loop;
  return new;
end $$;
revoke all on function jnx_chat.stage_publish_wake() from public,anon,authenticated;
create trigger stage_chat_message_wake after insert on jnx_chat.messages
  for each row execute function jnx_chat.stage_publish_wake();
create trigger stage_chat_room_wake after insert on jnx_chat.rooms
  for each row execute function jnx_chat.stage_publish_wake();
create trigger stage_chat_read_wake after insert or update on jnx_chat.reads
  for each row execute function jnx_chat.stage_publish_wake();
