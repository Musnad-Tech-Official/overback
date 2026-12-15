'use client';
import {Spinner} from './spinner';
import Link,{useLinkStatus} from 'next/link';
import {useRouter} from 'next/navigation';
import {useEffect,useRef,type ComponentProps} from 'react';
function Pending(){const {pending}=useLinkStatus();return pending?<span className="ui-link-pending" role="status" aria-label="جارٍ فتح الصفحة"><Spinner aria-hidden="true" className="motion-reduce:animate-none"/></span>:null;}
export default function PendingLink({children,prefetch=false,warm=false,onPointerEnter,onPointerLeave,onFocus,onBlur,href,...props}:ComponentProps<typeof Link>&{warm?:boolean}){
 const router=useRouter(),timer=useRef<ReturnType<typeof setTimeout>|null>(null),last=useRef(0);
 const stop=()=>{if(timer.current!==null)clearTimeout(timer.current);timer.current=null};
 useEffect(()=>()=>stop(),[]);
 const start=()=>{if(!warm||typeof href!=='string'||!href.startsWith('/')||href.startsWith('//')||Date.now()-last.current<30000)return;stop();timer.current=setTimeout(()=>{last.current=Date.now();router.prefetch(href)},180)};
 return <Link href={href} prefetch={prefetch} {...props} onPointerEnter={e=>{onPointerEnter?.(e);if(e.pointerType==='mouse')start()}} onPointerLeave={e=>{onPointerLeave?.(e);stop()}} onFocus={e=>{onFocus?.(e);if(e.currentTarget.matches(':focus-visible'))start()}} onBlur={e=>{onBlur?.(e);stop()}}>{children}<Pending/></Link>
}
