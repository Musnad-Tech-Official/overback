'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '../../../../../components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../../../../components/ui/card';
import { ImageUp, CheckCircle2 } from 'lucide-react';
import { Input } from '../../../../../components/ui/input';
import { Notice } from '../../../../../components/ui/notice';
import { attachManualReceipt, manualReceiptStatus } from '../../actions';
export function ReceiptForm({ id, initialPresent }: { id: string; initialPresent: boolean }) {
  const [present, setPresent] = useState(initialPresent),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false),
    [message, setMessage] = useState(''),
    [fileName, setFileName] = useState(''),
    [fileError, setFileError] = useState('');
  const lock = useRef(false);
  // Before hydration a file change would not update React's validation or enable submit.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current || done || fileError) return;
    const data = new FormData(e.currentTarget);
    data.set('order_id', id);
    lock.current = true;
    setBusy(true);
    setMessage('');
    try {
      const r = await attachManualReceipt(data);
      if (r.ok) {
        setDone(true);
        setPresent(true);
      } else {
        setMessage(r.error);
        const q = await manualReceiptStatus(id);
        if (q.ok) setPresent(q.present);
      }
    } catch {
      setMessage('تعذر الاتصال. تحقق من الإيصال ثم أعد إرسال المرجع نفسه.');
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  return (
    <Card className="grid gap-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ImageUp aria-hidden="true" />
          إثبات التحويل
        </CardTitle>
        <CardDescription>اختر صورة الإيصال وأدخل المرجع الموجود عليها.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <Notice>إرسال صورة الإيصال لا يعني اعتماد الحوالة. يتحقق المحاسب من وصول المبلغ الفعلي.</Notice>
        {done ? (
          <div role="status" className="flex items-center gap-2 rounded-md border p-3 text-sm">
            <CheckCircle2 className="size-5 text-[var(--success)]" aria-hidden="true" />
            تم إرسال الإيصال للمراجعة.
          </div>
        ) : (
          <form onSubmit={send} className="grid gap-3">
            {present ? (
              <Notice>الصورة موجودة بالفعل، لا يلزم إعادة رفعها.</Notice>
            ) : (
              <label>
                لقطة شاشة الإيصال
                <Input
                  type="file"
                  name="receipt"
                  accept="image/jpeg,image/png,image/webp"
                  required
                  disabled={!ready || busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    setFileName(file?.name ?? '');
                    setFileError(
                      !file
                        ? ''
                        : file.size === 0
                          ? 'الصورة فارغة. اختر صورة أخرى.'
                          : file.size > 2 * 1024 * 1024
                            ? 'حجم الصورة يتجاوز 2 ميجابايت.'
                            : !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
                              ? 'اختر صورة JPEG أو PNG أو WebP.'
                              : '',
                    );
                  }}
                />
                <small className="text-muted-foreground">JPEG أو PNG أو WebP، حتى 2 ميجابايت.</small>
                {fileName && <span className="break-all text-xs text-muted-foreground">{fileName}</span>}
                {fileError && (
                  <span role="alert" className="text-sm text-destructive">
                    {fileError}
                  </span>
                )}
              </label>
            )}
            <label>
              رقم مرجع الحوالة
              <Input name="reference" maxLength={120} required disabled={!ready || busy} />
            </label>
            {message && <Notice error>{message}</Notice>}
            <Button type="submit" disabled={!ready || busy || !!fileError || (!present && !fileName)}>
              {busy ? 'جارٍ الإرسال…' : 'إرسال للمراجعة'}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
