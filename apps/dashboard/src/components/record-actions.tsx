'use client';
import { Ellipsis } from "lucide-react";
import { Button } from "./ui/button";
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
export function RecordActions({label,editHref,variantsHref,lifecycleLinks,archived=false}:{label:string;editHref:string;variantsHref:string;lifecycleLinks?:{label:string;href:string}[];archived?:boolean}){
 const [open,setOpen]=useState(false),root=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(!open)return;const close=(e:PointerEvent)=>{if(e.target instanceof Node&&!root.current?.contains(e.target))setOpen(false)};const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(false);button.current?.focus()}};document.addEventListener('pointerdown',close);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',key)}},[open]);
 return <div ref={root} className="relative shrink-0"><Button ref={button} variant="ghost" size="icon" type="button" aria-label={'إجراءات '+label} aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="min-h-10 min-w-10 rounded-lg px-2 text-xl hover:bg-[var(--bg)]"><Ellipsis aria-hidden="true"/></Button>{open&&<div className="absolute end-0 top-full z-30 grid min-w-36 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-lg"><>{!archived&&<><Link className="rounded-md px-3 py-2 text-sm hover:bg-[var(--bg)]" href={editHref} onClick={()=>setOpen(false)}>تعديل المنتج</Link><Link className="rounded-md px-3 py-2 text-sm hover:bg-[var(--bg)]" href={variantsHref} onClick={()=>setOpen(false)}>خيارات المنتج</Link></>}{lifecycleLinks?.map(a=><Link key={a.href} className="rounded-md px-3 py-2 text-sm hover:bg-[var(--bg)]" href={a.href} onClick={()=>setOpen(false)}>{a.label}</Link>)}</></div>}</div>;
}
