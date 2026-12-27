-- Operator only. No public RPC, no file content or member identifier.
-- After verifying the archival copy, use Storage API for physical deletions.
select b.id,b.status,b.created,b.folder,
 array_agg(o.name order by f.idx) filter(where o.name is not null) as retained_objects
from pgn_private.batch b join pgn_private.file f on f.batch=b.id
left join storage.objects o on o.bucket_id='jnx-pgn-inbox' and o.name=b.id::text||'/'||f.id::text
where b.status in ('withdrawn','approved','rejected') or (b.status='draft' and b.created<now()-interval '2 hours')
group by b.id order by b.created;
