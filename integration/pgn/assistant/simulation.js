// Deliberately excluded from the candidate. Memory only, with external requests
// blocked by the preview document's CSP. No real folders or photos.
(()=>{
 if(!document.documentElement.hasAttribute('data-demo'))return;
 const now=Date.now();
 const rows=['street','shop-exterior','street'].map((category,i)=>({
  id:crypto.randomUUID(),version:1,created:new Date(now-(i+1)*360000).toISOString(),status:'queued',mine:false,
  info:{category,targets:['B-3BB83D6C7D'],lon:-73.7264,lat:40.7876,heading:i?90:0,headingKind:'approximate',
    note:['演练素材 · 车站附近的路口，记录正面和两侧。','演练素材 · 商铺外立面，未拍摄室内。','演练素材 · 站位不确定，可以试试「报告异常」。'][i]},
  files:Array.from({length:i?1:2},(_,k)=>({id:crypto.randomUUID(),label:'色卡 '+(k+1)+'.png'}))
 }));
 const notice=document.getElementById('demo-note');
 notice.insertAdjacentHTML('afterend',`<p><label>演练身份　<select id="demo-role">
  <option value="assistant">Dot · 归档助手</option><option value="owner">站主 · 复核</option><option value="member">未授权成员</option>
  </select></label></p>`);
 const choose=document.getElementById('demo-role');
 let role=choose.value;
 const allowed=t=>role==='owner'||(role==='assistant'&&t.mine&&Date.parse(t.expires)>Date.now());
 const later=fn=>setTimeout(fn,0);
 const fill=()=>{
  const folder=document.getElementById('folder');
  if(folder&&!folder.dataset.sample){
   folder.value='PGN_Demo_'+document.querySelector('[aria-pressed=true][data-task]').dataset.task.slice(0,8);
   folder.dataset.sample='yes';folder.readOnly=true;
   folder.insertAdjacentHTML('afterend','<small>已填入演练编号。填写下方说明后提交，再切换为站主复核。</small>');
  }
  const link=document.getElementById('drive');
  if(link)link.replaceWith('演练编号已收到，未访问实际 Drive。');
 };
 new MutationObserver(fill).observe(document.getElementById('detail'),{childList:true,subtree:true});
 const api={
  ready(fn){choose.onchange=()=>{role=choose.value;fn()};later(fn)},
  async call(op,b={}){
   if(op==='list'){
    const visible=role==='member'?[]:role==='owner'?rows:rows.filter(t=>['queued','working'].includes(t.status));
    return {role,rows:visible.map(t=>allowed(t)?structuredClone(t):{...t,info:{category:t.info.category},files:[],nfiles:t.files.length})};
   }
   const t=rows.find(t=>t.id===b.id);
   if(!t||t.version!==b.version)throw Error();
   if(role==='assistant'&&op==='claim'&&(t.status==='queued'||Date.parse(t.expires)<=Date.now())){
    t.status='working';t.mine=true;t.expires=new Date(Date.now()+1800000).toISOString();
   }else if(role==='assistant'&&allowed(t)&&t.status==='working'&&['submit','issue'].includes(op)){
    t.folder=b.folder;t.status=op==='submit'?'review':'exception';t.note=b.note;t.mine=false;t.expires=null;
   }else if(role==='owner'&&op==='decide'&&['review','exception'].includes(t.status)){
    t.status=b.result;t.review=b.review;
    if(t.status==='queued'){t.note=null;t.folder=null}
   }else throw Error();
   t.version++;return true;
  },
  async photo(id,file){
   const row=rows.find(t=>t.id===id);
   if(!row||!allowed(row))throw Error();
   const chart=document.createElement('canvas');chart.width=840;chart.height=480;
   const ctx=chart.getContext('2d');ctx.fillStyle='#122f33';ctx.fillRect(0,0,840,480);
   ['#20614d','#71b1a9','#f7e9c5','#d49967','#a44e39'].forEach((c,i)=>{ctx.fillStyle=c;ctx.fillRect(32+156*i,32,151,290)});
   ctx.fillStyle='#fffdf5';ctx.font='600 32px system-ui';ctx.fillText('PGN　/　合成测试色卡　·　非实景',32,385);
   ctx.font='20px monospace';ctx.fillText('PRIVATE REHEARSAL    '+file.slice(0,8),32,438);
   return new Promise(resolve=>chart.toBlob(resolve,'image/png'));
  }
 };
 window.PgnDesk=Object.freeze(api);
})();
