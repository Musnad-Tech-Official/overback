'use client';
import {useEffect,useRef,type ReactNode,useId} from 'react';
import {Button} from './button';
export function Dialog({open,title,children,onClose,dismissible=true}:{open:boolean;title:string;children:ReactNode;onClose:()=>void;dismissible?:boolean}){
 const ref=useRef<HTMLDialogElement>(null),id=useId();
 useEffect(()=>{const dialog=ref.current;if(!dialog)return;if(open&&!dialog.open)dialog.showModal();else if(!open&&dialog.open)dialog.close();},[open]);
 return <dialog ref={ref} aria-labelledby={id} onCancel={event=>{event.preventDefault();if(dismissible)onClose();}} onClick={event=>{if(dismissible&&event.target===event.currentTarget)onClose();}} className="admin-modal admin-modal-compact" dir="rtl"><header className="admin-modal-header"><h2 id={id} className="text-xl font-bold">{title}</h2>{dismissible&&<Button variant="ghost" type="button" aria-label="إغلاق النافذة" onClick={onClose}>×</Button>}</header><div className="admin-modal-body grid gap-4">{children}</div></dialog>;
}
export function ConfirmDialog({open,title,description,onClose,onConfirm,busy=false,danger=false,confirmLabel='تأكيد'}:{open:boolean;title:string;description:string;onClose:()=>void;onConfirm:()=>void;busy?:boolean;danger?:boolean;confirmLabel?:string}){
 return <Dialog open={open} title={title} onClose={onClose} dismissible={!busy}><p>{description}</p><div className="flex flex-wrap gap-2"><Button type="button" variant={danger?'danger':'default'} disabled={busy} onClick={onConfirm}>{busy?'جارٍ التنفيذ…':confirmLabel}</Button><Button type="button" variant="outline" disabled={busy} onClick={onClose}>إلغاء</Button></div></Dialog>;
}
