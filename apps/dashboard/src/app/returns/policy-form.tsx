'use client';
import {useId,useState} from 'react';
import {Button} from '../../components/ui/button';
import {Select} from '../../components/ui/select';
import {Input} from '../../components/ui/input';
import {Checkbox} from '../../components/ui/checkbox';
import {Card,CardHeader,CardTitle,CardDescription} from '../../components/ui/card';
import {Notice} from '../../components/ui/notice';
import {updateReturnPolicy} from './actions';
import type {PolicyRow} from '../../lib/return-policy-admin';
export function ReturnPolicyForm({kind,options=[],current,disabled=false}:{kind:'product'|'category';options?:{id:string;name_ar:string}[];current?:PolicyRow;disabled?:boolean}){
 const allowedId=useId(),targetId=useId();
 const [allowed,setAllowed]=useState(current?.allowed??false),[target,setTarget]=useState(current?.target??''),[confirmed,setConfirmed]=useState(false);
 const ready=!disabled&&!!target&&confirmed;
 return <form action={updateReturnPolicy} className="grid gap-3" onSubmit={e=>{if(!ready)e.preventDefault()}}><input type="hidden" name="kind" value={kind}/><input type="hidden" name="expected" value={current?.updated_at??''}/>{current?<><input type="hidden" name="target" value={current.target}/><Card className="gap-1"><CardHeader><CardDescription>{kind==='product'?'المنتج المحدد':'التصنيف المحدد'}</CardDescription><CardTitle className="text-base">{current.target_name}</CardTitle></CardHeader></Card></>:<div className="grid gap-1.5"><label htmlFor={targetId}>{kind==='product'?'المنتج':'التصنيف'}</label><Select id={targetId} name="target" required value={target} onChange={e=>{setTarget(e.target.value);setConfirmed(false)}}><option value="">اختر</option>{options.map(o=><option key={o.id} value={o.id}>{o.name_ar}</option>)}</Select></div>}
 <div className="grid gap-1.5"><label htmlFor={allowedId}>الإرجاع</label><Select id={allowedId} aria-label="الإرجاع" name="allowed" value={String(allowed)} onChange={e=>{setAllowed(e.target.value==='true');setConfirmed(false)}}><option value="false">غير مسموح</option><option value="true">مسموح</option></Select></div>{allowed?<><label>مدة الإرجاع بالأيام<Input name="days" type="number" min={1} max={90} defaultValue={current?.days||7} onChange={()=>setConfirmed(false)} required/></label><label className="operation-check"><Checkbox name="delivery" value="yes" defaultChecked={current?.refund_delivery??false} onCheckedChange={()=>setConfirmed(false)}/> يشمل استرداد رسوم التوصيل</label></>:<input type="hidden" name="days" value="0"/>}
 <Notice>سياسة المنتج تتقدم على سياسة تصنيفه. لا تغير مبلغ مرتجع سبق تسجيله.</Notice><label className="operation-check"><Checkbox name="confirmed" value="yes" required checked={confirmed} onCheckedChange={v=>setConfirmed(v===true)}/> أؤكد السياسة</label><Button type="submit" disabled={!ready} pendingLabel="جارٍ حفظ السياسة…">حفظ السياسة</Button></form>
}
