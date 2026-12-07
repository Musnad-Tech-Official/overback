'use client';
import {useEffect,useId,useRef,useTransition,type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import {Button} from './ui/button';
/** URL-driven modal: server-rendered, authorized form content; native dialog focus trap. */
export function RouteDialog({title,closeHref,children}:{title:string;closeHref:string;children:ReactNode}){
 const router=useRouter(),ref=useRef<HTMLDialogElement>(null),id=useId();
 const [closing,startTransition]=useTransition();
 const close=()=>{if(!closing)startTransition(()=>router.replace(closeHref,{scroll:false}))};
 useEffect(()=>{const d=ref.current;if(d&&!d.open)d.showModal();return()=>{if(d?.open)d.close()}},[]);
 return <dialog ref={ref} className="admin-modal" dir="rtl" aria-labelledby={id} onCancel={e=>{e.preventDefault();close()}}>
 <header className="admin-modal-header"><h2 id={id} className="text-lg font-bold">{title}</h2><Button type="button" variant="ghost" aria-label="إغلاق النافذة" disabled={closing} onClick={close}>×</Button></header>
 <div className="admin-modal-body">{children}</div></dialog>;
}
