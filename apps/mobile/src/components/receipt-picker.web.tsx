import {useEffect,useRef,useState} from 'react';
import {Button,Notice} from './ui';
const allowed=['image/jpeg','image/png','image/webp'];
const maxBytes=2*1024*1024;
type Selected={file:File;url:string};
function matchesImage(bytes:ArrayBuffer,mime:string){
 const b=new Uint8Array(bytes);
 if(mime==='image/png')return b.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>b[i]===n);
 if(mime==='image/jpeg')return b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255;
 if(mime==='image/webp')return b.length>=12&&[82,73,70,70].every((n,i)=>b[i]===n)&&[87,69,66,80].every((n,i)=>b[i+8]===n);
 return false;
}
export function ReceiptPicker({disabled,onBusy,onFile}:{disabled:boolean;onBusy:(busy:boolean)=>void;onFile:(bytes:ArrayBuffer,mime:string)=>Promise<void>}){
 const input=useRef<HTMLInputElement>(null),inFlight=useRef(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[selected,setSelected]=useState<Selected|null>(null),[ready,setReady]=useState(false);
 useEffect(()=>{if(selected)return()=>URL.revokeObjectURL(selected.url)},[selected]);
 const upload=async()=>{
  if(!selected||!ready||disabled||inFlight.current)return;
  inFlight.current=true;setBusy(true);onBusy(true);setError('');
  try{
   const bytes=await selected.file.arrayBuffer();
   if(bytes.byteLength===0||bytes.byteLength>maxBytes||!matchesImage(bytes,selected.file.type)){setError('الملف ليس صورة إيصال مدعومة. اختر لقطة شاشة أخرى.');setSelected(null);setReady(false);return}
   await onFile(bytes,selected.file.type);
   setSelected(null);setReady(false);
  }catch{setError('تعذر رفع الصورة. حاول مجدداً أو تحقق من الإيصال السابق.')}
  finally{inFlight.current=false;setBusy(false);onBusy(false)}
 };
 return <>
  <input ref={input} type="file" aria-label="اختيار لقطة شاشة لإيصال التحويل" accept={allowed.join(',')} hidden disabled={disabled||busy} onChange={e=>{
   const file=e.target.files?.[0];e.target.value='';if(!file||disabled||inFlight.current)return;
   setError('');setReady(false);setSelected(null);
   if(!allowed.includes(file.type)||file.size>maxBytes||file.size===0){setError('اختر لقطة شاشة PNG أو JPEG أو WebP لا تتجاوز 2 ميجابايت.');return}
   setSelected({file,url:URL.createObjectURL(file)});
  }}/>
  <Button label={selected?'اختيار لقطة شاشة أخرى':'اختيار لقطة شاشة الإيصال'} icon="upload" variant="secondary" disabled={disabled||busy} onPress={()=>input.current?.click()}/>
  {selected&&<>
   <Notice>تأكد من وضوح المبلغ والمرجع وتاريخ التحويل. لم تُرفع الصورة بعد.</Notice>
   <img key={selected.url} src={selected.url} alt="معاينة لقطة شاشة الإيصال" style={{display:'block',width:'100%',maxHeight:440,objectFit:'contain',borderRadius:12}} onLoad={()=>setReady(true)} onError={()=>{setReady(false);setSelected(null);setError('تعذر قراءة الصورة. اختر لقطة شاشة صالحة.')}}/>
   <Button label="رفع هذه الصورة" icon="upload" disabled={disabled||!ready} busy={busy} onPress={()=>void upload()}/>
   <Button label="إزالة الصورة المختارة" icon="trash" variant="ghost" disabled={disabled||busy} onPress={()=>{setSelected(null);setReady(false);setError('')}}/>
  </>}
  {!!error&&<Notice>{error}</Notice>}
 </>
}
