// No production connection. Exercise navigation and campaign boundaries on the candidate.
const {start,make,assert,origin,route}=require('../../alpha-0.5/stage.cjs');
(async()=>{
 const b=await start();
 try{
  for(const [w,h] of [[390,844],[1180,820]]){
   const {p,open,close}=await make(b,w,h,true);
   await p.clock.setFixedTime(new Date('2027-01-03T04:59:59Z'));
   await open('events/');
   assert.match(await p.textContent('#event-state'),/进行中/);
   assert.match(await p.textContent('.week-rule'),/\+10/);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   const points=new URL(await p.locator('a[data-destination="points/"]').evaluate(a=>a.href));
   assert.equal(points.pathname,route+'points/');assert.equal(points.origin,origin);
   await p.clock.setFixedTime(new Date('2027-01-03T05:00:00Z'));
   await p.reload();assert.match(await p.textContent('#event-state'),/已结束/);
   assert.match(await p.textContent('.week-rule'),/不再计分/);
   await p.click('a[data-destination="pgn/"]');
   await p.getByText('登录 JNX 后可投稿').waitFor({timeout:12000});
   await close();console.log('PASS campaign navigation, at/after close, layout',w);
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,210));process.exitCode=1});
