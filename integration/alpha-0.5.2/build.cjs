'use strict';
// Produce a deployable candidate outside the checkout. Never publish here.
const path=require('node:path'),fs=require('node:fs'),cp=require('node:child_process');
const esbuild=require('../alpha-0.2c/node_modules/esbuild');
const root=path.resolve(__dirname,'../..');
const out=path.resolve(process.argv[2]||'./candidate');
if(out.startsWith(root)||fs.existsSync(out))throw Error('Provide a new, empty output path outside the checkout');
const git=(...args)=>cp.execFileSync('git',args,{cwd:root,maxBuffer:20e6});
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const write=(f,v)=>{const file=path.join(out,f);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,v)};
// Copy tracked public files and only the new directories explicitly added by this release.
const fileset=new Set(git('ls-files','-z').toString().split('\0').filter(Boolean));
for(const dir of ['assets/pins','moments','points','events','inbox'])for(const f of fs.readdirSync(path.join(root,dir),{recursive:true})){
 if(!f.startsWith('.')&&/\.(html|js|css|svg|webp)$/.test(f))fileset.add(dir+'/'+f);
}
fileset.add('shared/journey.js');
fileset.add('shared/mail.js');
// The site version, latest member letter and update history must advance together.
const version=read('index.html').match(/<title>JNX · Alpha ([0-9.]+)<\/title>/)?.[1];
const base=version==='0.5.7'?'751b7ed3075cbbebe51d1426c82fa524e8529510':version==='0.5.6'?'1ff5fba81abb60fbbcf14d5f1e121627a3eaadeb':version==='0.5.5'?'fe93f8b36538f8793ccda19d7fb7c8a712dca71d':version==='0.5.4'?'a3c4d2c369a8de154120b0541a7487c0d718334d':version==='0.5.3'?'e27291e04181881b6a3679a6d6921e2bcafda75f':'c62d9a422cfa77c3d92e69ec7c921d93b8448b3a';
const mail=read('shared/mail.js').match(/version:'([0-9.]+)',date:'([0-9-]+)'/);
if(!version||mail?.[1]!==version||!read('CHANGELOG.md').includes('## '+mail[2]+' · JNX 2.0 Alpha '+version)||
   !read('index.html').includes('shared/mail.js')||!read('inbox/index.html').includes('shared/mail.js'))
 throw Error('Add a dated system letter and changelog entry for the current release before publishing');
for(const f of fileset){
 if(f.startsWith('integration/')||f.startsWith('.')||!fs.existsSync(path.join(root,f)))continue;
 write(f,fs.readFileSync(path.join(root,f)));
}
const legacy=read('script-core.js');
const api=legacy.match(/const SUPABASE_URL = "(https:\/\/[a-z0-9]+\.supabase\.co)"/)?.[1];
const publicKey=legacy.match(/const SUPABASE_KEY = "(sb_publishable_[A-Za-z0-9_-]+)"/)?.[1];
if(!api||!publicKey)throw Error('Missing public client config in baseline');
const src='integration/alpha-0.2c/src';
const platform=read(src+'/platform.js')+`
Jnx.codeLab=Object.freeze({
  shop:()=>client.rpc('get_points_shop'),
  redeem:id=>client.rpc('redeem_points_shop_item',{p_item_id:id}),
  analyze:body=>client.functions.invoke('java-analyze',{body}),
  share:args=>client.rpc('java_ai_share_to_chat',args)
});
const privateBucket=client.storage.from('jnx-library-v1');
Jnx.hub=Object.freeze({
  rpc:(op,body)=>client.rpc('jnx05_api',{op,body}),
  download:async key=>{
    if(key.endsWith('/full'))return privateBucket.download(key,{cacheNonce:crypto.randomUUID()},{cache:'no-store'});
    const result=await client.functions.invoke('jnx-private-media',{body:{key}});
    if(result.error)return result;
    const type=result.response?.headers.get('x-jnx-type')||'image/webp';
    return {data:result.data.slice(0,result.data.size,type)};
  },
  upload:(key,blob)=>privateBucket.upload(key,blob,{upsert:false,cacheControl:'0',contentType:blob.type})
});`;
const definitions={
 JNX_LOCAL_API:JSON.stringify(api),JNX_LOCAL_PUBLISHABLE_KEY:JSON.stringify(publicKey),
 JNX_RELEASED:'true',JNX_LEGACY_CONTRACT:'true',JNX_MANAGED_SUPABASE:'true',
 JNX_AVATAR_ORIGIN:JSON.stringify(api),JNX_MOUNT:'"/JNX.s_basement"'};
for(const [name,entry,format] of [['shared/platform.js',{stdin:{contents:platform,resolveDir:path.resolve(root,src)}},'iife'],['chat-app.js',{entryPoints:[path.join(root,src,'chat-entry.js')]},'esm'],['app.js',{entryPoints:[path.join(root,src,'main.js')]},'esm']]){
 const built=esbuild.buildSync({...entry,bundle:true,write:false,minifyWhitespace:true,format,define:definitions});
 write(name,built.outputFiles[0].text+(name==='shared/platform.js'?'\n;'+read('shared/journey.js'):''));
}
const ui=f=>fs.readFileSync(path.join(__dirname,'../alpha-0.5/ui',f),'utf8');
const csp=`default-src 'self'; connect-src 'self' ${api}; img-src 'self' data: blob:; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'`;
const html=ui('index.html').replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="'+csp+'">');
if(/local\.js|store\.js/.test(html)||!html.includes('cloud.js'))throw Error('Wrong adapter');
write('hub/index.html',html);
write('hub/cloud.js',fs.readFileSync(__dirname+'/../alpha-0.5/cloud.js'));
for(const f of ['app.js','manage.js','style.css','space.css','rules.js','studio/reader.js','studio/editor.js','studio/page-import.js','studio/images.js','trace.js','lab.js','community.js']){
 const data=ui(f).replaceAll('../v0.3.1/assets/','../assets/');
 if(/jnx05-model|jnx05-role|indexedDB|labService|jnx05-private-browser|Backend\.preview|模拟身份|模拟发布|模拟额度|persona/.test(data))throw Error('Simulation in candidate');
 write('hub/'+f,data);
}
const crypto=require('node:crypto');
const files=fs.readdirSync(out,{recursive:true}).filter(f=>fs.statSync(path.join(out,f)).isFile()).sort();
// Give changed local scripts and styles a content address. Old Pages tabs can still use the prior URL.
for(const name of files.filter(f=>f.endsWith('.html'))){
 const source=fs.readFileSync(path.join(out,name),'utf8');
 const tagged=source.replace(/((?:src|href)=["'])([^"'?#:]+\.(?:js|css))(?:\?v=[^"'#]*)?(?=["'])/g,(original,attr,asset)=>{
   const rel=asset.startsWith('/JNX.s_basement/')?asset.slice('/JNX.s_basement/'.length):path.normalize(path.join(path.dirname(name),asset));
   if(!files.includes(rel))return original;
   const stamp=crypto.createHash('sha256').update(fs.readFileSync(path.join(out,rel))).digest('hex').slice(0,12);
   return attr+asset+'?v='+stamp;
 });
 if(tagged!==source)write(name,tagged);
}
const list=Object.fromEntries(files.map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(out,f))).digest('hex')]));
fs.writeFileSync(out+'.manifest.json',JSON.stringify({base,files:list},null,2));
console.log('Built Pages release candidate',files.length,'files from',base);
