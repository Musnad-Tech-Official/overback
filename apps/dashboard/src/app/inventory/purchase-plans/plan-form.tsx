'use client';
import {useState} from 'react';
import {Button} from '../../../components/ui/button';
import {Card,CardHeader,CardTitle,CardContent} from '../../../components/ui/card';
import {Textarea} from '../../../components/ui/textarea';
import {Notice} from '../../../components/ui/notice';
import {Plus} from 'lucide-react';
import {ReceiptLookup} from '../receipt-lookup';
import {PurchaseLine,PurchaseTotal} from '../purchase-line';
import {createPlan} from './actions';
export function PlanForm({id}:{id:string}){
 const [rows,setRows]=useState([0]),[next,setNext]=useState(1),[totals,setTotals]=useState<Record<number,bigint|null>>({}),[variants,setVariants]=useState<Record<number,string>>({}),[supplier,setSupplier]=useState('');
 const selected=rows.map(r=>variants[r]??'').filter(Boolean),duplicate=new Set(selected).size!==selected.length;
 const ready=!!supplier&&!duplicate&&selected.length===rows.length&&rows.every(r=>typeof totals[r]==='bigint');
 return <form action={createPlan} className="grid gap-3" onSubmit={e=>{if(!ready)e.preventDefault()}}><input type="hidden" name="id" value={id}/>
 <Card><CardHeader><CardTitle>بيانات أمر الشراء</CardTitle></CardHeader><CardContent className="grid gap-3"><ReceiptLookup kind="supplier" name="supplier" label="المورد" onSelectionChange={setSupplier}/><label>ملاحظات (اختياري)<Textarea name="note" rows={2} maxLength={500}/></label></CardContent></Card>
 {rows.map((r,i)=><PurchaseLine key={r} index={i} mode="plan" onVariant={variant=>setVariants(v=>({...v,[r]:variant}))} onAmount={amount=>setTotals(t=>({...t,[r]:amount}))} onRemove={rows.length>1?()=>setRows(x=>x.filter(n=>n!==r)):undefined}/>)}
 <Button type="button" size="sm" variant="outline" className="w-fit" disabled={rows.length>=50} onClick={()=>{setRows(x=>[...x,next]);setNext(n=>n+1)}}><Plus aria-hidden="true"/>إضافة بند</Button>
 {duplicate&&<Notice error>الخيار نفسه مكرر. اجمع الكميات في بند واحد أو اختر خيارًا مختلفًا.</Notice>}<PurchaseTotal ids={rows} totals={totals}/><Notice>حفظ المسودة لا يضيف مخزونًا ولا يسجل سدادًا.</Notice><Button type="submit" disabled={!ready} pendingLabel="جارٍ الحفظ…">حفظ أمر شراء مسودة</Button></form>;
}
