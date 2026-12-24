-- Production rollback proposal. Existing views and legacy writes remain available.
begin;
set local lock_timeout='3s';
update jnx_release.runtime set paused=true;
commit;
