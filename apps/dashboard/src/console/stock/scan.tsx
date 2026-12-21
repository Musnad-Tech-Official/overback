'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ScanLine } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog-primitives'

type Detector = { detect(source: HTMLVideoElement): Promise<{rawValue:string}[]> }

export function ScanCode({path,filters}:{path:string;filters:Record<string,string>}) {
  const [open,setOpen] = useState(false)
  const [error,setError] = useState(false)
  const camera = useRef<HTMLVideoElement>(null)
  const router = useRouter()
  const query = new URLSearchParams(filters).toString()
  useEffect(() => {
    if (!open) return
    let stopped = false, timer:number, stream:MediaStream|undefined
    function stop() {
      stopped = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach(track => track.stop())
    }
    async function run() {
      const DetectorClass = (window as Window & {BarcodeDetector?:new()=>Detector}).BarcodeDetector
      if (!DetectorClass) throw Error('Unavailable')
      const detector = new DetectorClass()
      stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}})
      const video = camera.current
      if (stopped || !video) return stop()
      video.srcObject = stream
      await video.play()
      async function read(source:HTMLVideoElement) {
        if (stopped) return
        const code = (await detector.detect(source)).find(r => /^[a-zA-Z0-9_-]{1,64}$/.test(r.rawValue))
        if (stopped) return
        if (!code) {
          timer = window.setTimeout(() => {void read(source).catch(fail)},250)
          return
        }
        const params = new URLSearchParams(query)
        params.set('q',code.rawValue)
        stop()
        setOpen(false)
        router.push(path+'?'+params)
      }
      await read(video)
    }
    function fail() {
      if (!stopped) setError(true)
      stop()
    }
    void run().catch(fail)
    return stop
  },[open,path,query,router])
  return <Dialog open={open} onOpenChange={v => {setError(false);setOpen(v)}}>
    <DialogTrigger asChild><Button variant="outline" type="button" aria-label="مسح الرمز"><ScanLine /></Button></DialogTrigger>
    <DialogContent dir="rtl" aria-describedby={undefined}>
      <DialogTitle>مسح الرمز</DialogTitle>
      {error ? <p role="alert">الكاميرا غير متاحة. أدخل الرمز في البحث.</p> :
        <video ref={camera} className="max-h-[55dvh] rounded-lg" muted playsInline />}
    </DialogContent>
  </Dialog>
}
