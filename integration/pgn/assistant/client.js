// Entry compiled with the site's existing public client config only. Shares the
// default Auth session but loads no roster, chat, site permissions or heartbeat.
import {createClient} from '@supabase/supabase-js';
const client=createClient(JNX_LOCAL_API,JNX_LOCAL_PUBLISHABLE_KEY,{auth:{detectSessionInUrl:false}});
let current=null,rev=0,ready=false,seen=null;
const watchers=new Set();
client.auth.onAuthStateChange((event,session)=>{
  const account=session?.user?.id||null;
  // A tab returning from Drive may repeat SIGNED_IN for the same session.
  const same=seen===session?.access_token;
  seen=session?.access_token;
  if(ready&&current===account&&(event==='TOKEN_REFRESHED'||same))return;
  current=account;ready=true;rev++;
  // Never wait for Supabase reentry inside an auth callback.
  for(const fn of watchers)setTimeout(fn,0);
});
async function check(promise){
  const start=rev;
  const result=await promise;
  if(start!==rev||!current||result.error)throw Error('请求未确认，请刷新后核对任务');
  return result;
}
window.PgnAuth=Object.freeze({
  ready(fn){watchers.add(fn);if(ready)setTimeout(fn,0)},
  get account(){return current},
  async coverage(){
    // Public, deduplicated atlas IDs only. Do not attach a member's bearer token.
    const res=await fetch(JNX_LOCAL_API+'/rest/v1/rpc/pgn_coverage',{
      method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
      headers:{apikey:JNX_LOCAL_PUBLISHABLE_KEY,'Content-Type':'application/json'},
      body:'{}',signal:AbortSignal.timeout(9000)
    });
    if(!res.ok)throw Error('地图进度暂不可用');
    const ids=await res.json();
    if(!Array.isArray(ids)||!ids.every(x=>typeof x==='string'&&/^[BR]-[A-F0-9]{10}$/.test(x)))throw Error('地图进度格式异常');
    return ids;
  },
  async archive(op,body={}){
    if(!current)throw Error('请登录归档账号');
    const start=rev;
    const r=await client.rpc('pgn_archive',{op,body});
    if(start!==rev||!current)throw Error('登录已变化，请刷新后核对');
    if(r.error){
      if(r.error.code==='P0001'&&/^PGN：/.test(r.error.message))throw Error(r.error.message.slice(4,120));
      throw Error('请求未确认，请刷新后核对批次');
    }
    return r.data;
  },
  async call(op,body={}){
    if(!current&&op==='list')return {role:'anonymous',rows:[]};
    if(!current)throw Error('需要登录');
    return (await check(client.rpc('pgn_desk',{op,body}))).data;
  },
  async photo(id,file){
    const result=await check(client.functions.invoke('pgn-origin',{body:{id,file}}));
    const type=result.response?.headers.get('x-pgn-image');
    if(!(result.data instanceof Blob)||!['image/jpeg','image/png','image/webp'].includes(type))throw Error('无法读取');
    return result.data.slice(0,result.data.size,type);
  },
  async put(batch,id,file){
    await check(client.storage.from('jnx-pgn-inbox').upload(batch+'/'+id,file,{contentType:file.type,cacheControl:'0',upsert:false}));
  }
});
