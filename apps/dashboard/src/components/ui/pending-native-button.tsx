'use client';
import {useFormStatus} from 'react-dom';
import type {ComponentProps} from 'react';
export function PendingNativeButton({children,disabled,type,pendingLabel,'aria-busy':ariaBusy,...props}:ComponentProps<'button'>&{pendingLabel?:string}){
 const {pending}=useFormStatus();const busy=pending&&(type===undefined||type==='submit');
 return <button {...props} type={type} disabled={disabled||busy} aria-busy={busy||ariaBusy}>{busy?<><span className="ui-spinner" aria-hidden="true"/>{pendingLabel??children}</>:children}</button>;
}
