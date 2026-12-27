// Isolated campaign walkthrough. A separate adapter is selected at build time.
import {request,preview,configure,local} from './transport.js';
import {makeBatches} from './drive-batch.js';
const word={pending:'待核查',approved:'已通过',rejected:'已退回',retake:'需补拍',withdrawn:'已撤稿'};
const date=s=>new Date(s).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
function driveId(link){
 if(!link.trim())return '';
 try{
  const url=new URL(link.trim());
  const id=url.pathname.match(/^\/file\/d\/([a-zA-Z0-9_-]{10,180})(?:\/(?:view|preview))?\/?$/)?.[1]||
     (url.pathname==='/open'&&url.searchParams.get('id'));
  if(url.origin==='https://drive.google.com'&&!url.username&&!url.password&&id&&/^[\w-]{10,180}$/.test(id))return id;
 }catch{}
 throw Error('请粘贴 Google Drive 中单张照片的链接，或留空');
}
export async function setup({map,refresh,pick,box,close,select,panel,actions,$,esc,toast,title,icon,on}){
 const start=new URL(location.href).searchParams.get('show');
 const localViews=new Map();
 if(local&&start==='example')localViews.set('B-3BB83D6C7D','../assets/great-neck.svg');
 let session,files=[],busy=false,rights=false,current=0,stamp=0,startingTarget;
 const urls=new Set();
 const reviewing=()=>session?.role==='reviewer';
 const label=id=>title(map.byId.get(id))||id;
 const batches=makeBatches({map,pick,page,select,panel,$,esc,toast,on,label,sessionName:()=>session.name});
 const entry=()=>reviewing()?'核查队列':'上传记录';
 const note=local?'本页模拟，刷新后清空。只用测试图片，不发放正式积分。':'私有测试，使用合成账号和非敏感样本。积分不会进入主站。';
 const reset=()=>{for(const d of files)URL.revokeObjectURL(d.src);files=[];current=0;rights=false};
 function cleanup(){
  ++stamp;
  for(const url of urls)URL.revokeObjectURL(url);
  urls.clear();
 }
 async function loadPhoto(img,id){
  const n=stamp;
  try{
   const blob=await preview(id);
   if(!img.isConnected||n!==stamp)return;
   const url=URL.createObjectURL(blob);urls.add(url);img.src=url;
   img.onerror=()=>{img.alt='图片解码失败'};
  }catch{if(img.isConnected)img.alt='核查图暂时不可用'}
 }
 function photos(root){
   for(const img of root.querySelectorAll('[data-photo]'))loadPhoto(img,img.dataset.photo);
 }
 function actionbar(){
  actions.innerHTML=`<button class="primary" id="post">${icon('camera')}${reviewing()?'核查照片':files.length?'继续投稿':'Drive 登记'}</button>
   <button id="log">${reviewing()?'切回成员':'上传记录'}</button>${reviewing()?'':'<button id="as-reviewer">模拟审核</button>'}`;
  on('#post',()=>reviewing()?records():files.length?form():batches.form());
  on('#log',()=>reviewing()?switchRole():records());
  on('#as-reviewer',switchRole);
 }
 async function switchRole(){
  if(busy)return;
  if(files.some(d=>!d.saved)&&!confirm('切换身份会清空未提交的草稿，确定切换？'))return;
  session=await request('role',{body:{role:reviewing()?'member':'reviewer'}});
  reset();cleanup();actionbar();await records();
 }
 function page(t,sub,html,back=close){
   cleanup();box(t,sub,html,'photos',()=>{if(!busy){cleanup();actionbar();back()}});
 }
 function thumb(x,large=false){
  return x.status==='withdrawn'?'<span class="removed">已撤稿</span>':
    `<img class="${large?'check-img':'proof-img'}" alt="街景核查图" data-photo="${esc(x.id)}">`;
 }
 function targetList(ids){
  return ids.map(i=>`<button class="item" data-spot="${esc(i)}"><span>${esc(label(i))}</span>↗</button>`).join('');
 }
 function bindTargets(){
  panel.querySelectorAll('[data-spot]').forEach(btn=>btn.onclick=()=>select(map.byId.get(btn.dataset.spot)));
 }
 function enlarge(img){
   if(!img?.src)return;
   const d=document.createElement('dialog');d.className='magnify';
   d.append(img.cloneNode());const btn=document.createElement('button');btn.textContent='关闭';btn.onclick=()=>d.close();d.append(btn);
   d.onclose=()=>d.remove();document.body.append(d);d.showModal();
 }
 // Device-only study. Never affects the review queue, coverage or rewards.
 function tryHere(ops,f){
   const view=localViews.get(f.id);
   const sample=typeof view==='string';
   const src=view&&!sample?URL.createObjectURL(view):view;
   if(view&&!sample)urls.add(src);
   if(src&&innerWidth<=740&&innerHeight>540){
     const [,y]=map.screen(f.center);
     if(y>innerHeight*.21&&y<innerHeight*.5){
       map.y+=(y-innerHeight*.19)/map.z;
       map.schedule();
     }
   }
   ops.insertAdjacentHTML('beforeend',`<div class="fine">
     ${src?`<button id="try-zoom" class="full" style="padding:0"><img class="hero" alt="${sample?'车站插图':'本机试放照片'}" src="${esc(src)}"></button>`:''}
     <div class="btns"><button id="try-pick" class="ghost">${view?'换成自己的照片':'本机试放照片'}</button>
     ${src?'<button id="try-clear" class="ghost">移除</button>':''}</div>
     <input type="file" id="try-file" hidden accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif">
     ${sample?'示意插图，非实拍。':''}可从「文件」选择 Drive 照片。仅在本页预览，不投稿，刷新后清空。</div>`);
   on('#try-zoom',()=>enlarge($('#try-zoom img')));
   on('#try-clear',()=>{localViews.delete(f.id);select(f,false)});
   const fileInput=$('#try-file');
   on('#try-pick',()=>fileInput.click());
   fileInput.onchange=async()=>{
     const file=fileInput.files[0];if(!file)return;
     fileInput.value='';
     if(!view&&localViews.size>=8)return toast('本机最多试放 8 个地点，请先移除一张');
     const button=ops.querySelector('#try-pick');
     button.disabled=true;button.textContent='正在生成预览…';
     try{
       const blob=await encodeLocal(file);
       if(!ops.isConnected||reviewing())return;
       localViews.set(f.id,blob);select(f,false);
     }catch(e){toast(e.message);button.disabled=false;button.textContent='重新选择照片'}
   };
 }
 async function details(f){
  const ops=$('#ops');if(!ops)return;
  cleanup();
  ops.innerHTML=reviewing()?'':`<div class="btns"><button id="batch-here" class="primary">Drive 登记</button><button id="take-here" class="ghost">${icon('camera')}试投照片</button></div>`;
  on('#batch-here',()=>batches.form(f.id));
  on('#take-here',()=>form(f.id));
  if(local&&!reviewing()&&(localViews.has(f.id)||!map.photo.has(f.id)))tryHere(ops,f);
  if(!map.photo.has(f.id))return;
  const epoch=stamp;
  try{
   const {rows}=await request('photos');if(epoch!==stamp||!ops.isConnected)return;
   const matched=rows.filter(x=>x.status==='approved'&&x.targets.includes(f.id));
   if(!matched.length)return;
   ops.insertAdjacentHTML('beforeend',`<div class="proof-title">核查图 · ${matched.length} 张 <small>仅作者与审核员可见</small></div>
    <div class="proof-strip">${matched.map((x,i)=>`<button class="spot-photo" aria-label="查看第 ${i+1} 张照片">${thumb(x)}</button>`).join('')}</div>`);
   ops.querySelectorAll('.spot-photo').forEach((button,i)=>button.onclick=()=>inspect(matched[i],()=>select(f,false)));
   photos(ops);
  }catch{if(ops.isConnected)ops.insertAdjacentHTML('beforeend','<p>暂时无法读取核查图。</p>')}
 }
 async function records(){
  const n=++stamp;
  const [who,{rows}]=await Promise.all([request('session'),request('photos')]);if(n!==stamp)return;
  session=who;actionbar();
  const stats=reviewing()?rows.filter(x=>x.status==='pending').length+' 张待核查':'活动积分 +'+who.points;
  page(entry(),who.name+'　/　'+stats,`<p class="fine">${note}</p>
   <div class="btns"><button class="ghost" id="role">${reviewing()?'切回成员':'模拟审核'}</button>
   ${reviewing()?'':'<button id="more-photos" class="primary">继续投稿</button>'}</div>
   ${reviewing()?'':`<button id="batch-list" class="item">Drive 登记 · ${batches.count()} 组 ↗</button>`}
   <div id="my-list">${rows.map(x=>`<button class="item proof-row" ${x.status==='withdrawn'?'disabled':''}>
    ${thumb(x)}<span><b>${esc(x.name)}</b> · ${word[x.status]} ${x.award?' · +10':''}<small>${esc(date(x.created))}</small></span>${x.status==='withdrawn'?'':'↗'}</button>
    ${x.status==='approved'?`<button class="full ghost view-on-map" data-spot="${esc(x.targets[0])}">在地图查看 · ${esc(label(x.targets[0]))} ↗</button>`:''}`).join('')||'<p class="blank">这里会显示照片、成员名和提交时间。</p>'}</div>`);
  bindTargets();
  panel.querySelectorAll('.proof-row').forEach((button,i)=>button.onclick=()=>inspect(rows[i],records));
  photos(panel);on('#role',switchRole);on('#more-photos',()=>form());
  on('#batch-list',batches.list);
 }
 function inspect(x,back){
  const canReview=reviewing()&&x.status==='pending';
  const original=!reviewing()&&/^[\w-]{10,180}$/.test(x.driveId||'');
  page(word[x.status],x.name+'　/　'+date(x.created),`
   <button id="enlarge" aria-label="放大核查图">${thumb(x,true)}</button>
   ${original?`<a class="btn full" href="https://drive.google.com/file/d/${x.driveId}/view" target="_blank" rel="noopener noreferrer">打开我的 Drive 原图 ↗</a>`:''}
   <p class="fine">${x.award?'已获得 10 测试积分。':x.status==='approved'?'已计入地图，同一投稿日只奖励一次。':'核查图仅本人及审核员可见。'}</p>
   ${x.reason?`<p class="card">核查意见　${esc(x.reason)}</p>`:''}
   <div class="card"><b>拍摄站位</b><p>${Number(x.lon).toFixed(6)} , ${Number(x.lat).toFixed(6)}</p>
   ${x.note?`<p>${esc(x.note)}</p>`:''}<b>拍到的地点</b>${targetList(x.targets)}</div>
   ${canReview?`<label>核查意见<textarea maxlength="500" id="reason" placeholder="补拍或退回时请说明原因"></textarea></label>
    <div class="btns"><button data-review="retake" class="ghost">需补拍</button><button data-review="rejected" class="ghost">退回</button><button data-review="approved" class="primary">通过</button></div>`:
    !reviewing()?'<button class="ghost full" id="withdraw">撤回照片</button>':''}
   <button id="history" class="item">${entry()} ↗</button>`,back);
  bindTargets();photos(panel);on('#history',records);
  on('#enlarge',()=>enlarge($('#enlarge img')));
  const decide=async status=>{
   if(busy)return;
   const withdraw=status==='withdrawn';
   const reason=$('#reason')?.value.trim();
   if(!withdraw&&status!=='approved'&&!reason)throw Error('请先填写核查意见');
   if(!confirm(withdraw?'撤回后将删除核查图，并重新计算地图覆盖。确定撤回？':status==='approved'?'确认画面清晰、位置正确且没有隐私风险？':'确认将核查意见发给投稿人？'))return;
   busy=true;
   try{
    const body=withdraw?{version:x.version}:{status,version:x.version,reason};
    const result=await request('photos/'+x.id+'/'+(withdraw?'withdraw':'review'),{body});
    await refresh();await records();
    toast(withdraw?'照片已撤回':result.award?'核查通过，本日首次奖励 +10':'核查结果已更新');
   }finally{busy=false}
  };
  on('#withdraw',()=>decide('withdrawn'));
  for(const btn of panel.querySelectorAll('[data-review]'))on('[data-review='+btn.dataset.review+']',()=>decide(btn.dataset.review));
 }


 function newDraft(file){
   const origin=files.find(d=>!d.saved);
   return {file,src:URL.createObjectURL(file),point:origin?.point,targets:startingTarget?[startingTarget]:origin?.targets||[],
     note:'',drive:'',key:crypto.randomUUID(),error:'',saved:false};
 }
 function add(batch){
  const first=files.length;
  for(const file of batch){
   if(files.length>=12){toast('一次最多选 12 张，可分批提交');break}
   files.push(newDraft(file));
  }
  current=first<files.length?first:current;rights=false;form();
 }
 function form(id){
  if(!session.active)return toast('活动已结束，可查看上传记录');
  if(id){startingTarget=id;if(files[current]&&!files[current].saved){files[current].targets=[id];files[current].key=crypto.randomUUID()}}
  const d=files[current],success=files.filter(x=>x.saved).length,failed=files.filter(x=>x.error).length;
  page('街景投稿',session.name+'　/　活动试用',`<p class="fine">${note}</p>
    <input type="file" id="photos" hidden multiple accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif">
    <button id="choose" class="full ghost">${icon('camera')}${d?'追加照片':'选择照片或从 Drive 选取'}</button>
    ${d?`<div class="film">${files.map((item,i)=>`<button data-file="${i}" aria-pressed="${i===current}"><img alt="" src="${item.src}"><span>${i+1}${item.saved?' ✓':item.error?' !':''}</span></button>`).join('')}</div>
     <div class="fine">共 ${files.length} 张　已提交 ${success}　失败 ${failed}</div>
     ${d.saved?'<p>已提交待核查，请选择其他照片。</p>':`
     <button id="point" class="item"><span><b>01　我站在哪里？</b><small>${d.point?'站位已标记 · 可修改':'点地图上的安全拍摄位置'}</small></span>↗</button>
     <button id="targets" class="item"><span><b>02　拍到了什么？</b><small>${d.targets.length?esc(d.targets.map(label).join('、')):'选择建筑或路段，可多选'}</small></span>↗</button>
     ${files.length>1?'<button class="ghost full" id="batch">将站位和对象应用到其余未标注照片</button>':''}
     <input aria-label="拍摄说明" maxlength="500" id="note" placeholder="拍摄说明（选填）" value="${esc(d.note)}">
     <details class="drive" ${d.drive?'open':''}><summary>关联 Drive 原图（选填）</summary>
      <input type="url" id="drive" aria-label="Drive 原图链接" placeholder="粘贴这张照片的 Drive 链接" value="${esc(d.drive)}">
      <small>仅本人可从这里打开原图，不用更改 Drive 共享权限。地图预览来自所选照片，原图更新后不会自动同步。</small></details>
     <button id="drop">移除第 ${current+1} 张</button>
     ${d.error?`<p class="alert">${esc(d.error)}</p><button id="retry-one" class="ghost full">仅重试这张</button>`:''}`}
     <label class="consent"><input id="rights" type="checkbox" ${rights?'checked':''}><span>我有权提交这些照片，同意仅供项目内部核查与复原参考。照片和站位不公开，可在上传记录中撤回。</span></label>
     <button id="submit" class="full primary">提交待审 · ${files.length-success} 张</button>`:
     `<p class="fine">可多选 JPEG、PNG、HEIC，每张不超过 12 MiB。使用手机「选取文件」时，可从已接入的 Google Drive 选择。</p>
      <button class="full sample" id="sample">使用一张测试色卡试走流程 ↗</button>
      ${startingTarget?`<p>已选地点　${esc(label(startingTarget))}</p>`:''}
      <p>请从安全的公共位置拍摄，避开人脸、车牌和私人室内。不要提交街景截图。</p>
      <p class="fine">先标拍摄站位，再选照片中的建筑或道路。原图由你保留，核查图最长边 1600 像素。</p>`}
     <button id="history" class="item">上传记录 <span></span>↗</button>`);
  const input=$('#photos');
  $('#choose').onclick=()=>input.click();input.onchange=()=>{if(input.files.length)add([...input.files])};
  on('#history',records);
  on('#sample',async()=>{
    const canvas=document.createElement('canvas');canvas.width=850;canvas.height=510;
    const c=canvas.getContext('2d');
    c.fillStyle='#132b39';c.fillRect(0,0,850,510);
    ['#48887a','#8ccfbb','#f5dfae','#dd9961','#c05940'].forEach((color,i)=>{
     c.fillStyle=color;c.fillRect(40+155*i,45,148,284);
    });
    c.fillStyle='white';c.font='bold 38px system-ui';c.fillText('JNX    /    测试色卡 · 非实景',40,400);
    c.font='22px monospace';c.fillText('PGN  /  '+crypto.randomUUID().slice(0,8),42,454);
    const file=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    add([new File([file],'test.png',{type:'image/png'})]);
  });
  if(!d)return;
  for(const btn of panel.querySelectorAll('[data-file]'))btn.onclick=()=>{current=+btn.dataset.file;form()};
  for(const img of panel.querySelectorAll('.film img'))img.onerror=()=>{img.hidden=true;img.parentElement.classList.add('no-image')};
  const strip=$('.film');strip.scrollLeft=strip.children[current].offsetLeft-strip.offsetLeft-20;
  $('#rights').onchange=e=>rights=e.target.checked;
  on('#submit',()=>submit(files));on('#retry-one',()=>submit([d]));
  if(d.saved)return;
  function change(x){x.error='';x.key=crypto.randomUUID()}
  $('#note').oninput=e=>{d.note=e.target.value;change(d)};
  $('#drive').oninput=e=>{d.drive=e.target.value;change(d)};
  on('#drop',()=>{
    URL.revokeObjectURL(d.src);files.splice(current,1);current=Math.max(0,current-1);
    if(files.length&&files.every(x=>x.saved))reset();
    form();
  });
  on('#batch',()=>{
    if(!d.point||!d.targets.length)throw Error('请先标出站位并选择对象');
    for(const x of files)if(x!==d&&!x.saved&&!x.custom){x.point=d.point;x.targets=d.targets.slice();change(x)}
    toast('已应用，单独标注过的照片保持不变');
  });
  on('#point',()=>pick({message:'我站在哪里？',point:d.point||true,done:q=>{d.point=q;d.custom=true;change(d);form()},cancel:()=>form()}));
  on('#targets',()=>pick({message:'点选拍到的建筑或道路',ids:d.targets,done:ids=>{d.targets=ids;d.custom=true;change(d);form()},cancel:()=>form()}));
 }
 async function submit(batch){
  if(!rights)throw Error('请先阅读并确认照片授权');
  if(busy)return;
  busy=true;panel.inert=true;
  const send=batch.filter(d=>!d.saved);
  let i=0;
  try{
   for(const d of send){
    $('#submit').textContent='正在提交 '+(++i)+' / '+send.length;
    try{
     if(!d.point||!d.targets.length)throw Error('请先标出站位，并选中拍到的建筑或道路');
     if(!d.file.size||d.file.size>12*1024*1024)throw Error('请选择不超过 12 MiB 的图片');
     const data=new FormData();
     for(const [key,value] of Object.entries({file:d.file,lon:d.point[0],lat:d.point[1],targets:JSON.stringify(d.targets),note:d.note,rightsAccepted:'true',driveId:driveId(d.drive)}))data.append(key,value);
     await request('photos',{body:data,key:d.key});d.saved=true;d.error='';
    }catch(e){d.error=e.message}
   }
  }finally{busy=false;panel.inert=false}
  current=files.findIndex(d=>!d.saved);
  if(current===-1){
   reset();startingTarget=null;actionbar();await records();toast('已提交待核查，核查通过后才会在地图上显示');
  }else form();
 }
 async function initial(){
  actionbar();
  if(start==='records')await records();
  else if(start==='upload'&&!reviewing())form();
  else if(start==='batch'&&!reviewing())batches.form(map.selected);
 }
 const encodeLocal=configure(map,await fetch('./area.json').then(r=>r.json()));session=await request('session');
 addEventListener('pagehide',()=>{reset();cleanup();localViews.clear();actions.replaceChildren();panel.replaceChildren();panel.hidden=true});
 addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
 addEventListener('beforeunload',event=>{if(files.some(d=>!d.saved)){event.preventDefault();event.returnValue=''}});
 return {initial,manualRefresh:local,state:()=>request('state'),detail:f=>{if(session)details(f)},menu(){
   $('#userMenu').innerHTML='<button class="item" id="my-records">'+entry()+'</button><button id="change-role" class="item">'+(reviewing()?'切回投稿成员':'切到模拟审核')+'</button>';
   on('#my-records',records);on('#change-role',switchRole);
 }};
}
