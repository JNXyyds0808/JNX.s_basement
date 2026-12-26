// Exercise the actual editor with a synthetic owner and a local in-memory media adapter.
const {start,make,assert}=require('./stage.cjs');
(async()=>{
 const b=await start();
 try{
  const {p,c,open,close}=await make(b,390,844,true);
  const click=s=>p.locator(s).first().click();
  p.setDefaultTimeout(6200);
  await c.route('**/shared/platform.js',r=>r.fulfill({contentType:'text/javascript',body:`
    const actor=crypto.randomUUID();
    sessionStorage.setItem('jnx05:management',actor);
    const attempts=[],media=new Map();
    let fail=true;
    window.Jnx={route:()=>new URL('../',location.href).href,account:()=>({status:'ready',userId:actor}),
     watch(){},hub:{
       rpc:async op=>({data:op==='library'?{owner:true,rows:[]}:{owner:true,actor,cases:[],orders:[],config:{cap:34}}}),
       upload:async(key,file)=>{
         if(key.endsWith('/full')){
           attempts.push(file.name);
           if(fail&&attempts.length===2){fail=false;return {error:'temporary'}}
         }
         media.set(key,file);return {};
       },
       download:async key=>({data:media.get(key)})
     }};
  `}));
  await open('hub/?manage#edit/new');
  await p.waitForSelector('#pick-files');
  const files=await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=240;c.height=300;
    const ctx=c.getContext('2d');
    return [10,1,2,3].map((n,i)=>{
      ctx.fillStyle=['#516481','#47575f','#574c71','#79554a'][i];ctx.fillRect(0,0,240,300);
      ctx.fillStyle='#fff';ctx.font='56px sans-serif';ctx.fillText(String(n),86,174);
      return c.toDataURL().split(',')[1]
    })
  });
  const images=files.map((f,i)=>({name:'page'+[10,1,2,3][i]+'.png',mimeType:i===1?'application/octet-stream':'image/png',buffer:Buffer.from(f,'base64')}));
  const names=()=>p.locator('.pending-name').allTextContents();
  const attempts=()=>p.evaluate(()=>[...attempts]);
  const fileChooser=async(button,files)=>{
    const [dialog]=await Promise.all([p.waitForEvent('filechooser'),click(button)]);
    assert(dialog.isMultiple());await dialog.setFiles(files)
  };
  await fileChooser('#pick-files',images.slice(0,2));await p.waitForSelector('#upload-pages:enabled');
  await click('#import-cancel');assert.equal(await p.locator('[data-page]').count(),0);
  await fileChooser('#pick-files',images.slice(0,3));await p.waitForSelector('#upload-pages:enabled');
  await fileChooser('#append-pages',images.slice(3));await p.waitForSelector('#upload-pages:enabled');
  assert.deepEqual(await names(),images.map(f=>f.name));
  await click('#by-name');assert.deepEqual(await names(),['page1.png','page2.png','page3.png','page10.png']);
  await click('#by-pick');
  for(const [width,height] of [[820,1180],[1440,900],[390,844]]){
    await p.setViewportSize({width,height});
    assert(await p.evaluate(()=>['#page-import','#pending-pages'].every(s=>{const e=document.querySelector(s);return e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().bottom<=innerHeight+1})));
    if(process.env.CHECK_SHOTS)await p.screenshot({path:process.env.CHECK_SHOTS+'/tray'+width+'.jpg'});
  }
  await click('#tap-order');const tiles=p.locator('.pending-pick');
  for(const i of [2,1,3,0])await tiles.nth(i).click();
  const ordered=['page2.png','page1.png','page3.png','page10.png'];
  assert.deepEqual(await names(),ordered);assert.deepEqual(await attempts(),[]);
  await click('#upload-pages');await p.waitForSelector('[data-retry]');
  assert.deepEqual(await attempts(),ordered.slice(0,2));
  await click('[data-retry]');await p.waitForSelector('[data-page="3"]');
  const order=await p.evaluate(()=>Array.from(document.querySelectorAll('[data-page] img')).map(img=>media.get(img.dataset.src+'/full').name));
  assert.deepEqual(order,ordered);
  await fileChooser('#pick-files',[{name:'skip.txt',mimeType:'text/plain',buffer:Buffer.from('no')}]);
  await p.getByText(/有 1 张图片无法读取/).waitFor();
  assert(await p.isDisabled('#upload-pages'));await click('#import-cancel');
  await close();console.log('PASS native multiselect, cancel, append, natural sorting, tap order, failed middle retry, invalid input, three widths');
 }finally{await b.close()}
})()
