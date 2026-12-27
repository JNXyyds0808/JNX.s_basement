-- Additive, transactional. The 0.5 ledger remains the only source of balances.
begin;
create schema jnx06;
revoke all on schema jnx06 from public,anon,authenticated;
create table jnx06.settings(
 singleton boolean primary key default true check(singleton),active boolean not null default true,
 budget int not null default 0 check(budget between 0 and 1000000),version int not null default 0
);
insert into jnx06.settings default values;
create table jnx06.daily(
 member uuid, day date, last_ping timestamptz, seconds integer not null default 0,
 messages int not null default 0, posts int not null default 0 check(posts between 0 and 2),
 activity int generated always as ((case when seconds>=900 then 10 else 0 end)+
 (case when messages>=3 then 5 else 0 end)+(case when posts>=1 then 10 else 0 end)) stored,
 primary key(member,day)
);
create table jnx06.chests(
 member uuid, period date, kind text check(kind in ('first','second','week')),amount int not null check(amount>0),
 event uuid unique not null default gen_random_uuid(),credited timestamptz, automatic boolean,
 primary key(member,period,kind)
);
create index due_rewards on jnx06.chests(period,member) where credited is null;
create table jnx06.receipts(member uuid,request uuid,op text not null,fingerprint text not null,result jsonb,created timestamptz default now(),primary key(member,request));
create table jnx06.aliases(member uuid,target uuid references public.profiles(id),name text not null check(length(name) between 1 and 30),primary key(member,target),check(member<>target));
create table jnx06.posts(id bigint generated always as identity primary key,member uuid not null,
 title text not null check(length(title) between 1 and 80), body text not null check(length(body) between 1 and 2000),
 images uuid[] not null check(cardinality(images) between 1 and 9),created timestamptz not null default now());
create index author_feed on jnx06.posts(member,id desc);
create table jnx06.comments(id bigint generated always as identity primary key,post bigint not null references jnx06.posts,member uuid not null,body text not null check(length(body) between 1 and 500),created timestamptz not null default now());
create index comments_by_post on jnx06.comments(post,id);
create index comments_by_author on jnx06.comments(member,created);
create table jnx06.likes(post bigint references jnx06.posts, member uuid,primary key(post,member));
create table jnx06.files(id uuid primary key default gen_random_uuid(),member uuid not null,kind text not null check(kind in ('moments','shop')),
 created timestamptz not null default now(),post bigint references jnx06.posts);
create index file_budget on jnx06.files(member,created);
create table jnx06.goods(id uuid primary key,name text not null check(length(name) between 1 and 70),description text not null check(length(description)<=500),
 price int not null check(price between 1 and 100000),image uuid references jnx06.files,enabled boolean not null,position int not null);
do $$declare t regclass;begin
 for t in select oid from pg_class where relnamespace='jnx06'::regnamespace and relkind='r' loop
   execute format('alter table %s enable row level security',t);
 end loop;
end$$;
revoke all on all tables in schema jnx06 from public,anon,authenticated;
revoke all on all sequences in schema jnx06 from public,anon,authenticated;
create function jnx06.enabled() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select active from jnx06.settings),false)
$$;
create function jnx06.member_ok() returns boolean language sql stable security definer set search_path='' as $$
 select jnx06.enabled() and exists(select from public.profiles p join auth.users u on p.id=u.id where u.id=auth.uid()
 and not coalesce(u.is_anonymous,false) and u.deleted_at is null and (u.banned_until is null or u.banned_until<now()))
$$;
create function jnx06.monday(d date) returns date language sql immutable set search_path='' as $$
 select d - (extract(isodow from d)::int - 1)
$$;
-- Record entitlements at threshold crossing. There is no client-supplied duration, score or date.
create function jnx06.record_day(u uuid,d date) returns void language plpgsql set search_path='' as $$
declare a int;w date:=jnx06.monday(d);
begin
 select activity into a from jnx06.daily where member=u and day=d;
 if a>=9 then
 insert into jnx06.chests(member,period,kind,amount) values(u,d,'first',5) on conflict do nothing;end if;
 if a>=17 then insert into jnx06.chests(member,period,kind,amount) values(u,d,'second',10) on conflict do nothing;end if;
 if (select sum(activity) from jnx06.daily where member=u and day between w and w+6)>=117 then
  insert into jnx06.chests(member,period,kind,amount) values(u,w,'week',20) on conflict do nothing;
 end if;
end$$;
-- Serialize on the same per-wallet lock as 0.5. Scheduled jobs have no auth.uid().
create function jnx06.credit(u uuid,d date,k text,auto boolean) returns void language plpgsql set search_path='' as $$
declare c jnx06.chests; bal bigint;
begin
 perform pg_advisory_xact_lock(hashtextextended(u::text,2));
 update jnx06.chests set credited=now(),automatic=auto where member=u and period=d and kind=k and credited is null returning * into c;
 if not found then return;end if;
 select coalesce(sum(delta),0) into bal from jnx05.ledger where member=u;
 insert into jnx05.ledger(member,actor,event,kind,label,delta,balance)
 values(u,u,c.event,'activity',case when k='week' then '周活跃礼包' when k='first' then '日活跃宝箱一' else '日活跃宝箱二' end||
   case when auto then ' · 自动领取' else '' end,c.amount,bal+c.amount);
end$$;
create function jnx06.settle_due(only_member uuid default null) returns void language plpgsql security definer set search_path='' as $$
declare c record;d date:=(now() at time zone 'UTC')::date;
begin
 if not jnx06.enabled() then return;end if;
 for c in select member,period,kind from jnx06.chests where credited is null and (only_member is null or member=only_member)
   and period < case when kind='week' then jnx06.monday(d) else d end order by member,period,kind
 loop perform jnx06.credit(c.member,c.period,c.kind,true);end loop;
end$$;
-- Count only successful inserts by the authenticated sender. No message content is copied.
create function jnx06.sent() returns trigger language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'UTC')::date;
begin
 if not jnx06.enabled() or u is null then return new;end if;
 if tg_table_name='chat_messages' then
   if new.user_id is distinct from u then return new;end if;
 else
   if new.sender_id is distinct from u then return new;end if;
 end if;
 if nullif(trim(new.content),'') is null then return new;end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,6));
 insert into jnx06.daily(member,day,messages) values(u,d,1)
 on conflict(member,day) do update set messages=jnx06.daily.messages+1 where jnx06.daily.messages<3;
 if found then perform jnx06.record_day(u,d);end if;
 return new;
exception when others then
 -- A failed task counter must never interrupt chat. The log has no message body or account information.
 raise warning 'JNX daily task update failed (%)',sqlstate;
 return new;
end$$;
create trigger jnx06_group_insert after insert on public.chat_messages for each row execute function jnx06.sent();
create trigger jnx06_dm_insert after insert on public.private_messages for each row execute function jnx06.sent();
-- Media is private. Only authenticated users with a server-created reservation can add an object.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('jnx-community-v1','jnx-community-v1',false,3145728,array['image/jpeg','image/webp']);
create function jnx06.path_allowed(path text,writing boolean) returns boolean language sql stable security definer set search_path='' as $$
 select jnx06.member_ok() and exists(select from jnx06.files f
 where f.id::text=split_part(path,'/',2) and path=f.member::text||'/'||f.id::text
 and (case when writing then f.member=auth.uid() and f.created>now()-interval '30 minutes' and f.post is null and (f.kind='moments' or jnx05.is_owner())
 else f.member=auth.uid() or f.post is not null or exists(select from jnx06.goods g where g.image=f.id and g.enabled) end))
$$;
create policy jnx06_add on storage.objects for insert to authenticated with check(bucket_id='jnx-community-v1' and jnx06.path_allowed(name,true));
create policy jnx06_read on storage.objects for select to authenticated using(bucket_id='jnx-community-v1' and jnx06.path_allowed(name,false));
create function jnx06.valid_file(u uuid,aid uuid,purpose text) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from jnx06.files f join storage.objects o on o.bucket_id='jnx-community-v1' and o.name=f.member::text||'/'||f.id::text
 where f.id=aid and f.member=u and f.kind=purpose and f.post is null)
$$;
create function jnx06.tasks(u uuid,d date) returns jsonb language sql stable set search_path='' as $$
 with status as (select coalesce(seconds/60,0) minutes,coalesce(posts,0) posts,coalesce(messages,0) messages,
 coalesce(activity,0) a from (values(u,d)) x(id,dt) left join jnx06.daily r on r.member=x.id and r.day=x.dt)
 select jsonb_build_object('day',d,'weekStart',jnx06.monday(d),'activity',a,'total',25,'minutes',minutes,
 'weekActivity',coalesce((select sum(activity) from jnx06.daily where member=u and day between jnx06.monday(d) and d),0),'weekTotal',175,
 'unclaimed',(select count(*) from jnx06.chests where member=u and credited is null and period=case when kind='week' then jnx06.monday(d) else d end),
 'tasks',jsonb_build_array(
 jsonb_build_object('id','online','name','累计在线 15 分钟','goal',15,'progress',least(15,minutes),'value',10),
 jsonb_build_object('id','messages','name','发送 3 条消息','goal',3,'progress',least(3,messages),'value',5),
 jsonb_build_object('id','post','name','发布 1 条动态','goal',1,'progress',least(1,posts),'value',10)),
 'rewards',(select jsonb_agg(jsonb_build_object('id',k,'threshold',th,'value',v,'claimed',c.credited is not null) order by th)
 from (values('first',9,5),('second',17,10),('week',117,20)) b(k,th,v) left join jnx06.chests c on c.member=u and c.kind=k
 and c.period=case when k='week' then jnx06.monday(d) else d end))
 from status
$$;
create function public.jnx06_api(op text,body jsonb default '{}'::jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid();own boolean:=jnx05.is_owner();d date:=(now() at time zone 'UTC')::date;
 w date:=jnx06.monday(d); req uuid; h text; old jnx06.receipts; res jsonb:='{"ok":true}';
 x uuid;k text;pid bigint;ids uuid[];f uuid;g jnx06.goods;cfg jnx06.settings;v int;used bigint;
 amount int; n int; st jsonb;now_ts timestamptz:=clock_timestamp();t text;
begin
 if not jnx06.member_ok() then raise exception '请先登录' using errcode='42501';end if;
 if op is null or jsonb_typeof(body) is distinct from 'object' or length(body::text)>175000 then raise exception '请求无效';end if;
 if op='aliases' then
  return jsonb_build_object('names',coalesce((select jsonb_object_agg(target,name) from jnx06.aliases where member=u),'{}'));
 elsif op='feed' then
  x:=(body->>'member')::uuid;
  with page as (select * from jnx06.posts where (x is null or member=x)
   and (jnx06_api.body->>'before' is null or id<(jnx06_api.body->>'before')::bigint) order by id desc limit 11),
  showing as (select * from page order by id desc limit 10)
  select jsonb_build_object('actor',u,'remaining',2-coalesce((select posts from jnx06.daily where member=u and day=d),0),
   'next',case when (select count(*) from page)>10 then (select min(id) from showing) end,
   'posts',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object(
     'likes',(select count(*) from jnx06.likes where post=p.id),
     'liked',exists(select from jnx06.likes where post=p.id and member=u),
     'comments',coalesce((select jsonb_agg(to_jsonb(c)-'post' order by c.id)
       from (select * from jnx06.comments where post=p.id order by id desc limit 100)c),'[]')
   ) order by p.id desc) from showing p),'[]')) into res;
  return res;
 elsif op='asset' then
  select member::text||'/'||id::text into t from jnx06.files where id=(body->>'id')::uuid;
  if t is null or not jnx06.path_allowed(t,false) then raise exception '图片不可用'; end if;
  return jsonb_build_object('path',t);
 elsif op in ('heartbeat','summary','points') then
  perform jnx06.settle_due(u);
  if op='heartbeat' then
   perform pg_advisory_xact_lock(hashtextextended(u::text,6));
   insert into jnx06.daily(member,day,last_ping) values(u,d,now_ts) on conflict(member,day)
    do update set seconds=least(900,jnx06.daily.seconds+case
     when now_ts-jnx06.daily.last_ping<=interval '90 seconds' then least(60,round(extract(epoch from now_ts-jnx06.daily.last_ping))::int)
     else 0 end),last_ping=now_ts
    where jnx06.daily.seconds<900 and (jnx06.daily.last_ping is null or now_ts-jnx06.daily.last_ping>=interval '50 seconds');
   if found then perform jnx06.record_day(u,d);end if;
  end if;
  res:=jnx06.tasks(u,d);
  if op<>'points' then return res;end if;
  st:=public.jnx05_api('state','{"page":"points"}');
  return res||jsonb_build_object('actor',u,'owner',own,'balance',st->'balance','legacy',st->'legacy','earned',st->'earned',
   'ledger',st->'ledger','cap',st#>'{config,cap}','values',st#>'{config,values}','orders',st->'orders',
   'version',(select version from jnx06.settings),'budget',(select budget from jnx06.settings),
   'history',(select jsonb_agg(jsonb_build_object('day',d-i,'points',
      (select coalesce(sum(delta),0) from jnx05.ledger where member=u and day=d-i and kind in ('earn','activity'))) order by i desc) from generate_series(0,6) i),
   'shop',coalesce((select jsonb_agg(to_jsonb(a) order by position) from jnx06.goods a where own or enabled),'[]'));
 end if;
 req:=(body->>'request')::uuid;
 if req is null then raise exception '缺少请求编号';end if;
 h:=md5(body::text);
 insert into jnx06.receipts(member,request,op,fingerprint) values(u,req,op,h) on conflict do nothing;
 if not found then
   select * into strict old from jnx06.receipts where member=u and request=req;
   if old.op<>op or old.fingerprint<>h then raise exception '请求冲突';end if;
   return old.result;
 end if;
 if op='claim' then
   k:=body->>'kind';
   if (body->>'day')::date is distinct from d then raise exception '已跨日，请刷新';end if;
   if not exists(select from jnx06.chests where member=u and kind=k and period=case when k='week' then w else d end)
     then raise exception '尚未达到领取条件';end if;
   perform jnx06.credit(u,case when k='week' then w else d end,k,false);
 elsif op='alias' then
   x:=(body->>'member')::uuid;t:=trim(body->>'name');
   if x=u or not exists(select from public.profiles where id=x) or t is null or length(t)>30 then raise exception '请检查备注';end if;
   if t='' then delete from jnx06.aliases where member=u and target=x;
   else insert into jnx06.aliases values(u,x,t) on conflict(member,target) do update set name=excluded.name;end if;
 elsif op='reserve' then
   k:=body->>'kind';
   if k is null or k not in ('moments','shop') or (k='shop' and not own) then raise exception '无上传权限';end if;
   perform pg_advisory_xact_lock(hashtextextended(u::text,6));
   if k='moments' and exists(select from jnx06.daily where member=u and day=d and posts>=2) then raise exception '今天已发布两条动态';end if;
   if (select count(*) from jnx06.files where member=u and kind=k and created>=d::timestamp at time zone 'UTC')>=(case when k='shop' then 60 else 30 end)
     then raise exception '今天的图片上传已达上限';end if;
   insert into jnx06.files(member,kind) values(u,k) returning id into f;
   res:=jsonb_build_object('id',f,'path',u::text||'/'||f::text);
 elsif op='post' then
   if coalesce(length(trim(body->>'title')),0) not between 1 and 80 or coalesce(length(trim(body->>'body')),0) not between 1 and 2000
      or jsonb_typeof(body->'images') is distinct from 'array' then raise exception '请检查标题、正文和图片';end if;
   ids:=array(select value::uuid from jsonb_array_elements_text(body->'images'));
   if cardinality(ids) not between 1 and 9 or cardinality(ids)<>(select count(distinct z) from unnest(ids) z) then raise exception '请选择 1 至 9 张不同图片';end if;
   perform pg_advisory_xact_lock(hashtextextended(u::text,6));
   if exists(select from jnx06.daily where member=u and day=d and posts>=2) then raise exception '今天已发布两条动态';end if;
   foreach f in array ids loop
     if not jnx06.valid_file(u,f,'moments') then raise exception '图片尚未上传或无权使用';end if;
   end loop;
   insert into jnx06.posts(member,title,body,images) values(u,trim(body->>'title'),trim(body->>'body'),ids) returning id into pid;
   update jnx06.files set post=pid where id=any(ids);
   insert into jnx06.daily(member,day,posts) values(u,d,1) on conflict(member,day) do update set posts=jnx06.daily.posts+1;
   perform jnx06.record_day(u,d);
   res:=jsonb_build_object('ok',true,'id',pid);
 elsif op in ('like','comment') then
   pid:=(body->>'id')::bigint;
   if not exists(select from jnx06.posts where id=pid) then raise exception '动态不存在';end if;
   if op='comment' then
     t:=trim(body->>'body');
     if coalesce(length(t),0) not between 1 and 500 then raise exception '评论长度应为 1 到 500 字';end if;
     perform pg_advisory_xact_lock(hashtextextended(u::text,6));
     if (select count(*) from jnx06.comments where member=u and created>now()-interval '1 minute')>=10 then raise exception '评论太频繁，请稍后再试';end if;
     insert into jnx06.comments(post,member,body) values(pid,u,t);
   elsif body->'liked'='true'::jsonb then insert into jnx06.likes values(pid,u) on conflict do nothing;
   elsif body->'liked'='false'::jsonb then delete from jnx06.likes where post=pid and member=u;
   else raise exception '点赞状态无效';end if;
 elsif op='shop' then
   if not own then raise exception '仅限站主管理';end if;
   select * into strict cfg from jnx06.settings for update;
   if (body->>'version')::int is distinct from cfg.version then raise exception '其他页面已更新商店，请刷新后再编辑';end if;
   if jsonb_typeof(body->'items') is distinct from 'array' or jsonb_array_length(body->'items')>100
     or coalesce((body->>'budget')::int,-1) not between 0 and 1000000 then raise exception '请检查商店内容与预算';end if;
   -- Only the current catalog is replaced. Orders and immutable ledger snapshots are retained.
   delete from jnx06.goods;
   insert into jnx06.goods(id,name,description,price,image,enabled,position)
     select (item->>'id')::uuid,trim(item->>'name'),coalesce(item->>'description',''),(item->>'price')::int,
       nullif(item->>'image','')::uuid,item->'enabled'='true'::jsonb,pos
     from jsonb_array_elements(body->'items') with ordinality items(item,pos);
   if exists(select from jnx06.goods where image is not null and not jnx06.valid_file(u,image,'shop')) then raise exception '商品图片未上传或不属于当前站主';end if;
   update jnx06.settings set budget=(body->>'budget')::int,version=version+1;
 elsif op='buy' then
   perform pg_advisory_xact_lock(hashtextextended(u::text,2));
   select * into strict cfg from jnx06.settings for update;
   select * into g from jnx06.goods where id=(body->>'id')::uuid and enabled;
   if own or g.id is null or cfg.budget=0 or g.name is distinct from body->>'name' or g.price is distinct from (body->>'price')::int
     then raise exception '不可申请或商品信息已变更，请刷新';end if;
   if exists(select from jnx05.orders where member=u and (status='pending' or created>now()-interval '30 days')) then raise exception '每 30 天限申请一次，待处理时不可重复申请';end if;
   select coalesce(sum(price),0) into used from jnx05.orders where status<>'declined' and created>=date_trunc('month',now(),'UTC');
   if used+g.price>cfg.budget then raise exception '本月预算不足';end if;
   perform jnx05.post(u,req,'hold',g.name,-g.price);
   insert into jnx05.orders(id,member,product,price) values(req,u,g.name,g.price);
 elsif op='settle' then
   if not own then raise exception '仅限站主';end if;
   res:=public.jnx05_api('settle',body);
 else raise exception '无效操作';end if;
 update jnx06.receipts set result=res where member=u and request=req;
 return res;
end$$;
revoke all on all functions in schema jnx06 from public,anon,authenticated;
grant usage on schema jnx06 to authenticated;
grant execute on function jnx06.path_allowed(text,boolean) to authenticated;
revoke all on function public.jnx06_api(text,jsonb) from public,anon;
grant execute on function public.jnx06_api(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
