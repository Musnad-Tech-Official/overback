'use client';
import {useEffect,useRef,type ReactNode,useId} from 'react';
import {Button} from './button';
export function Dialog({open,title,children,onClose,dismissible=true}:{open:boolean;title:string;children:ReactNode;onClose:()=>void;dismissible?:boolean}){
 const ref=useRef<HTMLDialogElement>(null),id=useId();
 useEffect(()=>{const dialog=ref.current;if(!dialog)return;if(open&&!dialog.open)dialog.showModal();else if(!open&&dialog.open)dialog.close();},[open]);
 return <dialog ref={ref} aria-labelledby={id} onCancel={event=>{event.preventDefault();if(dismissible)onClose();}} onClick={event=>{if(dismissible&&event.target===event.currentTarget)onClose();}} className="m-auto w-[calc(100%-2rem)] max-w-lg max-h-[90dvh] overflow-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--ink)] backdrop:bg-black/50"><div className="grid gap-4 p-6"><header className="flex items-center justify-between gap-4"><h2 id={id} className="text-xl font-bold">{title}</h2>{dismissible&&<Button variant="ghost" type="button" aria-label="إغلاق النافذة" onClick={onClose}>×</Button>}</header>{children}</div></dialog>;
}
export function ConfirmDialog({open,title,description,onClose,onConfirm,busy=false,danger=false,confirmLabel='تأكيد'}:{open:boolean;title:string;description:string;onClose:()=>void;onConfirm:()=>void;busy?:boolean;danger?:boolean;confirmLabel?:string}){
 return <Dialog open={open} title={title} onClose={onClose} dismissible={!busy}><p>{description}</p><div className="flex flex-wrap gap-2"><Button type="button" variant={danger?'danger':'default'} disabled={busy} onClick={onConfirm}>{busy?'جارٍ التنفيذ…':confirmLabel}</Button><Button type="button" variant="outline" disabled={busy} onClick={onClose}>إلغاء</Button></div></Dialog>;
}
