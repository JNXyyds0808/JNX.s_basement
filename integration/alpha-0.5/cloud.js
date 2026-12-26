'use strict';
// Served only by the Pages candidate. The platform owns auth and refresh.
const Backend=(()=>{
  let user;
  let alive=true,guest=false;
  const ready=new Promise(resolve=>{
    function check(){
      const session=Jnx.account();
      if(user&&(session.status!=='ready'||session.userId!==user)){
        alive=false;
        document.body.replaceChildren();location.replace('../');return;
      }
      if(session.status==='loading')return;
      if(session.status!=='ready'){guest=true;resolve();return}
      if(guest){location.reload();return}user=session.userId;resolve();
    }
    Jnx.watch([],check);check();
  });
  async function request(op,body={}){
    await ready;
    // Auth may settle before deferred page scripts attach their error handler.
    if(guest||!user)throw Error('请先在主站登录，再进入创作空间。');
    if(!alive)throw Error('会话已变化');
    const {data,error}=await Jnx.hub.rpc(op,body);
    if(!alive)throw Error('会话已变化');
    if(error)throw Error(error.code==='P0001'?error.message:'请求未完成。请检查登录、权限和服务状态。');
    return data;
  }
  return {state:page=>request('state',{page}),send:request,archive:'../archive.html',home:'../',chat:'../chat/#chat=group',ai:'../legacy.html?tool=code',};
})();
const Store=(()=>{
  const partial=new WeakMap();
  async function upload(file,progress=()=>{}){
    const pending=partial.get(file)||{key:crypto.randomUUID(),saved:new Set()};
    partial.set(file,pending);
    const files=await variants(file);
    for(const path of ['full','read','thumb']){
      if(pending.saved.has(path))continue;
      const {error}=await Jnx.hub.upload(pending.key+'/'+path,files[path]);
      if(error)throw Error('存储写入失败，请检查网络、权限和容量后重试');
      pending.saved.add(path);
      progress(pending.saved.size);
    }
    partial.delete(file);
    return pending.key;
  }
  return {
    list:focus=>Backend.send('library',{focus}),
    save:async(book,action)=>{
      await Backend.send('save',{book,action,request:crypto.randomUUID()});
      return {draft:{...book,rev:book.rev+1}};
    },
    upload,
    url:async(id,variant)=>{
      if(!Rules.uuid(id))throw Error('无效资源');
      if(!['full','read','thumb'].includes(variant))throw Error('资源类型无效');
      const {data,error}=await Jnx.hub.download(id+'/'+variant);
      if(error)throw Error('暂时无法读取图片');
      return URL.createObjectURL(data);
    }
  };
})();
