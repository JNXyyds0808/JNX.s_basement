const find = document.querySelector('#find');
let people=[];
const list = document.querySelector('#directory');
const params = new URLSearchParams(location.search);
find.value = params.get('q') || '';
setIcon(document.querySelector('#glass'), 'search');
const fromGroup = ['create','connect','life'].includes(params.get('source'));
if (fromGroup) document.querySelector('#back').href = 'category.html?group='+params.get('source');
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
  return initial(a.name).localeCompare(initial(b.name),'en') ||
    collator.compare(a.name,b.name) || a.id.localeCompare(b.id);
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
function renderDirectory() {
  const query=normalizeName(find.value);
  const rows=people
    .filter(user=>normalizeName(user.name).includes(query)).sort(order);
  list.replaceChildren();
  document.querySelector('#total').textContent='A–Z　·　'+rows.length+' 位成员';
  document.querySelector('#empty').hidden=rows.length>0;
  for (const user of rows) {
    const li=document.createElement('li');
    const a=document.createElement('a');
    const link=new URL(Jnx.route('profile/'));
    link.searchParams.set('from','members');
    if(find.value)link.searchParams.set('q',find.value);
    if(fromGroup)link.searchParams.set('source',params.get('source'));
    link.searchParams.set('member',user.id);
    a.href=link.href;
    a.className='person';
    a.id='person-'+user.id;
    const avatar=document.createElement('span');
    avatar.className='avatar '+user.tone;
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
    name.textContent=user.name;
    if(user.id===Jnx.account().userId)name.append(Object.assign(document.createElement('small'),{textContent:'我'}));
    a.append(avatar,name);
    a.append(activity(user));
    a.insertAdjacentHTML('beforeend',lineIcon('next'));
    li.append(a);
    list.append(li);
  }
}
find.addEventListener('input',renderDirectory);
let request=0;
async function refresh(){
 const revision=++request;
 const notice=document.querySelector('#notice');
 if(!Jnx.account().userId){
   people=[];renderDirectory();find.disabled=true;
   document.querySelector('#empty').hidden=true;
   notice.textContent=Jnx.account().status==='loading'?'正在验证会话…':'请先登录后查看成员目录。';
   return;
 }
 find.disabled=false;
 try{
   const result=await Jnx.roster();
   if(revision!==request)return;
   people=result;renderDirectory();
   notice.textContent='最近活动来自账号心跳，不代表当前在线。';
 }catch{
   if(revision!==request)return;
   people=[];renderDirectory();notice.textContent='成员目录暂不可用。';
 }
}
Jnx.watch(['profile'],refresh);
setInterval(()=>{if(!document.hidden && Jnx.account().userId)refresh()},90000);
refresh();
