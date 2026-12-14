'use client';
import {useState} from 'react';
import {Button} from '../../components/ui/button';
import {Select} from '../../components/ui/select';
import {Input} from '../../components/ui/input';
import {Checkbox} from '../../components/ui/checkbox';
import {updateReturnPolicy} from './actions';
import type {PolicyRow} from '../../lib/return-policy-admin';
export function ReturnPolicyForm({kind,options=[],current,disabled=false}:{kind:'product'|'category';options?:{id:string;name_ar:string}[];current?:PolicyRow;disabled?:boolean}){
 const [allowed,setAllowed]=useState(current?.allowed??false);
 return <form action={updateReturnPolicy} className="grid gap-3"><input type="hidden" name="kind" value={kind}/><input type="hidden" name="expected" value={current?.updated_at??''}/>{current?<><input type="hidden" name="target" value={current.target}/><p className="rounded-lg border p-3 font-medium">{current.target_name}</p></>:<label>{kind==='product'?'المنتج':'التصنيف'}<Select name="target" required defaultValue=""><option value="">اختر</option>{options.map(o=><option key={o.id} value={o.id}>{o.name_ar}</option>)}</Select></label>}
 <label>الإرجاع<Select name="allowed" value={String(allowed)} onChange={e=>setAllowed(e.target.value==='true')}><option value="false">غير مسموح</option><option value="true">مسموح</option></Select></label>{allowed?<><label>مدة الإرجاع بالأيام<Input name="days" type="number" min={1} max={90} defaultValue={current?.days||7} required/></label><label className="operation-check"><Checkbox name="delivery" value="yes" defaultChecked={current?.refund_delivery??false}/> يشمل استرداد رسوم التوصيل</label></>:<input type="hidden" name="days" value="0"/>}
 <p className="text-xs text-muted-foreground">سياسة المنتج المحددة تتقدم على سياسة تصنيفه. تنطبق السياسة عند التحقق من أهلية الإرجاع، ولا تغير مبلغ مرتجع سبق تسجيله.</p><label className="operation-check"><Checkbox name="confirmed" value="yes" required/> أؤكد السياسة</label><Button type="submit" disabled={disabled||!current&&!options.length} pendingLabel="جارٍ حفظ السياسة…">حفظ السياسة</Button></form>
}
