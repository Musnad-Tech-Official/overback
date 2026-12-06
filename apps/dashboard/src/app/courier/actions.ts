'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {deliveryInputSchema} from '@overback/validation';
import {recordDelivery} from '@overback/api';
export async function updateDelivery(form:FormData){
 if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||access.role!=='courier')redirect('/');
 const url='/courier';if(process.env.OVERBACK_DISPATCH_TEST_ENABLED!=='true')redirect(url+'?result=disabled');
 const parsed=deliveryInputSchema.safeParse({order_id:form.get('order_id'),outcome:form.get('outcome'),amount:form.get('amount'),note:form.get('note')});
 if(!parsed.success||form.get('confirmed')!=='yes')redirect(url+'?result=invalid');
 let ok=false;try{ok=await recordDelivery(client,parsed.data)===parsed.data.outcome}catch{}
 redirect(url+'?result='+(ok?'saved':'failed'));
}
