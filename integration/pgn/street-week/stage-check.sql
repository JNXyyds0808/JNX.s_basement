-- Run after install.sql in the same test transaction, ending with ROLLBACK.
do $$
declare
  reviewer uuid; contributor uuid; sid uuid; batch_id uuid;
begin
 if public.jnx_alpha_stage_target() is distinct from 'jnx-alpha-02-synthetic-v1'
 or exists(select from auth.users where email not like 'jfx-%@jnx.local' or email is null)
 then raise exception 'Not a synthetic project';end if;
 select u.id into strict reviewer from auth.users u join jnx05.control c on c.owner_id=u.id where u.email like 'jfx-a-%';
 select u.id into strict contributor from auth.users u where u.email like 'jfx-c-%';
 select s.id into strict sid from auth.sessions s where user_id=reviewer and (not_after is null or not_after>now()) order by created_at desc limit 1;
 update pgn_private.config set active=true;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',reviewer,'session_id',sid,'role','authenticated')::text,true);
 for i in 1..2 loop
  insert into pgn_private.batch(member,request,status,info,folder,version)
   values(contributor,gen_random_uuid(),'review','{}',gen_random_uuid()::text,4) returning id into batch_id;
  insert into pgn_private.log(happened,actor,task,action,revision)
   values('2026-12-28T04:52:00Z',contributor,batch_id,'finish:queued',2);
  perform set_config('pgn.stage_batch_'||i::text,batch_id::text,true);
 end loop;
 grant execute on function public.pgn_desk(text,jsonb) to authenticated;
end$$;
set local role authenticated;
do $$
begin
 for i in 1..2 loop
  perform public.pgn_desk('decide',jsonb_build_object('id',current_setting('pgn.stage_batch_'||i::text),
      'version',4,'result','approved','review','synthetic'));
 end loop;
end$$;
reset role;
do $$begin
 if (select count(*) from pgn_private.street_awards where submitted_on='2026-12-27')<>1
 or (select count(*) from jnx05.ledger l join pgn_private.street_awards a on a.batch=l.event
      where l.member=a.member and l.delta=10 and l.kind='activity')<>1
 or (select count(*) from pgn_private.batch where id in (current_setting('pgn.stage_batch_1')::uuid,current_setting('pgn.stage_batch_2')::uuid) and status='approved')<>2
 then raise exception 'Award verification failed';end if;
end$$;
select true as verified;
rollback;
