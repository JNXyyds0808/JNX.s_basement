// Synthetic workbench transport, no Supabase, Drive, map or other network calls.
const {chromium}=require('../../alpha-0.2c/node_modules/playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
const stub=`let role='assistant',ready,fail=true,jobs=[],calls=[];
window.changeRole=r=>{role=r;ready()};
window.PgnDesk={
 ready:f=>{ready=f;f()}, call:async()=>({role,rows:[]}),
 archive:async(op,body)=>{
   if(op==='list')return jobs;
   calls.push({op,body});
   if(op==='submit'){
     if(fail){fail=false;throw Error()}
     jobs.unshift({...body,id:'batch'+jobs.length,status:'review',review:'',created:new Date().toISOString()});
   }else{
     const job=jobs.find(t=>t.id===body.id);
     job.status={reject:'rejected',approve:'approved',revoke:'revoked'}[op];job.review=body.review;
   }
   return true;
 }
}`;
(async()=>{
 const dir=path.resolve(process.argv[2]||path.join(__dirname,'ui'));
 const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
 try{
 for(const width of [390,1180]){
  const p=await b.newPage({viewport:{width,height:844},isMobile:width===390,hasTouch:true});
  p.setDefaultTimeout(5000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  await p.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin!=='https://desk.test'){errors.push('external');return r.abort()}
    const f=path.basename(url.pathname);
    if(f==='client.js'||f==='bridge.js')return r.fulfill({contentType:'application/javascript',body:f==='bridge.js'?stub:''});
    return r.fulfill({path:path.join(dir,f)});
  });
  const checkWidth=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.goto('https://desk.test/assistant/index.html');
  await p.click('#archive-tab');await p.waitForSelector('#bulk-form');
  const fill=async()=>{
    await p.fill('#bulk-title','<img src=x> 归档测试');
    await p.fill('#bulk-folder','https://drive.google.com/drive/folders/syntheticOnly2026');
  };
  await fill();
  for(const text of ['A,R-0123456789\nA,B-0123456789','A R-123','A R-0123456789 R-0123456789','../fake,R-0123456789']){
    await p.fill('#bulk-rows',text);await p.click('#bulk-check');assert(await p.isHidden('#bulk-submit'));
    assert.match(await p.textContent('#bulk-error'),/^第 /);
  }
  const lines=Array.from({length:140},(_,i)=>'IMG '+i+'.jpg\tB-0123456789\tR-123456789A').join('\r\n');
  await p.setInputFiles('#bulk-file',{name:'test.tsv',mimeType:'text/tab-separated-values',buffer:Buffer.from('\ufeff'+lines)});
  await p.waitForFunction(()=>document.querySelector('#bulk-rows').value.includes('139.jpg'));
  await p.click('#bulk-check');
  assert.match(await p.textContent('#bulk-preview h3'),/140 张照片 · 去重后 1 栋建筑 \/ 1 段道路/);
  assert.equal(await p.locator('#bulk-preview a').count(),280);
  assert.equal(await p.locator('#bulk-preview a').first().getAttribute('href'),'../pgn/?id=B-0123456789');
  await checkWidth();
  await p.fill('#bulk-note','<script>bad()</script>');
  assert(await p.isHidden('#bulk-submit'));
  await p.click('#bulk-check');
  await p.click('#bulk-submit');await p.waitForSelector('#bulk-error:not(:empty)');
  await p.click('#bulk-submit');await p.waitForSelector('.manifest');
  assert(await p.evaluate(()=>calls[0].body.request===calls[1].body.request&&calls[1].body.rows.length===140));
  assert.equal(await p.locator('.manifest img, .manifest script, [data-op]').count(),0);
  await p.click('#queue-tab');await p.waitForSelector('#workspace');assert.equal(await p.textContent('#archive-pane'),'');
  await p.click('#archive-tab');await fill();await p.fill('#bulk-rows','X R-0123456789');
  await p.click('#bulk-check');assert.match(await p.textContent('#bulk-error'),/已登记/);
  await p.evaluate(()=>window.changeRole('owner'));await p.click('.manifest summary');
  assert.equal(await p.locator('#bulk-form').count(),0);
  await p.waitForSelector('.manifest-detail a');
  await checkWidth();assert.equal(await p.locator('.manifest textarea').evaluate(e=>e.required),false);
  await p.fill('.manifest textarea','请补充');await p.click('[data-op=reject]');await p.waitForSelector('.tone-rejected');
  await p.evaluate(()=>window.changeRole('assistant'));await fill();
  await p.fill('#bulk-rows','A R-0123456789 B-0123456789\n"X,Y.JPG",R-0123456789\nC，B-0123456789');
  await p.click('#bulk-check');await p.click('#bulk-submit');await p.waitForSelector('.tone-review');
  await p.evaluate(()=>window.changeRole('owner'));await p.locator('.manifest summary').first().click();
  await p.click('[data-op=approve]');await p.waitForSelector('.tone-approved');
  assert.equal(await p.evaluate(()=>calls.at(-1).body.review),null);
  await p.locator('.manifest summary').first().click();
  await p.click('[data-op=revoke]');assert.equal(await p.evaluate(()=>calls.at(-1).op),'approve');
  await p.fill('.manifest textarea','撤销原因');await p.click('[data-op=revoke]');await p.waitForSelector('.tone-revoked');
  await p.evaluate(()=>window.changeRole('anonymous'));await p.waitForSelector('#locked');
  assert.equal(await p.textContent('#archive-pane'),'');assert(await p.isHidden('#modes'));
  assert.deepEqual(errors,[]);await p.close();
  console.log('PASS',width,'Drive import 140, invalid rows, retry, maps, roles, reject/resubmit/approve/revoke, logout');
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,310),e.stack.slice(-210));process.exitCode=1});
