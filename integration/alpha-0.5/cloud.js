'use strict';
// Served only by the Pages candidate. The platform owns auth and refresh.
const Backend=(()=>{
  let user;
  let alive=true;
  const ready=new Promise((resolve,reject)=>{
    function check(){
      const session=Jnx.account();
      if(user&&(session.status!=='ready'||session.userId!==user)){
        alive=false;
        document.body.replaceChildren();location.replace('../');return;
      }
      if(session.status==='loading')return;
      if(session.status!=='ready'){reject(Error('请先在主站登录，再进入创作空间。'));return}
      user=session.userId;resolve();
    }
    Jnx.watch([],check);check();
  });
  async function request(op,body={}){
    await ready;
    if(!alive)throw Error('会话已变化');
    const {data,error}=await Jnx.hub.rpc(op,body);
    if(!alive)throw Error('会话已变化');
    if(error)throw Error(error.code==='P0001'?error.message:'请求未完成。请检查登录、权限和服务状态。');
    return data;
  }
  return {state:page=>request('state',{page}),send:request,archive:'../archive.html',home:'../',chat:'../chat/#chat=group',ai:'../legacy.html?tool=code',preview:false};
})();
const Store=(()=>{
  const partial=new WeakMap();
  async function upload(file,thumb){
    const pending=partial.get(file)||{key:crypto.randomUUID(),full:false};
    partial.set(file,pending);
    for(const [path,blob] of [['full',file],['thumb',thumb]]){
      if(path==='full'&&pending.full)continue;
      const {error}=await Jnx.hub.upload(pending.key+'/'+path,blob);
      if(error)throw Error('存储写入失败，请检查网络、权限和容量后重试');
      if(path==='full')pending.full=true;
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
    url:async(id,mini)=>{
      if(!Rules.uuid(id))throw Error('无效资源');
      const {data,error}=await Jnx.hub.download(id+(mini?'/thumb':'/full'));
      if(error)throw Error('暂时无法读取图片');
      return URL.createObjectURL(data);
    }
  };
})();
