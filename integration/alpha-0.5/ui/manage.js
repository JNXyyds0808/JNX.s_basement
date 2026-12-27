'use strict';
function selectView(raw,books){
  const managing=raw.owner===true&&JnxManagement.active(raw.actor);
  const mode=$('#manage-bar');
  mode.hidden=!managing;
  document.querySelector('.hub-nav').hidden=!!managing;
  ownerAlerts.sync(managing?raw:null);
  if(managing)return [raw,books];
  if(!raw.owner)return [raw,books];
  // A draft may differ from the currently published version of the same work.
  const visible=books.rows.filter(row=>row.released).map(({released})=>({released}));
  return [{...raw,owner:false,siteOwner:true,judge:false,reviewers:[],
    cases:raw.cases.filter(c=>c.member===raw.actor||c.partner===raw.actor),
    orders:raw.orders.filter(o=>o.member===raw.actor)}, {rows:visible,owner:false}];
}
function manageHome(){
  const drafts=library.rows.filter(r=>r.draft&&r.draft.rev!==r.released?.rev).length;
  const published=library.rows.filter(r=>r.released).length;
  const row=(href,label,desc)=>`<a class="manage-item" href="#${href}"><strong>${label}</strong><span data-count="${href}">${desc}</span><b aria-hidden="true">↗</b></a>`;
  main.innerHTML=`<div class="owner-hero"><small>JNX　 /　 STUDIO</small>
    <h1>管理主页<span>.</span></h1>
    <div class="bar"><a class="cta" href="#compose/new">＋ 新建内容</a>
    <a class="sub" href="#edit/new">＋ 新建漫画</a></div></div>
    <div class="manage-grid"><section class="panel"><h2>内容管理</h2>
    <p>${published} 件已发布　·　${drafts} 件有草稿</p>
    ${row('comics','漫画馆','系列与章节') }
    ${row('archive','创作档案','文章与影像')}
    <a class="manage-item" href="../assistant/?from=manage"><strong>街景归档台</strong><span>归档与复核</span><b aria-hidden="true">↗</b></a>
    ${row('updates','最近更新','查看发布记录')}</section>
    <section class="panel"><h2>成员与积分</h2><p>贡献每日上限 ${state.config.cap} 分</p>
    <button class="manage-item" id="new-members"><strong>新注册成员</strong><span>正在读取…</span><b aria-hidden="true">↗</b></button>
    ${row('contribute','贡献复核','')}
    ${row('points','商店与奖励申请','')}
    ${row('admin','积分规则','任务与复核人')}</section></div>`;
  $('#new-members').onclick=()=>ownerAlerts.open('members');
  ownerAlerts.paint();
}
function exitManagement(){
  if(cleanup()===false)return;
  cleanup=()=>{};
  JnxManagement.clear();
  location.replace(Jnx.route());
}
document.querySelector('#leave-management').onclick=exitManagement;

// Read state is local to this browser. Pending reviews and orders are always
// derived from the authenticated queue, never dismissed by reading a message.
const ownerAlerts=(()=>{
  const dialog=document.querySelector('#owner-inbox');
  const day=86400000;
  let actor,version=0,timer,loading=false,updated=0,tab='members',snapshot,readState;
  let people=[],profileError=false,queueError=false,volatile=false;
  const key=()=> 'jnx:owner:registrations:'+actor;
  const active=()=>actor&&Jnx.account().status==='ready'&&Jnx.account().userId===actor&&JnxManagement.active(actor);
  function save(){
    try{localStorage.setItem(key(),JSON.stringify(readState))}
    catch{volatile=true}
  }
  function receipts(){
    try{
      const saved=JSON.parse(localStorage.getItem(key()));
      if(Number.isFinite(saved?.since)&&Array.isArray(saved.read))return saved;
    }catch{}
    // Do not announce every historical user when the feature is first used.
    return {since:Date.now()-day,read:[]};
  }
  function queues(){
    const read=new Set(readState.read);
    const members=people.filter(p=>p.id!==actor&&Date.parse(p.created)>=Date.now()-30*day)
      .map(p=>({...p,unread:Date.parse(p.created)>=readState.since&&!read.has(p.id)}))
      .sort((a,b)=>Number(b.unread)-Number(a.unread)||Date.parse(b.created)-Date.parse(a.created));
    const cases=snapshot.cases.filter(c=>canReviewCase(snapshot,c));
    const orders=snapshot.orders.filter(o=>o.status==='pending'&&o.member!==actor);
    const counts={members:members.filter(p=>p.unread).length,cases:cases.length,orders:orders.length};
    return {members,cases,orders,counts};
  }
  function mark(id){
    if(!active())return;
    const members=queues().members;
    readState.read=members.filter(m=>!m.unread||!id||m.id===id).map(m=>m.id);
    save();
  }
  const date=t=>new Date(t).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
  function links(items){
    const names=new Map(people.map(p=>[p.id,p.name]));
    return items.map(x=>{
      const id=encodeURIComponent(x.id);
      let title,desc,to;
      if(tab==='members'){
        title=x.name;
        desc=(x.username?'@'+x.username+' · ':'')+date(x.created)+' 注册';
        to='profile/?member='+id;
      }else{
        const review=tab==='cases';
        title=review?x.subject:x.product+' · '+x.price+' 分';
        desc=(names.get(x.member)||'成员')+' · '+(review?(categories[x.kind]||'贡献')+' · ':'')+date(x.created);
        to=review?'hub/?manage&review='+id+'#contribute':'points/?manage&order='+id+'#shop';
      }
      return `<a class="alert-entry" href="${esc(journey.link(to))}" ${x.unread?'data-unread="'+esc(x.id)+'"':''}>
        <div><strong>${esc(title)}</strong><span>${esc(desc)}</span></div>
        <b>${tab==='members'?'资料':tab==='cases'?'验收':'审核'} ↗</b></a>`;
    }).join('');
  }
  function paint(){
    if(!active())return;
    const q=queues(),count=q.counts,total=count.members+count.cases+count.orders;
    const badge=$('#manage-count');
    badge.hidden=!total;badge.textContent=total>99?'99+':String(total);
    $('#manage-alerts').setAttribute('aria-label','管理消息，'+count.members+' 位新成员未读，'+count.cases+' 项待验收，'+count.orders+' 笔兑换待审核');
    if($('#new-members')){
      $('#new-members span').textContent=profileError?'暂时无法更新':!updated?'正在读取…':count.members?count.members+' 位未读':'近 30 天 '+q.members.length+' 位';
      $('[data-count="contribute"]').textContent=count.cases+' 项待复核';
      $('[data-count="points"]').textContent=count.orders+' 项待处理';
    }
    if(!dialog.open)return;
    for(const b of $$('[data-alert-tab]')){
      const type=b.dataset.alertTab;
      b.setAttribute('aria-pressed',String(type===tab));
      b.querySelector('b').textContent=count[type]||'';
    }
    $('#read-members').hidden=tab!=='members'||!count.members;
    $('#alert-hint').textContent={members:'最近 30 天 · 已读仅在本浏览器保存',cases:'打开贡献记录，核对依据后验收。',orders:'现实奖励由你逐笔审核，打开申请不会扣分或批准。'}[tab];
    const empty={members:profileError?'暂时无法读取新成员':!updated?'正在读取…':'近 30 天没有新成员',cases:'没有待验收的贡献',orders:'暂无待审核的现实奖励兑换'};
    const list=$('#alert-list');
    const focused=list.contains(document.activeElement)?document.activeElement.href:null;
    list.innerHTML=links(q[tab])||`<p>${empty[tab]}</p>`;
    if(focused)[...list.querySelectorAll('a')].find(a=>a.href===focused)?.focus({preventScroll:true});
    $('#refresh-alerts').disabled=loading;
    $('#alert-status').textContent=[queueError?'待办未更新，请刷新重试。':'',profileError?'成员信息未更新，请重试。':'',volatile?'浏览器无法保存已读状态。':''].join('');
  }
  function open(type){
    if(!active())return;
    const counts=queues().counts;
    tab=type||['cases','orders','members'].find(k=>counts[k])||'members';
    dialog.showModal();paint();$('#alert-list').scrollTop=0;
    if(profileError||queueError||Date.now()-updated>15000)refresh();
  }
  async function refresh(initial=false){
    if(!active()||loading||document.hidden)return;
    const ticket=version;
    loading=true;$('#refresh-alerts').disabled=true;
    const [data,roster]=await Promise.allSettled([
      initial?snapshot:Backend.state('manage'),Jnx.roster({registrations:true})
    ]);
    if(ticket!==version||!active())return;
    const before=queues();
    loading=false;updated=Date.now();
    queueError=data.status==='rejected';profileError=roster.status==='rejected';
    if(!queueError){
      if(data.value.owner!==true||data.value.actor!==actor){sync(null);location.replace(Jnx.route());return}
      snapshot=data.value;
    }
    if(!profileError)people=roster.value;
    paint();
    if(!initial&&!dialog.open){
      const after=queues();
      const added=['cases','orders','members'].some(k=>{
        const old=new Set(before[k].map(r=>r.id));
        return after[k].some(r=>!old.has(r.id)&&(k!=='members'||r.unread));
      });
      if(added)toast('有新的管理消息，请点铃铛查看');
    }
  }
  function sync(data){
    ++version;clearInterval(timer);loading=false;
    if(dialog.open)dialog.close();
    if(!data||actor!==data.actor){
      people=[];updated=0;profileError=false;volatile=false;
      $('#alert-list').replaceChildren();$('#manage-count').hidden=true;
      actor=data?.actor;
      if(actor){readState=receipts();save()}
    }
    snapshot=data;queueError=false;
    if(!active())return;
    paint();refresh(true);
    timer=setInterval(()=>refresh(),60000);
  }
  document.querySelector('#manage-alerts').onclick=()=>open();
  document.querySelector('#close-alerts').onclick=()=>dialog.close();
  document.querySelector('#refresh-alerts').onclick=()=>refresh();
  document.querySelector('#read-members').onclick=()=>{mark();paint()};
  dialog.onclick=e=>{
    const link=e.target.closest('a'),button=e.target.closest('[data-alert-tab]');
    if(link){if(link.dataset.unread)mark(link.dataset.unread);dialog.close();paint()}
    if(button){tab=button.dataset.alertTab;paint();$('#alert-list').scrollTop=0}
  };
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-updated>15000)refresh()});
  addEventListener('storage',e=>{if(active()&&e.key===key()){readState=receipts();paint()}});
  return {sync,paint,open};
})();
