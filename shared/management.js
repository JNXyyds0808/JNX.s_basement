// A view preference only. The API still checks auth.uid() on every owner action.
window.JnxManagement=(()=>{
  const key='jnx05:management';
  const enter=document.querySelector('#enter-management');
  const clear=()=>{try{sessionStorage.removeItem(key)}catch{}};
  function active(user){
    try{return new URLSearchParams(location.search).has('manage')&&user&&sessionStorage.getItem(key)===user}
    catch{return false}
  }
  let checked=null;
  function refresh(){
    const {status,userId}=Jnx.account();
    if(status==='loading')return;
    if(status!=='ready'){
      clear();checked=null;
      if(enter)enter.hidden=true;
      return;
    }
    if(!enter||checked===userId)return;
    enter.hidden=true;
    checked=userId;
    // Use the actual works owner flag. An announcement admin is not sufficient.
    Jnx.hub.rpc('library',{}).then(({data,error})=>{
      if(checked!==userId||Jnx.account().userId!==userId)return;
      if(error){checked=null;return}
      if(data?.owner!==true)return;
      enter.onclick=()=>{
        if(Jnx.account().userId!==userId)return;
        try{sessionStorage.setItem(key,userId)}catch{enter.textContent='请允许会话存储';return}
        location.assign(Jnx.route('hub/?manage#manage'));
      };
      enter.hidden=false;
    }).catch(()=>{checked=null});
  }
  if(enter)clear();
  Jnx.watch([],refresh);refresh();
  addEventListener('pageshow',e=>{
    if(!e.persisted)return;
    if(enter){clear();checked=null;refresh()}
    else if(new URLSearchParams(location.search).has('manage'))location.reload();
  });
  return {active,clear};
})();
