'use server';
import {redirect} from 'next/navigation';
import {wholeYER} from '@overback/validation';
import {validId,canManageCatalog} from '../../../../lib/catalog-admin';
import {serverAuth,hasAuthConfig} from '../../../../lib/server-auth';
import {resolveStaffAccess} from '../../../../lib/staff-access';
export async function saveProductPrices(form:FormData){
 const id=String(form.get('product')??''),page=String(form.get('page')??'0');
 if(!validId(id))redirect('/catalog?section=products');
 const href='/catalog/products/'+id+'?page='+(/^\d{1,4}$/.test(page)?page:'0');
 if(!hasAuthConfig()||process.env.OVERBACK_PRODUCT_PRICE_MATRIX_ENABLED!=='true')redirect(href+'&status=failed');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageCatalog(access.role))redirect('/');
 const keys=form.getAll('cell').map(String);
 if(keys.length>200||new Set(keys).size!==keys.length||form.get('confirmed')!=='yes')redirect(href+'&status=invalid');
 const rows=[];
 for(const key of keys){
  const [variant_id,region_id,...rest]=key.split(':');
  const price=String(form.get('price_'+key)??'').trim(),expected=String(form.get('expected_'+key)??''),active=String(form.get('active_'+key)??'');
  if(!variant_id||!region_id||rest.length||!validId(variant_id)||!validId(region_id)||(!expected&&active)|| (expected&&(!wholeYER.safeParse(expected).success||!['true','false'].includes(active))))redirect(href+'&status=invalid');
  if(price===expected)continue;
  if(!wholeYER.safeParse(price).success)redirect(href+'&status=invalid');
  rows.push({variant_id,region_id,price,expected:expected||null,expected_active:active?active==='true':null});
 }
 if(!rows.length)redirect(href+'&status=no-price-changes');
 let status='failed';
 try{const r=await client.rpc('overback_save_product_prices',{p_product:id,p_rows:rows});if(!r.error&&r.data===rows.length)status='prices-saved';else if(r.error?.code==='40001')status='price-conflict';}catch{}
 redirect(href+'&status='+status);
}
