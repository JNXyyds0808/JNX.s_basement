// Offline browser test with a synthetic GoTrue transport. No account is created outside this process.
const {make,start,origin,route,assert}=require('../alpha-0.5/stage.cjs');
const {randomUUID}=require('node:crypto');
let step='start';
async function run(){
 const b=await start(),{p,c,open,errors}=await make(b,375,812,true);
 let guestSecret,secret,session,attempts=0,saves=0,regular=false;
 const profile={id:randomUUID(),username:'test-guest',display_name:'test-guest',bio:'',avatar_url:''};
 const actor={id:profile.id,email:profile.username+'@jnx.local',role:'authenticated',aud:'authenticated',user_metadata:{}};
 const password=randomUUID()+'Aa1!';
 const asUser=()=>({user:actor,access_token:randomUUID(),refresh_token:randomUUID(),expires_in:3600,token_type:'bearer'});
 try{
  await c.routeWebSocket('**/*',s=>s.close());
  await c.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin===origin)return r.fallback();
   const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,PATCH,OPTIONS'};
   const reply=(data,status=200)=>r.fulfill({json:data,status,headers});
   if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
   const body=req.postData()?req.postDataJSON():{};
   if(u.pathname==='/auth/v1/signup'){
     attempts++;
     if(body.email===actor.email&&session)return reply({msg:'Account exists'},422);
     if(regular)return reply({msg:'limited'},429);
     guestSecret=secret=body.password;
     actor.user_metadata=body.data;
     session=asUser();
     return reply(session);
   }
   if(u.pathname==='/auth/v1/token'){
     if(body.password!==secret||body.email!==actor.email)return reply({msg:'Invalid'},400);
     return reply(asUser());
   }
   if(u.pathname==='/auth/v1/user'){
     if(req.method()==='PUT'){
       saves++;
       secret=body.password;
       actor.user_metadata={...actor.user_metadata,...body.data};
     }
     return reply(actor);
   }
   if(u.pathname==='/auth/v1/logout')return reply({});
   if(u.pathname.endsWith('/profiles'))return reply(req.method()==='GET'?[profile]:[]);
   if(u.pathname.endsWith('/can_manage_site_updates'))return reply(false);
   if(u.pathname.endsWith('/jnx05_api'))return reply({owner:false,rows:[]});
   if(u.pathname.endsWith('/jnx06_api'))return reply({unclaimed:0});
   return r.abort();
  });
  p.setDefaultTimeout(5200);
  const login='.account-panel',user=login+' input[name=username]',pass=login+' input[name=password]',submit=login+' [type=submit]';
  step='guest create';await open('#guest');
  await p.waitForSelector(user);assert(await p.locator(pass).isHidden());
  await p.fill(user,'xx');await p.click(submit);await p.waitForSelector('.auth-result');assert(!attempts);
  await p.fill(user,profile.username);await p.click(submit);await p.waitForSelector('.guest-password-reminder');
  assert.equal(attempts,1);assert(actor.user_metadata.jnx_needs_password===true);
  assert(guestSecret?.length>=44);
  assert(await p.evaluate(s=>![JSON.stringify(localStorage),JSON.stringify(sessionStorage),document.body.innerText,location.href].some(t=>t.includes(s)),guestSecret));
  step='persist guest';await p.reload();await p.waitForSelector('.guest-password-reminder');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  p.once('dialog',d=>d.dismiss());await p.click('.alpha-login');await p.waitForSelector('#reward-shortcut');
  step='password attach';await p.click('.guest-password-reminder');
  await p.fill('#new-password',password);await p.fill('#confirm-new-password','differentPass-3');
  await p.click('#set-password button');assert(!saves);
  await p.fill('#confirm-new-password',password);await p.click('#set-password button');
  await p.waitForFunction(()=>document.querySelector('#password-feedback')?.textContent.includes('已保存'));
  assert.equal(saves,1);assert(secret===password);assert(actor.user_metadata.jnx_needs_password===false);
  step='login after password';await open();await p.waitForSelector('#reward-shortcut');
  assert(await p.locator('.guest-password-reminder').isHidden());
  await p.click('.alpha-login');await p.waitForSelector('#shortcut-area[hidden]',{state:'attached'});
  await p.click('.alpha-login');await p.click('[data-mode=guest]');await p.fill(user,profile.username);await p.click(submit);
  await p.waitForFunction(()=>document.querySelector('.auth-result').textContent.includes('已有账号'));
  assert(secret===password);
  await p.click('[data-mode=login]');await p.fill(pass,password);await p.click(submit);
  await p.waitForSelector('#reward-shortcut');assert(await p.evaluate(id=>Jnx.account().userId===id,actor.id));
  step='normal signup safeguards';await p.click('.alpha-login');await p.waitForSelector('#shortcut-area[hidden]',{state:'attached'});
  await open('#signup');await p.fill(user,'other-user');await p.fill(pass,password);
  await p.fill('input[name=repeat]','notTheSame');await p.click(submit);assert.equal(attempts,2);
  regular=true;await p.fill('input[name=repeat]',password);await p.click(submit);
  await p.waitForFunction(()=>document.querySelector('.auth-result').textContent.includes('频繁'));
  assert.equal(await p.inputValue(pass),'');assert.equal(attempts,3);
  assert(!errors.filter(s=>!s.includes('422')&&!s.includes('429')).length);
  console.log('PASS guest session reload, no blank passwords, duplicate account, password setting, sign-in, validation and throttling');
 }catch(e){console.error('UI errors',errors.map(e=>e.split(' ').slice(0,3).join(' ').slice(0,43)));throw e}
 finally{await b.close()}
}
run().catch(e=>{console.error(step,e.name,e.message.split('\n')[0].replace(/[a-zA-Z0-9-]{14,}/g,'…').slice(0,95));process.exitCode=1});
