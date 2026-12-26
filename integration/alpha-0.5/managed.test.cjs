// Synthetic test accounts only. Requires the verified stage marker, a fixture and three generated test images.
const {createClient}=require('../alpha-0.2c/node_modules/@supabase/supabase-js');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {randomUUID:uuid}=require('node:crypto');
const folder=process.env.TEST_IMAGE_DIR;
const manifest=path.join(folder,'run.json');
const meta=fs.existsSync(manifest)?JSON.parse(fs.readFileSync(manifest)):{asset:uuid(),work:uuid(),chapter:uuid(),prefix:uuid(),note:uuid(),award:uuid()};
const clients=[];
const bucket='jnx-library-v1';
const storage=c=>c.storage.from(bucket);
const call=async(c,op,body={})=>{
 const r=await c.rpc('jnx05_api',{op,body:{request:uuid(),...body}});
 if(r.error)throw Error(op+' status '+r.status+' '+r.error.code+' '+r.error.message.slice(0,80));
 return r.data
};
const denied=async(c,op,body)=>{
 const r=await c.rpc('jnx05_api',{op,body:{request:uuid(),...body}});
 assert(r.error&&[400,401,403,409].includes(r.status),'expected application refusal for '+op+' got '+r.status);
};
const read=async(c,k,allow,nonce=uuid())=>{
 const r=await storage(c).download(meta.asset+'/'+k,{cacheNonce:nonce},{cache:'no-store'});
 if(allow){
   if(r.error)throw Error('download '+k+' '+r.error.message);
   const file=fs.readFileSync(path.join(folder,k+(k==='full'?'.png':'.webp')));
   assert(Buffer.from(await r.data.arrayBuffer()).equals(file),'bytes mismatch');
 }else assert(r.error&&[400,401,403,404].includes(Number(r.error.statusCode||r.error.status)), 'expected denied '+k+' got '+r.error?.statusCode+' '+r.error?.message);
};
async function gate(client,part,allow){
 const r=await client.functions.invoke('jnx-private-media',{body:{key:meta.asset+'/'+part}});
 if(!allow){assert([401,403,404].includes(r.error?.context?.status),'wanted denied, got '+r.error?.context?.status);return}
 if(r.error)throw Error('media gateway '+r.error.context?.status+' '+r.error.name);
 assert(r.data instanceof Blob);assert(Buffer.from(await r.data.arrayBuffer()).equals(fs.readFileSync(path.join(folder,part+'.webp'))));
}
async function main(){
 const {stagePublicConfig,verifyStage}=await import('../alpha-0.2c/managed/target.mjs');
 const {ref,url,key}=stagePublicConfig(),fixture=JSON.parse(fs.readFileSync(process.env.JNX_STAGE_FIXTURE));
 assert.equal(ref,fixture.ref);
 const connect=()=>createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
 const guest=connect();
 await verifyStage(guest);
 await denied(guest,'state');
 async function login(role){
   const client=connect(),account=fixture.principals[role];
   assert(new RegExp('^jfx-'+role+'-[0-9a-f]{8}$').test(account.username));
   const r=await client.auth.signInWithPassword({email:account.username+'@jnx.local',password:account.password});
   if(r.error||r.data.user.id!==account.id)throw Error('Auth '+role+' '+r.error?.status);
   clients.push(client);return client
 }
 const [o,a,b]=await Promise.all(['a','b','c'].map(login));
 const states=await Promise.all([o,a,b].map(client=>call(client,'state')));
 assert.deepEqual(states.map(v=>v.owner),[true,false,false]);
 console.log('PASS stage marker, guest denial, 3 signed accounts, one owner');
 if(process.argv[2]==='verify'){
   assert.equal((await call(o,'library')).rows.length,0);assert.equal(states[1].balance,0);assert.equal(states[0].config.cap,34);assert.equal(states[0].config.product,'');
   console.log('PASS clean stage, authenticated API restored and default rules');return;
 }
 if(process.argv[2]==='remove'){
   const paths=['full','read','thumb'].map(k=>meta.asset+'/'+k);
   const r=await storage(o).remove(paths);if(r.error)throw Error('cleanup failed');
   console.log('Removed synthetic objects',r.data.length);return;
 }
 fs.writeFileSync(manifest,JSON.stringify(meta),{mode:0o600});
 const book={id:meta.work,rev:0,kind:'comic',title:'RC · '+meta.prefix,chapters:[{id:meta.chapter,title:'Test 01',included:true,pages:[meta.asset]}]};
 const save=(action,rev)=>call(o,'save',{action,book:{...book,rev}});
 await denied(a,'save',{book,action:'publish',owner:true});
 await denied(a,'configure',{config:states[0].config});
 await denied(a,'reviewer',{member:states[1].actor,enable:true});
 const file=fs.readFileSync(path.join(folder,'thumb.webp'));
 const reject=await storage(a).upload(meta.asset+'/full',file,{contentType:'image/webp'});
 assert(reject.error&&[400,401,403].includes(+reject.error.statusCode),'storage write should be refused '+reject.error?.statusCode);
 const initial=(await call(o,'library',{focus:meta.work})).rows.find(x=>x.draft.id===meta.work);
 for(const k of ['full','read','thumb']){
   const bytes=fs.readFileSync(path.join(folder,k+(k==='full'?'.png':'.webp')));
   if(initial){await read(o,k,true);continue}
   const r=await storage(o).upload(meta.asset+'/'+k,bytes,{contentType:k==='full'?'image/png':'image/webp',upsert:false,cacheControl:'0'});
   if(r.error&&+r.error.statusCode!==409)throw Error('storage '+k+' '+r.error.statusCode+' '+r.error.message);
   await read(o,k,true);
 }
 console.log('PASS owner upload, all 3 variants byte-identical, other member writes denied');
 if(!initial)await save('save',0);
 const rev=initial?.draft.rev||1;
 if(!initial?.released){
   await read(a,'read',false);await read(a,'thumb',false);
   assert(!(await call(a,'library')).rows.some(r=>r.released.id===meta.work));
   await save('publish',rev);
 }
 const reader=await call(a,'library',{focus:meta.work});
 const series=reader.rows.find(x=>x.released.id===meta.work);
 assert(!series.draft&&series.released.chapters[0].pages[0]===meta.asset);
 await gate(a,'read',true);await gate(b,'thumb',true);
 await gate(a,'full',false);await gate(guest,'read',false);
 await read(a,'read',false);await read(b,'thumb',false);
 await read(a,'full',false);await read(guest,'read',false);
 await denied(a,'save',{book,action:'hide'});
 await denied(o,'save',{book,action:'save'});
 await save('hide',series.released.rev);
 await Promise.all([gate(a,'read',false),gate(b,'thumb',false),gate(b,'read',false)]);
 const renewed=await login('b');
 await gate(renewed,'read',false);await gate(renewed,'thumb',false);
 assert(!(await call(renewed,'library')).rows.some(r=>r.released.id===meta.work));
 console.log('PASS draft denial, publish, member read/thumb, owner-only original, stale write denial, withdrawal');
 if(process.argv[2]==='media')return;
 const cfg=states[0].config;
 assert.equal(cfg.cap,34);assert.equal(cfg.product,'');assert.equal(cfg.budget,0);
 const submit=async(kind)=>{
   const request=uuid();await call(a,'submit',{request,subject:'RC '+kind,evidence:meta.prefix+' evidence '+kind,kind});return request
 };
 const review=(id,request=uuid())=>call(o,'review',{id,approve:true,note:'RC verified fixture',request});
 const s1=await submit('study');
 await denied(a,'review',{id:s1,approve:true,note:'self review'});
 await Promise.all([1,2,3].map(()=>review(s1,meta.award)));
 const s2=await submit('bug');await review(s2);
 await call(a,'note',{item:{title:'RC',text:'Synthetic',href:'#lab'},request:meta.note});
 const newSession=await login('b');
 const saved=await call(newSession,'state',{page:'desk'});
 assert.equal(saved.balance,14);
 assert(saved.notes.some(n=>n.id===meta.note));
 assert(!(await call(b,'state',{page:'desk'})).notes.some(n=>n.id===meta.note));
 await denied(a,'buy',{item:'reward',price:1,product:'disabled'});
 const purchase=await Promise.allSettled(Array.from({length:4},()=>call(a,'buy',{item:'hint',price:12})));
 assert.equal(purchase.filter(r=>r.status==='fulfilled').length,1);
 assert.equal((await call(a,'state')).balance,2);
 console.log('PASS real persistence, private notes, identical award retry, disabled reward, 4 concurrent debits yield one purchase');
}
main().catch(e=>{console.error('FAIL',e.message.replace(/[a-f0-9-]{28,}/g,'[id]').slice(0,160),e.stack.split('\n').filter(s=>s.includes('.cjs:')).slice(-2));process.exitCode=1})
.finally(()=>Promise.allSettled(clients.map(c=>c.auth.signOut({scope:'local'}))));
