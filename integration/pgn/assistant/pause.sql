-- Non-destructive rollback. Leave existing photos inaccessible for reconciliation.
begin;
select pgn_private.unassign();
revoke execute on function public.pgn_desk(text,jsonb) from public,anon,authenticated;
commit;
