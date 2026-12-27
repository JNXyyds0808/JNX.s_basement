// Only in isolated builds. No Supabase client, sessions or input for credentials.
(()=>{
 const root=new URL('../',document.currentScript.src);
 const route=to=>new URL(to||'./',root).href;
 const account=()=>({status:'ready',userId:'pgn-test',profile:{display_name:'小满'}});
 const defaults={pins:['pgn','archive','community','christmas'],environment:{environment:'lake',night:false}};
 window.Jnx={route,account,pinLimit:4,watch(){},read(key){
    try{return JSON.parse(sessionStorage.getItem('pgn-preview:'+key))??defaults[key]}catch{return defaults[key]}
   },write(key,v){try{sessionStorage.setItem('pgn-preview:'+key,JSON.stringify(v));return true}catch{return false}},
   hub:{rpc:async()=>({data:{owner:false}})},six:{call:async()=>({unclaimed:0})}};
 document.addEventListener('DOMContentLoaded',()=>{
   const btn=document.querySelector('.alpha-login');
   if(btn){btn.textContent='预演';btn.disabled=true}
   const greet=document.querySelector('.greeting');
   if(greet)greet.textContent='街景计划 · 私有预演';
   document.querySelector('.account-panel')?.remove();
   document.addEventListener('click',e=>{
     const a=e.target.closest('a[href]');if(!a)return;
     const u=new URL(a.href);
     if(u.origin===root.origin&&u.pathname.startsWith(root.pathname)&&!['','index.html','events/','category.html','pgn/','pgn/sources.html'].includes(u.pathname.slice(root.pathname.length))){
       e.preventDefault();
       const msg=document.createElement('div');msg.className='limited-preview';msg.setAttribute('role','status');
       msg.textContent='本次预演仅开放街景计划和活动中心';document.body.append(msg);
       setTimeout(()=>msg.remove(),2300);
     }
   },true);
 });
})();
