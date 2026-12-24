-- Production proposal only. Preserve the existing operator's Auth identity.
do $$
declare administrator_id uuid;
begin
 select id into strict administrator_id from auth.users
 where lower(btrim(email))='jnxyyds@jnx.local' and deleted_at is null
   and not coalesce(is_anonymous,false);
 insert into jnx_security.announcement_admins(user_id) values(administrator_id);
end $$;
