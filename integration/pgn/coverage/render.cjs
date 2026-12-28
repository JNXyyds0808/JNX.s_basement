const fs=require('node:fs'),path=require('node:path'),{gunzipSync}=require('node:zlib');
const features=JSON.parse(gunzipSync(fs.readFileSync(path.join(__dirname,'../../../pgn/atlas.geojson.gz')))).features;
const IDs=kind=>features.filter(f=>f.properties.k===kind).map(f=>f.properties.id).sort();
const buildings=IDs('b'),roads=IDs('r');
function packed(prefix,ids,n){
 if(ids.length!==n||new Set(ids).size!==n||!ids.every(k=>k.startsWith(prefix+'-')&&/^[BR]-[A-F0-9]{10}$/.test(k)))throw Error('Review atlas version');
 return ids.map(x=>x.slice(2)).join(',');
}
function render(){
 return fs.readFileSync(path.join(__dirname,'install.sql'),'utf8')
  .replace('__BUILDINGS__',packed('B',buildings,11115)).replace('__ROADS__',packed('R',roads,2692));
}
module.exports={render,buildings,roads};
if(require.main===module)process.stdout.write(render());
