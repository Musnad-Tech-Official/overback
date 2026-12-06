'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../../lib/server-auth';
import {resolveStaffAccess} from '../../../../lib/staff-access';
import {financeLinkInputSchema} from '@overback/validation';
import {linkFinanceDestination} from '@overback/api';
const root='/payments/accounts/details';
export async function saveDestinationLink(form:FormData){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 if(process.env.OVERBACK_FINANCE_SETUP_ENABLED!=='true'||form.get('confirmed')!=='yes')redirect(root+'?result=disabled');
 const v=financeLinkInputSchema.safeParse({destination_id:form.get('destination_id'),subaccount_id:form.get('subaccount_id')});if(!v.success)redirect(root+'?result=invalid');
 let ok=false;try{ok=(await linkFinanceDestination(client,v.data))===v.data.subaccount_id}catch{}
 redirect(root+'?result='+(ok?'linked':'failed'));
}
