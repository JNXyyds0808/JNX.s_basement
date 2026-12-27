'use strict';
(()=>{
  const one=selector=>document.querySelector(selector);
  const gate=one('#gate'),account=one('#account'),section=one('#section');
  const modal=one('#modal'),notice=one('#notice');
  const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
  const url=path=>esc(Jnx.journey.link(path));
  const num=value=>Number(value).toLocaleString('zh-CN');
  const when=date=>new Date(date).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
  const short=day=>day.slice(5).split('-').map(Number).join('/');
  const icons={
    online:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    messages:'<path d="M5 4h14q2 0 2 2v10q0 2-2 2H9l-6 3V6q0-2 2-2ZM7 9h10M7 13h6"/>',
    post:'<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="2"/><path d="m4 18 5-4 3 2 5-6 4 5"/>',
  };
  const icon=id=>`<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[id]||icons.online}</svg>`;
  const meter=(current,target,label)=>`<progress value="${Math.min(current,target)}" max="${target}" aria-label="${esc(label)}">${current} / ${target}</progress>`;
  const active=()=>['shop','contribute'].includes(location.hash.slice(1))?location.hash.slice(1):'daily';
  let data,actor=null,busy=false,loading=0,epoch=0,timer,displayed=active();
  function message(msg){
    notice.textContent=msg;notice.hidden=false;
    clearTimeout(timer);timer=setTimeout(()=>notice.hidden=true,4500);
  }
  function alive(){return !!actor&&actor===Jnx.account().userId&&Jnx.account().status==='ready'}
  const manager=()=>!!(alive()&&data?.owner&&JnxManagement.active(actor));
  const shop=createPointsShop({section,modal,esc,url,num,when,submit,manager,alive});
  const bind=(selector,handler,root=document)=>root.querySelectorAll(selector).forEach(el=>el.onclick=()=>handler(el));
  const categories={suggest:'改进建议',bug:'错误反馈',test:'功能测试',feedback:'作品反馈',study:'研究里程碑',relay:'双人接力'};

  function drawChart(entries){
    const root=one('#chart');
    if(!entries.length){root.textContent='暂无获取记录';return}
    const max=Math.max(1,...entries.map(x=>x.points)),n=entries.length;
    const coords=entries.map((x,i)=>({x:100*(i+.5)/n,y:90-x.points/max*78}));
    let d=`M${coords[0].x},${coords[0].y}`;
    for(let i=1;i<n;i++){
      const a=coords[i-1],b=coords[i],mid=(a.x+b.x)/2;
      d+=` C${mid},${a.y} ${mid},${b.y} ${b.x},${b.y}`;
    }
    const fill=`${d} V100 H${coords[0].x} Z`;
    root.innerHTML=`<div class="row"><h2>近七日获取</h2><span id="chart-value" role="status"></span></div>
      <div class="plot">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#88dccc" stop-opacity=".37"/><stop offset="1" stop-color="#97ccdf" stop-opacity="0"/></linearGradient></defs>
          <path d="M0 12H100M0 51H100M0 90H100" vector-effect="non-scaling-stroke" fill="none" stroke="#c0dbff22" stroke-dasharray="4 5"/>
          <path d="${fill}" fill="url(#shade)"/>
          <path d="${d}" stroke="#9cdece" stroke-linecap="round" stroke-width="2.25" fill="none" vector-effect="non-scaling-stroke"/>
        </svg>
        ${entries.map((v,i)=>`<button class="day" data-day="${i}" title="${v.day} 获取 ${v.points} 分" aria-label="${v.day} 获取 ${v.points} 分"><span></span><small>${i===n-1?'今天':short(v.day)}</small></button>`).join('')}
      </div>`;
    const days=[...root.querySelectorAll('[data-day]')];
    function inspect(i){
      days.forEach((button,j)=>button.setAttribute('aria-pressed',String(j===i)));
      one('#chart-value').textContent=(i===n-1?'今日':short(entries[i].day))+'  +'+num(entries[i].points);
    }
    days.forEach((button,i)=>{
      button.querySelector('span').style.top=coords[i].y+'%';
      button.onclick=button.onfocus=button.onpointerenter=()=>inspect(i);
    });
    inspect(n-1);
  }
  function showHistory(){
    if(!alive()||!data)return;
    modal.innerHTML=`<div class="row"><h2 id="modal-title">积分明细</h2><button data-close>关闭</button></div>
      <div class="row filter"><p>当前余额 ${num(data.balance)} 分</p>
      <select aria-label="筛选明细"><option value="all">全部记录</option><option value="credit">获得与退回</option><option value="out">消费与冻结</option></select></div>
      <div id="ledger"></div><p class="muted">旧积分余额 ${num(data.legacy)} 分，在原系统单独结算。</p>`;
    const select=modal.querySelector('select');
    function paint(){
      one('#ledger').innerHTML=data.ledger.filter(row=>select.value==='all'||(select.value==='credit')===(row.delta>0)).map(t=>`<div class="row line">
       <div>${esc(t.label)}${t.kind==='refund'?' · 已退回':''}<small>${when(t.created)}</small></div>
       <div class="right"><strong>${t.delta>0?'+':''}${num(t.delta)}</strong><small>余额 ${num(t.balance)}</small></div>
       </div>`).join('')||'<p>暂无相关记录。</p>';
    }
    select.onchange=paint;paint();modal.showModal();
  }
  function daily(){
    const {tasks,rewards,weekActivity,weekTotal,activity,total}=data;
    const gifts=rewards.filter(x=>x.id!=='week').sort((a,b)=>a.threshold-b.threshold);
    const week=rewards.find(x=>x.id==='week');
    const target=gifts.at(-1).threshold;
    function gift(g,points){
      const ready=points>=g.threshold&&!g.claimed;
      const weekly=g.id==='week';
      const label=g.claimed?'已领取':ready?'领取 '+g.value+' 分':'还差 '+(g.threshold-points)+' 活跃度';
      return `<button class="gift ${g.claimed?'taken':ready?'ready':'waiting'}" data-claim="${g.id}" ${ready?'':'disabled'} aria-label="${weekly?'周礼包':g.threshold+' 活跃度宝箱'}，${g.value} 积分，${label}">
        <img src="${weekly?'parcel':'chest'}.svg" alt=""><span>${g.claimed||ready?label:'+'+g.value+' 积分'}</span></button>`;
    }
    function task(t){
      const href=({messages:'chat/',post:'moments/'})[t.id];
      const done=t.progress>=t.goal,unit=({online:' 分钟',post:' 条',messages:' 条'})[t.id]||'';
      const title=esc(t.name);
      return `<div class="task ${done?'complete':''}">
        <span class="badge">${icon(t.id)}</span>
        <div class="task-copy"><div class="row"><strong>${title}</strong><span>+${t.value} 活跃度</span></div>
        <div class="task-track">${meter(t.progress,t.goal,title)}<span>${Math.min(t.progress,t.goal)} / ${t.goal}${unit}</span></div></div>
        ${done?'<span class="done">已完成</span>':href?`<a class="action" href="${url(href)}">${t.id==='post'?'去发布':'去聊天'} ↗</a>`:'<span class="counting">累计中</span>'}
      </div>`;
    }
    section.innerHTML=`<div class="daily panel">
      <section class="tasks">
        <div class="row"><h2>今日任务</h2><span class="muted">每日 00:00 UTC 更新</span></div>
        <div class="list">${tasks.map(task).join('')}</div>
        <div class="milestones">
          <h3>今日活跃度 <b>${activity}</b><small> / ${total}</small></h3>
          <div class="track">
            ${meter(activity,target,'今日宝箱进度')}
            <span class="origin">0</span>
            ${gifts.map(g=>`<div class="milestone">${gift(g,activity)}<i></i><small>${g.threshold}</small></div>`).join('')}
          </div>
        </div>
      </section>
      <section class="weekly">
        <div class="row"><h2>周活跃礼包</h2><small>+${week.value} 分</small></div>
        ${gift(week,weekActivity)}
        <div class="week-stats">
          <div class="row"><span>本周活跃度</span><strong>${weekActivity} / ${week.threshold}</strong></div>
          ${meter(weekActivity,week.threshold,'周礼包进度')}
          <p>${week.claimed?'本周奖励已到账。':weekActivity>=week.threshold?'已达标，可以领取。':'还差 '+(week.threshold-weekActivity)+' 活跃度。'}本周共可获得 ${weekTotal} 活跃度，周一重置。</p>
        </div>
      </section>
    </div><p class="footnote">在线时间按分钟累计。每日结算时自动补发已达标、未领取的奖励。</p>`;
    section.querySelectorAll('.milestone').forEach((item,i)=>{
      item.style.left=(100*gifts[i].threshold/target)+'%';
      item.classList.toggle('reached',activity>=gifts[i].threshold);
    });
    bind('[data-claim]',button=>submit('claim',{kind:button.dataset.claim,day:data.day},'奖励已到账'),section);
  }
  function contribute(){
    section.innerHTML=`<section class="panel contributions">
      <div class="row"><h2>今日贡献 <span class="muted">${data.earned} / ${data.cap} 分</span></h2>
        <div class="actions">${manager()?`<a href="${url('hub/?manage#admin')}">调整规则 ↗</a>`:''}
        <a class="primary" href="${url(manager()?'hub/?manage#contribute':'hub/#contribute')}">${manager()?'复核贡献':'提交贡献'} ↗</a></div>
      </div>
      ${meter(data.earned,data.cap,'今日贡献积分')}
      <div class="rules">${Object.entries(categories).map(([k,label])=>`<div class="row"><span>${label}</span><strong>${data.values[k]?'+'+data.values[k]+' 分':'暂停奖励'}</strong></div>`).join('')}</div>
      <p>同类贡献每天首次通过复核时计分。通过后自动入账，日常任务与周礼包不占贡献额度。</p>
      </section>`;
  }
  function render(){
    if(!data||!alive())return;
    shop.cleanup();
    gate.hidden=true;account.hidden=false;one('#manager').hidden=!manager();
    one('#balance').textContent=num(data.balance);
    drawChart(data.history);
    const tab=active();displayed=tab;
    document.querySelectorAll('#sections a').forEach(a=>{
      if(a.hash==='#'+tab)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    });
    if(tab==='shop')shop.render(data);else if(tab==='contribute')contribute();else daily();
    disable(busy);
  }
  function disable(value){
    for(const el of [section,one('#sections'),modal])el.inert=value;
    one('#history').disabled=value;
    section.setAttribute('aria-busy',String(value));
  }
  async function load(background=false){
    if(!alive())return;
    const request=++loading;
    try{
      const fresh=await Jnx.six.call('points',{});
      if(!alive()||request!==loading||fresh.actor!==actor)return;
      if(background&&(shop.dirty()||busy||modal.open||active()!=='daily'))return;
      data=fresh;render();
    }catch(e){
      if(request!==loading||!alive())return;
      if(background){message('暂时无法刷新，请稍后再试');return}
      // After a successful write don't allow acting on an outdated pre-write snapshot.
      data=null;section.replaceChildren();account.hidden=true;gate.hidden=false;
      gate.innerHTML='<p>积分暂时无法读取，请稍后重试。</p><button id="retry">重新加载</button>';
      one('#retry').onclick=()=>load();
    }
  }
  async function submit(op,body,success){
    if(!alive()||busy)return false;
    const context=epoch;
    busy=true;++loading;disable(true);
    try{
      await Jnx.six.call(op,body);
      if(context!==epoch||!alive())return false;
      modal.close();shop.cleanup();message(success);
      await load();
      return true;
    }catch(e){
      if(context===epoch){
        if(modal.open&&modal.querySelector('[role=status]'))modal.querySelector('[role=status]').textContent=e.message;
        else message(e.message);
      }
      return false;
    }finally{
      if(context===epoch){busy=false;disable(false)}
    }
  }
  function session(){
    const state=Jnx.account();
    if(state.status==='ready'&&state.userId===actor)return;
    ++loading;++epoch;busy=false;shop.cleanup();modal.close();modal.replaceChildren();
    data=null;actor=null;account.hidden=true;section.replaceChildren();
    one('#manager').hidden=notice.hidden=true;
    one('#balance').textContent='';one('#chart').replaceChildren();
    disable(false);gate.hidden=false;
    if(state.status==='loading'){gate.textContent='正在验证账号…';return}
    if(state.status!=='ready'){gate.textContent='请先登录，查看你的积分与任务。';return}
    actor=state.userId;gate.textContent='正在读取积分…';load();
  }
  function refresh(){
    if(!document.hidden&&alive()&&data&&!busy&&!modal.open&&active()==='daily')load(true);
  }
  window.addEventListener('hashchange',()=>{
    if(busy||shop.dirty()&&!confirm('离开将放弃尚未保存的商品修改，继续吗？')){
      history.replaceState(history.state,'','#'+displayed);return;
    }
    modal.close();render();if(active()==='daily')refresh();
  });
  document.addEventListener('jnx:rewards',e=>{
    if(!alive()||!data||busy||modal.open||active()!=='daily')return;
    const d=e.detail||{};
    if(d.day!==data.day||d.unclaimed!==data.unclaimed||!d.tasks||!d.rewards||
       d.rewards.some((r,i)=>r.claimed!==data.rewards[i]?.claimed)){refresh();return}
    // A pulse already carries task progress. Read the whole ledger only when rewards change.
    if(d.tasks.some((task,i)=>task.progress!==data.tasks[i]?.progress)){
      const focused=section.contains(document.activeElement)?document.activeElement:null;
      data.tasks=d.tasks;data.activity=d.activity;data.weekActivity=d.weekActivity;daily();
      if(focused)Array.from(section.querySelectorAll('a,[data-claim]'))
        .find(el=>el.href?el.href===focused.href:el.dataset.claim===focused.dataset.claim)?.focus({preventScroll:true});
    }
  });
  document.addEventListener('visibilitychange',refresh);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&busy)e.preventDefault()});
  modal.addEventListener('click',e=>{if(e.target.closest('[data-close]'))modal.close()});
  one('#history').onclick=showHistory;
  one('#back').href=Jnx.journey.back();
  Jnx.watch([],session);session();
})();
