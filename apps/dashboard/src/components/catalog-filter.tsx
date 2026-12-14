'use client';
import { ListFilter } from "lucide-react";
import {useState,type ReactNode} from 'react';
import {Button} from './ui/button';
import {Dialog} from './ui/dialog';
export function CatalogFilter({children,count}:{children:ReactNode;count:number}){
 const [open,setOpen]=useState(false);
 return <><Button variant="outline" size="sm" type="button" className="ob-filter-trigger" aria-label={count?`الفلاتر (${count})`:"الفلاتر"} onClick={()=>setOpen(true)}><ListFilter aria-hidden="true" size={17}/>الفلاتر{count>0?' ('+count+')':''}</Button><Dialog title="تصفية السجلات" open={open} onClose={()=>setOpen(false)}>{children}</Dialog></>;
}
