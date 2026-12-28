begin;
set local lock_timeout='4s';
alter table pgn_private.batch enable trigger pgn_valid_atlas;
grant execute on function public.pgn_coverage(),pgn_private.covered_ids() to anon,authenticated;
grant execute on function public.pgn_archive(text,jsonb),pgn_private.archive(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
