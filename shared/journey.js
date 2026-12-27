// Short, validated paths preserve an entry point through reload, new tab and browser back.
(()=>{
 const base=new URL('../',document.currentScript.src);
 const allowed=new Set(['','index.html','ai/','code-lab.html','hub/','events/','inbox/','moments/','points/','members.html','category.html','archive.html','archive-reader.html','profile/','settings/','chat/','legacy.html','christmas/']);
 allowed.add('pgn/');
 allowed.add('assistant/');
 // Pages serves named HTML files directly. Sites redirects the same documents to clean paths.
 const path=u=>{
   const name=u.pathname.slice(base.pathname.length);
   if(allowed.has(name))return name;
   if(allowed.has(name+'.html'))return name+'.html';
   if(allowed.has(name+'/'))return name+'/';
   return name;
 };
 const safe=u=>u.origin===base.origin&&!u.username&&!u.password&&u.pathname.startsWith(base.pathname)&&allowed.has(path(u));
 function target(value){
   const u=new URL(value,base);
   if(!safe(u))throw Error('无法打开该页面');
   return u;
 }
 function clean(u){
   const sensitive=/^(?:access_token|refresh_token|provider_token|provider_refresh_token|token_hash|token|code|error_description|id_token)$/i;
   for(const k of [...u.searchParams.keys()])if(sensitive.test(k))u.searchParams.delete(k);
   if([...new URLSearchParams(u.hash.slice(1)).keys()].some(k=>sensitive.test(k)))u.hash='';
   return u;
 }
 function source(hash){
   const u=clean(new URL(location.href));
   u.searchParams.delete('via');
   if(!path(u)||path(u)==='index.html'){
     u.search='';u.hash=['#catalog','#workbench'].includes(hash)?hash:document.querySelector('#catalog')?.getBoundingClientRect().top<innerHeight*.65?'catalog':'workbench';
   }
   return path(u)+u.search+u.hash;
 }
 function trail(){
   try{
     const list=JSON.parse(new URL(location.href).searchParams.get('via')||'[]');
     if(!Array.isArray(list)||list.length>8)return [];
     return list.filter(x=>typeof x==='string'&&x.length<=460&&safe(new URL(x,base))&&!new URL(x,base).searchParams.has('via')).map(x=>{
       const u=clean(new URL(x,base));return path(u)+u.search+u.hash;
     });
   }catch{return []}
 }
 function withTrail(u,list){
   u.searchParams.delete('via');
   if(list.length)u.searchParams.set('via',JSON.stringify(list.slice(-8)));
   return u.href;
 }
 const self=()=>new URL(location.href);
 const home=()=>target('#workbench').href;
 function link(to,hash){
   const u=target(to),stack=trail(),from=source(hash),name=path(u)+u.search+u.hash;
   // A documented parent already on the path is a return, not another layer.
   const pos=stack.lastIndexOf(name);
   if(pos>=0)return withTrail(u,stack.slice(0,pos));
   if(from!==name&&safe(self())&&from.length<=460)stack.push(from);
   return withTrail(u,stack);
 }
 function back(fallback='#workbench'){
   const list=trail(),prev=list.pop();
   return prev?withTrail(target(prev),list):target(fallback).href;
 }
 function label(){
   const p=new URL(back()),slug=path(p);
   if(slug==='hub/'){
     const titles={manage:'管理主页',comics:'漫画馆',book:'系列详情',archive:'创作档案',desk:'手记',updates:'最近更新',lab:'Java 练习',contribute:'贡献中心',admin:'积分规则'};
     return titles[p.hash.slice(1).split('/')[0]]||'创作空间';
   }
   return ({'category.html':'分类目录','members.html':'成员目录','ai/':'AI 互动','events/':'活动中心','inbox/':'系统邮箱','moments/':'动态中心','points/':'积分中心','archive.html':'写作档案','profile/':'资料','settings/':'设置','chat/':'聊天','code-lab.html':'Code Lab'})[slug]||'首页';
 }
 function parent(el,fallback){
   if(!el)return;
   el.href=back(fallback);
   el.textContent='← 返回'+(!trail().length&&fallback?'上一级':label());
 }
 const api={link,back,label,home,parent,has:()=>!!trail().length,replace:to=>withTrail(target(to),trail())};
 window.Jnx=window.Jnx||{};
 window.Jnx.journey=api;
 document.addEventListener('DOMContentLoaded',()=>{
   for(const a of document.querySelectorAll('nav a[href]')){
     const u=new URL(a.href);
     if(safe(u)&&['chat/','profile/','settings/'].includes(path(u))&&!u.search){
       a.href=link(u.href);
     }
   }
   document.querySelectorAll('a[data-return]').forEach(a=>parent(a));
   document.querySelectorAll('[data-destination]').forEach(a=>a.href=link(a.dataset.destination));
   if(document.querySelector('.courtyard-home'))parent(document.querySelector('.courtyard-home'));
   if(trail().length)parent(document.querySelector('a.home-link'));
 });
})();
