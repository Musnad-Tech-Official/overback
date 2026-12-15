'use client';
import {Input} from '../../../components/ui/input';
import {Checkbox} from '../../../components/ui/checkbox';
import {Textarea} from '../../../components/ui/textarea';
import {useState} from 'react';
import {catalogImportSchema,catalogImportV2Schema} from '@overback/validation';
import {Button} from '../../../components/ui/button';
import {SubmitButton} from '../../../components/ui/submit-button';
import {importDrafts} from './actions';
export function ImportForm({custom=false}:{custom?:boolean}){
 const [raw,setRaw]=useState(''),[checked,setChecked]=useState(false),[error,setError]=useState('');
 let parsed:ReturnType<typeof catalogImportV2Schema.safeParse>|null=null;try{if(new TextEncoder().encode(raw).length<=240000)parsed=(custom?catalogImportV2Schema:catalogImportSchema).safeParse(JSON.parse(raw))}catch{}
 const rows=parsed?.success?parsed.data:null;
 return <form action={importDrafts} className="grid gap-3"><label>ملف JSON (حتى 240 كيلوبايت)<Input type="file" accept=".json,application/json" onChange={async e=>{const file=e.target.files?.[0];setChecked(false);setError('');if(!file)return;if(file.size>240000){setError('حجم الملف يتجاوز الحد.');return}try{setRaw(await file.text())}catch{setError('تعذر قراءة الملف.')}}}/></label><label>أو ألصق بيانات المنتجات<Textarea name="payload" dir="ltr" value={raw} onChange={e=>{setRaw(e.target.value);setChecked(false);setError('')}} maxLength={240000} className="w-full min-h-40 rounded-lg border border-[var(--border)] p-3"/></label>
 {error&&<p role="alert">{error}</p>}{raw&&!rows&&<p role="alert">تنسيق غير صالح أو رموز مكررة أو عدد أكبر من الحد.</p>}{rows&&<div className="grid gap-2"><strong>{rows.length} منتج · {rows.reduce((n,r)=>n+r.variants.length,0)} متغير</strong>{rows.map((r,i)=><p key={i}>{r.name_ar} — {r.variants.map(v=>v.sku).join('، ')}</p>)}</div>}
 <label><Checkbox name="confirmed" value="yes" checked={checked} onCheckedChange={nextChecked=>setChecked((nextChecked===true))} disabled={!rows}/> راجعت البيانات وأوافق على إنشاء مسودات جديدة فقط.</label><SubmitButton disabled={!rows||!checked||!!error}>استيراد المسودات</SubmitButton><Button type="button" variant="outline" onClick={()=>{setRaw('');setChecked(false);setError('')}}>مسح</Button></form>;
}
