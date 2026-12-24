-- Read-only proposal preflight. Result contains metadata only.
with target as (
  select oid, relacl, relrowsecurity from pg_class where oid='public.profiles'::regclass
), grants as (
  select '(table)'::text as column_name, g.* from target cross join lateral aclexplode(relacl) g
  union all
  select a.attname::text, g.* from target join pg_attribute a on a.attrelid=target.oid
    cross join lateral aclexplode(a.attacl) g where a.attnum>0 and not a.attisdropped
)
select t.relrowsecurity,g.column_name,coalesce(grantee.rolname,'PUBLIC') as grantee,
       grantor.rolname as grantor,g.privilege_type,g.is_grantable
from grants g cross join target t
left join pg_roles grantee on grantee.oid=g.grantee
join pg_roles grantor on grantor.oid=g.grantor
order by 2,3,5;

select policyname,permissive,roles,cmd,qual,with_check from pg_policies
where schemaname='public' and tablename='profiles' order by policyname;
