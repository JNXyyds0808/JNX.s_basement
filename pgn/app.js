import {Atlas,project,unproject,hues} from './atlas.js?v=057'
import {setup} from './photos.js?v=056'
const icons={search:'M20 20l-5-5 M17 10A7 7 0 1 1 3 10a7 7 0 1 1 14 0',list:'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1',user:'M16 7a4 4 0 1 0-8 0 4 4 0 1 0 8 0M4 21c0-10 16-10 16 0',down:'M5 9l7 7 7-7',up:'M5 15l7-7 7 7',layers:'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',more:'M4 6h16M4 12h16M4 18h16',fit:'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',train:'M5 5Q5 3 8 3h8q3 0 3 2v10q0 2-3 2H8q-3 0-3-2zM5 11h14M8 14h1M15 14h1M8 17l-3 4m11-4 3 4',link:'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2',plus:'M12 4v16M4 12h16',minus:'M4 12h16',close:'M5 5l14 14M5 19L19 5',camera:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0',arrow:'M6 18 18 6M6 6h12v12'}
const icon=k=>'<svg width="19" height="19" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>'
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a]))
const tag=f=>f.k==='b'?'建筑':f.k==='r'?'道路段':'地块'
const title=f=>f?((f.n&&f.addr?f.addr+' · '+f.n:f.n||f.addr)||(f.street?f.street+' · '+tag(f):tag(f)+' '+f.id.slice(2,7))):'位置未选'
const street=f=>f.k==='b'?f.addr?.replace(/^\d+\w*\s+/,'')||f.street||'未标街道':f.n||'未标街道'
const params=new URLSearchParams(location.search)
const via=params.get('via')
let available=false,sequence=0,lastState=''
const panel=$('#panel'),actions=$('#actions')
const phone=()=>innerWidth<=740||innerHeight<=540
let map,tool,toastTimer,viewType='',openKey=!phone(),picking=null,timeout
function toast(s){$('#toast').textContent=s;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,3600)}
async function readJSON(path){
 const r=await fetch(path,{cache:'no-store'})
 if(!r.ok)throw Error('资源暂不可用')
 return r.json()
}
async function readAtlas(){
 const r=await fetch('./atlas.geojson.gz')
 if(!r.ok)throw Error('无法获取地图底图')
 // Depending on Content-Encoding, the browser may have already decoded the response.
 const file=await r.blob(),bytes=new Uint8Array(await file.slice(0,2).arrayBuffer())
 if(bytes[0]!==31||bytes[1]!==139)return JSON.parse(await file.text())
 if(!window.DecompressionStream)throw Error('请使用支持 gzip 解压的新版浏览器打开地图')
 return new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).json()
}
function on(sel,fn){const e=$(sel);if(e)e.onclick=async ev=>{if(e.disabled)return;e.disabled=true;try{await fn(ev)}catch(error){toast(error.message)}finally{e.disabled=false}}}
document.querySelectorAll('[data-i]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.i)))
// Never serialize a photo editor view or pin. Only public map locations are shareable.
function publicView(){return map&&!picking&&['','detail','tools','needs'].includes(viewType)}
function publicURL(){
 const u=new URL(location.pathname,location.origin),[lon,lat]=map.loc
 for(const [k,v] of Object.entries({lon:lon.toFixed(7),lat:lat.toFixed(7),z:map.z.toFixed(5),id:map.selected}))if(v)u.searchParams.set(k,v)
 return u
}
function sync(){
 if(!publicView())return
 const here=publicURL()
 if(via)here.searchParams.set('via',via)
 if(here.href!==location.href)history.replaceState(null,'',here)
}
async function share(){
 if(!publicView())return
 const link=publicURL().href
 try{await navigator.clipboard.writeText(link);toast('位置链接已复制')}catch{prompt('复制位置链接',link)}
}
function box(t,label,html='',type='tool',back=close){
 viewType=type;$('#share').hidden=!publicView();panel.hidden=false;document.body.classList.add('panel')
 panel.innerHTML='<div class="title"><div><small>'+esc(label)+'</small><h2>'+esc(t)+'</h2></div><button id="dismiss" aria-label="关闭">'+icon('close')+'</button></div>'+html
 panel.scrollTop=0;on('#dismiss',back)
}
function close(){
 viewType='';$('#share').hidden=false;panel.hidden=true;panel.replaceChildren()
 document.body.classList.remove('panel')
 map.marked.clear();map.selected=null;map.schedule();sync()
}
function select(f,focus=true){
 if(!f||picking)return
 map.selected=f.id;map.marked.clear()
 if(focus)map.focus(f)
 map.schedule();details(f);sync()
}
function browseCoverage(step=0){
 const ids=[...map.photo]
 if(!available||!ids.length){toast(available?'目前还没有点亮的地点。':'请先重试同步地图进度。');return}
 const i=ids.indexOf(map.selected)
 const next=step&&i>=0?(i+step+ids.length)%ids.length:0
 map.filter='ref';map.overlaps=[];hideSearch();legend()
 select(map.byId.get(ids[next]))
}
function details(f){
 const p=map.photo.has(f.id),r=map.done.has(f.id),angle=map.need.get(f.id),link=map.streetView(f)
 const overlaps=(map.overlaps||[]).filter(q=>q.id!==f.id)
 const relevant=map.overlaps?.includes(f)&&overlaps.length
 const index=p?[...map.photo].indexOf(f.id):-1
 box(title(f),tag(f)+'　/　'+f.id,`
  ${p&&map.photo.size>1?`<div class="coverage-nav ${f.k==='r'?'road':''}"><button id="litPrev" aria-label="上一处有照片的地点">← 上一处</button><b>有照片　${index+1} / ${map.photo.size}</b><button id="litNext" aria-label="下一处有照片的地点">下一处 →</button></div>`:''}
  <div class="status"><b>参考照片</b><span class="state ${p?'lit':''} ${f.k==='r'?'road':''}">${!available?'暂不可用':p?'已核查 · 已点亮':'暂无'}</span></div>
  <div class="status"><b>三维复原</b><span class="state ${r?'positive':''}">${!available?'暂不可用':r?'已验收':'未完成'}</span></div>
  ${angle?'<p class="card"><b>待补拍</b>　'+esc(angle)+'</p>':''}
  <div class="info">${f.area?'轮廓约 '+f.area+' ㎡ · 立面与楼高待核实':f.k==='r'?'图上长度约 '+Math.round(f.len)+' 米 · 道路宽度为示意':'批准地块'}
  <br>${esc(f.src)}　·　${esc(f.v)}</div>
  ${relevant?'<div class="card"><small>轮廓重叠 · 可改选</small>'+overlaps.map(q=>'<button class="item" data-alt="'+q.id+'">'+esc(title(q))+'</button>').join('')+'</div>':''}
  <div class="btns">${link?'<a href="'+esc(link)+'" target="_blank" rel="noopener noreferrer" class="btn" id="street">附近街景 '+icon('arrow')+'</a>':''}<button class="ghost" id="copyId">复制编号</button><button class="ghost" id="copy">${icon('link')}位置</button></div>
  ${!link?'<p class="hint">附近无符合条件的公共道路点</p>':''}
  <div id="ops"></div>
  ${!available?'<p class="hint">进度同步失败，请稍后重试。</p>':''}
 `,'detail')
 on('#copy',share)
 on('#copyId',async()=>{
  try{await navigator.clipboard.writeText(f.id);toast('已复制编号 '+f.id)}catch{prompt('复制地点编号',f.id)}
 })
 on('#litPrev',()=>browseCoverage(-1));on('#litNext',()=>browseCoverage(1))
 panel.querySelectorAll('[data-alt]').forEach(e=>e.onclick=()=>select(map.byId.get(e.dataset.alt)))
 tool?.detail?.(f)
}
function legend(){
 $('#legend').classList.toggle('closed',!openKey);$('#key').hidden=!openKey;$('#collapseIcon').innerHTML=icon(openKey?'down':'up')
 $('#legendTitle').textContent=!available?'进度暂不可用':openKey?'复原进度':map.filter==='all'?'图例与筛选':map.filter==='ref'?'仅看有照片':'筛选中'
 $('#litJump').hidden=openKey||!available||!map.photo.size
 $('#litJump').textContent='有照片 · '+map.photo.size+' 处　↗'
 if($('#menuCoverage'))$('#menuCoverage').textContent=coverageLabel()
 const objects=[...map.byId.values()],count=objects.filter(f=>f.k==='b').length,roads=objects.filter(f=>f.k==='r').length
 $('.totals').innerHTML=[[count,'建筑'],[roads,'路段'],...(map.byId.size>count+roads?[[map.byId.size-count-roads,'地块']]:[]),[available?map.photo.size:'—','有照片'],[available?map.done.size:'—','已复原']].map(([n,k])=>'<div><strong>'+n.toLocaleString('en-US')+'</strong><small>'+k+'</small></div>').join('')
 $('#filters').innerHTML=[['all','全部'],['missing','缺图'],['ref','有照片'],['3d','已复原']].map(([s,k])=>'<button data-filter="'+s+'" class="'+(s===map.filter?'active':'')+'">'+k+'</button>').join('')
 $('#filters').querySelectorAll('button').forEach(e=>{
  e.disabled=!available;e.setAttribute('aria-pressed',e.classList.contains('active'))
  e.onclick=()=>{
   if(e.dataset.filter==='ref')return browseCoverage()
   map.filter=e.dataset.filter;legend();map.schedule()
   if(map.filter!=='all')toast([...map.byId.values()].filter(f=>map.match(f)).length+' 个符合条件的对象')
  }
 })
 const {road:{colors:road},building:{colors:building}}=map.palette
 $('.keys').innerHTML=[['缺图',building[0],building[2]],['道路有图',road[1],road[3]],['建筑有图',building[1],building[3]]]
  .map(([label,base,bright])=>[base,bright].map((color,i)=>'<span><i class="swatch" style="--sw:'+color+'"></i>'+label+' · '+(i?'已复原':'未复原')+'</span>').join('')).join('')
}
async function refresh(){
 const ticket=++sequence
 let timer
 try{
  const expired=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('同步超时')),10000)})
  const s=await Promise.race([tool?.state?tool.state():readJSON('./state.json'),expired])
  if(ticket!==sequence)return false
  const valid=id=>map.byId.has(id)
  if(![s.photos,s.restored,s.needs].every(Array.isArray)||
     !s.photos.every(valid)||!s.restored.every(valid)||
     !s.needs.every(x=>valid(x.target)&&typeof x.angle==='string'))throw Error('地图版本不一致')
  const snapshot=JSON.stringify(s)
  if(available&&lastState===snapshot)return true
  map.setState(s);lastState=snapshot;available=true
  if(map.filter==='ref'&&!map.photo.size)map.filter='all'
 }catch{
  if(ticket!==sequence)return false
  available=false
  map.setState({photos:[],restored:[],needs:[]});map.filter='all'
 }finally{clearTimeout(timer)}
 $('#notice').hidden=available
 $('#notice').textContent='进度暂不可用 · 重试'
 legend()
 if(!picking&&viewType==='detail'&&map.selected)details(map.byId.get(map.selected))
 if(!picking&&viewType==='needs')needs()
 return available
}
function needs(){
 const list=[...map.need.keys()].map(i=>map.byId.get(i)).filter(Boolean).sort((a,b)=>street(a).localeCompare(street(b)))
 let h='',name=''
 for(const f of list){
  if(street(f)!==name){name=street(f);h+='<h3>'+esc(name)+'</h3>'}
  h+='<button class="item" data-id="'+f.id+'"><span>'+esc(title(f))+'<br><small>'+esc(map.need.get(f.id))+'</small></span>↗</button>'
 }
 box('补拍清单',available?list.length+' 个地点 · 按街道分组':'进度暂不可用',h||'<p class="info">'+(available?'目前没有已标记的补拍需求。':'暂时无法读取补拍清单，请稍后重试。')+'</p>','needs')
 panel.querySelectorAll('[data-id]').forEach(e=>e.onclick=()=>select(map.byId.get(e.dataset.id)))
}
function pick({message,point,heading,ids,polygon=false,done,cancel}){
 if(picking)return
 const before=[map.x,map.y,map.z,map.filter,map.selected]
 picking={point,polygon};panel.hidden=true
 document.body.classList.remove('panel');document.body.classList.add('picking')
 const bar=$('#picking');bar.hidden=false
 map.selected=null;map.filter='all';legend();map.drawMode=polygon;map.pin=null;map.heading=heading
 if(Array.isArray(point)){map.pin=project(point);map.loc=point;map.z=Math.max(1.8,map.z)}
 map.marked=new Set((ids||[]).filter(id=>map.byId.has(id)))
 bar.innerHTML='<div class="row"><div><b>'+esc(message)+'</b><div class="hint" id="chosen"></div></div><button id="cancelPick">取消</button><button id="confirmPick" class="primary">确定</button></div>'
 function hint(){
  const q=map.pin&&unproject(map.pin)
  $('#chosen').textContent=point?(q?q.map(v=>v.toFixed(6)).join(' , '):'点按地图，标记拍照时站的位置'):'已选 '+map.marked.size+' 个'+(polygon?' · 按中心点圈选':'')
  $('#confirmPick').disabled=point?!q:map.marked.size===0
 }
 function finish(ok){
  if(ok&&point&&!map.pin)return
  const ret=point?(map.pin&&unproject(map.pin)):[...map.marked]
  bar.hidden=true;bar.replaceChildren()
  map.pin=null;map.heading=null;map.marked.clear();map.oncircle=null;map.drawMode=false;map.lasso=null
  document.body.classList.remove('picking')
  ;[map.x,map.y,map.z,map.filter,map.selected]=before
  picking=null;legend();map.schedule()
  if(ok)return done(ret)
  return cancel?cancel():close()
 }
 on('#cancelPick',()=>finish(false));on('#confirmPick',()=>finish(true))
 map.oncircle=found=>{if(found.length>250){toast('超过 250 个对象，请缩小圈选范围');return}map.marked=new Set(found.map(o=>o.id));hint()}
 picking.hint=hint;hint();map.schedule()
}
function search(){
 const q=$('#query').value.toLowerCase().trim(),u=$('#results')
 const named=[...map.poi,...map.byId.values()]
 const res=q?named.filter(f=>[f.addr,f.id,f.n,f.alias].some(t=>t?.toLowerCase().includes(q))):map.poi.filter(f=>['Great Neck','Steppingstone Park','Allenwood Park','Kings Point Park','Village Green Park'].includes(f.n)).reverse()
 const a=res.slice(0,70)
 u.innerHTML=a.map((f,i)=>'<button data-n="'+i+'"><span>'+esc(title(f))+'</span><small>'+esc(f.id||'地标')+'</small></button>').join('')||'<p>无匹配地点</p>'
 u.querySelectorAll('button').forEach(btn=>btn.onclick=()=>{
  const f=a[btn.dataset.n];hideSearch();close();map.filter='all';legend()
  if(f.id)select(f);else{map.x=f.center[0];map.y=f.center[1];map.z=f.kind==='station'?2.8:1.45;map.schedule()}
 })
}
function hideSearch(){$('#search').classList.remove('show');$('#query').blur();$('#results').replaceChildren()}
function coverageLabel(){return '有照片 · '+(available?map.photo.size+' 处':'暂不可用')+'　↗'}
const paletteKey='jnx.pgn.colors.v1'
function applyPalette(value){
 map.setPalette(value)
 for(const [key,color] of Object.entries(map.palette)){
  document.documentElement.style.setProperty('--'+key+'-paper',color.paper)
  document.documentElement.style.setProperty('--'+key+'-edge',color.edge)
 }
}
function palettePanel(){
 const groups=[['building','建筑'],['road','道路']]
 box('点亮颜色','地图工具',groups.map(([key,name])=>`<fieldset class="hues"><legend>${name}</legend><div>${
  Object.entries(hues).map(([hue,c])=>`<button data-layer="${key}" data-hue="${hue}" style="--sw:${c.base};--edge:${c.edge};--tint:${c.paper}"><i class="swatch"></i>${c.label}色</button>`).join('')
 }</div></fieldset>`).join('')+'<div class="row hue-footer"><span class="hint" role="status" id="colorNote">仅保存在本浏览器</span><button id="colorReset">恢复默认</button></div>','tools')
 const buttons=panel.querySelectorAll('[data-hue]')
 const current=()=>Object.fromEntries(groups.map(([key])=>[key,map.palette[key].hue]))
 const syncControls=()=>buttons.forEach(b=>b.setAttribute('aria-pressed',map.palette[b.dataset.layer].hue===b.dataset.hue))
 function change(value){
  applyPalette(value);syncControls();legend()
  try{localStorage.setItem(paletteKey,JSON.stringify(current()));$('#colorNote').textContent='已保存在本浏览器'}
  catch{$('#colorNote').textContent='无法保存，仅本页生效'}
 }
 buttons.forEach(b=>b.onclick=()=>change({...current(),[b.dataset.layer]:b.dataset.hue}))
 on('#colorReset',()=>change(null))
 syncControls()
}
function menu(){
 box('地图工具','Project Great Neck','<button class="item" id="menuNeeds">补拍清单</button><button class="item" id="menuKey">图例与筛选</button><button class="item" id="menuLink">复制位置链接</button><div id="userMenu"></div><a class="item" href="./sources.html" target="_blank" rel="noopener">数据与许可 ↗</a>','tools')
 $('#menuNeeds').insertAdjacentHTML('beforebegin','<button class="item" id="menuCoverage">'+coverageLabel()+'</button>')
 on('#menuCoverage',()=>browseCoverage())
 $('#menuKey').insertAdjacentHTML('afterend','<button class="item" id="menuColors">点亮颜色</button>')
 on('#menuColors',palettePanel)
 on('#menuNeeds',needs);on('#menuKey',()=>{close();openKey=true;legend()});on('#menuLink',share);tool?.menu?.()
}
async function init(){
 const [geo,area]=await Promise.all([readAtlas(),readJSON('./area.json')])
 map=new Atlas($('#map'),geo,area)
 let saved
 try{saved=JSON.parse(localStorage.getItem(paletteKey))}catch{}
 applyPalette(saved)
 $('.keys').insertAdjacentHTML('afterend','<button class="full" id="legendColors">点亮颜色</button>')
 on('#legendColors',palettePanel)
 $('#legend').insertAdjacentHTML('afterbegin','<button class="full" id="litJump" hidden></button>')
 on('#litJump',()=>browseCoverage())
 const start=params.get('id')
 const [x0,y0,x1,y1]=area.window
 const lon=Number(params.get('lon')),lat=Number(params.get('lat')),z=Number(params.get('z'))
 const viewport=[lon,lat,z].every(Number.isFinite)&&lon>=x0&&lon<=x1&&lat>=y0&&lat<=y1&&z>0
 if(viewport){map.loc=[lon,lat];map.z=Math.min(18,Math.max(map.min,z))}
 map.onchange=()=>{clearTimeout(timeout);timeout=setTimeout(sync,100);picking?.hint()}
 map.ontap=(f,w)=>{
  if(picking){
   if(picking.point)map.pin=w
   else if(f&&!picking.polygon){if(map.marked.has(f.id))map.marked.delete(f.id);else map.marked.add(f.id)}
   picking.hint();return
  }
  hideSearch()
  if(viewType&&viewType!=='detail')return
  if(f){
    const [sx,sy]=map.screen(w)
    if(innerHeight>540&&innerWidth<=740&&sy>innerHeight*.4)map.y+=(sy-innerHeight*.32)/map.z
    if((innerWidth>740||innerHeight<=540)&&sx<398)map.x-=(Math.min(470,innerWidth*.75)-sx)/map.z
    select(f,false)
   }else close()
 }
 on('#home',()=>{if(!picking){close();map.station()}});on('#station',()=>$('#home').click())
 on('#fit',()=>{close();map.fit()});on('#share',share);on('#plus',()=>map.zoom(1.52));on('#minus',()=>map.zoom(1/1.52))
 on('#collapse',()=>{openKey=!openKey;legend()});on('#more',menu);on('#needs',needs)
 on('#searchToggle',()=>{$('#search').classList.add('show');$('#query').focus()});on('#searchClose',hideSearch)
 $('#query').oninput=search;$('#query').onfocus=search
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(picking)$('#cancelPick').click();else{hideSearch();if($('#dismiss'))$('#dismiss').click()}}
  if(e.target.matches('input,textarea,select'))return
  if(e.key==='+'||e.key==='=')map.zoom(1.45);if(e.key==='-')map.zoom(1/1.45)
 })
 on('#notice',()=>refresh())
 try{
  tool=await setup({map,refresh,readJSON,pick,box,close,select,panel,actions,$,esc,toast,title,tag,street,icon,on,unproject,project})
 }catch{
  // If authentication fails, never invent zero coverage from another database.
  tool={state:()=>Promise.reject(Error('暂时无法连接项目服务'))}
  actions.textContent='投稿服务暂不可用，请刷新重试'
 }
 await refresh()
 if(map.byId.has(start))select(map.byId.get(start),!viewport)
 else if(start)toast('此地点编号已失效，请重新选择')
 map.schedule();sync();$('#loading').hidden=true
 await tool?.initial?.()
 // Returning from an iOS file picker must not replace its input. The offline
 // walkthrough refreshes explicitly after mutations and has no remote writers.
 const update=()=>{if(!tool?.manualRefresh&&!document.hidden&&publicView())refresh()}
 addEventListener('pageshow',e=>{if(e.persisted)update()})
 document.addEventListener('visibilitychange',update)
 setInterval(update,30000)
}
init().catch(()=>{
 const loading=$('#loading')
 if(loading.hidden){toast('暂时无法打开此功能');return}
 loading.innerHTML='<p>地图加载失败，请检查网络和浏览器版本。</p><button id="retry" class="ghost full">重新加载</button>'
 on('#retry',()=>location.reload())
})
