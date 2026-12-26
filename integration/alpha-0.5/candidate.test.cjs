const {start,make,assert}=require('./stage.cjs');
(async()=>{
 const b=await start();
 try{
 const {p,c,open,failed,errors,close}=await make(b,1180,820);
 const click=s=>p.locator(s).first().click();
 p.setDefaultTimeout(5500);
 const actor=crypto.randomUUID(),person={id:actor,username:'tester',display_name:'Tester'};
 let config={cap:34,values:{suggest:4,bug:6,test:6,feedback:4,study:8,relay:6},hint:12,price:0,budget:0,product:''};
 const rpc=[],assets=[],rows=[];
 await c.route('**/*.supabase.co/**',async r=>{
  const req=r.request(),path=new URL(req.url()).pathname;
  if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, PATCH, OPTIONS'}});
  let data;
  if(path.endsWith('/token'))data={access_token:'test.token.only',refresh_token:'local',expires_in:3600,token_type:'bearer',user:person};
  else if(path.endsWith('/user'))data=person;
  else if(path.endsWith('/profiles'))data=req.method()==='PATCH'?null:[person];
  else if(path.endsWith('can_manage_site_updates'))data=false;
  else if(path.endsWith('jnx05_api')){
    const {op,body}=req.postDataJSON();rpc.push(op);
    if(op==='state') data={actor,owner:true,judge:true,config,reviewers:[],notes:[],cases:[],orders:[],ledger:[],earned:0,balance:0,hints:0,legacy:24};
    if(op==='configure'){config=body.config;data={ok:true}}
    if(op==='library')data={owner:true,rows};
    if(op==='save'){assert.equal(body.action,'publish');const book={kind:'comic',...body.book,rev:1};rows.push({draft:book,released:book});data={ok:true}}
  }else if(path.endsWith('/jnx-private-media')){
    assets.push('gateway '+req.postDataJSON().key.split('/').pop());
    return r.fulfill({body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64'),contentType:'application/octet-stream',headers:{'x-jnx-type':'image/png'}});
  }else if(path.includes('jnx-library-v1')){
    assets.push(req.method()+' '+path.split('/').pop());
    if(req.method()==='GET')return r.fulfill({body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64'),contentType:'image/png'});
    data={Key:'asset',Id:crypto.randomUUID()};
  }else data=[];
  await r.fulfill({json:data});
 });
 try{
 // Delay the consumer until the guest session has settled.
 await c.route('**/studio/images.js',async r=>{await new Promise(resolve=>setTimeout(resolve,300));return r.fallback()},{times:1});
 await open('hub/');await p.getByText('请先在主站登录',{exact:false}).waitFor();assert(!rpc.length);
 await open();await click('.alpha-login');await p.fill('input[name=username]','tester');await p.fill('input[name=password]','local-test');await click('.account-panel [type=submit]');await p.waitForSelector('#manage-pins:not([hidden])');
 await open('hub/#comics');await click('[href="#edit/new"]');
 assert.equal(await p.locator('#persona').count(),0);
 await p.fill('#title','TEST');
 const file=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=100;c.height=100;return c.toDataURL().split(',')[1]});
 await p.setInputFiles('#batch',{name:'test.png',mimeType:'image/png',buffer:Buffer.from(file,'base64')});
 await p.waitForSelector('[data-page]');await click('#included');await click('[data-action=publish]');await click('[href^="#read/"]');await p.waitForFunction(()=>document.querySelector('#reel img')?.naturalWidth);
 assert.deepEqual(assets.slice(0,3),['POST full','POST read','POST thumb']);assert(assets.includes('gateway read'));
 await click('#quality');await p.waitForFunction(()=>document.querySelector('#reel img[data-size=full]')?.naturalWidth);assert(assets.includes('GET full'));
 const original=await p.locator('#reel img').elementHandle();
 await click('#more');await click('#less');assert(await original.evaluate(el=>el.isConnected&&el.complete));
 assert.equal(assets.filter(x=>x==='GET full').length,1);
 await open('hub/#lab');await p.waitForSelector('#watch .warn');await open('hub/#points');await p.getByText(/旧积分余额 24/).waitFor();
 await click('[href="#admin"]');await click('summary');await p.fill('#task-suggest','验证首页横向滑动');
 await click('form [type=submit]');await p.waitForFunction(()=>document.querySelector('#toast').textContent.includes('规则已保存'));
 await open('hub/#contribute');await p.getByText(/验证首页横向滑动/).waitFor();
 for(const [shelf,category] of [['notes','essay'],['works','work']]){
   await open('archive.html?shelf='+shelf);await p.waitForSelector('#filter');
   assert.equal(await p.inputValue('#filter'),category);
 }
 console.log('PASS owner tasks and archive routing');
 console.log('PASS candidate guest gate, authenticated session reuse, SDK upload/download adapters, RPC save, worker and legacy balance with HTTP doubles');await close();
 }catch(e){console.log('Candidate failure',errors,failed.map(x=>new URL(x).pathname),rpc,assets,(await p.locator('body').innerText()).slice(-220));throw e}
 }finally{await b.close()}
})()
