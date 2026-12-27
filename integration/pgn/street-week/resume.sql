-- Review any missed approvals separately. This never replays the log.
begin;
set local lock_timeout='4s';
alter table pgn_private.log enable trigger pgn_street_week;
commit;
