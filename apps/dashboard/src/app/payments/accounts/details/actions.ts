'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../../lib/server-auth';
import {resolveStaffAccess} from '../../../../lib/staff-access';
import {financeLinkInputSchema,financeAccountTransitionSchema} from '@overback/validation';
import {linkFinanceDestination,changeFinanceAccountState} from '@overback/api';
const root='/payments/accounts/details';
export async function saveDestinationLink(form:FormData){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 if(process.env.OVERBACK_FINANCE_SETUP_ENABLED!=='true'||form.get('confirmed')!=='yes')redirect(root+'?result=disabled');
 const v=financeLinkInputSchema.safeParse({destination_id:form.get('destination_id'),subaccount_id:form.get('subaccount_id')});if(!v.success)redirect(root+'?result=invalid');
 let ok=false;try{ok=(await linkFinanceDestination(client,v.data))===v.data.subaccount_id}catch{}
 const dest=String(form.get('dest')??'');
 const page=/^\d{1,5}$/.test(dest)?Math.min(Number(dest),10000):0;
 redirect(root+'?dest='+page+(ok?'&result=linked&linked=':'&result=failed&link=')+v.data.destination_id);
}

export async function transitionFinanceAccount(form:FormData){if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||access.role!=='owner')redirect('/');if(process.env.OVERBACK_FINANCE_SETUP_ENABLED!=='true'||process.env.OVERBACK_FINANCE_POSTING_ENABLED!=='true'||form.get('confirmed')!=='yes')redirect(root+'?result=disabled');const v=financeAccountTransitionSchema.safeParse({request_id:form.get('request_id'),subaccount_id:form.get('subaccount_id'),state:form.get('state'),note:form.get('note')});if(!v.success)redirect(root+'?result=invalid');let ok=false;try{ok=(await changeFinanceAccountState(client,v.data))===v.data.state}catch{}redirect(root+'?result='+(ok?'transitioned':'failed'));}
