'use client';
import { NativeSelect } from "./ui/native-select";
import {useEffect,useState} from 'react';
import {useTheme} from 'next-themes';
import {Button} from './ui/button';
const choices=[['system','النظام'],['light','فاتح'],['dark','داكن']] as const;
export function ThemeSwitch({compact=false}:{compact?:boolean}){
 const {theme,setTheme}=useTheme();
 const [mounted,setMounted]=useState(false);
 useEffect(()=>setMounted(true),[]);
 if(compact)return <NativeSelect data-slot="select" className="admin-theme-select rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2" aria-label="مظهر لوحة الإدارة" value={mounted?theme??'system':'system'} disabled={!mounted} onChange={e=>setTheme(e.target.value)}>{choices.map(([value,label])=><option key={value} value={value}>{label}</option>)}</NativeSelect>;
 return <div className="flex flex-wrap items-center gap-2" role="group" aria-label="مظهر لوحة الإدارة">
 {choices.map(([value,label])=><Button key={value} type="button" variant={mounted&&theme===value?'default':'outline'} disabled={!mounted} aria-pressed={mounted&&theme===value} onClick={()=>setTheme(value)}>{label}</Button>)}
 </div>;
}
