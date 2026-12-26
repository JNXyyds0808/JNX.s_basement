const {chromium}=require('../alpha-0.2c/node_modules/playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const dir=process.env.TEST_IMAGE_DIR;
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 const p=await b.newPage();
 await p.setContent('<input type="file">');
 for(const f of ['rules.js','studio/images.js'])await p.addScriptTag({path:path.join(__dirname,'ui',f)});
 await p.setInputFiles('input',path.join(dir,'full.png'));
 const files=await p.evaluate(async()=>{
   const v=await variants(document.querySelector('input').files[0]);const result={};
   for(const name of ['full','read','thumb']){
     const image=await createImageBitmap(v[name]);
     result[name]={size:v[name].size,type:v[name].type,w:image.width,h:image.height};
     if(name!=='full'){
       const r=new FileReader();
       result[name].data=await new Promise(resolve=>{r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(v[name])});
     }
     image.close();
   }
   return result;
 });
 for(const key of ['read','thumb']){
   const f=files[key];assert.equal(f.type,'image/webp');
   fs.writeFileSync(path.join(dir,key+'.webp'),Buffer.from(f.data,'base64'));delete f.data;
 }
 assert(files.read.w<=1600&&files.read.h<=4096&&files.thumb.w<=320&&files.thumb.h<=480);
 console.log(files);
 }finally{await b.close()}
})();
