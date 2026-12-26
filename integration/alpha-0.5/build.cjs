'use strict';
// Produce a deployable candidate outside the checkout. Never publish here.
const path=require('node:path'),fs=require('node:fs'),cp=require('node:child_process');
const esbuild=require('../alpha-0.2c/node_modules/esbuild');
const root=path.resolve(__dirname,'../..');
const base='5c26abf78a7057943af54434a68d526f2984cefa';
const out=path.resolve(process.argv[2]||'./candidate');
if(out.startsWith(root)||fs.existsSync(out))throw Error('Provide a new, empty output path outside the checkout');
const git=(...args)=>cp.execFileSync('git',args,{cwd:root,maxBuffer:20e6});
const read=f=>git('show',base+':'+f).toString();
const write=(f,v)=>{const file=path.join(out,f);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,v)};
for(const f of git('ls-tree','-r','--name-only',base).toString().trim().split('\n')){
 if(f.startsWith('integration/')||f.startsWith('.'))continue;
 write(f,git('show',base+':'+f));
}
const legacy=read('script-core.js');
const api=legacy.match(/const SUPABASE_URL = "(https:\/\/[a-z0-9]+\.supabase\.co)"/)?.[1];
const publicKey=legacy.match(/const SUPABASE_KEY = "(sb_publishable_[A-Za-z0-9_-]+)"/)?.[1];
if(!api||!publicKey)throw Error('Missing public client config in baseline');
const src='integration/alpha-0.2c/src';
const platform=read(src+'/platform.js')+`
const privateBucket=client.storage.from('jnx-library-v1');
Jnx.hub=Object.freeze({
  rpc:(op,body)=>client.rpc('jnx05_api',{op,body}),
  download:key=>privateBucket.download(key),
  upload:(key,blob)=>privateBucket.upload(key,blob,{upsert:false,cacheControl:'0',contentType:blob.type})
});`;
const bundle=esbuild.buildSync({stdin:{contents:platform,resolveDir:path.resolve(root,src)},bundle:true,write:false,minify:true,format:'iife',target:'es2021',define:{
 JNX_LOCAL_API:JSON.stringify(api),JNX_LOCAL_PUBLISHABLE_KEY:JSON.stringify(publicKey),
 JNX_RELEASED:'true',JNX_LEGACY_CONTRACT:'true',JNX_MANAGED_SUPABASE:'true',
 JNX_AVATAR_ORIGIN:JSON.stringify(api),JNX_MOUNT:'"/JNX.s_basement"'}});
write('shared/platform.js',bundle.outputFiles[0].contents);
const ui=f=>fs.readFileSync(path.join(__dirname,'ui',f),'utf8');
const csp=`default-src 'self'; connect-src 'self' ${api}; img-src 'self' data: blob:; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'`;
const html=ui('index.html').replace('<script defer src="local.js"></script><script defer src="store.js"></script>',
 '<script defer src="../shared/platform.js"></script><script defer src="cloud.js"></script>').replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="'+csp+'">');
if(/local\.js|store\.js/.test(html)||!html.includes('cloud.js'))throw Error('Wrong adapter');
write('hub/index.html',html);
write('hub/cloud.js',fs.readFileSync(__dirname+'/cloud.js'));
for(const f of ['app.js','style.css','space.css','rules.js','studio/reader.js','studio/editor.js','trace.js','lab.js','community.js']){
 const data=ui(f).replaceAll('../v0.3.1/assets/','../assets/');
 if(/jnx05-model|jnx05-role|indexedDB|labService|jnx05-private-browser/.test(data))throw Error('Simulation in candidate');
 write('hub/'+f,data);
}
function patch(file,needle,insert){
 const f=read(file);if(!f.includes(needle))throw Error('Missing baseline hook in '+file);
 write(file,f.replace(needle,insert));
}
patch('index.html','<a href="legacy.html">','<a href="hub/">创作空间</a> <a href="hub/#updates">最近更新</a> <a href="legacy.html">');
patch('ai/index.html','<div class="ai-tools">','<a class="return" href="../hub/#lab">Java 单步执行与练习 ↗</a><div class="ai-tools">');
patch('shelves.js',"link.href = 'archive.html?shelf='+item.id+sourceSuffix;","link.href = item.id==='comics'?'hub/#comics':'archive.html?shelf='+item.id+sourceSuffix; if(item.owner==='jnx' && item.id==='notes'){const studio=document.createElement('a');studio.href='hub/#archive';studio.className='shelf-link';studio.textContent='新作品与发布中心 ↗';panel.append(studio)}");
patch('modules.js',"{ id: 'journal',","{id:'studio',title:'创作空间',description:'创作、贡献与练习',icon:'journal',tone:'journal',route:'hub/'}, { id: 'journal',");
console.log('Offline candidate created from',base,'at',out);
