-- PRODUCTION PROPOSAL. Apply only after explicit database approval.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
lock table public.private_conversations, public.private_conversation_members in share row exclusive mode;

do $$
declare relation regclass; columns text;
begin
  if not exists(select from pg_proc where oid=to_regprocedure('public.create_private_conversation(uuid)') and prosecdef)
     or not has_function_privilege('authenticated','public.create_private_conversation(uuid)','execute') then
    raise exception 'Controlled legacy conversation creation differs from the reviewed contract';
  end if;
  foreach relation in array array['public.private_conversations'::regclass,'public.private_conversation_members'::regclass] loop
    if not (select relrowsecurity from pg_class where oid=relation) then raise exception 'Expected RLS to be enabled'; end if;
    select string_agg(quote_ident(attname),', ' order by attnum) into columns
      from pg_attribute where attrelid=relation and attnum>0 and not attisdropped;
    execute format('revoke insert, update, delete on %s from public,anon,authenticated',relation);
    execute format('revoke insert (%1$s), update (%1$s) on %2$s from public,anon,authenticated',columns,relation);
    if exists (
      select from pg_attribute a where a.attrelid=relation and a.attnum>0 and not a.attisdropped
      and (has_column_privilege('authenticated',a.attrelid,a.attnum,'INSERT')
        or has_column_privilege('authenticated',a.attrelid,a.attnum,'UPDATE')
        or has_column_privilege('anon',a.attrelid,a.attnum,'INSERT')
        or has_column_privilege('anon',a.attrelid,a.attnum,'UPDATE'))
    ) or has_table_privilege('authenticated',relation,'DELETE') or has_table_privilege('anon',relation,'DELETE')
    then raise exception 'Inherited conversation privileges require review'; end if;
  end loop;
end $$;
commit;
