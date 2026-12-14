'use client';
import { Search, ArrowLeft } from "lucide-react";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {Button} from "./ui/button";
import {Dialog,DialogContent,DialogTitle,DialogHeader,DialogDescription,DialogTrigger} from "./ui/dialog-primitives";
import {Command,CommandInput,CommandList,CommandEmpty,CommandItem} from "./ui/command";
import {filterDestinations,type Destination} from "../lib/admin-navigation";
export function AdminCommand({destinations}:{destinations:Destination[]}){
 const trigger=useRef<HTMLButtonElement>(null),router=useRouter();
 const [open,setOpen]=useState(false),[query,setQuery]=useState('');
 const change=(next:boolean)=>{setOpen(next);if(!next)setQuery('')};
 useEffect(()=>{const listener=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setOpen(v=>!v);setQuery('')}};window.addEventListener('keydown',listener);return()=>window.removeEventListener('keydown',listener)},[]);
 const filtered=filterDestinations(destinations,query);
 return <Dialog open={open} onOpenChange={change}><DialogTrigger asChild><Button ref={trigger} variant="outline" type="button" className="admin-command-trigger" aria-label="بحث في لوحة الإدارة"><Search aria-hidden="true"/><span>بحث سريع</span><kbd>Ctrl K</kbd></Button></DialogTrigger><DialogContent dir="rtl" className="overflow-hidden pt-10 p-0" showCloseButton><DialogHeader className="sr-only"><DialogTitle>بحث في لوحة الإدارة</DialogTitle><DialogDescription>البحث في أقسام لوحة الإدارة</DialogDescription></DialogHeader><Command dir="rtl" shouldFilter={false}><CommandInput autoFocus aria-label="البحث عن قسم" placeholder="ابحث عن المنتجات، الطلبات، المخزون…" value={query} onValueChange={setQuery} maxLength={100}/><CommandList><CommandEmpty>لا توجد أقسام مطابقة.</CommandEmpty>{filtered.map(d=><CommandItem key={d.href} value={d.href} onSelect={()=>{change(false);router.push(d.href)}} className="justify-between"><span>{d.label}<small className="block text-muted-foreground">{d.group}</small></span><ArrowLeft aria-hidden="true"/></CommandItem>)}</CommandList></Command></DialogContent></Dialog>;
}
