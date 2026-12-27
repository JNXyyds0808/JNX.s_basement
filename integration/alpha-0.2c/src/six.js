import {avatarSource} from './profile.js';
export function communityApi(client,getState){
 const writes=new Set(['claim','alias','reserve','post','like','comment','buy','settle','shop']);
 function member(){
   const state=getState();
   if(state.status!=='ready'||!state.userId)throw Error('请登录后继续');
   return state.userId;
 }
 async function call(op,body={}){
   const actor=member();
   const request=writes.has(op)?{request:crypto.randomUUID(),...body}:body;
   const {data,error}=await client.rpc('jnx06_api',{op,body:request});
   if(actor!==member())throw Error('账号已变更');
   if(error)throw Error(error.code==='P0001'?error.message:'服务暂不可用，请稍后重试');
   if(op==='claim'||op==='post')document.dispatchEvent(new Event('jnx:points-changed'));
   return data;
 }
 const bucket=client.storage.from('jnx-community-v1');
 async function image(id){
   const actor=member();
   const {path}=await call('asset',{id});
   const {data,error}=await bucket.download(path,{cacheNonce:crypto.randomUUID()},{cache:'no-store'});
   if(error||actor!==member())throw Error('图片暂时不可用');
   return URL.createObjectURL(data);
 }
 async function upload(file,kind){
   const actor=member();
   if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>=16777216)throw Error('请选择小于 16 MiB 的 JPG、PNG 或 WebP');
   const canvas=document.createElement('canvas'),img=new Image(),url=URL.createObjectURL(file);
   try{
     img.src=url;await img.decode();
     const w=img.naturalWidth,h=img.naturalHeight;
     if(!w||!h||w*h>50000000)throw Error('图片尺寸超出限制');
     const ratio=Math.min(1,(kind==='shop'?960:1920)/Math.max(w,h));
     canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));
     const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
     ctx.drawImage(img,0,0,canvas.width,canvas.height);
     const encode=(type,q)=>new Promise(done=>canvas.toBlob(done,type,q));
     let blob=await encode('image/webp',.83);
     if(blob?.type!=='image/webp'||blob.size>3145728)blob=await encode('image/jpeg',.76);
     if(!blob||blob.size>3145728)throw Error('图片过大，请缩小后重试');
     if(actor!==member())throw Error('账号已变更');
     const {id,path}=await call('reserve',{kind});
     const {error}=await bucket.upload(path,blob,{contentType:blob.type,cacheControl:'0',upsert:false});
     if(error||actor!==member())throw Error('上传失败，请检查网络后重试');
     return id;
   }finally{canvas.width=canvas.height=1;URL.revokeObjectURL(url)}
 }
 async function roster(){
   const actor=member(),rows=[];
   for(let i=0; ;i+=200){
     const {data,error}=await client.from('profiles').select('id,username,display_name,avatar_url').order('id').range(i,i+199);
     if(error||actor!==member())throw Error('无法读取成员列表');
     for(const p of data){
       const name=p.display_name||p.username||'成员';
       rows.push({id:p.id,name,username:p.username,image:avatarSource(p),mark:[...name][0]});
     }
     if(data.length<200)return rows;
   }
 }
 return Object.freeze({call,image,upload,roster});
}
