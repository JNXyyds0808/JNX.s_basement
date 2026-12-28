function reader(b,id){
  const episodes=b.chapters.filter(c=>c.pages.length);
  const chapter=episodes.find(c=>c.id===id);
  if(!chapter){location.replace('#book/'+b.id);return}
  const pages=chapter.pages,at=read(progressKey(b),{}),ep=episodes.indexOf(chapter);
  let index=at.chapter===id?Math.max(0,pages.indexOf(at.page)):0,zoom=100;
  let quality=false;
  let flip=read('flip',false),raf,alignedTop=null;
  const options=(a,fn,selected)=>a.map((item,i)=>`<option value="${i}" ${selected===i?'selected':''}>${esc(fn(item,i))}</option>`).join('');
  main.innerHTML=`<div class="readerbar bar"><a href="#book/${b.id}">← 目录</a>
    <select class="grow" id="episodes" aria-label="选择章节">${options(episodes,c=>c.title,ep)}</select>
    <button id="mode"></button><button id="whole" aria-pressed="false" title="显示完整一页">整页</button>
    <button id="less" aria-label="缩小">−</button><button id="fit" aria-label="恢复适宽">适宽</button><button id="more" aria-label="放大">＋</button></div>
    <div id="reel"></div>
    <div class="bar readerbar"><button id="prev">← 上页</button><select aria-label="页码" id="jump">${options(pages,(_,i)=>(i+1)+' / '+pages.length,index)}</select><button id="next">下页 →</button>
    ${state.owner?'<button id="quality">看原图</button>':''}<button id="bookmark">记一笔</button></div>`;
  const reel=$('#reel');
  function track(i){
    index=i;$('#jump').value=i;put(progressKey(b),{chapter:id,page:pages[i]});
    $('#prev').disabled=!i&&!ep;
    $('#next').disabled=i===pages.length-1&&ep===episodes.length-1;
    $('#next').textContent=i===pages.length-1&&ep<episodes.length-1?'下一话 →':'下页 →';
  }
  function align(){
    cancelAnimationFrame(raf);
    reel.scrollTo(0,flip?0:reel.children[index].offsetTop);
    // A short last page cannot always reach the top. Keep the explicit page
    // selection until the user actually scrolls away from this position.
    alignedTop=reel.scrollTop;
  }
  function go(i){
    if(i<0||i>=pages.length){
      const dest=episodes[ep+(i<0?-1:1)];
      if(dest)location.hash='read/'+b.id+'/'+dest.id;
      return;
    }
    track(i);
    if(flip){
      reel.innerHTML=picture(pages[i],quality);images();
    }
    align();
  }
  function paint(){
    reel.classList.toggle('flip',flip);
    $('#mode').textContent=flip?'切纵读':'切翻页';
    if(!flip){reel.innerHTML=pages.map(p=>picture(p,quality)).join('');images()}
    go(index);
  }
  function scale(n,whole=reel.classList.contains('whole')){
    zoom=Math.max(30,Math.min(250,n));reel.style.setProperty('--w',zoom+'%');
    reel.style.setProperty('--factor',zoom/100);
    reel.classList.toggle('whole',whole);
    $('#whole').setAttribute('aria-pressed',String(whole));
    $('#less').disabled=zoom===30;$('#more').disabled=zoom===250;
    $('#fit').textContent=zoom===100?'适宽':zoom+'%';
    align();
  }
  bind('#quality',el=>{
    // The author explicitly requests one full image. Never prefetch a whole series of originals.
    flip=true;
    quality=quality==='full'?false:'full';
    el.textContent=quality?'阅读图':'看原图';paint();
  });
  bind('#fit',()=>scale(100,false));
  bind('#whole',()=>scale(100,!reel.classList.contains('whole')||zoom!==100));
  bind('#more',()=>scale(zoom+(zoom<60?10:20)));
  bind('#less',()=>scale(zoom-(zoom<=60||zoom===250?10:20)));
  bind('#mode',()=>{quality=false;if($('#quality'))$('#quality').textContent='看原图';flip=!flip;put('flip',flip);paint()});
  bind('#prev',()=>go(index-1));bind('#next',()=>go(index+1));
  bind('#jump',el=>go(+el.value),'change');
  bind('#episodes',el=>location.hash='read/'+b.id+'/'+episodes[+el.value].id,'change');
  bind('#bookmark',()=>saveNote(b.title+' · '+chapter.title+' P'+(index+1),'写下你想回看的细节',location.hash,{page:pages[index]}));
  reel.onscroll=()=>{
    cancelAnimationFrame(raf);
    if(!flip)raf=requestAnimationFrame(()=>{
      if(flip||reel.scrollTop===alignedTop)return;
      alignedTop=null;
      const y=reel.scrollTop+Math.min(reel.clientHeight,reel.children[index].offsetHeight)*.4;
      let lo=0,hi=pages.length-1;
      while(lo<hi){const m=Math.ceil((lo+hi)/2);if(reel.children[m].offsetTop<=y)lo=m;else hi=m-1}
      if(lo!==index)track(lo);
    });
  };
  const keys=e=>{if(e.target.tagName!=='SELECT'&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();go(index+(e.key==='ArrowLeft'?-1:1))}};
  addEventListener('keydown',keys);
  let x;
  reel.ontouchstart=e=>x=e.touches.length===1?e.touches[0].clientX:null;
  reel.ontouchend=e=>{if(flip&&zoom<=100&&x!=null){const diff=x-e.changedTouches[0].clientX;if(Math.abs(diff)>65)go(index+Math.sign(diff))}};
  cleanup=()=>{removeEventListener('keydown',keys);cancelAnimationFrame(raf)};
  paint();
}
