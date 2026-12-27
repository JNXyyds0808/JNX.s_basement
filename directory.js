const find = document.querySelector('#find');
let people=[];
const list = document.querySelector('#directory');
const params = new URLSearchParams(location.search);

const sortMode=document.querySelector('#view');
sortMode.value=params.get('sort')==='recent'?'recent':'name';
// A search may include a private alias. Keep the text out of URLs and return trails.
const filterKey='jnx06:member-search';
let filterOwner=null;
function saveDirectoryState() {
  if(!filterOwner || filterOwner!==Jnx.account().userId)return;
  const url=new URL(location.href);
  url.searchParams.delete('q');
  if(sortMode.value==='recent')url.searchParams.set('sort','recent');
  else url.searchParams.delete('sort');
  try {
    if(find.value){
      const token=url.searchParams.get('filter')||crypto.randomUUID();
      sessionStorage.setItem(filterKey,JSON.stringify({owner:filterOwner,token,text:find.value}));
      url.searchParams.set('filter',token);
    }else{
      url.searchParams.delete('filter');
      sessionStorage.removeItem(filterKey);
    }
  }catch{
    url.searchParams.delete('filter');
  }
  if(url.href!==location.href)history.replaceState(history.state,'',url);
}
function restoreDirectoryState(userId) {
  filterOwner=userId;
  const url=new URL(location.href);
  find.value=(url.searchParams.get('q')||'').slice(0,80);
  try {
    const saved=JSON.parse(sessionStorage.getItem(filterKey));
    if(saved?.owner===userId && saved.token && saved.token===url.searchParams.get('filter')){
      find.value=saved.text;
    }
  }catch{ /* Search remains available without session storage. */ }
  saveDirectoryState();
}
function updateDirectory() {
  saveDirectoryState();
  renderDirectory();
}
sortMode.onchange=updateDirectory;
find.addEventListener('input',updateDirectory);
setIcon(document.querySelector('#glass'), 'search');
const fromGroup = ['create','connect','life'].includes(params.get('source'));
const back=document.querySelector('#back');
if(Jnx.journey.has())Jnx.journey.parent(back);
else if(fromGroup){
  back.href=Jnx.route('category.html?group='+params.get('source'));
  back.textContent='← 返回分类目录';
}
const collator = new Intl.Collator('zh-Hans-CN-u-co-pinyin', {sensitivity:'base', numeric:true});
const normalizeName = name => name.normalize('NFKC').trim().toLocaleLowerCase();
// Merge Han names into Latin initial groups, then use the platform's pinyin collation.
function initial(name) {
  const first = [...normalizeName(name)][0] || '';
  if (!/\p{Script=Han}/u.test(first)) return first;
  const letters = 'abcdefghjklmnopqrstwxyz';
  const starts = [...'阿八嚓咑妸发旮哈讥咔垃妈拿噢啪期然撒塌挖昔压匝'];
  let pos=0;
  while (pos+1<starts.length && collator.compare(first,starts[pos+1])>=0) pos++;
  return letters[pos];
}
function order(a,b) {
  const first=a.alias||a.name,second=b.alias||b.name;
  return initial(first).localeCompare(initial(second),'en') ||
    collator.compare(first,second) || a.id.localeCompare(b.id);
}

function activity(user) {
  const last=Date.parse(user.last);
  const valid=Number.isFinite(last)&&last<=Date.now();
  const node=document.createElement(valid?'time':'span');
  node.className='when';
  node.textContent='暂无活动记录';
  if(valid){
    node.dateTime=new Date(last).toISOString();
    const mins=Math.floor((Date.now()-last)/60000);
    node.textContent='最近活动 '+(mins<1?'刚刚':mins<60?mins+' 分钟前':mins<1440?Math.floor(mins/60)+' 小时前':Math.floor(mins/1440)+' 天前');
  }
  return node;
}
function lastActive(user,now){
  const time=Date.parse(user.last);
  return Number.isFinite(time)&&time<=now?time:-Infinity;
}
function renderDirectory() {
  const now=Date.now();
  const recent=sortMode.value==='recent';
  sortMode.disabled=find.disabled=!Jnx.account().userId;
  const query=normalizeName(find.value);
  const rows=people
    .filter(user=>!query||[user.name,user.alias,user.username&&'@'+user.username]
      .some(value=>value&&normalizeName(value).includes(query)))
    .sort(recent?(a,b)=>lastActive(b,now)-lastActive(a,now)||order(a,b):order);
  list.replaceChildren();
  document.querySelector('#total').textContent=(recent?'最近活跃':'A–Z')+'　·　'+rows.length+' 位成员';
  document.querySelector('#empty').hidden=rows.length>0;
  for (const user of rows) {
    const li=document.createElement('li');
    const a=document.createElement('a');
    a.href=Jnx.journey.link('profile/?member='+encodeURIComponent(user.id));
    a.className='person';
    a.id='person-'+user.id;
    const avatar=document.createElement('span');
    avatar.className='avatar '+(user.tone||'');
    avatar.textContent=user.mark;
    if(user.image){
      const image=new Image(46,46);
      image.alt='';image.loading='lazy';
      image.onerror=()=>avatar.textContent=user.mark;
      image.src=user.image;
      avatar.replaceChildren(image);
    }
    avatar.setAttribute('aria-hidden','true');
    const name=document.createElement('strong');
    name.textContent=user.alias||user.name;
    if(user.alias){
      const handle=document.createElement('small');
      handle.textContent=user.username?'@'+user.username:user.name;
      name.append(handle);
      name.title=user.name;
    }
    if(user.id===Jnx.account().userId)name.append(Object.assign(document.createElement('small'),{textContent:'我'}));
    a.append(avatar,name);
    a.append(activity(user));
    a.insertAdjacentHTML('beforeend',lineIcon('next'));
    li.append(a);
    list.append(li);
  }
}
let request=0;
async function refresh(){
  const revision=++request;
  const notice=document.querySelector('#notice');
  const {userId,status}=Jnx.account();
  if(!userId){
    people=[];
    find.value='';
    filterOwner=null;
    if(status==='guest'||status==='expired'){
      try{sessionStorage.removeItem(filterKey)}catch{}
    }
    renderDirectory();
    document.querySelector('#empty').hidden=true;
    notice.textContent=status==='loading'?'正在验证会话…':'请先登录后查看成员目录。';
    return;
  }
  if(filterOwner!==userId){
    people=[];
    restoreDirectoryState(userId);
    renderDirectory();
    document.querySelector('#empty').hidden=true;
    notice.textContent='正在读取成员目录…';
  }
  try{
    const [result,aliases]=await Promise.all([
      Jnx.roster(),
      Jnx.six?.call('aliases').catch(()=>null)
    ]);
    if(revision!==request||Jnx.account().userId!==userId)return;
    people=result.map(user=>({...user,alias:aliases?.names?.[user.id]}));
    renderDirectory();
    notice.textContent='最近活动来自账号心跳，不代表当前在线。'+(aliases?'':' 私人备注暂不可用。');
  }catch{
    if(revision!==request||Jnx.account().userId!==userId)return;
    people=[];
    renderDirectory();
    document.querySelector('#empty').hidden=true;
    notice.textContent='成员目录暂不可用。';
  }
}
Jnx.watch(['profile'],refresh);
setInterval(()=>{if(!document.hidden && Jnx.account().userId)refresh()},90000);
window.addEventListener('pageshow',event=>{if(event.persisted)refresh()});
refresh();
