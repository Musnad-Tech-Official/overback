'use client';
import { Eye, EyeOff } from "lucide-react";
import {useState,type ComponentProps} from 'react';
import {Input} from './input';
import {Button} from './button';
export function PasswordInput({compact=false,...props}:Omit<ComponentProps<'input'>,'type'>&{compact?:boolean}){
 const [visible,setVisible]=useState(false);
 return <span className={compact?'login-password':'flex items-center gap-1'}><Input {...props} type={visible?'text':'password'} spellCheck={false} autoCapitalize="none"/><Button type="button" variant={compact?'ghost':'outline'} className={compact?'login-password-toggle':undefined} aria-label={visible?'إخفاء كلمة المرور':'إظهار كلمة المرور'} aria-pressed={visible} disabled={props.disabled} onClick={()=>setVisible(v=>!v)}>{compact?(visible?<EyeOff aria-hidden="true" size={21}/>:<Eye aria-hidden="true" size={21}/>):visible?'إخفاء':'إظهار'}</Button></span>;
}
