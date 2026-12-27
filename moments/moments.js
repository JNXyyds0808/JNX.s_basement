'use strict';
(()=>{
  const $=s=>document.querySelector(s);
  const feed=$('#moments-feed'),toolbar=$('.mo-toolbar'),publish=$('#new-moment');
  const composer=$('.mo-composer'),form=$('#compose'),picker=$('#moment-picker');
  const inputs=$('#compose fieldset'),send=$('#publish'),cancel=$('#dismiss');
  const status=$('#compose-status'),progress=$('#sending'),images=$('#attachments');
  const all=$('#all-moments'),mine=$('#my-moments');
  let actor,personal=false,busy=false,working=false,photos=[],dispose,revision=0,remaining=0;
  let request=crypto.randomUUID(),quotaDate,quotaTimer;
  const current=n=>revision===n&&actor&&actor===Jnx.account().userId&&Jnx.account().status==='ready';
  $('#moments-back').href=Jnx.journey.back();

  // A tab can remain open overnight. Recheck the server's quota without losing a comment draft.
  function quota(value){
    clearTimeout(quotaTimer);
    remaining=value;
    publish.hidden=false;publish.disabled=!remaining;
    send.disabled=busy||working||!remaining;
    $('#remaining').textContent=remaining?'今日还可发布 '+remaining+' 条':'今日已发布 2 条';
    toolbar.hidden=false;
    quotaDate=new Date().toISOString().slice(0,10);
    quotaTimer=setTimeout(newDay,Date.parse(quotaDate)+86401000-Date.now());
  }
  async function newDay(){
    if(!actor||document.hidden||quotaDate===new Date().toISOString().slice(0,10))return;
    const version=revision;
    try{
      const data=await Jnx.six.call('feed',{member:actor,before:0});
      if(current(version)&&actor===data.actor)quota(data.remaining);
    }catch{if(current(version))quotaTimer=setTimeout(newDay,60000)}
  }
  document.addEventListener('visibilitychange',newDay);
  function refresh(){
    dispose?.();publish.hidden=true;
    const version=revision;
    all.setAttribute('aria-pressed',String(!personal));
    mine.setAttribute('aria-pressed',String(personal));
    dispose=JnxMoments.mountFeed(feed,personal?actor:null,data=>{
      if(!current(version)||actor!==data.actor)return;
      quota(data.remaining);
    });
  }
  function update(){
    const session=Jnx.account();
    const id=session.status==='ready'?session.userId:null;
    if(id&&id===actor)return;
    actor=id;revision++;personal=false;dispose?.();dispose=null;clearTimeout(quotaTimer);
    toolbar.hidden=publish.hidden=true;
    if(composer.open)composer.close();
    reset();
    if(actor)refresh();
    else{
      const note=document.createElement('p');note.className='mo-note';
      note.setAttribute('role','status');
      note.textContent=session.status==='loading'?'正在确认会话…':'请先登录后查看成员动态。';
      feed.replaceChildren(note);
    }
  }
  all.onclick=()=>{personal=false;refresh()};
  mine.onclick=()=>{personal=true;refresh()};
  publish.onclick=()=>{
    if(!current(revision)||busy||!remaining)return;
    composer.showModal();$('#moment-title').focus();
  };
  function pending(){
    return form.elements['moment-title'].value||form.elements['moment-body'].value||photos.length;
  }
  function dismiss(){
    if(busy||working)return;
    if(pending()&&!confirm('放弃这次未发布的动态？'))return;
    composer.close();reset();
  }
  cancel.onclick=dismiss;
  composer.oncancel=e=>{e.preventDefault();dismiss()};
  addEventListener('beforeunload',e=>{
    if(composer.open&&(pending()||busy||working)){e.preventDefault();e.returnValue=true}
  });
  form.oninput=()=>{request=crypto.randomUUID()};
  function lock(){
    inputs.disabled=cancel.disabled=busy||working;
    send.disabled=busy||working||!remaining;
    $('#add-images').disabled=photos.length>=9;
    progress.hidden=!busy;
  }
  function reset(){
    for(const p of photos)URL.revokeObjectURL(p.thumb);
    photos=[];form.reset();busy=working=false;status.textContent='';
    request=crypto.randomUUID();paint();lock();
  }
  function paint(){
    images.replaceChildren();
    for(const [index,p] of photos.entries()){
      const box=document.createElement('div');
      const img=new Image();img.src=p.thumb;img.alt='动态图片 '+(index+1);
      const remove=document.createElement('button');
      remove.type='button';remove.textContent='×';
      remove.setAttribute('aria-label','移除第 '+(index+1)+' 张图片');
      remove.onclick=()=>{
        photos.splice(index,1);URL.revokeObjectURL(p.thumb);request=crypto.randomUUID();
        paint();lock();status.textContent='';
      };
      box.append(img,remove);images.append(box);
    }
    $('#image-total').textContent=photos.length+' / 9';
  }

  // Keep one full-size source decoded at a time even on memory-limited phones.
  async function prepare(file){
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||!file.size||file.size>=16*1024*1024){
      throw Error('格式或大小不合要求');
    }
    const src=URL.createObjectURL(file),image=new Image(),canvas=document.createElement('canvas');
    try{
      image.src=src;await image.decode();
      if(!image.naturalHeight||!image.naturalWidth||image.naturalHeight*image.naturalWidth>50000000)throw Error('图片过大');
      const scale=Math.min(1,320/Math.max(image.naturalWidth,image.naturalHeight));
      canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.8));
      if(!blob)throw Error('图片无法读取');
      return {file,thumb:URL.createObjectURL(blob)};
    }finally{URL.revokeObjectURL(src);canvas.width=canvas.height=1}
  }
  $('#add-images').onclick=()=>picker.click();
  picker.onchange=async()=>{
    const files=Array.from(picker.files);picker.value='';
    if(!files.length||busy||working)return;
    if(files.length+photos.length>9){
      status.textContent='一次最多发布 9 张图片，还可以选择 '+(9-photos.length)+' 张。';
      return;
    }
    const version=revision;
    working=true;lock();
    const bad=[];
    for(const [i,file] of files.entries()){
      if(!current(version))return;
      status.textContent='正在检查图片 '+(i+1)+' / '+files.length;
      try{
        const item=await prepare(file);
        if(!current(version)){URL.revokeObjectURL(item.thumb);return}
        photos.push(item);
      }catch{bad.push(file.name)}
    }
    if(!current(version))return;
    status.textContent=bad.length?'以下文件未加入，请检查格式、大小或分辨率。'+bad.join('、'):'';
    request=crypto.randomUUID();working=false;paint();lock();
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    const version=revision;
    if(!current(version)||busy||working||!remaining)return;
    const title=$('#moment-title').value.trim(),body=$('#moment-body').value.trim();
    if(!title||!body||!photos.length){
      status.textContent='请填写标题和正文，并选择 1 至 9 张图片。';return
    }
    busy=true;lock();
    let publishing=false;
    progress.max=photos.length+1;progress.value=0;
    try{
      for(const [i,p] of photos.entries()){
        status.textContent='正在上传图片 '+(i+1)+' / '+photos.length;
        if(!p.id)p.id=await Jnx.six.upload(p.file,'moments');
        if(!current(version))return;
        progress.value=i+1;
      }
      publishing=true;
      status.textContent='正在发布…';
      await Jnx.six.call('post',{title,body,images:photos.map(p=>p.id),request});
      if(!current(version))return;
      progress.value=progress.max;
      composer.close();reset();refresh();
    }catch(e){
      if(!current(version))return;
      if(e.message==='今天已发布两条动态'){
        quota(0);
        status.textContent='今日已达发布上限，草稿保留在本页。';
      }else if(e.message==='今天的图片上传已达上限'||e.message==='图片过大，请缩小后重试'){
        status.textContent=e.message;
      }else status.textContent=publishing?'动态未确认发布，请检查网络后重试。':'图片上传失败，请重试。已完成的图片无需重复上传。';
    }finally{if(current(version)){busy=false;lock()}}
  };
  Jnx.watch([],update);update();
  addEventListener('pageshow',e=>{if(e.persisted)update()});
})();
