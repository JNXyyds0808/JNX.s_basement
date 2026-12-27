begin;
update jnx06.settings set active=false;
revoke execute on function public.jnx06_api(text,jsonb) from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
