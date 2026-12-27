// Private catalog reader. No Drive API credentials, synchronization or image proxy.
import {Atlas} from './atlas.js';
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[<>&"']/g,k=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[k]));
const mobile=()=>matchMedia('(max-width:740px) and (min-height:520px)').matches;
let map,groups,active=null,photo=0,mode='all',shown=[],preview=false;
const record=$('#record'),directory=$('#directory');
const drive=id=>'https://drive.google.com/file/d/'+id;
const summary=g=>g.title.split('（')[0];
const four=n=>String(n).padStart(3,'0');
async function get(name){
 const r=await fetch(name,{cache:'no-store',credentials:'same-origin'});
 if(!r.ok)throw Error('unavailable');
 return r;
}
async function readAtlas(){
 const file=await (await get('atlas.geojson.gz')).blob();
 if(new Uint8Array(await file.slice(0,1).arrayBuffer())[0]!==31)return JSON.parse(await file.text());
 return new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).json();
}
function viewport(){
 const r=$('main').getBoundingClientRect();
 const x=mobile()?0:r.right+8;
 const w=map.W-x-(mobile()?0:56),y=mobile()?r.top:map.H;
 return {x:x+w/2,y:y/2+(mobile()?12:0),w,h:y};
}
function center(x,y,z){
 const box=viewport();
 map.z=z;
 map.x=x-(box.x-map.W/2)/z;map.y=y-(box.y-map.H/2)/z;map.schedule();
}
function all(){
 if(!shown.length)return;
 const xs=shown.map(g=>g.at[0]),ys=shown.map(g=>g.at[1]);
 const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y,v=viewport();
 center(x+w/2,y+h/2,Math.max(.24,Math.min(2.1,(v.w-78)/(w||1),(v.h-148)/(h||1))));
}
function markers(){
 const filled=[];
 for(const g of groups){
   g.node.hidden=true;
   g.node.setAttribute('aria-pressed',g===active);
 }
 for(const g of active?[active,...shown]:shown){
   const [x,y]=map.screen(g.at);
   if(x<0||x>map.W||y<0||y>map.H||filled.some(([a,b])=>Math.hypot(x-a,y-b)<34))continue;
   g.node.hidden=false;
   g.node.style.transform=`translate(${Math.round(x-16)}px,${Math.round(y-16)}px)`;
   filled.push([x,y]);
 }
}
const norm=s=>s.toLowerCase().replace(/[\s_]+/g,'');
function filter(){
 const q=norm($('#query').value);
 shown=groups.filter(g=>(mode==='all'||g.frontage)&&g.search.includes(q));
 $('#all').setAttribute('aria-pressed',mode==='all');$('#front').setAttribute('aria-pressed',mode==='shop');
 const n=shown.reduce((s,g)=>s+g.photos.length,0);
 $('#meta').textContent=`${shown.length} 组 · ${n} 张　/　${mode==='all'?'组号为街区示意，放大可看密集点位':'按索引文字筛选，含邻近街景'}`;
 $('#list').innerHTML=shown.map(g=>`<button class="entry" data-group="${g.n}"><b>${four(g.n)}</b><span>${esc(summary(g))}</span><small>${g.photos.length} 张 ›</small></button>`).join('')||'<p>没有匹配结果，试试街道英文名或原文件编号。</p>';
 for(const btn of $('#list').children)btn.onclick=()=>openGroup(groups.find(g=>g.n===+btn.dataset.group));
 markers();all();
}
function fold(state){
 document.body.classList.toggle('fold',state);$('#toggle').setAttribute('aria-expanded',!state);
 $('#toggle').textContent=state?'展开':'收起';
 if(state){$('#frame iframe')?.remove();preview=false}
 if(!state&&active)render();
}
function home(){
 active=null;preview=false;record.hidden=true;record.replaceChildren();directory.hidden=false;
 document.body.classList.remove('detail');fold(false);all();
}
function openGroup(g){
 if(!g)return;
 active=g;preview=false;
 const q=norm($('#query').value);
 photo=q?Math.max(0,g.photos.findIndex(p=>norm(p.caption).includes(q))):0;
 document.body.classList.add('detail');directory.hidden=true;record.hidden=false;fold(false);
 center(...g.at,Math.max(map.z,1.85));record.scrollTop=0;
}
function render(){
 const g=active,p=g.photos[photo],id=drive(p.file);
 record.innerHTML=`<div class="tools"><button id="back">‹ 返回列表</button><small>${four(g.n)} 组　·　${photo+1} / ${g.photos.length}</small></div>
  <h2>${esc(summary(g))}</h2><small>仅标示附近街区，具体站位与航向待核实。</small>
  <div id="frame">${preview?`<iframe title="Google Drive 照片预览" referrerpolicy="no-referrer" src="${id}/preview" allowfullscreen></iframe>`:'<button class="primary" id="peek">用 Drive 预览这张照片 ↗</button>'}</div>
  <div class="tools"><button id="prev" ${photo===0?'disabled':''}>‹ 上一张</button>
  <small>${photo+1} / ${g.photos.length}</small><button id="next" ${photo===g.photos.length-1?'disabled':''}>下一张 ›</button></div>
  <p id="shot">${esc(p.caption)}</p>
  <div class="links"><a class="primary" href="${id}/view" target="_blank" rel="noreferrer noopener">在 Drive 打开 ↗</a>
  <a href="https://drive.google.com/drive/folders/${g.folder}" target="_blank" rel="noreferrer noopener">整组相册 ↗</a></div>
  <small id="notice">${preview?'如预览空白或提示登录，请点「在 Drive 打开」。':'点击预览才会向 Google 请求照片。'}仅供内部参考，沿用 Drive 原权限。</small>`;
 $('#back').onclick=home;
 if(!preview)$('#peek').onclick=()=>{preview=true;render();$('#frame').scrollIntoView({block:'nearest'})};
 $('#prev').onclick=()=>{if(photo>0){photo--;render()}};
 $('#next').onclick=()=>{if(photo<g.photos.length-1){photo++;render()}};
}
async function init(){
 const [geo,area,album]=await Promise.all([readAtlas(),get('area.json').then(r=>r.json()),get('groups.json').then(r=>r.json())]);
 map=new Atlas($('#map'),geo,area);
 groups=album.groups;
 $('#stamp').textContent='PGN　/　'+album.date+'　·　'+album.edition;
 const safeId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{10,180}$/.test(s);
 for(const g of groups){
   if(!safeId(g.folder)||!Number.isSafeInteger(g.n)||!g.photos.length||g.photos.some(p=>!safeId(p.file)))throw Error('Invalid reference');
   g.search=norm([four(g.n),g.title,...g.photos.map(p=>p.caption)].join('|'));
   g.frontage=/店面|店铺|商铺|门面|商店|店外|立面|商场|餐厅|招牌|奶茶|标牌|店内/.test(g.search);
   const b=g.node=document.createElement('button');
   b.textContent=g.n;b.title=four(g.n)+' · '+summary(g);b.setAttribute('aria-label',b.title);
   b.onclick=()=>openGroup(g);
   $('#markers').append(b);
 }
 map.onchange=markers;
 $('#query').oninput=filter;
 $('#all').onclick=()=>{mode='all';filter()};
 $('#front').onclick=()=>{mode='shop';filter()};
 $('#reset').onclick=()=>{home();mode='all';$('#query').value='';filter()};
 $('#toggle').onclick=()=>{fold(!document.body.classList.contains('fold'));if(active)center(...active.at,map.z);else all()};
 $('#plus').onclick=()=>{const {x,y}=viewport();map.zoom(1.5,[x,y])};
 $('#minus').onclick=()=>{const {x,y}=viewport();map.zoom(1/1.5,[x,y])};
 addEventListener('resize',()=>{if(active)center(...active.at,map.z);else all()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&active)home()});
 filter();$('#loading').hidden=true;
 const n=Number(new URLSearchParams(location.search).get('group'));
 if(n)openGroup(groups.find(g=>g.n===n));
}
init().catch(()=>{$('#loading').textContent='无法展开私人索引。请确认使用本人的预览链接和新版浏览器。'});
