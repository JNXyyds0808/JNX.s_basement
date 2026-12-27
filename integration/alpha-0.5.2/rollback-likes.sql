-- Limit the change to an authenticated feed projection. Existing grants stay attached.
do $migration$
declare
  fn regprocedure := 'public.jnx06_api(text,jsonb)'::regprocedure;
  src text := pg_get_functiondef(fn);
  field text := $field$'liked',exists(select from jnx06.likes where post=p.id and member=u),$field$;
  names text := $field$'liker_ids',coalesce((select jsonb_agg(l.member order by l.member) from jnx06.likes l where l.post=p.id),'[]'::jsonb),$field$ || chr(10) || '     ';
begin
  if not (select prosecdef from pg_proc where oid=fn)
   or has_function_privilege('anon',fn,'execute')
   or not has_function_privilege('authenticated',fn,'execute')
   or position('if not jnx06.member_ok()' in src)=0
   or array_length(string_to_array(src,field),1)<>2
   then raise exception 'Different API version or grants. No changes applied.'; end if;
  if position(names||field in src)=0 then raise exception 'Unexpected feed definition';end if;
  execute replace(src,names||field,field);
end $migration$;
notify pgrst,'reload schema';
