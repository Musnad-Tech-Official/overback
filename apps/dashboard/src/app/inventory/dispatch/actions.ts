'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {canManageInventory} from '../../../lib/inventory-admin';
import {dispatchActionSchema} from '@overback/validation';
import {changeDispatch} from '@overback/api';
export async function updateDispatch(form:FormData){
 const url='/inventory/dispatch';if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');
 if(process.env.OVERBACK_DISPATCH_TEST_ENABLED!=='true')redirect(url+'?result=disabled');
 const rawPage=form.get('page');
 const page=typeof rawPage==='string'&&/^[1-9][0-9]{0,4}$/.test(rawPage)&&Number(rawPage)<=10000?'&page='+rawPage:'';
 const input=dispatchActionSchema.safeParse({action:form.get('action'),order_id:form.get('order_id'),reason:form.get('reason')});
 if(!input.success||form.get('confirmed')!=='yes')redirect(url+'?result=invalid&status='+(form.get('action')==='return'?'delivery_failed':'ready_for_dispatch')+page);
 let result='failed';const next=input.data.action==='dispatch'?'out_for_delivery':'returned_to_warehouse',previous=input.data.action==='dispatch'?'ready_for_dispatch':'delivery_failed';
 try{if(await changeDispatch(client,input.data)===next)result='saved';}catch(e){const code=typeof e==='object'&&e!==null&&'message' in e?e.message:'';if(code==='courier_required'||code==='courier_unavailable')result='courier-unavailable';else if(code==='invalid_order_state'||code==='order_already_issued'||code==='return_conflict')result='state-changed';else if(code==='payment_not_verified')result='payment-pending';else if(['stock_unavailable','allocation_unavailable','allocation_mismatch','invalid_stock_balance','lot_unavailable','issue_unavailable'].includes(String(code)))result='stock-conflict';}
 redirect(url+'?result='+result+'&status='+(result==='saved'?next:previous+page));
}
