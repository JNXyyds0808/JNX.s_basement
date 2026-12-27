// Supabase Edge Function pgn-origin. Server credential only after an Auth+lease
// check by the caller-scoped RPC. Never redirect to a reusable signed URL.
const headers={
 'Access-Control-Allow-Origin':'*',
 'Access-Control-Allow-Methods':'POST, OPTIONS',
 'Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type, x-region',
 'Access-Control-Expose-Headers':'x-pgn-image',
 'Cache-Control':'private, no-store, max-age=0','CDN-Cache-Control':'no-store',
 'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'",
};
const stop=(status=404)=>new Response(null,{status,headers});
const isUuid=(s:unknown)=>typeof s==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s);
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return stop(204);
 if(req.method!=='POST')return stop(405);
 const authorization=req.headers.get('Authorization')||'';
 if(!/^Bearer [\w.-]+$/.test(authorization))return stop(401);
 if(Number(req.headers.get('Content-Length')||0)>512)return stop(413);
 const root=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!root||!key||!service)return stop(503);
 try{
  const {id,file}=await req.json();
  if(!isUuid(id)||!isUuid(file))return stop();
  const access=await fetch(root+'/rest/v1/rpc/pgn_desk',{
   method:'POST',headers:{authorization,apikey:key,'Content-Type':'application/json'},
   body:JSON.stringify({op:'photo',body:{id,file}}),redirect:'error',signal:AbortSignal.timeout(6000)});
  if(!access.ok)return stop();
  const {path,mime,bytes}=await access.json();
  if(path!==id+'/'+file||!['image/jpeg','image/png','image/webp'].includes(mime)||!(Number.isInteger(bytes)&&bytes>=12&&bytes<=12582912))return stop();
  const result=await fetch(root+'/storage/v1/object/authenticated/jnx-pgn-inbox/'+path,{
   headers:{Authorization:'Bearer '+service,apikey:service},redirect:'error',signal:AbortSignal.timeout(15000)});
  const length=result.headers.get('Content-Length');
  if(!result.ok||result.headers.get('Content-Type')?.split(';')[0]!==mime||(length!==null&&Number(length)!==bytes))return stop();
  const blob=new Uint8Array(await result.arrayBuffer()),start=String.fromCharCode(...blob.slice(0,12));
  const actual=start.startsWith('\xff\xd8\xff')?'image/jpeg':start.startsWith('\x89PNG\r\n\x1a\n')?'image/png':
    start.startsWith('RIFF')&&start.slice(8)==='WEBP'?'image/webp':null;
  if(blob.length!==bytes||actual!==mime)return stop();
  return new Response(blob,{headers:{...headers,'Content-Type':'application/octet-stream','x-pgn-image':mime}});
 }catch{return stop()}
});
