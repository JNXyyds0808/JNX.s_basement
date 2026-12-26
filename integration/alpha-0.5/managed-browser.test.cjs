// Strict network allowlist. Rewrite only the in-memory public bootstrap, never the candidate files.
// Cloud requests are forwarded via Node to support development networks with an HTTPS proxy.
const {start,make,assert,origin,route,fs}=require('./stage.cjs');
const {createClient}=require('../alpha-0.2c/node_modules/@supabase/supabase-js');
const path=require('node:path');
async function test(){
 const {stagePublicConfig,verifyStage}=await import('../alpha-0.2c/managed/target.mjs');
 const {ref,url,key}=stagePublicConfig();
 const fixture=JSON.parse(await fs.readFile(process.env.JNX_STAGE_FIXTURE));
 assert.equal(ref,fixture.ref);
 await verifyStage(createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}));
 const b=await start();
 try{
  for(const role of ['a','b']){
   const acct=fixture.principals[role];
   assert(new RegExp('^jfx-'+role+'-[0-9a-f]{8}$').test(acct.username));
   const {p,c,open,close}=await make(b,390,844,true);
   let state,library,blocked=false;
   await c.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.origin===origin){
      const name=u.pathname.slice(route.length);
      if(!['shared/platform.js','hub/','index.html',''].includes(name))return r.fallback();
      const source=await fs.readFile(path.join(process.env.JNX_TEST_DIST,'candidate-final',name.endsWith('/')||!name?name+'index.html':name),'utf8');
      const body=source.replaceAll(/https:\/\/[a-z]{20}\.supabase\.co/g,url).replaceAll(/sb_publishable_[A-Za-z0-9_-]+/g,key);
      return r.fulfill({body,contentType:name.endsWith('.js')?'text/javascript':'text/html'});
    }
    if(u.origin!==url||!/^\/(auth|rest)\/v1\//.test(u.pathname)){
      blocked=true;return r.abort()
    }
    try{
      const headers=req.headers(),method=req.method();
      if(method==='OPTIONS')return r.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*'}});
      const op=u.pathname.endsWith('/jnx05_api')?req.postDataJSON().op:'';
      if(op&&!['state','library'].includes(op)){blocked=true;return r.abort()}
      const resp=await fetch(u,{method,headers,body:req.postDataBuffer(),redirect:'error',signal:AbortSignal.timeout(12000)});
      const bytes=Buffer.from(await resp.arrayBuffer());
      if(op==='state')state=JSON.parse(bytes);
      if(op==='library')library=JSON.parse(bytes);
      const forwarded={'access-control-allow-origin':origin,'content-type':resp.headers.get('content-type')||'application/json'};
      return await r.fulfill({status:resp.status,body:bytes,headers:forwarded});
    }catch{blocked=true;return r.abort().catch(()=>{})}
   });
   p.setDefaultTimeout(20000);
   await open();await p.locator('.alpha-login').first().click();
   await p.fill('input[name=username]',acct.username);await p.fill('input[name=password]',acct.password);
   await p.click('.account-panel [type=submit]');await p.waitForSelector('#manage-pins:not([hidden])');
   await open('hub/#comics');await p.getByRole('heading',{name:'AI 漫画馆'}).waitFor();
   assert(state.actor===acct.id&&state.owner===(role==='a')&&library.owner===state.owner);
   assert.equal(await p.locator('[href="#edit/new"]').count(),0);
   await p.click('.hub-nav [href="#points"]');await p.waitForSelector('#buyHint');
   assert.equal(await p.locator('[href="#admin"]').count(),0);
   if(role==='a'){
     await open();await p.click('#enter-management');
     await p.waitForSelector('.manage-grid');
     await p.click('.manage-grid [href="#comics"]');await p.waitForSelector('[href="#edit/new"]');
     await p.click('#manage-bar a');await p.click('.manage-grid [href="#admin"]');
     await p.waitForSelector('#v-cap');await p.click('#leave-management');
     await p.waitForSelector('#enter-management');
   }
   assert.equal(await p.locator('#claim').count(),0);
   assert.equal(state.config.cap,34);assert(!blocked);
   await close();console.log('PASS actual stage login, cross-page auth, comic & points controls:',role==='a'?'owner':'member');
  }
 }finally{await b.close()}
}
test().catch(e=>{console.error('FAIL',e.name,e.stack.split('\n').filter(s=>s.includes('managed-browser.test.cjs:')).slice(-2));process.exitCode=1});
