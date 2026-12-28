// Only the independent localhost simulation, no hosted authentication.
const {chromium}=require('../../alpha-0.2c/node_modules/playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
 try{
 for(const [width,height] of [[390,844],[1180,820]]){
   const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:width<400});p.setDefaultTimeout(4500);
   const errors=[];p.on('pageerror',e=>errors.push(String(e)));
   await p.route('**/*',r=>{
     const u=new URL(r.request().url());
     if((u.origin==='http://127.0.0.1:3000'&&u.pathname.startsWith('/pgn-assistant/'))||u.protocol==='blob:')return r.continue();
     errors.push('unexpected external request');return r.abort()
   });
   const tap=s=>p.locator(s).first().click();
   try{
    await p.goto('http://127.0.0.1:3000/pgn-assistant/');await p.waitForSelector('[data-task]');
    if(process.env.PROOFS)await p.screenshot({path:process.env.PROOFS+'/desk'+width+'.jpg'});
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await tap('[data-task]');assert.equal(await p.locator('[data-preview]').count(),0);
    await tap('#claim');await tap('[data-preview]');await p.waitForSelector('#download');
    assert((await p.getAttribute('#download','href')).startsWith('blob:'));await tap('#close-view');
    await p.fill('#note','测试归档记录');await tap('#submit');await p.waitForFunction(()=>document.querySelectorAll('[data-task]').length===2);
    await p.selectOption('#demo-role','owner');await tap('[data-task]');await p.waitForSelector('#review');
    assert.equal(await p.locator('#review').evaluate(e=>e.required),false);
    if(width>500)await p.fill('#review','已核实');
    await tap('#approve');
    await p.waitForSelector('#detail :text("已通过")');
    await p.selectOption('#demo-role','member');await p.waitForSelector('#locked');
    assert.equal(await p.locator('#rows [data-task],#detail textarea,[data-preview]').count(),0);
    assert.deepEqual(errors,[]);console.log('PASS',width,'claim, download, report, approve, lock, no external requests');
   }finally{await p.close()}
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,400));process.exitCode=1});
