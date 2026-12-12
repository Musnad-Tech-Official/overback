'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {accountedSettlementInputSchema} from '@overback/validation';
import {settleAccountedCollection} from '@overback/api';
export async function receiveCollection(form:FormData){
 if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const url='/payments/collections';if(process.env.OVERBACK_DISPATCH_TEST_ENABLED!=='true'||process.env.OVERBACK_FINANCE_SETUP_ENABLED!=='true')redirect(url+'?result=disabled');
 const v=accountedSettlementInputSchema.safeParse({order_id:form.get('order_id'),subaccount_id:form.get('subaccount_id'),amount:form.get('amount'),note:form.get('note')});
 if(!v.success||form.get('confirmed')!=='yes')redirect(url+'?result=invalid');
 let result='failed';try{await settleAccountedCollection(client,v.data);result='saved';}catch(e){const code=typeof e==='object'&&e!==null&&'message' in e?e.message:'';if(code==='collection_mismatch')result='amount-mismatch';else if(code==='settlement_conflict')result='settlement-conflict';else if(code==='settlement_cash_account_required')result='account-unavailable';else if(code==='accounting_not_enabled'||code==='receiving_account_required')result='disabled';else if(code==='settlement_delivery_journal_required')result='journal-required';}
 redirect(url+'?result='+result+(result==='saved'?'&settled=1':''));
}
