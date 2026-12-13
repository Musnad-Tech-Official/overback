'use server';
import {redirect} from 'next/navigation';
import {parseCustomOptions} from '../../../../lib/custom-option-builder';
import {variantAttributeInputSchema} from '@overback/validation';
import {canManageCatalog,validId} from '../../../../lib/catalog-admin';
import {serverAuth,hasAuthConfig} from '../../../../lib/server-auth';
import {resolveStaffAccess} from '../../../../lib/staff-access';
import {optionKey,optionName,type OptionValues} from '../../../../lib/product-option-builder';
export async function generateProductOptions(form:FormData){
 const id=String(form.get('product')??'');
 if(!validId(id))redirect('/catalog?section=products');
 const href='/catalog/products/'+id+'?status=';
 if(!hasAuthConfig()||process.env.OVERBACK_PRODUCT_OPTION_BUILDER_ENABLED!=='true')redirect(href+'failed');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageCatalog(access.role))redirect('/');
 const mode=form.get('mode'),raw=form.getAll('option');
 if((mode!=='simple'&&mode!=='multiple')||raw.length>50||(mode==='simple'?raw.length!==0:raw.length===0))redirect(href+'invalid');
 const rows:OptionValues[]=[];
 for(const value of raw){let json:unknown;try{json=JSON.parse(String(value));}catch{redirect(href+'invalid');}const parsed=variantAttributeInputSchema.safeParse(json);if(!parsed.success||!optionName(parsed.data)||optionName(parsed.data).length>120)redirect(href+'invalid');rows.push(parsed.data);}
 if(new Set(rows.map(optionKey)).size!==rows.length)redirect(href+'duplicate-option');
 let status='failed';
 try{const r=await client.rpc('overback_generate_product_options',{p_product:id,p_simple:mode==='simple',p_rows:rows});if(!r.error&&r.data===(mode==='simple'?1:rows.length))status='options-created';else if(r.error?.code==='23505')status='duplicate-option';else if(r.error?.message==='product_already_has_options'||r.error?.code==='40001')status='option-conflict';}catch{}
 redirect(href+status);
}

export async function generateCustomProductOptions(form:FormData){
 const id=String(form.get('product')??'');
 if(!validId(id))redirect('/catalog?section=products');
 const href='/catalog/products/'+id+'?status=';
 if(!hasAuthConfig()||process.env.OVERBACK_CUSTOM_OPTIONS_ENABLED!=='true')redirect(href+'failed');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageCatalog(access.role))redirect('/');
 const raw=form.getAll('custom_option');
 if(raw.length<1||raw.length>50||raw.some(v=>typeof v!=='string'||v.length>2000))redirect(href+'invalid');
 let parsed:unknown;try{parsed=raw.map(v=>JSON.parse(String(v)));}catch{redirect(href+'invalid');}
 const rows=parseCustomOptions(parsed);if(!rows)redirect(href+'invalid');
 let status='failed';
 try{const r=await client.rpc('overback_generate_custom_product_options',{p_product:id,p_rows:rows});if(!r.error&&r.data===rows.length)status='options-created';else if(r.error?.code==='23505')status='duplicate-option';else if(r.error?.code==='40001')status='option-conflict';}catch{}
 redirect(href+status);
}

export async function correctCustomOption(form:FormData){
 const product=String(form.get('product')??''),variant=String(form.get('variant')??''),rawPage=String(form.get('page')??'0');
 if(!validId(product))redirect('/catalog?section=products');
 const href='/catalog/products/'+product+'?page='+(/^\d{1,4}$/.test(rawPage)?rawPage:'0')+'&status=';
 if(!validId(variant)||form.get('confirmed')!=='yes'||!hasAuthConfig()||process.env.OVERBACK_CUSTOM_OPTIONS_ENABLED!=='true')redirect(href+'invalid');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageCatalog(access.role))redirect('/');
 const raw=form.get('expected');if(typeof raw!=='string'||raw.length>2000)redirect(href+'invalid');
 let expected:ReturnType<typeof parseCustomOptions>=null;
 try{expected=parseCustomOptions([JSON.parse(raw)])}catch{}
 if(!expected)redirect(href+'invalid');
 const values=form.getAll('value');if(values.length!==expected[0]!.length||values.some(v=>typeof v!=='string'))redirect(href+'invalid');
 const proposed=parseCustomOptions([expected[0]!.map((p,i)=>({name:p.name,value:values[i]}))]);if(!proposed)redirect(href+'invalid');
 let status='failed';
 try{
  const r=await client.rpc('overback_correct_custom_option',{p_product:product,p_variant:variant,p_expected:expected[0],p_values:proposed[0]});
  if(!r.error&&r.data==='corrected')status='option-corrected';
  else if(!r.error&&r.data==='unchanged')status='option-unchanged';
  else if(r.error?.code==='23505')status='duplicate-option';
  else if(r.error?.code==='40001')status='option-conflict';
  else if(r.error?.message==='option_has_dependencies'||r.error?.message==='option_identity_retained')status='option-retained';
  else if(r.error?.code==='22023')status='invalid';
 }catch{}
 redirect(href+status);
}
