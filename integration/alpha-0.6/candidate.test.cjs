// Chromium release smoke. Only the verified synthetic stage can receive a request.
const {start,make,origin,route,fs,assert}=require('../alpha-0.5/stage.cjs');
const {createClient}=require('../alpha-0.2c/node_modules/@supabase/supabase-js');
const path=require('node:path');
async function run(){
 const {stagePublicConfig,verifyStage}=await import('../alpha-0.2c/managed/target.mjs');
 const {ref,url,key}=stagePublicConfig(),fixture=JSON.parse(await fs.readFile(process.env.JNX_STAGE_FIXTURE));
 assert(ref===fixture.ref);
 await verifyStage(createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}));
 const acct=fixture.principals.c;assert(/^jfx-c-[0-9a-f]{8}$/.test(acct.username));
 const b=await start(),{p,c,open,errors,failed}=await make(b,390,844,true);
 let step='start';
 try{
   await c.routeWebSocket('**/*',socket=>socket.close());
   await c.route('**/*',async r=>{
     const req=r.request(),u=new URL(req.url());
     if(u.origin===origin){
       const name=u.pathname.slice(route.length);
       if(name&&!name.endsWith('/')&&!/\.(js|html)$/.test(name))return r.fallback();
       const source=await fs.readFile(path.join(process.env.JNX_TEST_DIST,'candidate-final',name.endsWith('/')||!name?name+'index.html':name),'utf8').catch(()=>null);
       if(!source)return r.fallback();
       const body=source.replaceAll(/https:\/\/[a-z]{20}\.supabase\.co/g,url).replaceAll(/sb_publishable_[A-Za-z0-9_-]+/g,key);
       return r.fulfill({body,contentType:name.endsWith('.js')?'text/javascript':'text/html'});
     }
     if(u.origin!==url||!/^\/(auth|rest|storage)\/v1\//.test(u.pathname))return r.abort();
     try{
       const headers=req.headers(),method=req.method();
       if(method==='OPTIONS')return r.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*'}});
       const resp=await fetch(u,{method,headers,body:req.postDataBuffer(),redirect:'error',signal:AbortSignal.timeout(12000)});
       const body=Buffer.from(await resp.arrayBuffer());
       return await r.fulfill({status:resp.status,body,headers:{'access-control-allow-origin':origin,'content-type':resp.headers.get('content-type')||'application/json'}});
     }catch{return r.abort().catch(()=>{})}
   });
   p.setDefaultTimeout(13000);
   const go=async (selector,arrive)=>{
      step=selector;await p.locator(selector).first().click();
      step=selector+' -> '+arrive;await p.locator(arrive).first().waitFor();
   };
   await open();await p.click('.alpha-login');
   await p.fill('input[name=username]',acct.username);await p.fill('input[name=password]',acct.password);
   await go('.account-panel [type=submit]','#reward-shortcut');
   await go('#reward-shortcut','#balance');await go('#back','#catalog-content');
   const mod=id=>'.directory-open[data-module='+id+']';
   await go(mod('desk'),'main a.return');
   await go('main a.return','#catalog-content');
   assert(new URL(p.url()).hash==='#catalog');
   await go(mod('studio'),'main a.return');
   await go('main [data-route="#desk"]','main a.return');
   await go('main a.return','main [data-route="#desk"]');
   await go('main a.return','#catalog-content');
   console.log('PASS authenticated reward panel, direct home and nested studio navigation');
   await go(mod('members'),'a.person');
   await go('a.person[href*="'+fixture.principals.b.id+'"]','#moment-alias');
   await p.locator('#profile-moments img[src^="blob:"]').first().waitFor();
   await go('#profile-back','a.person');await go('#back','#catalog-content');
   await go(mod('moments'),'.mo-stream img[src^="blob:"]');
   await go('#moments-back','#catalog-content');
   console.log('PASS member directory, private image retrieval in Profile and Moments');
   await go(mod('settings'),'#settings a[data-return]');
   await go('#settings a[data-return]','#catalog-content');
   await p.waitForSelector('#manage-pins:not([hidden])');
   const peer=fixture.principals.b;
   await p.evaluate(member=>Jnx.six.call('alias',{member,name:'06 合成伙伴'}),peer.id);
   await go(mod('community'),'.room-button');
   step='room alias';
   await p.locator('.room-button').filter({hasText:'06 合成伙伴'}).first().click();
   await p.waitForSelector('#thread-title');
   assert.equal(await p.textContent('#thread-title'),'06 合成伙伴');
   await go('#mention-toggle','#mention-options button');
   assert((await p.textContent('#mention-options')).includes('@'+peer.username));
   await go('#back-to-list','.chat-parent');await go('.chat-parent','#manage-pins:not([hidden])');
   await p.evaluate(member=>Jnx.six.call('alias',{member,name:''}),peer.id);
   console.log('PASS synthetic DM alias, original username for mentions and return link');
   assert.equal(errors.length+failed.length,0);
   console.log('PASS settings and no browser failures');
 }catch(e){
   console.error(new URL(p.url()).hash.slice(0,16),await p.locator('main').evaluate(el=>el.querySelector('h2')?.textContent==='暂时无法打开'?el.querySelector('p')?.textContent.slice(0,100):el.querySelector('h1')?.textContent.slice(0,18)).catch(()=>''));
   console.error('At',step.replace(/[0-9a-f-]{24,}/gi,'…'),e.name,errors.slice(0,3).map(x=>x.replace(/https?:\S+|[a-z0-9-]{20,}/gi,'…').slice(0,90)),failed.map(x=>new URL(x).pathname.split('/').slice(0,4).join('/')).slice(-4));
   throw Error('stage UI check failed')
 }finally{await b.close()}
}
run().catch(e=>{console.error(e.message.slice(0,80));process.exitCode=1});
