'use strict';
// Use the system file provider for local images, iOS Files, Android Drive or Drive for desktop.
// FileList order is provider-defined. No file is uploaded until the author confirms the numbered list.
function pageImport(active, upload){
  const tray=document.createElement('dialog');
  tray.id='page-import';
  tray.setAttribute('aria-labelledby','import-title');
  tray.innerHTML=`<div class="import-top">
    <div class="row"><h2 id="import-title">确认页序</h2><button id="import-cancel">取消</button></div>
    <div class="bar import-actions">
      <button id="tap-order" aria-pressed="false">按点选排页</button>
      <button id="by-name">按文件名</button><button id="by-pick">恢复原顺序</button>
    </div><p role="status" id="import-help"></p></div>
    <div id="pending-pages"></div>
    <div class="import-end"><button id="append-pages">继续选图</button><input id="append-file" type="file" multiple hidden>
      <button class="cta" id="upload-pages" disabled>确认导入</button>
    </div>`;
  main.append(tray);
  let items=[],chosen=null,drag=null,chapter,serial=0,work=Promise.resolve();
  const grid=$('#pending-pages'),ok=$('#upload-pages'),help=$('#import-help');
  const sort=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
  function discard(item){
    item.removed=true;
    if(item.src)URL.revokeObjectURL(item.src);
  }
  function clear(){
    items.forEach(discard);items=[];chosen=null;drag=null;serial=0;
    grid.replaceChildren();
    if(tray.open)tray.close();
  }
  function update(reorder=true){
    const remaining=items.filter(i=>!i.ready&&!i.error).length;
    const bad=items.filter(i=>i.error).length;
    const picking=chosen!==null;
    for(const el of [$('#by-name'),$('#by-pick'),$('#append-pages')])el.disabled=picking;
    $('#tap-order').setAttribute('aria-pressed',String(picking));
    $('#tap-order').textContent=picking?'取消点选':'按点选排页';
    grid.classList.toggle('ordering',picking);
    const start=chapter.pages.length;
    if(reorder)items.forEach((it,i)=>{
      const rank=picking?chosen.indexOf(it):i;
      it.el.draggable=!picking;
      it.el.classList.toggle('ranked',picking&&rank!==-1);
      it.rank.textContent=rank<0?'·':String(start+rank+1);
      it.pick.setAttribute('aria-label',(rank<0?'待排序':'第 '+(start+rank+1)+' 页')+' '+it.file.name);
      it.left.disabled=!i;it.right.disabled=i===items.length-1;
    });
    help.textContent=picking?'依次点选图片确定页码，再点一次可取消。已选 '+chosen.length+' / '+items.length
      :bad?'有 '+bad+' 张图片无法读取，请移除后重选。'
      :remaining?'正在准备缩略图，剩余 '+remaining+' 张。'
      :'系统返回顺序可能与点选不同。按页码核对，或拖动图片调整。';
    ok.disabled=!!(picking||bad||remaining||!items.length);
    ok.textContent='确认导入 '+items.length+' 张';
  }
  function order(next){
    items=next;chosen=null;drag=null;
    grid.replaceChildren(...items.map(it=>it.el));update();
  }
  function move(from,to){
    if(chosen||!items.includes(from))return;
    swap(items,items.indexOf(from),to);order(items);
  }
  function tile(file){
    const el=document.createElement('div');
    el.className='pending-tile';
    el.innerHTML=`<button class="pending-pick"><span></span><img alt="" hidden><small>读取中</small></button>
      <div class="pending-name"></div>
      <div class="pending-tools"><button aria-label="前移">←</button><button aria-label="移除">移除</button><button aria-label="后移">→</button></div>`;
    const pick=el.querySelector('.pending-pick');
    const [left,remove,right]=el.querySelectorAll('.pending-tools button');
    const item={file,el,left,right,pick,rank:pick.querySelector('span'),serial:serial++};
    el.querySelector('.pending-name').textContent=file.name;
    pick.onclick=()=>{
      if(!chosen)chosen=[];
      const old=chosen.indexOf(item);
      if(old<0)chosen.push(item);else chosen.splice(old,1);
      if(chosen.length===items.length){order(chosen);help.textContent='已按点选顺序排好，请确认页码。'}
      else update();
    };
    left.onclick=()=>move(item,items.indexOf(item)-1);
    right.onclick=()=>move(item,items.indexOf(item)+1);
    remove.onclick=()=>{
      discard(item);items.splice(items.indexOf(item),1);
      if(items.length)order(items);else clear();
    };
    el.ondragstart=e=>{drag=item;e.dataTransfer.setData('text/plain',String(item.serial))};
    el.ondragover=e=>e.preventDefault();
    el.ondrop=e=>{e.preventDefault();if(drag)move(drag,items.indexOf(item));drag=null};
    el.ondragend=()=>{drag=null};
    return item;
  }
  async function preview(item){
    if(item.removed||!tray.isConnected)return;
    try{
      // Cloud providers sometimes omit MIME metadata. Match the signature before encoding.
      const source=item.file;
      if(!source.type||source.type==='application/octet-stream'){
        const header=new Uint8Array(await source.slice(0,12).arrayBuffer());
        const sig=String.fromCharCode(...header);
        const type=header[0]===255&&header[1]===216&&header[2]===255?'image/jpeg'
          :sig.startsWith('\x89PNG\r\n\x1a\n')?'image/png'
          :sig.startsWith('RIFF')&&sig.slice(8)==='WEBP'?'image/webp':'';
        if(type)item.file=new File([source],source.name,{type,lastModified:source.lastModified});
      }
      const {thumb}=await variants(item.file,true);
      if(item.removed||!tray.isConnected)return;
      item.src=URL.createObjectURL(thumb);
      const img=item.pick.querySelector('img');
      img.src=item.src;img.hidden=false;item.pick.querySelector('small').hidden=true;
      item.ready=true;
    }catch{
      item.error=true;item.pick.querySelector('small').textContent='读取失败，请检查格式和大小';
    }
    if(!item.removed&&tray.isConnected)update(false);
  }
  function add(files){
    if(!files.length)return;
    if(!tray.open)chapter=active();
    const space=600-chapter.pages.length-items.length;
    if(files.length>space){
      const message='本话还可添加 '+space+' 张，请分批选择。';
      if(tray.open)help.textContent=message;else toast(message);
      return;
    }
    const extra=files.map(tile);
    order(items.concat(extra));
    if(!tray.open)tray.showModal();
    for(const item of extra)work=work.then(()=>preview(item));
  }
  for(const input of [$('#batch'),$('#drive-files'),$('#append-file')]){
    input.onchange=()=>{
      const files=Array.from(input.files);
      input.value='';
      add(files);
    };
  }
  $('#tap-order').onclick=()=>{chosen=chosen?null:[];update()};
  $('#by-name').onclick=()=>order(items.sort((a,b)=>sort.compare(a.file.name,b.file.name)||a.serial-b.serial));
  $('#by-pick').onclick=()=>order(items.sort((a,b)=>a.serial-b.serial));
  $('#append-pages').onclick=()=>$('#append-file').click();
  $('#import-cancel').onclick=clear;
  tray.oncancel=e=>{e.preventDefault();clear()};
  ok.onclick=()=>{
    if(ok.disabled||!tray.open||chapter!==active())return;
    const jobs=items.map(item=>({file:item.file,target:chapter}));
    clear();upload(jobs).catch(failure);
  };
  return {clear,isOpen:()=>tray.open};
}
