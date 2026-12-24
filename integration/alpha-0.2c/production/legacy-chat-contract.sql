-- Draft production compatibility migration. Uses the existing archival tables in place.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create schema jnx_release;
revoke all on schema jnx_release from public;
grant usage on schema jnx_release to authenticated;

create table jnx_release.events (
  seq bigint generated always as identity primary key,
  room uuid not null,
  message_id bigint not null,
  unique(room,message_id)
);
create index release_events_room_seq on jnx_release.events(room,seq);
create table jnx_release.group_reads (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_id bigint not null
);
create table jnx_release.requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  nonce uuid not null,
  room uuid not null,
  message_id bigint not null,
  primary key(user_id,nonce)
);
create table jnx_release.runtime (paused boolean not null);
insert into jnx_release.runtime values(false);

create function jnx_release.group_id() returns uuid
language sql immutable set search_path='' as $$select '00000000-0000-0000-0000-000000000001'::uuid$$;

create function jnx_release.can_open(room uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select auth.uid() is not null and (
  room=jnx_release.group_id() or exists (
    select from public.private_conversations r join public.private_conversation_members m
      on m.conversation_id=r.id
    where r.unique_id=room and m.user_id=auth.uid())
 )
$$;

alter table jnx_release.events enable row level security;
alter table jnx_release.group_reads enable row level security;
alter table jnx_release.requests enable row level security;
alter table jnx_release.runtime enable row level security;
grant select on jnx_release.events,jnx_release.group_reads to authenticated;
create policy release_events_visible on jnx_release.events for select to authenticated using (jnx_release.can_open(room));
create policy release_group_read_own on jnx_release.group_reads for select to authenticated using (user_id=(select auth.uid()));

create function jnx_release.mentions_me(txt text) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(select from public.profiles me cross join lateral
    regexp_matches(txt,'(^|[^a-z0-9_.@-])@([a-z0-9_.-]{3,20})(?![a-z0-9_.-])','gi') token
    where me.id=auth.uid() and lower(me.username)=lower(token[2]))
$$;

create function jnx_release.rows_for(room uuid,before_at timestamptz,before_id bigint,only_ids bigint[])
returns table(id bigint,sender uuid,display_name text,username text,content text,created_at timestamptz,mentioned boolean,share jsonb)
language sql stable security invoker set search_path='' as $$
  select m.id,m.user_id,coalesce(p.display_name,m.display_name),p.username,m.content,m.created_at,
    exists(select from public.chat_mentions n where n.message_id=m.id and n.mentioned_user_id=auth.uid()),
    (select jsonb_build_object('question',s.question,'answer',s.answer,'note',s.note)
      from public.java_ai_chat_shares s where s.id=case
        when m.content ~ '^\[JNX_CODE_LAB_SHARE:[0-9]{1,18}\]$'
          then substring(m.content from 21 for length(m.content)-21)::bigint end and s.user_id=m.user_id)
  from public.chat_messages m left join public.profiles p on p.id=m.user_id
  where room=jnx_release.group_id()
    and (before_at is null or (m.created_at,m.id)<(before_at,before_id))
    and (only_ids is null or m.id=any(only_ids))
  union all
  select m.id,m.sender_id,coalesce(p.display_name,'JNX 成员'),p.username,m.content,m.created_at,
    jnx_release.mentions_me(m.content),null::jsonb
  from public.private_messages m join public.private_conversations r on r.id=m.conversation_id
  left join public.profiles p on p.id=m.sender_id where r.unique_id=room and room<>jnx_release.group_id()
    and (before_at is null or (m.created_at,m.id)<(before_at,before_id))
    and (only_ids is null or m.id=any(only_ids))
  order by created_at desc,id desc limit 41
$$;

create function jnx_release.row_json(msg jsonb) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('id',msg->>'id','sender_id',msg->'sender','display_name',msg->'display_name',
   'username',msg->'username','content',msg->'content','mentioned',msg->'mentioned','share',msg->'share',
   'at',to_char((msg->>'created_at')::timestamptz at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))
$$;

create function public.jnx2_chat_history(p_room uuid,p_before timestamptz default null,p_before_id bigint default null)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
 if not jnx_release.can_open(p_room) then raise insufficient_privilege; end if;
 return (with page as materialized (select * from jnx_release.rows_for(p_room,p_before,p_before_id,null))
  select jsonb_build_object(
   'items',coalesce((select jsonb_agg(jnx_release.row_json(to_jsonb(m)) order by m.created_at,m.id)
    from (select * from page order by created_at desc,id desc limit 40)m),'[]'::jsonb),
   'more',(select count(*)>40 from page),
   'cursor',coalesce((select max(seq) from jnx_release.events where room=p_room),0)::text,
   'read_id',coalesce(case when p_room=jnx_release.group_id() then (select max(id) from public.chat_messages)
    else (select max(m.id) from public.private_messages m join public.private_conversations r on r.id=m.conversation_id where r.unique_id=p_room)
    end,0)::text));
end $$;

create function public.jnx2_chat_delta(p_room uuid,p_after bigint)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
 if not jnx_release.can_open(p_room) then raise insufficient_privilege; end if;
 return (with delta as materialized (
   select seq,message_id from jnx_release.events where room=p_room and seq>p_after order by seq limit 41
 )
 select coalesce(jsonb_agg(jnx_release.row_json(to_jsonb(m))||jsonb_build_object('cursor',d.seq::text) order by d.seq),'[]'::jsonb)
 from delta d join jnx_release.rows_for(p_room,null,null,array(select message_id from delta)) m on m.id=d.message_id);
end $$;

create function public.jnx2_chat_rooms()
returns jsonb language sql stable security invoker set search_path='' as $$
 with me as (select auth.uid() id), data as (
  select jnx_release.group_id() as id,null::uuid as peer,'JNX 社区'::text as title,
   (select case when content like '[JNX_CODE_LAB_SHARE:%' then 'Code Lab 分享' else left(content,100) end
    from public.chat_messages order by created_at desc,id desc limit 1) as preview,
   (select count(*) from public.chat_messages m where m.id>coalesce(gr.last_id,0) and m.user_id<>me.id) as unread,
   (select count(*) from public.chat_mentions n where n.mentioned_user_id=me.id and not n.is_read) as mentions
  from me left join jnx_release.group_reads gr on gr.user_id=me.id where me.id is not null
  union all
  select r.unique_id,peer.id,coalesce(peer.display_name,'私聊'),latest.preview,
    (select count(*) from public.private_messages m where m.conversation_id=r.id and m.id>coalesce(rd.last_read_message_id,0) and m.sender_id<>me.id),
    (select count(*) from public.private_messages m where m.conversation_id=r.id and m.id>coalesce(rd.last_read_message_id,0) and m.sender_id<>me.id and jnx_release.mentions_me(m.content))
  from me join public.private_conversation_members mine on mine.user_id=me.id
  join public.private_conversations r on r.id=mine.conversation_id
  left join lateral (select p.id,p.display_name from public.private_conversation_members m join public.profiles p on p.id=m.user_id
    where m.user_id<>me.id and m.conversation_id=r.id order by m.joined_at,p.id limit 1) peer on true
  left join public.private_message_reads rd on rd.user_id=me.id and rd.conversation_id=r.id
  left join lateral (select left(content,100) as preview from public.private_messages
    where conversation_id=r.id order by created_at desc,id desc limit 1) latest on true
 )
 select coalesce(jsonb_agg(to_jsonb(data) order by (id<>jnx_release.group_id()),title,id),'[]'::jsonb) from data
$$;

create function public.jnx2_chat_open_dm(p_peer uuid) returns uuid
language plpgsql volatile security invoker set search_path='' as $$
declare legacy_id bigint; result uuid;
begin
 legacy_id:=public.create_private_conversation(p_peer);
 select unique_id into strict result from public.private_conversations where id=legacy_id;
 return result;
end $$;

create function jnx_release.send(p_room uuid,p_content text,p_nonce uuid) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); row_id bigint; existing jnx_release.requests; old_content text; conv bigint;
begin
 if actor is null or (p_room<>jnx_release.group_id() and not exists(
  select from public.private_conversations r join public.private_conversation_members m on m.conversation_id=r.id
  where r.unique_id=p_room and m.user_id=actor)) then raise insufficient_privilege; end if;
 if p_room is null or p_content is null or p_nonce is null or char_length(btrim(p_content)) not between 1 and 2000
  or btrim(p_content) like '[JNX_CODE_LAB_SHARE:%' then raise invalid_parameter_value; end if;
 perform pg_advisory_xact_lock(284525,hashtext(actor::text||p_nonce::text));
 if (select paused from jnx_release.runtime) then raise exception 'JNX 2.0 chat paused' using errcode='55000'; end if;
 select * into existing from jnx_release.requests where user_id=actor and nonce=p_nonce;
 if found then
  if existing.room<>p_room then raise invalid_parameter_value; end if;
  if p_room=jnx_release.group_id() then select content into old_content from public.chat_messages where id=existing.message_id;
  else select content into old_content from public.private_messages where id=existing.message_id; end if;
  if old_content is distinct from btrim(p_content) then raise invalid_parameter_value; end if;
  return existing.message_id::text;
 end if;
 if p_room=jnx_release.group_id() then
  insert into public.chat_messages(user_id,display_name,content)
   values(actor,coalesce((select display_name from public.profiles where id=actor),'JNX 成员'),btrim(p_content)) returning id into row_id;
 else
  select id into strict conv from public.private_conversations where unique_id=p_room;
  insert into public.private_messages(conversation_id,sender_id,content)
   values(conv,actor,btrim(p_content)) returning id into row_id;
 end if;
 insert into jnx_release.requests values(actor,p_nonce,p_room,row_id);
 return row_id::text;
end $$;
create function public.jnx2_chat_send(p_room uuid,p_content text,p_nonce uuid) returns text
language sql security invoker set search_path='' as $$select jnx_release.send(p_room,p_content,p_nonce)$$;

create function jnx_release.mark_read(p_room uuid,p_id bigint) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); conv bigint;
begin
 if actor is null then raise insufficient_privilege; end if;
 if p_room=jnx_release.group_id() then
  if not exists(select from public.chat_messages where id=p_id) then raise insufficient_privilege; end if;
  insert into jnx_release.group_reads values(actor,p_id) on conflict(user_id) do update
   set last_id=excluded.last_id where group_reads.last_id<excluded.last_id;
  update public.chat_mentions set is_read=true where mentioned_user_id=actor and message_id<=p_id and not is_read;
 else
  select r.id into conv from public.private_conversations r join public.private_conversation_members m on m.conversation_id=r.id
   where r.unique_id=p_room and m.user_id=actor;
  if conv is null or not exists(select from public.private_messages where conversation_id=conv and id=p_id) then
   raise insufficient_privilege;
  end if;
  insert into public.private_message_reads(conversation_id,user_id,last_read_message_id,updated_at)
    values(conv,actor,p_id,now()) on conflict(conversation_id,user_id) do update
    set last_read_message_id=excluded.last_read_message_id,updated_at=excluded.updated_at
    where private_message_reads.last_read_message_id is null or private_message_reads.last_read_message_id<excluded.last_read_message_id;
 end if;
end $$;
create function public.jnx2_chat_mark_read(p_room uuid,p_id bigint) returns void
language sql security invoker set search_path='' as $$select jnx_release.mark_read(p_room,p_id)$$;

create function jnx_release.can_join(topic text) returns boolean
language sql stable security invoker set search_path='' as $$
 select auth.uid() is not null and (
  topic='jnx.release.inbox.'||auth.uid()::text
  or topic='jnx.release.room.'||jnx_release.group_id()::text
  or exists(select from public.private_conversations r join public.private_conversation_members m on m.conversation_id=r.id
   where m.user_id=auth.uid() and topic='jnx.release.room.'||r.unique_id::text))
$$;
create policy jnx_release_realtime_receive on realtime.messages for select to authenticated
 using(extension='broadcast' and jnx_release.can_join((select realtime.topic())));
create policy jnx_release_realtime_member_guard on realtime.messages as restrictive for select to authenticated
 using(not starts_with(coalesce((select realtime.topic()),''),'jnx.release.')
  or (extension='broadcast' and jnx_release.can_join((select realtime.topic()))));
create policy jnx_release_realtime_anon_guard on realtime.messages as restrictive for select to anon
 using(not starts_with(coalesce((select realtime.topic()),''),'jnx.release.'));
create policy jnx_release_realtime_no_client on realtime.messages as restrictive for insert to anon,authenticated
 with check(not starts_with(coalesce((select realtime.topic()),''),'jnx.release.'));

create function jnx_release.emit(topic text) returns void language plpgsql security definer set search_path='' as $$
begin
 perform realtime.send('{"wake":true}'::jsonb,'wake',topic,true);
exception when others then
 raise warning 'JNX realtime wake skipped (SQLSTATE %)',SQLSTATE;
end $$;

create function jnx_release.capture_message() returns trigger
language plpgsql security definer set search_path='' as $$
declare room uuid; recipient uuid;
begin
 if tg_table_name='chat_messages' then room:=jnx_release.group_id();
 else select unique_id into strict room from public.private_conversations where id=new.conversation_id; end if;
 perform pg_advisory_xact_lock(284525,0);
 insert into jnx_release.events(room,message_id) values(room,new.id);
 if not (select paused from jnx_release.runtime) then
  perform jnx_release.emit('jnx.release.room.'||room::text);
  if tg_table_name='private_messages' then
   for recipient in select user_id from public.private_conversation_members where conversation_id=new.conversation_id loop
    perform jnx_release.emit('jnx.release.inbox.'||recipient::text);
   end loop;
  end if;
 end if;
 return new;
end $$;
create trigger jnx2_capture_group_message after insert on public.chat_messages
 for each row execute function jnx_release.capture_message();
create trigger jnx2_capture_private_message after insert on public.private_messages
 for each row execute function jnx_release.capture_message();

revoke all on all functions in schema jnx_release from public,anon,authenticated;
grant execute on function jnx_release.group_id(),jnx_release.can_open(uuid),jnx_release.mentions_me(text),
 jnx_release.rows_for(uuid,timestamptz,bigint,bigint[]),jnx_release.row_json(jsonb),jnx_release.send(uuid,text,uuid),
 jnx_release.mark_read(uuid,bigint),jnx_release.can_join(text) to authenticated;
revoke all on function public.jnx2_chat_history(uuid,timestamptz,bigint),public.jnx2_chat_delta(uuid,bigint),
 public.jnx2_chat_rooms(),public.jnx2_chat_open_dm(uuid),public.jnx2_chat_send(uuid,text,uuid),public.jnx2_chat_mark_read(uuid,bigint)
 from public,anon,authenticated;
grant execute on function public.jnx2_chat_history(uuid,timestamptz,bigint),public.jnx2_chat_delta(uuid,bigint),
 public.jnx2_chat_rooms(),public.jnx2_chat_open_dm(uuid),public.jnx2_chat_send(uuid,text,uuid),public.jnx2_chat_mark_read(uuid,bigint)
 to authenticated;
notify pgrst,'reload schema';
commit;
