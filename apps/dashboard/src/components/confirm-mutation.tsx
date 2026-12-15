'use client';
import {useEffect,useRef,useState} from 'react';
import {useFormStatus} from 'react-dom';
import {useSearchParams} from 'next/navigation';
import {Button} from './ui/button';
import {AlertDialog,AlertDialogTrigger,AlertDialogContent,AlertDialogHeader,AlertDialogTitle,AlertDialogDescription,AlertDialogFooter,AlertDialogCancel} from './ui/alert-dialog';

function MutationFooter({danger,confirmLabel,onSettled}:{danger:boolean;confirmLabel:string;onSettled:()=>void}){
 const {pending}=useFormStatus(),wasPending=useRef(false);
 useEffect(()=>{if(wasPending.current&&!pending)onSettled();wasPending.current=pending},[pending,onSettled]);
 return <AlertDialogFooter><AlertDialogCancel type="button" disabled={pending}>رجوع</AlertDialogCancel><Button type="submit" variant={danger?'destructive':'default'} pendingLabel="جارٍ التنفيذ…">{confirmLabel}</Button></AlertDialogFooter>;
}

/** Explicit confirmation via a single dialog, retaining the server's confirmation contract. */
export function ConfirmMutation({label,title,description,action,fields,danger=false,confirmLabel='تأكيد'}:{
 label:string;title:string;description:string;action:(form:FormData)=>Promise<void>;
 fields:Record<string,string>;danger?:boolean;confirmLabel?:string;
}){
 const [open,setOpen]=useState(false),content=useRef<HTMLDivElement>(null),query=useSearchParams().toString();
 useEffect(()=>setOpen(false),[query]);
 const busy=()=>!!content.current?.querySelector('button[aria-busy=true]');
 return <AlertDialog open={open} onOpenChange={next=>{if(next||!busy())setOpen(next)}}>
  <AlertDialogTrigger asChild><Button type="button" variant={danger?'outline':'default'}>{label}</Button></AlertDialogTrigger>
  <AlertDialogContent dir="rtl" ref={content} onEscapeKeyDown={e=>{if(busy())e.preventDefault()}}>
   <AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{description}</AlertDialogDescription></AlertDialogHeader>
   <form action={action} className="grid gap-3">
    {Object.entries(fields).filter(([key])=>key!=='confirmed').map(([key,value])=><input type="hidden" key={key} name={key} value={value}/>)}
    <input type="hidden" name="confirmed" value="yes"/>
    <MutationFooter danger={danger} confirmLabel={confirmLabel} onSettled={()=>setOpen(false)}/>
   </form>
  </AlertDialogContent>
 </AlertDialog>;
}
