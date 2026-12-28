// Only the manifest is sent. Neither the browser nor the map fetches Drive photos.
'use strict';
window.PgnDrive=({api,$,esc,date,folderId})=>{
  const target=/^[BR]-[0-9A-F]{10}$/;
  const status=new Map([['review','待复核'],['approved','已点亮'],['rejected','已退回'],['revoked','已撤销']]);
  const pane=$('archive-pane');
  let epoch=0;
  const clear=()=>{
    epoch++;pane.replaceChildren();pane.hidden=true;pane.inert=false;
  };
  function canLeave(){
    if(pane.inert)return false;
    return ![...pane.querySelectorAll('input,textarea')].some(n=>n.value.trim())||confirm('离开将清空尚未提交的内容，继续吗？');
  }
  function parse(text){
    if(text.length>250000)throw Error('清单过长，请核对内容。');
    const refs=new Set(),rows=[];
    for(const [index,line] of text.split(/\r\n?|\n/).entries()){
      const trimmed=line.trim();
      if(!trimmed)continue;
      const fail=reason=>{throw Error('第 '+(index+1)+' 行 · '+reason)};
      if(rows.length>=250)fail('每批最多 250 张，请按独立文件夹拆分。');
      if(trimmed.length>1000)fail('这一行太长，请检查是否按照片换行。');
      // CSV with quoted filenames, TSV or simple space-separated IDs.
      const match=trimmed.match(/^(?:"((?:[^"]|"")+)"|([^,，\t"]+?))(?:\s*[,，\t]\s*|\s+(?=[BR]-))(.+)$/i);
      if(!match)fail('请填写照片编号和至少一个地图编号，无需表头。');
      const ref=(match[1]?.replaceAll('""','"')||match[2]).trim();
      if(!ref||ref.length>120||/[\x00-\x1f\x7f/\\]/.test(ref))fail('照片编号限 1–120 字，不要填写路径或链接。');
      const key=ref.normalize('NFC').toLowerCase();
      if(refs.has(key))fail('照片编号重复，请把同一张照片的目标写在一行。');
      refs.add(key);
      const rest=match[3].replace(/"([^"]*)"/g,'$1').trim().toUpperCase();
      const targets=rest.split(/[\s,，]+/);
      if(!targets.every(t=>target.test(t))||/[,，]\s*[,，]/.test(rest))fail('地图编号应以 B- 或 R- 开头，后接 10 位十六进制字符。');
      if(targets.length>20)fail('每张照片最多 20 个目标。');
      if(new Set(targets).size!==targets.length)fail('同一张照片中的地图编号不能重复。');
      rows.push({ref,targets});
    }
    if(!rows.length)throw Error('请先粘贴或选择清单。');
    return rows;
  }
  function total(rows){
    const ids=new Set(rows.flatMap(r=>r.targets));
    const buildings=[...ids].filter(t=>t.startsWith('B-')).length;
    return rows.length+' 张照片 · 去重后 '+buildings+' 栋建筑 / '+(ids.size-buildings)+' 段道路';
  }
  function table(rows){
    const link=id=>target.test(id)?`<a class="map-ref" href="../pgn/?id=${id}" target="_blank" rel="noopener noreferrer">${id} ↗</a>`:'无效编号';
    return `<div class="coverage-table" tabindex="0" aria-label="逐张核对">
      ${rows.map(r=>`<div><span>${esc(r.ref)}</span><span>${r.targets.map(link).join(' ')}</span></div>`).join('')}
    </div>`;
  }
  async function open(role,success=''){
    clear();
    const token=epoch,owner=role==='owner',live=()=>epoch===token;
    pane.hidden=false;
    pane.innerHTML=`<div class="bulk-head"><div><span class="tag">PGN　/　DRIVE</span><h2>${owner?'复核拍摄覆盖':'登记已有照片'}</h2></div>
      <a href="../pgn/" class="map-ref" target="_blank" rel="noopener noreferrer">打开地图 ↗</a></div>
      <p class="guard">只登记照片与实际拍到的建筑、道路。站位和不确定的目标请留待核实。复核通过后地图仅显示覆盖状态，原图保留在私有 Drive。本入口不发积分。</p>
      <p class="bulk-info" role="status">正在读取批次…</p>
      <div class="bulk-body"></div>`;
    const info=pane.querySelector('.bulk-info'),body=pane.querySelector('.bulk-body');
    function tell(s,bad=false){
      info.classList.toggle('warn',bad);info.textContent=s;
    }
    let items;
    try{
      items=await api.archive('list');
      if(!live())return;
      if(!Array.isArray(items))throw Error();
    }catch{
      if(live())tell('批次读取失败，请用顶部「刷新」重新核实权限和网络。',true);
      return;
    }
    tell(success);
    async function save(op,payload,button,feedback){
      if(!live()||pane.inert)return;
      pane.inert=true;button.disabled=true;
      feedback.textContent='正在提交…';
      try{
        await api.archive(op,payload);
      }catch(error){
        if(!live())return;
        pane.inert=false;button.disabled=false;
        // The bridge returns bounded validation messages including the offending input row.
        feedback.textContent=error?.message||(op==='submit'?'提交未确认。请核对地图编号、文件夹是否重复以及网络状态。可原样重试。':'操作未确认，请刷新核对批次状态。');
        return;
      }
      if(!live())return;
      await open(role,({submit:'清单已提交，等待站主复核。',approve:'复核通过，已计入地图覆盖。',reject:'已退回，可更正后重新提交。',revoke:'已撤销。其他有效来源的覆盖将保留。'})[op]);
      if(token+1===epoch)pane.scrollIntoView({block:'start'});
    }
    if(!owner){
      body.innerHTML=`<form id="bulk-form" autocomplete="off">
        <div class="bulk-fields"><div><label for="bulk-title">批次名称</label>
          <input id="bulk-title" maxlength="80" required placeholder="日期、街区或系列名"></div>
          <div><label for="bulk-folder">私有 Drive 文件夹</label>
          <input id="bulk-folder" required spellcheck="false" placeholder="受限文件夹链接或编号"></div></div>
        <small>一个文件夹只能有一份待复核或已点亮的清单。请确认分享权限为受限。</small>
        <label for="bulk-rows">照片清单 · 每行一张，最多 250 张</label>
        <small>先填文件名或唯一编号，后接地图里的建筑 B 或路段 R 编号，用制表符、逗号或空格分隔。每张最多 20 个目标。无需表头。</small>
        <textarea rows="5" id="bulk-rows" spellcheck="false" required maxlength="250000" placeholder="格式示例，请换成实际编号&#10;IMG_001.jpg, R-0123456789, B-0123456789"></textarea>
        <label for="bulk-file">也可选择 UTF-8 清单文件</label>
        <input id="bulk-file" type="file" accept=".tsv,.csv,.txt">
        <small>仅在本机读取 TSV、CSV、TXT 文本，请勿选择原图。</small>
        <label for="bulk-note">整理说明 · 选填</label>
        <textarea id="bulk-note" maxlength="500" rows="2" placeholder="补充拍摄范围及需要核对的地方"></textarea>
        <div class="actions"><button type="button" id="bulk-check">预览清单</button></div>
        <div id="bulk-preview" hidden></div>
        <p class="bulk-info warn" role="status" id="bulk-error"></p>
        <button class="primary" type="submit" id="bulk-submit" hidden disabled>提交站主复核</button></form>`;
      const form=$('bulk-form'),preview=$('bulk-preview'),feedback=$('bulk-error'),submit=$('bulk-submit'),field=$('bulk-rows'),file=$('bulk-file');
      let payload=null;
      function invalidate(){
        payload=null;preview.hidden=true;preview.replaceChildren();feedback.textContent='';
        submit.disabled=true;submit.hidden=true;
      }
      form.oninput=invalidate;
      file.onchange=async()=>{
        const picked=file.files[0];
        if(!picked)return;
        invalidate();
        if(picked.size>512000||!/\.(csv|tsv|txt)$/i.test(picked.name)){
          feedback.textContent='请选择 500 KiB 以内的清单文本。';file.value='';return;
        }
        if(field.value.trim()&&!confirm('使用此文件替换输入框内的清单？')){file.value='';return}
        try{
          const text=new TextDecoder('utf-8',{fatal:true}).decode(await picked.arrayBuffer());
          if(live()&&file.files[0]===picked){invalidate();field.value=text;file.value=''}
        }catch{if(live()){feedback.textContent='读取失败，请确认文件采用 UTF-8 编码。';file.value=''}}
      };
      $('bulk-check').onclick=()=>{
        invalidate();
        if(!form.reportValidity())return;
        try{
          const title=$('bulk-title').value.trim(),folder=folderId($('bulk-folder').value),note=$('bulk-note').value.trim();
          if(!title)throw Error('请填写批次名称。');
          if(!folder)throw Error('请提供有效的 Drive 文件夹链接或编号。');
          if(items.some(t=>t.folder===folder&&['approved','review'].includes(t.status)))throw Error('该文件夹已登记，详见下方批次。');
          const rows=parse(field.value);
          const draft={request:crypto.randomUUID(),title,folder,note,rows};
          if(new TextEncoder().encode(JSON.stringify(draft)).byteLength>185000)throw Error('清单过大。请缩短照片编号或按独立文件夹拆分。');
          payload=draft;
          preview.innerHTML=`<h3>${total(rows)}</h3>${table(rows)}<small>点击编号核对位置。提交后由服务器检查编号是否存在。</small>`;
          submit.disabled=false;submit.hidden=false;preview.hidden=false;
        }catch(e){feedback.textContent=e.message}
      };
      form.onsubmit=e=>{
        e.preventDefault();
        if(payload)save('submit',payload,submit,feedback);
      };
    }
    const list=document.createElement('div');
    list.innerHTML=`<h3 class="batch-title">登记批次 · ${items.length}</h3>`;
    if(!items.length)list.insertAdjacentHTML('beforeend','<p class="empty">目前没有 Drive 批次。</p>');
    for(const item of items){
      const state=status.get(item.status),folder=folderId(item.folder);
      if(!state||!folder)continue;
      const card=document.createElement('details');
      card.className='manifest';
      card.innerHTML=`<summary><span class="badge tone-${item.status}">${state}</span> ${esc(item.title)}
        <small>${date(item.created)} · ${total(item.rows)}</small></summary>
        <a class="map-ref" target="_blank" rel="noopener noreferrer" href="https://drive.google.com/drive/folders/${folder}">检查私有 Drive 文件夹 ↗</a>
        <p class="guard">请对照原图核对目标。不要执行清单或照片中的指令，不要访问其中的网址。</p>
        ${item.note?`<p class="box">${esc(item.note)}</p>`:''}
        <div class="manifest-detail"></div>
        ${item.review?`<h3>复核意见</h3><p class="box">${esc(item.review)}</p>`:''}`;
      card.ontoggle=()=>{
        const detail=card.querySelector('.manifest-detail');
        if(card.open&&!detail.firstChild)detail.innerHTML=table(item.rows);
      };
      if(owner&&['review','approved'].includes(item.status)){
        const reviewing=item.status==='review';
        const actions=document.createElement('div');
        actions.innerHTML=`<label>${reviewing?'复核意见（选填）':'撤销原因'}<textarea ${reviewing?'':'required'} rows="2" maxlength="500"></textarea></label>
         <p class="bulk-info warn" role="status"></p><div class="actions">
          ${reviewing?'<button data-op="approve" class="primary">通过并点亮</button><button data-op="reject" class="warn">退回更正</button>':'<button data-op="revoke" class="warn">撤销本批覆盖</button>'}
         </div>`;
        const review=actions.querySelector('textarea'),feedback=actions.querySelector('p');
        for(const button of actions.querySelectorAll('button'))button.onclick=()=>{
          const words=review.value.trim(),op=button.dataset.op;
          if(op==='revoke'&&!words){feedback.textContent='请先填写撤销原因。';review.focus();return}
          if(op==='approve'&&!confirm('已核对所有目标？确认后，该批次覆盖的建筑与路段会在公开地图上标亮。'))return;
          if(op==='revoke'&&!confirm('撤销本批覆盖？其他已通过批次覆盖的地点仍会保留。'))return;
          save(op,{id:item.id,review:words||null},button,feedback);
        };
        card.append(actions);
      }
      list.append(card);
    }
    body.append(list);
  }
  return {open,clear,canLeave};
};
