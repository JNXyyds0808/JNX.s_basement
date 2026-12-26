-- First installation only. Requires caller to set jnx05.owner_id in THIS session.
-- No real account id is included. Never grant membership in the table-owner role.
begin;
create schema jnx05;
revoke all on schema jnx05 from public, anon, authenticated;
create table jnx05.control(
  singleton boolean primary key default true check(singleton),
  owner_id uuid not null references auth.users(id),
  rules jsonb not null,
  changed timestamptz not null default now()
);
insert into jnx05.control(owner_id,rules)
select id,'{"cap":34,"values":{"suggest":4,"bug":6,"test":6,"feedback":4,"study":8,"relay":6},"hint":12,"product":"","price":0,"budget":0}'::jsonb
from auth.users u where u.id=current_setting('jnx05.owner_id')::uuid and exists(select from public.profiles p where p.id=u.id);
do $$begin if not exists(select from jnx05.control) then raise exception 'Missing confirmed owner';end if;end$$;
create table jnx05.reviewers(member uuid primary key references auth.users(id));
create table jnx05.works(id uuid primary key,draft jsonb not null,released jsonb,modified timestamptz not null default now());
create table jnx05.media(work uuid references jnx05.works(id),asset uuid,primary key(asset,work));
create table jnx05.cases(
  id uuid primary key, member uuid not null, kind text not null, subject text not null, evidence text not null,
  target uuid, partner uuid, reply text, partner_award int not null default 0, fingerprint text not null unique, created timestamptz default now() not null,
  status text not null default 'pending', reason text not null default '', award int default 0
);
create table jnx05.reviews(
  submission uuid references jnx05.cases(id), reviewer uuid, note text not null, decision boolean, created timestamptz default now(),
  primary key(submission,reviewer)
);
create table jnx05.orders(
  id uuid primary key, member uuid not null, product text not null, price int not null check(price>0),
  status text not null default 'pending', created timestamptz not null default now(), resolved timestamptz
);
create table jnx05.ledger(
  seq bigint generated always as identity primary key, member uuid not null, actor uuid not null,
  event uuid not null, kind text not null, label text not null, delta int not null, balance bigint not null check(balance>=0),
  day date not null default (now() at time zone 'UTC')::date, created timestamptz not null default now(),
  unique(member,event,kind)
);
create index on jnx05.ledger(member,day,kind);
create table jnx05.requests(member uuid,request uuid,operation text not null,payload_hash text not null,created timestamptz default now(),primary key(member,request));
create table jnx05.notebook(member uuid, id uuid, item jsonb not null, created timestamptz default now(),primary key(member,id));
do $$declare rel regclass;begin
 for rel in select oid from pg_class where relnamespace='jnx05'::regnamespace and relkind='r' loop
   execute format('alter table %s enable row level security',rel);
 end loop;
end$$;
revoke all on all tables in schema jnx05 from public,anon,authenticated;
create function jnx05.is_owner() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from jnx05.control where owner_id=(select auth.uid()))
$$;
create function jnx05.allowed(object_name text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.profiles where id=auth.uid()) and (jnx05.is_owner() or exists(
   select from jnx05.media m where object_name=m.asset::text||'/read' or object_name=m.asset::text||'/thumb'))
$$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('jnx-library-v1','jnx-library-v1',false,16777216,array['image/jpeg','image/png','image/webp']);
create policy jnx05_read on storage.objects for select to authenticated
 using (bucket_id='jnx-library-v1' and (select jnx05.is_owner()));
create policy jnx05_add on storage.objects for insert to authenticated
 with check (bucket_id='jnx-library-v1' and (select jnx05.is_owner()) and
 name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/(full|read|thumb)$');
-- One-way asset writes. No client overwrite or delete. A withdrawn asset may
-- remain readable only if another released work still references it.
create function jnx05.save_work(b jsonb, act text) returns void language plpgsql security definer set search_path='' as $$
declare
 wid uuid:=(b->>'id')::uuid; prev jnx05.works; k text:=coalesce(b->>'kind','comic');
 pub jsonb; pages jsonb; chapter jsonb; published_chapters jsonb:='[]'; assets uuid[]:='{}'; media_id uuid;
begin
 if not jnx05.is_owner() or act is null or act not in ('save','publish','hide') then raise exception '仅限站主';end if;
 perform pg_advisory_xact_lock(hashtextextended(wid::text,1));
 select * into prev from jnx05.works where id=wid for update;
 if (b->>'rev')::int is distinct from coalesce((prev.draft->>'rev')::int,0) then raise exception '版本已变化，请重新载入';end if;
 if k not in ('comic','essay','work','photo','video','project','activity','release','tool')
 or (prev.id is not null and k<>prev.draft->>'kind') or coalesce(length(trim(b->>'title')),0) not between 1 and 80
 or length(b->>'intro')>900 or length(b->>'body')>60000 or pg_column_size(b)>3000000
 or jsonb_typeof(b->'chapters') is distinct from 'array' or jsonb_array_length(b->'chapters')>300 then raise exception '作品格式不正确'; end if;
 if k='video' and act='publish' and coalesce(b->>'link','') !~ '^https://[^[:space:]]+$' then raise exception '视频需要有效的安全链接';end if;
 if k='photo' and act='publish' and nullif(b->>'cover','') is null then raise exception '请选择图片';end if;
 if k not in ('comic','photo','video') and act='publish' and nullif(trim(b->>'body'),'') is null then raise exception '正文为空';end if;
 b:=jsonb_build_object('kind',k,'id',wid,'rev',(b->>'rev')::int+1,'cover',coalesce(b->>'cover',''),
 'title',b->>'title','intro',coalesce(b->>'intro',''),'body',coalesce(b->>'body',''),'link',coalesce(b->>'link',''),
 'chapters',b->'chapters');
 if nullif(b->>'cover','') is not null then assets:=array_append(assets,(b->>'cover')::uuid);end if;
 if (select count(distinct (x->>'id')::uuid) from jsonb_array_elements(b->'chapters') x)<>jsonb_array_length(b->'chapters') then raise exception '章节 ID 冲突';end if;
 for chapter in select value from jsonb_array_elements(b->'chapters') loop
   pages:=chapter->'pages';
   if k<>'comic' or coalesce(length(trim(chapter->>'title')),0) not between 1 and 80 or jsonb_typeof(pages) is distinct from 'array'
      or jsonb_array_length(pages)>600 then raise exception '章节格式不正确';end if;
   for media_id in select value::uuid from jsonb_array_elements_text(pages) loop
     assets:=array_append(assets,media_id);
   end loop;
   if chapter->'included'='true'::jsonb then
     if act='publish' and jsonb_array_length(pages)=0 then raise exception '勾选的章节没有页面';end if;
     published_chapters:=published_chapters||jsonb_build_array(jsonb_build_object('id',chapter->>'id','title',chapter->>'title',
     'pages',pages,'included',true,'published',coalesce((select x->>'published' from jsonb_array_elements(prev.released->'chapters') x
       where x->>'id'=chapter->>'id'),now()::text)));
   end if;
 end loop;
 if exists(select from unnest(assets) a where a is null or
   not exists(select from storage.objects where bucket_id='jnx-library-v1' and name=a::text||'/full') or
   not exists(select from storage.objects where bucket_id='jnx-library-v1' and name=a::text||'/read') or
   not exists(select from storage.objects where bucket_id='jnx-library-v1' and name=a::text||'/thumb')) then raise exception '原图、阅读图或缩略图未上传完整';end if;
 pub:=prev.released;
 if act='hide' then pub:=null;
 elsif act='publish' then
   if k='comic' and jsonb_array_length(published_chapters)=0 then raise exception '请至少选择一话';end if;
   pub:=b||jsonb_build_object('chapters',published_chapters,'published',coalesce(prev.released->>'published',now()::text));
 end if;
 insert into jnx05.works(id,draft,released) values(wid,b,pub)
 on conflict(id) do update set draft=excluded.draft,released=excluded.released,modified=now();
 if act<>'save' then
   delete from jnx05.media where work=wid;
   insert into jnx05.media(work,asset)
   select wid,p::uuid from (select nullif(pub->>'cover','') as p union
     select jsonb_array_elements_text(x->'pages') from jsonb_array_elements(pub->'chapters') x) z where p is not null;
 end if;
end$$;

create function jnx05.post(who uuid, event_id uuid, category text, descr text, amount int) returns void
 language plpgsql security definer set search_path='' as $$
declare bal bigint;
begin
 perform pg_advisory_xact_lock(hashtextextended(who::text,2));
 select coalesce(sum(delta),0) into bal from jnx05.ledger where member=who;
 if amount is null or amount=0 or bal+amount<0 then raise exception '余额不足或无效数额';end if;
 insert into jnx05.ledger(member,actor,event,kind,label,delta,balance)
 values(who,auth.uid(),event_id,category,descr,amount,bal+amount);
end$$;
create function jnx05.earned(who uuid) returns int language sql stable set search_path='' as $$
 select coalesce(sum(delta),0)::int from jnx05.ledger where member=who and day=(now() at time zone 'UTC')::date and kind='earn'
$$;
-- Collection and feed reads never need a full article or the page-id lists.
create function jnx05.card(b jsonb, focus text) returns jsonb language sql immutable set search_path='' as $$
  select case when b is null or b->>'id'=focus then b else
    (b-'body'-'link'-'chapters') || jsonb_build_object(
      'preview',b#>>'{chapters,0,pages,0}',
      'chapters',coalesce((select jsonb_agg(x-'pages' order by n)
          from jsonb_array_elements(b->'chapters') with ordinality e(x,n)),'[]'))
    end
$$;
create function public.jnx05_api(op text, body jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); own boolean:=jnx05.is_owner(); judge boolean;
 req uuid; digest text; seen jnx05.requests; cfg jsonb; c jnx05.cases; ord jnx05.orders; cost int;
 value int; category text; note text; fp text; vote boolean; key_name text; old_balance bigint; who uuid;
begin
 if u is null or not exists(select from public.profiles where id=u) then raise exception '需要登录' using errcode='42501';end if;
 if op is null or body is null or pg_column_size(body)>3200000 then raise exception '无效请求';end if;
 judge:=own or exists(select from jnx05.reviewers where member=u);
 if op='media' then
   return to_jsonb(coalesce((body->>'key') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/(read|thumb)$' and jnx05.allowed(body->>'key'),false));
 end if;
 if op='library' then
   return jsonb_build_object('owner',own,'rows',coalesce((select jsonb_agg(
     case when own then jsonb_build_object('draft',jnx05.card(draft,body->>'focus'),'released',jnx05.card(released,body->>'focus')) else jsonb_build_object('released',jnx05.card(released,body->>'focus')) end
     order by modified desc) from jnx05.works where own or released is not null),'[]'));
 end if;
 if op='state' then
   select greatest(0,coalesce((select sum(points) from public.points_claims where user_id=u),0)
       +coalesce((select sum(points) from public.points_bonus where user_id=u),0)
       -coalesce((select sum(price) from public.points_shop_redemptions where user_id=u),0)) into old_balance;
   return jsonb_build_object('actor',u,'owner',own,'judge',judge,'config',(select rules from jnx05.control),
    'reviewers',case when own then coalesce((select jsonb_agg(member) from jnx05.reviewers),'[]') else '[]'::jsonb end,
    'balance',(select coalesce(sum(delta),0) from jnx05.ledger where member=u),'legacy',old_balance,'earned',jnx05.earned(u),
    'hints',(select count(*) from jnx05.ledger where member=u and kind='hint'),
    'ledger',coalesce((select jsonb_agg(to_jsonb(t) order by seq desc) from
      (select seq,kind,label,delta,balance,created from jnx05.ledger where member=u order by seq desc limit 200) t),'[]'),
    'cases',coalesce((select jsonb_agg(to_jsonb(t) order by created desc) from
      (select a.*,exists(select from jnx05.reviews where submission=a.id and reviewer=u) as voted,
        (select count(*) from jnx05.reviews where submission=a.id and decision) as votes
       from jnx05.cases a where a.member=u or a.partner=u or judge order by (status='pending') desc,created desc limit 300)t),'[]'),
    'orders',coalesce((select jsonb_agg(to_jsonb(t) order by created desc) from
      (select * from jnx05.orders where member=u or own order by (status='pending') desc,created desc limit 200)t),'[]'),
    'notes',coalesce((select jsonb_agg(case when body->>'page' in ('lab','desk','contribute')
       then item else jsonb_build_object('id',id) end order by created desc) from (select * from jnx05.notebook where member=u order by created desc limit 100)t),'[]'));
 end if;
 req:=(body->>'request')::uuid;
 if req is null then raise exception '缺少请求编号';end if;
 digest:=md5(body::text);
 insert into jnx05.requests values(u,req,op,digest,now()) on conflict do nothing;
 if not found then
   select * into seen from jnx05.requests where member=u and request=req;
   if seen.operation is distinct from op or seen.payload_hash is distinct from digest then raise exception '请求编号已被占用';end if;
   return '{"ok":true,"repeat":true}';
 end if;
 if op='save' then
   perform jnx05.save_work(body->'book',body->>'action');
 elsif op='note' then
   if length(body::text)>40000 then raise exception '笔记过长';end if;
   insert into jnx05.notebook values(u,req,(body->'item')||jsonb_build_object('id',req),now());
 elsif op='reviewer' then
   if not own or not exists(select from public.profiles where id=(body->>'member')::uuid and id<>u) then raise exception '请指定其他有效成员';end if;
   if body->'enable'='true'::jsonb then
     insert into jnx05.reviewers values((body->>'member')::uuid) on conflict do nothing;
   else delete from jnx05.reviewers where member=(body->>'member')::uuid; end if;
 elsif op='configure' then
   if not own then raise exception '仅限站主';end if;
   cfg:=body->'config';
   if jsonb_typeof(cfg->'values') is distinct from 'object' or coalesce((cfg->>'cap')::int,0) not between 1 and 100
      or coalesce((cfg->>'hint')::int,0) not between 1 and 500 or coalesce((cfg->>'price')::int,-1) not between 0 and 100000
      or coalesce((cfg->>'budget')::int,-1) not between 0 and 1000000 or length(cfg->>'product')>70 or
      (coalesce(cfg->>'product','')<>'' and (cfg->>'price')::int=0) then raise exception '积分参数超出范围';end if;
   if cfg?'tasks' and jsonb_typeof(cfg->'tasks') is distinct from 'object' then raise exception '任务格式不正确';end if;
   if exists(select from jsonb_each(cfg->'tasks') as q(k,v) where k not in ('suggest','bug','test','feedback','study','relay')
      or jsonb_typeof(v)<>'string' or length(v#>>'{}')>240) then raise exception '任务内容不正确';end if;
   foreach key_name in array array['suggest','bug','test','feedback','study','relay'] loop
     if coalesce((cfg->'values'->>key_name)::int,-1) not between 0 and 100 then raise exception '请检查各项分值';end if;
   end loop;
   update jnx05.control set rules=cfg,changed=now();
 elsif op='submit' then
   category:=body->>'kind';note:=trim(body->>'evidence');
   if category is null or category not in ('suggest','bug','test','feedback','study','relay') or coalesce(length(note),0) not between 20 and 2400
     or coalesce(length(trim(body->>'subject')),0) not between 4 and 100 then raise exception '请补充标题和可复核的证据';end if;
   if category='feedback' and not exists(select from jnx05.works where id=(body->>'target')::uuid and released is not null) then raise exception '作品未发布';end if;
   if category='relay' and not exists(select from public.profiles where id=(body->>'partner')::uuid and id<>u) then
     raise exception '请指定另一位成员';end if;
   fp:=md5(regexp_replace(lower(note),'[[:space:][:punct:]]+','','g'));
   perform pg_advisory_xact_lock(hashtextextended(u::text,2));
   if exists(select from jnx05.cases where fingerprint=fp) then raise exception '相同证据已经提交';end if;
   if (select count(*) from jnx05.cases where member=u and created>now()-interval '24 hour')>=10 then raise exception '提交过于频繁';end if;
   insert into jnx05.cases(id,member,kind,subject,evidence,target,fingerprint,partner,status)
   values(req,u,category,trim(body->>'subject'),note,(body->>'target')::uuid,fp,
     case when category='relay' then (body->>'partner')::uuid end,case when category='relay' then 'invited' else 'pending' end);
 elsif op='reply' then
   select * into c from jnx05.cases where id=(body->>'id')::uuid for update;
   note:=trim(body->>'note');
   if c.id is null or c.status<>'invited' or c.partner is distinct from u or
      coalesce(length(note),0) not between 8 and 600 or jsonb_typeof(body->'approve') is distinct from 'boolean' then
     raise exception '仅指定同伴可答复，请写明实际工作';end if;
   update jnx05.cases set reply=note,status=case when (body->>'approve')::boolean then 'pending' else 'declined' end where id=c.id;
 elsif op='review' then
   select * into c from jnx05.cases where id=(body->>'id')::uuid for update;
   if c.id is null or not judge or u=c.member or u is not distinct from c.partner or c.status<>'pending' then raise exception '不可审核本项';end if;
   note:=trim(body->>'note');vote:=(body->>'approve')::boolean;
   if vote is null or coalesce(length(note),0) not between 6 and 500 then raise exception '请说明复核依据';end if;
   insert into jnx05.reviews values(c.id,u,note,vote,now());
   if not vote then
     update jnx05.cases set status='declined',reason=note where id=c.id;
   elsif own or (select count(*) from jnx05.reviews where submission=c.id and decision)>=2 then
     -- Stable lock order, including when the two members send each other tasks.
     for who in select m from unnest(array[c.member,c.partner]) m where m is not null order by m loop
       perform pg_advisory_xact_lock(hashtextextended(who::text,2));
     end loop;
     select rules into cfg from jnx05.control for share;
     for who in select m from unnest(array[c.member,c.partner]) m where m is not null order by m loop
       value:=least((cfg->'values'->>c.kind)::int,greatest(0,(cfg->>'cap')::int-jnx05.earned(who)));
       if exists(select from jnx05.ledger l join jnx05.cases t on t.id=l.event where l.member=who and l.kind='earn'
         and l.day=(now() at time zone 'UTC')::date and t.kind=c.kind) then value:=0;end if;
       if value>0 then perform jnx05.post(who,c.id,'earn',c.subject,value);end if;
       if who=c.member then c.award:=value;else c.partner_award:=value;end if;
     end loop;
     update jnx05.cases set status='accepted',award=c.award,partner_award=c.partner_award,reason=note where id=c.id;
   end if;
 elsif op='buy' then
   -- Always lock wallet before catalog, same lock order as an approval.
   perform pg_advisory_xact_lock(hashtextextended(u::text,2));
   select rules into cfg from jnx05.control for update;
   if body->>'item'='hint' then
     if (select count(*) from jnx05.ledger where member=u and kind='hint')>=3 then raise exception '已解锁全部提示';end if;
     cost:=(cfg->>'hint')::int;
     if cost is distinct from (body->>'price')::int then raise exception '价格已变化，请刷新';end if;
     perform jnx05.post(u,req,'hint','练习提示',-cost);
   elsif body->>'item'='reward' then
     cost:=(cfg->>'price')::int;
     if own or coalesce(trim(cfg->>'product'),'')='' or cost<=0 or cost is distinct from (body->>'price')::int or
        cfg->>'product' is distinct from body->>'product' then raise exception '无可申请的项目或价格已变化';end if;
     if exists(select from jnx05.orders where member=u and (status='pending' or created>now()-interval '30 days')) then raise exception '每 30 天限申请一次';end if;
     if (select coalesce(sum(price),0) from jnx05.orders where status<>'declined' and created>=date_trunc('month',now(),'UTC'))+cost>(cfg->>'budget')::int then raise exception '本月额度不足';end if;
     perform jnx05.post(u,req,'hold',cfg->>'product',-cost);
     insert into jnx05.orders(id,member,product,price) values(req,u,cfg->>'product',cost);
   else raise exception '未开放该项目';end if;
 elsif op='settle' then
   select * into ord from jnx05.orders where id=(body->>'id')::uuid for update;
   if not own or ord.id is null or u=ord.member or ord.status<>'pending' or jsonb_typeof(body->'approve') is distinct from 'boolean' then raise exception '申请已处理或无权审核';end if;
   vote:=(body->>'approve')::boolean;
   if not vote then perform jnx05.post(ord.member,ord.id,'refund',ord.product,ord.price);end if;
   update jnx05.orders set status=case when vote then 'approved' else 'declined' end,resolved=now() where id=ord.id;
 else raise exception '无效操作';end if;
 return '{"ok":true}';
end$$;
revoke all on all functions in schema jnx05 from public,anon,authenticated;
grant usage on schema jnx05 to authenticated;
grant execute on function jnx05.is_owner() to authenticated;
revoke all on function public.jnx05_api(text,jsonb) from public,anon;
grant execute on function public.jnx05_api(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
