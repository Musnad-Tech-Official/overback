'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {financeSubaccountInputSchema} from '@overback/validation';
import {registerFinanceSubaccount} from '@overback/api';
export async function createFinanceAccount(form:FormData){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 if(process.env.OVERBACK_FINANCE_SETUP_ENABLED!=='true')redirect('/payments/accounts?result=disabled');
 const v=financeSubaccountInputSchema.safeParse({id:form.get('id'),kind:form.get('kind'),label:form.get('label'),identity_key:form.get('identity_key'),currency_code:form.get('currency_code'),supplier_id:form.get('supplier_id')||null});
 if(!v.success)redirect('/payments/accounts?result=invalid');
 let ok=false;try{ok=(await registerFinanceSubaccount(client,v.data))===v.data.id}catch{}
 redirect('/payments/accounts?result='+(ok?'saved':'failed'));
}
