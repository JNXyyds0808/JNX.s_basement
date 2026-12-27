-- OPTIONAL and independently reversible. Only restricts direct profile reads.
-- Does not override SECURITY DEFINER routines, caches, messages or Realtime.
begin;
do $$begin
 if not exists(select from pg_class where oid='public.profiles'::regclass and relrowsecurity)
 then raise exception 'Verify existing profile RLS before installing';end if;
end$$;
create function pgn_private.visible_profile(candidate uuid) returns boolean
 language sql stable security definer set search_path='' as $$
 select not exists(select from pgn_private.config where worker=candidate)
  or candidate=auth.uid() or exists(select from jnx05.control where owner_id=auth.uid())
$$;
revoke all on function pgn_private.visible_profile(uuid) from public,authenticated,anon;
grant execute on function pgn_private.visible_profile(uuid) to authenticated;
create policy pgn_omit_worker on public.profiles as restrictive for select to authenticated
 using(pgn_private.visible_profile(id));
commit;
