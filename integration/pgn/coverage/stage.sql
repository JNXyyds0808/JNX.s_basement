-- Synthetic project only. Append to the rendered migration before its COMMIT.
do $$declare owner_session jsonb; helper_session jsonb;
begin
 if public.jnx_alpha_stage_target() is distinct from 'jnx-alpha-02-synthetic-v1'
 or exists(select from auth.users where email is null or email not like 'jfx-%@jnx.local')
 then raise exception 'Expected synthetic fixture';end if;
 select jsonb_build_object('sub',s.user_id,'session_id',s.id,'role','authenticated') into strict owner_session
 from auth.sessions s join jnx05.control c on c.owner_id=s.user_id
 where s.not_after>now() or s.not_after is null order by s.created_at desc limit 1;
 select jsonb_build_object('sub',s.user_id,'session_id',s.id,'role','authenticated') into strict helper_session
 from auth.sessions s join auth.users u on u.id=s.user_id
 where u.email like 'jfx-b-%' and (s.not_after>now() or s.not_after is null) order by s.created_at desc limit 1;
 update pgn_private.config set active=true,worker=(helper_session->>'sub')::uuid,assigned_at='2000-01-01'::timestamptz;
 perform set_config('pgntest.owner',owner_session::text,true);
 perform set_config('request.jwt.claims',helper_session::text,true);
 perform set_config('pgntest.road',(select min(id) from pgn_private.map_object where id like 'R-%'),true);
end$$;
set local role authenticated;
do $$declare doc jsonb; ref text;
begin
 doc:=jsonb_build_object('request',gen_random_uuid(),'folder',gen_random_uuid(),'title','synthetic','rows',
    (select jsonb_agg(jsonb_build_object('ref','photo-'||i::text,'targets',jsonb_build_array(current_setting('pgntest.road'))))
       from generate_series(1,140) i));
 ref:=public.pgn_archive('submit',doc)#>>'{}';
 if public.pgn_coverage()<>'[]'::jsonb then raise exception 'unapproved visibility';end if;
 perform set_config('request.jwt.claims',current_setting('pgntest.owner'),true);
 perform public.pgn_archive('approve',jsonb_build_object('id',ref,'review','test'));
 perform set_config('pgntest.import',ref,true);
end$$;
set local role anon;
do $$begin
 if public.pgn_coverage()<>jsonb_build_array(current_setting('pgntest.road'))
 or has_function_privilege('anon','public.pgn_archive(text,jsonb)','execute')
 then raise exception 'unexpected visibility';end if;
end$$;
set local role authenticated;
do $$begin
 perform public.pgn_archive('revoke',jsonb_build_object('id',current_setting('pgntest.import'),'review','test'));
 if public.pgn_coverage()<>'[]'::jsonb then raise exception 'revocation failed';end if;
end$$;
reset role;
select true as verified;
rollback;
