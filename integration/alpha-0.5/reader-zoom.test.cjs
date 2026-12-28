// Real reader + synthetic portrait pages, no member accounts, requests or stored artwork.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('../alpha-0.2c/node_modules/playwright-core');
const root=path.resolve(process.argv[2],'pages','hub'),source=f=>fs.readFileSync(path.join(root,f),'utf8');
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
 try{
 for(const [width,height] of [[844,390],[1180,820],[390,844],[320,658]]){
  const p=await b.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(4000);const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('https://reader.test/**',r=>r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width,initial-scale=1"><body class="reading"><main></main></body>'}));
  await p.goto('https://reader.test/');
  for(const css of ['style.css','../shared/nav.css','space.css'])await p.addStyleTag({content:source(css).replace(/@font-face\{[^}]+\}/g,'')});
  const helpers=source('app.js').split('function bind(')[0]+'function bind('+source('app.js').split('function bind(')[1].split('\n}')[0]+'\n}';
  await p.addScriptTag({content:helpers+source('studio/editor.js').split('function shelf(')[0]+source('studio/reader.js')+`
   const state={actor:'test',owner:true},progressKey=()=> 'progress';
   const Store={url:async()=> 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1600"><rect width="100%" height="100%" fill="white"/></svg>')};
   reader({id:'series',chapters:[{id:'1',title:'第一章 测试长标题',pages:['a','b','c','d']}]},'1');
  `});
  await p.waitForFunction(()=>document.querySelector('#reel img')?.naturalHeight===1600);
  const check=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.documentElement.scrollHeight<=innerHeight+1));
  const pageFit=async()=>assert(await p.evaluate(()=>{
   const reel=document.querySelector('#reel'),image=reel.querySelector('img'),box=image.getBoundingClientRect();
   return Math.abs(box.height-reel.clientHeight)<1&&box.width<=reel.clientWidth+1&&getComputedStyle(image).objectFit==='contain';
  }));
  await check();await p.click('#whole');await pageFit();await check();
  await p.click('#next');assert.equal(await p.inputValue('#jump'),'1');
  await p.click('#fit');assert.equal(await p.getAttribute('#whole','aria-pressed'),'false');
  for(const n of [80,60,50,40,30]){
   await p.click('#less');assert.equal(await p.textContent('#fit'),n+'%');
  }
  assert(await p.isDisabled('#less'));await check();
  assert.equal(await p.inputValue('#jump'),'1');
  assert(await p.evaluate(()=>Math.abs(document.querySelector('#reel img').clientWidth-.3*Math.min(900,document.querySelector('#reel').clientWidth))<=1));
  await p.click('#more');assert.equal(await p.textContent('#fit'),'40%');
  await p.click('#mode');await p.click('#whole');await pageFit();await check();
  await p.click('#prev');assert.equal(await p.inputValue('#jump'),'0');
  assert.deepEqual(errors,[]);await p.close();console.log('PASS',width,height,'30%, 40%, whole page, fit width, paging and layout');
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,260),e.stack.slice(-220));process.exitCode=1});
