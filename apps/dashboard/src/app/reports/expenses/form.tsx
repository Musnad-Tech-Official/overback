'use client';
import {useActionState,useState,startTransition} from 'react';
import {Input} from '../../../components/ui/input';
import {Select} from '../../../components/ui/select';
import {Button} from '../../../components/ui/button';
import {Notice} from '../../../components/ui/notice';
import {Checkbox} from '../../../components/ui/checkbox';
import {saveExpense} from './actions';
export function VoucherForm({request,original,accounts,categories}:{request:string;original?:string;accounts?:{id:string;label:string;balance:string}[];categories?:Record<string,string>}){
 const [error,submit,pending]=useActionState(saveExpense,'');
 const [confirmed,confirm]=useState(false),[amount,setAmount]=useState('');
 const [stableId]=useState(request);
 return <form className="grid gap-3" aria-busy={pending} onSubmit={e=>{
  e.preventDefault(); if(!confirmed||pending)return;
  const data=new FormData(e.currentTarget);startTransition(()=>submit(data));
 }}>
  <input type="hidden" name="request" value={stableId}/>
  <input type="hidden" name="action" value={original?'reverse':'pay'}/>
  {original&&<input type="hidden" name="original" value={original}/>}
  <fieldset disabled={pending} className="grid min-w-0 gap-3 sm:grid-cols-2">
   {!original&&<>
    <label>نوع المصروف<Select name="category" required defaultValue="" onChange={()=>confirm(false)}>
     <option value="" disabled>اختر النوع</option>
     {Object.entries(categories??{}).map(([key,label])=><option key={key} value={key}>{label}</option>)}
    </Select></label>
    <label>حساب الدفع<Select name="account" required defaultValue="" onChange={()=>confirm(false)}>
     <option value="" disabled>اختر الحساب</option>
     {accounts?.map(a=><option key={a.id} value={a.id}>{a.label} · {a.balance} ر.ي</option>)}
    </Select></label>
    <label>المبلغ بالريال اليمني<Input name="amount" dir="ltr" inputMode="decimal" autoComplete="off" required maxLength={15} value={amount}
      onChange={e=>{setAmount(e.target.value.replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)&15)).replace(/٫/g,'.'));confirm(false)}}/></label>
   </>}
   <label>{original?'سبب العكس':'بيان المصروف'}<Input name="reason" minLength={3} maxLength={250} required onChange={()=>confirm(false)}/></label>
   <label className="operation-check sm:col-span-2"><Checkbox name="confirmed" required value="yes" checked={confirmed} onCheckedChange={v=>confirm(v===true)}/>
    {original?'أؤكد إعادة المبلغ إلى الحساب الأصلي بقيد عكسي.':'أؤكد دفع المبلغ من الحساب المحدد.'}</label>
  </fieldset>
  {error&&<Notice error>{error}</Notice>}
  <Button className="sm:w-fit" variant={original?'destructive':'default'} type="submit" disabled={!confirmed||pending}>{pending?'جارٍ التسجيل…':original?'تأكيد عكس السند':'تسجيل المصروف'}</Button>
 </form>
}
