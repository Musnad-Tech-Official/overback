'use client';
import {Disclosure,DisclosureTrigger,DisclosureContent} from '../../components/ui/disclosure';
import {Checkbox} from '../../components/ui/checkbox';
import {ArrowUp,ArrowDown,GripVertical} from 'lucide-react';
import {useState} from 'react';
import {Button} from '../../components/ui/button';
import {SubmitButton} from '../../components/ui/submit-button';
import {reorderCategories} from './actions';
type Category={id:string;name:string;active:boolean};
export function CategoryOrder({categories}:{categories:Category[]}){
 const [items,setItems]=useState(categories),[confirmed,setConfirmed]=useState(false);
 const changed=items.some((item,i)=>item.id!==categories[i]?.id);
 function move(i:number,offset:number){const next=[...items],j=i+offset;if(j<0||j>=next.length)return;[next[i],next[j]]=[next[j]!,next[i]!];setItems(next);setConfirmed(false);}
 return <Disclosure className="rounded-xl border border-[var(--border)] p-3"><DisclosureTrigger className="font-bold cursor-pointer">ترتيب ظهور التصنيفات</DisclosureTrigger><DisclosureContent>
 <form action={reorderCategories} className="grid gap-3 pt-3">
 <p className="text-sm text-[var(--muted)]">غيّر ترتيب التصنيفات بالأزرار. يُحفظ ترتيب العرض دفعة واحدة دون تغيير حالتها أو منتجاتها.</p>
 {categories.map(c=><input key={c.id} type="hidden" name="expected" value={c.id}/>)}
 {items.map((c,i)=><div key={c.id} className="flex items-center gap-2 rounded-lg border border-[var(--border)] p-2"><input type="hidden" name="ordered" value={c.id}/><GripVertical size={16} aria-hidden="true" className="text-muted-foreground"/><span className="text-xs">{i+1}</span><span className="min-w-0 flex-1 break-words">{c.name}{!c.active?' (غير نشط)':''}</span><Button type="button" size="icon" variant="ghost" disabled={i===0} aria-label={'تقديم '+c.name} onClick={()=>move(i,-1)}><ArrowUp size={16}/></Button><Button type="button" size="icon" variant="ghost" disabled={i===items.length-1} aria-label={'تأخير '+c.name} onClick={()=>move(i,1)}><ArrowDown size={16}/></Button></div>)}
 <label className="operation-check"><Checkbox name="confirmed" value="yes" checked={confirmed} required onCheckedChange={nextChecked=>setConfirmed((nextChecked===true))}/> راجعت ترتيب التصنيفات.</label>
 <div className="flex gap-2"><Button type="button" variant="outline" onClick={()=>{setItems(categories);setConfirmed(false)}}>تراجع</Button><SubmitButton disabled={!changed||!confirmed}>حفظ ترتيب التصنيفات</SubmitButton></div>
 </form></DisclosureContent></Disclosure>;
}
