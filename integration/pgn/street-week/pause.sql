-- Stop future awards, retain existing wallet and per-day deduplication records.
begin;
set local lock_timeout='4s';
alter table pgn_private.log disable trigger pgn_street_week;
commit;
