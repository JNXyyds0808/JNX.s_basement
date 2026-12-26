-- Read-only. No secrets, identity rows or content in the result.
begin read only;
select current_setting('server_version') as version,
 to_regnamespace('jnx05') is null as fresh_schema,
 to_regprocedure('public.jnx05_api(text,jsonb)') is null as endpoint_available,
 not exists(select from storage.buckets where id='jnx-library-v1') as bucket_available,
 (select relrowsecurity from pg_class where oid='storage.objects'::regclass) as storage_rls,
 (select count(*) from pg_policies where schemaname='storage' and tablename='objects') as policies_to_review;
select table_name,string_agg(column_name,', ' order by ordinal_position) as columns
 from information_schema.columns where table_schema='public' and table_name in
 ('profiles','points_claims','points_bonus','points_shop_redemptions') group by table_name;
-- Returns false until the confirmed owner UUID is supplied in this session.
select exists(select from auth.users u join public.profiles p on u.id=p.id
 where u.id=nullif(current_setting('jnx05.owner_id',true),'')::uuid) as confirmed_owner_has_profile;
rollback;
