-- PROPOSAL ONLY. Do not apply without separate production database approval.
-- Keep legacy per-user heartbeat and profile editing. Registration uses the existing Auth trigger.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
lock table public.profiles in share row exclusive mode;

do $$
declare columns text; editable text[]:=array['display_name','bio','avatar_url','last_seen_at'];
begin
  if not (select relrowsecurity from pg_class where oid='public.profiles'::regclass)
     or (select count(*) from pg_attribute where attrelid='public.profiles'::regclass
       and attnum>0 and not attisdropped and attname=any(editable))<>4 then
    raise exception 'Profiles structure or RLS differs from the reviewed input';
  end if;
  select string_agg(quote_ident(attname),', ' order by attnum) into columns
    from pg_attribute where attrelid='public.profiles'::regclass and attnum>0 and not attisdropped;
  execute 'revoke insert, update on public.profiles from PUBLIC, anon, authenticated';
  execute format('revoke insert (%1$s), update (%1$s) on public.profiles from PUBLIC, anon, authenticated',columns);
  execute 'grant update (display_name,bio,avatar_url,last_seen_at) on public.profiles to authenticated';
  if exists (
    select from pg_attribute a where a.attrelid='public.profiles'::regclass and a.attnum>0 and not a.attisdropped
    and (has_column_privilege('anon',a.attrelid,a.attnum,'INSERT')
      or has_column_privilege('anon',a.attrelid,a.attnum,'UPDATE')
      or has_column_privilege('authenticated',a.attrelid,a.attnum,'INSERT')
      or has_column_privilege('authenticated',a.attrelid,a.attnum,'UPDATE')<>(a.attname=any(editable)))
  ) then raise exception 'Effective privileges differ, check inherited grants and grantors'; end if;
end $$;
commit;
