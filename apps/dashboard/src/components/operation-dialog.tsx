'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {useSearchParams} from 'next/navigation';
import {Button} from './ui/button';
import {Dialog,DialogTrigger,DialogContent,DialogHeader,DialogTitle} from './ui/dialog-primitives';
export function OperationDialog({label,title,children}:{label:string;title?:string;children:ReactNode}){
 const [open,setOpen]=useState(false),query=useSearchParams().toString(),content=useRef<HTMLDivElement>(null);
 useEffect(()=>setOpen(false),[query]);
 const busy=()=>!!content.current?.querySelector('button[aria-busy=true]');
 return <Dialog open={open} onOpenChange={next=>{if(next||!busy())setOpen(next)}}><DialogTrigger asChild><Button type="button" size="sm" variant="outline" className="ob-operation-trigger">{label}</Button></DialogTrigger><DialogContent dir="rtl" aria-describedby={undefined} className="ob-form-dialog sm:max-w-xl" onInteractOutside={e=>e.preventDefault()} onEscapeKeyDown={e=>{if(busy())e.preventDefault()}}><DialogHeader className="ob-form-dialog-header"><DialogTitle>{title??label}</DialogTitle></DialogHeader><div ref={content} className="ob-form-dialog-body ob-operation-form">{children}</div></DialogContent></Dialog>
}
