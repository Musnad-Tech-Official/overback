'use server';
import {redirect} from 'next/navigation';
import {hasAuthConfig,serverAuth} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {decisionSchema,staffApplicationsEnabled} from '../../../lib/staff-applications';
export async function decideApplication(form:FormData){
 if(!hasAuthConfig()||!staffApplicationsEnabled())redirect('/staff');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||access.role!=='owner')redirect('/');
 const p=decisionSchema.safeParse({target:form.get('target'),decision:form.get('decision'),role:form.get('role'),note:form.get('note')});
 if(!p.success||form.get('confirmed')!=='yes')redirect('/staff/applications?result=invalid');
 const {error}=await client.rpc('overback_staff_application',{p_action:p.data.decision,p_target:p.data.target,p_role:p.data.decision==='approve'?p.data.role:null,p_note:p.data.note});
 redirect('/staff/applications?result='+(error?'failed':'saved'));
}
