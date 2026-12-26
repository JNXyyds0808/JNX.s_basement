const searchParams=new URLSearchParams(location.search);
const collections=[{id:'jnx',name:'JNX'},{id:'wentao',name:'蒋文涛'}];
const collectionLabel=owner=>owner.id==='jnx'?'JNX 写作档案':'蒋文涛写作档案';
const sections = [
  {id:'comics', owner:'jnx', name:'AI 漫画', icon:'image'},
  {id:'notes', owner:'jnx', name:'日常随笔', icon:'edit'},
  {id:'works', owner:'jnx', name:'完成作品', icon:'book'},
  {id:'taste', owner:'wentao', name:'寻味之旅', icon:'location'},
  {id:'essays', owner:'wentao', name:'非系列随笔', icon:'journal'},
];
const target = sections.find(item => item.id === searchParams.get('shelf'));
const hashParams = new URLSearchParams(location.hash.slice(1));
const linked = ['owner','id','article','q'].some(key=>searchParams.has(key)||hashParams.has(key));
const sourceGroup=searchParams.get('source');
const fromCategory=['create','connect','life'].includes(sourceGroup);
const sourceSuffix=fromCategory?'&source='+sourceGroup:'';
const oldPage = searchParams.get('shelf') === 'legacy';
const shelves = document.querySelector('#shelves');
function directory() {
  if (fromCategory) {
    const back=document.querySelector('.return');
    back.href='category.html?group='+sourceGroup;
    back.textContent='← 返回上一级';
  }
  for (const owner of collections) {
    const panel = document.createElement('section');
    panel.className = 'collection';
    panel.dataset.owner = owner.id;
    panel.innerHTML = '<div class="spine"><h2>'+collectionLabel(owner)+'</h2></div>';
    for (const item of sections.filter(item=>item.owner===owner.id)) {
      const link = document.createElement('a');
      link.className = 'shelf-link';
      link.href = 'archive.html?shelf='+item.id+sourceSuffix;
      link.innerHTML = lineIcon(item.icon)+'<strong>'+item.name+'</strong>'+lineIcon('next');
      panel.append(link);
    }
    shelves.append(panel);
  }
  const all=document.createElement('a');
  all.className='return archive-old';
  all.href='archive-reader.html';
  all.textContent='蒋文涛 · 全部档案与历史文章 ↗';
  shelves.after(all);
}
if(target?.owner==='wentao'||(!target&&linked)){
  location.replace('archive-reader.html'+location.search+location.hash);
}else if(target){
  const back=document.querySelector('.return');
  back.href='archive.html'+(fromCategory?'?source='+sourceGroup:'');
  back.textContent='← 返回写作档案';
  document.querySelector('h1').textContent=target.name;
  shelves.classList.add('inside');
  shelves.innerHTML='<section class="collection" data-owner="jnx"><div class="spine"><h2>JNX 写作档案</h2></div><p>暂无已发布作品。</p></section>';
}else directory();
