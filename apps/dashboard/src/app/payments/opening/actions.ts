'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {openingPrepareSchema,openingDecisionSchema,openingRevokeSchema,openingPostSchema,accountingEnableSchema} from '@overback/validation';
import {prepareOpening,decideOpening,revokeOpening,postApprovedOpening,enableAccounting} from '@overback/api';
const root='/payments/opening';
async function authorized(owner=false){
 if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role)||(owner&&access.role!=='owner'))redirect('/');
 if(process.env.OVERBACK_FINANCE_SETUP_ENABLED!=='true')redirect(root+'?result=disabled');return client;
}
export async function saveOpening(form:FormData){
 const client=await authorized();if(form.get('confirmed')!=='yes')redirect(root+'?result=invalid');
 const ids=form.getAll('account_id'),amounts=form.getAll('amount'),rates=form.getAll('rate_id');
 if(ids.length>150||ids.length!==amounts.length||ids.length!==rates.length)redirect(root+'?result=invalid');
 const accounts=ids.map((id,i)=>({subaccount_id:id,amount:amounts[i],rate_id:rates[i]||null})).filter(a=>a.amount!=='');
 const v=openingPrepareSchema.safeParse({id:form.get('id'),evidence:form.get('evidence'),expected_stock:form.get('expected_stock'),equity:form.get('equity'),accounts});
 if(!v.success)redirect(root+'?result=invalid');let ok=false;try{ok=(await prepareOpening(client,v.data))===v.data.id}catch{}
 redirect(root+'?result='+(ok?'prepared':'failed'));
}
export async function reviewOpening(form:FormData){
 const client=await authorized(true);if(form.get('confirmed')!=='yes')redirect(root+'?result=invalid');const action=form.get('decision');let ok=false;
 if(action==='revoked'){const v=openingRevokeSchema.safeParse({id:form.get('id'),note:form.get('note')});if(!v.success)redirect(root+'?result=invalid');try{ok=(await revokeOpening(client,v.data))==='revoked'}catch{}}
 else {const v=openingDecisionSchema.safeParse({id:form.get('id'),decision:action,note:form.get('note')});if(!v.success)redirect(root+'?result=invalid');try{ok=(await decideOpening(client,v.data))===v.data.decision}catch{}}
 redirect(root+'?result='+(ok?'reviewed':'failed'));
}

export async function postOpening(form:FormData){const client=await authorized(true);if(process.env.OVERBACK_FINANCE_POSTING_ENABLED!=='true'||form.get('confirmed')!=='yes')redirect(root+'?result=disabled');const v=openingPostSchema.safeParse({id:form.get('id'),note:form.get('note')});if(!v.success)redirect(root+'?result=invalid');let ok=false;try{await postApprovedOpening(client,v.data);ok=true}catch{}redirect(root+'?result='+(ok?'posted':'failed'));}

export async function activateAccounting(form:FormData){const client=await authorized(true);if(process.env.OVERBACK_FINANCE_POSTING_ENABLED!=='true'||process.env.OVERBACK_ACCOUNTING_ACTIVATION_ENABLED!=='true'||form.get('confirmed')!=='yes')redirect(root+'?result=disabled');const v=accountingEnableSchema.safeParse({proposal_id:form.get('proposal_id')});if(!v.success)redirect(root+'?result=invalid');let ok=false;try{ok=await enableAccounting(client,v.data)}catch{}redirect(root+'?result='+(ok?'activated':'failed'));}
