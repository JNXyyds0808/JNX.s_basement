// No production requests. Real atlas and frontend with synthetic public coverage.
const {chromium}=require('../../alpha-0.2c/node_modules/playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
const pages=path.resolve(process.argv[2],'pages');
const building='B-3BB83D6C7D',road='R-41E1E7D6F3';
const mock=`
 window.fakePhotos=['${road}','${building}','${road}','B-FFFFFFFFFF'];
 Object.defineProperty(navigator,'clipboard',{value:{async writeText(text){window.copied=text}}});
 window.PgnAuth={account:null,ready(cb){cb()},async call(){return {role:'anonymous'}},
   async coverage(){if(!fakePhotos)throw Error('offline');return fakePhotos}};
`;
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
 try{
  for(const [width,height] of [[390,844],[1280,820]]){
   const phone=width<700,errors=[];
   const p=await b.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone});
   p.setDefaultTimeout(9500);
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin!=='https://local.test'){errors.push('external');return r.abort()}
    const f=u.pathname==='/pgn/'?'/pgn/index.html':u.pathname;
    if(f==='/assistant/client.js')return r.fulfill({contentType:'application/javascript',body:mock});
    if(f==='/pgn/state.json')return r.fulfill({json:{photos:[],restored:[building],needs:[{target:road,angle:'west'}]}});
    return r.fulfill({path:path.join(pages,f)});
   });
   const update=photos=>p.evaluate(list=>{window.fakePhotos=list;document.dispatchEvent(new Event('visibilitychange'))},photos);
   await p.goto('https://local.test/pgn/');
   await p.waitForSelector('#loading',{state:'hidden'});
   assert.equal(await p.locator('.totals strong').nth(2).textContent(),'2');
   if(phone)assert.match(await p.innerText('#litJump'),/2 处/);
   await p.click(phone?'#litJump':'[data-filter=ref]');
   assert.equal(new URL(p.url()).searchParams.get('id'),building);
   assert.match(await p.innerText('#panel'),/已点亮/);assert.match(await p.innerText('#panel'),/已验收/);
   await p.click('#litNext');assert.equal(new URL(p.url()).searchParams.get('id'),road);
   assert.match(await p.innerText('#panel'),/未完成/);assert.match(await p.innerText('#panel'),/west/);
   assert(await p.evaluate(()=>document.querySelector('#panel').scrollWidth<=document.querySelector('#panel').clientWidth+1));
   await p.click('#copyId');assert.equal(await p.evaluate(()=>window.copied),road);
   await p.click('#litPrev');await p.click('#dismiss');
   await p.click('#more');await p.click('#menuCoverage');assert.match(await p.innerText('#panel'),/已点亮/);
   await update(null);await p.waitForSelector('#notice');
   assert.equal(await p.locator('.state.lit').count(),0);
   await p.evaluate(()=>window.fakePhotos=[]);await p.click('#notice');
   await p.waitForSelector('#notice',{state:'hidden'});
   assert.equal(await p.locator('.totals strong').nth(2).textContent(),'0');
   await update([building]);await p.waitForSelector('.state.lit');
   assert.deepEqual(errors,[]);await p.close();
   console.log('PASS guest coverage, dedup, navigation, copy ID, independent 3D and retakes, error/retry, refresh',width);
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,360));process.exitCode=1});
