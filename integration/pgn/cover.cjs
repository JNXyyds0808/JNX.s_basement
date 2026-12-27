// Project Great Neck station district, schematic heights. Derived from the linked ODbL atlas.
const fs = require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const root=path.resolve(__dirname,'../..');
const {features}=JSON.parse(zlib.gunzipSync(fs.readFileSync(root+'/pgn/atlas.geojson.gz')));
const pos=([lo,la])=>{
 const x=(lo+73.72626)*84400, y=(40.78744-la)*111050;
 return [Math.round(539+x*1.85+y*.9),Math.round(211+y*1.25-x*.66)];
};
const pathOf=(p,closed=false)=>'M'+p.map(x=>x.join(',')).join(' ')+(closed?'Z':'');
const streets=[],blocks=[],parks=[];
for(const {geometry:g,properties:{k,public:open}} of features){
 const area=g.type==='Polygon';
 if(!area&&g.type!=='LineString')continue;
 const pts=(area?g.coordinates[0]:g.coordinates).map(pos);
 if(!pts.some(([x,y])=>x>=-60&&y>=-50&&x<=980&&y<=420))continue;
 if(k==='b')blocks.push(pts);
 if(k==='park')parks.push(pathOf(pts,true));
 if(k==='r'||k==='rail')streets.push({d:pathOf(pts),open:open||k==='rail',rail:k==='rail'});
}
const buildings=blocks.sort((a,b)=>a[0][1]-b[0][1]).map(pts=>{
 const [x,y]=pts[0],h=5+Math.abs(x+y)%19;
 const roof=pts.map(([a,b])=>[a,b-h]);
 const warm=Math.abs(x*3+y)%11===2;
 return `<path fill="#0f2734" d="${pathOf(pts,true)}"/><path fill="${warm?'#78554a':'#1c3b4a'}" d="${pts.slice(1).map((p,i)=>pathOf([pts[i],p,roof[i+1],roof[i]],true)).join('')}"/><path fill="${warm?'#af8861':h>16?'#3f6e76':'#2c515f'}" stroke="${warm?'#ffe1a9':'#74a7a6'}" d="${pathOf(roof,true)}"/>`
}).join('');
const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 920 360">
<title>Great Neck · 车站街区示意，建筑高度为装饰效果</title>
<desc>© OpenStreetMap contributors, NYS and Microsoft. ODbL. See ../pgn/sources.html</desc>
<defs>
<radialGradient id="sky"><stop stop-color="#487475"/><stop offset="1" stop-color="#183040"/></radialGradient>
<radialGradient id="halo"><stop stop-color="#ffd58b" stop-opacity=".44"/><stop offset="1" stop-color="#ffa453" stop-opacity="0"/></radialGradient>
<linearGradient id="edge"><stop stop-color="#122134"/><stop offset=".57" stop-color="#162438" stop-opacity="0"/><stop offset="1" stop-color="#0a1928" stop-opacity=".4"/></linearGradient>
<linearGradient id="marker" x2=".4" y2="1"><stop stop-color="#fff0c1"/><stop offset=".56" stop-color="#ffd18b"/><stop offset="1" stop-color="#ff935c"/></linearGradient>
<path id="main" d="${streets.filter(s=>s.open&&!s.rail).map(s=>s.d).join('')}"/>
</defs>
<rect width="920" height="360" fill="url(#sky)"/>
<path fill="#366556" d="${parks.join('')}"/>
<g fill="none" stroke-linejoin="round">
<path stroke="#729699" stroke-width="4" d="${streets.map(s=>s.d).join('')}"/>
<use href="#main" stroke="#9fb8aa" stroke-width="14"/><use href="#main" stroke="#375860" stroke-width="12"/><use href="#main" stroke="#d8d0aa" stroke-width="1.4" stroke-dasharray="8 5"/>
<path stroke="#ffce92" stroke-width="4" d="${streets.filter(s=>s.rail).map(s=>s.d).join('')}"/>
</g>
<g stroke="#0d2638" stroke-width=".8" stroke-linejoin="round">${buildings}</g>
<rect width="920" height="360" fill="url(#edge)"/>
<circle cx="540" cy="211" r="147" fill="url(#halo)"/>
<g transform="translate(540 211)">
<g stroke="#ffdb9c" fill="none"><ellipse rx="66" ry="32" opacity=".8" stroke-dasharray="6 4"/><ellipse rx="38" ry="19" stroke-width="2"/><ellipse rx="11" ry="6" fill="#ffd58b"/></g>
<path d="M0 -7C-7 -22 -42 -55 -42 -80A42 42 0 1 1 42 -80C42 -55 7 -22 0 -7Z" fill="url(#marker)" stroke="#fff0cb" stroke-width="2"/>
<circle cy="-80" r="21" fill="#193545"/><path d="M0 -98L4 -84L17 -80L4 -76L0 -62L-4 -76L-17 -80L-4 -84Z" fill="#ffdf9b"/>
</g></svg>`;
fs.writeFileSync(root+'/assets/great-neck.svg',svg);
