import {isJnxOrigin,jnxUser,jnxMessages,jnxPost,jnxHome,jnxMessageCount} from './jnx-wall.js?v=1.1';
// The private preview never reads or forwards JNX credentials.
// Local drafts are separate from the future same-origin JNX wall.
const STORAGE_KEY='snowy-winter-wall-preview-v1';
export function setupWall(dialog,onCountChange=()=>{}){
  const list=dialog.querySelector('#wallList'),form=dialog.querySelector('#wallForm'),input=dialog.querySelector('#wallInput'),notice=dialog.querySelector('#wallStatus');
  const counter=dialog.querySelector('#wallCount'),isJnx=isJnxOrigin();
  let account=null,busy=false,countInFlight=null;
  const mode=dialog.querySelector('#wallMode');
  const submit=form.querySelector?.('button[type=submit]');

  let rows=[];if(!isJnx)try{let saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]');if(Array.isArray(saved))rows=saved.filter(r=>typeof r.content==='string'&&r.content.length<=400&&typeof r.created_at==='string').slice(0,50)}catch{}
  const show=()=>{
    list.replaceChildren();
    if(!rows.length){const empty=document.createElement('p');empty.className='wallEmpty';empty.textContent='这里还没有留言。留下你的第一条冬日祝福吧。';list.append(empty);return}
    for(const r of rows){const item=document.createElement('article');item.className='wallEntry';const meta=document.createElement('div');meta.className='wallMeta';const name=document.createElement('strong');name.textContent=r.username||'本机访客';const time=document.createElement('time');time.dateTime=r.created_at;const date=new Date(r.created_at);time.textContent=Number.isNaN(+date)?'':date.toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});meta.append(name,time);const body=document.createElement('p');body.textContent=r.content;item.append(meta,body);list.append(item)}
  };
  async function refreshCount(){
    if(!isJnx){onCountChange(rows.length);return}
    if(countInFlight)return countInFlight;
    countInFlight=jnxMessageCount().then(onCountChange).catch(()=>{}).finally(()=>{countInFlight=null});
    return countInFlight;
  }
  async function refresh(){
    void refreshCount();
    if(!isJnx){show();return}
    rows=[];show();if(submit)submit.disabled=true;input.disabled=true;
    mode.textContent='正在核对 JNX 登录状态…';
    try{
      account=await jnxUser();
      if(!account){mode.replaceChildren(document.createTextNode('请先在 JNX 登录。'));const a=document.createElement('a');a.href=jnxHome;a.textContent='前往 JNX 首页';a.style.color='#e9ce9b';mode.append(a);return;}
      mode.textContent=`当前账号：${account.username} · 留言对已登录的 JNX 成员可见`;
      rows=await jnxMessages();show();input.disabled=false;if(submit)submit.disabled=false;notice.textContent='';
    }catch(e){notice.textContent=e.message||'留言服务暂时不可用。';}
  }
  input.addEventListener('input',()=>{counter.textContent=`${input.value.length}/400`});
  form.addEventListener('submit',async e=>{
    e.preventDefault();const content=input.value.trim();if(!content||content.length>400){notice.textContent='请输入 1–400 个字符。';return}
    if(isJnx){
      if(!account||busy)return;busy=true;if(submit)submit.disabled=true;
      try{await jnxPost(content);input.value='';counter.textContent='0/400';if(countInFlight)await countInFlight;await refreshCount();await refresh();notice.textContent='留言已发布。'}catch(e){notice.textContent=e.message||'发布未完成。'}finally{busy=false;if(submit&&account&&!input.disabled)submit.disabled=false}return;
    }
    rows.unshift({username:'本机访客',created_at:new Date().toISOString(),content});rows=rows.slice(0,50);
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(rows));notice.textContent='已存入本机测试留言，不会发送给其他人。'}catch{notice.textContent='已保存在当前页面，浏览器存储不可用。'}
    input.value='';counter.textContent='0/400';show();void refreshCount();
  });
  show();void refreshCount();
  if(isJnx){setInterval(()=>{if(!document.hidden)void refreshCount()},20000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshCount()})}
  return {refresh,refreshCount};
}
