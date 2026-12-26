const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('../alpha-0.2c/node_modules/playwright-core');
const dist = path.resolve(process.env.JNX_TEST_DIST);
const origin = 'https://jnx-alpha.test';
const route = '/JNX.s_basement/';
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2',
};
const start=()=>chromium.launch({ executablePath: process.env.CHROMIUM_PATH||'/usr/bin/chromium', args: ['--no-sandbox','--disable-dev-shm-usage'] });
async function make(browser,width=1440,height=900,reduce=false,touch=width<1300) {
 const c=await browser.newContext({viewport:{width,height},hasTouch:touch,reducedMotion:reduce?'reduce':'no-preference'});
 const p=await c.newPage(), errors=[],failed=[],links=[];
 p.setDefaultTimeout(process.env.JNX_LIVE ? 15000 : 3800);
 p.on('pageerror',err=>errors.push(err.message));
 p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,90))});
 p.on('response',r=>{if(r.status()>=400)failed.push(r.url())});
 await c.route('**/*',async r=>{
  const u=new URL(r.request().url());
  links.push(u.pathname);
  if (u.origin!==origin) {failed.push('external:'+u.hostname);return r.abort()}
  if(!u.pathname.startsWith(route))return r.fulfill({status:404,body:'missing'});
  const file=path.join(dist,'candidate-final',u.pathname.substring(route.length),u.pathname.endsWith('/')?'index.html':'');
  try {return await r.fulfill({body:await fs.readFile(file),contentType:mime[path.extname(file)]})}
  catch {return r.fulfill({status:404,body:"Not found"})}
 });
 const open=async(local='')=>p.goto(origin+route+local);
 const shot=async(name,fullPage=false)=>p.screenshot({path:name+'.jpg',quality:88,fullPage,animations:'disabled'});
 const close=async()=>{await c.close();assert.deepEqual([...errors,...failed],[])};
 return {c,p,errors,failed,links,open,shot,close};
}
module.exports={make,start,origin,route,assert,fs};
