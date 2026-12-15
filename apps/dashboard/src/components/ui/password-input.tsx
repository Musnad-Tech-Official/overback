'use client';

import { Eye, EyeOff } from "lucide-react";
import {useState,type ComponentProps} from 'react';
import {InputGroup,InputGroupInput,InputGroupAddon,InputGroupButton} from './input-group';
export function PasswordInput({compact=false,...props}:Omit<ComponentProps<'input'>,'type'>&{compact?:boolean}){
 const [visible,setVisible]=useState(false);
 return <InputGroup className="min-h-11"><InputGroupInput {...props} type={visible?'text':'password'} spellCheck={false} autoCapitalize="none"/><InputGroupAddon align="inline-end"><InputGroupButton type="button" variant="ghost" size={compact?'icon-sm':'sm'} aria-label={visible?'إخفاء كلمة المرور':'إظهار كلمة المرور'} aria-pressed={visible} disabled={props.disabled} onClick={()=>setVisible(v=>!v)}>{compact?(visible?<EyeOff aria-hidden="true" size={21}/>:<Eye aria-hidden="true" size={21}/>):visible?'إخفاء':'إظهار'}</InputGroupButton></InputGroupAddon></InputGroup>;
}
