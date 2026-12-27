'use strict';
function createPointsShop({section,modal,esc,url,num,when,submit,manager,alive}){
  let draft,changed=false,saving=false,ticket=0,request,observer;
  const one=s=>section.querySelector(s);
  const action=(label,code)=>`<button data-edit="${esc(code)}">${label}</button>`;
  const imageTag=item=>item.file||item.image?`<img alt="" data-picture="${esc(item.id)}">`:'<img src="parcel.svg" alt="">';
  function mark(){
    changed=true;request=null;
    one('#save-store').disabled=false;
    one('#edit-status').textContent='改动尚未保存';
  }
  async function loadImage(el,item){
    if(!item?.file&&!item?.image)return;
    const release=()=>{if(el.src.startsWith('blob:'))URL.revokeObjectURL(el.src)};
    try{
      const src=item.file?URL.createObjectURL(item.file):await Jnx.six.image(item.image);
      if(!el.isConnected||!alive()){URL.revokeObjectURL(src);return}
      el.onload=release;
      el.onerror=()=>{release();el.alt='图片暂不可用'};
      el.src=src;
    }catch{el.alt='图片暂不可用'}
  }
  function paintImages(list){
    observer?.disconnect();
    const load=el=>loadImage(el,list.find(item=>item.id===el.dataset.picture));
    if('IntersectionObserver' in window)observer=new IntersectionObserver((entries,self)=>{
      for(const entry of entries)if(entry.isIntersecting){
        self.unobserve(entry.target);
        if(entry.target.isConnected)load(entry.target);
      }
    },{rootMargin:'240px'});
    for(const el of section.querySelectorAll('[data-picture]'))observer?observer.observe(el):load(el);
  }
  function cleanup(){
    observer?.disconnect();
    ++ticket;draft=null;changed=false;saving=false;request=null;
  }
  function review(op,params,title,notice,label){
    if(!alive())return;
    modal.innerHTML=`<h2 id="modal-title">${esc(title)}</h2><p>${esc(notice)}</p>
      <p role="status"></p><div class="actions"><button data-close>取消</button>
      <button class="primary" id="confirm-order">${label}</button></div>`;
    const body={...params,request:crypto.randomUUID()};
    modal.querySelector('#confirm-order').onclick=()=>{
      if(!alive()||op==='settle'&&!manager())return;
      submit(op,body,op==='buy'?'申请已提交，等待站主审核':params.approve?'已确认通过':'已拒绝，积分已退回');
    };
    modal.showModal();
  }
  function requests(data){
    const canReview=manager();
    const orders=data.orders.filter(o=>canReview||o.member===data.actor);
    return `<section class="panel orders"><h2>${canReview?'兑换审核':'我的申请'}</h2>
      ${orders.map(o=>`<div class="row order line" data-order="${esc(o.id)}"><div><strong>${esc(o.product)}</strong>
        <small>${canReview?`<span class="applicant" data-id="${esc(o.member)}">成员 ${esc(o.member.slice(0,6))} · </span>`:''}${when(o.created)} · ${num(o.price)} 分</small></div>
        <div class="actions">${canReview&&o.status==='pending'
          ?`<button data-reject="${esc(o.id)}">拒绝并退回</button><button data-approve="${esc(o.id)}">通过</button>`
          :esc(({pending:'待审核',approved:'已通过',declined:'已退回'})[o.status]||o.status)}</div></div>`).join('')||'<p>暂无兑换申请。</p>'}</section>`;
  }
  function render(data){
    const owner=manager();
    const offers=data.shop.filter(item=>owner||item.enabled&&data.budget>0);
    const pending=data.orders.some(o=>o.member===data.actor&&o.status==='pending');
    section.innerHTML=`<section class="panel shop">
      <div class="row"><h2>积分商店</h2>${owner?'<button id="edit-store" class="primary">管理商品</button>':''}</div>
      <div class="line exchange">
        <div><h3>Code Lab 额外次数</h3>
        <p>正常额度不扣积分，超出后可用旧积分兑换额外次数。旧余额 ${num(data.legacy)} 分。</p></div>
        <a class="action" href="${url('code-lab.html#quota')}">查看额度 ↗</a>
      </div>
      <div class="row"><h3>现实奖励</h3>${owner?`<span class="muted">月预算 ${num(data.budget)} 分</span>`:''}</div>
      ${!data.budget||!offers.length?'<p>暂未开放现实奖励兑换。</p>':''}
      ${offers.length?`<div class="products">${offers.map(item=>{
        const unavailable=data.owner||pending||!item.enabled||!data.budget||item.price>data.balance;
        return `<article class="product">${imageTag(item)}
          <div><h3>${esc(item.name)}</h3><p>${esc(item.description)}</p>
          <div class="row"><strong>${num(item.price)} 分</strong>
          ${owner?`<small>${!item.enabled?'已下架':!data.budget?'待开放':'已上架'}</small>`
            :`<button data-buy="${esc(item.id)}" ${unavailable?'disabled':''}>${data.owner?'仅成员可申请':pending?'已有待审核申请':unavailable?'余额不足':'申请兑换'}</button>`}
          </div></div></article>`;
      }).join('')}</div>`:''}
      ${data.budget&&offers.length?'<p>每 30 天限申请一次。提交时先冻结积分，站主拒绝后退还。由站主线下履约，不兑换现金。</p>':''}
      </section>${requests(data)}`;
    paintImages(offers);
    for(const button of section.querySelectorAll('[data-buy]'))button.onclick=()=>{
      const {id,name,price}=offers.find(item=>item.id===button.dataset.buy);
      review('buy',{id,price,name},'申请兑换「'+name+'」','本次将冻结 '+num(price)+' 分。每 30 天限申请一次，若站主拒绝，积分将退回。','确认申请');
    };
    if(!owner)return;
    const target=new URLSearchParams(location.search).get('order');
    if(target){
      const item=[...section.querySelectorAll('[data-order]')].find(el=>el.dataset.order===target);
      if(item){
        item.classList.add('alert-target');
        item.scrollIntoView({block:'center'});
      }else section.querySelector('.orders').scrollIntoView({block:'start'});
    }
    one('#edit-store').onclick=()=>editor(data);
    for(const button of section.querySelectorAll('[data-approve],[data-reject]'))button.onclick=()=>{
      const id=button.dataset.approve||button.dataset.reject;
      const order=data.orders.find(o=>o.id===id),approve=!!button.dataset.approve;
      const member=button.closest('.order').querySelector('.applicant').textContent;
      review('settle',{id,approve},approve?'通过兑换申请？':'拒绝兑换申请？',
        member+order.product+' · '+num(order.price)+' 分。'+(approve?'请在线下安排履约。':'确认后将退回冻结积分。'),approve?'确认通过':'拒绝并退回');
    };
    const holders=[...section.querySelectorAll('.applicant')];
    if(holders.length)Jnx.roster().then(list=>{
      const names=new Map(list.map(x=>[x.id,x.name]));
      for(const el of holders)if(el.isConnected&&names.has(el.dataset.id))el.textContent=names.get(el.dataset.id)+' · '+el.dataset.id.slice(0,6)+' · ';
    }).catch(()=>{});
  }
  function editor(data){
    if(!manager())return;
    draft=data.shop.map(({id,name,description,price,image,enabled})=>({id,name,description,price,image,enabled}));
    section.innerHTML=`<section class="panel shop-edit">
      <div class="row"><h2>商品管理</h2><button id="add-product">＋ 添加商品</button></div>
      <label class="budget">每月可冻结的积分<input type="number" id="monthly" inputmode="numeric" required min="0" max="1000000" step="1" value="${data.budget}"></label>
      <p>预算为 0 时关闭全部现实奖励。按住左侧手柄可上下拖动排序，保存后生效。</p>
      <div id="catalog"></div>
      <div class="row save-bar"><span class="muted" role="status" id="edit-status"></span>
        <div class="actions"><button id="abandon">返回商店</button><button class="primary" id="save-store" disabled>保存商店</button></div>
      </div></section>`;
    one('#monthly').oninput=mark;
    one('#add-product').onclick=()=>product();
    one('#abandon').onclick=()=>{
      if(changed&&!confirm('放弃未保存的商品修改？'))return;
      cleanup();render(data);
    };
    one('#save-store').onclick=()=>save(data.version);
    catalog();
  }
  function catalog(){
    const list=one('#catalog');
    one('#add-product').disabled=draft.length>=100;
    list.innerHTML=draft.map((item,i)=>`<div class="stock line" data-stock="${esc(item.id)}">
      <button class="grip" aria-label="拖动排序 ${esc(item.name)}" title="上下拖动排序">
        <svg width="16" height="24" viewBox="0 0 16 24" stroke="currentColor" stroke-linecap="round" stroke-width="3"><path d="M5 5h.1M5 12h.1M5 19h.1M11 5h.1M11 12h.1M11 19h.1"/></svg>
      </button>
      ${imageTag(item)}<div><strong>${esc(item.name)}</strong><small>${num(item.price)} 分 · ${item.enabled?'已启用':'已下架'}</small></div>
      <div class="actions"><button data-nudge="-1" aria-label="上移" ${i===0?'disabled':''}>↑</button>
        <button data-nudge="1" aria-label="下移" ${i===draft.length-1?'disabled':''}>↓</button>${action('编辑',item.id)}</div>
    </div>`).join('')||'<p>还没有商品。添加商品后可在这里拖动排序。</p>';
    paintImages(draft);
    function move(id,target){
      if(!draft)return;
      const from=draft.findIndex(x=>x.id===id);
      if(from===target||from<0||target<0||target>=draft.length)return;
      draft.splice(target,0,draft.splice(from,1)[0]);
      // Keep loaded private images while reordering rather than requesting the full catalog again.
      const row=list.children[from],dest=list.children[target];
      list.insertBefore(row,from<target?dest.nextSibling:dest);
      Array.from(list.children).forEach((r,i)=>{
        r.querySelector('[data-nudge="-1"]').disabled=i===0;
        r.querySelector('[data-nudge="1"]').disabled=i===draft.length-1;
      });
      mark();
    }
    for(const row of list.querySelectorAll('.stock')){
      const id=row.dataset.stock;
      row.querySelector('[data-edit]').onclick=()=>product(draft.find(x=>x.id===id));
      for(const b of row.querySelectorAll('[data-nudge]'))b.onclick=()=>move(id,draft.findIndex(x=>x.id===id)+Number(b.dataset.nudge));
      const grip=row.querySelector('.grip');
      grip.onpointerdown=e=>{
        if(!e.isPrimary||e.button!==0||saving)return;
        const pointer=e.pointerId;
        grip.setPointerCapture(pointer);row.classList.add('dragging');
        const rows=[...list.querySelectorAll('.stock')];
        const from=rows.indexOf(row);
        let target=from;
        grip.onpointermove=ev=>{
          if(ev.pointerId!==pointer)return;
          const y=ev.clientY;
          if(y<72||y>innerHeight-64)window.scrollBy(0,y<72?-14:14);
          target=from;
          rows.forEach((r,i)=>{
            r.classList.remove('drop-before','drop-after');
            const bounds=r.getBoundingClientRect();
            if(y>=bounds.top&&y<bounds.bottom)target=i;
          });
          if(y<rows[0].getBoundingClientRect().top)target=0;
          if(y>=rows.at(-1).getBoundingClientRect().bottom)target=rows.length-1;
          if(target!==from)rows[target].classList.add(from>target?'drop-before':'drop-after');
        };
        const clear=()=>{
          row.classList.remove('dragging');
          for(const r of rows)r.classList.remove('drop-before','drop-after');
          grip.onpointerup=grip.onpointermove=grip.onlostpointercapture=null;
        };
        grip.onlostpointercapture=clear;
        grip.onpointerup=ev=>{if(ev.pointerId===pointer){clear();move(id,target)}};
      };
    }
  }
  function product(item){
    if(!manager()||!draft)return;
    const id=item?.id||crypto.randomUUID();
    let image=item?.image??null,file=item?.file;
    modal.innerHTML=`<form id="product-form">
      <h2 id="modal-title">${item?'编辑':'添加'}商品</h2>
      <label>名称<input name="title" maxlength="70" required value="${esc(item?.name)}"></label>
      <label>简介<textarea name="description" maxlength="500" rows="3">${esc(item?.description)}</textarea></label>
      <label>价格（积分）<input name="price" type="number" inputmode="numeric" min="1" max="100000" step="1" required value="${item?.price||''}"></label>
      <div class="photo-box"><img alt="商品预览" id="product-photo" hidden>
        <div><label>商品图片<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label>
        <small>JPG、PNG、WebP，单张小于 16 MiB</small><button type="button" id="remove-image">移除图片</button></div>
      </div>
      <label class="check"><input type="checkbox" name="enabled" ${item?.enabled?'checked':''}>启用商品</label>
      <p role="status"></p>
      <div class="actions"><button type="button" data-close>取消</button><button class="primary" type="submit">完成编辑</button></div>
    </form>`;
    const form=modal.querySelector('form'),fields=form.elements,err=form.querySelector('[role=status]');
    const remove=form.querySelector('#remove-image');
    function preview(){
      const old=form.querySelector('img'),img=old.cloneNode(false);
      img.removeAttribute('src');img.hidden=remove.hidden=!(image||file);
      old.replaceWith(img);
      if(!img.hidden)loadImage(img,{image,file});
    }
    fields.photo.onchange=()=>{
      const selected=fields.photo.files[0];
      if(!selected)return;
      if(!['image/png','image/webp','image/jpeg'].includes(selected.type)||!selected.size||selected.size>=16777216){
        fields.photo.value='';
        err.textContent='请选择小于 16 MiB 的 JPG、PNG 或 WebP 图片。';return;
      }
      file=selected;image=null;err.textContent='';preview();
    };
    remove.onclick=()=>{fields.photo.value='';file=undefined;image=null;preview()};
    form.onsubmit=e=>{
      e.preventDefault();
      const name=fields.title.value.trim();
      if(!name){err.textContent='请填写商品名称';return}
      const next={id,name,description:fields.description.value.trim(),price:fields.price.valueAsNumber,image,file,enabled:fields.enabled.checked};
      if(item)Object.assign(item,next);else draft.push(next);
      modal.close();mark();catalog();
    };
    preview();modal.showModal();
  }
  async function save(version){
    if(!manager()||saving||!changed||!one('#monthly').reportValidity())return;
    const context=ticket,status=one('#edit-status');
    saving=true;section.inert=true;
    try{
      for(const item of draft){
        if(!item.file)continue;
        status.textContent='正在上传 '+item.name;
        const image=await Jnx.six.upload(item.file,'shop');
        if(ticket!==context||!manager())return;
        item.image=image;delete item.file;
      }
      status.textContent='正在保存…';
      const budget=one('#monthly').valueAsNumber;
      request=request||crypto.randomUUID();
      const saved=await submit('shop',{items:draft,budget,version,request},'商品和排序已保存');
      if(!saved&&context===ticket)status.textContent='尚未保存，请检查后重试。';
    }catch(e){if(ticket===context)status.textContent=e.message}
    finally{if(ticket===context){saving=false;section.inert=false}}
  }
  addEventListener('beforeunload',e=>{
    if(changed||saving){e.preventDefault();e.returnValue=true}
  });
  return {render,cleanup,dirty:()=>changed||saving};
}
