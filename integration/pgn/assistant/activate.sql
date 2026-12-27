-- OPERATOR ONLY, after separate approval. Bind only after independent Auth ID,
-- exact UTC creation time, profile login and account control have been verified.
-- Supply pgn.confirmed_uuid, pgn.confirmed_login, pgn.confirmed_created via
-- transaction-local settings in this very transaction. No defaults or public RPC.
begin;
do $$
begin
 if not exists(select from storage.buckets b where b.id='jnx-pgn-inbox' and b.public is false
   and b.file_size_limit=12582912 and b.allowed_mime_types @> array['image/jpeg','image/png','image/webp']
   and b.allowed_mime_types <@ array['image/jpeg','image/png','image/webp'])
   or (select count(*) from pg_policies where schemaname='storage' and tablename='objects'
       and policyname in ('pgn_no_direct_reads','pgn_no_direct_updates','pgn_no_direct_deletes',
                          'pgn_no_public_uploads','pgn_limit_uploads') and permissive='RESTRICTIVE')<>5
   or not exists(select from pg_class where oid='storage.objects'::regclass and relrowsecurity)
 then raise exception 'Private storage guard not ready';end if;
 perform pgn_private.assign(current_setting('pgn.confirmed_uuid')::uuid,current_setting('pgn.confirmed_login'),
   current_setting('pgn.confirmed_created')::timestamptz);
 update pgn_private.config set active=true where worker is not null;
end$$;
grant execute on function public.pgn_desk(text,jsonb) to authenticated;
commit;
