'use server'
import {redirect} from 'next/navigation'
import {revalidatePath} from 'next/cache'
import {validId} from '@/lib/catalog-admin'
import {manager} from './access'

export async function draft(form:FormData){
  const db=await manager()
  const read=(key:string)=>String(form.get(key)??'').trim()
  const name_ar=read('name'),description=read('description'),category_id=read('category'),token=read('token')
  const rows=read('options').split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
  if(!rows.length) rows.push('الأساسي')
  if(!name_ar||name_ar.length>180||description.length>4000||!validId(category_id)||!validId(token)||
     rows.length>20||rows.some(x=>x.length>120)||new Set(rows).size!==rows.length) redirect('/manage?new=1&status=invalid')
  const variants=rows.map((label,i)=>({name_ar:label,sku:'OB-'+token.replaceAll('-','')+'-'+(i+1),barcode:null}))
  const {data,error}=await db.rpc('overback_import_catalog_drafts',{p_rows:[{name_ar,category_id,description,variants}]})
  if(error||data!==variants.length) redirect('/manage?status=failed')
  revalidatePath('/manage')
  redirect('/manage?status=saved')
}

export async function visibility(form:FormData){
  const db=await manager()
  const id=String(form.get('id')),action=String(form.get('action'))
  if(!validId(id)||!['publish','unpublish'].includes(action)||process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED!=='true') redirect('/manage?status=invalid')
  const {data,error}=await db.rpc('overback_product_lifecycle',{p_id:id,p_action:action,p_expected_active:action==='unpublish',p_expected_archive:null})
  revalidatePath('/manage')
  const status=error?.message==='product_not_ready'?'incomplete':error||data!==action+'ed'?'failed':action
  redirect('/manage?status='+status)
}
