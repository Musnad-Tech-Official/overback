'use client';
import {useState,type ComponentProps} from 'react';
import {Input} from './input';
import {Button} from './button';
export function PasswordInput(props:Omit<ComponentProps<'input'>,'type'>){
 const [visible,setVisible]=useState(false);
 return <span className="flex items-center gap-1"><Input {...props} type={visible?'text':'password'} spellCheck={false} autoCapitalize="none"/><Button type="button" variant="outline" aria-label={visible?'إخفاء كلمة المرور':'إظهار كلمة المرور'} aria-pressed={visible} disabled={props.disabled} onClick={()=>setVisible(v=>!v)}>{visible?'إخفاء':'إظهار'}</Button></span>;
}
