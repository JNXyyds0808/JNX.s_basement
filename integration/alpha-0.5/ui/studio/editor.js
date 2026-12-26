'use strict';
function picture(id,mini=true){
  return id?`<img alt="" decoding="async" data-src="${id}" data-mini="${mini?1:0}">`:'<div class="blank">JNX</div>';
}
function images(){
  observer?.disconnect();
  const load=async(el)=>{
    try{
      const url=await Store.url(el.dataset.src,el.dataset.mini==='1');
      const free=()=>{if(url.startsWith('blob:'))URL.revokeObjectURL(url)};
      if(!el.isConnected)return free();
      el.onload=free;el.onerror=()=>{free();el.alt='图片暂不可用';el.onclick=()=>load(el)};
      el.src=url;
    }catch{el.alt='加载失败，点击重试';el.onclick=()=>load(el)}
  };
  observer=new IntersectionObserver(entries=>entries.forEach(e=>{
    if(e.isIntersecting){observer.unobserve(e.target);load(e.target)}
  }),{rootMargin:'500px 0px'});
  $$('img[data-src]:not([src])').forEach(el=>observer.observe(el));
}
function shelf(owner,rows){
  main.innerHTML=heading('JNX　 /　 ARCHIVE','AI 漫画馆','archive','JNX 写作档案')+
  `<div class="bar">${owner?'<a class="cta" href="#edit/new">＋ 新建系列</a>':''}
  <span>${owner?'作者视角':'成员视角'}</span></div>
  <p>${Backend.preview?'本机模拟 · 请使用测试图，顶部可切换身份。':'仅已登录成员可阅读发布内容。'}</p>
  ${rows.length?'<div class="grid">'+rows.map(row=>{
    const b=row.draft||row.released;
    return `<a class="panel volume" href="#book/${b.id}">${picture(b.cover||b.preview||b.chapters[0]?.pages?.[0])}<div><small>${b.chapters.length} 话　/　${!row.released?'草稿':!owner||row.released.rev===b.rev?'已发布':'有新草稿'}</small><h2>${esc(b.title)}</h2><p>${esc(b.intro)}</p></div></a>`
  }).join('')+'</div>':`<section class="empty"><div class="spines"><i></i><i></i><i></i></div><h2>${owner?'书架还是空的':'暂无已发布系列'}</h2><p>${owner?'从一个系列开始，为第一话选取图片。':'作者发布章节后会显示在这里。'}</p></section>`}`;
  images();
}
const progressKey=b=>'at-'+b.id;
function detail(owner,b){
  const at=read(progressKey(b),{});
  main.innerHTML=heading('SERIES',b.title,'comics','漫画馆')+`<div class="bar">${owner?`<a class="cta" href="#edit/${b.id}">编辑系列</a><span>作者预览 · 含草稿</span>`:''}</div>
    ${findRow(b.id)?.released?'<a class="link" href="#contribute/'+b.id+'">提交章节反馈 ↗</a>':''}<p>${esc(b.intro)}</p><section class="panel">${b.chapters.map((c,i)=>{
      const tag=c.pages.length?'a':'div',idx=c.pages.indexOf(at.page);
      return `<${tag} class="row item" ${tag==='a'?'href="#read/'+b.id+'/'+c.id+'"':''}><strong>${i+1}　${esc(c.title)}</strong><span>${c.id===at.chapter&&idx>=0?'续读 P'+(idx+1)+' / ':''}${c.pages.length} 页 ${tag==='a'?'↗':''}</span></${tag}>`
    }).join('')}</section>`;
}
function swap(items,i,j){
  if(i!==j&&i>=0&&j>=0&&j<items.length)items.splice(j,0,items.splice(i,1)[0]);
}
const arrows=(index,size,attr)=>['↑','↓'].map((a,k)=>`<button ${attr}="${k?1:-1}" title="${k?'后移':'前移'}" ${(k?index===size-1:!index)?'disabled':''}>${a}</button>`).join('');
async function thumbnail(file){
  Rules.check(['image/png','image/jpeg','image/webp'].includes(file.type)&&file.size<16*1024*1024,'仅支持小于 16 MB 的 JPG、PNG 或 WebP');
  let img,url;
  try{
    if(typeof createImageBitmap==='function')img=await createImageBitmap(file);
    else {url=URL.createObjectURL(file);img=new Image();img.src=url;await img.decode()}
  }catch{if(url)URL.revokeObjectURL(url);throw Error('无法读取，请改选 JPEG 或 PNG')}
  try{
    Rules.check(img.width*img.height<=50000000,'单页超过 5000 万像素');
    const scale=Math.min(1,360/img.width,540/img.height);
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    return await new Promise((ok,fail)=>canvas.toBlob(x=>x?ok(x):fail(Error('缩略图失败')),'image/webp',.85));
  }finally{img.close?.();if(url)URL.revokeObjectURL(url)}
}
function editor(row){
  const newChapter=n=>({id:uid(),title:'第'+(n<11?'零一二三四五六七八九十'[n]:n)+'话',included:false,pages:[]});
  let b=row?.draft||{id:uid(),rev:0,title:'',intro:'',cover:'',chapters:[newChapter(1)]};
  let current=0,dirty=false,busy=false,errors=[],drag,seq=0;
  const active=()=>b.chapters[current];
  const input='type="file" accept="image/png,image/jpeg,image/webp"';
  main.innerHTML=heading('STUDIO',row?'编辑系列':'新建系列','comics','漫画馆')+`<fieldset>
   <section class="panel volume"><label id="cover"></label><div><label>系列名称<input id="title" maxlength="80" placeholder="输入作品名称" value="${esc(b.title)}"></label>
   <label>简介<textarea id="intro" maxlength="900" rows="2">${esc(b.intro)}</textarea></label></div></section>
   <div class="split"><section class="panel"><div class="row"><h2>章节</h2><button id="add">＋ 新增</button></div><div id="chapters"></div></section>
   <section class="panel"><div id="chapter"></div><p>按文件选择器返回的顺序追加。拖动缩略图或用箭头调整。触屏可先点页码，再点目标页码。</p>
   <label class="cta">＋ 批量选图<input id="batch" hidden multiple ${input}></label>
   <div id="pages"></div></section></div>
   <div id="failures"></div><div class="bar dock"><button class="cta" data-action="save">保存草稿</button><button data-action="publish">${Backend.preview?'模拟发布':'发布章节'}</button><button data-action="hide">撤回发布</button><span id="state"></span></div></fieldset>
   <p>只发布勾选的章节、系列信息和封面。保存草稿不会更新成员版。${Backend.preview?'文件保存在本机，非云端备份。':''}</p>`;
  const warn=e=>{if(dirty||busy){e.preventDefault();e.returnValue=true}};
  const editHash=location.hash;
  addEventListener('beforeunload',warn);
  cleanup=()=>{
    if(busy||dirty&&!confirm('离开会放弃未保存的编辑，继续吗？')){
      history.replaceState(null,'',editHash);
      if(busy)toast('请等待本批导入完成');
      return false;
    }
    removeEventListener('beforeunload',warn);
  };
  const state=msg=>$('#state').textContent=msg;
  function change(){dirty=true;state('未保存')}
  bind('#title,#intro',el=>{b[el.id]=el.value;change()},'input');
  bind('#add',()=>{b.chapters.push(newChapter(b.chapters.length+1));current=b.chapters.length-1;change();render()});
  function render(){
    const c=active();
    $('#cover').innerHTML=picture(b.cover)+`<input id="coverfile" hidden ${input}>选择封面`;
    $('#chapters').innerHTML=b.chapters.map((x,i)=>`<div class="item bar" data-index="${i}"><button class="grow ${i===current?'active':''}" data-tab="${i}">${esc(x.title)} · ${x.pages.length}</button>${arrows(i,b.chapters.length,'data-shift')}</div>`).join('');
    $('#chapter').innerHTML=`<label>章节名称<input id="name" value="${esc(c.title)}" maxlength="80"></label><label class="bar"><input id="included" type="checkbox" ${c.included?'checked':''}>发布时包含本话</label>`;
    $('#pages').innerHTML=c.pages.map((id,i)=>`<div draggable="true" data-page="${i}">${picture(id)}<div class="row"><button class="pageNo" aria-label="移动第 ${i+1} 页" data-pick="${i}">${i+1}</button>${arrows(i,c.pages.length,'data-move')}</div><div class="row"><label class="link">替换<input data-replace="${i}" hidden ${input}></label><button data-drop="${i}">移除</button></div></div>`).join('');
    bind('#name',el=>{c.title=el.value;$('[data-tab="'+current+'"]').textContent=c.title+' · '+c.pages.length;change()},'input');
    bind('#included',el=>{c.included=el.checked;change()},'change');
    bind('[data-tab]',el=>{current=Number(el.dataset.tab);render()});
    bind('[data-shift]',el=>{const i=+el.parentElement.dataset.index;swap(b.chapters,i,i+Number(el.dataset.shift));current=b.chapters.indexOf(c);change();render()});
    const move=(i,j)=>{swap(c.pages,i,j);change();render()};
    let picked;
    bind('[data-pick]',el=>{
      const pos=Number(el.dataset.pick);
      if(picked===undefined){picked=pos;el.classList.add('active');toast('点另一个页码以移到该位置')}
      else {move(picked,pos);picked=undefined}
    });
    bind('[data-move]',el=>{const i=+el.closest('[data-page]').dataset.page;move(i,i+Number(el.dataset.move))});
    bind('[data-drop]',el=>{c.pages.splice(+el.dataset.drop,1);change();render()});
    $$('[data-page]').forEach(el=>{
      el.ondragstart=e=>{drag=+el.dataset.page;e.dataTransfer.setData('text/plain',drag)};
      el.ondragover=e=>e.preventDefault();el.ondragend=()=>drag=null;
      el.ondrop=e=>{e.preventDefault();if(drag!=null&&!busy)move(drag,+el.dataset.page);drag=null};
    });
    bind('#coverfile,[data-replace]',select,'change');
    $('#failures').innerHTML=errors.map((x,i)=>`<p>${esc(x.file.name)} · ${esc(x.error)} <button data-retry="${i}">重试</button> <button data-ignore="${i}">忽略</button></p>`).join('');
    bind('[data-retry]',el=>processFiles(errors.splice(+el.dataset.retry,1)));
    bind('[data-ignore]',el=>{errors.splice(+el.dataset.ignore,1);render()});
    $('[data-action=hide]').hidden=!row?.released;
    images();
  }
  function select(el){
    const files=[...el.files].map(file=>({file,target:active(),cover:el.id==='coverfile',replace:el.dataset.replace===undefined?undefined:active().pages[el.dataset.replace]}));
    el.value='';return processFiles(files);
  }
  const lock=v=>{busy=v;$('fieldset').disabled=v};
  async function processFiles(jobs){
    if(!jobs.length)return;
    lock(true);
    try{
      for(const job of jobs){
        const {file,target,cover,replace}=job;
        state('正在导入 '+(++seq)+' / '+jobs.length);
        try{
          Rules.check(cover||replace!==undefined||target.pages.length<600,'一话最多 600 页');
          const id=await Store.upload(file,await thumbnail(file));
          await new Promise(done=>setTimeout(done,0));
          if(!main.contains($('#pages')))return;
          if(cover)b.cover=id;
          else if(replace!==undefined&&target.pages.includes(replace))target.pages[target.pages.indexOf(replace)]=id;
          else target.pages.push(id);
          dirty=true;
        }catch(e){errors.push({...job,error:e.message})}
      }
      render();state(errors.length?'部分失败，请检查重试列表':'导入完成 · 待保存');
    }finally{seq=0;if($('fieldset'))lock(false)}
  }
  bind('#batch',select,'change');
  bind('[data-action]',async el=>{
    Rules.check(!errors.length,'请先处理失败的图片');
    lock(true);
    try{
      const action=el.dataset.action;
      row=await Store.save(b,action);b=row.draft;dirty=false;
      history.replaceState(null,'','#edit/'+b.id);
      toast({save:'已保存草稿',publish:'成员版已更新',hide:'已撤回，草稿保留'}[action]);
      location.hash='book/'+b.id;
    }finally{lock(false)}
  });
  render();
}
