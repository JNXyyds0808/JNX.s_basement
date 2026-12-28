// Intercept the network before navigating. Synthetic member and transient file.
const {chromium}=require('../../alpha-0.2c/node_modules/playwright-core'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),dir=path.resolve(process.argv[2],'pages');
const stub=`window.attempts=0;
window.PgnAuth={account:'member',ready(cb){cb()},async coverage(){return window.gone?[]:['R-41E1E7D6F3','B-3BB83D6C7D','B-3BB83D6C7D','R-UNKNOWN']},
 async call(op,body){
  if(op==='list')return {role:'member',rows:[]};
  if(op==='reserve'){
    window.req=body;
    if(window.__reqKey&&window.__reqKey!==body.request)throw Error();
    window.__reqKey=body.request;
    return {id:'batch',files:[{id:'one',stored:false}]};
  }
  if(op==='finish'){window.saved=true;return true}
  if(op==='history')return window.saved?[{id:'batch',created:new Date().toISOString(),status:window.gone?'withdrawn':'queued',version:2}]:[];
  if(op==='withdraw'){window.gone=true;return true}
  throw Error('blocked')
 },
 async put(){if(++window.attempts===1)throw Error('retry')}
}`;
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
 try{
  const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(6500);const errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!=='https://local.test'){errors.push('external');return r.abort()}
   const f=u.pathname==='/pgn/'?'/pgn/index.html':u.pathname;
   if(f==='/assistant/client.js')return r.fulfill({contentType:'application/javascript',body:stub});
   return r.fulfill({path:path.join(dir,f)});
  });
  await p.clock.setFixedTime(new Date('2026-12-31T22:00:00Z'));
  await p.goto('https://local.test/pgn/?id=B-3BB83D6C7D');
  await p.click('#new-here');await p.click('#db-point');await p.mouse.click(208,300);await p.click('#confirmPick');await p.click('#db-save');
  assert.match(await p.textContent('#panel'),/10 积分/);
  const data=await p.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]);
  await p.setInputFiles('#originals',{name:'test.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  assert.equal(await p.evaluate(()=>document.querySelector('#originals').files.length),1);
  await p.check('#rights');await p.click('#send');await p.waitForSelector('button:text("核对并重试")');await p.click('#send');
  await p.waitForSelector('#withdraw-0');
  assert.match(await p.textContent('#panel'),/建筑或路段会点亮/);
  assert.equal(await p.locator('#panel a[href="../points/"]').count(),1);
  assert(await p.evaluate(()=>window.attempts===2&&window.saved&&window.req.info.targets[0]==='B-3BB83D6C7D'&&window.req.files[0].mime==='image/png'));
  await p.click('#withdraw-0');await p.waitForSelector('b:text("已撤稿")');
  await p.waitForFunction(()=>document.querySelectorAll('.totals strong')[2].textContent==='0');
  assert.deepEqual(errors,[]);
  console.log('PASS candidate member flow: deep link, station, photo, retry, history and withdrawal, all transports mocked');
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,320));process.exitCode=1});
