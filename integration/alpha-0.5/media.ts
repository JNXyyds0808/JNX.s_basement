// jnx-private-media. Validate each user JWT and the current publication snapshot
// in one caller-scoped PostgREST request before streaming an immutable derivative.
const cors = {
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type, x-region",
  "Access-Control-Allow-Methods":"POST, OPTIONS",
  "Access-Control-Expose-Headers":"X-JNX-Type",
  "Cache-Control":"private, no-store, max-age=0",
  "CDN-Cache-Control":"no-store",
  "X-Content-Type-Options":"nosniff",
};
const refuse = (status=404)=>new Response(null,{status,headers:cors});
Deno.serve(async (req:Request)=>{
  if(req.method==="OPTIONS")return refuse(204);
  if(req.method!=="POST")return refuse(405);
  const authorization=req.headers.get("Authorization")||"";
  if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization))return refuse(401);
  if(Number(req.headers.get("content-length")||0)>512)return refuse(413);
  const root=Deno.env.get("SUPABASE_URL");
  const anon=Deno.env.get("SUPABASE_ANON_KEY");
  const admin=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!root||!anon||!admin)return refuse(503);
  try{
    const {key}=await req.json();
    if(typeof key!=="string"||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/(read|thumb)$/.test(key))return refuse();
    const acl=await fetch(root+"/rest/v1/rpc/jnx05_api",{
      method:"POST",headers:{authorization,apikey:anon,"Content-Type":"application/json"},
      body:JSON.stringify({op:"media",body:{key}}),signal:AbortSignal.timeout(6000),
    });
    if(!acl.ok||await acl.json()!==true)return refuse();
    const asset=await fetch(root+"/storage/v1/object/authenticated/jnx-library-v1/"+key,{
      headers:{Authorization:"Bearer "+admin,apikey:admin},
      redirect:"error",signal:AbortSignal.timeout(15000),
    });
    const type=(asset.headers.get("Content-Type")||"").split(";")[0];
    if(!asset.ok||!["image/jpeg","image/webp","image/png"].includes(type))return refuse();
    return new Response(asset.body,{headers:{...cors,"Content-Type":"application/octet-stream","X-JNX-Type":type}});
  }catch{return refuse()}
});
