'use server';
import {redirect} from 'next/navigation';
import {hasAuthConfig,serverAuth} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {idSchema} from '@overback/validation';
export async function reviewRequest(form:FormData){
 if(!hasAuthConfig()||process.env.OVERBACK_ACCOUNT_DELETION_REQUESTS_ENABLED!=='true')redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||access.role!=='owner')redirect('/');
 const {data,error}=await client.auth.getUser(),id=idSchema.safeParse(form.get('request'));
 if(error||!data.user||!id.success||form.get('confirmed')!=='yes')redirect('/account-requests?result=invalid');
 const result=await client.rpc('overback_account_deletion',{p_action:'review',p_expected_actor:data.user.id,p_request:id.data});
 redirect('/account-requests?result='+(result.error||result.data?.state!=='reviewing'?'failed':'saved'));
}
