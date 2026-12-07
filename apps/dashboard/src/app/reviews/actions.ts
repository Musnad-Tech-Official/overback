'use server';
import {redirect} from 'next/navigation';
import {hasAuthConfig,serverAuth} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {reviewDecisionSchema} from '@overback/validation';
import {moderateProductReview} from '@overback/api';
export async function reviewDecision(form:FormData){
 if(!hasAuthConfig()||process.env.OVERBACK_REVIEWS_ENABLED!=='true')redirect('/content');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))redirect('/');
 const input=reviewDecisionSchema.safeParse({id:form.get('id'),decision:form.get('decision'),note:form.get('note')});
 if(!input.success||form.get('confirmed')!=='yes')redirect('/reviews?result=invalid');
 let result='failed';try{await moderateProductReview(client,input.data);result='saved'}catch{}
 redirect('/reviews?result='+result);
}
