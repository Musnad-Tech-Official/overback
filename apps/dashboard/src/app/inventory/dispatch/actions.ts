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
 const input=dispatchActionSchema.safeParse({action:form.get('action'),order_id:form.get('order_id'),reason:form.get('reason')});
 if(!input.success||form.get('confirmed')!=='yes')redirect(url+'?result=invalid');
 let ok=false;try{const state=await changeDispatch(client,input.data);ok=state===(input.data.action==='dispatch'?'out_for_delivery':'returned_to_warehouse')}catch{}
 redirect(url+'?result='+(ok?'saved':'failed'));
}
