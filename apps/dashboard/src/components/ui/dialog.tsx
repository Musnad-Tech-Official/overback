'use client';
import { useRef, type ReactNode } from "react";
import { Button } from "./button";
import { Dialog as DialogRoot, DialogContent, DialogHeader, DialogTitle } from "./dialog-primitives";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "./alert-dialog";

export function Dialog({open,title,children,onClose,dismissible=true}:{open:boolean;title:string;children:ReactNode;onClose:()=>void;dismissible?:boolean}) {
 const previousFocus=useRef<HTMLElement|null>(null);
 return <DialogRoot open={open} onOpenChange={next=>{if(!next&&dismissible)onClose()}}>
  <DialogContent dir="rtl" aria-describedby={undefined} showCloseButton={dismissible} className="ob-form-dialog sm:max-w-xl" onOpenAutoFocus={e=>{previousFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null;e.preventDefault();(document.querySelector('[data-slot="dialog-content"].ob-form-dialog') as HTMLElement|null)?.focus()}} onCloseAutoFocus={e=>{if(previousFocus.current?.isConnected){e.preventDefault();previousFocus.current.focus()}}} onEscapeKeyDown={e=>{if(!dismissible)e.preventDefault()}} onInteractOutside={e=>{if(!dismissible)e.preventDefault()}}>
   <DialogHeader className="ob-form-dialog-header"><DialogTitle>{title}</DialogTitle></DialogHeader>
   <div className="ob-form-dialog-body grid gap-3">{children}</div>
  </DialogContent>
 </DialogRoot>;
}
export function ConfirmDialog({open,title,description,onClose,onConfirm,busy=false,danger=false,confirmLabel='تأكيد'}:{open:boolean;title:string;description:string;onClose:()=>void;onConfirm:()=>void;busy?:boolean;danger?:boolean;confirmLabel?:string}){
 const previousFocus=useRef<HTMLElement|null>(null);
 return <AlertDialog open={open} onOpenChange={next=>{if(!next&&!busy)onClose()}}>
  <AlertDialogContent dir="rtl" onOpenAutoFocus={()=>{previousFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null}} onCloseAutoFocus={e=>{if(previousFocus.current?.isConnected){e.preventDefault();previousFocus.current.focus()}}} onEscapeKeyDown={e=>{if(busy)e.preventDefault()}}><AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{description}</AlertDialogDescription></AlertDialogHeader>
  <AlertDialogFooter><AlertDialogCancel disabled={busy}>إلغاء</AlertDialogCancel><Button type="button" variant={danger?'destructive':'default'} disabled={busy} onClick={onConfirm}>{busy?'جارٍ التنفيذ…':confirmLabel}</Button></AlertDialogFooter>
  </AlertDialogContent>
 </AlertDialog>;
}
