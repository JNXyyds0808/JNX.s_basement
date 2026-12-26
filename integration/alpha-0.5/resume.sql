begin;
grant usage on schema jnx05 to authenticated;
grant execute on function public.jnx05_api(text,jsonb) to authenticated;
alter policy jnx05_read on storage.objects using(bucket_id='jnx-library-v1' and (select jnx05.is_owner()));
alter policy jnx05_add on storage.objects with check (bucket_id='jnx-library-v1' and (select jnx05.is_owner()) and
name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/(full|read|thumb)$');
notify pgrst,'reload schema';
commit;
