'use strict';
// Decode one source per job. Re-encode public-facing derivatives locally.
// The owner-only full object always retains the original bytes.
async function variants(file,previewOnly=false){
  Rules.check(['image/png','image/jpeg','image/webp'].includes(file.type)&&file.size<16*1024*1024,
    '请选择小于 16 MB 的 JPG、PNG 或 WebP。HEIC 请先导出为 JPEG。');
  let src,objectURL;
  try{
    if(typeof createImageBitmap==='function'){
      try{src=await createImageBitmap(file)}catch{}
    }
    if(!src){
      objectURL=URL.createObjectURL(file);
      src=new Image();src.src=objectURL;await src.decode();
    }
    const w=src.naturalWidth||src.width,h=src.naturalHeight||src.height;
    Rules.check(w>0&&h>0&&w*h<=50000000,'单页不能超过 5000 万像素');
    async function render(width,height,quality){
      const canvas=document.createElement('canvas');
      const scale=Math.min(1,width/w,height/h);
      canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
      try{
        const ctx=canvas.getContext('2d',{alpha:false});
        Rules.check(ctx,'设备内存不足，请分批上传');
        ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.imageSmoothingQuality='high';ctx.drawImage(src,0,0,canvas.width,canvas.height);
        const encode=(type,q)=>new Promise(resolve=>canvas.toBlob(resolve,type,q));
        let blob=await encode('image/webp',quality);
        if(blob?.type!=='image/webp')blob=await encode('image/jpeg',quality);
        Rules.check(blob?.size>0&&blob.size<16*1024*1024,'图片处理失败，请缩小原件后重试');
        return blob;
      }finally{canvas.width=canvas.height=1}
    }
    const thumb=await render(320,480,.78);
    if(previewOnly)return {thumb};
    const reading=await render(1600,4096,.90);
    return {full:file,read:reading,thumb};
  }finally{
    src?.close?.();if(objectURL)URL.revokeObjectURL(objectURL);
  }
}
