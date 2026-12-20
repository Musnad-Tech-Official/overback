'use client';
import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {Button} from './ui/button';
type InstallEvent=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:'accepted'|'dismissed'}>};
type PwaState={installed:boolean;canPrompt:boolean;busy:boolean;install:()=>Promise<boolean>};
const Context=createContext<PwaState|null>(null);
export function DashboardPwaProvider({children}:{children:ReactNode}){
 const event=useRef<InstallEvent|null>(null),lock=useRef(false);
 const [installed,setInstalled]=useState(false),[canPrompt,setCanPrompt]=useState(false),[busy,setBusy]=useState(false);
 useEffect(()=>{
  const mode=window.matchMedia('(display-mode: standalone)');
  const update=()=>setInstalled(mode.matches||Boolean((navigator as Navigator&{standalone?:boolean}).standalone));
  const prompt=(e:Event)=>{e.preventDefault();event.current=e as InstallEvent;setCanPrompt(true)};
  const done=()=>{event.current=null;setCanPrompt(false);setInstalled(true)};
  update();mode.addEventListener('change',update);window.addEventListener('beforeinstallprompt',prompt);window.addEventListener('appinstalled',done);
  if('serviceWorker' in navigator&&window.isSecureContext)void navigator.serviceWorker.register('/dashboard-sw.js',{scope:'/',updateViaCache:'none'}).catch(()=>{});
  return()=>{mode.removeEventListener('change',update);window.removeEventListener('beforeinstallprompt',prompt);window.removeEventListener('appinstalled',done)};
 },[]);
 const install=async()=>{if(lock.current)return true;const e=event.current;if(!e)return false;lock.current=true;setBusy(true);event.current=null;setCanPrompt(false);try{await e.prompt();const choice=await e.userChoice;return choice.outcome==='accepted'}catch{return false}finally{lock.current=false;setBusy(false)}};
 return <Context.Provider value={{installed,canPrompt,busy,install}}>{children}</Context.Provider>;
}
export function InstallDashboard({label='تثبيت تطبيق الإدارة'}:{label?:string}={}){
 const pwa=useContext(Context),[help,setHelp]=useState(false);
 if(!pwa||pwa.installed)return null;
 return <div className="pwa-install"><Button type="button" variant="outline" disabled={pwa.busy} aria-expanded={help} onClick={async()=>{if(!pwa.canPrompt){setHelp(v=>!v);return}setHelp(!(await pwa.install()))}}>{label}</Button>{help&&<p role="status">من قائمة المتصفح اختر تثبيت التطبيق أو إضافة إلى الشاشة الرئيسية. على iPhone افتح Safari ثم مشاركة ثم إضافة إلى الشاشة الرئيسية. يتطلب العمل اتصالاً بالإنترنت.</p>}</div>;
}
