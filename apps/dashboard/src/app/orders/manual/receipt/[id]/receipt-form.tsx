'use client';
import {useRef,useState,type FormEvent} from 'react';
import {Button} from '../../../../../components/ui/button';
import {Card} from '../../../../../components/ui/card';
import {Input} from '../../../../../components/ui/input';
import {Notice} from '../../../../../components/ui/notice';
import {attachManualReceipt,manualReceiptStatus} from '../../actions';
export function ReceiptForm({id,initialPresent}:{id:string;initialPresent:boolean}){
 const [present,setPresent]=useState(initialPresent),[busy,setBusy]=useState(false),[done,setDone]=useState(false),[message,setMessage]=useState('');
 const lock=useRef(false);
 async function send(e:FormEvent<HTMLFormElement>){e.preventDefault();if(lock.current||done)return;const data=new FormData(e.currentTarget);data.set('order_id',id);lock.current=true;setBusy(true);setMessage('');
 try{const r=await attachManualReceipt(data);if(r.ok){setDone(true);setPresent(true)}else{setMessage(r.error);const q=await manualReceiptStatus(id);if(q.ok)setPresent(q.present)}}catch{setMessage('تعذر الاتصال. تحقق من الإيصال ثم أعد إرسال المرجع نفسه.')}finally{setBusy(false);lock.current=false}}
 return <Card className="grid gap-4"><Notice>إرسال صورة الإيصال لا يعني اعتماد الحوالة. يتحقق المحاسب من وصول المبلغ الفعلي.</Notice>{done?<Notice>تم إرسال الإيصال للمراجعة.</Notice>:<form onSubmit={send} className="grid gap-3">{present?<Notice>الصورة موجودة بالفعل، لا يلزم إعادة رفعها.</Notice>:<label>لقطة شاشة الإيصال<Input type="file" name="receipt" accept="image/jpeg,image/png,image/webp" required disabled={busy}/><small>JPEG أو PNG أو WebP، حتى 2 ميجابايت.</small></label>}<label>رقم مرجع الحوالة<Input name="reference" maxLength={120} required disabled={busy}/></label>{message&&<Notice error>{message}</Notice>}<Button type="submit" disabled={busy}>{busy?'جاري الإرسال...':'إرسال للمراجعة'}</Button></form>}</Card>
}
