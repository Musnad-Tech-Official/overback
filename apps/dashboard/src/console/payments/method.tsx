'use client'
import { useState, useTransition } from 'react'
import { Ellipsis, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { NativeSelect } from '@/components/ui/native-select'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog-primitives'
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { MediaField } from '@/components/media-field'
import { removeMethod, saveMethod } from './actions'

type Method = {
  id:string; kind:'bank'|'wallet'; provider:string; account_number:string; beneficiary:string
  currency_code:string; logo_path?:string|null; instructions:string; active:boolean
}
type Props = { method?:Method; currencies:string[]; removable?:boolean }
export function MethodDialog({method:m,currencies,removable}:Props) {
  const [mode,setMode] = useState<'edit'|'delete'|null>(null)
  const [error,setError] = useState('')
  const [pending,start] = useTransition()
  function show(next:typeof mode) {
    if (!pending) {setError('');setMode(next)}
  }
  const deleting = mode==='delete'
  return <>
    {m ? <DropdownMenu dir="rtl">
      <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label={'إجراءات '+m.provider}><Ellipsis /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => show('edit')}><Pencil />تعديل</DropdownMenuItem>
        {removable && !m.active && <DropdownMenuItem onSelect={() => show('delete')}><Trash2 />حذف</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu> : <Button type="button" onClick={() => show('edit')}><Plus />إضافة وسيلة</Button>}
    <Dialog open={!!mode} onOpenChange={open => {if (!open) show(null)}}>
      <DialogContent dir="rtl" aria-describedby={undefined} showCloseButton={!pending} className="max-h-[92dvh] grid-rows-[auto_minmax(0,1fr)] overflow-hidden bg-card p-4 sm:p-6">
        <DialogTitle className="text-start">{deleting?'حذف الوسيلة':m?'تعديل وسيلة الدفع':'إضافة وسيلة دفع'}</DialogTitle>
        <form className="min-h-0 !grid-rows-[minmax(0,1fr)_auto]" onSubmit={e => {
          e.preventDefault()
          if (pending) return
          if (e.currentTarget.querySelector('[data-media-busy=true]')) return setError('انتظر اكتمال رفع الشعار.')
          const form = new FormData(e.currentTarget)
          setError('')
          start(async () => {
            try {
              const message = deleting && m ? await removeMethod(m.id) : await saveMethod(form)
              if (message) setError(message)
              else setMode(null)
            } catch {setError('تعذر تأكيد العملية. تحقق من اتصالك.')}
          })
        }}>
          {deleting ? <p>هل تريد حذف وسيلة الدفع «{m?.provider}»؟</p> :
          <fieldset disabled={pending} className="grid min-h-0 min-w-0 gap-3 overflow-y-auto px-1 py-1 text-sm sm:grid-cols-2">
            {m && <>
              <input type="hidden" name="id" value={m.id}/>
              <input type="hidden" name="before" value={JSON.stringify({active:m.active,instructions:m.instructions,logo_path:m.logo_path ?? null})}/>
              <input type="hidden" name="kind" value={m.kind}/>
              <input type="hidden" name="currency_code" value={m.currency_code}/>
              <p className="sm:col-span-2">لتغيير بيانات المستفيد، أوقف الوسيلة وأضف وسيلة جديدة حفاظًا على الطلبات السابقة.</p>
            </>}
            <label>النوع<NativeSelect name="kind" disabled={!!m} defaultValue={m?.kind ?? 'wallet'}>
              <option value="wallet">محفظة</option><option value="bank">بنك</option>
            </NativeSelect></label>
            <label>العملة<NativeSelect name="currency_code" disabled={!!m} defaultValue={m?.currency_code ?? 'YER'} required>
              {(m?[m.currency_code]:currencies).map(c => <option key={c} value={c}>{c}</option>)}
            </NativeSelect></label>
            <label>اسم البنك أو المحفظة<Input required name="provider" maxLength={100} readOnly={!!m} defaultValue={m?.provider}/></label>
            <label>رقم الحساب أو المحفظة<Input name="account_number" dir="ltr" required minLength={3} maxLength={100} readOnly={!!m} defaultValue={m?.account_number}/></label>
            <label className="sm:col-span-2">اسم صاحب الحساب<Input name="beneficiary" required maxLength={120} readOnly={!!m} defaultValue={m?.beneficiary}/></label>
            <label className="sm:col-span-2">التعليمات<Textarea name="instructions" maxLength={500} defaultValue={m?.instructions}/></label>
            <MediaField folder="payment-logos" label="الشعار" name="logo_path" initial={m?.logo_path ?? ''} />
            <div className="flex items-center justify-between gap-3 sm:col-span-2">
              <label htmlFor="method-active">عرض الوسيلة في التطبيق</label>
              <Switch name="active" id="method-active" defaultChecked={m?.active ?? true} />
            </div>
          </fieldset>}
          <div className="grid gap-2 border-t border-border pt-3">
            {error && <p role="alert" className="!text-sm !text-destructive">{error}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={pending} variant={deleting?'destructive':'default'}>{pending?'جارٍ التنفيذ…':deleting?'تأكيد الحذف':'حفظ'}</Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => show(null)}>إلغاء</Button>
          </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </>
}
