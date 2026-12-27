// Isolated release candidate. Keep the workbench and uploads out of the base site
// until the operator approves the separate DB, private bucket and Edge function.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const base=path.resolve(__dirname,'../../..'),out=path.resolve(process.argv[2]||'.');
if(out.startsWith(base)||fs.existsSync(out))throw Error('Choose a new directory outside the site');
const dest=(f)=>path.join(out,f),read=f=>fs.readFileSync(f,'utf8');
const ui=path.join(__dirname,'ui');
fs.mkdirSync(dest('assistant'),{recursive:true});
for(const f of fs.readdirSync(ui))fs.copyFileSync(path.join(ui,f),dest('assistant/'+f));
const mode=process.argv[3];
if(mode==='--demo'){
 // Pure front-end smoke test, no auth client, HTTP API, production asset or real task.
 fs.writeFileSync(dest('assistant/index.html'),read(dest('assistant/index.html'))
   .replace('<html ','<html data-demo ').replace('src="./client.js"','src="./simulation.js"')
   .replace('  <script defer src="./bridge.js"></script>','')
   .replace('href="../"','href="./"').replace('← 返回首页','重置演练')
   .replace('<head>',`<head><meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'none'; img-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'">`));
 fs.copyFileSync(path.join(__dirname,'simulation.js'),dest('assistant/simulation.js'));
 fs.unlinkSync(dest('assistant/bridge.js'));
 process.exit(0);
}
if(mode!=='--candidate')throw Error('Select --demo or --candidate');
const stage=dest('pages');
cp.execFileSync(process.execPath,[path.join(base,'integration/alpha-0.5.2/build.cjs'),stage],{cwd:base});
const target=f=>path.join(stage,f);
fs.cpSync(dest('assistant'),target('assistant'),{recursive:true});
fs.rmSync(dest('assistant'),{recursive:true});
const esbuild=require('../../alpha-0.2c/node_modules/esbuild');
const src=read(path.join(base,'script-core.js'));
const api=src.match(/const SUPABASE_URL = "(https:\/\/[a-z0-9]+\.supabase\.co)"/)?.[1];
const pub=src.match(/const SUPABASE_KEY = "(sb_publishable_[a-zA-Z0-9_-]+)"/)?.[1];
if(!api||!pub)throw Error('Missing existing client config');
esbuild.buildSync({entryPoints:[path.join(__dirname,'client.js')],nodePaths:[path.join(base,'integration/alpha-0.2c/node_modules')],
 bundle:true,minify:true,format:'iife',supported:{'template-literal':false},
 define:{JNX_LOCAL_API:JSON.stringify(api),JNX_LOCAL_PUBLISHABLE_KEY:JSON.stringify(pub)},outfile:target('assistant/client.js')});
fs.copyFileSync(path.join(__dirname,'member.js'),target('pgn/photos.js'));
for(const f of ['drive-batch.js','drive-batch.css'])fs.copyFileSync(path.join(__dirname,'..',f),target('pgn/'+f));
if(!read(target('pgn/index.html')).includes('../assistant/client.js'))fs.writeFileSync(target('pgn/index.html'),read(target('pgn/index.html')).replace('</head>',
 '<link rel="stylesheet" href="./drive-batch.css"><script defer src="../assistant/client.js"></script></head>'));
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(target(f))).digest('hex');
for(const entry of ['pgn/index.html','assistant/index.html']){
 const page=read(target(entry)).replace(/((?:src|href)=")([^"?:]+\.(?:css|js))(?:\?v=\w+)?"/g,(_,a,f)=>a+f+'?v='+hash(path.join(path.dirname(entry),f)).slice(0,12)+'"');
 fs.writeFileSync(target(entry),page);
}
const files=fs.readdirSync(stage,{recursive:true}).filter(f=>fs.statSync(target(f)).isFile());
if(files.some(f=>/simulation|test\.cjs|groups\.json|\.sql$|^integration\/|transport\.js/.test(f)))throw Error('Unexpected demo or operator file');
fs.writeFileSync(stage+'.manifest.json',JSON.stringify({candidate:true,files:Object.fromEntries(files.map(f=>[f,hash(f)]))},null,2));
console.log('Private candidate built',files.length,'files. Not published.');
