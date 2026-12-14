'use client';
import {Plus,Trash2} from 'lucide-react';
import {useRef,useState} from 'react';
import {Input} from '../../components/ui/input';
import {Button} from '../../components/ui/button';
type Spec={id:number;label:string;value:string};
export function ProductSpecifications({initial}:{initial:string[]}){
 const next=useRef(initial.length);
 const [rows,setRows]=useState<Spec[]>(()=>initial.map((line,id)=>{const at=line.indexOf(':');return {id,label:at<0?line:line.slice(0,at).trim(),value:at<0?'':line.slice(at+1).trim()}}));
 const change=(id:number,key:'label'|'value',value:string)=>setRows(old=>old.map(row=>row.id===id?{...row,[key]:value}:row));
 const serialized=rows.map(row=>row.label.trim()+': '+row.value.trim()).join('\n');
 return <div className="ob-spec-editor sm:col-span-2 grid gap-2" aria-label="محرر المواصفات الفنية">
  <input type="hidden" name="specifications" value={serialized}/>
  <div className="flex items-center justify-between gap-2"><div><h3 className="font-bold">المواصفات الفنية</h3><p className="text-xs text-muted-foreground">اختياري</p></div><Button type="button" variant="outline" size="sm" disabled={rows.length>=30} onClick={()=>{const id=next.current++;setRows(old=>[...old,{id,label:'',value:''}])}}><Plus size={16}/>إضافة مواصفة</Button></div>
  {rows.map((row,i)=><div key={row.id} className="ob-spec-row"><label>المواصفة {i+1}<Input value={row.label} required pattern="[^:]*" maxLength={100} placeholder="مدة التشغيل" onChange={e=>change(row.id,'label',e.target.value)}/></label><label>القيمة<Input required value={row.value} maxLength={198} placeholder="24 ساعة" onChange={e=>change(row.id,'value',e.target.value)}/></label><Button type="button" variant="ghost" size="icon" aria-label={'حذف المواصفة '+(i+1)} onClick={()=>setRows(old=>old.filter(r=>r.id!==row.id))}><Trash2 size={16}/></Button></div>)}
 </div>;
}
