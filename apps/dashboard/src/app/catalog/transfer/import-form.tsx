'use client';
import {Input} from '../../../components/ui/input';
import {Checkbox} from '../../../components/ui/checkbox';
import {Textarea} from '../../../components/ui/textarea';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../../components/ui/card';
import {Badge} from '../../../components/ui/badge';
import {useRef,useState,useMemo} from 'react';
import {catalogImportSchema,catalogImportV2Schema} from '@overback/validation';
import {Button} from '../../../components/ui/button';
import {SubmitButton} from '../../../components/ui/submit-button';
import {Upload,FileJson,Trash2} from 'lucide-react';
import {importDrafts} from './actions';

export function ImportForm({custom=false}:{custom?:boolean}){
 const [raw,setRaw]=useState(''),[checked,setChecked]=useState(false),[error,setError]=useState(''),[reading,setReading]=useState(false),[filename,setFilename]=useState('');
 const fileInput=useRef<HTMLInputElement>(null),readVersion=useRef(0);
 const rows=useMemo(()=>{
  try{if(new TextEncoder().encode(raw).length>240000)return null;const parsed=(custom?catalogImportV2Schema:catalogImportSchema).safeParse(JSON.parse(raw));return parsed.success?parsed.data:null}catch{return null}
 },[raw,custom]);
 const clear=()=>{readVersion.current++;setRaw('');setChecked(false);setError('');setFilename('');setReading(false);if(fileInput.current)fileInput.current.value=''};
 const read=async(file:File|undefined)=>{
  const version=++readVersion.current;
  setRaw('');setChecked(false);setError('');setFilename(file?.name??'');setReading(false);
  if(!file)return;
  if(file.size>240000){setError('حجم الملف يتجاوز الحد. اختر ملفاً أصغر.');return}
  setReading(true);
  try{const next=await file.text();if(readVersion.current===version)setRaw(next)}
  catch{if(readVersion.current===version)setError('تعذر قراءة الملف. اختره مرة أخرى.')}
  finally{if(readVersion.current===version)setReading(false)}
 };
 return <form action={importDrafts} className="grid gap-3" onSubmit={e=>{if(reading||!rows||!checked||error)e.preventDefault()}}>
 <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Upload className="size-4"/>1. اختيار الملف</CardTitle><CardDescription>ملف JSON بحد أقصى 240 كيلوبايت.</CardDescription></CardHeader><CardContent className="grid gap-3">
 <label className="grid gap-2">ملف JSON (حتى 240 كيلوبايت)<Input ref={fileInput} type="file" accept=".json,application/json" onChange={e=>void read(e.target.files?.[0])}/></label>
 {filename&&<div className="flex min-w-0 items-center gap-2 text-sm"><FileJson className="size-4 shrink-0"/><span className="break-all">{filename}</span></div>}
 {reading&&<p role="status" className="text-sm text-muted-foreground">جارٍ قراءة الملف…</p>}
 <label className="grid gap-2">أو ألصق بيانات المنتجات<Textarea name="payload" dir="ltr" value={raw} onChange={e=>{readVersion.current++;setReading(false);setRaw(e.target.value);setChecked(false);setError('');setFilename('');if(fileInput.current)fileInput.current.value=''}} maxLength={240000} className="min-h-40 font-mono text-xs"/></label>
 {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}{raw&&!rows&&<p role="alert" className="text-sm text-destructive">تنسيق غير صالح أو رموز مكررة أو عدد أكبر من الحد.</p>}
 </CardContent></Card>
 <Card><CardHeader><CardTitle className="text-base">2. مراجعة المنتجات</CardTitle><CardDescription>لن تُعدّل المنتجات الموجودة.</CardDescription></CardHeader><CardContent className="grid gap-2">
 {rows?<><div className="flex flex-wrap gap-2"><Badge variant="secondary">{rows.length} منتج</Badge><Badge variant="secondary">{rows.reduce((n,r)=>n+r.variants.length,0)} متغير</Badge></div><div className="max-h-64 overflow-auto divide-y">{rows.map((r,i)=><div key={i} className="grid gap-1 py-2"><strong className="break-words text-sm">{r.name_ar}</strong><span className="break-all text-xs text-muted-foreground">{r.variants.map(v=>v.sku).join('، ')}</span></div>)}</div></>:<p className="text-sm text-muted-foreground">اختر ملفاً صالحاً لعرض المنتجات قبل الحفظ.</p>}
 </CardContent></Card>
 <Card><CardHeader><CardTitle className="text-base">3. تأكيد الاستيراد</CardTitle></CardHeader><CardContent className="grid gap-3"><label className="operation-check"><Checkbox name="confirmed" value="yes" checked={checked} onCheckedChange={v=>setChecked(v===true)} disabled={!rows||reading||!!error}/> راجعت البيانات وأوافق على إنشاء مسودات جديدة فقط.</label><div className="flex flex-wrap gap-2"><SubmitButton disabled={!rows||!checked||!!error||reading}>استيراد المسودات</SubmitButton><Button type="button" variant="outline" onClick={clear}><Trash2 aria-hidden="true"/>مسح</Button></div></CardContent></Card>
 </form>;
}
