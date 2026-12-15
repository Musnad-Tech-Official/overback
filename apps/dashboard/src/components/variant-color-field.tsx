'use client';
import {Input} from './ui/input';
import {useState} from 'react';
import {Button} from './ui/button';
export function VariantColorField({initial=''}:{initial?:string}){
 const [value,setValue]=useState(/^#[0-9a-fA-F]{6}$/.test(initial)?initial:'');
 return <div className="grid gap-2"><label htmlFor="variant-color-picker">لون العرض (اختياري)</label><div className="flex items-center gap-3"><Input id="variant-color-picker" type="color" value={value||'#673DE6'} onChange={e=>setValue(e.target.value)} className="size-11 rounded-lg border border-[var(--border)]"/><input type="hidden" name="color_hex" value={value}/><span className="text-sm" dir="ltr">{value||'—'}</span>{!value?<Button type="button" variant="outline" onClick={()=>setValue('#673DE6')}>اختيار اللون الحالي</Button>:<Button type="button" variant="ghost" onClick={()=>setValue('')}>إزالة اللون</Button>}</div><span className="text-xs text-[var(--muted)]">اختر لون المتغير الحقيقي، أو اتركه فارغاً لعرض اسمه فقط.</span></div>;
}
