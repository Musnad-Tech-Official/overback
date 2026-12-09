// Browser-only preprocessing. Keep originals when already within the upload cap.
const limit=2*1024*1024,sourceLimit=24*1024*1024;
export async function prepareWebReceipt(file:Blob):Promise<{blob:Blob;compressed:boolean}>{
 if(file.size<=0||file.size>sourceLimit)throw Error('image source size');
 if(file.size<=limit)return {blob:file,compressed:false};
 const url=URL.createObjectURL(file),image=new Image();
 try{
  image.src=url;await image.decode();
  if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>50_000_000)throw Error('image dimensions');
  // Never aggressively shrink small text. At most downscale the longer side to 2200px.
  const canvas=document.createElement('canvas'),ratio=Math.min(1,2200/Math.max(image.naturalWidth,image.naturalHeight));
  canvas.width=Math.round(image.naturalWidth*ratio);canvas.height=Math.round(image.naturalHeight*ratio);
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas unavailable');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
  for(const quality of [.94,.88,.82,.76]){
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
   if(blob&&blob.size>0&&blob.size<=limit)return {blob,compressed:true};
  }
  throw Error('cannot compress without excessive quality loss');
 }finally{URL.revokeObjectURL(url)}
}
