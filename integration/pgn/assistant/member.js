import {makeBatches} from './drive-batch.js';
const labels={draft:'上传未完成',queued:'待归档',working:'正在整理',review:'待复核',exception:'待人工处理',approved:'复核通过',rejected:'已退回',withdrawn:'已撤稿'};
export async function setup(ctx){
 const {map,panel,actions,box,close,toast,title,on,$,esc,readJSON,refresh}=ctx;
 const api=window.PgnAuth;
 async function state(){
   // Photos follow live approvals and withdrawals. 3D and retake status stay independent.
   const [base,photos]=await Promise.all([readJSON('./state.json'),api.coverage()]);
   if(!Array.isArray(photos)||!photos.every(id=>typeof id==='string'))throw Error('覆盖进度暂不可用');
   return {photos:[...new Set(photos.filter(id=>map.byId.has(id)))].sort(),
     restored:base.restored.filter(id=>map.byId.has(id)),needs:base.needs.filter(n=>map.byId.has(n.target))};
 }
 let generation=0,role='',who=null,initial=false;
 const page=(t,s,h,back)=>box(t,s,h,'photos',back||close);
 const member=()=>['member','owner'].includes(role)&&who&&who===api.account;
 const week=()=>role==='owner'?'站主本人投稿可归档，自审不发积分。':
   Date.now()<Date.parse('2027-01-03T00:00:00-05:00')?
   '街角征集周 · 至美东 1 月 2 日。按成功提交日计算，每天首批通过复核的投稿自动获得 10 积分。':
   '街角征集周已结束。期内的投稿仍可复核计分。';
 const batches=makeBatches({...ctx,page,label:k=>title(map.byId.get(k))||k,intake});
 const ready=async()=>{
   if(initial&&who!==api.account){role='';panel.replaceChildren();actions.replaceChildren();location.reload();return}
   const n=++generation;
   actions.replaceChildren();if(initial)close();panel.inert=false;role='';
   who=api.account;
   let next;
   try{next=(await api.call('list')).role}catch{}
   if(n!==generation)return;
   role=next;initial=true;
   if(member()){
     actions.innerHTML='<button id="new" class="primary">照片投稿</button><button id="history">我的投稿</button>';
     on('#new',()=>batches.form());on('#history',history);
     if(map.selected&&$('#ops'))selectHere(map.byId.get(map.selected));
   }else actions.textContent=role==='anonymous'?'登录 JNX 后可投稿':'地图只读';
 };
 async function history(){
   if(!member())return;
   const n=generation,rows=await api.call('history');if(n!==generation)return;
   const records=rows.map((r,i)=>`<section class="card"><b>${esc(labels[r.status])}</b>
     <small>创建于 ${esc(new Date(r.created).toLocaleString('zh-CN'))} · ${esc(r.id.slice(0,8))}</small>
     ${r.review?`<p>${esc(r.review)}</p>`:''}
     ${r.status==='withdrawn'?'':`<button id="withdraw-${i}" class="ghost full">撤稿</button>`}</section>`).join('')||'<p>暂无投稿。</p>';
   page('我的投稿','仅本人可见',`<p class="fine">${week()}复核通过后，拍到的建筑或路段会点亮。点地图上的「有照片」可查看覆盖范围。</p>
     ${role==='owner'?'':'<p class="fine">按投稿编号在 <a href="../points/">积分中心</a> 的「积分明细」中核对奖励。</p>'}${records}`);
   rows.forEach((r,i)=>on('#withdraw-'+i,async()=>{
    if(!confirm('确认撤稿？这将停止站内访问。已下载或归档到 Drive 的副本需另行核对清除。'))return;
    await api.call('withdraw',{id:r.id,version:r.version});void refresh();await history();
   }));
 }
 function intake(info,back,count){
   if(!member())return;
   const n=generation;
   let files=[],started=false,request=crypto.randomUUID();
   page('选择原图','PGN　/　私有暂存',`<p>每批最多 12 张 JPEG、PNG 或 WebP，每张不超过 12 MiB。</p>
    <input id="originals" type="file" multiple accept="image/jpeg,image/png,image/webp">
    <p id="files"></p><label class="consent"><input id="rights" type="checkbox">我有权提交这些原图，已检查人脸、车牌及定位信息，同意站主和归档助手在受限环境中处理原图和站位，并归档至私有 Drive。</label>
    <small>复核通过后，地图只标出所选建筑和路段，不公开站位和原图。原图可能含设备和定位元数据，由站主核对并手动清理。</small>
    <p class="fine">${week()}</p>
    <p id="progress" role="status"></p><button class="full primary" id="send">提交至暂存箱</button>`,()=>started?close():back());
   const input=$('#originals'),send=$('#send'),status=$('#progress'),rights=$('#rights');
   input.onchange=()=>{
    files=Array.from(input.files);rights.checked=false;
    $('#files').textContent=files.length+' 张 · '+files.map(f=>f.name).join('、');
   };
   on('#send',async()=>{
    if(!member()||generation!==n)return;
    if(!rights.checked||!files.length||files.length>12||files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||!f.size||f.size>12582912))throw Error('请核对格式、大小、授权及数量');
    if(files.some(f=>f.name.length>120||/[\x00-\x1f\\\/]/.test(f.name)))throw Error('请缩短文件名至 120 字以内，并移除斜杠');
    if((count&&count!==files.length)||info.photoDirections.length>files.length)throw Error('照片数量不符，请返回核对');
    input.disabled=rights.disabled=started=true;panel.inert=true;
    try{
     const data=await api.call('reserve',{request,info,consent:true,files:files.map(f=>({label:f.name,bytes:f.size,mime:f.type}))});
     for(const [i,slot] of data.files.entries()){
       if(n!==generation||!member())return;
       status.textContent='正在上传 '+(i+1)+' / '+files.length;
       if(!slot.stored)await api.put(data.id,slot.id,files[i]);
     }
     if(n!==generation||!member())return;
     await api.call('finish',{id:data.id});
     if(n===generation){await history();toast('已送达，等待整理')}
    }catch{
     if(n===generation){send.textContent='核对并重试';status.textContent='提交未确认。请先查看我的投稿，或在此重试，已送达的原图会跳过。'}
    }finally{if(n===generation)panel.inert=false}
   });
 }
 addEventListener('pagehide',()=>{generation++;role='';panel.replaceChildren();actions.replaceChildren()});
 addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 function selectHere(f){
   const ops=$('#ops');
   if(member()){ops.innerHTML='<button id="new-here" class="primary full">为这里投稿</button>';on('#new-here',()=>batches.form(f.id))}
 }
 return {initial(){api.ready(ready)},state,detail:selectHere};
}
