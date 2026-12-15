'use client';
import {Search,ArrowLeft,X,Package,Boxes,ReceiptText,LayoutGrid} from 'lucide-react';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {Button} from './ui/button';
import {Dialog,DialogContent,DialogTitle,DialogDescription,DialogTrigger,DialogClose} from './ui/dialog-primitives';
import {Command,CommandInput,CommandList,CommandGroup,CommandItem} from './ui/command';
import {Spinner} from './ui/spinner';
import {filterDestinations,type Destination} from '../lib/admin-navigation';
export function AdminCommand({destinations}:{destinations:Destination[]}){
 const router=useRouter(),[open,setOpen]=useState(false),[query,setQuery]=useState('');
 const [remote,setRemote]=useState<{query:string;results:Destination[];unavailable:boolean}|null>(null);
 const change=(next:boolean)=>{setOpen(next);if(!next){setQuery('');setRemote(null)}};
 useEffect(()=>{const listener=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setOpen(v=>!v);setQuery('');setRemote(null)}};window.addEventListener('keydown',listener);return()=>window.removeEventListener('keydown',listener)},[]);
 const term=query.trim();
 useEffect(()=>{if(!open||term.length<2)return;const ctrl=new AbortController();const timer=setTimeout(async()=>{try{const response=await fetch('/api/admin-search?q='+encodeURIComponent(term),{cache:'no-store',signal:ctrl.signal});if(!response.ok)throw Error('search unavailable');const data=await response.json();if(!ctrl.signal.aborted)setRemote({query:term,results:Array.isArray(data.results)?data.results:[],unavailable:data.unavailable===true})}catch{if(!ctrl.signal.aborted)setRemote({query:term,results:[],unavailable:true})}},280);return()=>{clearTimeout(timer);ctrl.abort()}},[open,term]);
 const filtered=filterDestinations(destinations,query),recordResults=remote?.query===term?remote.results:[],loading=term.length>=2&&remote?.query!==term;
 const groups=[...new Set(recordResults.map(d=>d.group))];
 const select=(href:string)=>{change(false);router.push(href)};
 const item=(d:Destination,isRecord=false)=>{const Icon=!isRecord?LayoutGrid:d.group==='المنتجات'?Package:d.group==='الطلبات'?ReceiptText:Boxes;return <CommandItem key={d.group+':'+d.href+':'+d.label} value={(isRecord?'record:':'nav:')+d.group+':'+d.href+':'+d.label} onSelect={()=>select(d.href)} className="justify-between"><Icon aria-hidden="true"/><span className="min-w-0 flex-1 text-start"><span className="block truncate">{d.label}</span>{!isRecord&&<small className="block text-muted-foreground">{d.group}</small>}</span><ArrowLeft aria-hidden="true" className="size-4"/></CommandItem>};
 return <Dialog open={open} onOpenChange={change}><DialogTrigger asChild><Button variant="ghost" size="icon" type="button" className="admin-command-trigger" aria-label="بحث في لوحة الإدارة"><Search aria-hidden="true"/><span>بحث سريع</span><kbd>Ctrl K</kbd></Button></DialogTrigger><DialogContent dir="rtl" className="ob-command-dialog" showCloseButton={false}><div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2"><DialogTitle className="text-base">بحث في لوحة الإدارة</DialogTitle><DialogClose asChild><Button size="icon" variant="ghost" aria-label="إغلاق"><X/></Button></DialogClose></div><DialogDescription className="sr-only">ابحث عن الأقسام والمنتجات والطلبات والمخزون المسموح لك بالوصول إليها.</DialogDescription><Command dir="rtl" shouldFilter={false}><CommandInput autoFocus aria-label="البحث عن قسم" placeholder="اسم المنتج أو رقم الطلب أو SKU..." value={query} onValueChange={setQuery} maxLength={64}/><CommandList>{filtered.length>0&&<CommandGroup heading="الانتقال السريع">{filtered.map(d=>item(d))}</CommandGroup>}{groups.map(group=><CommandGroup heading={group} key={group}>{recordResults.filter(d=>d.group===group).map(d=>item(d,true))}</CommandGroup>)}{loading&&<div className="flex items-center justify-center gap-2 py-3 text-xs text-muted-foreground" role="status"><Spinner/>جارٍ البحث في السجلات…</div>}{remote?.query===term&&remote.unavailable&&<p className="p-3 text-xs" role="status">تعذر تحميل بعض نتائج السجلات. حاول مرة أخرى.</p>}{!filtered.length&&!recordResults.length&&!loading&&!remote?.unavailable&&<p className="py-6 text-center text-sm">لا توجد نتائج مطابقة.</p>}</CommandList></Command></DialogContent></Dialog>;
}
