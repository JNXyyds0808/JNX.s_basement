// 0.5.7. Rebuild the two original functions with a narrow validation change.
// No table writes or grant changes. Use --rollback to restore the 0.5.6 checks.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const digest=s=>createHash('md5').update(s).digest('hex');
function migration(reverse=false){
 const statements=['begin;',"set local lock_timeout='4s';"];
 for(const [file,name,condition,next] of [
  ['assistant','dispatch','coalesce(length(verdict),0) not between 1 and 800','length(verdict)>800'],
  ['coverage','archive',"not coalesce(length(verdict) between 1 and 500,false) then raise exception 'PGN：请填写 1 至 500 字复核意见'",
   "op='revoke' and verdict is null then raise exception 'PGN：请填写撤销原因';end if;\n  if length(verdict)>500 then raise exception 'PGN：复核意见最多 500 字'"]
 ]){
  const source=fs.readFileSync(path.resolve(__dirname,'..',file,'install.sql'),'utf8');
  const start=source.indexOf('create function pgn_private.'+name+'(');
  if(start<0||!source.includes(condition))throw Error('Missing validation');
  const old=source.slice(start,source.indexOf('end$$;',start)+6).replace('create function','create or replace function');
  const changed=old.replace("verdict text:=btrim(body->>'review');","verdict text:=nullif(btrim(body->>'review'),'');").replace(condition,next);
  if(!changed.includes(next)||!changed.includes('verdict text:=nullif'))throw Error('Patch mismatch');
  const [from,to]=reverse?[changed,old]:[old,changed];
  const expected=digest(from.split('$$')[1]);
  statements.push("do $$begin if (select md5(prosrc) from pg_proc where oid='pgn_private."+name+"(text,jsonb)'::regprocedure) is distinct from '"+expected+"' then raise exception 'Unexpected "+name+" baseline';end if;end$$;",to);
 }
 return [...statements,'commit;'].join('\n');
}
if(require.main===module)console.log(migration(process.argv.includes('--rollback')));
module.exports=migration;
