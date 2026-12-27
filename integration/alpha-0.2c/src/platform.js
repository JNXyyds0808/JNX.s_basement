import {communityApi} from './six.js';
import {trackActivity} from './heartbeat.js';
import {createClient} from '@supabase/supabase-js';
import {createSessionStore} from './session.js';
import {getPins,setPins,getAppearance,setAppearance} from './preferences.js';
import {avatarSource} from './profile.js';

const client=createClient(JNX_LOCAL_API,JNX_LOCAL_PUBLISHABLE_KEY,{auth:{detectSessionInUrl:false}});
const root=new URL('../',document.currentScript.src);
const listeners=new Set();
let current={status:'loading'};
const route=path=>new URL(path||'./',root).href;
const heartbeat=trackActivity(client);
const store=createSessionStore(client,state=>{
  if(JNX_RELEASED) heartbeat(state);
  current=state;
  for(const notify of listeners)notify();
});
function watch(keys,notify){
  listeners.add(notify);
  window.addEventListener('storage',e=>{
    if(!e.key||e.key.startsWith('jnx-alpha-02c:'))notify();
  });
}
const read=key=>key==='environment'?getAppearance():getPins(current.userId).map(id=>id==='code'?'ai':id);
function write(key,value){
  if(key==='environment')return setAppearance(value);
  if(key!=='pins'||!current.userId)return false;
  return setPins(current.userId,value.map(id=>id==='ai'?'code':id));
}
async function roster({registrations=false}={}) {
  const session=current;
  if(session.status!=='ready')return [];
  const columns=registrations?'id,display_name,username,created_at':'id,display_name,username,avatar_url,last_seen_at';
  const items=[];
  for(let offset=0; ; offset+=200){
    const {data,error}=await client.from('profiles').select(columns)
      .order('id').range(offset,offset+199);
    if(current!==session){
      if(registrations)throw Error('账号状态已变更');
      return [];
    }
    if(error)throw error;
    for(const person of data){
      const name=person.display_name||person.username||'成员';
      items.push(registrations?{id:person.id,name,username:person.username,created:person.created_at}:
        {id:person.id,name,username:person.username,mark:[...name][0],image:avatarSource(person),last:person.last_seen_at});
    }
    if(data.length<200)return items;
  }
}
window.Jnx={six:communityApi(client,()=>current),read,write,watch,route,roster,pinLimit:4,account:()=>current,store};
window.addEventListener('pageshow',event=>{if(event.persisted)store.retry()});
