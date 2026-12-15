'use client';
import { Spinner } from "./spinner";
import {useFormStatus} from 'react-dom';
import type {ComponentProps} from 'react';
export function PendingNativeButton({children,disabled,type,pendingLabel,'aria-busy':ariaBusy,...props}:ComponentProps<'button'>&{pendingLabel?:string}){
 const {pending,data}=useFormStatus();
 const locked=pending&&(type===undefined||type==='submit');
 // Named submit buttons in a shared form are all locked, but only the submitted choice spins.
 const busy=locked&&(!props.name||!data||data.get(props.name)===String(props.value??''));
 return <button {...props} type={type} disabled={disabled||locked} aria-busy={ariaBusy??busy}>{busy?<><Spinner aria-hidden="true" className="motion-reduce:animate-none"/>{pendingLabel??children}</>:children}</button>;
}
