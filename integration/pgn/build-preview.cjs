// For a private, static review surface or the loopback-only API test. No production clients.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),out=path.resolve(process.argv[2]||'.');
if(out.startsWith(root)||fs.existsSync(out))throw Error('Choose a new, empty directory outside the checkout.');
const api=process.argv[3]==='--api';
// An optional owner-only test destination. Never part of the site build or a role permission.
const inbox=!api&&process.env.PGN_PRIVATE_DROP||'';
if(inbox&&!/^https:\/\/drive\.google\.com\/drive\/folders\/[\w-]{10,180}$/.test(inbox))throw Error('Use a verified restricted test folder');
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
    .replace(/<script defer src="\.\.\/assistant\/client\.js[^"]*"><\/script>/g,'')
    .replace(/<link rel="stylesheet" href="\.\/drive-batch\.css[^"]*">/g,'')
    .replace('PROJECT GREAT NECK</span>','PROJECT GREAT NECK · 预演</span>')
    .replace('LONG ISLAND　 /　 NEW YORK','JNX　/　活动预演')
    .replace('</head>',name==='pgn/index.html'?`<link rel="stylesheet" href="./drive-batch.css"><meta name="pgn-trial-drop" content="${inbox}"></head>`:'</head>')
    .replace(/<script [^>]*src="[^"]*shared\/(?:mail|management)\.js[^>]*><\/script>/g,'')
    .replace('</head>',`<link rel="stylesheet" href="${name.includes('/')?'../':''}preview.css"></head>`));
}
for(const name of ['styles.css','module-themes.css','weather.js','workbench.js','modules.js','environment.js','routes.js','shared/journey.js','shared/nav.css','shared/navigation.js','shared/icons.js','events/street.css','inbox/center.css','points/parcel.svg','points/chest.svg']){
 put(name,site(name))
}
for(const name of fs.readdirSync(site('assets'),{recursive:true}))if(/\.(webp|svg|woff2)$/.test(name))put('assets/'+name,site('assets/'+name));
for(const name of ['style.css','app.js','atlas.js','atlas.geojson.gz','photos.css','area.json','sources.html']){
 put('pgn/'+name,site('pgn/'+name));
}
put('shared/platform.js',path.join(__dirname,'preview-platform.js'),s=>s+'\n'+fs.readFileSync(site('shared/journey.js'),'utf8'));
put('pgn/photos.js',path.join(__dirname,'photo-flow.js'));
for(const f of ['drive-batch.js','drive-batch.css'])put('pgn/'+f,path.join(__dirname,f));
put('events/street.js',site('events/street.js'),s=>s+`
{const a=document.createElement('a');
a.href=Jnx.journey.link('pgn/?show=batch');a.textContent='Drive 分组登记';
document.querySelector('.week-links').append(a);
document.querySelector('#event-note').textContent='街景为主，欢迎选拍店面细节。拍摄室内需先取得授权。登记演练仅在本页进行。';}
`);
put('pgn/transport.js',path.join(__dirname,api?'http.js':'local-demo.js'),s=>api?s:s+'\nexport const local=true;\n');
fs.writeFileSync(path.join(out,'preview.css'),'.limited-preview{position:fixed;z-index:3000;bottom:17%;left:50%;transform:translateX(-50%);width:max-content;max-width:90vw;background:#0b1d30f5;padding:14px 18px;color:white;border-radius:15px;font-size:14px}');
