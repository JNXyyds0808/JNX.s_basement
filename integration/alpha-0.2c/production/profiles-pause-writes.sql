-- PROPOSAL ONLY. Emergency read-preserving rollback after the approved column-grant change.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
revoke insert, update on public.profiles from PUBLIC,anon,authenticated;
revoke update (display_name,bio,avatar_url,last_seen_at) on public.profiles from PUBLIC,anon,authenticated;
commit;
