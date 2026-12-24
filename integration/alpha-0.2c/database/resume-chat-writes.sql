begin;
select pg_advisory_xact_lock(284522,1);
update jnx_chat.runtime set paused=false;
commit;
