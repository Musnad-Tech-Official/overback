'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {paymentDestinationInputSchema,idSchema,transferReviewSchema,paymentLogoPathSchema} from '@overback/validation';
import {reviewTransfer} from '@overback/api';
async function authorized(){if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');return client}
export async function saveDestination(form:FormData){
 const client=await authorized(),id=String(form.get('id')??''),active=form.get('active');
 if(active!=='true'&&active!=='false')redirect('/payments?result=invalid');
 if(!id&&active!=='false')redirect('/payments?new=1&result=requires-account');
 const instructions=String(form.get('instructions')??'').trim();if(instructions.length>500)redirect('/payments?result=invalid');
 const logoEnabled=process.env.OVERBACK_PAYMENT_LOGOS_ENABLED==='true';
 const logo=String(form.get('logo_path')??'').trim();
 if(logoEnabled&&logo&&!paymentLogoPathSchema.safeParse(logo).success)redirect('/payments?result=invalid');
 if(logoEnabled&&active==='true'&&!logo)redirect('/payments?result=requires-logo'+(idSchema.safeParse(id).success?'&edit='+encodeURIComponent(id):''));
 const branding=logoEnabled?{logo_path:logo||null}:{};
 let ok=false,reason='failed';
 const failure=(error:{message:string}|null)=>error?.message==='active_destination_requires_account'?'requires-account':error?.message==='active_destination_requires_logo'?'requires-logo':error?.message==='payment_logo_missing'?'logo-missing':error?.message==='destination_account_closed'?'account-closed':'failed';
 if(id){if(!idSchema.safeParse(id).success)redirect('/payments?result=invalid');const result=await client.from('payment_destinations').update({instructions,active:active==='true',...branding}).eq('id',id).select('id').maybeSingle();ok=!result.error&&!!result.data;reason=failure(result.error)}
 else{const v=paymentDestinationInputSchema.safeParse({kind:form.get('kind'),provider:form.get('provider'),beneficiary:form.get('beneficiary'),account_number:form.get('account_number'),currency_code:form.get('currency_code'),region_id:form.get('region_id')||null,instructions,active:active==='true',...branding});if(!v.success)redirect('/payments?result=invalid');const result=await client.from('payment_destinations').insert(v.data).select('id').single();ok=!result.error&&!!result.data;reason=failure(result.error)}
 // Preserve the edit target for actionable database rejections, without serializing bank details into URLs.
 redirect('/payments?result='+(ok?'saved':reason)+(!ok&&id?'&edit='+encodeURIComponent(id):''));
}
export async function reviewPayment(form:FormData){
 const client=await authorized();if(form.get('confirmed')!=='yes')redirect('/payments?tab=review&result=invalid');
 const v=transferReviewSchema.safeParse({action:form.get('action'),order_id:form.get('order_id'),reference:form.get('reference'),amount:form.get('amount'),note:form.get('note')});if(!v.success)redirect('/payments?tab=review&result=invalid');
 let ok=false;try{const result=await reviewTransfer(client,v.data);ok=result===(v.data.action==='verify'?'verified':'rejected')}catch{}
 redirect('/payments?tab=review&order='+v.data.order_id+'&result='+(ok?'saved':'failed'));
}

export async function deleteUnusedDestination(form:FormData){
 const client=await authorized(),id=idSchema.safeParse(form.get('id'));
 if(process.env.OVERBACK_PAYMENT_DESTINATION_DELETE_ENABLED!=='true'||!id.success||form.get('confirmed')!=='yes')redirect('/payments?result=invalid');
 let result='delete-failed';
 try{const response=await client.rpc('overback_delete_unused_payment_destination',{p_destination:id.data});
 if(!response.error&&['deleted','active','referenced','missing'].includes(response.data))result='delete-'+response.data;
 }catch{}
 redirect('/payments?result='+result);
}

export async function requestTransferCorrection(form:FormData){
 const client=await authorized(),id=idSchema.safeParse(form.get('order_id')),note=String(form.get('note')??'').trim();
 if(process.env.OVERBACK_TRANSFER_CORRECTION_ENABLED!=='true'||!id.success||note.length<3||note.length>500||form.get('confirmed')!=='yes')redirect('/payments?tab=review&result=invalid');
 let ok=false;try{const {data,error}=await client.rpc('overback_request_transfer_correction',{p_order:id.data,p_note:note});ok=!error&&data===true}catch{}
 redirect('/payments?tab=review&order='+id.data+'&result='+(ok?'saved':'failed'));
}
