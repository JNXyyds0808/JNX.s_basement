'use strict';
const categories={suggest:'改进建议',bug:'错误反馈',test:'功能测试',feedback:'作品反馈',study:'研究里程碑',relay:'双人接力'};
const guidance={suggest:'现状、影响和具体改进方式',bug:'设备、复现步骤、实际表现与预期',test:'测试范围、步骤、结果与可复核证据',feedback:'作品段落或页码、观察与修改建议',study:'学习目标、独立推演、边界测试和结论',relay:'协作者、双方分工、修改前后的差异和复测结果'};
const statusLabel={invited:'待同伴确认',pending:'待复核',accepted:'已采纳',declined:'未通过',approved:'已批准'};
async function apply(op,body,notice){
  if(apply.pending)return;
  apply.pending=true;
  try{await send(op,body);toast(notice);await route()}finally{apply.pending=false}
}
function canReviewCase(view,item){
 return view.judge&&item.status==='pending'&&item.member!==view.actor&&item.partner!==view.actor&&!item.voted;
}
function contribute(target){
 const task=key=>state.config.tasks?.[key]||guidance[key];
 const drafts=Object.fromEntries(library.rows.filter(r=>r.released).map(r=>[r.released.id,r.released.title]));
 const note=state.notes.find(x=>x.id===target);
 const selected=note?'study':drafts[target]?'feedback':'suggest';
 const identify=x=>x===state.actor?'本人':'成员 '+x.slice(0,6);
 main.innerHTML=heading('COMMUNITY　 /　 REVIEW','贡献中心')+`<div class="bar"><a class="sub" href="#points">查看积分</a><a class="link" href="#desk">个人手记 ↗</a></div>
 <div class="split community section"><section class="panel"><h2>提交贡献</h2>
 <select id="category" aria-label="贡献类型">${selectOptions(categories,selected)}</select>
 <label id="works">关联作品<select id="work" aria-label="选择已发布作品">${selectOptions(drafts,target)}</select></label>
 <label id="pair">接力同伴<select id="partner"><option value="">请选择另一位成员</option></select></label>
 <label>标题<input id="subject" maxlength="100" value="${esc(note?.title||'')}" placeholder="概括本次贡献"></label>
 <label>依据与结果<textarea id="evidence" maxlength="2400" rows="6">${esc(note?.text||'')}</textarea></label>
 <p id="rubric"></p><button class="cta" id="submit">提交复核</button>
 <p>正文至少 20 字。仅向本人、指定同伴、站主及指定复核成员展示。不要提交私信、密钥或私人素材。</p></section>
 <section class="panel"><div class="row"><h2>${state.judge?'复核与记录':'我的贡献'}</h2><small>${state.cases.length} 项</small></div>
 <p>由站主或两位不同复核成员验收。接力需同伴确认，双方不得自审。每类每天只奖励一次，达到上限后仍可记录贡献。</p>
 ${state.cases.map(x=>`<details data-case="${x.id}" class="item" ${['invited','pending'].includes(x.status)?'open':''}>
 <summary>${esc(x.subject)}　<span>${statusLabel[x.status]} ${x.status==='pending'?x.votes+'/2':x.status==='accepted'?'+'+(x.partner===state.actor?x.partner_award:x.award):''}</span></summary>
 <p>${categories[x.kind]} · ${esc(identify(x.member))}${x.partner?' ↔ '+esc(identify(x.partner)):''} · ${dateText(x.created)}</p>
 <div class="prose">${esc(x.evidence)}</div>
 ${drafts[x.target]?`<a class="link" href="${destination(findRow(x.target).released)}">查看作品 ↗</a>`:''}
 ${x.reply?`<p>同伴说明　${esc(x.reply)}</p>`:''}
 ${x.status==='invited'&&x.partner===state.actor?`<input maxlength="600" placeholder="说明实际完成的部分，至少 8 字"><button data-answer="yes">确认协作</button> <button data-answer="no">拒绝</button>`:''}
 ${x.reason?`<p>复核意见　${esc(x.reason)}</p>`:''}
 ${canReviewCase(state,x)?`<input placeholder="复核依据，至少 6 字" maxlength="500"><div class="bar"><button data-vote="yes">通过</button><button data-vote="no">退回</button></div>`:''}
 <div class="bar section"><button data-copy>复制讨论提纲</button><a class="link" href="${Backend.chat}">社区讨论 ↗</a></div></details>`).join('')||empty('还没有提交记录。')}</section></div>`;
 const describe=()=>{
   const key=$('#category').value;
   $('#pair').hidden=key!=='relay';
   if(key==='relay'&&$('#partner').options.length===1){
     const el=$('#partner');
     Promise.resolve(Jnx.roster().then(rows=>Object.fromEntries(rows.map(r=>[r.id,r.name]))))
       .then(list=>{for(const [id,title] of Object.entries(list))if(id!==state.actor)el.add(new Option(title,id))}).catch(failure);
   }
   $('#works').hidden=key!=='feedback';$('#evidence').placeholder=task(key);
   $('#rubric').textContent=task(key)+'　验收可得 '+state.config.values[key]+' 分。';
 };
 describe();bind('#category',describe,'change');
 const review=new URLSearchParams(location.search).get('review');
 if(state.owner&&review){
   const item=$$('[data-case]').find(el=>el.dataset.case===review);
   if(item){
     item.open=true;item.classList.add('alert-target');
     item.scrollIntoView({block:'start'});
   }else toast('这条贡献已不在当前记录中');
 }
 bind('#submit',async()=>{
   const kind=$('#category').value,work=$('#work').value;
   Rules.check(kind!=='feedback'||work,'还没有已发布作品可选');
   await apply('submit',{kind,partner:kind==='relay'?$('#partner').value||null:null,target:kind==='feedback'?work:null,subject:$('#subject').value.trim(),evidence:$('#evidence').value.trim()},'已提交，等待独立复核');
 });
 bind('[data-answer]',el=>{
   const box=el.closest('details');
   return apply('reply',{id:box.dataset.case,note:box.querySelector('input').value,approve:el.dataset.answer==='yes'},'同伴答复已记录');
 });
 bind('[data-vote]',el=>{
   const box=el.closest('details');
   return apply('review',{id:box.dataset.case,note:box.querySelector('input').value,approve:el.dataset.vote==='yes'},'复核已记录');
 });
 bind('[data-copy]',async el=>{
   const x=state.cases.find(c=>c.id===el.closest('details').dataset.case);
   await navigator.clipboard.writeText('【'+categories[x.kind]+'】'+x.subject+'\n想听听大家有哪些复现方式或改进建议。');
   toast('只复制了标题与问题，请在讨论前检查。');
 });
}
function admin(){
 const c=state.config;
 const field=(key,title,n,min,max)=>`<label>${title}<input type="number" required min="${min}" max="${max}" value="${esc(n)}" id="v-${key}"></label>`;
 main.innerHTML=heading('OWNER　 /　 CREDIT','积分规则','points','积分中心')+
 `<form class="grid"><section class="panel"><h2>每日额度</h2>${field('cap','贡献上限',c.cap,1,100)}
 <div class="grid">${Object.entries(categories).map(([k,t])=>field(k,t,c.values[k],0,100)).join('')}</div>
 <p>设置为 0 可暂停该类奖励。规则只影响后续验收，既有流水保留。</p>
 <details class="item"><summary>编辑任务与验收要求</summary>
 ${Object.entries(categories).map(([k,t])=>`<label>${t}<textarea id="task-${k}" rows="2" maxlength="240" placeholder="${esc(guidance[k])}">${esc(c.tasks?.[k]||'')}</textarea></label>`).join('')}
 <p>留空时沿用该类别的默认要求。作品反馈仍须关联作品，接力仍须另一位成员确认。</p></details></section>
 <section class="panel"><h2>积分商店</h2><a class="link" href="#points">管理商品与兑换申请 ↗</a>
 <p>每日活跃宝箱与周礼包单独结算。</p><button class="cta" type="submit">保存规则</button></section></form>
 <section class="panel section"><h2>指定复核成员</h2><p>复核人可以查看提交的证据。仅应授权可信成员。</p>
 <div class="bar"><select id="member" class="grow" aria-label="指定成员"><option value="">请选择成员</option></select><button id="addJudge">授权复核</button></div>
 ${state.reviewers.map(m=>`<div class="item row"><span>${esc(m)}</span><button data-revoke="${m}">撤销</button></div>`).join('')}</section>`;
 const picker=$('#member');
 Jnx.roster().then(rows=>{
   if(!picker.isConnected)return;
   for(const m of rows){
     if(m.id!==state.actor&&!state.reviewers.includes(m.id))picker.add(new Option(m.name+' · '+m.id.slice(0,6),m.id));
     const row=$('[data-revoke="'+m.id+'"]');
     if(row)row.parentNode.querySelector('span').textContent=m.name+' · '+m.id.slice(0,6);
   }
 }).catch(failure);
 $('main form').onsubmit=e=>{
   e.preventDefault();const num=k=>Number($('#v-'+k).value);
   const config={...c,cap:num('cap'),values:Object.fromEntries(Object.keys(categories).map(k=>[k,num(k)]))};
   config.tasks=Object.fromEntries(Object.keys(categories).map(k=>[k,$('#task-'+k).value.trim()]));
   if(config.product&&!config.price)return toast('请填写商品价格');
   apply('configure',{config},'规则已保存').catch(failure);
 };
 bind('#addJudge,[data-revoke]',el=>apply('reviewer',{member:el.dataset.revoke||$('#member').value.trim(),enable:!el.dataset.revoke},'复核授权已更新'));
}
async function saveNote(title,text,href,data={}){
 await send('note',{item:{title,text,href,data}});toast('已存入个人手记');
}
function desk(){
 main.innerHTML=heading('PRIVATE　 /　 NOTES','个人手记')+`<p>手记仅对本人可见。提交复核前可修改内容，不会自动发送源代码。</p>
 <div class="bar"><a href="#lab" class="cta">继续练习</a><a class="sub" href="#contribute">查看接力与反馈</a></div>
 ${state.notes.map(n=>`<section class="panel section"><h2>${esc(n.title)}</h2><div class="prose">${esc(n.text)}</div>
 <div class="bar section"><button data-return="${n.id}">回到现场 ↗</button><a class="link" href="#contribute/${n.id}">转为贡献草稿 →</a></div></section>`).join('')||empty('还没有记录。可在漫画页或代码执行步骤中添加手记。')}`;
 bind('[data-return]',el=>{
   const n=state.notes.find(r=>r.id===el.dataset.return);
   if(n.href==='#lab')location.assign(hubLink('#lab/'+n.id));
   else if(/^#read\/[a-f0-9-]+\/[a-f0-9-]+$/.test(n.href)){
     const [,book,chapter]=n.href.split('/');put('at-'+book,{chapter,page:n.data.page});location.assign(hubLink(n.href));
   }
 });
}
