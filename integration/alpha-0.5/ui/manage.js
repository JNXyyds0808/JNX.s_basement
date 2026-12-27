'use strict';
function selectView(raw,books){
  const managing=raw.owner===true&&JnxManagement.active(raw.actor);
  const mode=$('#manage-bar');
  mode.hidden=!managing;
  document.querySelector('.hub-nav').hidden=!!managing;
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
  const pending=state.cases.filter(c=>c.status==='pending'&&c.member!==state.actor&&c.partner!==state.actor&&!c.voted).length;
  const rewards=state.orders.filter(o=>o.status==='pending').length;
  const row=(href,label,desc)=>`<a class="manage-item" href="#${href}"><strong>${label}</strong><span>${desc}</span><b aria-hidden="true">↗</b></a>`;
  main.innerHTML=`<div class="owner-hero"><small>JNX　 /　 STUDIO</small>
    <h1>管理主页<span>.</span></h1>
    <div class="bar"><a class="cta" href="#compose/new">＋ 新建内容</a>
    <a class="sub" href="#edit/new">＋ 新建漫画</a></div></div>
    <div class="manage-grid"><section class="panel"><h2>内容管理</h2>
    <p>${published} 件已发布　·　${drafts} 件有草稿</p>
    ${row('comics','漫画馆','系列与章节') }
    ${row('archive','创作档案','文章与影像')}
    ${row('updates','最近更新','查看发布记录')}</section>
    <section class="panel"><h2>成员与积分</h2><p>贡献每日上限 ${state.config.cap} 分</p>
    ${row('contribute','贡献复核',pending+' 项待复核')}
    ${row('points','商店与奖励申请',rewards+' 项待处理')}
    ${row('admin','积分规则','任务与复核人')}</section></div>`;
}
function exitManagement(){
  if(cleanup()===false)return;
  cleanup=()=>{};
  JnxManagement.clear();
  location.replace(Jnx.route());
}
document.querySelector('#leave-management').onclick=exitManagement;
