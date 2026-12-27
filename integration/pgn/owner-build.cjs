// Optional owner-only review. No catalog or Drive IDs are tracked in this repository.
// Never run under the main site, link into a public preview or include in a Pages build.
const fs=require('node:fs'),path=require('node:path');
const root=fs.realpathSync(path.join(__dirname,'../..'));
const [flag,source,target]=process.argv.slice(2);
if(flag!=='--owner-only'||!source||!target)throw Error('Provide --owner-only, a private validated JSON catalog and a new private folder');
const out=path.join(fs.realpathSync(path.dirname(path.resolve(target))),path.basename(target));
if([out,fs.realpathSync(source)].some(p=>p.startsWith(root))||fs.existsSync(out))throw Error('Private paths must be outside the repository');
const data=JSON.parse(fs.readFileSync(source,'utf8'));
const unique=new Set(),numbers=new Set(),id=v=>typeof v==='string'&&/^[\w-]{10,180}$/.test(v);
const check=x=>{if(!x)throw Error('Invalid or duplicate catalog entry')};
check(Array.isArray(data.groups)&&data.groups.length&&typeof data.date==='string'&&typeof data.edition==='string');
const groups=data.groups.map(g=>{
 check(Number.isSafeInteger(g.n)&&g.n>0&&!numbers.has(g.n)&&id(g.folder)&&typeof g.title==='string'&&g.photos.length);
 numbers.add(g.n);
 check(Array.isArray(g.at)&&g.at.length===2&&g.at.every(Number.isFinite));
 const photos=g.photos.map(p=>{
   check(id(p.file)&&!unique.has(p.file)&&typeof p.caption==='string'&&!/私人标记|地图定位|内部地图/.test(p.caption));
   unique.add(p.file);return {file:p.file,caption:p.caption};
 });
 return {n:g.n,title:g.title,at:g.at,folder:g.folder,photos};
});
fs.mkdirSync(out,{mode:0o700});
for(const file of ['owner.html','owner.js','owner.css'])fs.copyFileSync(path.join(__dirname,file),path.join(out,file==='owner.html'?'index.html':file));
for(const file of ['atlas.js','area.json','sources.html','atlas.geojson.gz']){
 const from=path.join(root,'pgn',file),to=path.join(out,file);
 if(file.endsWith('.gz'))fs.symlinkSync(from,to);else fs.copyFileSync(from,to);
}
fs.writeFileSync(path.join(out,'groups.json'),JSON.stringify({date:data.date,edition:data.edition,groups}),{mode:0o600});
console.log('Owner-only metadata',groups.length,'groups,',unique.size,'references');
