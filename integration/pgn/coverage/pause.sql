-- Disable both paths, including private calls, without removing any data.
begin;
set local lock_timeout='4s';
revoke execute on function public.pgn_coverage(),pgn_private.covered_ids() from public,anon,authenticated;
revoke execute on function public.pgn_archive(text,jsonb),pgn_private.archive(text,jsonb) from public,anon,authenticated;
alter table pgn_private.batch disable trigger pgn_valid_atlas;
notify pgrst,'reload schema';
commit;
