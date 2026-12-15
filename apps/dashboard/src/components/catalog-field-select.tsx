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
export function CatalogFieldSelect({name,label,initial,options,required=false,onValueChange}:{name:string;label:string;initial:string;options:Option[];required?:boolean;onValueChange?:(value:string)=>void}){
 const [value,setValue]=useState(initial),[open,setOpen]=useState(false),id=useId();
 const change=(v:string)=>{setValue(v);onValueChange?.(v)};
 if(options.length>12)return <div className="grid gap-1"><Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><Button id={id} type="button" role="combobox" aria-label={label} aria-expanded={open} aria-required={required} data-required-field={required&&!value?'true':undefined} variant="outline" className="w-full justify-between font-normal"><span className="truncate">{options.find(o=>o.value===value)?.label??'اختر…'}</span><ChevronsUpDown size={16}/></Button></PopoverTrigger><PopoverContent dir="rtl" className="w-[var(--radix-popover-trigger-width)] p-0"><Command><CommandInput placeholder="بحث…"/><CommandList><CommandEmpty>لا توجد نتائج.</CommandEmpty><CommandGroup>{options.map(o=><CommandItem key={o.value} value={o.label+' '+o.value} onSelect={()=>{change(o.value);setOpen(false)}}>{o.label}{value===o.value&&<Check className="ms-auto"/>}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover><input type="hidden" name={name} value={value}/></div>;
 return <><input type="hidden" name={name} value={value}/><Select dir="rtl" value={value||EMPTY} onValueChange={v=>change(v===EMPTY?'':v)}><SelectTrigger className="w-full" aria-label={label} aria-required={required} data-required-field={required&&!value?'true':undefined}><SelectValue placeholder="اختر…"/></SelectTrigger><SelectContent position="popper">{!options.some(o=>o.value==='')&&<SelectItem value={EMPTY} disabled={required}>اختر…</SelectItem>}{options.map(o=><SelectItem key={o.value||EMPTY} value={o.value||EMPTY}>{o.label}</SelectItem>)}</SelectContent></Select></>
}
export function BooleanField({name,label,description,initial,disabled=false}:{name:string;label:string;description?:string;initial:boolean;disabled?:boolean}){const [checked,setChecked]=useState(initial);return <div className="ob-boolean-field sm:col-span-2"><div><strong className="text-sm">{label}</strong>{description&&<p className="text-xs text-muted-foreground">{description}</p>}</div><Switch disabled={disabled} checked={checked} onCheckedChange={setChecked} aria-label={label}/><input type="hidden" name={name} value={String(checked)}/></div>}

type PriceOption={id:string;productId:string;productName:string;label:string};
export function PriceVariantSelect({options,initial}:{options:PriceOption[];initial:string}){
 const [product,setProduct]=useState(options.find(o=>o.id===initial)?.productId??'');
 const products=[...new Map(options.filter(o=>o.productId&&o.productName).map(o=>[o.productId,{value:o.productId,label:o.productName}])).values()].sort((a,b)=>a.label.localeCompare(b.label,'ar'));
 const choices=options.filter(o=>o.productId===product).map(o=>({value:o.id,label:o.label}));
 return <div className="sm:col-span-2 grid gap-3"><label>المنتج<CatalogFieldSelect name="price_product_filter" label="المنتج" initial={product} options={products} required onValueChange={setProduct}/></label><label>خيار المنتج{product?<CatalogFieldSelect key={product} name="variant_id" label="خيار المنتج" initial={choices.some(o=>o.value===initial)?initial:''} options={choices} required/>:<><input type="hidden" name="variant_id" value=""/><span className="text-xs text-muted-foreground">اختر المنتج أولاً</span></>}</label></div>
}
