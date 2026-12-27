// The server counts elapsed time between successive visible-page pulses.
export function trackActivity(client){
  let active;
  let previous=0;
  async function beat(){
    if(!active || document.hidden || Date.now()-previous<55000)return;
    previous=Date.now();
    const user=active;
    client.rpc('jnx06_api',{op:'heartbeat',body:{}}).then(({data,error})=>{
      if(!error&&user===active&&data)document.dispatchEvent(new CustomEvent('jnx:rewards',{detail:data}));
    }).catch(()=>{});
    await client.from('profiles').update({last_seen_at:new Date(previous).toISOString()}).eq('id',active);
  }
  document.addEventListener('visibilitychange',beat);
  setInterval(beat,60000);
  return state=>{
    if(active!==state.userId)previous=0;
    active=state.status==='ready'?state.userId:null;
    if(active)setTimeout(beat,0);
  };
}
