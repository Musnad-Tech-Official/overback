
'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../../lib/server-auth';
import {resolveStaffAccess} from '../../../../lib/staff-access';
import {supplierReturnInputSchema,idSchema} from '@overback/validation';
import {postSupplierReturn} from '@overback/api';
export async function returnLot(form:FormData){
 if(!hasAuthConfig()||process.env.OVERBACK_SUPPLIER_RETURNS_ENABLED!=='true')redirect('/inventory');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))redirect('/');
 const s=(k:string)=>String(form.get(k)??'').trim(),id=idSchema.safeParse(s('receipt'));if(!id.success)redirect('/inventory?tab=receipts');
 const path='/inventory/receipts/'+id.data;
 const p=supplierReturnInputSchema.safeParse({id:s('id'),receipt:id.data,lot:s('lot'),quantity:s('quantity'),expected:s('expected'),reference:s('reference'),reason:s('reason')});
 if(!p.success||form.get('confirmed')!=='yes')redirect(path+'?returnResult=invalid');
 let result='failed';try{if(await postSupplierReturn(client,p.data)===p.data.id)result='posted';}catch(e){if(e&&typeof e==='object'){const message='message' in e?e.message:null,code='code' in e?e.code:null;if(code==='40001')result='stale';else if(message==='supplier_return_stock_unavailable')result='stock-conflict';else if(message==='supplier_credit_exceeds_payable')result='credit-conflict';else if(message==='supplier_receipt_accounting_required'||message==='accounting_not_enabled')result='accounting-required';else if(message==='supplier_return_conflict')result='request-conflict';}}
 redirect(path+'?returnResult='+result);
}
