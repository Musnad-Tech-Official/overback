'use client';
import {useEffect,useRef,useState} from 'react';
import Link from './ui/pending-link';
import {Button} from './ui/button';
import {filterDestinations,type Destination} from '../lib/admin-navigation';
import {useRouter} from 'next/navigation';
export function AdminCommand({destinations}:{destinations:Destination[]}){
 const dialog=useRef<HTMLDialogElement>(null),input=useRef<HTMLInputElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const router=useRouter();const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[selected,setSelected]=useState(0);
 useEffect(()=>{const listener=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setOpen(v=>!v)}};window.addEventListener('keydown',listener);return()=>window.removeEventListener('keydown',listener)},[]);
 useEffect(()=>{const d=dialog.current;if(!d)return;if(open&&!d.open){d.showModal();input.current?.focus()}else if(!open&&d.open){d.close();trigger.current?.focus()}},[open]);
 const close=()=>{if(dialog.current?.open)dialog.current.close();setOpen(false);setQuery('');setSelected(0);trigger.current?.focus()};
 const filtered=filterDestinations(destinations,query);const index=Math.min(selected,Math.max(0,filtered.length-1));
 return <><button ref={trigger} className="admin-command-trigger" type="button" onClick={()=>setOpen(true)} aria-label="بحث في لوحة الإدارة" aria-haspopup="dialog" aria-expanded={open}><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><span>بحث سريع</span><kbd>Ctrl K</kbd></button>
 <dialog ref={dialog} className="admin-command" aria-label="بحث في لوحة الإدارة" onKeyDownCapture={e=>{if(e.key==='Escape'&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();close()}}} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
 <div className="admin-command-panel"><div className="flex items-center justify-between gap-2"><h2 className="font-bold">انتقل إلى قسم</h2><Button type="button" variant="ghost" onClick={close}>إغلاق</Button></div>
 <input ref={input} type="search" value={query} onChange={e=>{setQuery(e.target.value);setSelected(0)}} onKeyDown={e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setSelected(i=>Math.max(0,Math.min(filtered.length-1,i+(e.key==='ArrowDown'?1:-1))));}else if(e.key==='Enter'&&filtered[index]){e.preventDefault();const href=filtered[index].href;close();router.push(href)}}} aria-label="البحث عن قسم" placeholder="ابحث عن المنتجات، الطلبات، المخزون…" maxLength={100}/>
 <div className="grid gap-1" aria-live="polite">{filtered.length?filtered.map((d,i)=><Link className={"admin-command-result"+(i===index?" admin-command-selected":"")} key={d.href} href={d.href} onClick={close}><span>{d.label}<small>{d.group}</small></span><span aria-hidden="true">←</span></Link>):<p>لا توجد أقسام مطابقة.</p>}</div></div></dialog></>;
}
