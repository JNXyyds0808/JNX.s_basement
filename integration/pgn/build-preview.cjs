// For a private, static review surface or the loopback-only API test. No production clients.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),out=path.resolve(process.argv[2]||'.');
if(out.startsWith(root)||fs.existsSync(out))throw Error('Choose a new, empty directory outside the checkout.');
const api=process.argv[3]==='--api';
function put(name,source,transform){
 const dest=path.join(out,name);
 fs.mkdirSync(path.dirname(dest),{recursive:true});
 if(transform)fs.writeFileSync(dest,transform(fs.readFileSync(source,'utf8')));
 else if(/\.(webp|woff2)$/.test(source))fs.symlinkSync(source,dest);
 else fs.copyFileSync(source,dest);
}
const site=n=>path.join(root,n);
for(const name of ['index.html','category.html','events/index.html','pgn/index.html']){
 put(name,site(name),s=>s.replace('<html ','<html data-pgn-test ')
    .replace(/ (?:https|wss):\/\/\w+\.supabase\.co/g,'')
    .replace('PROJECT GREAT NECK</span>','PROJECT GREAT NECK · 预演</span>')
    .replace('LONG ISLAND　 /　 NEW YORK','JNX　/　活动预演')
    .replace(/<script [^>]*src="[^"]*shared\/(?:mail|management)\.js[^>]*><\/script>/g,'')
    .replace('</head>',`<link rel="stylesheet" href="${name.includes('/')?'../':''}preview.css"></head>`));
}
for(const name of ['styles.css','module-themes.css','weather.js','workbench.js','modules.js','environment.js','routes.js','shared/journey.js','shared/nav.css','shared/navigation.js','shared/icons.js','events/street.js','events/street.css','inbox/center.css','points/parcel.svg','points/chest.svg']){
 put(name,site(name))
}
for(const name of fs.readdirSync(site('assets'),{recursive:true}))if(/\.(webp|svg|woff2)$/.test(name))put('assets/'+name,site('assets/'+name));
for(const name of ['style.css','app.js','atlas.js','atlas.geojson.gz','photos.css','area.json','sources.html']){
 put('pgn/'+name,site('pgn/'+name));
}
put('shared/platform.js',path.join(__dirname,'preview-platform.js'),s=>s+'\n'+fs.readFileSync(site('shared/journey.js'),'utf8'));
put('pgn/photos.js',path.join(__dirname,'photo-flow.js'));
put('pgn/transport.js',path.join(__dirname,api?'http.js':'local-demo.js'),s=>api?s:s+'\nexport const local=true;\n');
fs.writeFileSync(path.join(out,'preview.css'),'.limited-preview{position:fixed;z-index:3000;bottom:17%;left:50%;transform:translateX(-50%);width:max-content;max-width:90vw;background:#0b1d30f5;padding:14px 18px;color:white;border-radius:15px;font-size:14px}');
