'use strict';
// Real candidate scripts, synthetic auth / REST transport. No remote access or approvals.
const {start,make,origin,route,assert}=require('../alpha-0.5/stage.cjs');
const {randomUUID:uuid}=require('node:crypto');
async function run(){
 const browser=await start();
 try{
  const {p,c,open,close}=await make(browser,375,812,true);
  const ago=ms=>new Date(Date.now()-ms).toISOString();
  const person=(username,age)=>({id:uuid(),username,display_name:username,created_at:ago(age),avatar_url:'',bio:''});
  const me=person('site-owner',1000),fresh=person('new-member',60000),old=person('old-member',32*86400000);
  const members=[fresh,old,me];
  const user={id:me.id,email:me.username+'@jnx.local',role:'authenticated',aud:'authenticated',user_metadata:{}};
  const request={id:uuid(),created:ago(2000),member:old.id,status:'pending',kind:'test',subject:'验收 <img src=x>',votes:0};
  const order={id:uuid(),created:ago(1000),member:old.id,status:'pending',product:'测试商品',price:50};
  const cases=[request,...[{member:me.id},{partner:me.id},{status:'invited'},{voted:true},{status:'accepted'}]
    .map(x=>({...request,id:uuid(),...x}))];
  const orders=[order,{...order,id:uuid(),status:'approved'},{...order,id:uuid(),member:me.id}];
  let owner=true,registrationReads=0;
  const unexpected=[];
  await c.routeWebSocket('**/*',s=>s.close());
  await c.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url()),verb=req.method(),path=u.pathname;
   if(u.origin===origin)return r.fallback();
   const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   const reply=json=>r.fulfill({json,headers});
   if(verb==='OPTIONS')return r.fulfill({status:204,headers});
   const body=req.postData()?req.postDataJSON():{};
   if(path==='/auth/v1/token')return reply({user,access_token:uuid(),refresh_token:uuid(),expires_in:3600,token_type:'bearer'});
   if(path==='/auth/v1/user'&&verb==='GET')return reply(user);
   if(path.endsWith('/profiles')){
    if(verb==='PATCH'&&Object.keys(body).join()==='last_seen_at')return reply([]);
    if(verb==='GET'){
     if(u.searchParams.get('select')?.includes('created_at'))registrationReads++;
     return reply(u.searchParams.has('id')?[me]:members);
    }
   }
   if(path.endsWith('/can_manage_site_updates'))return reply(true); // announcement admin != site owner
   if(path.endsWith('/jnx05_api')){
    if(body.op==='library')return reply({owner,rows:[]});
    if(body.op==='state')return reply({actor:me.id,owner,judge:true,cases,orders,balance:0,notes:[],config:{cap:34,values:{suggest:2}}});
   }
   if(path.endsWith('/jnx06_api')&&body.op==='points')return reply({actor:me.id,owner,orders,shop:[],budget:0,balance:0,legacy:0,history:[]});
   if(path.endsWith('/jnx06_api')&&['summary','heartbeat'].includes(body.op))return reply({unclaimed:0});
   unexpected.push([verb,path,body.op]);return r.abort();
  });
  await p.clock.install();
  await open('#login');
  await p.fill('.account-panel [name=username]',me.username);
  await p.fill('.account-panel [name=password]',uuid());
  await p.click('.account-panel [type=submit]');
  await p.click('#enter-management');
  const count=n=>p.waitForFunction(n=>document.querySelector('#manage-count')?.textContent.trim()===String(n),n);
  const inspect=async (tab,path,param,id,hash='')=>{
   await p.click('[data-alert-tab='+tab+']');
   const links=p.locator('#alert-list a');
   assert.equal(await links.count(),1);
   const u=new URL(await links.evaluate(a=>a.href));
   assert.equal(u.origin,origin);assert.equal(u.pathname,route+path+'/');
   assert.equal(u.searchParams.get(param),id);assert.equal(u.hash,hash);
   if(tab!=='members')assert(u.searchParams.has('manage'));
  };
  await count(3);
  const desk=new URL(await p.getAttribute('a.manage-item:has-text("街景归档台")','href'),p.url());
  assert.equal(desk.origin,origin);assert.equal(desk.pathname,route+'assistant/');
  assert.equal(desk.searchParams.get('from'),'manage');
  await p.click('#manage-alerts');await p.waitForSelector('#owner-inbox[open]');
  await inspect('cases','hub','review',request.id,'#contribute');
  assert.equal(await p.locator('#alert-list img[src=x]').count(),0);
  await p.click('#alert-list a');await p.waitForSelector('details.alert-target[open]');
  assert.equal(await p.getAttribute('details.alert-target','data-case'),request.id);
  await p.click('a.return');await count(3);await p.click('#manage-alerts');
  await inspect('orders','points','order',order.id,'#shop');
  await p.click('#alert-list a');await p.waitForSelector('.orders .alert-target');
  assert.equal(await p.getAttribute('.orders .alert-target','data-order'),order.id);
  await p.click('#back');await count(3);await p.click('#manage-alerts');
  await inspect('members','profile','member',fresh.id);
  assert(await p.evaluate(()=>[document.documentElement,document.querySelector('#owner-inbox')].every(el=>el.scrollWidth<=el.clientWidth+1)));
  await p.click('#read-members');await count(2);
  await p.reload();await count(2);await p.click('#manage-alerts');
  request.status='accepted';
  await p.click('#refresh-alerts');await count(1);
  await p.click('#close-alerts');
  members.push(person('just-arrived',0));
  await p.clock.fastForward(61000);await count(2);
  await p.waitForSelector('#toast:not([hidden])');
  await p.click('#new-members');
  assert.equal(await p.locator('#alert-list [data-unread]').count(),1);
  assert.equal(await p.locator('#alert-list [data-unread] strong').textContent(),'just-arrived');
  order.status='approved';await p.click('#refresh-alerts');await count(1);
  await p.click('#read-members');await count(0);
  assert(await p.locator('#manage-count').isHidden());
  assert(registrationReads>0);
  const previous=registrationReads;
  // Session mode is still set, but server owner access is revoked.
  owner=false;await p.reload();await p.waitForSelector('.hero');
  assert(await p.locator('#manage-alerts').isHidden());
  assert.equal(registrationReads,previous);
  assert.deepEqual(unexpected,[]);await close();
  console.log('PASS owner-only alerts, queue filtering, links, mobile, read persistence, refresh, no business writes');
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e.message.slice(0,350));process.exitCode=1});
