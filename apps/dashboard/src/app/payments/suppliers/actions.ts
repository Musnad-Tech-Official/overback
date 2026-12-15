
'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {supplierSettlementInputSchema,idSchema} from '@overback/validation';
import {postSupplierSettlement} from '@overback/api';
export async function settleSupplier(form:FormData){
 if(!hasAuthConfig()||process.env.OVERBACK_SUPPLIER_SETTLEMENTS_ENABLED!=='true')redirect('/payments');
 const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||access.role!=='owner')redirect('/');
 const s=(k:string)=>String(form.get(k)??'').trim(),id=idSchema.safeParse(s('supplier'));
 if(!id.success)redirect('/payments/suppliers');
 const path='/payments/suppliers?account='+id.data;
 const p=supplierSettlementInputSchema.safeParse({id:s('id'),supplier:id.data,funding:s('funding'),amount:s('amount'),reference:s('reference'),note:s('note')});
 if(!p.success)redirect(path+'&result=invalid');
 let result='failed';try{if(await postSupplierSettlement(client,p.data)===p.data.id)result='posted';}catch(e){if(e&&typeof e==='object'){const code='code' in e?e.code:null,message='message' in e?e.message:null;if(code==='23505')result='duplicate';else if(message==='settlement_exceeds_payable')result='exceeds-payable';else if(message==='settlement_insufficient_funds')result='insufficient-funds';else if(message==='supplier_account_unavailable'||message==='funding_account_unavailable')result='account-unavailable';else if(message==='supplier_settlement_conflict')result='request-conflict';else if(message==='accounting_not_enabled')result='disabled';}}
 redirect(path+'&result='+result);
}
