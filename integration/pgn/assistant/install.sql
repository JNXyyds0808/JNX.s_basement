-- Run once only after preflight and approval. The private bucket is declared in
-- bucket.sql. There is no prebound assistant.
begin;
create schema pgn_private;
revoke all on schema pgn_private from public,anon,authenticated;
create table pgn_private.config(
 singleton boolean primary key default true check(singleton),
 active boolean not null default false,
 worker uuid unique references auth.users(id),
 assigned_at timestamptz,
 check ((worker is null)=(assigned_at is null))
);
insert into pgn_private.config default values;
create table pgn_private.batch(
 id uuid primary key default gen_random_uuid(), member uuid not null references auth.users(id),
 request uuid not null, unique(member,request),
 created timestamptz not null default now(), version int not null default 1,
 consent_version text not null default 'pgn-originals-1',consented_at timestamptz not null default now(),
 status text not null default 'draft' check(status in ('draft','queued','working','review','exception','approved','rejected','withdrawn')),
 info jsonb not null, holder uuid, lease_session uuid, expires timestamptz,
 folder text, note text, verdict text,
 check ((status='working')=(expires is not null and holder is not null and lease_session is not null))
);
create unique index pgn_folder_unique on pgn_private.batch(folder) where folder is not null;
create index pgn_queue on pgn_private.batch(status,created);
create table pgn_private.file(
 id uuid primary key default gen_random_uuid(), batch uuid not null references pgn_private.batch(id),
 idx integer not null, label text not null, bytes int not null check(bytes between 1 and 12582912),
 mime text not null check(mime in ('image/jpeg','image/png','image/webp')),
 unique(batch,idx)
);
create table pgn_private.log(
 seq bigint generated always as identity primary key, happened timestamptz not null default clock_timestamp(),
 actor uuid, task uuid, action text not null, revision integer
);
alter table pgn_private.config enable row level security;
alter table pgn_private.batch enable row level security;
alter table pgn_private.file enable row level security;
alter table pgn_private.log enable row level security;
revoke all on all tables in schema pgn_private from public,anon,authenticated;
revoke all on all sequences in schema pgn_private from public,anon,authenticated;
-- Operator invocation only. An exact Auth identity, creation timestamp and login
-- must match. A guest flag can veto an assignment but cannot grant one.
create function pgn_private.assign(candidate uuid, login_name text, registered timestamptz)
returns void language plpgsql set search_path='' as $$
begin
 perform 1 from pgn_private.config where worker is null for update;
 if not found or not exists(
  select from auth.users u join public.profiles p on p.id=u.id
  where u.id=candidate and u.created_at=registered and u.last_sign_in_at is not null
  and login_name~'^[a-z0-9_.-]{3,20}$' and lower(p.username)=login_name and lower(u.email)=login_name||'@jnx.local'
  and u.deleted_at is null and u.is_anonymous is false and (u.banned_until is null or u.banned_until<=now())
  and coalesce(u.raw_user_meta_data->>'jnx_needs_password','false')='false'
  and not exists(select from jnx05.control where owner_id=candidate)
  and not exists(select from jnx_security.announcement_admins where user_id=candidate)
  and not exists(select from jnx05.reviewers where member=candidate)
 ) then raise exception '请核对独立普通账号或先撤销旧绑定';end if;
 update pgn_private.config set worker=candidate,assigned_at=clock_timestamp();
 insert into pgn_private.log(actor,action) values(candidate,'bound');
end$$;
create function pgn_private.unassign() returns void language plpgsql set search_path='' as $$
declare old_id uuid;
begin
 select worker into old_id from pgn_private.config for update;
 update pgn_private.config set worker=null,assigned_at=null,active=false;
 with changed as (
  update pgn_private.batch set status='queued',version=version+1,holder=null,lease_session=null,expires=null
  where status='working' returning id,version)
 insert into pgn_private.log(actor,task,action,revision) select old_id,id,'released',version from changed;
 insert into pgn_private.log(actor,action) values(old_id,'unbound');
end$$;

-- Check the live Auth session on every call, including downloads. A session
-- created before a new binding cannot inherit the new privilege.
create function pgn_private.actor() returns text language sql stable security definer set search_path='' as $$
 select case
  when c.worker=u.id then case when s.created_at>=c.assigned_at then 'assistant' else 'relogin' end
  when u.id=z.owner_id then 'owner' else 'member' end
 from auth.users u join auth.sessions s on s.user_id=u.id
 join public.profiles p on p.id=u.id cross join pgn_private.config c cross join jnx05.control z
 where u.id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
 and (s.not_after is null or s.not_after>now()) and u.deleted_at is null and u.is_anonymous is false
 and (u.banned_until is null or u.banned_until<=now()) and c.active
$$;

-- Only the reserved original can be inserted. A restrictive fence also applies
-- to unrelated pre-existing permissive policies. No client can mint a read URL.
create function pgn_private.uploadable(object_name text) returns boolean
language sql stable security definer set search_path='' as $$
 select pgn_private.actor() in ('member','owner') and exists(
  select from pgn_private.file f join pgn_private.batch b on b.id=f.batch
  where b.member=auth.uid() and b.status='draft' and b.created>now()-interval '2 hours'
    and object_name=b.id::text||'/'||f.id::text)
$$;
grant usage on schema pgn_private to authenticated;
revoke all on all functions in schema pgn_private from public,anon,authenticated;
grant execute on function pgn_private.uploadable(text) to authenticated;
create policy pgn_no_direct_reads on storage.objects as restrictive for select to public using(bucket_id<>'jnx-pgn-inbox');
create policy pgn_no_direct_updates on storage.objects as restrictive for update to public
 using(bucket_id<>'jnx-pgn-inbox') with check(bucket_id<>'jnx-pgn-inbox');
create policy pgn_no_direct_deletes on storage.objects as restrictive for delete to public using(bucket_id<>'jnx-pgn-inbox');
create policy pgn_no_public_uploads on storage.objects as restrictive for insert to anon with check(bucket_id<>'jnx-pgn-inbox');
create policy pgn_limit_uploads on storage.objects as restrictive for insert to authenticated
 with check(bucket_id<>'jnx-pgn-inbox' or pgn_private.uploadable(name));
create policy pgn_add on storage.objects for insert to authenticated
 with check(bucket_id='jnx-pgn-inbox' and pgn_private.uploadable(name));

create function pgn_private.reserve(u uuid, payload jsonb) returns jsonb language plpgsql set search_path='' as $$
declare info jsonb:=payload->'info'; docs jsonb:=payload->'files'; req uuid:=(payload->>'request')::uuid;
 d jsonb; k int:=0; item pgn_private.batch; total bigint; a jsonb;
begin
 if not coalesce(jsonb_typeof(info)='object' and jsonb_typeof(docs)='array' and req is not null and
  jsonb_array_length(docs) between 1 and 12 and info->>'category' in ('street','shop-exterior','shop-interior') and
  (info->>'category'<>'shop-interior' or info->'interiorPermissionConfirmed'='true'::jsonb) and
  payload->'consent'='true'::jsonb and length(coalesce(info->>'note',''))<=500 and
  (info->>'lon')::numeric between -73.779 and -73.687 and (info->>'lat')::numeric between 40.760 and 40.839 and
  (info->>'heading' is null or ((info->>'heading')::numeric>=0 and (info->>'heading')::numeric<360)) and
  jsonb_typeof(info->'targets')='array' and jsonb_array_length(info->'targets') between 1 and 80 and
  not exists(select from jsonb_array_elements_text(info->'targets') t where t is null or t!~'^[BR]-[0-9A-F]{10}$') and
  jsonb_typeof(info->'photoDirections')='array' and jsonb_array_length(info->'photoDirections')<=jsonb_array_length(docs),false)
 then raise exception '请核对照片授权、分组、方向、站位和拍摄对象';end if;
 for a in select value from jsonb_array_elements(info->'photoDirections') loop
  if jsonb_typeof(a)<>'object' or length(coalesce(a->>'reference',''))>120 or
    (a->>'heading' is not null and (a->>'heading')::numeric not in(0,45,90,135,180,225,270,315))
  then raise exception '请核对逐张方向';end if;
 end loop;
 perform pg_advisory_xact_lock(2881507);
 select * into item from pgn_private.batch where member=u and request=req;
 if found then
  if item.status<>'draft' or item.info<>info or
    (select jsonb_agg(jsonb_build_object('label',label,'bytes',bytes,'mime',mime) order by idx)
     from pgn_private.file where batch=item.id) is distinct from docs
  then raise exception '已提交或重试内容发生变化';end if;
 else
  if (select count(*) from pgn_private.batch where member=u and created>now()-interval '24 hours')>=12
    then raise exception '已达到今日试点上限';end if;
  -- Hold the full slot for two hours. Afterwards count only retained objects.
  select coalesce(sum(case when b.status='draft' and b.created>now()-interval '2 hours' then 12582912
   when o.name is not null then coalesce((o.metadata->>'size')::bigint,12582912) else 0 end),0) into total
   from pgn_private.file f join pgn_private.batch b on b.id=f.batch
   left join storage.objects o on o.bucket_id='jnx-pgn-inbox' and o.name=b.id::text||'/'||f.id::text;
  insert into pgn_private.batch(member,request,info) values(u,req,info) returning * into item;
  for d in select value from jsonb_array_elements(docs) loop
   k:=k+1;
   if coalesce(length(d->>'label'),0) not between 1 and 120 or (d->>'label')~'[[:cntrl:]/\\]'
    then raise exception '请核对文件名';end if;
   total:=total+12582912;
   if total>157286400 then raise exception '试点暂存额度不足';end if;
   insert into pgn_private.file(batch,idx,label,bytes,mime) values(item.id,k,d->>'label',(d->>'bytes')::int,d->>'mime');
  end loop;
  insert into pgn_private.log(actor,task,action,revision) values(u,item.id,'reserve',item.version);
 end if;
 return jsonb_build_object('id',item.id,'files',(select jsonb_agg(jsonb_build_object(
  'id',f.id,'stored',exists(select from storage.objects o where o.bucket_id='jnx-pgn-inbox' and o.name=item.id::text||'/'||f.id::text)
 ) order by idx) from pgn_private.file f where f.batch=item.id));
end$$;
revoke all on function pgn_private.reserve(uuid,jsonb) from public,anon,authenticated;

create function pgn_private.dispatch(op text,body jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); sid uuid:=(auth.jwt()->>'session_id')::uuid; kind text;
 t pgn_private.batch; f pgn_private.file; reply jsonb;
 words text:=btrim(body->>'note'); verdict text:=btrim(body->>'review');
begin
 if u is null or body is null or jsonb_typeof(body)<>'object' or octet_length(body::text)>20000
 then raise exception '请登录并检查请求';end if;
 perform 1 from pgn_private.config for share;
 kind:=pgn_private.actor();
 if op='list' then
  if kind is null or kind not in ('assistant','owner') then
   return jsonb_build_object('role',coalesce(kind,'disabled'),'rows','[]'::jsonb);
  end if;
  with candidates as (
   select b.*,coalesce(b.status='working' and b.holder=u and b.lease_session=sid and b.expires>clock_timestamp(),false) as mine
   from pgn_private.batch b
   where (kind='owner' and b.status not in ('withdrawn','draft'))
    or (kind='assistant' and b.status in ('queued','working') and b.member<>u)
   order by case when b.status in ('review','exception') then 0 when b.status in ('working','queued') then 1 else 2 end,
    case when b.status in ('approved','rejected') then -extract(epoch from b.created) else extract(epoch from b.created) end
   limit 200
  ) select coalesce(jsonb_agg(jsonb_build_object(
    'id',b.id,'version',b.version,'status',b.status,'created',b.created,'mine',b.mine,'expires',b.expires,
    'nfiles',(select count(*) from pgn_private.file x where x.batch=b.id),
    'info',case when kind='owner' or b.mine then b.info else jsonb_build_object('category',b.info->>'category') end,
    'files',case when kind='owner' or b.mine then (select jsonb_agg(jsonb_build_object('id',x.id,'label',x.label) order by x.idx)
     from pgn_private.file x where x.batch=b.id) else '[]'::jsonb end,
    'folder',case when kind='owner' then b.folder end,'note',case when kind='owner' then b.note end,
    'review',case when kind='owner' then b.verdict end
  )), '[]'::jsonb) into reply from candidates b;
  return jsonb_build_object('role',kind,'rows',reply);
 end if;
 if kind is null or kind='relogin' then raise exception '未开放或需重新登录';end if;
 if op='reserve' and kind in ('owner','member') then return pgn_private.reserve(u,body);end if;
 if op='history' and kind in ('owner','member') then
  select coalesce(jsonb_agg(to_jsonb(r) order by created desc),'[]'::jsonb) into reply from
   (select id,created,status,version,b.verdict as review from pgn_private.batch b where member=u order by created desc limit 100) r;
  return reply;
 end if;
 select * into t from pgn_private.batch where id=(body->>'id')::uuid for update;
 if not found or t.status='withdrawn' then raise exception '任务不可用';end if;
 if op='photo' then
  if kind='owner' and t.status<>'draft' or (kind='assistant' and t.status='working' and
   t.member<>u and t.holder=u and t.lease_session=sid and t.expires>clock_timestamp()) then
    select * into strict f from pgn_private.file where batch=t.id and id=(body->>'file')::uuid;
    insert into pgn_private.log(actor,task,action,revision) values(u,t.id,'photo:'||f.id,t.version);
    return jsonb_build_object('path',t.id::text||'/'||f.id::text,'mime',f.mime,'bytes',f.bytes);
  end if;
  raise exception '任务不可用';
 end if;
 if op='finish' and t.status='queued' and t.member=u then return 'true'::jsonb;end if;
 if op<>'finish' and (body->>'version')::int is distinct from t.version then raise exception '任务状态已变化，请刷新';end if;
 if op='finish' and kind in ('member','owner') and t.member=u and t.status='draft' then
   if not exists(select from pgn_private.file where batch=t.id) or exists(
    select from pgn_private.file x where x.batch=t.id and not exists(
     select from storage.objects o where o.bucket_id='jnx-pgn-inbox' and o.name=t.id::text||'/'||x.id::text
     and (o.metadata->>'size')::bigint=x.bytes and o.metadata->>'mimetype'=x.mime))
   then raise exception '原图未完整到达';end if;
   t.status:='queued';
 elsif op='withdraw' and t.member=u and kind in ('member','owner') then
   t.status:='withdrawn';t.info:='{}';t.note:=null;t.verdict:=null;
   update pgn_private.file set label='withdrawn' where batch=t.id;
 elsif op='claim' and kind='assistant' and t.member<>u and
  (t.status='queued' or (t.status='working' and t.expires<=clock_timestamp())) then
   t.status:='working';t.holder:=u;t.lease_session:=sid;t.expires:=clock_timestamp()+interval '30 minutes';
 elsif op in ('submit','issue') and kind='assistant' and t.member<>u and t.status='working' and
  t.holder=u and t.lease_session=sid and t.expires>clock_timestamp() then
   if coalesce(length(words),0) not between 1 and 800 then raise exception '请填写处理说明';end if;
   t.note:=words;
   if op='submit' then
    if coalesce(body->>'folder','')!~'^[A-Za-z0-9_-]{10,180}$' then raise exception '请核对归档目录';end if;
    t.folder:=body->>'folder';t.status:='review';
   else t.status:='exception';end if;
 elsif op='decide' and kind='owner' and t.status in ('review','exception') then
   if coalesce(length(verdict),0) not between 1 and 800 or coalesce(body->>'result','') not in ('approved','rejected','queued')
     or (body->>'result'='approved' and (t.folder is null or t.status<>'review')) then raise exception '请核对审核结果';end if;
   t.status:=body->>'result';t.verdict:=verdict;
   if t.status='queued' then t.folder:=null;t.note:=null;end if;
 else raise exception '任务不可用';end if;
 if t.status<>'working' then t.holder:=null;t.lease_session:=null;t.expires:=null;end if;
 update pgn_private.batch set status=t.status,holder=t.holder,lease_session=t.lease_session,
  expires=t.expires,folder=t.folder,note=t.note,verdict=t.verdict,info=t.info,version=t.version+1 where id=t.id;
 insert into pgn_private.log(actor,task,action,revision) values(u,t.id,op||':'||t.status,t.version+1);
 return 'true'::jsonb;
end$$;
revoke all on function pgn_private.dispatch(text,jsonb) from public,anon,authenticated;
grant execute on function pgn_private.dispatch(text,jsonb) to authenticated;
create function public.pgn_desk(op text,body jsonb default '{}'::jsonb)
 returns jsonb language sql security invoker set search_path='' as $$
 select pgn_private.dispatch(op,body)
$$;
revoke all on function public.pgn_desk(text,jsonb) from public,anon,authenticated;
grant execute on function public.pgn_desk(text,jsonb) to authenticated;
commit;
