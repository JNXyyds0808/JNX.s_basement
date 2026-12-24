// Only called from the existing JNX Pages origin. No password form, no token copying,
// no connection from the private ChatGPT preview.
const BASE='https://jnxyyds0808.github.io/JNX.s_basement/';
const URL='https://qdehfgjifhtczkrpuadl.supabase.co';
const KEY='sb_publishable_ChrvUYG2OES6q2kCpkBJcA_uaAmfOVp';
const SDK='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js';
export function isJnxOrigin(){
 return typeof location!=='undefined'&&location.origin==='https://jnxyyds0808.github.io'&&location.pathname.toLowerCase().startsWith('/jnx.s_basement/christmas');
}
let clientPromise;
async function client(){
 if(!isJnxOrigin())throw Error('仅在 JNX 网站启用账号留言。');
 if(!clientPromise)clientPromise=(async()=>{
  if(!window.supabase){await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=SDK;s.onload=resolve;s.onerror=()=>reject(Error('账号组件暂时不可用。'));document.head.append(s)})}
  return window.supabase.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 })().catch(e=>{clientPromise=null;throw e});
 return clientPromise;
}
// The public endpoint exposes only the aggregate integer, never message data.
export async function jnxMessageCount(){
 if(!isJnxOrigin())return 0;
 const response=await fetch(URL+'/rest/v1/christmas_wall_stats?select=total&singleton=eq.true',{headers:{apikey:KEY},cache:'no-store'});
 if(!response.ok)throw Error('留言数量暂不可用。');
 const rows=await response.json(),n=Number(rows?.[0]?.total);
 if(!Number.isSafeInteger(n)||n<0)throw Error('留言数量无效。');
 return n;
}
export async function jnxUser(){
 const db=await client();const {data:{user},error}=await db.auth.getUser();
 if(error||!user||user.is_anonymous)return null;
 const profile=await db.from('profiles').select('username').eq('id',user.id).maybeSingle();
 if(profile.error||!profile.data?.username)return null;
 return {username:profile.data.username};
}
export async function jnxMessages(){
 const db=await client(),r=await db.from('christmas_wall_messages').select('id,username,created_at,content').order('created_at',{ascending:false}).limit(100);
 if(r.error)throw Error('留言服务暂未启用或连接失败。');
 return r.data||[];
}
export async function jnxPost(content){
 const db=await client();const r=await db.from('christmas_wall_messages').insert({content});
 if(r.error){if(r.error.code==='23505')throw Error('请稍等一分钟再留言。');throw Error('提交未完成，请检查登录状态与留言服务。')}
}
export {BASE as jnxHome};
