'use client';
import type { ReactNode } from "react";
import { Button } from "./button";
import { Dialog as DialogRoot, DialogContent, DialogHeader, DialogTitle } from "./dialog-primitives";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from "./alert-dialog";

export function Dialog({open,title,children,onClose,dismissible=true}:{open:boolean;title:string;children:ReactNode;onClose:()=>void;dismissible?:boolean}) {
 return <DialogRoot open={open} onOpenChange={next=>{if(!next&&dismissible)onClose()}}>
  <DialogContent dir="rtl" aria-describedby={undefined} showCloseButton={dismissible} className="max-h-[90dvh] overflow-y-auto sm:max-w-xl" onEscapeKeyDown={e=>{if(!dismissible)e.preventDefault()}} onInteractOutside={e=>{if(!dismissible)e.preventDefault()}}>
   <DialogHeader className="pe-8"><DialogTitle>{title}</DialogTitle></DialogHeader>
   <div className="grid gap-4">{children}</div>
  </DialogContent>
 </DialogRoot>;
}
export function ConfirmDialog({open,title,description,onClose,onConfirm,busy=false,danger=false,confirmLabel='تأكيد'}:{open:boolean;title:string;description:string;onClose:()=>void;onConfirm:()=>void;busy?:boolean;danger?:boolean;confirmLabel?:string}){
 return <AlertDialog open={open} onOpenChange={next=>{if(!next&&!busy)onClose()}}>
  <AlertDialogContent dir="rtl" onEscapeKeyDown={e=>{if(busy)e.preventDefault()}}><AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{description}</AlertDialogDescription></AlertDialogHeader>
  <AlertDialogFooter><Button type="button" variant="outline" disabled={busy} onClick={onClose} autoFocus>إلغاء</Button><Button type="button" variant={danger?'destructive':'default'} disabled={busy} onClick={onConfirm}>{busy?'جارٍ التنفيذ…':confirmLabel}</Button></AlertDialogFooter>
  </AlertDialogContent>
 </AlertDialog>;
}
