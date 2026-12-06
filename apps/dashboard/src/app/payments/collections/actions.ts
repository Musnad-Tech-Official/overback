'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {settlementInputSchema} from '@overback/validation';
import {settleCollection} from '@overback/api';
export async function receiveCollection(form:FormData){
 if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const url='/payments/collections';if(process.env.OVERBACK_DISPATCH_TEST_ENABLED!=='true')redirect(url+'?result=disabled');
 const v=settlementInputSchema.safeParse({order_id:form.get('order_id'),amount:form.get('amount'),note:form.get('note')});
 if(!v.success||form.get('confirmed')!=='yes')redirect(url+'?result=invalid');
 let ok=false;try{await settleCollection(client,v.data);ok=true}catch{}redirect(url+'?result='+(ok?'saved':'failed'));
}
