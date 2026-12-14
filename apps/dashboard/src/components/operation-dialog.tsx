'use client';
import type {ReactNode} from 'react';
import {Button} from './ui/button';
import {Dialog,DialogTrigger,DialogContent,DialogHeader,DialogTitle} from './ui/dialog-primitives';
export function OperationDialog({label,title,children}:{label:string;title?:string;children:ReactNode}){
 return <Dialog><DialogTrigger asChild><Button type="button" size="sm" variant="outline" className="ob-operation-trigger">{label}</Button></DialogTrigger><DialogContent dir="rtl" aria-describedby={undefined} className="ob-form-dialog sm:max-w-xl" onInteractOutside={e=>e.preventDefault()}><DialogHeader className="ob-form-dialog-header"><DialogTitle>{title??label}</DialogTitle></DialogHeader><div className="ob-form-dialog-body ob-operation-form">{children}</div></DialogContent></Dialog>
}
