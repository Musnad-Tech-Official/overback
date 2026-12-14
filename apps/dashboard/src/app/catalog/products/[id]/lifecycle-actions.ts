'use server';
import {redirect} from 'next/navigation';
import {wholeYER} from '@overback/validation';
import {validId,canManageCatalog} from '../../../../lib/catalog-admin';
import {serverAuth,hasAuthConfig} from '../../../../lib/server-auth';
import {resolveStaffAccess} from '../../../../lib/staff-access';
export async function manageOptionLifecycle(form:FormData){
 const product=String(form.get('product')??''),variant=String(form.get('variant')??''),region=String(form.get('region')??''),page=String(form.get('page')??'0');
 if(!validId(product))redirect('/catalog?section=products');
 const returnSection=form.get('return_section');const href=returnSection==='variants'||returnSection==='prices'?'/catalog?section='+returnSection+'&status=':'/catalog/products/'+product+'?page='+(/^\d{1,4}$/.test(page)?page:'0')+'&status=';
 if(!hasAuthConfig()||process.env.OVERBACK_OPTION_LIFECYCLE_ENABLED!=='true')redirect(href+'failed');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageCatalog(access.role))redirect('/');
 const action=String(form.get('action')??''),active=String(form.get('expected_active')??''),price=String(form.get('expected_price')??'');
 if(!validId(variant)||(region&&!validId(region))||!['toggle','delete'].includes(action)||!['true','false'].includes(active)||(region?!wholeYER.safeParse(price).success:!!price)||form.get('confirmed')!=='yes')redirect(href+'invalid');
 const expected=action==='delete'?'deleted':active==='true'?'disabled':'enabled';
 let status='failed';
 try{
  const r=await client.rpc('overback_catalog_option_lifecycle',{p_product:product,p_variant:variant,p_region:region||null,p_action:action,p_expected_active:active==='true',p_expected_price:price||null});
  if(!r.error&&r.data===expected)status='option-'+expected;
  else if(r.error?.code==='40001')status='option-conflict';
  else if(r.error?.message==='option_cleanup_restricted'||r.error?.message==='option_has_dependencies'||r.error?.code==='23503')status='option-retained';
 }catch{}
 redirect(href+status);
}
