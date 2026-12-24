-- Synthetic Alpha 0.2c only. Production chat tables are separate.
begin;
create schema jnx_chat;
revoke all on schema jnx_chat from public;
grant usage on schema jnx_chat to authenticated;
alter default privileges in schema jnx_chat revoke execute on functions from public;

create table jnx_chat.rooms (
  id uuid primary key default gen_random_uuid(),
  member_a uuid references public.profiles(id),
  member_b uuid references public.profiles(id),
  unique (member_a, member_b),
  check ((member_a is null and member_b is null) or
    (member_a is not null and member_b is not null and member_a < member_b))
);
insert into jnx_chat.rooms (id) values ('00000000-0000-0000-0000-000000000001');

create table jnx_chat.messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references jnx_chat.rooms(id),
  sender_id uuid not null references public.profiles(id),
  content text not null check (char_length(btrim(content)) between 1 and 2000),
  created_at timestamptz not null default clock_timestamp(),
  nonce uuid not null,
  unique (sender_id, nonce)
);
create index chat_history on jnx_chat.messages (room_id, created_at desc, id desc);
create index chat_delta on jnx_chat.messages (room_id, id);
create table jnx_chat.reads (
  room_id uuid not null references jnx_chat.rooms(id),
  user_id uuid not null references public.profiles(id),
  last_id bigint not null references jnx_chat.messages(id),
  primary key (room_id, user_id)
);
create table jnx_chat.mentions (
  message_id bigint not null references jnx_chat.messages(id),
  mentioned_user_id uuid not null references public.profiles(id),
  primary key (message_id, mentioned_user_id)
);
create table jnx_chat.shares (
  id bigint primary key,
  user_id uuid not null references public.profiles(id),
  question text not null,
  answer text not null,
  note text
);
create table jnx_chat.runtime (paused boolean not null);
insert into jnx_chat.runtime values (false);

alter table jnx_chat.rooms enable row level security;
alter table jnx_chat.messages enable row level security;
alter table jnx_chat.reads enable row level security;
alter table jnx_chat.mentions enable row level security;
alter table jnx_chat.shares enable row level security;
alter table jnx_chat.runtime enable row level security;
grant select on jnx_chat.rooms, jnx_chat.messages, jnx_chat.reads, jnx_chat.mentions, jnx_chat.shares to authenticated;
create policy chat_room_member on jnx_chat.rooms for select to authenticated
  using ((select auth.uid()) is not null and (member_a is null or (select auth.uid()) in (member_a,member_b)));
create policy chat_message_member on jnx_chat.messages for select to authenticated
  using (exists(select from jnx_chat.rooms r where r.id=room_id));
create policy chat_own_reads on jnx_chat.reads for select to authenticated
  using (user_id=(select auth.uid()) and exists(select from jnx_chat.rooms r where r.id=room_id));
create policy chat_own_mentions on jnx_chat.mentions for select to authenticated
  using (mentioned_user_id=(select auth.uid()) and exists(select from jnx_chat.messages m where m.id=message_id));
create policy chat_member_shares on jnx_chat.shares for select to authenticated using ((select auth.uid()) is not null);

create function jnx_chat.message_json(m jnx_chat.messages)
returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'id',m.id::text,'sender_id',m.sender_id,'display_name',p.display_name,'username',p.username,
    'content',m.content,'at',to_char(m.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'mentioned',exists(select from jnx_chat.mentions n where n.message_id=m.id and n.mentioned_user_id=auth.uid()),
    'share',(select jsonb_build_object('question',s.question,'answer',s.answer,'note',s.note)
      from jnx_chat.shares s
      where m.room_id='00000000-0000-0000-0000-000000000001'
        and s.user_id=m.sender_id and m.content='[JNX_CODE_LAB_SHARE:'||s.id||']'
        and m.content ~ '^\[JNX_CODE_LAB_SHARE:[0-9]+\]$')
  ) from public.profiles p where p.id=m.sender_id
$$;
grant execute on function jnx_chat.message_json(jnx_chat.messages) to authenticated;

create function public.jnx_chat_can_open(p_room uuid)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists(select from jnx_chat.rooms where id=p_room)
$$;

create function public.jnx_chat_history(p_room uuid,p_before timestamptz default null,p_before_id bigint default null)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
  if not public.jnx_chat_can_open(p_room) then raise insufficient_privilege; end if;
  return (with page as materialized (
    select m.* from jnx_chat.messages m
    where m.room_id=p_room and (p_before is null or (m.created_at,m.id)<(p_before,p_before_id))
    order by m.created_at desc,m.id desc limit 41
  )
  select jsonb_build_object(
    'items',coalesce((select jsonb_agg(jnx_chat.message_json(p) order by p.created_at,p.id)
      from (select * from page order by created_at desc,id desc limit 40) p),'[]'::jsonb),
    'more',(select count(*)>40 from page),
    'cursor',(select coalesce(max(id),0)::text from jnx_chat.messages where room_id=p_room)));
end $$;

create function public.jnx_chat_delta(p_room uuid,p_after bigint)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
  if not public.jnx_chat_can_open(p_room) then raise insufficient_privilege; end if;
  return (select coalesce(jsonb_agg(jnx_chat.message_json(m) order by m.id),'[]'::jsonb)
    from (select * from jnx_chat.messages where room_id=p_room and id>p_after order by id limit 41) m);
end $$;

create function public.jnx_chat_rooms()
returns jsonb language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',r.id,'peer',case when r.member_a=auth.uid() then r.member_b else r.member_a end,
    'title',coalesce(p.display_name,'JNX 社区'),
    'preview',case when latest.content like '[JNX_CODE_LAB_SHARE:%' then 'Code Lab 分享' else latest.content end,
    'unread',(select count(*) from jnx_chat.messages m where m.room_id=r.id and m.id>coalesce(rd.last_id,0) and m.sender_id<>auth.uid()),
    'mentions',(select count(*) from jnx_chat.mentions n join jnx_chat.messages m on m.id=n.message_id
      where m.room_id=r.id and m.id>coalesce(rd.last_id,0) and n.mentioned_user_id=auth.uid())
  ) order by (r.member_a is not null),latest.id desc nulls last,r.id),'[]'::jsonb)
  from jnx_chat.rooms r
  left join public.profiles p on p.id=case when r.member_a=auth.uid() then r.member_b else r.member_a end
  left join jnx_chat.reads rd on rd.room_id=r.id and rd.user_id=auth.uid()
  left join lateral(select m.id,left(m.content,100) as content from jnx_chat.messages m where m.room_id=r.id order by id desc limit 1) latest on true
$$;

-- Mutations only accept the caller's Auth UUID. Lock placement makes emitted IDs commit-ordered.
create function jnx_chat.open_dm(p_peer uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result uuid;
begin
  if actor is null or actor=p_peer or p_peer is null or not exists(select from public.profiles where id=p_peer) then
    raise insufficient_privilege;
  end if;
  perform pg_advisory_xact_lock(284522, 1);
  if (select paused from jnx_chat.runtime) then raise exception 'chat paused' using errcode='55000'; end if;
  insert into jnx_chat.rooms(member_a,member_b) values(least(actor,p_peer),greatest(actor,p_peer))
    on conflict(member_a,member_b) do nothing returning id into result;
  if result is null then select id into result from jnx_chat.rooms
    where member_a=least(actor,p_peer) and member_b=greatest(actor,p_peer); end if;
  perform pg_notify('jnx_chat_events','');
  return result;
end $$;

create function jnx_chat.send(p_room uuid,p_content text,p_nonce uuid)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); room jnx_chat.rooms; result bigint; existing jnx_chat.messages;
begin
  select * into room from jnx_chat.rooms where id=p_room;
  if actor is null or room.id is null or (room.member_a is not null and actor not in (room.member_a,room.member_b))
    or not exists(select from public.profiles where id=actor) then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(284522, 1);
  if (select paused from jnx_chat.runtime) then raise exception 'chat paused' using errcode='55000'; end if;
  if p_content is null or char_length(btrim(p_content)) not between 1 and 2000 or p_nonce is null
     or btrim(p_content) like '[JNX_CODE_LAB_SHARE:%' then raise invalid_parameter_value; end if;
  select * into existing from jnx_chat.messages where sender_id=actor and nonce=p_nonce;
  if found then
    if existing.room_id<>p_room or existing.content<>btrim(p_content) then raise invalid_parameter_value; end if;
    return existing.id::text;
  end if;
  insert into jnx_chat.messages(room_id,sender_id,content,nonce)
    values(p_room,actor,btrim(p_content),p_nonce) returning id into result;
  insert into jnx_chat.mentions(message_id,mentioned_user_id)
    select distinct result,p.id from public.profiles p
    join regexp_matches(btrim(p_content),'(^|[^a-z0-9_.@-])@([a-z0-9_.-]{3,20})(?![a-z0-9_.-])','gi') token
      on lower(p.username)=lower(token[2])
    where p.id<>actor and (room.member_a is null or p.id in (room.member_a,room.member_b));
  perform pg_notify('jnx_chat_events','');
  return result::text;
end $$;

create function jnx_chat.mark_read(p_room uuid,p_id bigint)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if actor is null or not exists(select from jnx_chat.rooms r where r.id=p_room and
    (r.member_a is null or actor in (r.member_a,r.member_b))) or
    not exists(select from jnx_chat.messages m where m.room_id=p_room and m.id=p_id) then
    raise insufficient_privilege;
  end if;
  insert into jnx_chat.reads(room_id,user_id,last_id) values(p_room,actor,p_id)
    on conflict(room_id,user_id) do update set last_id=excluded.last_id
    where reads.last_id<excluded.last_id;
  if found then perform pg_notify('jnx_chat_events',''); end if;
end $$;

revoke all on function jnx_chat.message_json(jnx_chat.messages),jnx_chat.open_dm(uuid),jnx_chat.send(uuid,text,uuid),jnx_chat.mark_read(uuid,bigint) from public,anon;
grant execute on function jnx_chat.open_dm(uuid),jnx_chat.send(uuid,text,uuid),jnx_chat.mark_read(uuid,bigint) to authenticated;
create function public.jnx_chat_open_dm(p_peer uuid) returns uuid
language sql security invoker set search_path='' as $$select jnx_chat.open_dm(p_peer)$$;
create function public.jnx_chat_send(p_room uuid,p_content text,p_nonce uuid) returns text
language sql security invoker set search_path='' as $$select jnx_chat.send(p_room,p_content,p_nonce)$$;
create function public.jnx_chat_mark_read(p_room uuid,p_id bigint) returns void
language sql security invoker set search_path='' as $$select jnx_chat.mark_read(p_room,p_id)$$;
revoke all on function public.jnx_chat_can_open(uuid),public.jnx_chat_history(uuid,timestamptz,bigint),
  public.jnx_chat_delta(uuid,bigint),public.jnx_chat_rooms(),public.jnx_chat_open_dm(uuid),
  public.jnx_chat_send(uuid,text,uuid),public.jnx_chat_mark_read(uuid,bigint) from public,anon,authenticated;
grant execute on function public.jnx_chat_can_open(uuid),public.jnx_chat_history(uuid,timestamptz,bigint),
  public.jnx_chat_delta(uuid,bigint),public.jnx_chat_rooms(),public.jnx_chat_open_dm(uuid),
  public.jnx_chat_send(uuid,text,uuid),public.jnx_chat_mark_read(uuid,bigint) to authenticated;
notify pgrst, 'reload schema';
commit;
