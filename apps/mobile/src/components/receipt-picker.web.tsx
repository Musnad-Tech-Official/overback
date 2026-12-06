import {useRef,useState} from 'react';
import {Button,Notice} from './ui';
const allowed=['image/jpeg','image/png','image/webp'];
export function ReceiptPicker({disabled,onBusy,onFile}:{disabled:boolean;onBusy:(busy:boolean)=>void;onFile:(bytes:ArrayBuffer,mime:string)=>Promise<void>}){
 const input=useRef<HTMLInputElement>(null),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
 return <><input ref={input} type="file" aria-label="صورة إيصال التحويل" accept={allowed.join(',')} hidden disabled={disabled||busy} onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;setFailed(false);if(!allowed.includes(file.type)||file.size>2097152||file.size===0){setFailed(true);return}setBusy(true);onBusy(true);try{await onFile(await file.arrayBuffer(),file.type)}catch{setFailed(true)}finally{setBusy(false);onBusy(false)}}}/><Button label="اختيار صورة الإيصال" variant="secondary" busy={busy} disabled={disabled||busy} onPress={()=>input.current?.click()}/>{failed&&<Notice>تعذر رفع الصورة. اختر JPEG أو PNG أو WebP لا يتجاوز حجمها 2 ميجابايت، أو تحقق من حالة الإيصال السابق.</Notice>}</>
}
