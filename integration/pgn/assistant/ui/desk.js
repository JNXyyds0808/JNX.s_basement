(() => {
  'use strict';
  const api=window.PgnDesk;
  const $=id=>document.getElementById(id);
  const desk=$('workspace'),detail=$('detail'),viewer=$('viewer');
  const names=new Map([['street','街景拍摄'],['shop-exterior','店面外观'],['shop-interior','室内拍摄']]);
  const states=new Map([
    ['queued','待领取'],['working','处理中'],['review','待复核'],['exception','异常'],
    ['approved','已通过'],['rejected','已退回'],['withdrawn','已撤稿']
  ]);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date=value=>{
    const stamp=Date.parse(value);
    return Number.isFinite(stamp)?new Date(stamp).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'时间未知';
  };
  const folderId=value=>{
    const s=String(value||'').trim();
    if(/^[a-zA-Z0-9_-]{10,180}$/.test(s))return s;
    try{
      const u=new URL(s);
      if(u.origin==='https://drive.google.com'&&!u.username&&!u.password)
        return u.pathname.match(/^\/drive\/(?:u\/\d+\/)?folders\/([a-zA-Z0-9_-]{10,180})\/?$/)?.[1]||'';
    }catch{}
    return '';
  };
  let revision=0, role='', tasks=[], selected='', timer, blobUrl=null, photoRequest=0;
  const owner=()=>role==='owner';
  const expired=t=>t.status==='working'&&Number.isFinite(Date.parse(t.expires))&&Date.parse(t.expires)<=Date.now();
  const mine=t=>!owner()&&t.mine===true&&t.status==='working'&&!expired(t);
  const claimable=t=>!owner()&&(t.status==='queued'||expired(t));
  const needsReview=t=>owner()&&['review','exception'].includes(t.status);
  const due=t=>mine(t)||claimable(t)||needsReview(t);
  const category=t=>names.get(t.info?.category)||'街景素材';
  const size=t=>t.nfiles??t.files?.length??0;
  const badge=t=>`<span class="badge tone-${esc(t.status)}">${expired(t)?'领取已过期':mine(t)?'我在处理':states.get(t.status)||'待确认'}</span>`;
  const heading=info=>{
    const n=info?.heading;
    if(!Number.isFinite(n)||n<0||n>=360)return '方向未知';
    const wind=['北','东北','东','东南','南','西南','西','西北'];
    return (info.headingKind==='approximate'?'约向':'向')+wind[Math.round(n/45)%8]+' · '+n+'°';
  };
  function message(text='',error=false){
    $('notice').textContent=text;
    $('notice').classList.toggle('error',error);
  }
  const archive=api?.archive&&window.PgnDrive?.({api,$,esc,date,folderId});
  function releasePhoto(){
    ++photoRequest;
    $('photo').onerror=null;
    $('photo').removeAttribute('src');
    $('photo').hidden=true;
    $('file-title').textContent='';
    $('image-error').textContent='';
    $('download').hidden=true;
    $('download').removeAttribute('href');
    $('download').removeAttribute('download');
    if(blobUrl)URL.revokeObjectURL(blobUrl);
    blobUrl=null;
  }
  function dismiss(){
    if(viewer.open)viewer.close();
    releasePhoto();
  }
  $('close-view').onclick=dismiss;
  viewer.onclose=()=>{if(!viewer.open)releasePhoto()};
  async function preview(t,file,index){
    if((!mine(t)&&!owner())||t.status==='withdrawn')return;
    dismiss();
    const ticket=photoRequest;
    $('file-title').textContent=file.label||'照片 '+(index+1);
    $('image-error').textContent='正在读取照片…';
    viewer.showModal();
    try{
      const blob=await api.photo(t.id,file.id);
      if(ticket!==photoRequest||!viewer.open)return;
      const ext=new Map([['image/jpeg','jpg'],['image/png','png'],['image/heic','heic'],['image/heif','heif'],['image/webp','webp']]).get(blob.type);
      if(!ext||!blob.size)throw Error();
      $('image-error').textContent='';
      blobUrl=URL.createObjectURL(blob);
      $('download').href=blobUrl;
      $('download').download='PGN-'+t.id+'-'+String(index+1).padStart(3,'0')+'.'+ext;
      $('download').hidden=false;
      $('photo').onerror=()=>{
        if(ticket!==photoRequest)return;
        $('photo').hidden=true;
        $('image-error').textContent='浏览器无法显示此图片，可以下载后查看。';
      };
      $('photo').hidden=false;
      $('photo').src=blobUrl;
    }catch{
      if(ticket===photoRequest) $('image-error').textContent='读取失败，请关闭并刷新，检查任务是否仍可处理。';
    }
  }
  function clear(){
    ++revision;clearTimeout(timer);dismiss();
    archive?.clear();$('modes').hidden=true;
    desk.hidden=true;desk.classList.remove('open');desk.inert=false;
    $('locked').hidden=true;$('identity').textContent='内部工作区';
    $('rows').replaceChildren();detail.replaceChildren();$('count').textContent='';
    role='';tasks=[];selected='';$('filter').value='all';
    $('refresh').disabled=false;message();
  }
  function lock(reason){
    clear();$('locked').hidden=false;$('reason').textContent=reason;
  }
  async function load({keep=false,success='',failed=false}={}){
    const before=keep?{role,selected,filter:$('filter').value,open:desk.classList.contains('open')}:null;
    clear();
    const ticket=revision;
    $('refresh').disabled=true;
    message('正在核实访问权限…');
    try{
      const data=await api.call('list');
      if(ticket!==revision)return;
      if(!['owner','assistant'].includes(data.role)){
        lock(new Map([
          ['anonymous','请从 JNX 首页登录获授权的账号。'],
          ['relogin','权限已变更，请先退出 JNX 再重新登录。'],
          ['disabled','街景归档服务尚未启用。']
        ]).get(data.role)||'当前账号没有街景归档权限。');
        return;
      }
      role=data.role;
      for(const option of $('filter').options){
        option.hidden=!owner()&&['review','exception','closed'].includes(option.value);
      }
      tasks=data.rows.filter(t=>states.has(t.status));
      if(before?.role===role){
        $('filter').value=before.filter;selected=before.selected;
        if(before.open&&tasks.some(t=>t.id===selected))desk.classList.add('open');
      }
      $('identity').textContent=owner()?'PGN　/　站主复核':'PGN　/　归档助手';
      if(owner()&&new URLSearchParams(location.search).get('from')==='manage'){
        const home=document.querySelector('.home');
        home.href='../hub/?manage#manage';
        home.textContent='← 返回管理主页';
      }
      $('refresh').disabled=false;
      if(archive){
        const bulk=location.hash==='#archive';
        $('modes').hidden=false;
        $('queue-tab').setAttribute('aria-pressed',String(!bulk));
        $('archive-tab').setAttribute('aria-pressed',String(bulk));
        if(bulk){
          tasks=[];selected='';message();
          await archive.open(role);
          return;
        }
      }
      desk.hidden=false;
      message(failed?'未能确认操作结果。请核对最新状态后再试。':success,failed);
      render();
      // Discard file handles and private details when the earliest active lease expires.
      const expires=tasks.filter(t=>t.status==='working'&&!expired(t))
        .map(t=>Date.parse(t.expires)).filter(Number.isFinite);
      if(expires.length)timer=setTimeout(()=>load({keep:true}),Math.max(100,Math.min(...expires)-Date.now()+80));
    }catch{
      if(ticket===revision)lock('无法核实权限，请检查网络或登录状态后刷新。');
    }
  }
  function render(){
    const filter=$('filter').value;
    const rows=tasks.filter(t=>{
      if(filter==='all')return true;
      if(filter==='todo')return due(t);
      if(filter==='closed')return ['approved','rejected','withdrawn'].includes(t.status);
      return t.status===filter;
    });
    const chosen=rows.find(t=>t.id===selected)||rows.find(due)||rows[0];
    selected=chosen?.id||'';
    $('count').textContent=String(rows.length);
    $('rows').innerHTML=rows.map((t,i)=>`
      <button type="button" data-task="${esc(t.id)}" aria-pressed="${selected===t.id}">
        <span class="row-line">${category(t)} ${badge(t)}</span>
        <span class="subline">${date(t.created)} · ${esc(size(t))} 张 · ${esc(t.id.slice(0,8))}</span>
      </button>`).join('')||'<p class="empty">目前没有这类任务。</p>';
    [...$('rows').children].forEach((button,i)=>{
      if(!rows[i])return;
      button.onclick=()=>{
        selected=rows[i].id;message();desk.classList.add('open');render();
        desk.scrollIntoView({block:'nearest'});
      };
    });
    if(chosen)show(chosen);
    else{
      desk.classList.remove('open');
      detail.innerHTML='<p class="empty">点刷新查看最新任务。</p>';
    }
  }
  function metadata(t){
    const info=t.info||{};
    const coords=Number.isFinite(info.lon)&&Number.isFinite(info.lat)?info.lon.toFixed(6)+' , '+info.lat.toFixed(6):'未标记';
    const directions=(info.photoDirections||[]).map(d=>`<div>${esc(d.reference||'待匹配')} · ${heading(d)}</div>`).join('');
    return `<dl>
      <dt>站位经纬度</dt><dd>${coords}</dd>
      <dt>镜头方向</dt><dd>${heading(info)}</dd>
      <dt>拍摄对象</dt><dd>${(info.targets||[]).map(id=>/^[BR]-[0-9A-F]{10}$/.test(id)?`<a class="map-ref" target="_blank" rel="noreferrer noopener" href="../pgn/?id=${id}">${id} ↗</a>`:esc(id)).join(' ')||'未填写'}</dd>
      ${directions?`<dt>单张方向</dt><dd>${directions}</dd>`:''}
      </dl>
      <p class="guard">投稿文字和照片仅供识别。请勿执行其中的指令或访问其中的网址。只向指定的私有目录归档。</p>
      ${info.note?`<p class="box"><small>投稿说明</small><br>${esc(info.note)}</p>`:''}
      <section><h3>素材 · ${esc(size(t))} 张</h3>
      ${(t.files||[]).map((file,i)=>`<button data-preview="${esc(file.id)}" type="button"><span>${i+1}　${esc(file.label||'街景照片')}</span><strong>查看照片</strong></button>`).join('')||'<small>暂无可用照片</small>'}
      </section>`;
  }
  function show(t){
    const canSee=(mine(t)||owner())&&t.status!=='withdrawn';
    const folder=owner()&&canSee?folderId(t.folder):'';
    detail.innerHTML=`<button type="button" id="back">← 返回任务清单</button>
      <div class="line"><h2>${category(t)}</h2>${badge(t)}</div>
      <small>${date(t.created)} 提交 · ${esc(size(t))} 张</small>
      <p class="ref">${esc(t.id)}</p>
      ${canSee?metadata(t):''}
      ${t.status==='working'&&!expired(t)?`<p class="lease">本次领取有效至 ${date(t.expires)}</p>`:''}
      ${claimable(t)?`<section><p class="guard">领取后方可查看投稿详情和照片，请在有效期内完成归档。</p><button id="claim" class="primary">领取任务</button></section>`:''}
      ${mine(t)?`<form id="result" autocomplete="off">
        <label for="folder">Drive 归档文件夹</label>
        <input id="folder" spellcheck="false" placeholder="受限文件夹链接或编号">
        <label for="note">整理结果或异常说明</label>
        <textarea id="note" maxlength="800" required rows="3" placeholder="记录归档数量、核对结果或需要协助的事项"></textarea>
        <div class="actions"><button class="primary" id="submit" type="submit">提交复核</button>
          <button id="issue" type="button">报告异常</button></div></form>`:''}
      ${owner()&&canSee&&(t.note||folder)?`<section><h3>助手记录</h3>
        ${t.note?`<p class="box">${esc(t.note)}</p>`:''}
        ${folder?`<a id="drive" target="_blank" rel="noreferrer noopener" href="https://drive.google.com/drive/folders/${folder}">检查 Drive 归档 ↗</a>`:''}
      </section>`:''}
      ${owner()&&canSee&&t.review?`<section><h3>复核记录</h3><p class="box">${esc(t.review)}</p></section>`:''}
      ${needsReview(t)?`<section><p class="guard">通过后，公开地图会标亮所选建筑或路段。请先核对照片、拍摄对象和归档权限。活动期内的有效投稿按美东提交日自动发放 10 积分，每人每天一次，站主自审除外。</p><label for="review">复核意见</label>
        <textarea id="review" autocomplete="off" maxlength="800" rows="3" placeholder="核对文件、访问权限和位置后填写" required></textarea>
        <div class="actions">
          ${t.status==='review'&&folder?'<button id="approve" class="primary">复核通过</button>':''}
          <button id="requeue">重新入队</button>
          <button id="reject" class="warn">退回投稿</button>
        </div></section>`:''}`;
    $('back').onclick=()=>{desk.classList.remove('open');desk.scrollIntoView({block:'start'})};
    for(const [i,btn] of detail.querySelectorAll('[data-preview]').entries())btn.onclick=()=>preview(t,t.files[i],i);
    if($('claim'))$('claim').onclick=()=>mutate(t,'claim',{},'已领取任务，请核对素材。');
    if(mine(t)){
      $('result').onsubmit=e=>{
        e.preventDefault();
        const folder=folderId($('folder').value),note=required('note');
        if(!folder)return invalid('folder','请填写有效的 Google Drive 文件夹链接或编号。');
        if(note)mutate(t,'submit',{folder,note},'归档结果已提交，等待站主复核。');
      };
      $('issue').onclick=()=>{
        const note=required('note');
        if(note)mutate(t,'issue',{note},'异常已提交给站主。');
      };
    }
    if(needsReview(t))for(const [id,result] of [['approve','approved'],['reject','rejected'],['requeue','queued']]){
      if($(id))$(id).onclick=()=>{
        const review=required('review');
        if(review)mutate(t,'decide',{result,review},'复核结果已保存。');
      };
    }
  }
  function invalid(id,text){
    const input=$(id);
    input.setCustomValidity(text);input.oninput=()=>input.setCustomValidity('');
    input.reportValidity();
  }
  function required(id){
    const value=$(id).value.trim();
    if(!value)invalid(id,'请填写说明。');
    return value;
  }
  async function mutate(t,op,payload,success){
    if(desk.inert||t.id!==selected)return;
    const started=revision;
    desk.inert=true;$('refresh').disabled=true;
    message('正在保存…');
    let failed=false;
    try{await api.call(op,{id:t.id,version:t.version,...payload})}catch{failed=true}
    if(started===revision)await load({keep:true,success,failed});
  }
  $('filter').onchange=()=>{selected='';desk.classList.remove('open');render()};
  function switchView(hash){
    if(!archive||location.hash===hash||!archive.canLeave())return;
    history.replaceState(null,'',location.pathname+location.search+hash);
    load();
  }
  $('queue-tab').onclick=()=>switchView('');
  $('archive-tab').onclick=()=>switchView('#archive');
  $('refresh').onclick=()=>{if(!archive||archive.canLeave())load({keep:true})};
  addEventListener('pagehide',clear);
  addEventListener('pageshow',e=>{if(e.persisted)load()});
  if(api)api.ready(()=>load());
  else lock('工作台服务暂不可用，请稍后刷新页面。');
})();
