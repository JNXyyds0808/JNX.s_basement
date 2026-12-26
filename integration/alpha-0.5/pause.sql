-- Non-destructive rollback. Serving clients switch back to 5c26abf first.
begin;
revoke execute on function public.jnx05_api(text,jsonb) from authenticated,anon,public;
alter policy jnx05_read on storage.objects using (false);
alter policy jnx05_add on storage.objects with check (false);
revoke usage on schema jnx05 from authenticated;
notify pgrst,'reload schema';
commit;
