'use client'
import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { saveItem } from './actions'
import type { EditorData } from './model'

export function SaveForm({data,children}:{data:EditorData;children:React.ReactNode}) {
  const [message,setMessage] = useState('')
  const [pending,start] = useTransition()
  const {product,token,listing,canPublish} = data
  return <form className="mx-auto w-full max-w-4xl" onSubmit={event => {
    event.preventDefault()
    const form = event.currentTarget
    if (pending) return
    if (form.querySelector('[data-media-busy=true]')) return setMessage('انتظر اكتمال رفع الصور.')
    const payload = new FormData(form)
    const button = (event.nativeEvent as SubmitEvent).submitter
    payload.set('intent', button?.getAttribute('value') || (listing ? 'media' : 'save'))
    setMessage('')
    start(async () => {
      const error = await saveItem(payload)
      if (error) setMessage(error)
    })
  }}>
    <input type="hidden" name="token" value={token} />
    <input type="hidden" name="before" value={JSON.stringify(product)} />
    <fieldset className="grid min-w-0 gap-4" disabled={pending}>{children}</fieldset>
    <div className="sticky bottom-[calc(65px+env(safe-area-inset-bottom))] z-10 grid gap-2 rounded-xl border bg-card p-3 shadow-sm min-[821px]:bottom-3">
      {message && <p role="alert" className="text-destructive">{message}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" value={listing?'media':'save'} disabled={pending}>
          {pending?'جارٍ الحفظ…':listing?'حفظ الصور':product?'حفظ التعديلات':'حفظ في المخزون'}
        </Button>
        {!listing && !product && <Button type="submit" variant="outline" value="list" disabled={pending}>حفظ وإضافة الصور</Button>}
        {listing && !product?.active && canPublish && <Button type="submit" variant="outline" value="publish" disabled={pending}>حفظ ونشر</Button>}
      </div>
    </div>
  </form>
}
