'use client';
import {useState,type ReactNode} from 'react';
import {Button} from './ui/button';
import {Dialog} from './ui/dialog';
export function CatalogFilter({children,count}:{children:ReactNode;count:number}){
 const [open,setOpen]=useState(false);
 return <><Button variant="outline" type="button" onClick={()=>setOpen(true)}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 6h18M6 12h12M10 18h4"/></svg>الفلاتر{count>0?' ('+count+')':''}</Button><Dialog title="تصفية السجلات" open={open} onClose={()=>setOpen(false)}>{children}</Dialog></>;
}
