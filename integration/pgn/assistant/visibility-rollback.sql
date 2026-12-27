begin;
drop policy if exists pgn_omit_worker on public.profiles;
drop function if exists pgn_private.visible_profile(uuid);
commit;
