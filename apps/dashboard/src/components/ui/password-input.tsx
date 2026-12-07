'use client';
import {useState,type ComponentProps} from 'react';
import {Input} from './input';
import {Button} from './button';
export function PasswordInput({compact=false,...props}:Omit<ComponentProps<'input'>,'type'>&{compact?:boolean}){
 const [visible,setVisible]=useState(false);
 return <span className={compact?'login-password':'flex items-center gap-1'}><Input {...props} type={visible?'text':'password'} spellCheck={false} autoCapitalize="none"/><Button type="button" variant={compact?'ghost':'outline'} className={compact?'login-password-toggle':undefined} aria-label={visible?'إخفاء كلمة المرور':'إظهار كلمة المرور'} aria-pressed={visible} disabled={props.disabled} onClick={()=>setVisible(v=>!v)}>{compact?<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>{visible&&<path d="M3 3l18 18"/>}</svg>:visible?'إخفاء':'إظهار'}</Button></span>;
}
