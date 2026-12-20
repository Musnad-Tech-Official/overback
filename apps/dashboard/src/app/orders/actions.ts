'use server';
import {orderReturnPath} from '../../lib/order-return';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {idSchema,orderActionSchema,preparationActionSchema} from '@overback/validation';
import {changeOrder,prepareOrder} from '@overback/api';
export async function updateOrder(form:FormData){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','sales'].includes(access.role))redirect('/');
 const id=idSchema.safeParse(form.get('order_id')),action=orderActionSchema.safeParse(form.get('action'));
 if(!id.success||!action.success||form.get('confirmed')!=='yes')redirect('/orders?result=invalid');
 let result='failed';try{const state=await changeOrder(client,id.data,action.data);if(state===(action.data==='confirm'?'confirmed':'cancelled'))result='saved';}catch(e){const message=typeof e==='object'&&e!==null&&'message' in e?e.message:'';if(message==='payment_not_verified')result='payment_pending';else if(message==='transfer_review_required')result='transfer_review';else if(message==='invalid_order_state')result='state_changed';}
 redirect(orderReturnPath(form,id.data,result));
}

export async function updatePreparation(form:FormData){if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','sales'].includes(access.role))redirect('/');const id=idSchema.safeParse(form.get('order_id')),action=preparationActionSchema.safeParse(form.get('action')),courier=idSchema.safeParse(form.get('courier_id'));if(!id.success||!action.success||(action.data==='assign'&&!courier.success)||form.get('confirmed')!=='yes')redirect('/orders?result=invalid');let result='failed';try{const state=await prepareOrder(client,id.data,action.data,action.data==='assign'&&courier.success?courier.data:null);if(action.data==='prepare'?state==='preparing':action.data==='ready'?state==='ready_for_dispatch':state==='preparing'||state==='ready_for_dispatch')result='saved';}catch(e){const code=typeof e==='object'&&e!==null&&'message' in e?e.message:'';if(code==='invalid_order_state')result='state_changed';else if(code==='payment_not_verified')result='payment_pending';else if(code==='courier_unavailable')result='courier_unavailable';}redirect(orderReturnPath(form,id.data,result))}
