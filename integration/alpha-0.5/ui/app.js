'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const read=(key,initial)=>JSON.parse(localStorage.getItem('jnx05:'+state.actor+':'+key)??'null')??initial;
const put=(key,value)=>localStorage.setItem('jnx05:'+state.actor+':'+key,JSON.stringify(value));
const uid=()=>crypto.randomUUID();
const main=$('main');
let toastTimer,observer,pageID=0,cleanup=()=>{};
function toast(msg){
  $('#toast').textContent=msg;$('#toast').hidden=false;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('#toast').hidden=true,3300);
}
function failure(error){toast(error.message||'操作未完成')}
function bind(selector,fn,event='click'){
  $$(selector).forEach(el=>el.addEventListener(event,e=>Promise.resolve().then(()=>fn(el,e)).catch(failure)));
}
const heading=(label,title,back='home',backLabel='工作台')=>`<div class="row"><a class="return" href="#${back}">← ${backLabel}</a><small>${label}</small></div><h1>${esc(title)}</h1>`;
const tile=(url,theme,no,name,caption)=>`<a class="tile ${theme}" href="${url}"><small>${no}</small><h2>${name}</h2><span>${caption}</span><b>↗</b></a>`;
let state,library;
const types={essay:'日常随笔',work:'完成作品',photo:'摄影与图片',video:'视频作品',project:'项目与研发',activity:'社区活动',release:'网站更新',tool:'新工具'};
const kindName=k=>types[k]||'AI 漫画';
const safeLink=s=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.password&&!u.username?esc(u.href):''}catch{return ''}};
const dateText=t=>new Date(t).toLocaleDateString('zh-CN',{month:'short',day:'numeric'});
const send=(op,x)=>Backend.send(op,{request:uid(),...x});
const current=r=>r.draft||r.released;
const findRow=id=>library.rows.find(x=>current(x).id===id);
const destination=b=>(b.kind==='comic'?'#book/':'#post/')+b.id;
const empty=text=>`<p class="quiet">${text}</p>`;
const selectOptions=(data,value)=>Object.entries(data).map(([key,title])=>`<option value="${esc(key)}" ${key===value?'selected':''}>${esc(title)}</option>`).join('');
function who(){
  $('#identity').innerHTML=Backend.preview?`<select id="persona" aria-label="模拟身份">${selectOptions(Backend.profiles,state.actor)}</select>`:
   `<a class="muted" href="${Backend.home}">主站 ↗</a>`;
  bind('#persona',el=>{
    if(cleanup()===false){el.value=state.actor;return}
    cleanup=()=>{};Backend.change(el.value);
    if(['edit','read','book','post','compose','admin','desk','lab'].includes(location.hash.slice(1).split('/')[0]))location.hash='home';
    else route();
  },'change');
}
function updates(limit){
  const lines=[];
  for(const {released:b} of library.rows){
    if(!b)continue;
    const comic=b.kind==='comic';
    if(comic)for(const c of b.chapters)lines.push({kind:'新章节',title:b.title+' · '+c.title,at:c.published,url:'#read/'+b.id+'/'+c.id});
    else lines.push({kind:kindName(b.kind),title:b.title,at:b.published,url:destination(b)});
  }
  if(Backend.preview)lines.push({kind:'实验开放',title:'Alpha 0.5 · 创作、贡献与练习联动',url:'#report'});
  lines.push({kind:'网站更新',title:'Alpha 0.3.1 · 双作者档案与成员目录',at:'2026-12-25T12:00:00Z',url:Backend.archive});
  return lines.sort((a,b)=>Date.parse(b.at||0)-Date.parse(a.at||0)).slice(0,limit).map(x=>`<a class="news" href="${x.url}"><small>${esc(x.kind)}</small><b>${esc(x.title)}</b><span>${x.at?dateText(x.at):'本轮'}　↗</span></a>`).join('');
}
function home(){
  main.innerHTML=`<div class="hero"><small><i></i> JNX　 /　 ${Backend.preview?'ALPHA 0.5　·　本机模拟':'STUDIO'}</small>
    <h1>创作空间<span>.</span></h1><p>${state.owner?'写下想法，整理作品。':'阅读作品，参与共同创作。'}</p>
    <div class="bar">${state.owner?'<a class="cta" href="#compose/new">＋ 新建内容</a>':''}<a class="sub" href="#comics">进入漫画馆　↗</a></div></div>
    <div class="row"><strong>工作台</strong><a class="muted" href="#desk">我的手记　${state.notes.length}　↗</a></div>
    <div class="grid tiles">${tile('#archive','paper','01　/　LIBRARY','创作档案','文章与影像')}
    ${tile('#contribute','relay','02　/　RELAY','贡献中心','建议与协作')}
    ${tile('#lab','blue','03　/　JAVA','Code Lab','调试与练习')}
    ${tile('#points','orbit','04　/　CREDIT','积分中心',state.balance+' 可用积分')}</div>
    <section class="panel section"><div class="row"><h2>最近更新</h2><a class="muted" href="#updates">查看全部　→</a></div>${updates(4)}</section>
    <footer>${Backend.preview?'本机模拟 · 仅用测试图，不上传云端':'JNX · 创作空间'}<a href="${Backend.home}">${Backend.preview?'0.3.1 冻结版':'首页'} ↗</a></footer>`;
}
function archive(filter){
 const categories={all:'全部',...types};
 const rows=library.rows.filter(r=>current(r).kind!=='comic');
 main.innerHTML=heading('ARCHIVE','写作档案')+`<div class="grid tiles">
   ${tile('#comics','paper','JNX　/　漫画馆','AI 漫画馆','系列与章节')}
   ${tile(Backend.archive+'?shelf=taste','blue','蒋文涛　/　原档案','蒋文涛写作档案','寻味之旅 ↗')}</div>
   <div class="bar section"><a class="link" href="${Backend.archive}">双作者原档案 ↗</a><a class="muted" href="${Backend.archive}?shelf=essays">蒋文涛 · 非系列随笔 ↗</a></div>
   <section class="section panel"><div class="row"><h2>JNX 写作档案</h2>${state.owner?'<a href="#compose/new" class="cta">＋ 新建内容</a>':''}</div>
   <div class="bar"><select aria-label="内容分类" id="filter">${selectOptions(categories,filter)}</select>
   <input class="grow" id="search" placeholder="搜索标题或简介"></div><div id="catalog"></div></section>`;
 function search(){
  const match=rows.filter(r=>{const b=current(r);return ($('#filter').value==='all'||b.kind===$('#filter').value)&&(b.title+' '+b.intro).toLowerCase().includes($('#search').value.toLowerCase())});
  $('#catalog').innerHTML=match.map(r=>{
    const b=current(r);
    return `<a class="news" href="${destination(b)}"><small>${kindName(b.kind)}</small><b>${esc(b.title)}</b><span>${r.released?(r.released.rev===b.rev?'已发布':'新草稿'):'草稿'}　↗</span></a>`
  }).join('')||empty('这个分类暂时没有内容。');
 }
 search();bind('#filter',search,'change');bind('#search',search,'input');
}
function post(r){
 const b=current(r);
 main.innerHTML=heading('JNX　/　'+kindName(b.kind),b.title,'archive','写作档案')+`<article class="panel story">
   <div class="bar"><small>JNX　 ·　${r.released?.rev===b.rev?'已发布':'作者草稿'}</small>
   ${state.owner?`<a class="link" href="#compose/${b.id}">编辑作品</a>`:''}</div>
   <p>${esc(b.intro)}</p>${b.cover?picture(b.cover,false):''}<div class="prose">${esc(b.body)}</div>
   ${safeLink(b.link)?`<a class="link" rel="noopener noreferrer" target="_blank" href="${safeLink(b.link)}">${b.kind==='video'?'打开原视频':'打开关联链接'} ↗</a>`:''}
   ${r.released?`<div class="item"><a class="link" href="#contribute/${b.id}">提交作品反馈 →</a></div>`:''}</article>`;
 images();
}
function compose(row){
 const b=row?structuredClone(row.draft):{id:uid(),rev:0,kind:'essay',title:'',body:'',intro:'',cover:'',chapters:[]};
 let dirty=false,locked=false;
 const hash=location.hash;
 main.innerHTML=heading('PUBLISH　 /　 JNX',row?'编辑内容':'新建内容','archive','创作档案')+
 `<fieldset class="panel"><div class="row"><select id="kind" aria-label="内容类型" ${row?'disabled':''}>${selectOptions(types,b.kind)}</select>
 <a class="link" href="#edit/new">新建漫画系列 ↗</a></div>
 <label>标题<input id="title" maxlength="80" value="${esc(b.title)}"></label>
 <label>简介<input id="intro" maxlength="900" value="${esc(b.intro)}"></label>
 <label>正文<textarea rows="10" id="body" maxlength="60000" placeholder="分段输入，保留换行。">${esc(b.body)}</textarea></label>
 <label>原视频或资料链接<input id="url" type="url" placeholder="安全网页链接，视频不托管在本站" value="${esc(b.link)}"></label>
 <div class="bar"><label class="sub">选择封面或图片<input id="asset" type="file" hidden accept="image/jpeg,image/webp,image/png"></label>
 <div id="thumb">${b.cover?picture(b.cover):''}</div><button id="remove">清除封面</button></div>
 <div class="bar dock"><button data-save="save">保存草稿</button><button data-save="publish" class="cta">${Backend.preview?'模拟发布':'发布'}</button>${row?.released?'<button data-save="hide">撤回发布</button>':''}</div>
 <p>发布后自动进入最近更新，撤回后保留草稿。${Backend.preview?'仅在此浏览器生效。':''}</p></fieldset>`;
 images();
 const warn=e=>{if(dirty||locked){e.preventDefault();e.returnValue=true}};
 addEventListener('beforeunload',warn);
 cleanup=()=>{
   if(locked||dirty&&!confirm('离开将放弃未保存的内容，继续吗？')){history.replaceState(null,'',hash);return false}
   removeEventListener('beforeunload',warn);
 };
 bind('fieldset input,fieldset textarea,#kind',()=>dirty=true,'input');
 bind('#remove',()=>{b.cover='';dirty=true;$('#thumb').innerHTML=''});
 bind('#asset',async el=>{
   const f=el.files[0];if(!f)return;locked=$('fieldset').disabled=true;
   try{b.cover=await Store.upload(f,await thumbnail(f));$('#thumb').innerHTML=picture(b.cover);images();dirty=true}
   finally{el.value='';locked=$('fieldset').disabled=false}
 },'change');
 bind('[data-save]',async el=>{
   const act=el.dataset.save;
   Object.assign(b,{title:$('#title').value.trim(),intro:$('#intro').value,body:$('#body').value,link:$('#url').value.trim(),kind:$('#kind').value});
   Rules.check(b.title,'请填写标题');
   Rules.check(!b.link||safeLink(b.link),'请使用有效的 HTTPS 链接');
   if(act==='publish'){
     Rules.check(b.kind!=='video'||b.link,'请填写原视频链接');
     Rules.check(b.kind!=='photo'||b.cover,'请选择图片');
     Rules.check(['video','photo'].includes(b.kind)||b.body.trim(),'请填写正文');
   }
   locked=$('fieldset').disabled=true;
   try{await Store.save(b,act);dirty=false;location.hash='post/'+b.id;toast('已保存')}
   finally{locked=$('fieldset').disabled=false}
 });
}
function report(){
 main.innerHTML=heading('ALPHA 0.5','版本记录')+`<section class="panel story">
 <h2>从发布到反馈</h2><p>站主发布章节和作品后，最近更新自动出现入口。成员可从作品提交反馈，复核后按当天余量记账。</p>
 <h2>个人手记与团队贡献</h2><p>私人代码现场和阅读书签留在手记。只有主动填写的证据进入贡献中心，接力需指定同伴确认，再由第三方复核。</p>
 <h2>积分和练习</h2><p>在积分中心兑换练习提示，回到 Code Lab 使用。旧积分和小游戏得分不转入新账。${Backend.preview?"模拟视角共享当前浏览器，请勿输入真实用户信息。":""}</p></section>`;
}
async function route(){
 if(cleanup()===false)return;
 cleanup=()=>{};observer?.disconnect();
 const [path,id,chapter]=location.hash.slice(1).split('/');
 const n=++pageID;
 document.body.className='';main.innerHTML='<p>正在载入…</p>';scrollTo(0,0);
 try{
   const needBooks=['home','','archive','comics','compose','edit','read','book','post','contribute','updates'].includes(path);
   const focus=['book','edit','read','post','compose'].includes(path)&&Rules.uuid(id)?id:null;
   const data=await Promise.all([Backend.state(path),needBooks?Store.list(focus):{rows:[]}]);
   if(n!==pageID)return;
   [state,library]=data;who();
   const r=findRow(id),b=r&&current(r);
   if(path==='comics')shelf(state.owner,library.rows.filter(x=>current(x).kind==='comic'));
   else if(path==='edit'&&state.owner&&(id==='new'||b?.kind==='comic'))editor(r);
   else if(path==='book'&&b?.kind==='comic')detail(state.owner,b);
   else if(path==='read'&&b?.kind==='comic'){document.body.className='reading';reader(b,chapter)}
   else if(path==='post'&&b&&b.kind!=='comic')post(r);
   else if(path==='compose'&&state.owner&&(id==='new'||(r&&b.kind!=='comic')))compose(r);
   else if(path==='updates')main.innerHTML=heading('CHANGELOG','最近更新')+'<section class="panel">'+updates()+'</section>';
   else if(path==='admin'&&state.owner)admin();
   else if(['archive','lab','desk','contribute','points','report'].includes(path))({archive,lab,desk,contribute,points,report})[path](id);
   else home();
 }catch(e){
   document.body.className='';main.innerHTML=`<section class="panel"><h2>暂时无法打开</h2><p>${esc(e.message)}</p><a class="link" href="${Backend.home}">返回首页 ↗</a>　<button id="reload">重试</button></section>`;
   bind('#reload',route);
 }
}
addEventListener('hashchange',route);
addEventListener('DOMContentLoaded',route);
