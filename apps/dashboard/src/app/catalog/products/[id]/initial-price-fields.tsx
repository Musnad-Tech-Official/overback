'use client';
import {useState} from 'react';
import {Button} from '../../../../components/ui/button';
import {Input} from '../../../../components/ui/input';
import {Table} from '../../../../components/ui/table';
type Option={key:string;name:string};
type Region={id:string;name:string};
export function InitialPriceFields({options,regions}:{options:Option[];regions:Region[]}){
 const [mode,setMode]=useState<'uniform'|'individual'>('uniform'),[uniform,setUniform]=useState<Record<string,string>>({}),[individual,setIndividual]=useState<Record<string,string>>({});
 const canIndividual=options.length>1&&options.length*regions.length<=200;
 const actual=canIndividual?mode:'uniform';
 const cellKey=(option:string,region:string)=>JSON.stringify([option,region]);
 const total=actual==='uniform'?options.length*regions.filter(r=>!!uniform[r.id]?.trim()).length:options.reduce((n,o)=>n+regions.filter(r=>!!individual[cellKey(o.key,r.id)]?.trim()).length,0);
 return <section data-price-stage className="grid gap-2 border-t border-[var(--border)] pt-3">
 <h4 className="font-bold">أسعار البيع الأولية</h4>
 {!regions.length?<p>لا توجد مناطق تسعير نشطة. يمكنك تجهيز الأسعار لاحقاً.</p>:!options.length?<p>حدد الخيارات أولاً لتجهيز أسعارها.</p>:<>
 <div className="flex flex-wrap gap-2"><Button type="button" variant={actual==='uniform'?'default':'outline'} aria-pressed={actual==='uniform'} onClick={()=>setMode('uniform')}>سعر موحد لكل منطقة</Button>{canIndividual&&<Button type="button" variant={actual==='individual'?'default':'outline'} aria-pressed={actual==='individual'} onClick={()=>setMode('individual')}>سعر مستقل لكل خيار</Button>}</div>
 {actual==='uniform'?<div className="grid gap-2 sm:grid-cols-2">{regions.map(r=><label key={r.id}>{r.name}<input type="hidden" name="initial_price_region" value={r.id}/><Input name={'initial_price_'+r.id} value={uniform[r.id]??''} onChange={e=>setUniform(v=>({...v,[r.id]:e.target.value}))} inputMode="numeric" dir="ltr" maxLength={12} pattern="[1-9][0-9]{0,11}" placeholder="السعر (ر.ي)"/></label>)}</div>:<>
 <div><Button type="button" variant="outline" onClick={()=>setIndividual(Object.fromEntries(options.flatMap(o=>regions.map(r=>[cellKey(o.key,r.id),uniform[r.id]??'']))))}>نسخ الأسعار الموحدة إلى الخيارات</Button></div>
 <Table label="مصفوفة الأسعار الأولية"><thead><tr><th>الخيار</th>{regions.map(r=><th key={r.id}>{r.name} (ر.ي)</th>)}</tr></thead><tbody>{options.map((o,oi)=><tr key={o.key}><td>{o.name}</td>{regions.map((r,ri)=>{const k=cellKey(o.key,r.id),index=oi*regions.length+ri;return <td key={k} className="min-w-28"><input type="hidden" name="initial_price_cell" value={k}/><Input name={'initial_cell_'+index} aria-label={'السعر الأولي '+o.name+' في '+r.name} value={individual[k]??''} onChange={e=>setIndividual(v=>({...v,[k]:e.target.value}))} dir="ltr" inputMode="numeric" maxLength={12} pattern="[1-9][0-9]{0,11}" placeholder="غير مسعّر"/></td>})}</tr>)}</tbody></Table></>}
 {options.length>1&&!canIndividual&&<p className="text-sm text-[var(--muted)]">المصفوفة تتجاوز 200 خانة. استخدم أسعاراً موحدة لبعض المناطق أو جهّز الأسعار لاحقاً.</p>}
 <p className="text-sm text-[var(--muted)]">بالريال اليمني. اترك الخانة فارغة لتسعيرها لاحقاً. عدد الأسعار المطلوبة: {total} / 200.</p>
 {total>200&&<p role="alert" className="text-sm text-[var(--danger)]">قلل عدد المناطق المسعرة قبل الحفظ.</p>}
 </>}
 </section>;
}
