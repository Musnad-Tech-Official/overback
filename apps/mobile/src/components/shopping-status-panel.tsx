import { useState } from 'react';
import { View } from 'react-native';
import { useShopping } from './shopping-provider';
import { Button, Notice } from './ui';
import { ConfirmDialog, useToast } from './overlays';
export function ShoppingStatusPanel({ allowGuestImport = false }: { allowGuestImport?: boolean }) {
  const shopping = useShopping(),
    toast = useToast();
  const [dialog, setDialog] = useState<{
    action: 'discard' | 'merge' | 'import' | 'guest' | 'legacy';
    review: string;
  } | null>(null);
  const confirm = dialog?.review === shopping.reviewKey ? dialog.action : null;
  const setConfirm = (action: typeof confirm) =>
    setDialog(action ? { action, review: shopping.reviewKey } : null);
  const mergeable = shopping.conflict === 'merge';
  const conflictMessage = mergeable
    ? 'تغيّرت السلة أو المفضلة على جهاز آخر. يمكنك دمج التعديلات المختلفة دون تكرار الكميات.'
    : shopping.conflict === 'capacity'
      ? 'يتجاوز الدمج حد السلة أو المفضلة. راجع اختياراتك قبل التخلي عن التعديل المحلي.'
      : shopping.conflict === 'guest'
        ? 'تغيّرت بيانات الحساب أثناء استيراد اختيارات الضيف. احتفظ بنسخة الخادم ثم أعد الدمج.'
        : 'تغيرت بيانات الحساب على جهاز آخر. اختر الاحتفاظ بنسخة الخادم ثم أعد التعديلات التي تريدها.';
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      setConfirm(null);
    } catch {
      toast({
        message: 'تعذر تأكيد العملية. تحقق من الاتصال وحالة المزامنة قبل المحاولة مرة أخرى.',
        tone: 'warning',
      });
    } finally {
      setBusy(false);
    }
  };
  const pending = shopping.status === 'pending' || shopping.status === 'conflict';
  const hasGuest =
    allowGuestImport &&
    shopping.account &&
    shopping.guestReady &&
    (shopping.guest.cart.length > 0 || shopping.guest.favorites.length > 0);
  const hasLegacy = allowGuestImport && !shopping.account && shopping.legacyAvailable;
  if (shopping.status === 'ready' && !hasGuest && !hasLegacy) return null;
  return (
    <View className="gap-2">
      {shopping.status === 'loading' && <Notice>جارٍ تحميل السلة والمفضلة…</Notice>}
      {shopping.status === 'saving' && <Notice>جارٍ حفظ التعديلات…</Notice>}
      {shopping.status === 'error' && (
        <>
          <Notice tone="warning">تعذر تحميل بيانات التسوق. لن نستبدل بيانات الحساب بنسخة الجهاز.</Notice>
          <Button
            label="إعادة المحاولة"
            variant="secondary"
            busy={busy}
            onPress={() => void act(shopping.retry)}
          />
        </>
      )}
      {pending && (
        <>
          <Notice tone="warning">
            {shopping.status === 'conflict'
              ? conflictMessage
              : 'هناك تعديل لم يتم تأكيد حفظه. أعد إرسال العملية نفسها قبل إجراء تعديل جديد.'}
          </Notice>
          {shopping.status === 'pending' && (
            <Button
              label="إعادة مزامنة التعديل"
              variant="secondary"
              busy={busy}
              onPress={() => void act(shopping.retry)}
            />
          )}
          {mergeable && (
            <Button
              label="دمج التعديلات"
              variant="primary"
              disabled={busy}
              onPress={() => setConfirm('merge')}
            />
          )}
          <Button
            label="الاحتفاظ بنسخة الخادم"
            variant="outline"
            disabled={busy}
            onPress={() => setConfirm('discard')}
          />
        </>
      )}
      {hasLegacy && shopping.canWrite && (
        <>
          <Notice>توجد اختيارات من إصدار سابق لا يمكن معرفة صاحبها. لا تسترجعها إلا إذا كانت تخصك.</Notice>
          <Button
            label="استرجاع اختياراتي القديمة"
            variant="secondary"
            onPress={() => setConfirm('legacy')}
          />
        </>
      )}
      {hasGuest && shopping.canWrite && (
        <>
          <Notice>
            توجد اختيارات محفوظة أثناء التصفح كضيف على هذا الجهاز. يمكنك دمجها صراحة مع حسابك أو تركها دون
            استيراد.
          </Notice>
          <Button
            label="دمج اختيارات الضيف"
            variant="secondary"
            disabled={busy}
            onPress={() => setConfirm('import')}
          />
          <Button
            label="حذف اختيارات الضيف فقط"
            variant="ghost"
            disabled={busy}
            onPress={() => setConfirm('guest')}
          />
        </>
      )}
      <ConfirmDialog
        open={confirm !== null}
        title={
          confirm === 'merge'
            ? 'مراجعة الدمج'
            : confirm === 'discard'
              ? 'اعتماد نسخة الخادم'
              : confirm === 'import'
                ? 'دمج اختيارات الضيف'
                : confirm === 'legacy'
                  ? 'استرجاع الاختيارات القديمة'
                  : 'حذف اختيارات الضيف'
        }
        message={
          confirm === 'merge'
            ? 'ستُحفظ تعديلات هذا الجهاز مع تغييرات الحساب الأخرى. راجع الكميات والأسعار قبل إتمام الطلب.'
            : confirm === 'discard'
              ? 'سيتم التحقق من النسخة المحفوظة ثم التخلص من التعديل المحلي غير المؤكد، وليس حذف بيانات حسابك.'
              : confirm === 'import'
                ? 'ستدمج المنتجات المحفوظة مع حسابك دون جمع الكميات المكررة. لن تحذف اختيارات الحساب.'
                : confirm === 'legacy'
                  ? 'أؤكد أن بيانات التسوق القديمة تخصني. ستُسترجع كاختيارات ضيف ويمكن دمجها مع حسابي لاحقاً.'
                  : 'ستحذف اختيارات الضيف الموجودة على هذا الجهاز فقط.'
        }
        confirmLabel={confirm === 'merge' ? 'تأكيد الدمج' : confirm === 'import' ? 'دمج' : 'تأكيد'}
        busy={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() =>
          void act(async () => {
            if (confirm === 'merge') {
              await shopping.mergePending();
              toast({ message: 'تم دمج التعديلات.', tone: 'success' });
            } else if (confirm === 'discard') await shopping.discardPending();
            else if (confirm === 'import') {
              const result = await shopping.importGuest();
              toast({
                message:
                  result.remaining.cart.length || result.remaining.favorites.length
                    ? 'تم الدمج. بقيت اختيارات تجاوزت الحد في بيانات الضيف.'
                    : 'تم دمج اختيارات الضيف.',
                tone: 'success',
              });
            } else if (confirm === 'guest') await shopping.discardGuest();
            else if (confirm === 'legacy') await shopping.recoverLegacy();
          })
        }
      />
    </View>
  );
}
