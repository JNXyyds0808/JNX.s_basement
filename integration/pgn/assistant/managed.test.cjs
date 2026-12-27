// Real staging only. A single synthetic PNG, with a negative membership check.
const {createClient}=require('../../alpha-0.2c/node_modules/@supabase/supabase-js');
const assert=require('node:assert/strict'),fs=require('node:fs'),{randomUUID}=require('node:crypto');
const clients=[];
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
const bucket='jnx-pgn-inbox';
async function main(){
 const {stagePublicConfig,verifyStage}=await import('../../alpha-0.2c/managed/target.mjs');
 const {url,ref,key}=stagePublicConfig(),fx=JSON.parse(fs.readFileSync(process.env.JNX_STAGE_FIXTURE));
 if(fx.ref!==ref)throw Error('staging fixture mismatch');
 const open=()=>createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
 const anon=open();await verifyStage(anon);
 const rpc=(c,op,body={})=>c.rpc('pgn_desk',{op,body});
 async function run(c,op,body={}){
  const r=await rpc(c,op,body);
  if(r.error)throw Error(op+' '+r.status+' '+r.error.code+' '+r.error.message.slice(0,95));
  return r.data;
 }
 const deny=async request=>{const r=await request;if(!r.error||![400,401,403,404,409].includes(Number(r.status||r.error.context?.status||r.error.statusCode||r.error.status)))throw Error('expected explicit denial')};
 async function login(tag){
  const a=fx.principals[tag],c=open();
  if(!new RegExp('^jfx-'+tag+'-[a-f0-9]{8}$').test(a.username))throw Error('not a synthetic account');
  const r=await c.auth.signInWithPassword({email:a.username+'@jnx.local',password:a.password});
  if(r.error||r.data.user.id!==a.id)throw Error('synthetic auth '+tag+' '+r.error?.status);
  clients.push(c);return c
 }
 const [owner,dot,member]=await Promise.all(['a','b','c'].map(login));
 const [o,d,m]=await Promise.all([owner,dot,member].map(c=>run(c,'list')));
 assert(o.role==='owner'&&d.role==='assistant'&&m.role==='member'&&m.rows.length===0);
 await deny(rpc(anon,'list'));
 const person=await member.from('profiles').select('id').eq('id',fx.principals.b.id);
 assert(!person.error&&!person.data.length);
 console.log('PASS staging login, roster filtering, assistant/owner/member roles');
 const form={request:randomUUID(),consent:true,info:{category:'street',targets:['B-3BB83D6C7D'],lon:-73.726,lat:40.787,heading:0,note:'SYNTHETIC',photoDirections:[]},
  files:[{label:'synthetic.png',mime:'image/png',bytes:png.length}]};
 const {id,files}=await run(member,'reserve',form),file=files[0].id,path=id+'/'+file;
 const upload=c=>c.storage.from(bucket).upload(path,png,{contentType:'image/png',upsert:false,cacheControl:'0'});
 await deny(upload(dot));await deny(rpc(member,'finish',{id}));
 const u=await upload(member);if(u.error)throw Error('storage '+u.error.statusCode+' '+u.error.message.slice(0,100));
 assert((await run(member,'reserve',form)).files[0].stored);
 await run(member,'finish',{id});
 const preview=c=>c.functions.invoke('pgn-origin',{body:{id,file}});
 await deny(dot.storage.from(bucket).download(path));await deny(dot.storage.from(bucket).createSignedUrl(path,60));
 const queued=(await run(dot,'list')).rows.find(t=>t.id===id);
 assert(queued&&queued.nfiles===1&&!queued.files.length&&!queued.info.lon);
 await deny(rpc(member,'claim',{id,version:2}));await deny(preview(dot));
 console.log('PASS storage reservation, retry, no public downloads/signing, metadata minimized');
 const claims=await Promise.all([rpc(dot,'claim',{id,version:2}),rpc(dot,'claim',{id,version:2})]);
 assert.equal(claims.filter(r=>!r.error).length,1);
 const p=await preview(dot);
 if(p.error){const response=p.error.context;
 const info=await response?.text?.().catch(()=>null);
 throw Error('origin authorized status '+response?.status+' '+(info||'').slice(0,105))}
 assert.equal(p.response.headers.get('x-pgn-image'),'image/png');
 assert(Buffer.from(await p.data.arrayBuffer()).equals(png));
 await deny(preview(member));await deny(rpc(dot,'decide',{id,version:3,result:'approved',review:'x'}));
 await run(dot,'submit',{id,version:3,folder:'SyntheticOnly_'+randomUUID(),note:'Synthetic handoff'});
 await deny(preview(dot));assert(!(await preview(owner)).error);
 await run(owner,'decide',{id,version:4,result:'approved',review:'synthetic verified'});
 assert((await run(member,'history')).some(r=>r.id===id&&r.status==='approved'));
 await run(member,'withdraw',{id,version:5});await deny(preview(owner));
 console.log('PASS concurrent claim, Edge bytes, no self-approval, receipt, owner review and withdrawal');
}
main().catch(e=>{console.error(e.message.replace(/[A-Za-z0-9_-]{17,}/g,'[redacted]').slice(0,170),e.stack?.split('\n').filter(s=>s.includes('managed.test.cjs')).slice(-2));process.exitCode=1})
.finally(async()=>{await Promise.allSettled(clients.map(c=>c.auth.signOut({scope:'local'})))});
