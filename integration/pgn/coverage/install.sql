-- JNX 0.5.6. Render the allow-list using render.cjs and apply as one transaction.
begin;
set local lock_timeout='4s';
do $$begin
 if to_regprocedure('pgn_private.actor()') is null
   or not exists(select from pg_class where oid='pgn_private.batch'::regclass and relrowsecurity)
   or exists(select from information_schema.role_table_grants where table_schema='pgn_private' and grantee in ('PUBLIC','anon','authenticated'))
 then raise exception 'PGN access checks failed';end if;
end$$;

create table pgn_private.map_object(
 id text primary key check(id ~ '^[BR]-[A-F0-9]{10}$')
);
alter table pgn_private.map_object enable row level security;
revoke all on pgn_private.map_object from public,anon,authenticated;
-- Exact IDs from the release atlas, no positions, place names or user data.
insert into pgn_private.map_object(id)
 select prefix||suffix from (values
 ('B-','__BUILDINGS__'),('R-','__ROADS__')
 ) as kinds(prefix,packed) cross join lateral string_to_table(packed,',') suffix;
do $$begin
 if (select count(*) from pgn_private.map_object)<>13807
   or exists(select from pgn_private.batch b cross join lateral jsonb_array_elements_text(b.info->'targets') t
    where b.status='approved' and not exists(select from pgn_private.map_object where id=t))
 then raise exception 'Incomplete atlas or unmapped historic approvals';end if;
end$$;

create table pgn_private.drive_batch(
 id uuid primary key default gen_random_uuid(),
 creator uuid not null references auth.users(id), request uuid not null,
 created timestamptz not null default clock_timestamp(), unique(creator,request),
 title text not null check(length(title) between 1 and 80),
 folder text not null check(folder ~ '^[A-Za-z0-9_-]{10,180}$'),
 manifest jsonb not null, targets text[] not null check(cardinality(targets)>0),
 note text not null, status text not null default 'review' check(status in ('review','approved','rejected','revoked')),
 reviewer uuid references auth.users(id), review text, reviewed_at timestamptz,
 revoked_at timestamptz, revoked_by uuid, revocation text,
 check(reviewer is distinct from creator), check(revoked_by is distinct from creator)
);
create unique index pgn_active_drive_folder on pgn_private.drive_batch(folder) where status in ('review','approved');
alter table pgn_private.drive_batch enable row level security;
revoke all on pgn_private.drive_batch from public,anon,authenticated;

-- A fabricated or stale target must never be credited or published as valid.
create function pgn_private.verify_map_targets() returns trigger language plpgsql
 security invoker set search_path='' as $$
begin
 if exists(select from jsonb_array_elements_text(new.info->'targets') t
   where not exists(select from pgn_private.map_object m where m.id=t))
 then raise exception 'PGN：地点编号已失效，请刷新地图重新选取';end if;
 return new;
end$$;
revoke all on function pgn_private.verify_map_targets() from public,anon,authenticated;
create trigger pgn_valid_atlas before insert or update of status on pgn_private.batch
 for each row when(new.status in ('draft','approved')) execute function pgn_private.verify_map_targets();

-- Recompute from current approvals. No coordinates, metadata, timestamps or grouping are exposed.
create function pgn_private.covered_ids() returns jsonb language sql stable
 security definer set search_path='' as $$
 select coalesce(jsonb_agg(d.id order by d.id),'[]'::jsonb) from (
   select jsonb_array_elements_text(b.info->'targets') as id from pgn_private.batch b where b.status='approved'
   union
   select unnest(b.targets) from pgn_private.drive_batch b where b.status='approved'
 ) d where exists(select from pgn_private.config where active)
$$;
revoke all on function pgn_private.covered_ids() from public,anon,authenticated;
grant execute on function pgn_private.covered_ids() to anon,authenticated;
-- Bind the function OID at creation time. No USAGE on the private schema for anon.
create function public.pgn_coverage() returns jsonb language sql stable
 security invoker set search_path='' return pgn_private.covered_ids();
revoke all on function public.pgn_coverage() from public,anon,authenticated;
grant execute on function public.pgn_coverage() to anon,authenticated;

create function pgn_private.archive(op text,body jsonb) returns jsonb language plpgsql
 security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); who text; prior pgn_private.drive_batch; rec jsonb;
 doc jsonb:=body->'rows'; label text:=btrim(body->>'title'); folder_id text:=body->>'folder';
 remark text:=btrim(coalesce(body->>'note','')); verdict text:=btrim(body->>'review');
 k uuid; rid uuid; ids text[]; output jsonb; n int:=0; nrefs int;
begin
 perform 1 from pgn_private.config for share;
 who:=pgn_private.actor();
 if u is null or who is null or who not in ('assistant','owner') or body is null
    or jsonb_typeof(body)<>'object' or octet_length(body::text)>200000
 then raise exception 'PGN：权限不足或清单过大，请核对账号与文件';end if;

 if op='list' then
  select coalesce(jsonb_agg(to_jsonb(x) order by (x.status='review') desc,x.created desc),'[]'::jsonb) into output
  from (select b.id,b.title,b.folder,b.manifest as rows,b.note,b.created,b.status,coalesce(b.revocation,b.review) as review
      from pgn_private.drive_batch b where who='owner' or b.creator=u
      order by (b.status='review') desc,b.created desc limit 100) x;
  return output;
 end if;
 if op='submit' and who='assistant' then
  rid:=(body->>'request')::uuid;
  if not coalesce(rid is not null and length(label) between 1 and 80
      and folder_id ~ '^[A-Za-z0-9_-]{10,180}$' and length(remark)<=500
      and jsonb_typeof(doc)='array' and jsonb_array_length(doc) between 1 and 250,false)
    then raise exception 'PGN：请核对目录、标题、说明与照片数量';end if;
  for rec in select value from jsonb_array_elements(doc) loop
   n:=n+1;
   if not coalesce(jsonb_typeof(rec)='object' and rec - 'ref' - 'targets'='{}'::jsonb
     and jsonb_typeof(rec->'ref')='string' and length(btrim(rec->>'ref')) between 1 and 120
     and (rec->>'ref') !~ '[[:cntrl:]/\\]' and jsonb_typeof(rec->'targets')='array'
     and jsonb_array_length(rec->'targets') between 1 and 20,false)
   then raise exception 'PGN：请检查第 % 行的照片编号与地点数量',n;end if;
   if exists(select from jsonb_array_elements_text(rec->'targets') t where not exists(
      select from pgn_private.map_object m where m.id=t))
     then raise exception 'PGN：第 % 行含有地图中不存在的地点编号',n;end if;
  end loop;
  select count(distinct lower(normalize(btrim(x->>'ref')))) into nrefs from jsonb_array_elements(doc) x;
  if nrefs<>n then raise exception 'PGN：同一照片请合并在一行';end if;
  select array_agg(distinct t order by t) into ids from jsonb_array_elements(doc) x,
     lateral jsonb_array_elements_text(x->'targets') t;
  perform pg_advisory_xact_lock(hashtextextended(u::text,60556));
  select * into prior from pgn_private.drive_batch b where b.creator=u and b.request=rid;
  if found then
   if prior.folder=folder_id and prior.title=label and prior.note=remark and prior.manifest=doc
   then return to_jsonb(prior.id);end if;
   raise exception 'PGN：该请求已提交，请刷新核对';
  end if;
  if (select count(*) from pgn_private.drive_batch b where b.creator=u and b.status='review')>=50
  then raise exception 'PGN：请先等待站主复核现有批次';end if;
  begin
   insert into pgn_private.drive_batch(creator,request,title,folder,manifest,targets,note)
    values(u,rid,label,folder_id,doc,ids,remark) returning id into k;
  exception when unique_violation then raise exception 'PGN：该目录已有待复核或已点亮的批次，请核对清单';
  end;
  return to_jsonb(k);
 elsif who='owner' and op in ('approve','reject','revoke') then
  if not coalesce(length(verdict) between 1 and 500,false) then raise exception 'PGN：请填写 1 至 500 字复核意见';end if;
  k:=(body->>'id')::uuid;
  select * into prior from pgn_private.drive_batch b where b.id=k for update;
  if not found or prior.creator=u then raise exception 'PGN：批次不存在或不能自审';end if;
  if op='revoke' and prior.status='approved' then
   update pgn_private.drive_batch set status='revoked', revoked_by=u,revoked_at=clock_timestamp(),revocation=verdict where id=k;
  elsif op in ('approve','reject') and prior.status='review' then
   update pgn_private.drive_batch set status=case when op='approve' then 'approved' else 'rejected' end,
      reviewer=u,review=verdict,reviewed_at=clock_timestamp() where id=k;
  else raise exception 'PGN：批次状态已更新，请刷新核对';end if;
  return 'true'::jsonb;
 end if;
 raise exception 'PGN：无权执行此操作';
end$$;
revoke all on function pgn_private.archive(text,jsonb) from public,anon,authenticated;
grant execute on function pgn_private.archive(text,jsonb) to authenticated;
create function public.pgn_archive(op text,body jsonb default '{}'::jsonb) returns jsonb
 language sql security invoker set search_path='' return pgn_private.archive(op,body);
revoke all on function public.pgn_archive(text,jsonb) from public,anon,authenticated;
grant execute on function public.pgn_archive(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
