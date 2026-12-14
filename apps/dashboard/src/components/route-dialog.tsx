'use client';
import {useRef,useTransition,type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import {Dialog,DialogContent,DialogHeader,DialogTitle} from './ui/dialog-primitives';
export function RouteDialog({title,closeHref,children}:{title:string;closeHref:string;children:ReactNode}){
 const content=useRef<HTMLDivElement>(null);const router=useRouter();const [closing,startTransition]=useTransition();
 const close=()=>{if(content.current?.querySelector('[data-media-busy=true]'))return;if(content.current?.querySelector('[data-dirty=true]')&&!window.confirm('توجد تغييرات غير محفوظة. هل تريد الخروج؟'))return;if(!closing)startTransition(()=>router.replace(closeHref,{scroll:false}))};
 return <Dialog open={!closing} onOpenChange={next=>{if(!next)close()}}><DialogContent dir="rtl" aria-describedby={undefined} showCloseButton={!closing} className="ob-form-dialog sm:max-w-2xl" onOpenAutoFocus={e=>{e.preventDefault();(document.querySelector('[data-slot="dialog-content"].ob-form-dialog') as HTMLElement|null)?.focus()}} onInteractOutside={e=>e.preventDefault()} onEscapeKeyDown={e=>{if(closing)e.preventDefault()}}><DialogHeader className="ob-form-dialog-header"><DialogTitle>{title}</DialogTitle></DialogHeader><div ref={content} className="ob-form-dialog-body">{children}</div></DialogContent></Dialog>;
}
