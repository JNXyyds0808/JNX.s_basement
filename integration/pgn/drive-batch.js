// Private, in-tab preparation. A downloaded manifest is never proof of delivery.
import {project} from './atlas.js';

const names={street:'街景', 'shop-exterior':'店面外观', 'shop-interior':'授权室内'};
const compass=['北','东北','东','东南','南','西南','西','西北'];
const formatTime=s=>new Date(s).toLocaleString('zh-CN',{hour12:false});
const position=q=>q.map(x=>x.toFixed(6)).join(' , ');

function folderLink(value){
  if(!value.trim())return '';
  try{
    const u=new URL(value.trim());
    const m=/^\/drive\/(?:u\/\d+\/)?folders\/([\w-]{10,180})\/?$/.exec(u.pathname);
    if(m&&u.origin==='https://drive.google.com'&&!u.username&&!u.password){
      const key=u.searchParams.get('resourcekey');
      const url=new URL('/drive/folders/'+m[1],u.origin);
      if(key&&/^[\w-]{1,256}$/.test(key))url.searchParams.set('resourcekey',key);
      return url.href;
    }
  }catch{}
  throw Error('请粘贴 Google Drive 文件夹链接，或暂时留空');
}

export function makeBatches({map,pick,page,select,panel,$,esc,toast,on,label,sessionName,intake}){
  const rows=[];
  const trial=folderLink(document.querySelector('meta[name="pgn-trial-drop"]')?.content||'');
  const boundary=new Path2D();
  for(const [x,y] of map.bound)boundary.lineTo(x,y);
  boundary.closePath();
  const ctx=document.createElement('canvas').getContext('2d');
  const locations=ids=>ids.map(id=>label(id)).join('、');
  const direction=r=>r.heading==null?'方向未知':r.headingKind==='exact'?r.heading+'°':'约向'+compass[r.heading/45];
  const clear='本页预演，刷新即清空。登记不会上传文件、通知审核员或发放积分。';

  function form(targetId){
    const folder=rows.some(row=>row.link===trial)?'':trial;
    edit({targets:map.byId.has(targetId)?[targetId]:[],category:'street',bearing:'',degrees:'',folder,note:'',count:'',overrides:[]});
  }
  function edit(d,original){
    const resume=()=>edit(d,original);
    const inside=()=>d.category==='shop-interior';
    const degree=()=>d.bearing===''?null:d.bearing==='exact'?(d.degrees===''?null:Number(d.degrees)):Number(d.bearing);
    const windOptions=compass.map((s,i)=>`<option value="${i*45}">约向${s}</option>`).join('');
    page(original?'编辑投稿登记':'登记一组照片',intake?'PGN　/　投稿信息':'DRIVE　/　预演成员 · '+sessionName(),`
      <div class="db">
        <div class="tabs"><button id="db-street">街景拍摄</button><button id="db-shop">店面拍摄 · 选拍</button></div>
        <div id="db-shop-options" hidden>
          <label class="consent"><input type="checkbox" id="db-interior">拍摄店内或建筑内部</label>
          <label class="consent" id="db-confirm"><input type="checkbox" id="db-permission">我已取得场所允许拍摄及向项目提供室内照片的授权。</label>
        </div>
        <p class="fine">同一站位的一组照片填一次。避开人脸、车牌和私人区域。不同站位请分组。</p>
        <button id="db-point" class="item"><span><b>01　我站在哪里？</b><small>${d.point?position(d.point):'点地图标记拍摄位置'}</small></span>↗</button>
        <button id="db-targets" class="item"><span><b>02　拍到了什么？</b><small>${d.targets.length?esc(locations(d.targets)):'可选多栋建筑或多个路段'}</small></span>↗</button>
        <div class="db-pair">
          <label>镜头方向<select id="db-heading">
            <option value="">未知或多个方向</option>
            ${windOptions}
            <option value="exact">输入角度</option>
          </select></label>
          <label>张数（选填）<input id="db-count" type="number" min="1" inputmode="numeric" placeholder="待清点"></label>
        </div>
        <label id="db-angle">正北为 0°，顺时针计算<input id="db-degrees" type="number" min="0" step="any" inputmode="decimal" placeholder="0 至小于 360°"></label>
        <details class="db-directions" ${d.overrides.length?'open':''}>
          <summary>同组照片朝向不同？按张补充</summary>
          <p class="fine">优先填原文件名，也可记照片编号。留空待核对，不能只按上传顺序匹配。无需选择照片。</p>
          <div id="db-overrides"></div>
          <button class="ghost full" id="db-add">＋ 添加一张的方向</button>
        </details>
        <label>拍摄说明（选填）<textarea id="db-note" rows="2" maxlength="500" placeholder="店名、入口或需要补拍的细节"></textarea></label>
        ${intake?'<button class="primary full" id="db-save">下一步 · 选择原图</button>':`
        ${trial?'<small>站主试投目录仅供一组使用。已有照片可改填原文件夹地址。</small>':''}
        <label>本组专用 Drive 文件夹（选填）<input type="url" id="db-folder" autocomplete="off" spellcheck="false" placeholder="粘贴受限文件夹链接"></label>
        <p class="fine">请选择仅投稿人和接收方可访问的文件夹。共享目录中的其他成员可能看到照片和站位，本页无法核验权限。</p>
        <button class="primary full" id="db-save">${original?'更新本页登记':'生成批次清单'}</button>
        <button class="item" id="db-list">本页登记 · ${rows.length} 组 <span></span>↗</button>
        <small>${clear}</small>`}
      </div>`,original?()=>detail(original):undefined);
    function display(){
      for(const kind of ['street','shop']){
        const b=$('#db-'+kind);
        const current=d.category.startsWith(kind);
        b.classList.toggle('active',current);b.setAttribute('aria-pressed',current);
      }
      $('#db-shop-options').hidden=d.category==='street';
      $('#db-interior').checked=inside();
      $('#db-confirm').hidden=!inside();
      if(!inside())d.allowed=false;
      $('#db-permission').checked=!!d.allowed;
      $('#db-angle').hidden=d.bearing!=='exact';
    }
    for(const [id,prop] of Object.entries({heading:'bearing',degrees:'degrees',folder:'folder',note:'note',count:'count'})){
      const node=$('#db-'+id);
      if(!node)continue;
      node.value=d[prop];
      node.oninput=()=>{d[prop]=node.value;if(id==='heading')display()};
    }
    function drawOverride(item){
      const row=document.createElement('div');row.className='db-override';
      row.innerHTML=`<input aria-label="原文件名或照片编号" placeholder="文件名或编号" maxlength="255">
        <select aria-label="单张照片方向"><option value="">未知</option>${windOptions}</select>
        <button aria-label="移除这一张">×</button>`;
      const ref=row.querySelector('input'),bearing=row.querySelector('select');
      ref.value=item.reference;bearing.value=item.bearing;
      ref.oninput=()=>item.reference=ref.value;
      bearing.onchange=()=>item.bearing=bearing.value;
      row.querySelector('button').onclick=()=>{d.overrides.splice(d.overrides.indexOf(item),1);row.remove()};
      $('#db-overrides').append(row);
    }
    d.overrides.forEach(drawOverride);
    on('#db-add',()=>{
      const item={reference:'',bearing:''};
      d.overrides.push(item);drawOverride(item);
    });
    display();
    on('#db-street',()=>{d.category='street';display()});
    on('#db-shop',()=>{if(d.category==='street')d.category='shop-exterior';display()});
    $('#db-interior').onchange=e=>{d.category=e.target.checked?'shop-interior':'shop-exterior';display()};
    $('#db-permission').onchange=e=>d.allowed=e.target.checked;
    on('#db-point',()=>pick({message:'标记拍摄站位',point:d.point||true,heading:degree(),cancel:resume,done:q=>{
      if(ctx.isPointInPath(boundary,...project(q)))d.point=q;
      else{d.point=null;toast('请在项目范围内选择站位')}
      resume();
    }}));
    on('#db-targets',()=>pick({message:'点选拍到的建筑或路段',ids:d.targets,cancel:resume,done:ids=>{d.targets=ids;resume()}}));
    on('#db-list',list);
    on('#db-save',()=>{
      if(inside()&&!d.allowed)throw Error('请先确认已获得室内拍摄和使用许可');
      if(!d.point||!d.targets.length)throw Error('请标出站位和拍摄对象');
      if(d.targets.length>80)throw Error('每组最多选 80 个对象，请分组登记');
      const heading=degree();
      if(d.bearing==='exact'&&(!Number.isFinite(heading)||heading<0||heading>=360))throw Error('请填写 0 至小于 360 的角度');
      if($('#db-count').validity.badInput||d.count!==''&&(!Number.isSafeInteger(+d.count)||+d.count<1))throw Error('张数请填写正整数或留空');
      if(d.count&&d.overrides.length>Number(d.count))throw Error('单张方向记录不能超过本组张数');
      const seen=new Set();
      const photoDirections=d.overrides.map(item=>{
        const reference=item.reference.trim()||null;
        if(reference&&seen.has(reference))throw Error('照片名称或编号重复，请核对');
        if(reference)seen.add(reference);
        return {reference,heading:item.bearing===''?null:+item.bearing,headingKind:item.bearing===''?'unknown':'approximate'};
      });
      if(intake)return intake({targets:d.targets,lon:d.point[0],lat:d.point[1],category:d.category,
        heading,headingKind:heading==null?'unknown':d.bearing==='exact'?'exact':'approximate',
        interiorPermissionConfirmed:inside()&&!!d.allowed,note:d.note.trim(),photoDirections},resume,Number(d.count));
      const link=folderLink(d.folder);
      const driveFolderId=link?new URL(link).pathname.split('/').pop():null;
      if(driveFolderId&&rows.some(row=>row!==original&&row.data.driveFolderId===driveFolderId))throw Error('本页已有一批使用此目录，请编辑已有登记或另选目录');
      const record={
        schema:'JNX-PGN/1',preview:true,batchId:original?.data.batchId||'PGN-'+crypto.randomUUID(),
        recordedAt:original?.data.recordedAt||new Date().toISOString(),member:sessionName(),
        category:d.category,interiorPermissionConfirmed:inside()&&!!d.allowed,
        lon:d.point[0],lat:d.point[1],targets:d.targets.slice(),heading,
        headingKind:heading==null?'unknown':d.bearing==='exact'?'exact':'approximate',
        photoDirections,note:d.note.trim(),count:d.count===''?null:Number(d.count),
        driveFolderId
      };
      if(original)record.updatedAt=new Date().toISOString();
      const row={data:record,link,draft:structuredClone({...d,folder:link})};
      if(original)rows[rows.indexOf(original)]=row;
      else rows.unshift(row);
      detail(row);
    });
  }
  function detail(row){
    const {data:r,link}=row;
    page('批次清单','本页登记　/　未核验',`
      <div class="db">
        <small class="db-id">${r.batchId}</small>
        <h3>${names[r.category]} · ${direction(r)} · ${r.count?r.count+' 张':'待清点'}</h3>
        <p class="fine">${esc(r.member)} · ${formatTime(r.recordedAt)}<br>拍摄站位　${position([r.lon,r.lat])}</p>
        ${r.photoDirections.length?`<details class="db-directions"><summary>单张方向 · ${r.photoDirections.length} 张</summary>${r.photoDirections.map(x=>`<p>${esc(x.reference||'待匹配')} · ${direction(x)}</p>`).join('')}</details>`:''}
        ${r.note?`<p>${esc(r.note)}</p>`:''}
        <button class="item" id="db-map"><span>${esc(locations(r.targets))}<small>在地图查看首个对象</small></span>↗</button>
        <p class="fine">下载清单后，放到本组照片所在的私有文件夹。已有照片只需补放清单，无需重传。清单含精确站位，请勿公开。</p>
        <div class="btns"><button id="db-download" class="ghost">下载清单 · JSON</button><button id="db-share" class="ghost" hidden>分享清单</button></div>
        ${link?`<a id="db-open" class="btn full primary" target="_blank" rel="noopener noreferrer" href="${esc(link)}">${link===trial?'打开站主试投文件夹':'打开本组 Drive 文件夹'} ↗</a>`:''}
        <div class="btns"><button class="ghost" id="db-edit">${link?'编辑登记':'添加文件夹'}</button><button class="danger" id="db-delete">删除本页记录</button></div>
        <button class="item" id="db-list">本页登记 · ${rows.length} 组 ↗</button>
        <small>${clear}</small>
      </div>`,list);
    on('#db-map',()=>select(map.byId.get(r.targets[0])));
    on('#db-edit',()=>edit(structuredClone(row.draft),row));
    on('#db-list',list);
    on('#db-delete',()=>{
      if(confirm('仅删除本页记录，Drive 文件和下载的清单不受影响。确认删除？')){
        rows.splice(rows.indexOf(row),1);list();
      }
    });
    const file=new File([JSON.stringify(r,null,2)],r.batchId+'.json',{type:'application/json'});
    if(navigator.share&&navigator.canShare?.({files:[file]})){
      $('#db-share').hidden=false;
      on('#db-share',async()=>{
        try{await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError')toast('请下载清单后手动放入本组目录')}
      });
    }
    on('#db-download',()=>{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(file);
      a.download=file.name;document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    });
  }
  function list(){
    page('本页登记',sessionName()+'　/　'+rows.length+' 组',`
      <div class="db">
        <button class="full primary" id="db-new">登记一组照片</button>
        ${rows.map((row,i)=>`<button class="item" data-db-row="${i}"><span>${names[row.data.category]} · ${esc(label(row.data.targets[0]))}<small>${formatTime(row.data.recordedAt)} · ${direction(row.data)}</small></span>↗</button>`).join('')}
        <p class="fine">${clear}</p>
      </div>`);
    on('#db-new',()=>form());
    for(const btn of panel.querySelectorAll('[data-db-row]'))btn.onclick=()=>detail(rows[btn.dataset.dbRow]);
  }
  return {form,list,count:()=>rows.length};
}
