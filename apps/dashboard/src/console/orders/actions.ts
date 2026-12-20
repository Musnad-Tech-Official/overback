'use server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { idSchema, preparationActionSchema } from '@overback/validation'
import { changeOrder, prepareOrder, changeDispatch } from '@overback/api'
import { requireManager } from '../access'

export async function advance(form: FormData) {
  const {db} = await requireManager()
  const id = idSchema.parse(form.get('id'))
  const path = '/admin/orders/'+id
  const action = form.get('action')
  const courier = idSchema.safeParse(form.get('courier'))
  let outcome = 'failed'
  if (form.get('confirmed') !== 'yes') redirect(path+'?result=invalid')
  try {
    if (action==='confirm' || action==='cancel') {
      const state = await changeOrder(db,id,action)
      if (state === (action==='confirm'?'confirmed':'cancelled')) outcome='saved'
    } else if (action==='dispatch' && process.env.OVERBACK_DISPATCH_TEST_ENABLED==='true') {
      const state = await changeDispatch(db,{order_id:id,action})
      if (state==='out_for_delivery') outcome='saved'
    } else {
      const step = preparationActionSchema.parse(action)
      if (step==='assign' && !courier.success) throw Error('courier_unavailable')
      const state = await prepareOrder(db,id,step,step==='assign' && courier.success ? courier.data : null)
      if (step==='prepare' ? state==='preparing' : step==='ready' ? state==='ready_for_dispatch' : ['preparing','ready_for_dispatch'].includes(state)) outcome='saved'
    }
  } catch (error) {
    const reason = error && typeof error==='object' && 'message' in error ? error.message : null
    if (reason==='payment_not_verified' || reason==='transfer_review_required') outcome='payment'
    if (reason==='courier_unavailable') outcome='courier'
  }
  revalidatePath('/admin','layout')
  redirect(path+'?result='+outcome)
}
