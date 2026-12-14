'use client';
import { X } from "lucide-react";
import { Button } from "./button";
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
type Tone='success'|'danger'|'warning'|'info';
type Input={message:string;tone?:Tone;duration?:number};
type Toast=Input&{id:number};
const Context=createContext<((input:Input)=>void)|null>(null);
export function ToastProvider({children}:{children:ReactNode}){
 const seq=useRef(0),[toast,setToast]=useState<Toast|null>(null);
 const show=useCallback((input:Input)=>setToast({...input,id:++seq.current}),[]);
 useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(current=>current?.id===toast.id?null:current),Math.max(2000,Math.min(toast.duration??(toast.tone==='danger'?7000:4000),12000)));return ()=>clearTimeout(timer);},[toast]);
 const tone=toast?.tone??'info';
 return <Context.Provider value={show}>{children}{toast&&<div className="pointer-events-none fixed inset-x-3 bottom-4 z-50 flex justify-center" dir="rtl"><div role={tone==='danger'?'alert':'status'} className="pointer-events-auto flex max-w-lg items-center gap-3 rounded-2xl border px-4 py-2 shadow-sm" style={{backgroundColor:'var(--'+tone+'-surface)',color:'var(--'+tone+')',borderColor:'var(--'+tone+')'}}><span className="font-bold">{toast.message}</span><Button type="button" variant="ghost" size="icon" aria-label="إغلاق الإشعار" className="min-h-11 min-w-11" onClick={()=>setToast(null)}><X aria-hidden="true"/></Button></div></div>}</Context.Provider>;
}
export function useToast(){const show=useContext(Context);if(!show)throw Error('ToastProvider required');return show;}
