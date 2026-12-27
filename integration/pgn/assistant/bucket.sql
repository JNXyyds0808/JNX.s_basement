-- Run transactionally with install.sql, with zero pre-existing objects or bucket.
do $$
begin
 if exists(select from storage.objects where bucket_id='jnx-pgn-inbox') then
  raise exception 'Unexpected existing inbox objects';
 end if;
 insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('jnx-pgn-inbox','jnx-pgn-inbox',false,12582912,array['image/jpeg','image/png','image/webp']);
end$$;
