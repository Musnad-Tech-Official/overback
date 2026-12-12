'use server';
import {idSchema} from '@overback/validation';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {canManageInventory,parseSupplier,parseReceipt,parseCount} from '../../lib/inventory-admin';
async function inventoryClient(){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');
 return client;
}
export async function saveSupplier(form:FormData){
 const client=await inventoryClient(),parsed=parseSupplier(form),url='/inventory?tab=suppliers';
 if(!parsed)redirect(url+'&status=invalid');
 let ok=false;try{
 const r=parsed.id?await client.from('inventory_suppliers').update(parsed.values).eq('id',parsed.id).select('id').maybeSingle():await client.from('inventory_suppliers').insert(parsed.values).select('id').single();
 ok=!r.error&&!!r.data;
 }catch{}
 redirect(url+'&status='+(ok?'saved':'failed'));
}
export async function postReceipt(form:FormData){
 const client=await inventoryClient(),parsed=parseReceipt(form),url='/inventory?tab=receipts';
 if(!parsed)redirect(url+'&status=invalid');
 let status='failed';try{
 const r=await client.rpc('overback_post_inventory',{p_operation:'receive',p_request_id:parsed.request_id,p_payload:parsed.payload});
 if(!r.error&&idSchema.safeParse(r.data?.receipt_id).success)status='saved';else if(r.error?.code==='23505')status='duplicate';else if(r.error?.message==='inventory_request_conflict')status='request-conflict';else if(r.error?.message==='supplier_unavailable'||r.error?.message==='variant_unavailable')status='record-unavailable';
 }catch{}
 redirect(url+'&status='+status);
}
export async function postCount(form:FormData){
 const client=await inventoryClient(),parsed=parseCount(form),url='/inventory?tab=lots';
 if(!parsed)redirect(url+'&status=invalid');
 let status='failed';try{
 const r=await client.rpc('overback_post_inventory',{p_operation:parsed.operation,p_request_id:parsed.request_id,p_payload:parsed.payload});
 if(!r.error&&r.data?.changed===true)status='saved';else if(!r.error&&r.data?.changed===false)status='unchanged';else if(r.error?.code==='40001')status='stale';else if(r.error?.message==='inventory_request_conflict')status='request-conflict';else if(r.error?.message==='invalid_damage_count')status='invalid-damage';else if(r.error?.message==='invalid_stock_balance'||r.error?.message==='lot_unavailable')status='stock-conflict';
 }catch{}
 redirect(url+'&status='+status);
}

export async function changeSupplierState(form:FormData){
 const client=await inventoryClient(),url='/inventory?tab=suppliers',id=idSchema.safeParse(form.get('id')),expected=form.get('expected');
 if(!id.success||(expected!=='true'&&expected!=='false')||form.get('confirmed')!=='yes')redirect(url+'&status=invalid');
 let status='failed';try{const r=await client.from('inventory_suppliers').update({active:expected==='false'}).eq('id',id.data).eq('active',expected==='true').select('id').maybeSingle();status=r.error?'failed':r.data?'supplier-state-saved':'supplier-state-stale'}catch{}
 redirect(url+'&status='+status);
}
