const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs');
const {transformSync}=require('../../alpha-0.2c/node_modules/esbuild');
const {randomUUID}=require('node:crypto');
let handler,acl,storageCount=0;
const id=randomUUID(),file=randomUUID(),bytes=Buffer.from('ffd8ff0102030405060708090a','hex');
const test={id,file};
const env={SUPABASE_URL:'https://stage.invalid',SUPABASE_ANON_KEY:'anon-test',SUPABASE_SERVICE_ROLE_KEY:'server-test'};
const serve=fn=>handler=fn;
const source=fs.readFileSync(__dirname+'/origin.ts','utf8');
vm.runInNewContext(transformSync(source,{loader:'ts'}).code,{Deno:{env:{get:name=>env[name]},serve},Response,AbortSignal,fetch:async(url,opts)=>{
 if(url.endsWith('/pgn_desk')){
  assert.equal(opts.headers.authorization,'Bearer mock');
  assert.deepEqual(JSON.parse(opts.body),{op:'photo',body:test});
  return Response.json(acl||{}, {status:acl?200:403});
 }
 storageCount++;
 assert.equal(url,'https://stage.invalid/storage/v1/object/authenticated/jnx-pgn-inbox/'+id+'/'+file);
 assert.equal(opts.headers.Authorization,'Bearer server-test');
 return new Response(bytes,{headers:{'Content-Type':'image/jpeg','Content-Length':bytes.length}});
}});
const call=(body=test,token=true)=>handler(new Request('https://stage.invalid/',{method:'POST',headers:token?{Authorization:'Bearer mock'}:{},body:JSON.stringify(body)}));
(async()=>{
 assert.equal((await call(test,false)).status,401);
 assert.equal((await call()).status,404);
 acl={path:'mismatch',mime:'image/jpeg',bytes:bytes.length};
 assert.equal((await call()).status,404);
 assert.equal((await call({id,file:'../image'})).status,404);
 assert.equal(storageCount,0);
 acl.path=id+'/'+file;
 const r=await call();assert.equal(r.status,200);assert.equal(storageCount,1);
 assert.equal(r.headers.get('X-PGN-Image'),'image/jpeg');assert(r.headers.get('Cache-Control').includes('no-store'));
 assert.deepEqual(Buffer.from(await r.arrayBuffer()),bytes);
 bytes[0]=0;assert.equal((await call()).status,404);
 console.log('PASS isolated Edge handler, no unapproved fetch, path/type/size and no-store');
})().catch(e=>{console.error(e);process.exitCode=1});
