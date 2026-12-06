import {Notice} from './ui';
// Native transfers remain disabled until a compatible native picker is locked and verified.
export function ReceiptPicker(_props:{disabled:boolean;onBusy:(busy:boolean)=>void;onFile:(bytes:ArrayBuffer,mime:string)=>Promise<void>}){return <Notice>رفع الإيصال على الهاتف غير مفعّل. استخدم نسخة الويب للاختبار فقط.</Notice>}
