'use client';
import {useEffect,useState} from 'react';
import {Button} from '../../components/ui/button';
type InstallEvent=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:'accepted'|'dismissed'}>};
export function InstallCourier(){
 const [event,setEvent]=useState<InstallEvent|null>(null),[standalone,setStandalone]=useState(false),[help,setHelp]=useState(false);
 useEffect(()=>{const onPrompt=(e:Event)=>{e.preventDefault();setEvent(e as InstallEvent)};const onInstalled=()=>{setEvent(null);setStandalone(true)};const mode=window.matchMedia('(display-mode: standalone)');setStandalone(mode.matches||Boolean((navigator as Navigator&{standalone?:boolean}).standalone));window.addEventListener('beforeinstallprompt',onPrompt);window.addEventListener('appinstalled',onInstalled);return()=>{window.removeEventListener('beforeinstallprompt',onPrompt);window.removeEventListener('appinstalled',onInstalled)}},[]);
 if(standalone)return null;
 return <div className="courier-install"><Button variant="outline" onClick={async()=>{if(!event){setHelp(v=>!v);return}try{await event.prompt();await event.userChoice}catch{setHelp(true)}finally{setEvent(null)}}}>تثبيت واجهة المندوب</Button>{help&&<p>من قائمة المتصفح اختر تثبيت التطبيق أو إضافة إلى الشاشة الرئيسية إن كان الخيار متاحاً. تحتاج المهام إلى اتصال بالإنترنت.</p>}</div>;
}
