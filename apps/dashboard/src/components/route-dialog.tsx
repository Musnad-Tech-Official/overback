'use client';
import {useTransition,type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import {Dialog,DialogContent,DialogHeader,DialogTitle} from './ui/dialog-primitives';
export function RouteDialog({title,closeHref,children}:{title:string;closeHref:string;children:ReactNode}){
 const router=useRouter();const [closing,startTransition]=useTransition();
 const close=()=>{if(!closing)startTransition(()=>router.replace(closeHref,{scroll:false}))};
 return <Dialog open onOpenChange={next=>{if(!next)close()}}><DialogContent dir="rtl" aria-describedby={undefined} showCloseButton={!closing} className="max-h-[92dvh] overflow-y-auto sm:max-w-4xl" onInteractOutside={e=>e.preventDefault()} onEscapeKeyDown={e=>{if(closing)e.preventDefault()}}><DialogHeader className="pe-8"><DialogTitle>{title}</DialogTitle></DialogHeader><div>{children}</div></DialogContent></Dialog>;
}
