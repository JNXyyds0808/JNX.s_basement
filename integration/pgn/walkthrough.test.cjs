const { chromium }=require('../alpha-0.2c/node_modules/playwright-core');
const assert=require('node:assert/strict');
const base=process.argv[2]||'http://127.0.0.1:3000/pgn-review/';
const width=Number(process.argv[3])||390, height=width>810?800:844;
if(new URL(base).hostname!=='127.0.0.1')throw Error('Local previews only');
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
 const p=await b.newPage({viewport:{width,height},isMobile:width<=768,hasTouch:width<=768,reducedMotion:'reduce'});
 const errors=[],click=s=>p.locator(s).first().click(),shot=async name=>{
    if(process.env.PGN_PROOF)await p.screenshot({path:process.env.PGN_PROOF+width+name+'.jpg',quality:86});
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 };
 p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)});
 p.on('dialog',d=>d.accept());
 await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(base).origin||u.protocol==='blob:')return r.continue();errors.push(u.hostname);return r.abort()});
 p.setDefaultTimeout(10000);
 try{
 await p.goto(base+'#feature-title');
 await p.waitForSelector('.great-neck');
 await p.waitForTimeout(250);
 await shot('home');
 await p.fill('#catalog-search','PGN');
 assert(await p.locator('#catalog-content a[data-module=pgn]').count()===1);
 await click('.great-neck');await p.waitForSelector('#post');await shot('map');
 await click('a.return');
 await click('.pgn-credit a:last-child');await p.waitForSelector('.week-links a:nth-child(3)');await shot('event');
 await click('.week-links a');await p.waitForSelector('#post');
 assert((await p.getAttribute('a.return','href')).includes('events/'));
 if(await p.locator('#searchToggle').isVisible())await click('#searchToggle');
 await p.fill('#query','B-3BB83D6C7D');await click('#results button');
 await click('#take-here');await click('#sample');await click('#point');
 const prev=p.url();
 assert(await p.isDisabled('#confirmPick'));
 await p.mouse.click(Math.floor(width*.53),290);await click('#confirmPick');
 assert.equal(p.url(),prev);
 await click('details.drive summary');
 await p.fill('#drive','https://drive.google.com/file/d/SyntheticPhotoOnly1234/view');
 await shot('form');
 await p.check('#rights');await click('#submit');
 await p.waitForSelector('.proof-row');
 await shot('log');await click('#role');await p.waitForSelector('#role:has-text("切回成员")');
 await click('.proof-row');assert.equal(await p.locator('a[href*="drive.google"]').count(),0);
 await click('[data-review=approved]');await p.waitForSelector('.proof-row');
 await click('#role');await p.waitForSelector('#role:has-text("模拟审核")');
 assert((await p.innerText('#panel')).includes('+10'));
 await click('.proof-row');assert.equal(await p.locator('a[href*="drive.google"]').count(),1);
 await click('#history');await click('.view-on-map');await p.waitForSelector('.spot-photo img[src]');
 await shot('preview');
 await click('.spot-photo');await p.waitForSelector('.check-img[src]');await click('#enlarge');await p.waitForSelector('dialog[open] img');await click('dialog button');
 await click('#withdraw');await p.waitForSelector('.removed');await click('#dismiss');
 assert.equal(await p.locator('.totals strong').nth(2).textContent(),'0');
 if(new URL(base).pathname.includes('pgn-review')){
   await p.goto(base+'pgn/?id=B-3BB83D6C7D&show=example');
   await p.waitForSelector('#take-here');
   await p.waitForSelector('#try-zoom img');await shot('example');
   const data=await p.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]);
   const waiting=p.waitForEvent('filechooser');await click('#try-pick');
   await (await waiting).setFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
   await p.waitForSelector('#try-zoom img[src^="blob:"]');await click('#try-zoom');await p.waitForSelector('dialog[open] img');await click('dialog button');
   assert(!p.url().includes('synthetic'));
   await click('#dismiss');await click('#log');assert.equal(await p.locator('#my-list .proof-row').count(),0);
   await click('#dismiss');if(await p.locator('#searchToggle').isVisible())await click('#searchToggle');
   await p.fill('#query','B-3BB83D6C7D');await click('#results button');
   await p.waitForSelector('#try-zoom img[src^="blob:"]');await click('#try-clear');
   assert.equal(await p.locator('#try-zoom').count(),0);
 }
 assert.deepEqual(errors,[]); console.log('PASS',width,'home / event / search + deep link / station / private record / review / 10 pts / linked Drive / thumbnail / zoom / withdraw');
 }catch(e){
 console.error('Errors:',errors,await p.locator('body').innerText().then(t=>t.slice(-236)));
 await shot('error');throw e;
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,480));process.exitCode=1})
