'use client';
import {Checkbox} from '../../../../components/ui/checkbox';
import {useState} from 'react';
import {Button} from '../../../../components/ui/button';
import {Dialog} from '../../../../components/ui/dialog';
import {SubmitButton} from '../../../../components/ui/submit-button';
import {manageOptionLifecycle} from './lifecycle-actions';
type Props={product:string;variant:string;region?:string;page:number;label:string;active:boolean;price?:string;canDelete:boolean};
export function OptionLifecycleControl({product,variant,region,page,label,active,price,canDelete}:Props){
 const [action,setAction]=useState<'toggle'|'delete'|null>(null);
 const entity=region?'السعر':'الخيار',toggleLabel=active?'تعطيل '+entity:'تفعيل '+entity;
 return <><div className="flex flex-wrap items-center gap-1">
  <Button type="button" size="sm" variant="ghost" onClick={()=>setAction('toggle')}>{toggleLabel}</Button>
  {<Button type="button" size="sm" variant="danger" onClick={()=>setAction('delete')}>حذف {entity}</Button>}
 </div>
 <Dialog open={action!==null} title={action==='delete'?'حذف '+entity:toggleLabel} onClose={()=>setAction(null)}>
 {action&&<form action={manageOptionLifecycle} className="grid gap-3">
  <input type="hidden" name="product" value={product}/><input type="hidden" name="variant" value={variant}/><input type="hidden" name="region" value={region??''}/><input type="hidden" name="page" value={page}/><input type="hidden" name="action" value={action}/><input type="hidden" name="expected_active" value={String(active)}/><input type="hidden" name="expected_price" value={price??''}/>
  <p className="font-bold break-words">{label}</p>
  <p className="text-sm text-[var(--muted)]">{action==='delete'?'حذف نهائي لسجل غير مستخدم ضمن مسودة لم تنشر سابقاً. لا تُحذف سجلات المخزون أو الطلبات.':active?'لن يتوفر هذا '+entity+' للشراء الجديد بعد التعطيل. تبقى العمليات السابقة محفوظة.':'تتوقف إمكانية الشراء على حالة المنتج والمنطقة والأسعار والمخزون.'}</p>
  {action==='delete'&&(!canDelete||active)?<p role="alert" className="text-sm text-destructive">لا يمكن حذف هذا السجل الآن. عطّله أولاً؛ السجلات المنشورة سابقاً أو المرتبطة بمخزون أو طلبات تبقى محفوظة.</p>:<label className="operation-check"><Checkbox name="confirmed" value="yes" required/>أؤكد الإجراء.</label>}
  <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" onClick={()=>setAction(null)}>إلغاء</Button><SubmitButton disabled={action==='delete'&&(!canDelete||active)} variant={action==='delete'||active?'danger':'default'}>تأكيد</SubmitButton></div>
 </form>}
 </Dialog></>;
}
