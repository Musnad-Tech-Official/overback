'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {financeIdentityFromId} from '../../../lib/record-code';
import {idSchema,financeSubaccountInputSchema} from '@overback/validation';
import {registerFinanceSubaccount,prepareMissingFinanceAccounts} from '@overback/api';
export async function createFinanceAccount(form:FormData){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 if(process.env.OVERBACK_FINANCE_SETUP_ENABLED!=='true')redirect('/payments/accounts?result=disabled');
 const v=financeSubaccountInputSchema.safeParse({id:form.get('id'),kind:form.get('kind'),label:form.get('label'),identity_key:financeIdentityFromId(form.get('id')),currency_code:form.get('currency_code'),supplier_id:form.get('supplier_id')||null});
 if(!v.success)redirect('/payments/accounts?result=invalid');
 let ok=false;try{ok=(await registerFinanceSubaccount(client,v.data))===v.data.id}catch{}
 const link=idSchema.safeParse(form.get('link'));
 const dest=String(form.get('dest')??'');
 if(ok&&link.success&&(v.data.kind==='bank'||v.data.kind==='wallet')){
  const page=/^\d{1,5}$/.test(dest)?Math.min(Number(dest),10000):0;
  redirect('/payments/accounts/details?result=created&dest='+page+'&link='+link.data);
 }
 redirect('/payments/accounts?result='+(ok?'saved':'failed'));
}

export async function prepareDraftAccounts(form:FormData){
 if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||access.role!=='owner')redirect('/');
 if(process.env.OVERBACK_FINANCE_SETUP_ENABLED!=='true'||process.env.OVERBACK_FINANCE_DRAFT_SETUP_ENABLED!=='true'||form.get('confirmed')!=='yes')redirect('/payments/accounts?result=disabled');
 let result='failed';try{const r=await prepareMissingFinanceAccounts(client);result=r.cash_created+r.suppliers_created>0?'drafted':'nothing_missing';}catch{}
 redirect('/payments/accounts?result='+result);
}
