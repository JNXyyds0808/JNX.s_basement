const {start,make,assert}=require('./stage.cjs');
async function test(browser,width,height){
 const {p,c,open,close,errors,failed}=await make(browser,width,height,true);
 const click=s=>p.locator(s).first().click();
 const now=Date.now();
 const roster=[['Alpha',null],['Beta',now-900000],['Zoe',now-60000],['Andy',now-900000],['ZZZ',now+3600000]].map(([username,t])=>({id:crypto.randomUUID(),username,display_name:username,last_seen_at:t?new Date(t).toISOString():null}));
 const person=roster[0];
 const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+p.url());
 await c.route('**/*.supabase.co/**',async r=>{
   const u=new URL(r.request().url()),name=u.pathname.split('/').pop();
   let data=[];
   if(name==='token')data={access_token:'test.token.only',refresh_token:'local',expires_in:3600,token_type:'bearer',user:person};
   if(name==='user')data=person;
   if(name==='profiles')data=r.request().method()==='PATCH'?null:u.searchParams.has('id')?roster.filter(x=>u.searchParams.get('id').includes(x.id)):roster;
   if(name==='can_manage_site_updates')data=false;
   if(name==='jnx05_api'){
     const {op}=r.request().postDataJSON();
     data=op==='library'?{rows:[],owner:false}:{actor:person.id,owner:false,judge:false,config:{cap:34,values:{},hint:12},ledger:[],balance:0,legacy:0,orders:[],cases:[],notes:[]};
   }
   await r.fulfill({json:data});
 });
 try{
   p.setDefaultTimeout(6000);
   await open('members.html');await p.getByText(/请先登录/).waitFor();
   assert.equal(await p.locator('.person').count(),0);assert(await p.locator('#view').isDisabled());
   await open();await click('.alpha-login');await p.fill('input[name=username]','tester');await p.fill('input[name=password]','local-test');await click('.account-panel [type=submit]');await p.waitForSelector('#manage-pins:not([hidden])');
   await p.waitForSelector('.swipe-list');
   assert.equal(await p.locator('.swipe-list').count(),3);
   await fit();
   const lists=p.locator('.swipe-list');
   const group=p.locator('.directory-group');
   for(let i=0;i<3;i++){
     const it=lists.nth(i);
     await it.scrollIntoViewIfNeeded();
     assert(await it.evaluate(x=>x.scrollWidth>x.clientWidth&&getComputedStyle(x).overflowX==='auto'));
     if(width<1000&&i===0){
       const client=await c.newCDPSession(p),box=await it.boundingBox(),y=box.y+box.height*.5;
       const touch=async(type,x)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y}]:[]});
       await touch('touchStart',box.x+box.width*.85);
       for(let j=1;j<=10;j++)await touch('touchMove',box.x+box.width*(.85-.06*j));
       await touch('touchEnd');await p.waitForTimeout(480);
     }else await group.nth(i).locator('.browse-arrow').last().click();
     assert(await it.evaluate(x=>x.scrollLeft>10),'scroll');
   }
   if(process.env.CHECK_SHOTS)await p.screenshot({path:process.env.CHECK_SHOTS+'/list'+width+'.jpg'});
   await click('a.expand-group');await p.waitForSelector('.category-page .directory-item');assert.equal(await p.locator('.swipe-list').count(),0);
   await click('#category-back');await p.waitForSelector('.swipe-list');
   await click('.directory-item [data-pin=journal]');
   assert.equal(await p.locator('#pinned-modules [data-module=journal]').count(),0);
   await p.fill('#catalog-search','创作空间');assert.equal(await lists.count(),0);
   await click('[data-pin=studio]');
   await p.waitForSelector('#pinned-modules [data-module=studio]');
   await p.reload();
   await p.waitForSelector('#pinned-modules [data-module=studio]');
   await click('#pinned-modules [data-module=studio]');
   await p.waitForSelector('.hero');await fit();
   if(process.env.CHECK_SHOTS)await p.screenshot({path:process.env.CHECK_SHOTS+'/hub'+width+'.jpg'});
   if(width===390){
     await open('settings/#pins');
     await p.waitForSelector('#pin-list .pin-row:last-child');
     await p.locator('.pin-row').last().getByText('上移').click();
     await open();await p.waitForSelector('#pinned-modules [data-module=studio]');
     assert.equal(await p.locator('#pinned-modules [data-module]').nth(2).getAttribute('data-module'),'studio');
     await click('[data-module=activity]');
     await p.waitForSelector('main .news');assert(p.url().endsWith('/hub/#updates'));
   }
   await open('members.html?source=connect');
   await p.waitForSelector('.person');
   const order=()=>p.locator('.person strong').evaluateAll(all=>all.map(x=>x.firstChild.textContent));
   assert.deepEqual(await order(),['Alpha','Andy','Beta','Zoe','ZZZ']);
   await p.selectOption('#view','recent');assert.deepEqual(await order(),['Zoe','Andy','Beta','Alpha','ZZZ']);
   await fit();if(process.env.CHECK_SHOTS)await p.screenshot({path:process.env.CHECK_SHOTS+'/members'+width+'.jpg'});
   await p.fill('#find','z');assert.deepEqual(await order(),['Zoe','ZZZ']);await click('.person');await p.waitForSelector('#profile-dm:not([hidden])');
   await click('#profile-back');await p.waitForSelector('.person');assert.equal(await p.inputValue('#view'),'recent');assert.equal(await p.inputValue('#find'),'z');assert.deepEqual(await order(),['Zoe','ZZZ']);
   assert((await p.locator('#back').getAttribute('href')).includes('group=connect'));
   await close();console.log('PASS swipe, expand, search, hub, member sorting and profile return',width);
 }catch(e){console.log(width,p.url(),errors,failed,(await p.locator('body').innerText()).slice(-160));throw e}
}
(async()=>{const b=await start();try{
 for(const dim of JSON.parse(process.argv[2]||'[[390,844],[820,1180],[1180,820],[1440,900]]'))await test(b,...dim);
}finally{await b.close()}})();
