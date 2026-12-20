'use client'
import {useEffect,useRef,useState} from 'react'
import {useRouter} from 'next/navigation'
import {Printer,ScanLine} from 'lucide-react'
import {Button} from '@/components/ui/button'

type Scanner={detect:(source:HTMLVideoElement)=>Promise<{rawValue:string}[]>}
export function Scan({scope}:{scope:string}){
 const router=useRouter()
 const [open,setOpen]=useState(false),[message,setMessage]=useState('')
 const video=useRef<HTMLVideoElement>(null)
 useEffect(()=>{
  if(!open)return
  let stream:MediaStream|undefined,done=false,timer:number
  const close=()=>{done=true;window.clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop())}
  async function start(){
   try{
    const Detector=(window as unknown as {BarcodeDetector?:new()=>Scanner}).BarcodeDetector
    if(!Detector)throw Error()
    const detector=new Detector()
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}})
    if(done||!video.current){close();return}
    const el=video.current
    el.srcObject=stream
    await el.play()
    async function tick(){
     if(done)return
     try{
      const match=(await detector.detect(el)).find(x=>/^[a-zA-Z0-9_-]{1,64}$/.test(x.rawValue))
      if(done)return
      if(match){close();setOpen(false);router.push('/manage?'+scope+'&q='+encodeURIComponent(match.rawValue));return}
      timer=window.setTimeout(tick,250)
     }catch{close();setMessage('تعذر قراءة الكاميرا. أدخل الرمز في البحث.')}
    }
    await tick()
   }catch{close();setMessage('تعذر فتح الماسح على هذا الجهاز. أدخل الرمز في البحث.')}
  }
  void start()
  return close
 },[open,router])
 return <><Button variant="outline" type="button" aria-label="مسح رمز" onClick={()=>{setMessage('');setOpen(true)}}><ScanLine/></Button>
 {open&&<div className="fixed inset-0 z-50 grid place-content-center gap-3 bg-background p-6" role="dialog" aria-label="مسح الرمز">
 {message?<p>{message}</p>:<video ref={video} muted playsInline className="max-h-[65vh] max-w-full"/>}
 <Button type="button" onClick={()=>setOpen(false)}>إغلاق</Button></div>}</>
}
export function PrintLabel(){
 return <Button type="button" variant="outline" onClick={()=>window.print()}><Printer/>طباعة الملصق</Button>
}
