-- Read-only operator check after install. An unreferenced file is NOT permission to delete it.
with objects as (
 select name,coalesce((metadata->>'size')::bigint,0) bytes from storage.objects where bucket_id='jnx-library-v1'
), references_in_use as (
 select nullif(v->>'cover','') id from jnx05.works cross join lateral (values (draft),(released)) s(v)
 union
 select jsonb_array_elements_text(ch->'pages') from jnx05.works cross join lateral (values (draft),(released)) s(v)
 cross join lateral jsonb_array_elements(v->'chapters') ch
), expected as (
 select id||suffix name from references_in_use cross join (values ('/full'),('/read'),('/thumb')) suffixes(suffix) where id is not null
)
select (select count(*) from objects) as stored_objects,
 (select sum(bytes) from objects) as stored_bytes,
 (select count(*) from expected e where not exists(select from objects o where o.name=e.name)) as missing_objects,
 (select count(*) from objects o where not exists(select from expected e where e.name=o.name)) as unreferenced_objects;
