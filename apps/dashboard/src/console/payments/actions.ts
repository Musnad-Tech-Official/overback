'use server'
import { revalidatePath } from 'next/cache'
import { idSchema, paymentDestinationInputSchema } from '@overback/validation'
import { requireManager } from '../access'

export async function saveMethod(form: FormData) {
  const {db} = await requireManager()
  const id = String(form.get('id') ?? '')
  if (id && !idSchema.safeParse(id).success) return 'معرّف الوسيلة غير صالح.'
  const logo = String(form.get('logo_path') ?? '') || null
  const active = form.get('active')==='on'
  const fields = paymentDestinationInputSchema.safeParse({
    kind:form.get('kind'), provider:form.get('provider'), account_number:form.get('account_number'),
    beneficiary:form.get('beneficiary'), currency_code:form.get('currency_code'), region_id:null,
    instructions:form.get('instructions'), logo_path:logo, active
  })
  if (!fields.success) return 'راجع الحقول ورقم الحساب أو المحفظة.'
  if (active && !logo) return 'ارفع الشعار قبل تفعيل الوسيلة.'
  let before = null
  if (id) {
    try { before=JSON.parse(String(form.get('before'))) } catch { return 'أعد فتح الوسيلة ثم حاول مجددًا.' }
  }
  const {data,error} = await db.rpc('overback_console_payment_method',{p_id:id || null,p_fields:fields.data,p_before:before})
  if (error?.code==='PGRST202') return 'يتطلب الحفظ تحديث قاعدة بيانات المتجر.'
  if (error?.code==='23505') return 'هذه الوسيلة مسجلة بالفعل.'
  if (error?.code==='40001') return 'تغيّرت البيانات. حدّث الصفحة ثم أعد فتح الوسيلة.'
  if (error?.message==='owner_required') return 'يحتاج التفعيل الأول إلى مالك المتجر.'
  if (error?.message==='payment_logo_missing') return 'تعذر العثور على الشعار. جرّب رفعه مجددًا.'
  if (error?.message==='destination_account_closed') return 'هذه الوسيلة مغلقة. أضف وسيلة أخرى.'
  if (error || !idSchema.safeParse(data).success) return 'تعذر تأكيد الحفظ. راجع القائمة قبل المحاولة مجددًا.'
  revalidatePath('/admin/payments')
  return ''
}

export async function removeMethod(id:string) {
  const {db} = await requireManager()
  if (process.env.OVERBACK_PAYMENT_DESTINATION_DELETE_ENABLED!=='true' || !idSchema.safeParse(id).success)
    return 'الحذف غير متاح.'
  const {data,error} = await db.rpc('overback_delete_unused_payment_destination',{p_destination:id})
  if (error || data!=='deleted') return data==='referenced'?'هذه الوسيلة مرتبطة بسجلات سابقة. يمكنك إبقاؤها متوقفة.':'تعذر حذف الوسيلة.'
  revalidatePath('/admin/payments')
  return ''
}
