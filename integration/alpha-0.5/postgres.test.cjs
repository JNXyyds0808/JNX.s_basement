// Requires a disposable, local cluster on a Unix socket, never a hosted URL.
const {Pool}=require('pg'),assert=require('node:assert/strict'),fs=require('node:fs'),{randomUUID:id}=require('node:crypto');
const dir=process.env.TEST_PG_SOCKET;
assert(dir?.startsWith('/')&&fs.existsSync(dir+'/PG_VERSION')===false);
const config={host:dir,user:'testowner',database:'postgres',port:5432,ssl:false};
const cluster=new Pool(config),dbName='jnx_'+Date.now();
const db=new Pool({...config,database:dbName,max:16});
const [o,a,b,c,d]=Array.from({length:5},id);
async function as(user,sql,params=[]){
 const cx=await db.connect();
 try{
   await cx.query('begin');
   await cx.query('set local role '+(user?'authenticated':'anon'));
   await cx.query("select set_config('request.jwt.claim.sub',$1,true)",[user||'']);
   const r=await cx.query(sql,params);await cx.query('commit');return r.rows;
 }catch(e){await cx.query('rollback');throw e}finally{cx.release()}
}
const api=async(user,op,body={})=>(await as(user,'select public.jnx05_api($1,$2) as result',[op,{request:id(),...body}]))[0].result;
const bad=async(p,msg)=>assert.rejects(p,msg);
const script=name=>fs.readFileSync(__dirname+'/'+name+'.sql','utf8');
const cfg={cap:34,values:{suggest:4,bug:6,test:6,feedback:4,study:8,relay:6},hint:12,product:'TEST',price:8,budget:8};
async function main(){
 await cluster.query('create database '+dbName);
 const cx=await db.connect();
 try{
 await cx.query(`do $$begin
 if not exists(select from pg_roles where rolname='authenticated') then create role authenticated;end if;
 if not exists(select from pg_roles where rolname='anon') then create role anon;end if;
 end$$;
 create schema auth;create schema storage;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table public.profiles(id uuid primary key);
 create table public.points_claims(user_id uuid,points int);
 create table public.points_bonus(user_id uuid,points int);
 create table public.points_shop_redemptions(user_id uuid,price int);
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text,metadata jsonb,primary key(bucket_id,name));
 alter table storage.objects enable row level security;
 grant usage on schema storage,auth to anon,authenticated;
 grant select,insert,update,delete on storage.objects to authenticated;
 insert into auth.users select unnest(array['${o}','${a}','${b}','${c}','${d}']::uuid[]);
 insert into public.profiles select * from auth.users;
 insert into public.points_claims values('${a}',20);
 insert into public.points_bonus values('${a}',6);
 insert into public.points_shop_redemptions values('${a}',2);`);
 await bad(cx.query(script('install')),/owner_id/);await cx.query('rollback');
 await cx.query(script('preflight'));
 // Start from an empty synthetic policy set. The unmodified release must fail closed.
 const plan=require('./production-plan.cjs');
 await bad(cx.query(plan),/Storage policies changed/);await cx.query('rollback');
 await cx.query(`alter table auth.users add column deleted_at timestamptz, add column is_anonymous boolean, add column banned_until timestamptz;
   create schema jnx_security;
   create table jnx_security.announcement_admins(user_id uuid);
   insert into jnx_security.announcement_admins values('${o}')`);
 const fixturePolicies=plan.replace(/is distinct from '[0-9a-f]{32}'/,'is distinct from NULL::text');
 await bad(cx.query(fixturePolicies),/Owner identity mismatch/);await cx.query('rollback');
 const synthetic=fixturePolicies.replace(/<> '[0-9a-f]{32}'/,`<> md5('jnx05-author:${o}')`);
 await cx.query(synthetic);
 assert.equal((await cx.query("select nullif(current_setting('jnx05.owner_id',true),'') is null as clear")).rows[0].clear,true);
 console.log('PASS release guards: changed Storage policies, wrong owner, transaction-local binding');
 await cx.query(script('storage-audit'));
 }finally{cx.release()}
 await bad(api(null,'state'),/permission denied/);
 await bad(api(id(),'state'),/需要登录/);
 await bad(as(a,'select * from jnx05.control'),/permission denied/);
 await bad(api(a,'configure',{config:cfg}),/站主/);
 await bad(api(a,'save',{action:'save',book:{id:id()}}),/站主/);
 await bad(api(a,'reviewer',{member:a,enable:true}),/成员/);
 const upload=(actor,key)=>as(actor,"insert into storage.objects values('jnx-library-v1',$1)",[key]);
 const images=()=>as(a,'select name from storage.objects');
 const image=id(),draft=id(),missing=id();
 await bad(upload(a,image+'/full'),/row-level security/);
 await bad(upload(o,'not-valid'),/row-level security/);
 for(const file of [image,draft])for(const type of ['full','read','thumb'])await upload(o,file+'/'+type);
 const book={id:id(),rev:0,title:'TEST',chapters:[image,draft].map((x,i)=>({id:id(),title:'T'+i,pages:[x],included:!i}))};
 const save=(action,patch={})=>api(o,'save',{book:{...book,...patch},action});
 await bad(save('publish',{cover:missing}),/未上传/);
 await save('save');book.rev++;
 assert.equal((await api(a,'library')).rows.length,0);assert.equal((await images()).length,0);
 const attempts=await Promise.allSettled([save('publish'),save('publish')]);
 assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);book.rev++;
 const row=(await api(a,'library')).rows[0];
 assert(!row.draft);assert.equal(row.released.chapters.length,1);
 assert(!row.released.chapters[0].pages);
 const focus=(await api(a,'library',{focus:book.id})).rows[0].released;
 assert.deepEqual(focus.chapters[0].pages,[image]);
 assert.equal((await images()).length,0);
 for(const key of ['read','thumb'])assert(await api(a,'media',{key:image+'/'+key}));
 for(const key of [image+'/full',draft+'/thumb'])assert.equal(await api(a,'media',{key}),false);
 await save('save',{cover:draft});book.rev++;
 assert.equal(await api(a,'media',{key:image+'/read'}),true);
 await save('hide');assert.equal((await images()).length,0);assert.equal(await api(a,'media',{key:image+'/thumb'}),false);
 const essay={id:id(),rev:0,kind:'essay',title:'TEST',body:'본문',chapters:[]};
 await api(o,'save',{book:essay,action:'publish'});
 assert.equal((await api(a,'library')).rows[0].released.kind,'essay');
 await api(a,'note',{item:{title:'private'}});
 assert.equal((await api(b,'state')).notes.length,0);
 console.log('PASS owner binding, ACL, storage policies, draft isolation, stale write, publish/withdraw, private notes');
 await bad(api(o,'configure',{config:{...cfg,tasks:{test:'a'.repeat(241)}}}),/任务/);
 await api(o,'configure',{config:{...cfg,tasks:{test:'提交兼容性测试结果'}}});
 assert.equal((await api(a,'state')).config.tasks.test,'提交兼容性测试结果');
 for(const member of [b,c])await api(o,'reviewer',{member,enable:true});
 const submit=async(user,kind='bug',request=id())=>{
   await api(user,'submit',{kind,request,partner:kind==='relay'?c:null,evidence:'test case rigorous evidence '+request,subject:'test '+kind,target:essay.id});return request;
 };
 const review=(actor,ticket,request=id())=>api(actor,'review',{id:ticket,approve:true,note:'checked test steps',request});
 const ticket=await submit(a);
 await bad(api(a,'submit',{kind:'test',subject:'again',evidence:'test case rigorous evidence '+ticket}),/相同证据/);
 await bad(review(a,ticket),/不可审核/);
 await bad(review(b,await submit(b)),/不可审核/);
 await review(b,ticket);await bad(review(b,ticket),/duplicate/);
 assert.equal((await api(a,'state')).balance,0);
 const request=id();await Promise.all(Array.from({length:10},()=>review(c,ticket,request)));
 assert.equal((await api(a,'state')).balance,6);
 await bad(api(c,'note',{request,item:{}}),/编号/);
 const tickets=await Promise.all(['feedback','test','study','relay','suggest','bug'].map(k=>submit(a,k)));
 await bad(review(o,tickets[3]),/不可审核/);
 await bad(api(b,'reply',{id:tickets[3],note:'checked both responses',approve:true}),/同伴/);
 await api(c,'reply',{id:tickets[3],note:'checked both responses',approve:true});
 await bad(review(c,tickets[3]),/不可审核/);
 await Promise.all(tickets.map(x=>review(o,x)));
 assert.equal((await api(c,'state')).balance,6);
 console.log('PASS invited partner acknowledgment and exclusion from review, two independent wallets');
 const state=await api(a,'state');assert.equal(state.balance,34);assert.equal(state.earned,34);assert.equal(state.legacy,24);
 const buy=(actor,item='hint')=>api(actor,'buy',{item,price:item==='hint'?12:8,product:'TEST'});
 await bad(api(a,'buy',{item:'hint',price:1}),/价格/);
 const spent=await Promise.allSettled(Array.from({length:10},()=>buy(a)));
 assert.equal(spent.filter(r=>r.status==='fulfilled').length,2);
 assert.equal((await api(a,'state')).balance,10);
 await review(o,await submit(d,'study'));
 const orders=await Promise.allSettled([buy(a,'reward'),buy(d,'reward')]);
 assert.equal(orders.filter(r=>r.status==='fulfilled').length,1);
 const order=(await api(o,'state')).orders[0];
 await bad(api(a,'settle',{id:order.id,approve:true}),/审核/);
 const refunded=await Promise.allSettled([1,2].map(()=>api(o,'settle',{id:order.id,approve:false})));
 assert.equal(refunded.filter(r=>r.status==='fulfilled').length,1);
 assert.equal((await api(a,'state')).balance,10);
 assert.equal((await api(d,'state')).balance,8);
 assert.equal((await api(a,'state')).legacy,24);
 console.log('PASS legacy 24 intact, independent reviewers, dedup, 34 cap, 10 retries, 10 concurrent debits, monthly budget and one refund');
 await db.query(script('pause'));await bad(api(a,'state'),/permission denied/);
 await bad(upload(o,id()+'/full'),/row-level security|permission denied/);
 await db.query(script('resume'));assert.equal((await api(a,'state')).balance,10);
 console.log('PASS rollback and restore');
}
main().catch(e=>{console.error(e.message,e.where,e.position);process.exitCode=1}).finally(async()=>{
 await db.end();await cluster.query('drop database if exists '+dbName);await cluster.end()
});
