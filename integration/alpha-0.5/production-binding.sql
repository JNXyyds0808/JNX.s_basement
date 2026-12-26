-- Embedded by production-plan.cjs in the install transaction. Not a standalone installer.
-- The comparison pins the previously verified UUID without including it in this repository.
do $bind$
declare owner_uuid uuid;
begin
  if to_regprocedure('public.jnx_alpha_stage_target()') is not null then raise exception 'Wrong target';end if;
  if not (select relrowsecurity from pg_class where oid='storage.objects'::regclass)
     or (select md5(string_agg(concat_ws('|',policyname,permissive,roles::text,cmd,coalesce(qual,''),coalesce(with_check,'')),E'
' order by policyname)) from pg_policies where schemaname='storage' and tablename='objects') is distinct from 'eea55ae7e23e0d5b6a80e0dd6c5f7400'
     then raise exception 'Storage policies changed. Repeat preflight.';end if;
  perform user_id,points from public.points_bonus limit 0;
  perform user_id,points from public.points_claims limit 0;
  perform user_id,price from public.points_shop_redemptions limit 0;
  select user_id into strict owner_uuid from jnx_security.announcement_admins;
  if md5('jnx05-author:'||owner_uuid::text) <> '556a66751461744338dc06307663a598' or not exists (
    select from auth.users u join public.profiles p on p.id=u.id where u.id=owner_uuid and u.deleted_at is null
    and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())
  ) then raise exception 'Owner identity mismatch';end if;
  perform set_config('jnx05.owner_id',owner_uuid::text,true);
end $bind$;
