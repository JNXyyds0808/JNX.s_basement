export const local=false;
export function configure(){}
async function send(path,{body,key}={}){
 const form=body instanceof FormData;
 const res=await fetch('./api/v1/'+path,{
   method:body?'POST':'GET', credentials:'same-origin',cache:'no-store',
   headers:body?{'X-PGN':'1',...(!form&&{'Content-Type':'application/json'}),...(key&&{'Idempotency-Key':key})}:{},
   body:form?body:JSON.stringify(body)
 });
 if(!res.ok){
  const detail=(await res.json().catch(()=>({}))).detail;
  throw Error(typeof detail==='string'?detail:'请求失败，请检查后重试');
 }
 return res;
}
export async function request(path,options){return (await send(path,options)).json()}
export async function preview(id){return (await send('photos/'+encodeURIComponent(id)+'/preview')).blob()}
