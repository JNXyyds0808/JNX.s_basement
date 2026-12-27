// Only the separate project with the signed-in synthetic fixture and a matching target marker.
const {createClient}=require('../alpha-0.2c/node_modules/@supabase/supabase-js');
const fs=require('node:fs'),assert=require('node:assert/strict'),{randomUUID:uuid}=require('node:crypto');
async function test(){
 const {stagePublicConfig,verifyStage}=await import('../alpha-0.2c/managed/target.mjs');
 const {ref,url,key}=stagePublicConfig(),fixture=JSON.parse(fs.readFileSync(process.env.JNX_STAGE_FIXTURE));
 assert(ref===fixture.ref);
 const connect=()=>createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
 const guest=connect();
 await verifyStage(guest);
 async function login(role){
   const c=connect(),acct=fixture.principals[role];
   assert(new RegExp('^jfx-'+role+'-[0-9a-f]{8}$').test(acct.username));
   const r=await c.auth.signInWithPassword({email:acct.username+'@jnx.local',password:acct.password});
   assert(!r.error&&r.data.user.id===acct.id,'synthetic login');
   return c;
 }
 const request=(c,op,body)=>c.rpc('jnx06_api',{op,body:{request:uuid(),...body}});
 async function denied(c,op,body){const r=await request(c,op,body);assert(r.error&&[400,401,403].includes(r.status),'denied '+op)}
 async function call(c,op,body){const r=await request(c,op,body);assert(!r.error,'request '+op+' '+r.error?.code);return r.data}
 await denied(guest,'feed');
 const [o,a,b]=await Promise.all(['a','b','c'].map(login));
 assert.deepEqual(await Promise.all([o,a,b].map(c=>call(c,'points').then(p=>p.owner))),[true,false,false]);
 await denied(a,'reserve',{kind:'shop'});
 await denied(a,'shop',{version:0,budget:0,items:[]});
 await call(b,'heartbeat');
 const member=fixture.principals.a.id;
 const name='synthetic-'+uuid().slice(0,6);
 await call(b,'alias',{member,name});
 assert((await call(b,'aliases')).names[member]===name);
 assert((await call(a,'aliases')).names[member]!==name);
 await call(b,'alias',{member,name:''});
 console.log('PASS Auth, member gating, owner permissions, private aliases, heartbeat');
 const existing=(await call(a,'feed',{member:fixture.principals.b.id})).posts.find(p=>p.title==='JNX 06 synthetic smoke');
 const bucket=c=>c.storage.from('jnx-community-v1');
 async function read(c,path,allowed){
   const r=await bucket(c).download(path,{cacheNonce:uuid()},{cache:'no-store'});
   if(allowed)assert(!r.error&&r.data.size>0,'published object read');
   else assert(r.error&&[400,401,403,404].includes(Number(r.error.statusCode||r.error.status)),'storage permission');
 }
 let id=existing?.id,asset=existing?.images[0];
 if(!existing){
   const f=await call(a,'reserve',{kind:'moments'});asset=f.id;
   const blob=Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64');
   const send=c=>bucket(c).upload(f.path,blob,{upsert:false,contentType:'image/webp',cacheControl:'0'});
   assert((await send(b)).error,'foreign upload');
   const own=await send(a);
   assert(!own.error,'storage upload '+own.error?.statusCode);
   await read(b,f.path,false);
   const post={title:'JNX 06 synthetic smoke',body:'合成联调数据',images:[f.id]};
   await denied(b,'post',post);
   id=(await call(a,'post',post)).id;
 }
 const {path}=await call(b,'asset',{id:asset});
 await read(guest,path,false);
 await read(b,path,true);
 await call(b,'like',{id,liked:true});
 if(!existing)await call(b,'comment',{id,body:'测试回复'});
 const post=(await call(b,'feed',{member:fixture.principals.b.id})).posts.find(p=>p.id===id);
 assert(post.liked&&post.comments.length&&post.images[0]===asset);
 console.log('PASS private storage, post ownership, signed-in viewing, likes, comments');
 const before=await call(a,'points');
 const messages=state=>state.tasks.find(t=>t.id==='messages').progress;
 if(!messages(before)){
   const dm=await a.rpc('jnx2_chat_open_dm',{p_peer:fixture.principals.c.id});
   assert(!dm.error&&dm.data,'synthetic thread');
   const send=async(room,nonce,content)=>{
     const r=await a.rpc('jnx2_chat_send',{p_room:room,p_content:content,p_nonce:nonce});
     assert(!r.error,'synthetic send '+r.error?.code);
   };
   const group='00000000-0000-0000-0000-000000000001',once=uuid();
   await send(group,once,'JNX 06 synthetic group');
   await send(group,once,'JNX 06 synthetic group');
   assert(messages(await call(a,'summary'))===1,'retry only counted once');
   await send(dm.data,uuid(),'JNX 06 synthetic direct');
   assert(messages(await call(a,'summary'))===2,'private insert');
   await send(group,uuid(),'JNX 06 synthetic final');
   const s=await call(a,'summary');
   assert(messages(s)===3&&s.activity===before.activity+5,'task complete');
   console.log('PASS existing group/DM inserts, retry deduplication and message task');
 }
 const first=before.rewards.find(g=>g.id==='first');
 if(!first.claimed&&before.activity>=first.threshold){
   const body={kind:'first',day:before.day};
   await Promise.all([call(a,'claim',body),call(a,'claim',body)]);
   const after=await call(a,'points');
   assert(after.balance===before.balance+5&&after.rewards.find(g=>g.id==='first').claimed,'one credit');
   console.log('PASS two competing claims credited exactly 5 on synthetic wallet');
 }
 await Promise.all([o,a,b].map(c=>c.auth.signOut({scope:'local'})));
}
test().catch(e=>{console.error(e.name,e.message.replace(/[a-z0-9-]{20,}/ig,'…').slice(0,90));process.exitCode=1});
