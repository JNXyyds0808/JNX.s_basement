-- Alpha 0.5.5. Additive migration. Run once as the same operator as 0.5.4.
begin;
set local lock_timeout='4s';
do $$
begin
 if (select count(*) from jnx05.control)<>1
    or not exists(select from pg_proc where oid='pgn_private.dispatch(text,jsonb)'::regprocedure
        and prosecdef and proowner=(select relowner from pg_class where oid='pgn_private.log'::regclass))
    or not exists(select from pg_proc where oid='jnx05.post(uuid,uuid,text,text,integer)'::regprocedure
        and md5(prosrc)='c2d94654da53d3248e9146055be99a6b')
    or exists(select from information_schema.role_table_grants where table_schema='pgn_private'
        and grantee in ('PUBLIC','authenticated','anon'))
 then raise exception 'PGN prerequisites changed';end if;
end$$;

-- Only the original submitter and day are relevant. Never copy location or media.
create table pgn_private.street_awards(
 campaign text not null, member uuid not null, submitted_on date not null,
 batch uuid not null unique, awarded_at timestamptz not null default clock_timestamp(),
 primary key(campaign,member,submitted_on)
);
alter table pgn_private.street_awards enable row level security;
revoke all on pgn_private.street_awards from public,anon,authenticated;
create index pgn_finish_time on pgn_private.log(task,happened) where action='finish:queued';

-- Invoked in the existing private dispatch transaction. No client-callable award operation.
create function pgn_private.street_credit() returns trigger
 language plpgsql security invoker set search_path='' as $$
declare
 recipient uuid;
 submitted date;
begin
 if new.actor is null or new.actor is distinct from auth.uid()
    or pgn_private.actor() is distinct from 'owner' then
   raise exception 'Unverified PGN reviewer';
 end if;
 select b.member into strict recipient from pgn_private.batch b
 where b.id=new.task and b.version=new.revision and b.status='approved' and b.folder is not null;
 if recipient=new.actor then return new;end if;
 -- First successful finish, not draft time, review date or subsequent re-queue.
 select (min(l.happened) at time zone 'America/New_York')::date into submitted
 from pgn_private.log l where l.task=new.task and l.action='finish:queued' and l.actor=recipient;
 if submitted is null or submitted not between date '2026-12-27' and date '2027-01-02' then return new;end if;
 insert into pgn_private.street_awards(campaign,member,submitted_on,batch)
 values('great-neck-2026w1',recipient,submitted,new.task)
 on conflict(campaign,member,submitted_on) do nothing;
 if found then
   perform jnx05.post(recipient,new.task,'activity',
     '街角征集周 · '||to_char(submitted,'YYYY-MM-DD')||' 投稿 · '||left(new.task::text,8),10);
 end if;
 return new;
end$$;
revoke all on function pgn_private.street_credit() from public,anon,authenticated;
create trigger pgn_street_week after insert on pgn_private.log
 for each row when(new.action='decide:approved') execute function pgn_private.street_credit();
commit;
