// Run against the isolated project only. No production credentials or personal records.
const {start,make,origin,route,fs,assert}=require('../alpha-0.5/stage.cjs');
const {createClient}=require('../alpha-0.2c/node_modules/@supabase/supabase-js');
const path=require('node:path'),cp=require('node:child_process');
const base='c62d9a422cfa77c3d92e69ec7c921d93b8448b3a';
let step='start';
async function run(){
 const {stagePublicConfig,verifyStage}=await import('../alpha-0.2c/managed/target.mjs');
 const {ref,url,key}=stagePublicConfig(),fixture=JSON.parse(await fs.readFile(process.env.JNX_STAGE_FIXTURE));
 assert(ref===fixture.ref);
 await verifyStage(createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}));
 const acct=fixture.principals.c;assert(/^jfx-c-[0-9a-f]{8}$/.test(acct.username));
 const b=await start(),{p,c,open,errors,failed}=await make(b,390,844,true);
 let upgraded=false,loginCount=0;
 try{
  await c.routeWebSocket('**/*',s=>s.close());
  await c.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.origin===origin){
      let name=u.pathname.slice(route.length);
      if(!name||name.endsWith('/'))name+='index.html';
      if(!/^[\w./-]+\.(js|html|css)$/.test(name)||name.includes('..'))return r.fallback();
      const source=upgraded?await fs.readFile(path.join(process.env.JNX_TEST_DIST,'candidate-final',name),'utf8')
        :cp.execFileSync('git',['show',base+':'+name],{cwd:path.resolve(__dirname,'../..'),encoding:'utf8'});
      const body=source.replaceAll(/https:\/\/[a-z]{20}\.supabase\.co/g,url).replaceAll(/sb_publishable_[A-Za-z0-9_-]+/g,key);
      return r.fulfill({body,contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});
    }
    if(u.origin!==url||!/^\/(auth|rest|storage)\/v1\//.test(u.pathname))return r.abort();
    try{
      const headers=req.headers(),method=req.method();
      if(method==='OPTIONS')return r.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*'}});
      if(u.pathname.endsWith('/token'))loginCount++;
      const resp=await fetch(u,{method,headers,body:req.postDataBuffer(),redirect:'error',signal:AbortSignal.timeout(12000)});
      const body=Buffer.from(await resp.arrayBuffer());
      return await r.fulfill({status:resp.status,body,headers:{'access-control-allow-origin':origin,'content-type':resp.headers.get('content-type')||'application/json'}});
    }catch{return r.abort().catch(()=>{})}
  });
  p.setDefaultTimeout(15000);
  step='0.5.1 login';await open();assert((await p.title()).includes('0.5.1'));
  await p.click('.alpha-login');await p.fill('input[name=username]',acct.username);
  await p.fill('input[name=password]',acct.password);await p.click('.account-panel [type=submit]');
  await p.waitForSelector('#reward-shortcut');
  step='reload new version';upgraded=true;await p.reload();
  await p.waitForSelector('#reward-shortcut');assert((await p.title()).includes('0.5.2'));
  assert(await p.evaluate(id=>Jnx.account().userId===id,acct.id));assert.equal(loginCount,1);
  console.log('PASS upgrade in same browser, same verified identity without a second login');
  step='inbox';await p.click('#shortcut-toggle');await p.click('#inbox-shortcut');
  await p.click('.letter summary');await p.waitForFunction(()=>document.querySelector('#mail-status')?.textContent.includes('全部已读'));
  await p.click('a[data-return]');await p.waitForSelector('#shortcut-toggle');
  assert(await p.locator('#inbox-shortcut .shortcut-dot').count()===0||await p.locator('#inbox-shortcut .shortcut-dot').isHidden());
  step='events';await p.click('#shortcut-toggle');await p.click('.shortcut-link[href*="events/"]');
  await p.waitForSelector('main .empty');await p.click('a[data-return]');
  await p.waitForSelector('#shortcut-toggle');
  step='likers';await open('moments/');await p.waitForSelector('.mo-liker');
  assert(await p.locator('.mo-liker').first().getAttribute('href'));
  assert.equal(loginCount,1);
  assert.equal(errors.length+failed.length,0);
  console.log('PASS new mailbox, empty events, back navigation and staging liker list');
 }finally{await b.close()}
}
run().catch(e=>{console.error(step,e.name,e.message.split('\n')[0].replace(/[a-zA-Z0-9-]{14,}/g,'…').slice(0,100));process.exitCode=1});
