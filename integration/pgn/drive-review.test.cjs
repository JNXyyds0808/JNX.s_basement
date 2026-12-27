const assert=require('node:assert/strict');
const {chromium}=require('../alpha-0.2c/node_modules/playwright-core');
const base='http://127.0.0.1:3000/';
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
 try{
  for(const width of [390,1180]){
   const p=await b.newPage({viewport:{width,height:width===390?844:820},isMobile:width===390,hasTouch:true});
   p.setDefaultTimeout(8500);
   const errors=[],requests=[],tap=s=>p.locator(s).first().click(),capture=async name=>{
     assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
     if(process.env.PROOFS)await p.screenshot({path:process.env.PROOFS+'/'+width+name+'.jpg',quality:75});
   };
   p.on('pageerror',e=>errors.push(e.message));
   p.on('response',r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname)});
   await p.route('**/*',r=>{
     const u=new URL(r.request().url());
     if(u.origin===new URL(base).origin||u.protocol==='blob:')return r.continue();
     if(u.origin==='https://drive.google.com'&&/^\/file\/d\/[\w-]+\/preview$/.test(u.pathname)){
       requests.push(u.pathname);return r.fulfill({contentType:'text/html',body:'<p>Offline viewer test</p>'});
     }
     errors.push('unexpected external request');return r.abort();
   });
   try{
    await p.goto(base+'pgn-photos/');await p.waitForSelector('.entry');await p.waitForTimeout(280);
    const count=await p.locator('.entry').count();assert(count>1);
    await capture('index');
    assert.equal(requests.length,0);
    await tap('#front');assert((await p.locator('.entry').count())<count);
    await tap('#all');
    await p.fill('#query','031');await p.waitForTimeout(100);await tap('#markers button:visible');
    await p.waitForSelector('#peek');await capture('detail');
    const isCorrect=await p.evaluate(()=>document.querySelector('.links a').href.startsWith('https://drive.google.com/file/d/'));
    assert(isCorrect);assert.equal(requests.length,0);
    await tap('#peek');await p.waitForSelector('iframe');await p.waitForFunction(()=>document.querySelector('iframe')?.src.endsWith('/preview'));
    await p.waitForTimeout(120);assert.equal(requests.length,1);
    await tap('#next');await p.waitForTimeout(160);assert.equal(requests.length,2);assert(requests[0]!==requests[1]);
    await tap('#back');assert.equal(await p.locator('iframe').count(),0);
    if(width===390){
      await p.goto(base+'pgn-drive/pgn/?id=B-3BB83D6C7D&show=batch');await p.waitForSelector('#db-shop');await tap('#db-shop');
      await p.check('#db-interior');await tap('#db-save');assert(await p.locator('#db-permission').isVisible());await p.check('#db-permission');
      await p.selectOption('#db-heading','45');await tap('#db-point');
      await p.mouse.click(193,286);await tap('#confirmPick');
      await p.fill('#db-count','4');await p.fill('#db-folder','https://drive.google.com/drive/folders/SyntheticOnly00012');
      await capture('batch');await tap('#db-save');
      await p.waitForSelector('#db-download');assert.equal(await p.getAttribute('#db-open','href'),'https://drive.google.com/drive/folders/SyntheticOnly00012');
      const d=p.waitForEvent('download');await tap('#db-download');const file=await d;
      const rec=JSON.parse(require('node:fs').readFileSync(await file.path()));
      assert(rec.heading===45&&rec.category==='shop-interior'&&rec.interiorPermissionConfirmed&&rec.targets.includes('B-3BB83D6C7D'));
      await tap('#db-list');await tap('[data-db-row]');await p.reload();await tap('#batch-here');await p.waitForSelector('#db-list');
      assert((await p.innerText('#db-list')).includes('0 组'));
    }
    assert.deepEqual(errors,[]);console.log('PASS',width,count,'catalog groups, filter, map, viewer navigation with Drive requests intercepted',width===390?'and batch export':'');
   }catch(e){console.error(errors.slice(0,2),e.message.slice(0,220));await capture('fail');process.exitCode=1}finally{await p.close()}
  }
 }finally{await b.close()}
})()
