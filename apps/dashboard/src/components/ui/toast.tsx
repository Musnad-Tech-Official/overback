'use client';
import {createContext,useContext,useCallback,useRef,type ReactNode} from "react";
import {toast} from "sonner";
import {Toaster} from "./sonner";
type Tone='success'|'danger'|'warning'|'info';
type Input={message:string;tone?:Tone;duration?:number};
const Context=createContext<((input:Input)=>void)|null>(null);
export function ToastProvider({children}:{children:ReactNode}){
 const latest=useRef<string|number|null>(null);
 const show=useCallback(({message,tone='info',duration}:Input)=>{if(latest.current!==null)toast.dismiss(latest.current);const fn=tone==='danger'?toast.error:toast[tone];latest.current=fn(message,{duration:Math.max(2000,Math.min(duration??(tone==='danger'?7000:4000),12000))})},[]);
 return <Context.Provider value={show}>{children}<Toaster dir="rtl" position="bottom-center" closeButton richColors/></Context.Provider>;
}
export function useToast(){const show=useContext(Context);if(!show)throw Error('ToastProvider required');return show;}
