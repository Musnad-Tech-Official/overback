'use client';
import {Checkbox} from '../../components/ui/checkbox';
import {useActionState,useState} from 'react';
import {Button} from '../../components/ui/button';
import {Select} from '../../components/ui/select';
import {SubmitButton} from '../../components/ui/submit-button';
import {manageProductBatch} from './actions';
type Product={id:string;name:string;active:boolean;archive:string};
const labels:Record<string,string>={success:'تم الإجراء',stale:'تغيرت الحالة؛ حدّث القائمة', 'not-ready':'المنتج غير جاهز للنشر',denied:'غير مصرح',unknown:'النتيجة غير مؤكدة؛ تحقق قبل إعادة المحاولة'};
export function ProductBatch({products,archived}:{products:Product[];archived:boolean}){
 const [open,setOpen]=useState(false),[action,setAction]=useState(archived?'restore':'unpublish'),[selected,setSelected]=useState<string[]>([]);
 const [state,submit,pending]=useActionState(manageProductBatch,{message:'',results:[]});
 const eligible=products.filter(p=>action==='publish'?!p.active:action==='unpublish'?p.active:true);
 const names=new Map(products.map(p=>[p.id,p.name]));
 const locked=pending||state.results.length>0;
 return <div className="grid gap-2 min-w-0">
 <div><Button type="button" variant="outline" disabled={pending} onClick={()=>setOpen(v=>!v)}>{open?'إخفاء الإجراءات الجماعية':'إجراءات جماعية'}</Button></div>
 {open&&<form action={submit} className="grid gap-3 rounded-xl border border-[var(--border)] p-3" aria-label="إجراءات المنتجات الجماعية">
 <label>الإجراء<Select name="batch_action" value={action} disabled={locked} onChange={e=>{setAction(e.target.value);setSelected([])}}>{archived?<option value="restore">استعادة كغير منشور</option>:<><option value="publish">نشر</option><option value="unpublish">إلغاء النشر</option><option value="archive">أرشفة</option></>}</Select></label>
 <p className="text-sm text-[var(--muted)]">اختر حتى عشرة منتجات من الصفحة الحالية. كل منتج يُعالج على حدة، ولا يتم حذف أي سجل أو تعديل المخزون.</p>
 <div className="grid gap-2 max-h-64 overflow-auto">{eligible.map(p=><label key={p.id} className="flex items-center gap-2"><Checkbox name="batch_product" value={p.id+'|'+p.active+'|'+p.archive} checked={selected.includes(p.id)} disabled={locked||(!selected.includes(p.id)&&selected.length>=10)} onCheckedChange={nextChecked=>setSelected(prev=>(nextChecked===true)?[...prev,p.id]:prev.filter(id=>id!==p.id))}/><span className="break-words min-w-0">{p.name}</span></label>)}</div>
 {!eligible.length&&<p>لا توجد منتجات مؤهلة لهذا الإجراء في الصفحة الحالية.</p>}
 <div className="flex flex-wrap gap-2 items-center"><span>المحدد: {selected.length} / 10</span><Button type="button" variant="ghost" disabled={locked||!eligible.length} onClick={()=>setSelected(eligible.slice(0,10).map(p=>p.id))}>تحديد أول 10</Button><Button type="button" variant="ghost" disabled={locked} onClick={()=>setSelected([])}>إلغاء التحديد</Button></div>
 <label className="flex gap-2 items-center"><Checkbox name="confirmed" value="yes" required disabled={locked}/>أؤكد تنفيذ الإجراء على المنتجات المحددة.</label>
 <SubmitButton disabled={locked||selected.length===0} pendingLabel="جارٍ معالجة المنتجات…">تنفيذ الإجراء الجماعي</SubmitButton>
 {state.message&&<div role="status" className="grid gap-2"><p>{state.message}</p>{state.results.map(r=><p key={r.id} className="break-words text-sm">{names.get(r.id)??r.id}: {labels[r.status]??labels.unknown}</p>)}{state.results.length>0&&<Button type="button" variant="outline" onClick={()=>window.location.reload()}>تحديث القائمة</Button>}</div>}
 </form>}</div>;
}
