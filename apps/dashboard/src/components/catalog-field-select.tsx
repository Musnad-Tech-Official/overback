'use client';
import {useId,useState} from 'react';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from './ui/select-menu';
import {Switch} from './ui/switch';
import {Popover,PopoverContent,PopoverTrigger} from './ui/popover';
import {Command,CommandInput,CommandList,CommandGroup,CommandItem,CommandEmpty} from './ui/command';
import {Button} from './ui/button';
import {Check,ChevronsUpDown} from 'lucide-react';
const EMPTY='__ob_empty__';
type Option={value:string;label:string};
export function CatalogFieldSelect({name,label,initial,options,required=false}:{name:string;label:string;initial:string;options:Option[];required?:boolean}){
 const [value,setValue]=useState(initial),[open,setOpen]=useState(false),id=useId();
 if(options.length>12)return <div className="grid gap-1"><Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><Button id={id} type="button" role="combobox" aria-label={label} aria-expanded={open} aria-required={required} data-required-field={required&&!value?'true':undefined} variant="outline" className="w-full justify-between font-normal"><span className="truncate">{options.find(o=>o.value===value)?.label??'اختر…'}</span><ChevronsUpDown size={16}/></Button></PopoverTrigger><PopoverContent dir="rtl" className="w-[var(--radix-popover-trigger-width)] p-0"><Command><CommandInput placeholder="بحث…"/><CommandList><CommandEmpty>لا توجد نتائج.</CommandEmpty><CommandGroup>{options.map(o=><CommandItem key={o.value} value={o.label+' '+o.value} onSelect={()=>{setValue(o.value);setOpen(false)}}>{o.label}{value===o.value&&<Check className="ms-auto"/>}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover><input type="hidden" name={name} value={value}/>{required&&!value&&<span className="text-xs text-muted-foreground">مطلوب</span>}</div>;
 return <><input type="hidden" name={name} value={value}/><Select dir="rtl" value={value||EMPTY} onValueChange={v=>setValue(v===EMPTY?'':v)}><SelectTrigger className="w-full" aria-label={label} aria-required={required} data-required-field={required&&!value?'true':undefined}><SelectValue placeholder="اختر…"/></SelectTrigger><SelectContent position="popper">{!options.some(o=>o.value==='')&&<SelectItem value={EMPTY} disabled={required}>اختر…</SelectItem>}{options.map(o=><SelectItem key={o.value||EMPTY} value={o.value||EMPTY}>{o.label}</SelectItem>)}</SelectContent></Select></>
}
export function BooleanField({name,label,description,initial,disabled=false}:{name:string;label:string;description?:string;initial:boolean;disabled?:boolean}){const [checked,setChecked]=useState(initial);return <div className="sm:col-span-2 flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-3"><div><strong className="text-sm">{label}</strong>{description&&<p className="text-xs text-muted-foreground">{description}</p>}</div><Switch disabled={disabled} checked={checked} onCheckedChange={setChecked} aria-label={label}/><input type="hidden" name={name} value={String(checked)}/></div>}
