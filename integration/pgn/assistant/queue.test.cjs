// Unix socket of a disposable test cluster only. No real credentials.
const {Pool}=require('pg'),assert=require('node:assert/strict'),fs=require('node:fs'),{randomUUID:id}=require('node:crypto');
const host=process.env.TEST_PG_SOCKET;
assert(host?.startsWith('/')&&fs.existsSync(host+'/.s.PGSQL.5432'));
const cfg={host,user:'testowner',port:5432,database:'postgres',ssl:false},name='dot_'+Date.now();
const root=new Pool(cfg),db=new Pool({...cfg,database:name});
const [owner,dot,alice,bob,guest]=Array.from({length:5},id);
const sql=(s,v)=>db.query(s,v).then(r=>r.rows),script=f=>fs.readFileSync(__dirname+'/'+f+'.sql','utf8');
const sessions=new Map();
async function connect(u){
 const sid=id();
 await sql('insert into auth.sessions(id,user_id) values($1,$2)',[sid,u]);sessions.set(u,sid);return sid;
}
async function as(u,query,args=[],sid=sessions.get(u)){
 const c=await db.connect();
 try{
  await c.query('begin');await c.query('set local role '+(u?'authenticated':'anon'));
  await c.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:u,session_id:sid})]);
  const result=await c.query(query,args);await c.query('commit');return result.rows;
 }catch(e){await c.query('rollback');throw e}finally{c.release()}
}
const api=async (u,op,body={},sid)=> (await as(u,'select public.pgn_desk($1,$2) as result',[op,body],sid))[0].result;
const bad=async p=>assert.rejects(p);
const assign=(u,name)=>sql("select pgn_private.assign($1,$2,'2026-01-01 00:00:00Z')",[u,name]);
const file={label:'IMG_0111.jpg',bytes:1400,mime:'image/jpeg'};
const info={category:'street',lon:-73.72,lat:40.79,targets:['B-3BB83D6C7D'],heading:0,note:'a private caption',photoDirections:[]};
const batch=()=>({request:id(),info,files:[file],consent:true});
const write=(u,path,b='jnx-pgn-inbox')=>as(u,"insert into storage.objects values($1,$2,$3)",[b,path,{size:file.bytes,mimetype:file.mime}]);
async function seed(){
 await root.query('create database '+name);
 await db.query(`do $$begin
 if not exists(select from pg_roles where rolname='authenticated') then create role authenticated;end if;
 if not exists(select from pg_roles where rolname='anon') then create role anon;end if;end$$;
 create schema auth;create schema storage;create schema jnx05;create schema jnx_security;
 create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
 create table auth.users(id uuid primary key,email text,created_at timestamptz default '2026-01-01Z',last_sign_in_at timestamptz default now(),is_anonymous boolean default false,deleted_at timestamptz,banned_until timestamptz,raw_user_meta_data jsonb);
 create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz default now(),not_after timestamptz);
 create table public.profiles(id uuid primary key,username text);
 alter table public.profiles enable row level security;
 grant select on public.profiles to authenticated;
 create policy roster on public.profiles for select to authenticated using(true);
 create table jnx05.control(owner_id uuid);create table jnx05.reviewers(member uuid);create table jnx_security.announcement_admins(user_id uuid);
 create table storage.objects(bucket_id text,name text,metadata jsonb,primary key(bucket_id,name));
 create table storage.buckets(id text primary key,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 alter table storage.objects enable row level security;
 grant usage on schema storage,auth to anon,authenticated;
 grant select,insert,update,delete on storage.objects to anon,authenticated;
 create policy hostile_existing on storage.objects for all to public using(true) with check(true);`);
 let n=0;
 for(const u of [owner,dot,alice,bob,guest]){
   const user=['owner','robot','alpha','bravo','guest'][n++];
   await sql('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)',[u,user+'@jnx.local',{jnx_needs_password:u===guest,role:'assistant'}]);
   await sql('insert into public.profiles values($1,$2)',[u,user]);await connect(u);
 }
 await sql('insert into jnx05.control values($1)',[owner]);
 await sql(script('install'));
}
async function rewards(){
 const seedSql=fs.readFileSync(__dirname+'/../../alpha-0.5/install.sql','utf8');
 await sql(seedSql.slice(seedSql.indexOf('create table jnx05.ledger('),seedSql.indexOf('create table jnx05.requests(')));
 await sql(seedSql.slice(seedSql.indexOf('create function jnx05.post('),seedSql.indexOf('create function jnx05.earned(')));
 await sql(script('../street-week/install'));
 await bad(as(alice,"select * from pgn_private.street_awards"));
 await bad(as(owner,"insert into pgn_private.street_awards default values"));
 await bad(as(dot,"insert into pgn_private.log(action) values('decide:approved')"));
 const prepare=async(u,instant)=>{
   const r=await api(u,'reserve',batch()),job={id:r.id};
   await write(u,r.id+'/'+r.files[0].id);await api(u,'finish',job);
   await sql("update pgn_private.log set happened=$2 where task=$1 and action='finish:queued'",[r.id,instant]);
   await api(dot,'claim',{...job,version:2});
   await api(dot,'submit',{...job,version:3,folder:id(),note:'synthetic only'});
   return {...job,version:4,result:'approved',review:'verified'};
 };
 const approve=j=>api(owner,'decide',j);
 const day='2026-12-27T05:00:00Z',first=await prepare(alice,day),second=await prepare(alice,'2026-12-28T04:59:59Z');
 await bad(api(alice,'decide',first));await bad(api(dot,'decide',first));
 await Promise.all([approve(first),approve(second)]);
 await bad(approve(first));
 const credits=()=>sql('select member,delta,balance::int,kind,actor from jnx05.ledger order by seq');
 assert.deepEqual(await credits(),[{member:alice,delta:10,balance:10,kind:'activity',actor:owner}]);
 const [credited]=await sql("select batch from pgn_private.street_awards where submitted_on='2026-12-27'");
 await api(alice,'withdraw',{id:credited.batch,version:5});
 await approve(await prepare(alice,day));
 await approve(await prepare(owner,day));
 await approve(await prepare(alice,'2026-12-27T04:59:59Z'));
 await approve(await prepare(alice,'2027-01-03T05:00:00Z'));
 await approve({...await prepare(bob,day),result:'rejected'});
 assert.equal((await credits()).length,1);
 await approve(await prepare(alice,'2026-12-28T05:00:00Z'));
 await approve(await prepare(bob,day));
 const final=await prepare(alice,'2027-01-03T04:59:59Z');
 await sql("alter table jnx05.ledger add constraint test_block check (balance<30)");
 await bad(approve(final));
 assert.equal((await sql('select status from pgn_private.batch where id=$1',[final.id]))[0].status,'review');
 await sql("alter table jnx05.ledger drop constraint test_block");
 await approve(final);
 assert.deepEqual((await credits()).map(r=>r.balance),[10,20,10,30]);
 await sql(script('../street-week/pause'));
 await approve(await prepare(bob,'2026-12-29T12:00:00Z'));
 assert.equal((await credits()).length,4);
 await sql(script('../street-week/resume'));
 await approve(await prepare(bob,'2026-12-30T12:00:00Z'));
 assert.equal((await credits()).length,5);
 console.log('PASS actual submission date, ET boundaries, same-day concurrency, withdrawal, rejection, self-review, cross-user, wallet rollback, pause/resume');
}
async function test(){
 await seed();
 await bad(api(null,'list'));assert.equal((await api(dot,'list')).role,'disabled');
 await bad(as(dot,'select * from pgn_private.config'));await bad(as(owner,'select pgn_private.unassign()'));
 await bad(assign(owner,'owner'));await bad(assign(guest,'guest'));await bad(assign(dot,'alpha'));
 const ops=await db.connect();
 try{
   const activate=script('activate').replace('begin;',`begin;
    set local pgn.confirmed_uuid='${dot}';
    set local pgn.confirmed_login='robot';
    set local pgn.confirmed_created='2026-01-01 00:00:00Z';`);
   await bad(ops.query(activate));await ops.query('rollback');
   await ops.query("insert into storage.buckets values('jnx-pgn-inbox',false,12582912,array['image/jpeg','image/png','image/webp'])");
   await bad(ops.query(script('activate')));await ops.query('rollback');
   await ops.query(activate);
 }finally{ops.release()}
 await bad(assign(alice,'alpha'));
 await sql(script('visibility'));
 const roster=u=>as(u,'select id from public.profiles where id=$1',[dot]);
 assert.equal((await roster(alice)).length,0);assert.equal((await roster(owner)).length,1);
 assert.equal((await roster(dot)).length,1);
 assert.equal((await as(alice,'select * from public.profiles')).length,4);
 await sql(script('visibility-rollback'));assert.equal((await roster(alice)).length,1);
 console.log('PASS optional roster filtering and rollback');
 assert.equal((await api(dot,'list')).role,'relogin');const sid=await connect(dot);
 assert.equal((await api(dot,'list')).role,'assistant');
 if(process.argv.includes('--rewards'))return rewards();
 if(process.argv.includes('--coverage'))return require('../coverage/verify.cjs')({api,sql,as,bad,batch,write,script,alice,bob,dot,owner,guest,id,sid});
 await sql("update auth.users set banned_until=now()+interval '30 minutes' where id=$1",[dot]);
 assert.equal((await api(dot,'list')).role,'disabled');
 await sql('update auth.users set banned_until=null where id=$1',[dot]);
 console.log('PASS disabled default, guest/owner/wrong login, untrusted metadata, fresh session and ban');
 const form=batch();
 await bad(api(dot,'reserve',form));await bad(api(alice,'reserve',{...form,info:{...info,category:'shop-interior'}}));
 await bad(api(alice,'reserve',{...form,info:{...info,heading:360}}));
 const r=await api(alice,'reserve',form),job={id:r.id,version:2},ref={id:r.id,file:r.files[0].id};
 const path=r.id+'/'+ref.file;
 await bad(api(alice,'finish',job));await bad(write(bob,path));await bad(write(null,path));await bad(write(dot,path));await bad(write(alice,id()+'/'+id()));
 await write(alice,path);assert((await api(alice,'reserve',form)).files[0].stored);
 await bad(api(alice,'reserve',{...form,files:[{...file,label:'test.jpg'}]}));
 await api(alice,'finish',job);await api(alice,'finish',job);
 await write(bob,'keep','old-bucket');
 for(const u of [null,owner,dot,bob,alice]){
  assert.deepEqual(await as(u,'select name from storage.objects'),[{name:'keep'}]);
  assert.deepEqual(await as(u,"delete from storage.objects where bucket_id='jnx-pgn-inbox' returning name"),[]);
 }
 assert.deepEqual((await api(bob,'list')).rows,[]);assert.deepEqual(await api(bob,'history'),[]);
 await bad(api(bob,'claim',job));await bad(api(bob,'withdraw',job));await bad(api(dot,'photo',ref));
 const locked=(await api(dot,'list')).rows[0];assert.deepEqual(locked.files,[]);assert.deepEqual(Object.keys(locked.info),['category']);
 console.log('PASS private reservations, no cross-account access, retry, private bucket even under broad existing policies');
 const claims=await Promise.allSettled([api(dot,'claim',job),api(dot,'claim',job)]);
 assert.equal(claims.filter(x=>x.status==='fulfilled').length,1);
 assert.equal((await api(dot,'photo',ref)).path,path);
 const sid2=await connect(dot);await bad(api(dot,'photo',ref,sid2));
 const done={...job,version:3,folder:'SyntheticOnly000111',note:'done'};
 await bad(api(dot,'submit',done));await bad(api(bob,'photo',ref));await bad(api(dot,'decide',{...done,result:'approved',review:'ok'},sid));
 await sql("update pgn_private.batch set expires=now()-interval '1 minute'");
 await bad(api(dot,'photo',ref,sid));await api(dot,'claim',{...job,version:3});
 await bad(api(dot,'submit',done,sid));await bad(api(dot,'submit',{...done,version:4,folder:'https://example.invalid'}));
 await api(dot,'issue',{...done,version:4});await bad(api(dot,'photo',ref));
 await bad(api(owner,'decide',{...job,version:5,result:'approved',review:'check'}));
 await api(owner,'decide',{...job,version:5,result:'queued',review:'retry'});
 await api(dot,'claim',{...job,version:6});
 await api(dot,'submit',{...done,version:7});await bad(api(dot,'submit',{...done,version:7}));
 await bad(api(dot,'photo',ref));assert.equal((await api(owner,'list')).rows[0].folder,done.folder);
 await bad(api(dot,'decide',{...job,version:8,result:'approved',review:'x'}));
 await api(owner,'decide',{...job,version:8,result:'approved',review:'verified'});
 assert.equal((await api(alice,'history'))[0].status,'approved');
 console.log('PASS concurrent claim, lease expiry/fencing, exception, resubmission, separate review');
 await api(alice,'withdraw',{...job,version:9});await bad(api(owner,'photo',ref));
 assert.equal((await api(owner,'list')).rows.length,0);
 const x=await api(bob,'reserve',batch()),p={id:x.id,file:x.files[0].id};
 await write(bob,p.id+'/'+p.file);await api(bob,'finish',p);await api(dot,'claim',{id:x.id,version:2});
 await sql('delete from auth.sessions where id=$1',[sid2]);await bad(api(dot,'photo',p));
 await sql(script('pause'));
 await bad(api(dot,'list'));await bad(api(owner,'list'));
 assert.deepEqual(await sql('select worker,active from pgn_private.config'),[{worker:null,active:false}]);
 assert.equal((await sql("select count(*) from storage.objects where bucket_id='jnx-pgn-inbox'"))[0].count,'2');
 assert.equal((await sql('select status from pgn_private.batch where id=$1',[p.id]))[0].status,'queued');
 console.log('PASS withdrawal, deleted session, rollback, preserved files and released queue');
}
test().catch(e=>{console.error(e.message,e.where||'',e.stack?.split('\n').filter(s=>s.includes('test.cjs')).slice(-3));process.exitCode=1}).finally(async()=>{
 await db.end();await root.query('drop database if exists '+name);await root.end();
});
