import {File} from 'expo-file-system';
import {ImageManipulator,SaveFormat} from 'expo-image-manipulator';
export const nativeReceiptCompressionAvailable=true;
export type PreparedNativeReceipt={uri:string;bytes:ArrayBuffer;compressed:boolean;temporary:boolean};
const limit=2*1024*1024,sourceLimit=24*1024*1024;
export function disposeNativeReceipt(uri:string){try{const f=new File(uri);if(f.exists)f.delete()}catch{/* cache cleanup best effort */}}
function supported(bytes:ArrayBuffer){
 const b=new Uint8Array(bytes);
 return b.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>b[i]===n)||b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255||b.length>=12&&[82,73,70,70].every((n,i)=>b[i]===n)&&[87,69,66,80].every((n,i)=>b[i+8]===n);
}
export async function prepareNativeReceipt(asset:{uri:string;width:number;height:number}):Promise<PreparedNativeReceipt>{
 const source=new File(asset.uri);
 if(!source.exists||source.size<=0||source.size>sourceLimit||!Number.isFinite(asset.width)||!Number.isFinite(asset.height)||asset.width<1||asset.height<1||asset.width*asset.height>50_000_000)throw Error('image source size');
 const header=await source.arrayBuffer();
 if(!supported(header))throw Error('unsupported receipt image');
 if(header.byteLength<=limit)return {uri:asset.uri,bytes:header,compressed:false,temporary:false};
 // Avoid aggressive resizing; preview the exact output before customer approval.
 const context=ImageManipulator.manipulate(asset.uri);
 try{
  if(Math.max(asset.width,asset.height)>2200)context.resize(asset.width>=asset.height?{width:2200}:{height:2200});
  const image=await context.renderAsync();
  try{
   for(const compress of [.94,.88,.82,.76]){
    const result=await image.saveAsync({format:SaveFormat.JPEG,compress});
    let keep=false;
    try{
     const output=new File(result.uri);
     if(output.exists&&output.size>0&&output.size<=limit){const bytes=await output.arrayBuffer();if(bytes.byteLength<=limit&&supported(bytes)){keep=true;return {uri:result.uri,bytes,compressed:true,temporary:true}}}
    }finally{if(!keep)disposeNativeReceipt(result.uri)}
   }
  }finally{image.release()}
 }finally{context.release()}
 throw Error('cannot compress without excessive quality loss');
}
