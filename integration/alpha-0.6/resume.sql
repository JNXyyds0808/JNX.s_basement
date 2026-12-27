begin;
update jnx06.settings set active=true;
grant execute on function public.jnx06_api(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
