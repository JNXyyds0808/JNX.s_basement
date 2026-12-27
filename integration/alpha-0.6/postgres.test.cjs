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
const api=async(user,op,body={})=>(await as(user,'select public.jnx06_api($1,$2) as result',[op,{request:id(),...body}]))[0].result;
const bad=async(p,msg)=>assert.rejects(p,msg);
const script=name=>fs.readFileSync(__dirname+'/'+name+'.sql','utf8');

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
 await cx.query(`alter table auth.users add column deleted_at timestamptz, add column banned_until timestamptz, add column is_anonymous boolean;
 create table public.chat_messages(user_id uuid,content text);
 create table public.private_messages(sender_id uuid,content text);
 grant insert on public.chat_messages,public.private_messages to authenticated;`);
 await cx.query("select set_config('jnx05.owner_id',$1,false)",[o]);
 await cx.query(script('../alpha-0.5/install'));
 await cx.query(script('install'));
 }finally{cx.release()}
 const q=s=>db.query(s);
 const points=()=>api(a,'points');
 await bad(api(null,'feed'),/permission/);
 await bad(api(id(),'feed'),/登录/);
 await bad(as(b,'select * from jnx06.aliases'),/permission/);
 await api(a,'alias',{member:b,name:'同学'});
 assert.equal((await api(a,'aliases')).names[b],'同学');
 assert.deepEqual((await api(c,'aliases')).names,{});
 await bad(api(b,'alias',{member:b,name:'自己'}),/备注/);
 const pic=async(user,kind='moments')=>{
  const data=await api(user,'reserve',{kind});
  const write=who=>as(who,"insert into storage.objects values('jnx-community-v1',$1)",[data.path]);
  await bad(write(d),/row-level/);await write(user);
  return data.id
 };
 const imgs=await Promise.all([pic(a),pic(a),pic(a)]);
 await bad(api(b,'asset',{id:imgs[0]}),/不可用/);
 await bad(api(b,'reserve',{kind:'shop'}),/权限/);
 const post=(who,image)=>api(who,'post',{images:[image],body:'练习',title:'今日'});
 await bad(post(b,imgs[0]),/图片/);
 const published=await Promise.allSettled(imgs.map(img=>post(a,img)));
 assert.equal(published.filter(x=>x.status==='fulfilled').length,2);
 const feed=await api(b,'feed',{member:a});
 assert.equal(feed.posts.length,2);
 const first=feed.posts[0];
 assert((await api(b,'asset',{id:first.images[0]})).path.startsWith(a));
 await Promise.all([1,2].map(()=>api(b,'like',{id:first.id,liked:true})));
 const request=id();
 await Promise.all([1,2].map(()=>api(b,'comment',{request,id:first.id,body:'很棒'})));
 const updated=(await api(b,'feed')).posts[0];
 assert.equal(updated.likes,1);assert.equal(updated.comments.length,1);
 await bad(api(b,'comment',{request,id:first.id,body:'不能重放'}),/冲突/);
 await api(b,'like',{id:first.id,liked:false});
 assert.equal((await api(b,'feed')).posts[0].likes,0);
 console.log('PASS private aliases, auth, linked images, two-post race, comments and likes');
 const day=(await points()).day;
 assert.equal((await points()).activity,10);
 await bad(api(a,'claim',{day,kind:'second'}),/尚未/);
 await Promise.all(Array.from({length:8},()=>api(a,'claim',{kind:'first',day})));
 assert.equal((await points()).balance,5);
 await as(a,"insert into public.chat_messages values($1,'hi'),($1,'hello')",[a]);
 await as(a,"insert into public.private_messages values($1,'test')",[a]);
 assert.equal((await points()).activity,15);
 await api(a,'heartbeat',{seconds:900});
 await q("update jnx06.daily set last_ping=now()-interval '60 seconds',seconds=840");
 await Promise.all([1,2,3].map(()=>api(a,'heartbeat')));
 assert.equal((await points()).activity,25);assert.equal((await points()).unclaimed,1);
 await api(a,'claim',{kind:'second',day});
 assert.equal((await points()).balance,15);
 assert.equal((await points()).legacy,24);
 await q(`insert into jnx06.daily(member,day,seconds,messages,posts)
 select '${c}',jnx06.monday('${day}')-n,900,3,1 from generate_series(1,5)n;
 select jnx06.record_day('${c}',jnx06.monday('${day}')-1);`);
 await Promise.all([1,2].map(()=>q('select jnx06.settle_due()')));
 assert.equal((await api(c,'points')).balance,35);
 console.log('PASS server-time heartbeat, both message channels, daily claims, duplicate prevention, daily and weekly catch-up');
 const good={id:id(),price:12,name:'测试',description:'',image:await pic(o,'shop'),enabled:true};
 const shop={items:[good],budget:24,version:0};
 await bad(api(b,'shop',shop),/站主/);
 await api(o,'shop',shop);
 await bad(api(o,'shop',shop),/其他页面/);
 await bad(api(a,'buy',{...good,price:2}),/变更/);
 const buys=await Promise.allSettled([1,2,3,4].map(()=>api(a,'buy',good)));
 assert.equal(buys.filter(x=>x.status==='fulfilled').length,1);
 const order=(await points()).orders[0];
 assert.equal((await points()).balance,3);
 await bad(api(b,'settle',{id:order.id,approve:true}),/站主/);
 await api(o,'settle',{id:order.id,approve:false});
 assert.equal((await points()).balance,15);
 await q(script('pause'));await bad(points(),/permission/);
 assert.equal((await as(a,"select public.jnx05_api('state','{}') data"))[0].data.balance,15);
 await q(script('resume'));assert.equal((await points()).balance,15);
 console.log('PASS admin catalog isolation, stale form, concurrent orders, refund, pause and restore');
}
main().catch(e=>{console.error(e.message,e.where,e.position);process.exitCode=1}).finally(async()=>{
 await db.end();await cluster.query('drop database if exists '+dbName);await cluster.end()
});
